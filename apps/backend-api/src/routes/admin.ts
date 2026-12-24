import { Hono } from "hono";
import mongoose from "mongoose";

import { failure, success } from "../lib/api-response";
import { requireAdmin, requireAuth } from "../middleware/require-auth";
import { createAuditEvent } from "../store/audit";
import { getStore } from "../store/in-memory-db";
import { migrationStatus } from "../lib/migrator";
import { User, Land, RentalRequest, Lead } from "../db/schemas";
import type { UserStatus } from "../db/schemas";
import type { AppEnv } from "../types";

export const adminRoutes = new Hono<AppEnv>();

/**
 * Cuentas de demostración.
 *
 * El seed de volumen (`seed.ts`) crea ~40 usuarios con correo `@terrashare.test`
 * y todo su grafo (terrenos, solicitudes…). En el panel eso entierra a los
 * usuarios reales y hace que los contadores parezcan «quemados». Por defecto los
 * ocultamos de las vistas admin; `?includeDemo=true` los vuelve a mostrar.
 */
const DEMO_EMAIL_RE = /@terrashare\.test$/i;
const wantsDemo = (c: { req: { query: (k: string) => string | undefined } }) =>
  c.req.query("includeDemo") === "true";

/** clerkUserId de las cuentas de demostración, para filtrar entidades por dueño/arrendatario. */
async function demoClerkIds(): Promise<Set<string>> {
  const demo = await User.find({ email: { $regex: DEMO_EMAIL_RE } })
    .select("clerkUserId")
    .lean();
  return new Set(demo.map((u) => u.clerkUserId));
}

/**
 * Estado de las migraciones de BD. Da visibilidad al equipo sobre qué
 * migraciones se han aplicado sin abrir la base de datos.
 */
adminRoutes.get("/admin/migrations", requireAuth, requireAdmin, async (c) => {
  const db = mongoose.connection.db;
  if (!db) {
    return failure(c, 503, "INTERNAL_ERROR", "Database connection not available");
  }
  const status = await migrationStatus(db);
  return success(c, {
    migrations: status,
    applied: status.filter((m) => m.applied).length,
    pending: status.filter((m) => !m.applied).length,
  });
});

/** Mongo guarda el id público como `clerkUserId`; el panel lo necesita en `id`. */
const withPublicId = <T extends { clerkUserId: string }>(user: T) => ({ ...user, id: user.clerkUserId });

adminRoutes.get("/admin/users", requireAuth, requireAdmin, async (c) => {
  const role = c.req.query("role") as "user" | "admin" | undefined;
  const status = c.req.query("status") as UserStatus | undefined;
  const search = c.req.query("search")?.toLowerCase();

  const query: Record<string, any> = {};
  if (role) query.role = role;
  if (status) query.status = status;
  // Oculta las cuentas de demostración salvo que se pidan explícitamente.
  if (!wantsDemo(c)) query.email = { $not: DEMO_EMAIL_RE };

  // Orden por fecha de alta descendente: los usuarios reales se crean después
  // que los ~40 del seed de demostración, así que sin `sort` quedaban al final,
  // más allá de la primera página, y «no aparecían». Con esto salen
  // primero. El filtro de búsqueda y el troceado de paginación de abajo
  // preservan este orden.
  let users = await User.find(query).sort({ createdAt: -1 }).lean();

  if (search) {
    users = users.filter(
      (u) =>
        u.email.toLowerCase().includes(search) ||
        (u.profile?.fullName ?? "").toLowerCase().includes(search),
    );
  }

  const page = Math.max(1, Number(c.req.query("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(c.req.query("pageSize") ?? 20) || 20));
  const total = users.length;
  const start = (page - 1) * pageSize;

  return success(c, {
    items: users.slice(start, start + pageSize).map(withPublicId),
    total,
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

adminRoutes.get("/admin/users/:userId", requireAuth, requireAdmin, async (c) => {
  const userId = c.req.param("userId");
  
  const user = await User.findOne({ clerkUserId: userId }).lean();
  if (!user) {
    return failure(c, 404, "NOT_FOUND", "User not found");
  }
  return success(c, withPublicId(user));
});

adminRoutes.patch("/admin/users/:userId/status", requireAuth, requireAdmin, async (c) => {
  const authUser = c.get("authUser");
  const userId = c.req.param("userId");
  const store = getStore();

  // A user may live in Mongo (real Clerk users) and/or in the in-memory store
  // (dev-bypass and the runtime cache require-auth enforces against).
  const mongoUser = await User.findOne({ clerkUserId: userId }).lean();
  const memUser = store.users.get(userId);
  if (!mongoUser && !memUser) {
    return failure(c, 404, "NOT_FOUND", "User not found");
  }

  const body = (await c.req.json().catch(() => null)) as { status?: UserStatus } | null;
  const nextStatus = body?.status;
  if (!nextStatus || !["active", "blocked"].includes(nextStatus)) {
    return failure(c, 400, "VALIDATION_ERROR", "Invalid status value");
  }

  if (userId === authUser.id) {
    return failure(c, 400, "BUSINESS_RULE_VIOLATION", "Cannot modify own account status");
  }

  if (mongoUser) {
    await User.updateOne({ clerkUserId: userId }, { status: nextStatus });
  }
  // Mirror the change into the in-memory store so require-auth enforces it.
  if (memUser) {
    store.users.set(userId, { ...memUser, status: nextStatus });
  }

  await createAuditEvent({
    actor: authUser,
    entity: "user",
    action: "status_changed",
    entityId: userId,
    metadata: { email: mongoUser?.email ?? memUser?.email },
  });

  const updated = (await User.findOne({ clerkUserId: userId }).lean()) ?? store.users.get(userId);
  return success(c, updated && withPublicId(updated));
});

adminRoutes.get("/admin/leads", requireAuth, requireAdmin, async (c) => {
  const source = c.req.query("source");
  const search = c.req.query("search");
  const query: Record<string, unknown> = {};
  if (source) query.source = source;
  if (search) query.email = { $regex: search, $options: "i" };

  const leads = await Lead.find(query).sort({ createdAt: -1 }).lean();
  return success(c, { leads, total: leads.length });
});

adminRoutes.get("/admin/lands", requireAuth, requireAdmin, async (c) => {
  const status = c.req.query("status");
  const search = c.req.query("search")?.toLowerCase();

  // Excluye terrenos con borrado lógico (soft-delete).
  const query: Record<string, any> = { deletedAt: null };
  if (status && ["draft", "active", "inactive"].includes(status)) {
    query.status = status;
  }
  // Oculta los terrenos de las cuentas de demostración salvo petición explícita.
  if (!wantsDemo(c)) {
    const demoIds = await demoClerkIds();
    if (demoIds.size > 0) query.ownerId = { $nin: [...demoIds] };
  }

  let lands = await Land.find(query).lean();

  if (search) {
    lands = lands.filter(
      (l) =>
        l.title.toLowerCase().includes(search) ||
        l.location.province.toLowerCase().includes(search),
    );
  }

  const ownerClerkIds = [...new Set(lands.map((l) => l.ownerId))];
  const owners = await User.find({ clerkUserId: { $in: ownerClerkIds } }).lean();
  const ownerMap = new Map(owners.map((o) => [o.clerkUserId, o]));

  const items = lands.map((l) => ({
    id: l.id,
    ownerId: l.ownerId,
    ownerEmail: ownerMap.get(l.ownerId)?.email ?? l.ownerId,
    title: l.title,
    status: l.status,
    // La tabla del panel tiene una columna «Uso» que sin esto no podía llenarse
    // nunca: mostraba «—» en todas las filas.
    allowedUses: l.allowedUses,
    createdAt: l.createdAt,
  }));

  const page = Math.max(1, Number(c.req.query("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(c.req.query("pageSize") ?? 20) || 20));
  const total = items.length;
  const start = (page - 1) * pageSize;

  return success(c, {
    items: items.slice(start, start + pageSize),
    total,
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

adminRoutes.patch("/admin/lands/:landId/status", requireAuth, requireAdmin, async (c) => {
  const authUser = c.get("authUser");
  const landId = c.req.param("landId");

  const land = await Land.findOne({ id: landId, deletedAt: null }).lean();
  if (!land) {
    return failure(c, 404, "NOT_FOUND", "Land not found");
  }

  const body = (await c.req.json().catch(() => null)) as { status?: string } | null;
  const nextStatus = body?.status;
  if (!nextStatus || !["active", "inactive"].includes(nextStatus)) {
    return failure(c, 400, "VALIDATION_ERROR", "Invalid status value");
  }

  await Land.updateOne({ id: landId }, { status: nextStatus as any });

  await createAuditEvent({
    actor: authUser,
    entity: "land",
    action: nextStatus === "active" ? "approved" : "rejected",
    entityId: landId,
    metadata: { title: land.title },
  });

  const updated = await Land.findOne({ id: landId }).lean();
  return success(c, updated);
});

adminRoutes.get("/admin/summary", requireAuth, requireAdmin, async (c) => {
  // Los contadores tampoco deben inflarse con el seed de demostración.
  const includeDemo = wantsDemo(c);
  const demoIds = includeDemo ? new Set<string>() : await demoClerkIds();
  const userFilter = includeDemo ? {} : { email: { $not: DEMO_EMAIL_RE } };
  const ownerFilter =
    includeDemo || demoIds.size === 0 ? {} : { ownerId: { $nin: [...demoIds] } };
  const tenantFilter =
    includeDemo || demoIds.size === 0 ? {} : { tenantId: { $nin: [...demoIds] } };

  const [users, lands, requests] = await Promise.all([
    User.find(userFilter).lean(),
    Land.find({ ...ownerFilter, deletedAt: null }).lean(),
    RentalRequest.find(tenantFilter).lean(),
  ]);

  return success(c, {
    users: {
      total: users.length,
      active: users.filter((u) => u.status === "active").length,
      blocked: users.filter((u) => u.status === "blocked").length,
    },
    lands: {
      total: lands.length,
      active: lands.filter((l) => l.status === "active").length,
      draft: lands.filter((l) => l.status === "draft").length,
    },
    requests: {
      total: requests.length,
      pendingOwner: requests.filter((r) => r.status === "pending_owner").length,
      approved: requests.filter((r) => r.status === "approved").length,
      paid: requests.filter((r) => r.status === "paid").length,
    },
  });
});

adminRoutes.get("/admin/rental-requests", requireAuth, requireAdmin, async (c) => {
  const status = c.req.query("status");
  const search = c.req.query("search")?.toLowerCase();

  const query: Record<string, any> = {};
  if (status && status !== "all") {
    query.status = status;
  }
  // Oculta las solicitudes de arrendatarios de demostración salvo petición explícita.
  if (!wantsDemo(c)) {
    const demoIds = await demoClerkIds();
    if (demoIds.size > 0) query.tenantId = { $nin: [...demoIds] };
  }

  let requests = await RentalRequest.find(query).sort({ createdAt: -1 }).lean();

  if (search) {
    const landIds = [...new Set(requests.map((r) => r.landId))];
    const tenantIds = [...new Set(requests.map((r) => r.tenantId))];
    const [lands, tenants] = await Promise.all([
      Land.find({ id: { $in: landIds } }).lean(),
      User.find({ clerkUserId: { $in: tenantIds } }).lean(),
    ]);
    const landMap = new Map(lands.map((l) => [l.id, l]));
    const tenantMap = new Map(tenants.map((t) => [t.clerkUserId, t]));

    requests = requests.filter((request) => {
      const land = landMap.get(request.landId);
      const tenant = tenantMap.get(request.tenantId);
      return Boolean(
        request.id.toLowerCase().includes(search) ||
        land?.title.toLowerCase().includes(search) ||
        tenant?.email.toLowerCase().includes(search),
      );
    });
  }

  const landIds = [...new Set(requests.map((r) => r.landId))];
  const tenantIds = [...new Set(requests.map((r) => r.tenantId))];
  const [lands, tenants] = await Promise.all([
    Land.find({ id: { $in: landIds } }).lean(),
    User.find({ clerkUserId: { $in: tenantIds } }).lean(),
  ]);
  const landMap = new Map(lands.map((l) => [l.id, l]));
  const tenantMap = new Map(tenants.map((t) => [t.clerkUserId, t]));

  const items = requests.map((request) => {
    const land = landMap.get(request.landId);
    const tenant = tenantMap.get(request.tenantId);
    return {
      id: request.id,
      landId: request.landId,
      landTitle: land?.title ?? request.landId,
      tenantEmail: tenant?.email ?? request.tenantId,
      status: request.status,
      intendedUse: request.intendedUse,
      createdAt: request.createdAt,
      period: request.period,
    };
  });

  return success(c, { items, total: items.length });
});

import { Hono } from "hono";
import { CreateLandSchema, UpdateLandSchema, UpdateLandStatusSchema } from "@terrashare/shared";

import { failure, success } from "../lib/api-response";
import { env } from "../config/env";
import { validateBody } from "../lib/validate";
import { canMutateLand } from "../lib/auth-helpers";
import { getNumericQuery, getOptionalNumericQuery } from "../lib/request-utils";
import { getOptionalAuthUser, requireAuth } from "../middleware/require-auth";
import { rateLimitByUser } from "../middleware/rate-limit";
import { createAuditEvent as createAudit } from "../store/audit";
import { Land } from "../db/schemas";
import { buildLandQuery } from "../lib/land-query";
import { landFor, publicOwnerProfile, publishedLands } from "../lib/public-lands";
import { changeLandStatus } from "../lib/land-status";
import { lacksMonthlyPrice, mergeLandUpdate } from "../lib/land-update";
import {
  ALLOWED_CONTENT_TYPES,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS_PER_LAND,
  deleteLandPhoto,
  getLandPhoto,
  photoUrl,
  storeLandPhoto,
} from "../lib/land-photos";
import type { LandRecord } from "../store/types";
import type { AppEnv, AuthContextUser } from "../types";

const allowedSortFields = new Set(["createdAt", "price", "area"]);

/** Elimina los campos internos de Mongo de un documento `lean`. */
function clean<T>(doc: Record<string, unknown> | null | undefined): T | undefined {
  if (!doc) return undefined;
  const { _id, __v, ...rest } = doc;
  return rest as T;
}

function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) *
      Math.cos((bLat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** El terreno, si quien pregunta puede verlo: lo publicado, cualquiera; el resto, su dueño o un admin. */
async function findReadableLand(landId: string, viewer: AuthContextUser | undefined): Promise<LandRecord | undefined> {
  const land = clean<LandRecord>(
    (await Land.findOne({ id: landId, deletedAt: null }).lean()) as Record<string, unknown> | null,
  );
  if (!land || land.status === "inactive") return undefined;
  if (viewer && canMutateLand(viewer, land)) return land;
  return (await Land.exists({ id: landId, ...(await publishedLands()) })) ? land : undefined;
}

export const landRoutes = new Hono<AppEnv>();

landRoutes.get("/lands", async (c) => {
  const page = getNumericQuery(c, "page", 1, { min: 1 });
  const pageSize = getNumericQuery(c, "pageSize", 20, { min: 1, max: 100 });
  const sort = c.req.query("sort") ?? "createdAt";
  const order = c.req.query("order") === "asc" ? "asc" : "desc";
  const lat = getOptionalNumericQuery(c, "lat");
  const lng = getOptionalNumericQuery(c, "lng");
  const radius = getOptionalNumericQuery(c, "radius") ?? 10;

  if (!allowedSortFields.has(sort)) {
    return failure(c, 400, "VALIDATION_ERROR", "Invalid sort field", [
      { field: "sort", message: "Allowed values: createdAt, price, area" },
    ]);
  }

  // A diferencia de un precio ilegible, que se ignora, aquí se avisa: devolver
  // todo el catálogo haría creer que el rango se aplicó.
  const areaMin = c.req.query("areaMin") ? Number(c.req.query("areaMin")) : undefined;
  const areaMax = c.req.query("areaMax") ? Number(c.req.query("areaMax")) : undefined;
  for (const [field, value] of Object.entries({ areaMin, areaMax })) {
    if (value !== undefined && !(Number.isFinite(value) && value >= 0)) {
      return failure(c, 400, "VALIDATION_ERROR", "Invalid area range", [
        { field, message: "Must be a number equal to or greater than 0" },
      ]);
    }
  }
  if (areaMin !== undefined && areaMax !== undefined && areaMin > areaMax) {
    return failure(c, 400, "VALIDATION_ERROR", "Invalid area range", [
      { field: "areaMin", message: "Must not be greater than areaMax" },
    ]);
  }

  const viewer = await getOptionalAuthUser(c);
  const filters = buildLandQuery({
    areaMin,
    areaMax,
    use: c.req.query("use"),
    province: c.req.query("province"),
    district: c.req.query("district"),
    operation: c.req.query("operation"),
    priceMin: getOptionalNumericQuery(c, "priceMin"),
    priceMax: getOptionalNumericQuery(c, "priceMax"),
    availableFrom: c.req.query("availableFrom"),
    availableTo: c.req.query("availableTo"),
    q: c.req.query("q"),
  });
  const query = { ...filters, ...(await publishedLands()) };

  // Sin distancia, ordena y pagina la base: traer el catálogo entero en cada
  // visita lo volvía más lento con cada terreno publicado.
  if (lat === undefined || lng === undefined) {
    const field = sort === "price" ? "priceRule.pricePerMonth" : sort;
    const [docs, totalItems] = await Promise.all([
      Land.find(query)
        // `_id` desempata: sin él, un terreno podría repetirse en dos páginas.
        .sort({ [field]: order === "asc" ? 1 : -1, _id: 1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      Land.countDocuments(query),
    ]);
    return success(c, {
      items: (docs as unknown as Record<string, unknown>[]).map((d) => landFor(viewer, clean<LandRecord>(d)!)),
      pagination: { page, pageSize, totalItems, totalPages: Math.max(1, Math.ceil(totalItems / pageSize)) },
    });
  }

  const docs = (await Land.find(query).lean()) as unknown as Record<string, unknown>[];
  let lands = docs.map((d) => clean<LandRecord>(d)!);

  // Filtro geográfico (haversine) en JS: el índice es plano, no 2dsphere.
  lands = lands.filter((land) => {
    if (land.location.lat === undefined || land.location.lng === undefined) return false;
    return distanceKm(lat, lng, land.location.lat, land.location.lng) <= radius;
  });

  lands.sort((a, b) => {
    const left = sort === "price" ? a.priceRule.pricePerMonth : sort === "area" ? a.area : Date.parse(a.createdAt);
    const right = sort === "price" ? b.priceRule.pricePerMonth : sort === "area" ? b.area : Date.parse(b.createdAt);

    if (left === right) {
      return 0;
    }
    return order === "asc" ? (left < right ? -1 : 1) : left > right ? -1 : 1;
  });

  const totalItems = lands.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = (page - 1) * pageSize;
  const items = lands.slice(start, start + pageSize).map((land) => landFor(viewer, land));

  return success(c, {
    items,
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages,
    },
  });
});

/**
 * Valores disponibles para los desplegables del catálogo.
 *
 * Antes la interfaz los derivaba de los terrenos que tenía cargados. Con el
 * filtrado y la paginación en el servidor eso ya no vale: solo vería los de la
 * página actual y las opciones irían desapareciendo al navegar.
 *
 * Se calculan sobre TODOS los terrenos publicados, sin aplicar los filtros
 * activos, para que las opciones no bailen mientras el usuario filtra.
 *
 * Debe registrarse antes de "/lands/:landId", o "facets" se interpreta como un
 * id de terreno y esta ruta se vuelve inalcanzable.
 */
landRoutes.get("/lands/facets", async (c) => {
  const published = await publishedLands();
  const [provinces, uses] = await Promise.all([
    Land.distinct("location.province", published),
    Land.distinct("allowedUses", published),
  ]);

  return success(c, {
    provinces: (provinces as string[]).filter(Boolean).sort((a, b) => a.localeCompare(b, "es")),
    uses: (uses as string[]).filter(Boolean).sort(),
  });
});

// Must be registered before "/lands/:landId"; otherwise "me" is captured as a
// landId and this route becomes unreachable (404).
landRoutes.get("/lands/me", requireAuth, rateLimitByUser(() => env.rateLimitPerUser), async (c) => {
  const authUser = c.get("authUser");
  // Excluye terrenos con borrado lógico (soft-delete). `deletedAt: null`
  // en MongoDB también coincide con documentos que no tienen el campo (antiguos).
  const docs = (await Land.find({ ownerId: authUser.id, deletedAt: null }).lean()) as unknown as Record<string, unknown>[];
  const lands = docs.map((d) => clean<LandRecord>(d)!);
  return success(c, lands);
});

landRoutes.get("/lands/:landId", async (c) => {
  const viewer = await getOptionalAuthUser(c);
  const land = await findReadableLand(c.req.param("landId"), viewer);
  if (!land) return failure(c, 404, "NOT_FOUND", "Land not found");
  return success(c, landFor(viewer, land));
});

/** Señales de confianza del dueño. Sin sesión, sin su nombre ni su id. */
landRoutes.get("/lands/:landId/owner", async (c) => {
  const viewer = await getOptionalAuthUser(c);
  const land = await findReadableLand(c.req.param("landId"), viewer);
  if (!land) return failure(c, 404, "NOT_FOUND", "Land not found");
  const { id, displayName, ...signals } = await publicOwnerProfile(land.ownerId);
  return success(c, viewer ? { id, displayName, ...signals } : signals);
});

landRoutes.post("/lands", requireAuth, rateLimitByUser(() => env.rateLimitPerUser), async (c) => {
  const authUser = c.get("authUser");

  const parsed = await validateBody(c, CreateLandSchema);
  if (!parsed.success) return parsed.response;
  // Solo campos validados por el schema. Las fotos se suben aparte.
  const data = parsed.data;

  const now = new Date().toISOString();
  const land: LandRecord = {
    id: `land_${crypto.randomUUID()}`,
    ownerId: authUser.id,
    title: data.title,
    description: data.description,
    area: data.area,
    allowedUses: data.allowedUses,
    photos: [],
    location: data.location,
    availability: data.availability ?? {},
    priceRule: data.priceRule,
    status: "draft",
    operation: data.operation ?? "alquiler",
    salePrice: data.salePrice,
    water: data.water,
    access: data.access,
    features: data.features ?? [],
    createdAt: now,
    updatedAt: now,
  };

  await Land.create(land);

  await createAudit({
    actor: authUser,
    entity: "land",
    action: "created",
    entityId: land.id,
  });

  return success(c, land, 201);
});

// ─── Fotos de terrenos (GridFS) ─────────────────────────────────────────

/** Sirve el binario de una foto. Público: los terrenos activos son públicos. */
landRoutes.get("/lands/:landId/photos/:fileId", async (c) => {
  const photo = await getLandPhoto(c.req.param("fileId"));
  if (!photo) {
    return failure(c, 404, "NOT_FOUND", "Photo not found");
  }
  // Las imágenes se embeben desde la web (otro origen en dev y en prod), así que
  // relajamos el CORP global (same-origin) a cross-origin solo para este binario.
  c.header("Cross-Origin-Resource-Policy", "cross-origin");
  return new Response(new Uint8Array(photo.buffer), {
    status: 200,
    headers: {
      "Content-Type": photo.contentType,
      "Content-Length": String(photo.buffer.length),
      // Las URLs son inmutables (id de archivo por foto): caché agresiva.
      "Cache-Control": "public, max-age=31536000, immutable",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
});

/** Sube una foto (multipart, campo `file`) a un terreno del que se es dueño. */
landRoutes.post("/lands/:landId/photos", requireAuth, rateLimitByUser(() => env.rateLimitPerUser), async (c) => {
  const authUser = c.get("authUser");
  const landId = c.req.param("landId");

  const current = clean<LandRecord>(
    (await Land.findOne({ id: landId, deletedAt: null }).lean()) as Record<string, unknown> | null,
  );
  if (!current) {
    return failure(c, 404, "NOT_FOUND", "Land not found");
  }
  if (!canMutateLand(authUser, current)) {
    return failure(c, 403, "FORBIDDEN", "Only owner or admin can add photos to this land");
  }

  const existing = current.photos ?? [];
  if (existing.length >= MAX_PHOTOS_PER_LAND) {
    return failure(
      c,
      422,
      "BUSINESS_RULE_VIOLATION",
      `A land can have at most ${MAX_PHOTOS_PER_LAND} photos`,
    );
  }

  const body = await c.req.parseBody();
  const file = body["file"];
  if (!(file instanceof File)) {
    return failure(c, 400, "VALIDATION_ERROR", "Missing 'file' in multipart body");
  }
  if (!(ALLOWED_CONTENT_TYPES as readonly string[]).includes(file.type)) {
    return failure(
      c,
      400,
      "VALIDATION_ERROR",
      `Unsupported image type: ${file.type || "unknown"}. Allowed: ${ALLOWED_CONTENT_TYPES.join(", ")}`,
    );
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return failure(c, 422, "BUSINESS_RULE_VIOLATION", "Image exceeds the 5 MB limit");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const fileId = await storeLandPhoto({
    landId,
    buffer,
    contentType: file.type,
    filename: file.name || "photo",
  });
  const url = photoUrl(landId, fileId);
  const photos = [...existing, url];

  await Land.updateOne({ id: landId }, { $set: { photos, updatedAt: new Date().toISOString() } });
  await createAudit({ actor: authUser, entity: "land", action: "updated", entityId: landId });

  return success(c, { url, photos }, 201);
});

/** Elimina una foto de un terreno del que se es dueño. */
landRoutes.delete("/lands/:landId/photos/:fileId", requireAuth, rateLimitByUser(() => env.rateLimitPerUser), async (c) => {
  const authUser = c.get("authUser");
  const landId = c.req.param("landId");
  const fileId = c.req.param("fileId");

  const current = clean<LandRecord>(
    (await Land.findOne({ id: landId, deletedAt: null }).lean()) as Record<string, unknown> | null,
  );
  if (!current) {
    return failure(c, 404, "NOT_FOUND", "Land not found");
  }
  if (!canMutateLand(authUser, current)) {
    return failure(c, 403, "FORBIDDEN", "Only owner or admin can remove photos from this land");
  }

  // La foto tiene que ser de ESTE terreno: sin comprobarlo, cualquiera podía
  // borrar fotos ajenas pasando su `fileId` por un terreno propio.
  const url = photoUrl(landId, fileId);
  const existing = current.photos ?? [];
  if (!existing.includes(url)) {
    return failure(c, 404, "NOT_FOUND", "Photo not found");
  }

  await deleteLandPhoto(fileId);
  const photos = existing.filter((p) => p !== url);

  await Land.updateOne({ id: landId }, { $set: { photos, updatedAt: new Date().toISOString() } });
  await createAudit({ actor: authUser, entity: "land", action: "updated", entityId: landId });

  return success(c, { photos });
});

landRoutes.patch("/lands/:landId", requireAuth, rateLimitByUser(() => env.rateLimitPerUser), async (c) => {
  const authUser = c.get("authUser");
  const landId = c.req.param("landId");

  const current = clean<LandRecord>(
    (await Land.findOne({ id: landId, deletedAt: null }).lean()) as Record<string, unknown> | null,
  );
  if (!current) {
    return failure(c, 404, "NOT_FOUND", "Land not found");
  }

  if (!canMutateLand(authUser, current)) {
    return failure(c, 403, "FORBIDDEN", "Only owner or admin can update this land");
  }

  const parsed = await validateBody(c, UpdateLandSchema);
  if (!parsed.success) return parsed.response;
  // `data` y no `raw`: con el cuerpo original el dueño podía fijar `verified`,
  // `status` o `deletedAt` a su antojo.
  const changes = {
    ...mergeLandUpdate(current, parsed.data),
    updatedAt: new Date().toISOString(),
  };
  const updated = { ...current, ...changes } as LandRecord;

  if (lacksMonthlyPrice(updated)) {
    return failure(c, 400, "VALIDATION_ERROR", "Invalid request data", [
      { field: "priceRule.pricePerMonth", message: "Precio debe ser mayor a 0" },
    ]);
  }

  await Land.updateOne({ id: landId }, { $set: changes });

  await createAudit({
    actor: authUser,
    entity: "land",
    action: "updated",
    entityId: updated.id,
  });

  return success(c, updated);
});

landRoutes.patch("/lands/:landId/status", requireAuth, rateLimitByUser(() => env.rateLimitPerUser), async (c) => {
  const authUser = c.get("authUser");
  const landId = c.req.param("landId");

  const current = clean<LandRecord>(
    (await Land.findOne({ id: landId, deletedAt: null }).lean()) as Record<string, unknown> | null,
  );
  if (!current) {
    return failure(c, 404, "NOT_FOUND", "Land not found");
  }

  if (!canMutateLand(authUser, current)) {
    return failure(c, 403, "FORBIDDEN", "Only owner or admin can update status");
  }

  const parsed = await validateBody(c, UpdateLandStatusSchema);
  if (!parsed.success) return parsed.response;
  const status = parsed.data.status;

  const { updated } = await changeLandStatus(current, status, authUser);

  return success(c, updated);
});

landRoutes.delete("/lands/:landId", requireAuth, rateLimitByUser(() => env.rateLimitPerUser), async (c) => {
  const authUser = c.get("authUser");
  const landId = c.req.param("landId");

  const current = clean<LandRecord>(
    (await Land.findOne({ id: landId, deletedAt: null }).lean()) as Record<string, unknown> | null,
  );
  if (!current) {
    return failure(c, 404, "NOT_FOUND", "Land not found");
  }

  if (!canMutateLand(authUser, current)) {
    return failure(c, 403, "FORBIDDEN", "Only owner or admin can delete this land");
  }

  // Borrado lógico, igual que en el servidor MCP: las solicitudes, pagos
  // y contratos del terreno conservan la referencia y se puede recuperar.
  const now = new Date();
  await Land.updateOne(
    { id: landId },
    { $set: { status: "inactive", deletedAt: now, updatedAt: now } },
  );

  await createAudit({
    actor: authUser,
    entity: "land",
    action: "deleted",
    entityId: landId,
  });

  return success(c, { deleted: true });
});

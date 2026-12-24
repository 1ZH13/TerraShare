import { Hono } from "hono";
import { UpdateProfileSchema } from "@terrashare/shared";

import { success } from "../lib/api-response";
import { validateBody } from "../lib/validate";
import { requireAdmin, requireAuth } from "../middleware/require-auth";
import { getStore } from "../store/in-memory-db";
import { User, Land, Review } from "../db/schemas";
import type { AppEnv } from "../types";

export const authRoutes = new Hono<AppEnv>();

authRoutes.get("/auth/me", requireAuth, (c) => {
  const authUser = c.get("authUser");
  return success(c, authUser);
});

/**
 * Perfil PÚBLICO de un propietario. Alimenta la tarjeta de confianza del
 * detalle de terreno con datos reales: nombre, verificación e indicadores
 * honestos (miembro desde, nº de publicaciones activas). No expone datos
 * sensibles (email, teléfono). Público: el detalle de terreno lo es.
 */
authRoutes.get("/users/:userId/public", async (c) => {
  const userId = c.req.param("userId");

  const user = await User.findOne({ clerkUserId: userId }).lean();
  const store = getStore();
  const memUser = store.users.get(userId);

  const displayName = user?.profile?.fullName ?? memUser?.profile?.fullName ?? "Propietario";
  const verified = user?.verified ?? false;
  const memberSince = user?.createdAt ? new Date(user.createdAt).toISOString() : null;

  // Nº de terrenos publicados (activos): señal de confianza real y barata.
  const activeLandsCount = await Land.countDocuments({ ownerId: userId, status: "active" });

  const reviews = await Review.find({ receiverId: userId }).select("rating").lean();
  const totalReviews = reviews.length;
  const averageRating = totalReviews > 0
    ? Number((reviews.reduce((acc, r) => acc + r.rating, 0) / totalReviews).toFixed(1))
    : 0;

  return success(c, {
    id: userId,
    displayName,
    verified,
    memberSince,
    activeLandsCount,
    averageRating,
    totalReviews,
  });
});

authRoutes.patch("/auth/profile", requireAuth, async (c) => {
  const authUser = c.get("authUser");

  const parsed = await validateBody(c, UpdateProfileSchema);
  if (!parsed.success) return parsed.response;
  const body = parsed.data;

  const store = getStore();
  const existing = store.users.get(authUser.id) ?? authUser;
  const nextProfile = {
    ...existing.profile,
    ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
    ...(body.phone !== undefined ? { phone: body.phone } : {}),
    ...(body.province !== undefined ? { province: body.province } : {}),
    ...(body.marketPreference !== undefined ? { marketPreference: body.marketPreference } : {}),
    ...(body.emailNotifications !== undefined ? { emailNotifications: body.emailNotifications } : {}),
    ...(body.showPhone !== undefined ? { showPhone: body.showPhone } : {}),
  };

  // Update the in-memory store (the source require-auth reads from).
  const updatedUser = { ...existing, profile: nextProfile };
  store.users.set(authUser.id, updatedUser);

  // Persist to Mongo. Upsert so el onboarding funciona aunque el usuario aún no
  // exista en Mongo; $setOnInsert cubre los campos requeridos del schema.
  await User.updateOne(
    { clerkUserId: authUser.id },
    {
      $set: { profile: nextProfile },
      $setOnInsert: {
        clerkUserId: authUser.id,
        email: authUser.email,
        role: authUser.role,
        status: authUser.status,
      },
    },
    { upsert: true },
  );

  return success(c, updatedUser);
});

authRoutes.get("/auth/admin/ping", requireAuth, requireAdmin, (c) => {
  return success(c, {
    allowed: true,
    role: "admin",
  });
});

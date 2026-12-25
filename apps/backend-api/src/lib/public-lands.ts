import { Land, Review, User } from "../db/schemas";
import { getStore } from "../store/in-memory-db";
import type { AuthContextUser } from "../types";

const HIDDEN_ACCOUNT = { $or: [{ status: "blocked" as const }, { deletedAt: { $ne: null } }] };

/**
 * Lo que se publica: terrenos activos de cuentas que no están bloqueadas ni eliminadas.
 * No mira `deletedAt`: borrar un terreno ya lo deja `inactive`, y ese filtro
 * obligaría a leer todos los terrenos para contarlos, en vez de solo el índice.
 */
export async function publishedLands(): Promise<Record<string, unknown>> {
  const hiddenOwners = await User.distinct("clerkUserId", HIDDEN_ACCOUNT);
  return { status: "active", ...(hiddenOwners.length > 0 ? { ownerId: { $nin: hiddenOwners } } : {}) };
}

/** La misma regla para un solo terreno, sin buscar a todas las cuentas ocultas. */
export async function isPublished(land: { status: string; ownerId: string }): Promise<boolean> {
  return land.status === "active" && !(await User.exists({ clerkUserId: land.ownerId, ...HIDDEN_ACCOUNT }));
}

/** Quita el id del dueño cuando mira un visitante: es su id de Clerk. */
export function landFor<T extends { ownerId: string }>(
  viewer: AuthContextUser | undefined,
  land: T,
): T | Omit<T, "ownerId"> {
  if (viewer) return land;
  const { ownerId: _, ...rest } = land;
  return rest;
}

/** Perfil público de una persona: señales de confianza, sin correo ni teléfono. */
export async function publicOwnerProfile(userId: string) {
  const user = await User.findOne({ clerkUserId: userId }).lean();
  const memUser = getStore().users.get(userId);
  const [activeLandsCount, reviews] = await Promise.all([
    Land.countDocuments({ ownerId: userId, status: "active", deletedAt: null }),
    Review.find({ receiverId: userId }).select("rating").lean(),
  ]);
  const totalReviews = reviews.length;

  return {
    id: userId,
    displayName: user?.profile?.fullName ?? memUser?.profile?.fullName ?? "Propietario",
    verified: user?.verified ?? false,
    memberSince: user?.createdAt ? new Date(user.createdAt).toISOString() : null,
    activeLandsCount,
    averageRating: totalReviews > 0
      ? Number((reviews.reduce((acc, r) => acc + r.rating, 0) / totalReviews).toFixed(1))
      : 0,
    totalReviews,
  };
}

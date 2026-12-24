import { Land, User } from "../db/schemas";
import { forgetSyncedUser } from "../middleware/require-auth";
import { getStore } from "../store/in-memory-db";
import { clerkUserIsGone, deleteClerkUser } from "./clerk-backend";

/** Quita los datos personales y retira los terrenos. Se puede repetir sin daño. */
async function anonymizeAccount(userId: string): Promise<void> {
  const now = new Date();
  await Land.updateMany(
    { ownerId: userId, deletedAt: null },
    { $set: { status: "inactive", deletedAt: now, updatedAt: now } },
  );
  const user = await User.findOne({ clerkUserId: userId });
  if (user) {
    user.email = `deleted_${user.id}@anonymized.local`;
    user.profile.fullName = "Usuario Eliminado";
    user.profile.phone = undefined;
    // Al final: `deletedAt` indica que no queda nada por hacer.
    user.deletedAt = now;
    user.deletionRequestedAt = undefined;
    await user.save();
  }
  // La copia en memoria conserva el nombre y el teléfono hasta reiniciar.
  getStore().users.delete(userId);
  forgetSyncedUser(userId);
}

/**
 * Elimina la cuenta en Clerk y después aquí. En ese orden, un fallo de Clerk deja
 * todo como estaba y la persona puede reintentarlo. La marca previa permite
 * terminar al arrancar si el proceso cae entre los dos pasos.
 *
 * @returns `false` si Clerk no la borró; en ese caso no ha cambiado nada.
 */
export async function deleteAccount(userId: string): Promise<boolean> {
  await User.updateOne({ clerkUserId: userId }, { deletionRequestedAt: new Date() });
  if (!(await deleteClerkUser(userId))) {
    await User.updateOne({ clerkUserId: userId }, { $unset: { deletionRequestedAt: 1 } });
    return false;
  }
  await anonymizeAccount(userId);
  return true;
}

/** Termina los borrados a medias. Solo toca cuentas que ya no existen en Clerk. */
export async function resumePendingDeletions(): Promise<void> {
  const pending = await User.find({ deletionRequestedAt: { $ne: null }, deletedAt: null })
    .select("clerkUserId")
    .lean();
  for (const { clerkUserId } of pending) {
    if (await clerkUserIsGone(clerkUserId)) await anonymizeAccount(clerkUserId);
  }
}

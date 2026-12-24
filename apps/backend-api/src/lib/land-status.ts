import { Land, type ILand } from "../db/schemas";
import { createAuditEvent, type AuditActor } from "../store/audit";
import { matchSavedSearches } from "./match-saved-searches";

/**
 * Cambia el estado de un terreno, avisa a las búsquedas guardadas y lo audita.
 *
 * `alerts` termina cuando se han enviado los avisos y nunca falla: la API no lo
 * espera, para no retrasar la respuesta.
 */
export async function changeLandStatus<L extends { id: string; status: string }, S extends string>(
  current: L,
  status: S,
  actor: AuditActor,
) {
  const updated = { ...current, status, updatedAt: new Date().toISOString() };

  await Land.findOneAndUpdate({ id: current.id }, { $set: { status, updatedAt: updated.updatedAt } });

  // Alertas de búsquedas guardadas (HU-99): se disparan al PUBLICARSE el
  // terreno (transición a `active`), no al crearlo en `draft`, y solo cuando
  // realmente cambia de estado, para no repetir avisos.
  const published = status === "active" && current.status !== "active";
  const alerts = published
    ? matchSavedSearches(updated as unknown as ILand).catch((err) =>
        console.error({
          level: "error",
          message: "Failed to match saved searches",
          landId: current.id,
          error: err instanceof Error ? err.message : String(err),
        }),
      )
    : Promise.resolve();

  await createAuditEvent({
    actor,
    entity: "land",
    action: "status_changed",
    entityId: current.id,
    metadata: { status },
  });

  return { updated, alerts };
}

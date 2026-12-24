import { Notification } from "../db/schemas";

type RentalRequestEvent = "received" | "approved" | "rejected" | "cancelled";

const TEXT: Record<RentalRequestEvent, (land: string) => { title: string; body: string }> = {
  received: (land) => ({ title: "Nueva solicitud recibida", body: `Recibiste una solicitud para "${land}".` }),
  approved: (land) => ({ title: "Solicitud aprobada", body: `El dueño de "${land}" aprobó tu solicitud.` }),
  rejected: (land) => ({ title: "Solicitud rechazada", body: `El dueño de "${land}" no pudo aceptar tu solicitud.` }),
  cancelled: (land) => ({ title: "Solicitud cancelada", body: `Se canceló la solicitud para "${land}".` }),
};

/**
 * Avisa a la otra parte de un cambio en una solicitud (SOL-02). La comparten la
 * API y el servidor MCP. Si falla no se deshace el cambio, que ya está guardado.
 */
export async function notifyRentalRequest(
  event: string,
  data: { land: { ownerId: string; title: string }; tenantId: string; actorId: string },
): Promise<void> {
  if (!(event in TEXT)) return;
  const kind = event as RentalRequestEvent;
  const { land, tenantId, actorId } = data;
  const recipients =
    kind === "received"
      ? [land.ownerId]
      : kind === "cancelled"
        ? [land.ownerId, tenantId].filter((id) => id !== actorId)
        : [tenantId];
  try {
    await Notification.create(
      recipients.map((userId) => ({
        id: crypto.randomUUID(),
        userId,
        type: `request_${kind}`,
        ...TEXT[kind](land.title),
        read: false,
      })),
    );
  } catch (error) {
    console.error("[notifications] No se pudo avisar de la solicitud:", error);
  }
}

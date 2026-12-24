import { Contract, RentalRequest } from "../db/schemas";
import { createAuditEvent, type AuditActor } from "../store/audit";

/**
 * Deshace el trato tras un reembolso TOTAL: cancela el contrato y la
 * solicitud de alquiler asociados para que ningún registro diga que el acuerdo
 * sigue en pie cuando el dinero ya se devolvió entero.
 *
 * Reglas:
 *  - Contrato en `draft` o `active` → `cancelled`. Uno ya `completed` NO se
 *    toca: el alquiler ya ocurrió, y el reembolso es una corrección financiera
 *    posterior, no una marcha atrás del servicio prestado.
 *  - Solicitud de alquiler en cualquier estado no terminal → `cancelled`.
 *
 * Idempotente: si ya están cancelados no hace nada. Cada cambio deja rastro en
 * la bitácora, atribuido a quien hizo el reembolso.
 */
export async function voidAgreementAfterFullRefund(
  payment: { id: string; contractId?: string; rentalRequestId: string },
  actor: AuditActor,
): Promise<void> {
  // El contrato se vincula por `rentalRequestId` (así lo crea el flujo de pago);
  // `payment.contractId` hoy no se rellena, pero se respeta si algún día lo hace.
  const contract = payment.contractId
    ? await Contract.findOne({ id: payment.contractId }).lean()
    : await Contract.findOne({ rentalRequestId: payment.rentalRequestId }).lean();

  if (contract && (contract.status === "draft" || contract.status === "active")) {
    await Contract.updateOne(
      { id: contract.id },
      { status: "cancelled", updatedAt: new Date() },
    );
    await createAuditEvent({
      actor,
      entity: "contract",
      action: "cancelled",
      entityId: contract.id,
      metadata: { from: contract.status, to: "cancelled", reason: "full_refund", paymentId: payment.id },
    });
  }

  const request = await RentalRequest.findOne({ id: payment.rentalRequestId }).lean();
  if (request && request.status !== "cancelled" && request.status !== "rejected") {
    await RentalRequest.updateOne(
      { id: request.id },
      { status: "cancelled", updatedAt: new Date() },
    );
    await createAuditEvent({
      actor,
      entity: "rental_request",
      action: "cancelled",
      entityId: request.id,
      metadata: { from: request.status, to: "cancelled", reason: "full_refund", paymentId: payment.id },
    });
  }
}

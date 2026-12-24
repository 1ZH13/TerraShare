import type Stripe from "stripe";

import { Payment, RentalRequest } from "../db/schemas";
import { withRequestLock } from "./payments-lock";
import {
  closeOpenPayments,
  discardPayment,
  findUnsettledPayments,
  PAID_STATUSES,
  PaymentInProgressError,
} from "./payments-open-session";
import { canTransition } from "./rental-transitions";

/**
 * Cancela una solicitud cerrando antes sus pagos abiertos: si no, la página de
 * Stripe seguiría activa y se podría pagar algo ya cancelado. Comparte el bloqueo
 * de los pagos, así que no puede cruzarse con uno que se esté abriendo.
 *
 * Lanza `PaymentInProgressError` si ya se cobró o se está cobrando.
 * @returns `false` si entretanto dejó de poder cancelarse.
 */
export async function cancelRentalRequest(
  stripe: Stripe | null,
  requestId: string,
): Promise<boolean> {
  return withRequestLock(requestId, async () => {
    const current = await RentalRequest.findOne({ id: requestId }).select("status").lean();
    if (!current || !canTransition(current.status, "cancelled")) return false;

    if (stripe) {
      await closeOpenPayments(stripe, requestId);
    } else {
      if (await Payment.exists({ rentalRequestId: requestId, status: { $in: PAID_STATUSES } })) {
        throw new PaymentInProgressError();
      }
      for (const payment of await findUnsettledPayments(requestId)) await discardPayment(payment.id);
    }

    const { modifiedCount } = await RentalRequest.updateOne(
      { id: requestId, status: current.status },
      { status: "cancelled", updatedAt: new Date() },
    );
    return modifiedCount === 1;
  });
}

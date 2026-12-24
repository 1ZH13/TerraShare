import type Stripe from "stripe";

import { Payment } from "../db/schemas";
import {
  stripeChargeCurrency,
  toStripeMinorUnits,
  type PaymentBreakdown,
} from "./payments-money";

/** Estados de Stripe en los que el arrendatario aún puede completar el intento. */
export const RESUMABLE_STATUSES = new Set([
  "requires_payment_method",
  "requires_confirmation",
  "requires_action",
]);

export type OpenIntent =
  | { kind: "none" }
  /** Stripe ya está cobrando: abrir otro intento podría cobrar dos veces. */
  | { kind: "in_progress" }
  | { kind: "resumed"; paymentId: string; clientSecret: string | null };

/**
 * Busca el último intento sin resolver de una solicitud para continuarlo en vez
 * de crear otro. Si el importe cambió entretanto, lo actualiza en Stripe. Un
 * pago `failed` también sirve: Stripe deja reintentar con el mismo intento.
 */
export async function resumeOpenIntent(
  stripe: Stripe,
  rentalRequestId: string,
  breakdown: PaymentBreakdown,
): Promise<OpenIntent> {
  const payment = await Payment.findOne({
    rentalRequestId,
    status: { $in: ["pending", "processing", "failed"] },
    stripePaymentIntentId: { $exists: true, $ne: null },
    // Los de Checkout tienen su propia página de pago.
    stripeSessionId: null,
  })
    .sort({ createdAt: -1 })
    .lean();
  if (!payment?.stripePaymentIntentId) return { kind: "none" };

  let intent: Stripe.PaymentIntent;
  try {
    intent = await stripe.paymentIntents.retrieve(payment.stripePaymentIntentId);
  } catch (err) {
    // P. ej. tras cambiar de cuenta de Stripe: ese intento ya no sirve.
    if ((err as { code?: string }).code === "resource_missing") return { kind: "none" };
    throw err;
  }

  if (intent.status === "canceled") return { kind: "none" };
  if (!RESUMABLE_STATUSES.has(intent.status)) return { kind: "in_progress" };

  if (payment.amount !== breakdown.grossAmount || payment.currency !== breakdown.currency) {
    await stripe.paymentIntents.update(intent.id, {
      amount: toStripeMinorUnits(breakdown.grossAmount),
      currency: stripeChargeCurrency(breakdown.currency),
      metadata: {
        presentmentCurrency: breakdown.currency,
        platformFeeAmount: String(breakdown.platformFeeAmount),
        netAmount: String(breakdown.netAmount),
      },
    });
    await Payment.updateOne(
      { id: payment.id },
      {
        amount: breakdown.grossAmount,
        currency: breakdown.currency,
        platformFeeAmount: breakdown.platformFeeAmount,
        netAmount: breakdown.netAmount,
        settlementCurrency: breakdown.settlementCurrency,
      },
    );
  }

  return { kind: "resumed", paymentId: payment.id, clientSecret: intent.client_secret };
}

const locks = new Map<string, Promise<unknown>>();

/**
 * Ejecuta en serie las tareas de una misma solicitud. Vale para una sola
 * instancia de la API, que es como se despliega.
 */
export async function withRequestLock<T>(requestId: string, task: () => Promise<T>): Promise<T> {
  const previous = locks.get(requestId) ?? Promise.resolve();
  const current = previous.catch(() => {}).then(task);
  locks.set(requestId, current);
  try {
    return await current;
  } finally {
    if (locks.get(requestId) === current) locks.delete(requestId);
  }
}

import type Stripe from "stripe";

import { Payment, type PaymentStatus } from "../db/schemas";
import { RESUMABLE_STATUSES } from "./payments-open-intent";

/** Prefijo de las sesiones simuladas, que Stripe no conoce. */
export const DEV_SESSION_PREFIX = "cs_dev_";

/** Un pago `failed` sigue contando: Stripe deja reintentar en la misma sesión. */
export const UNSETTLED_STATUSES: PaymentStatus[] = ["pending", "processing", "failed"];

/** Pagos ya cobrados, aunque se haya devuelto una parte. */
export const PAID_STATUSES: PaymentStatus[] = ["paid", "partially_refunded"];

export type OpenPayment = {
  id: string;
  status: string;
  amount: number;
  currency: string;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  checkoutUrl?: string;
};

type PaymentState =
  /** Ya no se puede pagar con él. */
  | { kind: "gone" }
  /** Stripe está cobrando o ya cobró: abrir otro podría cobrar dos veces. */
  | { kind: "charging" }
  | { kind: "open"; checkoutUrl?: string; close: () => Promise<unknown> };

export class PaymentInProgressError extends Error {
  constructor() {
    super("Ya hay un pago en curso para esta solicitud");
  }
}

/** Consulta a Stripe en qué punto está un pago sin resolver. */
async function readPaymentState(stripe: Stripe, payment: OpenPayment): Promise<PaymentState> {
  const { stripeSessionId: sessionId, stripePaymentIntentId: intentId } = payment;

  try {
    if (sessionId && !sessionId.startsWith(DEV_SESSION_PREFIX)) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.status === "open") {
        return {
          kind: "open",
          checkoutUrl: session.url ?? undefined,
          close: () => stripe.checkout.sessions.expire(sessionId),
        };
      }
      // Un método de pago diferido puede fallar después de completar la sesión.
      const failedLater = payment.status === "failed" && session.payment_status !== "paid";
      return session.status === "expired" || failedLater ? { kind: "gone" } : { kind: "charging" };
    }

    // Pago empezado en la web: no tiene sesión, solo el intento.
    if (!sessionId && intentId) {
      const intent = await stripe.paymentIntents.retrieve(intentId);
      if (intent.status === "canceled") return { kind: "gone" };
      return RESUMABLE_STATUSES.has(intent.status)
        ? { kind: "open", close: () => stripe.paymentIntents.cancel(intentId) }
        : { kind: "charging" };
    }
  } catch (err) {
    if ((err as { code?: string }).code !== "resource_missing") throw err;
  }
  return { kind: "gone" };
}

/** Marca como fallido un pago abandonado, salvo que se haya cobrado entretanto. */
export async function discardPayment(paymentId: string): Promise<void> {
  await Payment.updateOne(
    { id: paymentId, status: { $in: UNSETTLED_STATUSES } },
    { status: "failed", updatedAt: new Date() },
  );
}

async function closePayment(
  stripe: Stripe,
  payment: OpenPayment,
  close: () => Promise<unknown>,
): Promise<void> {
  try {
    await close();
  } catch (err) {
    // Pudo completarse o caducar justo ahora: manda lo que diga Stripe.
    const state = await readPaymentState(stripe, payment);
    if (state.kind === "charging") throw new PaymentInProgressError();
    if (state.kind === "open") throw err;
  }
}

/** Pagos sin resolver de una solicitud, del más reciente al más antiguo. */
export function findUnsettledPayments(requestId: string): Promise<OpenPayment[]> {
  return Payment.find({ rentalRequestId: requestId, status: { $in: UNSETTLED_STATUSES } })
    .sort({ createdAt: -1 })
    .lean<OpenPayment[]>()
    .exec();
}

/**
 * Cierra en Stripe los pagos abiertos de una solicitud, para que nunca haya dos
 * que se puedan cobrar. Con `canReuse` conserva y devuelve la página de pago más
 * reciente que cumpla. Lanza `PaymentInProgressError` si alguno se está cobrando o
 * ya se cobró.
 * Hay que llamarla dentro de `withRequestLock`.
 */
export async function closeOpenPayments(
  stripe: Stripe,
  requestId: string,
  options: { canReuse?: (payment: OpenPayment) => boolean; onlySessions?: boolean } = {},
): Promise<OpenPayment | null> {
  if (await Payment.exists({ rentalRequestId: requestId, status: { $in: PAID_STATUSES } })) {
    throw new PaymentInProgressError();
  }

  const payments = (await findUnsettledPayments(requestId)).filter(
    (payment) => !options.onlySessions || payment.stripeSessionId,
  );

  const states: { payment: OpenPayment; state: PaymentState }[] = [];
  for (const payment of payments) {
    states.push({ payment, state: await readPaymentState(stripe, payment) });
  }
  if (states.some(({ state }) => state.kind === "charging")) throw new PaymentInProgressError();

  let reusable: OpenPayment | null = null;
  for (const { payment, state } of states) {
    if (state.kind === "open") {
      if (!reusable && state.checkoutUrl && options.canReuse?.(payment)) {
        reusable = { ...payment, checkoutUrl: state.checkoutUrl };
        continue;
      }
      await closePayment(stripe, payment, state.close);
    }
    if (payment.status !== "failed") await discardPayment(payment.id);
  }
  return reusable;
}

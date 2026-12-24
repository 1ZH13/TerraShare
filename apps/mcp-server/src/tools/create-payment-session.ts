import { z, type ZodRawShape } from "zod";
import { CreateCheckoutSessionSchema } from "@terrashare/shared";

import { Payment, RentalRequest } from "@backend/db/schemas";
import { createAuditEvent } from "@backend/store/audit";
import {
  buildCheckoutSessionParams,
  computePaymentAmount,
  extractPaymentIntentId,
} from "@backend/lib/payments-checkout";
import { computePaymentBreakdown, type PaymentBreakdown } from "@backend/lib/payments-money";
import { RESUMABLE_STATUSES, withRequestLock } from "@backend/lib/payments-open-intent";
import type { ActingUser } from "../context";
import { canInitiatePayment } from "../permissions";
import { getStripeClient, platformFeeBps, stripeToolError, type StripeClient } from "../lib/stripe";
import { ToolError, type ToolDefinition } from "./define-tool";

/**
 * Tool HU-77: Crear una sesión de pago. Espeja
 * `POST /payments/checkout-session`: valida forma con el MISMO
 * `CreateCheckoutSessionSchema`, verifica que el que actúa sea el arrendatario
 * (o admin) y que la solicitud sea PAGABLE, crea el pago y una sesión de Stripe
 * (o un fallback de desarrollo), y devuelve el `checkoutUrl` — **sin exponer
 * secretos de Stripe** (solo la URL pública de checkout y los ids de sesión).
 *
 * A diferencia de la ruta REST, que depende de la cabecera `Idempotency-Key`,
 * repetir la llamada continúa la sesión que ya estaba abierta: un cliente MCP
 * reintenta con facilidad y no debe dejar varias páginas de pago cobrables.
 */

// El `inputSchema` que anuncia el SDK se declara con el Zod local (con
// `.describe()`); la validación real la hace `CreateCheckoutSessionSchema.parse`.
// Tipado como `ZodRawShape` para que `TOOLS` unifique en server.ts.
export const createPaymentSessionInput: ZodRawShape = {
  rentalRequestId: z.string().min(1).describe("ID de la solicitud a pagar"),
  currency: z.enum(["USD", "PAB"]).describe("Moneda de presentación"),
  successUrl: z.string().url().describe("URL de retorno tras el pago exitoso"),
  cancelUrl: z.string().url().describe("URL de retorno si se cancela el pago"),
};

/** Estados en los que una solicitud es pagable. */
const PAYABLE_STATUSES = ["approved", "pending_payment"];

/** Prefijo de las sesiones simuladas, que Stripe no conoce. */
const DEV_SESSION_PREFIX = "cs_dev_";

/** Resultado de la tool: nunca incluye secretos de Stripe. */
export interface PaymentSessionResult {
  paymentId: string;
  stripeSessionId?: string;
  checkoutUrl?: string;
  status: string;
  amount: number;
  currency: string;
  /** `true` si se devolvió la sesión que ya estaba abierta. */
  reused: boolean;
}

/** Un pago `failed` sigue contando: Stripe deja reintentar en la misma sesión. */
const UNSETTLED_STATUSES = ["pending", "processing", "failed"];
const PAID_STATUSES = ["paid", "partially_refunded"];

const IN_PROGRESS = "Ya hay un pago en curso para esta solicitud";

type OpenPayment = {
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

/** Consulta a Stripe en qué punto está un pago sin resolver. */
async function readPaymentState(stripe: StripeClient, payment: OpenPayment): Promise<PaymentState> {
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
    if ((err as { code?: string }).code !== "resource_missing") throw stripeToolError(err);
  }
  return { kind: "gone" };
}

/** Marca como fallido un pago abandonado, salvo que se haya cobrado entretanto. */
async function discardPayment(paymentId: string): Promise<void> {
  await Payment.updateOne(
    { id: paymentId, status: { $in: UNSETTLED_STATUSES } },
    { status: "failed", updatedAt: new Date() },
  );
}

async function closePayment(
  stripe: StripeClient,
  payment: OpenPayment,
  close: () => Promise<unknown>,
): Promise<void> {
  try {
    await close();
  } catch (err) {
    // Pudo completarse o caducar justo ahora: manda lo que diga Stripe.
    const state = await readPaymentState(stripe, payment);
    if (state.kind === "charging") throw new ToolError(IN_PROGRESS);
    if (state.kind === "open") throw stripeToolError(err);
  }
}

/**
 * Devuelve el pago abierto que se puede continuar, si lo hay, y cierra los demás.
 * Así una solicitud nunca tiene dos páginas de pago que se puedan cobrar.
 */
async function reuseOpenPayment(
  stripe: StripeClient | null,
  requestId: string,
  breakdown: PaymentBreakdown,
): Promise<OpenPayment | null> {
  const payments = await Payment.find({
    rentalRequestId: requestId,
    status: { $in: UNSETTLED_STATUSES },
  })
    .sort({ createdAt: -1 })
    .lean<OpenPayment[]>();

  const isCurrent = (payment: OpenPayment) =>
    payment.amount === breakdown.grossAmount && payment.currency === breakdown.currency;

  if (!stripe) {
    // Sin Stripe solo hay pagos simulados, que no se cobran.
    const simulated = payments.filter(
      (p) => p.status !== "failed" && p.stripeSessionId?.startsWith(DEV_SESSION_PREFIX),
    );
    const reusable = simulated.find(isCurrent) ?? null;
    for (const payment of simulated) {
      if (payment !== reusable) await discardPayment(payment.id);
    }
    return reusable;
  }

  const states: { payment: OpenPayment; state: PaymentState }[] = [];
  for (const payment of payments) {
    states.push({ payment, state: await readPaymentState(stripe, payment) });
  }
  if (states.some(({ state }) => state.kind === "charging")) throw new ToolError(IN_PROGRESS);

  let reusable: OpenPayment | null = null;
  for (const { payment, state } of states) {
    if (state.kind === "open") {
      if (!reusable && state.checkoutUrl && isCurrent(payment)) {
        reusable = { ...payment, checkoutUrl: state.checkoutUrl };
        continue;
      }
      await closePayment(stripe, payment, state.close);
    }
    if (payment.status !== "failed") await discardPayment(payment.id);
  }
  return reusable;
}

/** Abre la página de pago en Stripe y la guarda en el pago. */
async function openStripeSession(
  stripe: StripeClient,
  paymentId: string,
  params: Parameters<StripeClient["checkout"]["sessions"]["create"]>[0],
): Promise<void> {
  let sessionId: string | undefined;
  try {
    const session = await stripe.checkout.sessions
      .create(params, { idempotencyKey: paymentId })
      .catch((err: unknown) => {
        throw stripeToolError(err);
      });
    sessionId = session.id;
    await Payment.updateOne(
      { id: paymentId },
      {
        stripeSessionId: session.id,
        stripePaymentIntentId: extractPaymentIntentId(session.payment_intent),
        checkoutUrl: session.url ?? undefined,
      },
    );
  } catch (err) {
    // Sin esto quedaría un pago pendiente que nadie puede completar.
    if (sessionId) await stripe.checkout.sessions.expire(sessionId).catch(() => {});
    await discardPayment(paymentId);
    throw err;
  }
}

/**
 * Lógica pura (testeable): valida, verifica permiso y pagabilidad, continúa la
 * sesión abierta o crea otra (Stripe real o simulada) y deja la solicitud en
 * `pending_payment`. Las llamadas de una misma solicitud van en serie.
 */
export async function createPaymentSession(
  rawInput: unknown,
  actingUser: Pick<ActingUser, "id" | "role">,
): Promise<PaymentSessionResult> {
  const data = CreateCheckoutSessionSchema.parse(rawInput ?? {});

  return withRequestLock(data.rentalRequestId, async () => {
    const request = await RentalRequest.findOne({ id: data.rentalRequestId }).lean();
    if (!request) throw new ToolError("Solicitud no encontrada");

    // Misma regla que la API REST: solo el arrendatario (o un admin).
    if (!canInitiatePayment(actingUser as ActingUser, request)) {
      throw new ToolError("Solo el arrendatario o un admin pueden iniciar el pago");
    }

    if (!PAYABLE_STATUSES.includes(request.status)) {
      throw new ToolError("La solicitud no es pagable en su estado actual");
    }

    if (await Payment.exists({ rentalRequestId: request.id, status: { $in: PAID_STATUSES } })) {
      throw new ToolError("La solicitud ya está pagada");
    }

    const amount = await computePaymentAmount(request.id);
    const breakdown = computePaymentBreakdown(amount, data.currency, platformFeeBps());
    const stripe = getStripeClient();

    const open = await reuseOpenPayment(stripe, request.id, breakdown);
    const paymentId = open?.id ?? `pay_${crypto.randomUUID()}`;

    if (open) {
      await Payment.updateOne(
        { id: open.id, status: { $in: UNSETTLED_STATUSES } },
        { status: "pending", checkoutUrl: open.checkoutUrl, updatedAt: new Date() },
      );
    } else {
      await Payment.create({
        id: paymentId,
        rentalRequestId: request.id,
        amount: breakdown.grossAmount,
        currency: data.currency,
        platformFeeAmount: breakdown.platformFeeAmount,
        netAmount: breakdown.netAmount,
        settlementCurrency: breakdown.settlementCurrency,
        status: "pending",
        // Simulación de desarrollo (sin clave real de Stripe): igual que el backend.
        ...(stripe
          ? {}
          : {
              stripeSessionId: `${DEV_SESSION_PREFIX}${crypto.randomUUID()}`,
              checkoutUrl: data.successUrl,
            }),
      });

      if (stripe) {
        await openStripeSession(
          stripe,
          paymentId,
          buildCheckoutSessionParams({
            paymentId,
            rentalRequestId: request.id,
            breakdown,
            successUrl: data.successUrl,
            cancelUrl: data.cancelUrl,
          }),
        );
      }
    }

    // El filtro evita deshacer un cobro que llegó mientras tanto.
    await RentalRequest.updateOne(
      { id: request.id, status: { $in: PAYABLE_STATUSES } },
      { status: "pending_payment", updatedAt: new Date() },
    );

    if (!open) {
      await createAuditEvent({
        actor: { id: actingUser.id, role: actingUser.role },
        entity: "payment",
        action: "created",
        entityId: paymentId,
        metadata: { rentalRequestId: request.id, amount, currency: data.currency },
      });
    }

    const payment = await Payment.findOne({ id: paymentId }).lean();
    return {
      paymentId,
      stripeSessionId: payment?.stripeSessionId,
      checkoutUrl: payment?.checkoutUrl,
      status: payment?.status ?? "pending",
      amount: breakdown.grossAmount,
      currency: data.currency,
      reused: open !== null,
    };
  });
}

/**
 * Definición de la tool. `requires: "user"` → necesita identidad; el permiso por
 * recurso (arrendatario/admin) lo aplica `canInitiatePayment`.
 */
export const createPaymentSessionTool: ToolDefinition<typeof createPaymentSessionInput> = {
  name: "create_payment_session",
  title: "Crear sesión de pago",
  description:
    "Genera un enlace de pago (checkoutUrl) para una solicitud pagable, a nombre del arrendatario autenticado, o devuelve el que ya estaba abierto si el importe y la moneda no cambiaron. No expone secretos de Stripe. Acción sensible: requiere confirm: true. Devuelve el checkoutUrl y el estado del pago.",
  inputSchema: createPaymentSessionInput,
  requires: "user",
  // Capa A: confirmación explícita. La propiedad (C) ya la aplica
  // `canInitiatePayment`; el resultado nunca incluye secretos de Stripe (G).
  sensitive: { confirm: true },
  handler: (args, ctx) => {
    const actingUser = ctx.actingUser as ActingUser;
    return createPaymentSession(args, { id: actingUser.id, role: actingUser.role });
  },
};

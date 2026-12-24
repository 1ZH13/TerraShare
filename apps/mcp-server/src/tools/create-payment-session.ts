import { z, type ZodRawShape } from "zod";
import { CreateCheckoutSessionSchema } from "@terrashare/shared";

import { Payment, RentalRequest, type RentalRequestStatus } from "@backend/db/schemas";
import { createAuditEvent } from "@backend/store/audit";
import {
  buildCheckoutSessionParams,
  computePaymentAmount,
  extractPaymentIntentId,
} from "@backend/lib/payments-checkout";
import { computePaymentBreakdown, type PaymentBreakdown } from "@backend/lib/payments-money";
import { withRequestLock } from "@backend/lib/payments-lock";
import {
  closeOpenPayments,
  DEV_SESSION_PREFIX,
  discardPayment,
  findUnsettledPayments,
  PAID_STATUSES,
  PaymentInProgressError,
  UNSETTLED_STATUSES,
  type OpenPayment,
} from "@backend/lib/payments-open-session";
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
const PAYABLE_STATUSES: RentalRequestStatus[] = ["approved", "pending_payment"];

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


/**
 * Devuelve el pago abierto que se puede continuar, si lo hay, y cierra los demás.
 * Así una solicitud nunca tiene dos páginas de pago que se puedan cobrar.
 */
async function reuseOpenPayment(
  stripe: StripeClient | null,
  requestId: string,
  breakdown: PaymentBreakdown,
): Promise<OpenPayment | null> {
  const isCurrent = (payment: OpenPayment) =>
    payment.amount === breakdown.grossAmount && payment.currency === breakdown.currency;

  if (!stripe) {
    // Sin Stripe solo hay pagos simulados, que no se cobran.
    const simulated = (await findUnsettledPayments(requestId)).filter(
      (p) => p.status !== "failed" && p.stripeSessionId?.startsWith(DEV_SESSION_PREFIX),
    );
    const reusable = simulated.find(isCurrent) ?? null;
    for (const payment of simulated) {
      if (payment !== reusable) await discardPayment(payment.id);
    }
    return reusable;
  }

  try {
    return await closeOpenPayments(stripe, requestId, { canReuse: isCurrent });
  } catch (err) {
    if (err instanceof PaymentInProgressError) throw new ToolError(err.message);
    throw stripeToolError(err);
  }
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
 * `pending_payment`. Las llamadas de una misma solicitud van en serie,
 * también con las de la API.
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
    const before = await RentalRequest.findOneAndUpdate(
      { id: request.id, status: { $in: PAYABLE_STATUSES } },
      { status: "pending_payment", updatedAt: new Date() },
      { returnDocument: "before" },
    ).lean();
    if (before && before.status !== "pending_payment") {
      await createAuditEvent({
        actor: { id: actingUser.id, role: actingUser.role },
        entity: "rental_request",
        action: "status_changed",
        entityId: request.id,
        metadata: { from: before.status, to: "pending_payment" },
      });
    }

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

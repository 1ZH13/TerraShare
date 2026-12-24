import { createStripeClient } from "@backend/lib/stripe-client";
import { mapStripeError } from "@backend/lib/stripe-errors";
import { ToolError } from "../tools/define-tool";

/**
 * Stripe para las tools. La configuración se lee de `process.env` porque
 * `@backend/config/env` valida Clerk al cargarse y el servidor MCP corre sin él.
 * Sin una clave de verdad no hay cliente y las tools simulan el pago.
 */

export type StripeClient = NonNullable<ReturnType<typeof createStripeClient>>;

let stripeClient: StripeClient | null = null;
let testStripeClient: StripeClient | null = null;

export function getStripeClient(): StripeClient | null {
  if (testStripeClient) return testStripeClient;
  stripeClient ??= createStripeClient(process.env.STRIPE_SECRET_KEY);
  return stripeClient;
}

/** Inyecta un cliente de Stripe falso (solo para tests). */
export function __setStripeClientForTests(fake: StripeClient | null): void {
  testStripeClient = fake;
}

/** Comisión de plataforma en basis points (default 5% = 500 bps), como el backend. */
export function platformFeeBps(): number {
  const raw = Number(process.env.STRIPE_PLATFORM_FEE_BPS);
  if (!Number.isFinite(raw) || raw < 0 || raw > 10000) return 500;
  return Math.trunc(raw);
}

/** Fallos de nuestra cuenta o credenciales: su texto no es para el cliente. */
const INTERNAL_TYPES = new Set(["StripeAuthenticationError", "StripePermissionError"]);

/** Traduce un fallo de Stripe a un mensaje legible; el detalle va a stderr. */
export function stripeToolError(err: unknown): ToolError {
  console.error("[mcp-server] Stripe:", err);
  if (INTERNAL_TYPES.has(String((err as { type?: unknown } | null)?.type))) {
    return new ToolError("El pago no está disponible: revisa la configuración de Stripe del servidor.");
  }
  return new ToolError(mapStripeError(err).message);
}

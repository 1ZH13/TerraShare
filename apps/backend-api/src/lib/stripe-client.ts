import Stripe from "stripe";

/** Versión de la API de Stripe con la que trabaja todo el proyecto. */
export const STRIPE_API_VERSION = "2026-03-25.dahlia";

/** Crea el cliente, o devuelve `null` si no hay una clave de verdad. */
export function createStripeClient(secretKey: string | undefined): Stripe | null {
  if (!secretKey || secretKey === "sk_test_placeholder") return null;
  return new Stripe(secretKey, { apiVersion: STRIPE_API_VERSION });
}

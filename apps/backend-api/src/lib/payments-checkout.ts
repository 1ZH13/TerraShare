import type Stripe from "stripe";

import { Land, RentalRequest } from "../db/schemas";
import {
  stripeChargeCurrency,
  toStripeMinorUnits,
  type PaymentBreakdown,
} from "./payments-money";

/** Importe que corresponde cobrar por una solicitud. */
export async function computePaymentAmount(rentalRequestId: string, fallback = 1000) {
  const request = await RentalRequest.findOne({ id: rentalRequestId }).lean();
  if (!request) return fallback;

  const land = await Land.findOne({ id: request.landId }).lean();

  // Compra/venta: se cobra la oferta acordada, o el precio de venta del
  // terreno como respaldo. El alquiler cobra el precio mensual (primer mes).
  if (request.operation === "venta") {
    return request.offerAmount ?? land?.salePrice ?? fallback;
  }

  return land?.priceRule?.pricePerMonth ?? fallback;
}

/** Id del PaymentIntent, venga como texto o como objeto. */
export function extractPaymentIntentId(
  paymentIntent: string | { id?: string } | null | undefined,
): string | undefined {
  if (typeof paymentIntent === "string") {
    return paymentIntent;
  }

  if (paymentIntent && typeof paymentIntent === "object" && typeof paymentIntent.id === "string") {
    return paymentIntent.id;
  }

  return undefined;
}

/** Datos de la página de pago de Stripe para una solicitud. */
export function buildCheckoutSessionParams(input: {
  paymentId: string;
  rentalRequestId: string;
  breakdown: PaymentBreakdown;
  successUrl: string;
  cancelUrl: string;
}): Stripe.Checkout.SessionCreateParams {
  const { paymentId, rentalRequestId, breakdown } = input;
  const metadata = {
    paymentId,
    rentalRequestId,
    presentmentCurrency: breakdown.currency,
    platformFeeAmount: String(breakdown.platformFeeAmount),
    netAmount: String(breakdown.netAmount),
  };

  return {
    mode: "payment",
    client_reference_id: paymentId,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: stripeChargeCurrency(breakdown.currency),
          unit_amount: toStripeMinorUnits(breakdown.grossAmount),
          product_data: { name: `TerraShare rental ${rentalRequestId}` },
        },
      },
    ],
    metadata,
    payment_intent_data: { metadata },
  };
}

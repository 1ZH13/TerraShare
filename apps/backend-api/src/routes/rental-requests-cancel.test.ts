import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type Stripe from "stripe";

import { Land, Notification, Payment, RentalRequest } from "../db/schemas";
import { requestJson } from "../lib/http-test-utils";
import { __setStripeClientForTests } from "./payments";

const OWNER = "cancel_owner";
const TENANT = "cancel_tenant";
const REQUEST = "cancel_request";

const cancel = () =>
  requestJson(`/api/v1/rental-requests/${REQUEST}/status`, {
    method: "PATCH", headers: { "x-dev-user-id": TENANT }, body: { status: "cancelled" },
  });
const statusOf = async () => (await RentalRequest.findOne({ id: REQUEST }).lean())?.status;

/** Página de pago ya abierta en Stripe, en el estado indicado. */
const openCheckout = (session: { status: string; payment_status: string }, fails = false) => {
  __setStripeClientForTests({
    checkout: {
      sessions: {
        retrieve: async () => {
          if (fails) throw new Error("Stripe no responde");
          return session;
        },
        expire: async () => Object.assign(session, { status: "expired" }),
      },
    },
  } as unknown as Stripe);
  return session;
};

const clean = async () => {
  __setStripeClientForTests(null);
  await Promise.all([
    RentalRequest.deleteMany({ id: REQUEST }), Payment.deleteMany({ rentalRequestId: REQUEST }),
    Land.deleteMany({ id: "cancel_land" }), Notification.deleteMany({ userId: { $in: [OWNER, TENANT] } }),
  ]);
};

beforeEach(async () => {
  await clean();
  await Land.collection.insertOne({
    id: "cancel_land", ownerId: OWNER, title: "Finca", status: "active", deletedAt: null,
  } as never);
  await RentalRequest.create({
    id: REQUEST, landId: "cancel_land", tenantId: TENANT, operation: "alquiler", status: "pending_payment",
    period: { startDate: "2099-01-01", endDate: "2099-06-30" }, intendedUse: "ganaderia",
  });
  await Payment.create({
    id: "cancel_payment", rentalRequestId: REQUEST, amount: 100, currency: "USD",
    status: "pending", stripeSessionId: "cs_test_cancel",
  });
});
afterEach(clean);

describe("cancelar una solicitud con el pago abierto (ALQ-06)", () => {
  it("cierra la página de pago para que ya no se pueda cobrar", async () => {
    const session = openCheckout({ status: "open", payment_status: "unpaid" });
    expect((await cancel()).response.status).toBe(200);
    expect(session.status).toBe("expired");
    expect(await statusOf()).toBe("cancelled");
    expect((await Payment.findOne({ id: "cancel_payment" }).lean())?.status).toBe("failed");
    expect(await Notification.countDocuments({ userId: OWNER, type: "request_cancelled" })).toBe(1);
  });

  it("no cancela si Stripe ya está cobrando", async () => {
    openCheckout({ status: "complete", payment_status: "paid" });
    expect((await cancel()).response.status).toBe(409);
    expect(await statusOf()).toBe("pending_payment");
    expect(await Notification.countDocuments({ userId: OWNER })).toBe(0);
  });

  it("no cancela si no puede cerrar el pago", async () => {
    openCheckout({ status: "open", payment_status: "unpaid" }, true);
    expect((await cancel()).response.status).toBe(503);
    expect(await statusOf()).toBe("pending_payment");
  });

  it("no cancela un pago ya registrado", async () => {
    await Payment.updateOne({ id: "cancel_payment" }, { status: "paid" });
    expect((await cancel()).response.status).toBe(409);
    expect(await statusOf()).toBe("pending_payment");
  });
});

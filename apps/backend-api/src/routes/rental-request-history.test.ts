import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type Stripe from "stripe";

import { AuditEvent, Contract, Land, Payment, RentalRequest } from "../db/schemas";
import { requestJson } from "../lib/http-test-utils";
import { __setStripeClientForTests } from "./payments";

const OWNER = "history_owner";
const TENANT = "history_tenant";
const LAND = "history_land";
let requestId = "";

const call = (user: string, method: string, path: string, body?: object) =>
  requestJson(`/api/v1${path}`, { method, headers: { "x-dev-user-id": user }, body });
const setStatus = (user: string, status: string) =>
  call(user, "PATCH", `/rental-requests/${requestId}/status`, { status });
/** Cambios guardados de la solicitud, en orden: quién, desde y hasta qué estado. */
const history = async () =>
  (await AuditEvent.find({ entity: "rental_request", entityId: requestId }).sort({ createdAt: 1 }).lean()).map((e) => {
    const { from, to } = (e.metadata ?? {}) as { from?: string; to?: string };
    return [e.actorId, from, to ?? e.action];
  });

const clean = async () => {
  __setStripeClientForTests(null);
  const ids = (await RentalRequest.find({ landId: LAND }).lean()).map((r) => r.id);
  await Promise.all([
    AuditEvent.deleteMany({ entityId: { $in: ids } }), Payment.deleteMany({ rentalRequestId: { $in: ids } }),
    Contract.deleteMany({ rentalRequestId: { $in: ids } }), RentalRequest.deleteMany({ landId: LAND }),
    Land.deleteMany({ id: LAND }),
  ]);
};

beforeEach(async () => {
  await clean();
  await Land.collection.insertOne({
    id: LAND, ownerId: OWNER, title: "Finca", status: "active", operation: "alquiler", allowedUses: ["ganaderia"],
    priceRule: { currency: "USD", pricePerMonth: 100 }, deletedAt: null,
  } as never);
  __setStripeClientForTests({
    paymentIntents: {
      create: async () => ({ id: "pi_history", client_secret: "pi_history_secret", status: "requires_payment_method" }),
      retrieve: async () => ({ id: "pi_history", client_secret: "pi_history_secret", status: "succeeded" }),
    },
  } as unknown as Stripe);
  const { payload } = await call(TENANT, "POST", "/rental-requests", {
    landId: LAND, operation: "alquiler", intendedUse: "ganaderia",
    period: { startDate: "2099-01-01", endDate: "2099-06-30" },
  });
  requestId = payload.data.id;
});
afterEach(clean);

describe("historial de estados de una solicitud (SOL-05)", () => {
  const upToPayment = async () => {
    expect((await setStatus(OWNER, "approved")).response.status).toBe(200);
    const intent = await call(TENANT, "POST", "/payments/create-intent", { rentalRequestId: requestId, currency: "USD" });
    expect(intent.response.status).toBe(201);
    return [
      [TENANT, undefined, "created"],
      [OWNER, "pending_owner", "approved"],
      [TENANT, "approved", "pending_payment"],
    ];
  };

  it("guarda cada paso hasta el pago, una sola vez aunque se confirme dos", async () => {
    const steps = await upToPayment();
    await call(TENANT, "POST", "/payments/confirm", { rentalRequestId: requestId });
    await call(TENANT, "POST", "/payments/confirm", { rentalRequestId: requestId });
    expect(await history()).toEqual([...steps, [TENANT, "pending_payment", "paid"]]);
  });

  it("si lo confirma Stripe, el cambio queda a nombre del sistema", async () => {
    const steps = await upToPayment();
    const event = {
      id: `evt_${requestId}`, type: "payment_intent.succeeded", data: { object: { id: "pi_history" } },
    };
    await requestJson("/api/v1/webhooks/stripe", { method: "POST", body: event });
    await requestJson("/api/v1/webhooks/stripe", { method: "POST", body: event });
    expect(await history()).toEqual([...steps, ["system:stripe-webhook", "pending_payment", "paid"]]);
  });

  it("guarda el rechazo y no anota un cambio que no se permitió", async () => {
    expect((await setStatus(OWNER, "rejected")).response.status).toBe(200);
    expect((await setStatus(OWNER, "approved")).response.status).toBe(409);
    expect(await history()).toEqual([
      [TENANT, undefined, "created"],
      [OWNER, "pending_owner", "rejected"],
    ]);
  });
});

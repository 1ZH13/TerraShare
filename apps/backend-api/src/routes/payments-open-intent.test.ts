import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type Stripe from "stripe";

import { Land, Payment, RentalRequest } from "../db/schemas";
import { requestJson } from "../lib/http-test-utils";
import { __setStripeClientForTests } from "./payments";

const TENANT = { "x-dev-user-id": "user_tenant_01" };

interface FakeIntent {
  id: string;
  amount: number;
  status: string;
  client_secret: string;
}

/** Stripe de mentira: guarda los intentos y permite cambiarles el estado. */
function fakeStripe() {
  const intents: FakeIntent[] = [];
  const client = {
    paymentIntents: {
      create: async ({ amount }: { amount: number }) => {
        const id = `pi_${intents.length + 1}_${crypto.randomUUID()}`;
        // Cede el turno, como haría la red: así se ven las carreras.
        await Bun.sleep(5);
        const intent = { id, amount, status: "requires_payment_method", client_secret: `${id}_secret` };
        intents.push(intent);
        return intent;
      },
      retrieve: async (id: string) => {
        const intent = intents.find((i) => i.id === id);
        if (!intent) throw Object.assign(new Error("No such intent"), { code: "resource_missing" });
        return intent;
      },
      update: async (id: string, changes: Partial<FakeIntent>) =>
        Object.assign(intents.find((i) => i.id === id)!, { amount: changes.amount }),
    },
  };
  return { intents, client: client as unknown as Stripe };
}

const openPage = () =>
  requestJson("/api/v1/payments/create-intent", {
    method: "POST",
    headers: TENANT,
    body: { rentalRequestId: "rr_seed_01", currency: "USD" },
  });

const countPayments = () =>
  Payment.countDocuments({ rentalRequestId: "rr_seed_01", stripePaymentIntentId: { $ne: null } });

describe("Intentos de pago abiertos", () => {
  let stripe: ReturnType<typeof fakeStripe>;

  beforeEach(async () => {
    await Payment.deleteMany({ rentalRequestId: "rr_seed_01" });
    await RentalRequest.updateOne({ id: "rr_seed_01" }, { status: "approved" });
    stripe = fakeStripe();
    __setStripeClientForTests(stripe.client);
  });

  afterEach(() => __setStripeClientForTests(null));

  it("recargar la página continúa el mismo intento", async () => {
    const first = await openPage();
    const second = await openPage();

    expect(first.response.status).toBe(201);
    expect(second.response.status).toBe(200);
    expect(second.payload.data.paymentId).toBe(first.payload.data.paymentId);
    expect(second.payload.data.clientSecret).toBe(first.payload.data.clientSecret);
    expect(stripe.intents).toHaveLength(1);
    expect(await countPayments()).toBe(1);
  });

  it("dos pestañas a la vez comparten el intento", async () => {
    const [a, b] = await Promise.all([openPage(), openPage()]);

    expect(a.payload.data.paymentId).toBe(b.payload.data.paymentId);
    expect(stripe.intents).toHaveLength(1);
  });

  it("tras una tarjeta rechazada se reintenta con el mismo", async () => {
    const first = await openPage();
    await Payment.updateOne({ id: first.payload.data.paymentId }, { status: "failed" });

    expect((await openPage()).payload.data.paymentId).toBe(first.payload.data.paymentId);
    expect(stripe.intents).toHaveLength(1);
  });

  it("si el precio cambió, actualiza el importe del intento abierto", async () => {
    const first = await openPage();
    await Land.updateMany({}, { $set: { "priceRule.pricePerMonth": 777 } });

    const second = await openPage();

    expect(second.payload.data.paymentId).toBe(first.payload.data.paymentId);
    expect(second.payload.data.amount).toBe(777);
    expect(stripe.intents.map((i) => i.amount)).toEqual([77700]);
    expect((await Payment.findOne({ id: first.payload.data.paymentId }).lean())?.amount).toBe(777);
  });

  it("no abre otro cobro mientras Stripe procesa el anterior", async () => {
    await openPage();
    stripe.intents[0].status = "processing";

    expect((await openPage()).response.status).toBe(409);
    expect(stripe.intents).toHaveLength(1);
  });

  it("crea uno nuevo si el anterior se canceló o ya no existe en Stripe", async () => {
    await openPage();
    stripe.intents[0].status = "canceled";
    expect((await openPage()).response.status).toBe(201);

    stripe.intents.length = 0;
    expect((await openPage()).response.status).toBe(201);
  });
});

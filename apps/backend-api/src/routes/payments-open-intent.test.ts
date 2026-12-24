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
  const sessions = new Map<string, { id: string; url: string; status: string; payment_status: string }>();
  const client = {
    checkout: {
      sessions: {
        create: async () => {
          await Bun.sleep(5);
          const id = `cs_${crypto.randomUUID()}`;
          const session = { id, url: `https://stripe.test/${id}`, status: "open", payment_status: "unpaid" };
          sessions.set(id, session);
          return session;
        },
        retrieve: async (id: string) => sessions.get(id),
        expire: async (id: string) => Object.assign(sessions.get(id)!, { status: "expired" }),
      },
    },
    paymentIntents: {
      cancel: async (id: string) =>
        Object.assign(intents.find((i) => i.id === id)!, { status: "canceled" }),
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
  return { intents, sessions, client: client as unknown as Stripe };
}

const openPage = () =>
  requestJson("/api/v1/payments/create-intent", {
    method: "POST",
    headers: TENANT,
    body: { rentalRequestId: "rr_seed_01", currency: "USD" },
  });

const openCheckout = (idempotencyKey?: string) =>
  requestJson("/api/v1/payments/checkout-session", {
    method: "POST",
    headers: { ...TENANT, ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}) },
    body: {
      rentalRequestId: "rr_seed_01",
      currency: "USD",
      successUrl: "https://ok.test/return",
      cancelUrl: "https://cancel.test/return",
    },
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

  it("al pagar en la web caduca la página de Checkout que seguía abierta", async () => {
    const checkout = await openCheckout();
    const web = await openPage();

    expect(web.response.status).toBe(201);
    expect([...stripe.sessions.values()].map((s) => s.status)).toEqual(["expired"]);
    expect((await Payment.findOne({ id: checkout.payload.data.paymentId }).lean())?.status).toBe("failed");
  });

  it("no abre un cobro en la web si la página de Checkout ya se completó", async () => {
    await openCheckout();
    for (const session of stripe.sessions.values()) session.status = "complete";

    expect((await openPage()).response.status).toBe(409);
    expect(stripe.intents).toHaveLength(0);
  });

  it("Checkout rechaza un segundo pago mientras Stripe procesa el anterior", async () => {
    await openPage();
    stripe.intents[0].status = "processing";
    const fromPage = await openPage();
    const key = crypto.randomUUID();

    // Pulsar otra vez el botón (misma clave) debe dar la misma respuesta.
    for (const rejected of [await openCheckout(key), await openCheckout(key)]) {
      expect(rejected.response.status).toBe(409);
      expect(rejected.payload.error.code).toBe(fromPage.payload.error.code);
      expect(rejected.payload.error.message).toBe(fromPage.payload.error.message);
      expect(rejected.payload.error.message).toBe("Ya hay un pago en curso para esta solicitud");
    }
    expect(stripe.sessions.size).toBe(0);
    expect(await Payment.countDocuments({ rentalRequestId: "rr_seed_01" })).toBe(1);

    // Si aquel cobro no llega a completarse, la misma clave ya puede pagar.
    stripe.intents[0].status = "canceled";
    expect((await openCheckout(key)).response.status).toBe(201);
  });

  it("ni Checkout ni la pantalla de pago cobran otra vez si ya hay un pago cobrado", async () => {
    await openPage();
    for (const status of ["paid", "partially_refunded"]) {
      await Payment.updateMany({ rentalRequestId: "rr_seed_01" }, { status });
      expect((await openCheckout()).response.status).toBe(409);
      expect((await openPage()).response.status).toBe(409);
    }
    expect(stripe.intents).toHaveLength(1);
    expect(stripe.sessions.size).toBe(0);
  });

  it("una página de Checkout nueva cierra la anterior y el intento de la web", async () => {
    await openPage();
    const [a, b] = await Promise.all([openCheckout(), openCheckout()]);

    expect([a.response.status, b.response.status]).toEqual([201, 201]);
    expect(stripe.intents[0].status).toBe("canceled");
    expect([...stripe.sessions.values()].map((s) => s.status).sort()).toEqual(["expired", "open"]);
  });

  it("crea uno nuevo si el anterior se canceló o ya no existe en Stripe", async () => {
    await openPage();
    stripe.intents[0].status = "canceled";
    expect((await openPage()).response.status).toBe(201);

    stripe.intents.length = 0;
    expect((await openPage()).response.status).toBe(201);
  });
});

import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import mongoose from "@backend/db/mongoose";
import { Payment, RentalRequest } from "@backend/db/schemas";
import { __setStripeClientForTests } from "../lib/stripe";
import { createPaymentSession } from "./create-payment-session";
import { ToolError } from "./define-tool";

const TENANT = { id: "user_regular", role: "user" as const };
const OPEN_STATUSES = ["pending", "processing"];

const pay = (overrides: Record<string, unknown> = {}) =>
  createPaymentSession(
    {
      rentalRequestId: "rr_pay",
      currency: "USD",
      successUrl: "https://ok.test/return",
      cancelUrl: "https://cancel.test/return",
      ...overrides,
    },
    TENANT,
  );

// `rejects` se cuelga aquí tras otra lectura de Mongo: se captura a mano.
const failureOf = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (err: unknown) => err,
  );

type FakeSession = { id: string; url: string | null; status: string; payment_status: string };

/** Cliente de Stripe en memoria: guarda sesiones e intentos, sin red. */
function fakeStripe() {
  const sessions = new Map<string, FakeSession>();
  const intents = new Map<string, { id: string; status: string }>();
  const state = { failCreate: null as unknown, failExpire: null as (() => unknown) | null };
  const missing = () => Object.assign(new Error("No such object"), { code: "resource_missing", statusCode: 404 });

  const client = {
    checkout: {
      sessions: {
        create: async () => {
          // Deja pasar a otra llamada simultánea, como haría la red.
          await Bun.sleep(5);
          if (state.failCreate) throw state.failCreate;
          const id = `cs_test_${sessions.size + 1}`;
          const session = { id, url: `https://stripe.test/${id}`, status: "open", payment_status: "unpaid" };
          sessions.set(id, session);
          return session;
        },
        retrieve: async (id: string) => {
          const session = sessions.get(id);
          if (!session) throw missing();
          return session;
        },
        expire: async (id: string) => {
          if (state.failExpire) throw state.failExpire();
          const session = sessions.get(id)!;
          session.status = "expired";
          return session;
        },
      },
    },
    paymentIntents: {
      retrieve: async (id: string) => {
        const intent = intents.get(id);
        if (!intent) throw missing();
        return intent;
      },
      cancel: async (id: string) => {
        const intent = intents.get(id)!;
        intent.status = "canceled";
        return intent;
      },
    },
  };
  return { client, sessions, intents, state };
}

let stripe: ReturnType<typeof fakeStripe>;

beforeEach(async () => {
  stripe = fakeStripe();
  __setStripeClientForTests(stripe.client as never);
  await RentalRequest.deleteMany({});
  await Payment.deleteMany({});
  await mongoose.connection.db!.collection("rentalrequests").insertMany([
    { id: "rr_pay", landId: "land_a", tenantId: "user_regular", operation: "alquiler", status: "approved" },
  ]);
});
afterEach(() => __setStripeClientForTests(null));

const openPayments = () => Payment.countDocuments({ rentalRequestId: "rr_pay", status: { $in: OPEN_STATUSES } });

describe("create_payment_session: una sola sesión abierta por solicitud", () => {
  it("repetir la llamada devuelve la misma sesión", async () => {
    const first = await pay();
    const second = await pay();

    expect(second.paymentId).toBe(first.paymentId);
    expect(second.checkoutUrl).toBe("https://stripe.test/cs_test_1");
    expect([first.reused, second.reused]).toEqual([false, true]);
    expect(stripe.sessions.size).toBe(1);
    expect(await Payment.countDocuments({})).toBe(1);
  });

  it("dos llamadas a la vez no crean dos sesiones", async () => {
    const [a, b] = await Promise.all([pay(), pay()]);

    expect(a.paymentId).toBe(b.paymentId);
    expect(stripe.sessions.size).toBe(1);
  });

  it("si la sesión caducó, crea otra y cierra el pago anterior", async () => {
    const first = await pay();
    stripe.sessions.get("cs_test_1")!.status = "expired";
    const second = await pay();

    expect(second.checkoutUrl).toBe("https://stripe.test/cs_test_2");
    expect((await Payment.findOne({ id: first.paymentId }).lean())?.status).toBe("failed");
    expect(await openPayments()).toBe(1);
  });

  it("si Stripe ya no conoce la sesión, crea otra", async () => {
    await pay();
    stripe.sessions.delete("cs_test_1");
    stripe.sessions.set("otra", { id: "otra", url: null, status: "expired", payment_status: "unpaid" });

    expect((await pay()).reused).toBe(false);
    expect(await openPayments()).toBe(1);
  });

  it("al cambiar la moneda caduca la sesión anterior antes de crear otra", async () => {
    await pay();
    const second = await pay({ currency: "PAB" });

    expect(stripe.sessions.get("cs_test_1")!.status).toBe("expired");
    expect(second.currency).toBe("PAB");
    expect(second.checkoutUrl).toBe("https://stripe.test/cs_test_2");
    expect(await openPayments()).toBe(1);
  });

  it("una tarjeta rechazada deja seguir en la misma sesión", async () => {
    const first = await pay();
    await Payment.updateOne({ id: first.paymentId }, { status: "failed" });
    const second = await pay();

    expect(second.paymentId).toBe(first.paymentId);
    expect(second.status).toBe("pending");
  });

  it("rechaza otra sesión si Stripe ya completó la anterior", async () => {
    await pay();
    Object.assign(stripe.sessions.get("cs_test_1")!, { status: "complete", payment_status: "paid" });
    const err = await failureOf(pay({ currency: "PAB" }));

    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toMatch(/pago en curso/i);
    expect(stripe.sessions.size).toBe(1);
  });

  it("si el pago se completa justo al caducar la sesión, no crea otra", async () => {
    await pay();
    stripe.state.failExpire = () => {
      stripe.sessions.get("cs_test_1")!.status = "complete";
      return new Error("Only open sessions can be expired");
    };
    const err = await failureOf(pay({ currency: "PAB" }));

    expect((err as Error).message).toMatch(/pago en curso/i);
    expect(stripe.sessions.size).toBe(1);
  });

  it("si Stripe falla no queda un pago pendiente y se puede reintentar", async () => {
    stripe.state.failCreate = Object.assign(new Error("socket hang up"), { type: "StripeConnectionError" });
    const err = await failureOf(pay());

    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).not.toContain("socket");
    expect(await openPayments()).toBe(0);
    expect((await RentalRequest.findOne({ id: "rr_pay" }).lean())?.status).toBe("approved");

    stripe.state.failCreate = null;
    expect((await pay()).checkoutUrl).toBe("https://stripe.test/cs_test_1");
  });

  it("no enseña el detalle de un fallo de credenciales de Stripe", async () => {
    stripe.state.failCreate = Object.assign(new Error("Invalid API Key provided: clave_***"), {
      type: "StripeAuthenticationError",
      statusCode: 401,
    });
    const err = await failureOf(pay());

    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).not.toContain("clave_");
  });
});

describe("create_payment_session: cambios de importe y pagos previos", () => {
  beforeEach(async () => {
    stripe.sessions.set("cs_vieja", { id: "cs_vieja", url: "https://stripe.test/cs_vieja", status: "open", payment_status: "unpaid" });
    await mongoose.connection.db!.collection("payments").insertMany([
      { id: "pay_viejo", rentalRequestId: "rr_pay", amount: 250, currency: "USD", status: "pending", stripeSessionId: "cs_vieja", createdAt: new Date() },
    ]);
  });

  it("si cambió el importe, caduca la sesión y cobra el actual", async () => {
    const res = await pay();

    expect(stripe.sessions.get("cs_vieja")!.status).toBe("expired");
    expect(res.amount).toBe(300);
    expect((await Payment.findOne({ id: "pay_viejo" }).lean())?.status).toBe("failed");
  });
});

for (const status of ["paid", "partially_refunded"]) {
  describe(`create_payment_session: solicitud con un pago ${status}`, () => {
    beforeEach(async () => {
      await mongoose.connection.db!.collection("payments").insertMany([
        { id: "pay_hecho", rentalRequestId: "rr_pay", amount: 300, currency: "USD", status },
      ]);
    });

    it("no permite pagar otra vez", async () => {
      const err = await failureOf(pay());

      expect(err).toBeInstanceOf(ToolError);
      expect((err as Error).message).toMatch(/ya está pagada/i);
      expect(stripe.sessions.size).toBe(0);
    });
  });
}

describe("create_payment_session: pago empezado en la web", () => {
  beforeEach(async () => {
    stripe.intents.set("pi_web", { id: "pi_web", status: "requires_payment_method" });
    await mongoose.connection.db!.collection("payments").insertMany([
      { id: "pay_web", rentalRequestId: "rr_pay", amount: 300, currency: "USD", status: "pending", stripePaymentIntentId: "pi_web" },
    ]);
  });

  it("cancela el intento sin cobrar antes de abrir la sesión", async () => {
    const res = await pay();

    expect(stripe.intents.get("pi_web")!.status).toBe("canceled");
    expect(res.checkoutUrl).toBe("https://stripe.test/cs_test_1");
    expect((await Payment.findOne({ id: "pay_web" }).lean())?.status).toBe("failed");
  });

  for (const status of ["processing", "succeeded"]) {
    it(`rechaza la sesión si el intento está en ${status}`, async () => {
      stripe.intents.get("pi_web")!.status = status;
      const err = await failureOf(pay());

      expect((err as Error).message).toMatch(/pago en curso/i);
      expect(stripe.sessions.size).toBe(0);
    });
  }
});

describe("create_payment_session sin Stripe", () => {
  beforeEach(() => __setStripeClientForTests(null));

  it("también reutiliza el pago abierto", async () => {
    const first = await pay();
    const second = await pay();

    expect(second.paymentId).toBe(first.paymentId);
    expect(await Payment.countDocuments({})).toBe(1);
  });
});

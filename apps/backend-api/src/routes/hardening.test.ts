/**
 * Regresiones de la revisión general: cada caso reproduce un fallo real que la
 * suite no cubría (permisos, integridad de pagos y flujos rotos).
 */
import { afterEach, describe, expect, it } from "bun:test";

import { createApp } from "../app";
import { requestJson } from "../lib/http-test-utils";
import { ensureUserInMongo, __resetMongoUserSync } from "../middleware/require-auth";
import { Chat, Contract, Land, Payment, RentalRequest, User, WebhookEvent } from "../db/schemas";

const as = (id: string) => ({ "x-dev-user-id": id });
const ADMIN = { "x-dev-user-id": "admin_test", "x-dev-role": "admin" };
const day = (n: number) => new Date(Date.UTC(2040, 0, 1 + n)).toISOString();

const patchRequest = (id: string, user: string, status: string) =>
  requestJson(`/api/v1/rental-requests/${id}/status`, {
    method: "PATCH",
    headers: as(user),
    body: { status },
  });

const askRental = (from: number, to: number, landId = "land_seed_01") =>
  requestJson("/api/v1/rental-requests", {
    method: "POST",
    headers: as("user_tenant_99"),
    body: { landId, period: { startDate: day(from), endDate: day(to) }, intendedUse: "agricultura" },
  });

const saleLand = (over: Record<string, unknown> = {}) => ({
  title: "Lote en venta",
  area: 10,
  allowedUses: ["agricultura"],
  location: { province: "Coclé", district: "Penonomé" },
  priceRule: { currency: "USD", pricePerMonth: 0 },
  operation: "venta",
  salePrice: 50000,
  ...over,
});

const createLand = (body: unknown, user = "user_owner_01") =>
  requestJson("/api/v1/lands", { method: "POST", headers: as(user), body });

describe("solicitudes de alquiler", () => {
  it("el arrendatario no puede marcar su solicitud como pagada sin pagar", async () => {
    await RentalRequest.updateOne({ id: "rr_seed_01" }, { status: "pending_payment" });

    for (const user of ["user_tenant_01", "user_owner_01"]) {
      const { response } = await patchRequest("rr_seed_01", user, "paid");
      expect(response.status).toBe(403);
    }
    expect((await RentalRequest.findOne({ id: "rr_seed_01" }).lean())?.status).toBe("pending_payment");
  });

  it("detecta el solape aunque haya otra solicitud aprobada en otras fechas", async () => {
    const first = await askRental(0, 10);
    const second = await askRental(100, 110);
    await patchRequest(first.payload.data.id, "user_owner_01", "approved");
    await patchRequest(second.payload.data.id, "user_owner_01", "approved");

    expect((await askRental(105, 120)).response.status).toBe(409);
    expect((await askRental(20, 30)).response.status).toBe(201);
  });

  it("no deja aprobar dos solicitudes que se solapan", async () => {
    const first = await askRental(0, 10);
    const second = await askRental(5, 15);
    expect((await patchRequest(first.payload.data.id, "user_owner_01", "approved")).response.status).toBe(200);
    expect((await patchRequest(second.payload.data.id, "user_owner_01", "approved")).response.status).toBe(409);
  });

  it("no admite solicitudes ni visitas sobre un terreno no publicado", async () => {
    await Land.updateOne({ id: "land_seed_01" }, { status: "inactive" });
    expect((await askRental(0, 10)).response.status).toBe(404);
    const visit = await requestJson("/api/v1/lands/land_seed_01/visits", {
      method: "POST",
      headers: as("user_tenant_99"),
      body: { proposedDate: "2040-01-01", proposedTime: "10:00" },
    });
    expect(visit.response.status).toBe(404);
  });
});

describe("terrenos", () => {
  it("publica un terreno de solo venta sin renta mensual", async () => {
    const { response, payload } = await createLand(saleLand());
    expect(response.status).toBe(201);
    expect(payload.data).toMatchObject({ operation: "venta", salePrice: 50000 });
  });

  it("sigue exigiendo renta mensual cuando se alquila", async () => {
    expect((await createLand(saleLand({ operation: "alquiler" }))).response.status).toBe(400);
    expect((await createLand(saleLand({ operation: "ambas" }))).response.status).toBe(400);
    expect((await createLand(saleLand({ operation: undefined }))).response.status).toBe(400);
  });

  it("no deja pasar de venta a alquiler con renta 0", async () => {
    const land = await createLand(saleLand());
    const { response } = await requestJson(`/api/v1/lands/${land.payload.data.id}`, {
      method: "PATCH",
      headers: as("user_owner_01"),
      body: { operation: "alquiler" },
    });
    expect(response.status).toBe(400);
  });

  it("editar un terreno ignora los campos que el dueño no controla", async () => {
    const { response } = await requestJson("/api/v1/lands/land_seed_01", {
      method: "PATCH",
      headers: as("user_owner_01"),
      body: { title: "Título nuevo", verified: true, status: "cualquiera", deletedAt: "2020-01-01" },
    });
    expect(response.status).toBe(200);
    const land = await Land.findOne({ id: "land_seed_01" }).lean();
    expect(land?.title).toBe("Título nuevo");
    expect(land?.verified ?? false).toBe(false);
    expect(land?.status).toBe("active");
    expect(land?.deletedAt ?? null).toBeNull();
  });

  it("editar solo el distrito conserva el resto de la ubicación", async () => {
    await requestJson("/api/v1/lands/land_seed_01", {
      method: "PATCH",
      headers: as("user_owner_01"),
      body: { location: { district: "David" } },
    });
    const land = await Land.findOne({ id: "land_seed_01" }).lean();
    expect(land?.location).toMatchObject({ province: "Chiriquí", district: "David", corregimiento: "Caisán" });
  });

  it("no se puede borrar la foto de un terreno ajeno a través del propio", async () => {
    const form = new FormData();
    form.append("file", new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" }));
    const app = createApp();
    const up = await app.request("/api/v1/lands/land_seed_02/photos", {
      method: "POST",
      headers: as("user_owner_02"),
      body: form,
    });
    const { data } = (await up.json()) as { data: { url: string } };
    const fileId = data.url.split("/").pop()!;

    const del = await requestJson(`/api/v1/lands/land_seed_01/photos/${fileId}`, {
      method: "DELETE",
      headers: as("user_owner_01"),
    });
    expect(del.response.status).toBe(404);
    expect((await app.request(data.url)).status).toBe(200);
  });
});

describe("pagos", () => {
  const webhook = (type: string, object: Record<string, unknown> = {}, id?: string) =>
    requestJson("/api/v1/webhooks/stripe", {
      method: "POST",
      body: { id, type, data: { object: { metadata: { paymentId: "pay_seed_01" }, ...object } } },
    });
  const status = async () => (await Payment.findOne({ id: "pay_seed_01" }).lean())?.status;

  it("un evento de fallo tardío no revierte un pago ya cobrado", async () => {
    await webhook("payment_intent.succeeded");
    await webhook("payment_intent.payment_failed");
    expect(await status()).toBe("paid");
  });

  it("un evento de éxito tardío no resucita un pago reembolsado", async () => {
    await Payment.updateOne({ id: "pay_seed_01" }, { status: "refunded" });
    await webhook("payment_intent.succeeded");
    expect(await status()).toBe("refunded");
  });

  it("no da por pagada una sesión completada con cobro pendiente", async () => {
    await webhook("checkout.session.completed", { payment_status: "unpaid" });
    expect(await status()).toBe("pending");
    await webhook("checkout.session.async_payment_succeeded", { payment_status: "paid" });
    expect(await status()).toBe("paid");
  });

  it("si el procesamiento falla, Stripe puede reintentar el mismo evento", async () => {
    await Contract.deleteMany({ rentalRequestId: "rr_seed_01" });
    const eventId = `evt_${crypto.randomUUID()}`;
    const original = Contract.create;
    (Contract as unknown as { create: unknown }).create = () => Promise.reject(new Error("mongo caído"));
    try {
      expect((await webhook("payment_intent.succeeded", {}, eventId)).response.status).toBe(500);
    } finally {
      (Contract as unknown as { create: unknown }).create = original;
    }
    expect(await WebhookEvent.countDocuments({ eventId })).toBe(0);

    expect((await webhook("payment_intent.succeeded", {}, eventId)).response.status).toBe(200);
    expect(await status()).toBe("paid");
    expect(await Contract.countDocuments({ rentalRequestId: "rr_seed_01" })).toBe(1);
  });
});

describe("contratos", () => {
  it("no reabre un contrato terminado", async () => {
    const contract = await Contract.findOne().lean();
    await Contract.updateOne({ id: contract!.id }, { status: "completed" });
    const { response } = await requestJson(`/api/v1/contracts/${contract!.id}/status`, {
      method: "PATCH",
      headers: ADMIN,
      body: { status: "active" },
    });
    expect(response.status).toBe(409);
  });
});

describe("chats", () => {
  const open = (body: unknown) =>
    requestJson("/api/v1/chats", { method: "POST", headers: as("user_tenant_99"), body });

  it("preguntar por un terreno incluye al dueño, que ve el chat", async () => {
    const { response, payload } = await open({
      landId: "land_seed_01",
      participants: [{ userId: "user_tenant_99", role: "tenant" }],
    });
    expect(response.status).toBe(201);
    const inbox = await requestJson("/api/v1/chats", { headers: as("user_owner_01") });
    expect(inbox.payload.data.map((c: { id: string }) => c.id)).toContain(payload.data.id);
  });

  it("no permite hacer pasar a otro usuario por dueño (filtraba su teléfono)", async () => {
    const { response } = await open({
      landId: "land_seed_01",
      participants: [
        { userId: "user_tenant_99", role: "tenant" },
        { userId: "user_owner_02", role: "owner" },
      ],
    });
    expect(response.status).toBe(422);
    const sinTerreno = await open({
      participants: [
        { userId: "user_tenant_99", role: "tenant" },
        { userId: "user_owner_02", role: "owner" },
      ],
    });
    expect(sinTerreno.response.status).toBe(422);
    expect(await Chat.countDocuments({ "participants.userId": "user_owner_02" })).toBe(0);
  });
});

describe("acceso", () => {
  afterEach(() => __resetMongoUserSync());

  it("solo un admin lista los leads", async () => {
    expect((await requestJson("/api/v1/leads")).response.status).toBe(401);
    expect((await requestJson("/api/v1/leads", { headers: as("user_owner_01") })).response.status).toBe(403);
    expect((await requestJson("/api/v1/leads", { headers: ADMIN })).response.status).toBe(200);
  });

  it("un usuario bloqueado sigue bloqueado tras reiniciar el servicio", async () => {
    const id = `user_blocked_${crypto.randomUUID()}`;
    await User.create({ clerkUserId: id, email: `${id}@x.com`, status: "blocked", profile: { fullName: "X" } });
    const user = {
      id, clerkUserId: id, email: `${id}@x.com`, role: "user" as const,
      status: "active" as "active" | "blocked", profile: { fullName: "X" },
    };
    await ensureUserInMongo(user);
    expect(user.status).toBe("blocked");
  });

  it("la IP del rate limit es la que fija el proxy, no la que envía el cliente", async () => {
    const app = createApp();
    const hit = (spoof: string) =>
      app.request("/api/v1/health", { headers: { "x-forwarded-for": `${spoof}, 9.9.9.9`, "x-real-ip": "9.9.9.9" } });
    const a = Number((await hit("1.1.1.1")).headers.get("x-ratelimit-remaining"));
    const b = Number((await hit("2.2.2.2")).headers.get("x-ratelimit-remaining"));
    expect(b).toBe(a - 1);
  });

  it("aplica el límite por usuario en las rutas anidadas", async () => {
    const { response } = await requestJson("/api/v1/contracts", { headers: as("user_owner_01") });
    expect(response.headers.get("x-ratelimit-limit")).toBe("200");
  });

  it("un cuerpo no JSON es un 400 y un 500 no filtra detalles internos", async () => {
    const app = createApp();
    const post = (path: string, method = "POST") =>
      app.request(path, { method, headers: { ...as("user_tenant_01"), "content-type": "application/json" }, body: "{no" });
    expect((await post("/api/v1/lands/land_seed_01/visits")).status).toBe(400);
    expect((await post("/api/v1/visits/x", "PATCH")).status).toBe(400);
    expect((await post("/api/v1/users/me/saved-searches")).status).toBe(400);

    const original = Land.distinct;
    (Land as unknown as { distinct: unknown }).distinct = () => Promise.reject(new Error("mongodb://user:clave@host"));
    try {
      const res = await app.request("/api/v1/lands/facets");
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain("clave");
    } finally {
      (Land as unknown as { distinct: unknown }).distinct = original;
    }
  });
});

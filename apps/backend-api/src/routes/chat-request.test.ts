import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { Chat, ChatMessage, Land, RentalRequest } from "../db/schemas";
import { requestJson } from "../lib/http-test-utils";

const OWNER = "chatreq_owner";
const TENANT = "chatreq_tenant";
const OTHER = "chatreq_other";
const LAND = "chatreq_land";

const call = (user: string, path: string, body?: object) =>
  requestJson(`/api/v1${path}`, { method: body ? "POST" : "GET", headers: { "x-dev-user-id": user }, body });
const open = (user: string, rentalRequestId: string, extra: object = {}) =>
  call(user, "/chats", {
    rentalRequestId,
    participants: [{ userId: user, role: user === OWNER ? "owner" : "tenant" }],
    ...extra,
  });

const clean = async () => {
  const ids = (await Chat.find({ "participants.userId": { $in: [OWNER, TENANT, OTHER] } }).lean()).map((c) => c.id);
  await Promise.all([
    ChatMessage.deleteMany({ chatId: { $in: ids } }), Chat.deleteMany({ id: { $in: ids } }),
    RentalRequest.deleteMany({ landId: LAND }), Land.deleteMany({ id: LAND }),
  ]);
};

beforeEach(async () => {
  await clean();
  await Land.collection.insertOne({ id: LAND, ownerId: OWNER, title: "Finca", status: "active", deletedAt: null } as never);
  for (const [id, year] of [["chatreq_1", 2098], ["chatreq_2", 2099]] as const) {
    await RentalRequest.create({
      id, landId: LAND, tenantId: TENANT, operation: "alquiler", status: "pending_owner",
      period: { startDate: `${year}-01-01`, endDate: `${year}-06-30` }, intendedUse: "ganaderia",
    });
  }
});
afterEach(clean);

describe("chat de una solicitud (CHAT-02)", () => {
  it("queda ligado a la solicitud y a sus dos partes, lo abra quien lo abra", async () => {
    const { response, payload } = await open(TENANT, "chatreq_1");
    expect(response.status).toBe(201);
    expect(payload.data).toMatchObject({ rentalRequestId: "chatreq_1", landId: LAND });
    expect(payload.data.participants.map((p: { userId: string; role: string }) => [p.userId, p.role]).sort()).toEqual([
      [OWNER, "owner"], [TENANT, "tenant"],
    ]);

    const again = await open(OWNER, "chatreq_1");
    expect(again.response.status).toBe(200);
    expect(again.payload.data.id).toBe(payload.data.id);
  });

  it("cada solicitud tiene el suyo, aparte del chat del terreno", async () => {
    const land = await call(TENANT, "/chats", { landId: LAND, participants: [{ userId: TENANT, role: "tenant" }] });
    const first = await open(TENANT, "chatreq_1", { landId: LAND });
    const second = await open(TENANT, "chatreq_2");
    expect(new Set([land, first, second].map((r) => r.payload.data.id)).size).toBe(3);

    const landAgain = await call(TENANT, "/chats", { landId: LAND, participants: [{ userId: TENANT, role: "tenant" }] });
    expect(landAgain.payload.data.id).toBe(land.payload.data.id);
  });

  it("una tercera persona no puede abrirlo, leerlo ni escribir en él", async () => {
    const { payload } = await open(TENANT, "chatreq_1");
    const messages = `/chats/${payload.data.id}/messages`;
    await call(TENANT, messages, { text: "Hola" });

    expect((await open(OTHER, "chatreq_1")).response.status).toBe(403);
    expect((await call(OTHER, messages)).response.status).toBe(403);
    expect((await call(OTHER, messages, { text: "Intruso" })).response.status).toBe(403);
    expect((await call(OTHER, "/chats")).payload.data).toEqual([]);

    const seen = await call(OWNER, messages);
    expect(seen.payload.data.map((m: { text: string }) => m.text)).toEqual(["Hola"]);
  });

  it("rechaza meter a alguien ajeno, otro terreno o una solicitud que no existe", async () => {
    const intruder = await open(TENANT, "chatreq_1", {
      participants: [{ userId: TENANT, role: "tenant" }, { userId: OTHER, role: "tenant" }],
    });
    expect(intruder.response.status).toBe(422);
    expect((await open(TENANT, "chatreq_1", { landId: "land_seed_01" })).response.status).toBe(422);
    expect((await open(TENANT, "chatreq_no_existe")).response.status).toBe(404);
    expect(await Chat.countDocuments({ "participants.userId": TENANT })).toBe(0);
  });
});

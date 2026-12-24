import { beforeEach, describe, expect, it } from "bun:test";

import { Chat, ChatMessage, Contract, Land, RentalRequest } from "../db/schemas";
import { requestJson } from "../lib/http-test-utils";

const OWNER = "order_owner";
const TENANT = "order_tenant";

beforeEach(async () => {
  await RentalRequest.deleteMany({ tenantId: TENANT });
  await Land.deleteMany({ ownerId: OWNER });
  await Land.collection.insertOne({ id: "order_land", ownerId: OWNER, title: "Finca", status: "active" } as never);
  // Se guardan de la más antigua a la más nueva, como en el uso normal.
  await RentalRequest.collection.insertMany(
    [1, 2, 3].map((day) => ({
      id: `order_rr_${day}`,
      landId: "order_land",
      tenantId: TENANT,
      operation: "alquiler",
      status: "pending_owner",
      createdAt: new Date(`2026-01-0${day}T00:00:00Z`),
    })) as never,
  );
});

describe("orden de las listas", () => {
  for (const [who, path, id] of [
    ["el interesado", "/api/v1/rental-requests", TENANT],
    ["el dueño", "/api/v1/rental-requests?role=owner", OWNER],
  ] as const) {
    it(`${who} ve primero la más reciente`, async () => {
      const { payload } = await requestJson(path, { headers: { "x-dev-user-id": id } });
      expect(payload.data.map((r: { id: string }) => r.id)).toEqual(["order_rr_3", "order_rr_2", "order_rr_1"]);
    });
  }

  it("los contratos salen del más reciente al más antiguo", async () => {
    await Contract.deleteMany({ ownerId: OWNER });
    await Contract.collection.insertMany(
      [1, 2].map((day) => ({ id: `order_c_${day}`, ownerId: OWNER, tenantId: TENANT, status: "draft", createdAt: new Date(`2026-01-0${day}T00:00:00Z`) })) as never,
    );
    const { payload } = await requestJson("/api/v1/contracts", { headers: { "x-dev-user-id": OWNER } });
    expect(payload.data.map((x: { id: string }) => x.id)).toEqual(["order_c_2", "order_c_1"]);
  });

  it("los chats salen por su último mensaje, no por su creación", async () => {
    await Chat.deleteMany({ "participants.userId": OWNER });
    const participants = [{ userId: OWNER, role: "owner" }, { userId: TENANT, role: "tenant" }];
    await Chat.collection.insertMany([
      { id: "order_chat_viejo", participants, status: "active", createdAt: new Date("2026-01-01T00:00:00Z") },
      { id: "order_chat_nuevo", participants, status: "active", createdAt: new Date("2026-01-02T00:00:00Z") },
    ] as never);
    await ChatMessage.collection.insertOne({
      id: "order_msg", chatId: "order_chat_viejo", senderId: TENANT, text: "Hola", createdAt: new Date("2026-01-03T00:00:00Z"),
    } as never);
    const { payload } = await requestJson("/api/v1/chats", { headers: { "x-dev-user-id": OWNER } });
    expect(payload.data.map((x: { id: string }) => x.id)).toEqual(["order_chat_viejo", "order_chat_nuevo"]);
  });
});

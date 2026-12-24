import { beforeEach, describe, expect, it } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import mongoose from "@backend/db/mongoose";
import type { ActingUser } from "../context";
import { createServer } from "../server";

const ADMIN: ActingUser = {
  id: "user_admin",
  clerkUserId: "user_admin",
  email: "admin@test.com",
  role: "admin",
  status: "active",
  profile: { fullName: "Admin de Prueba" },
};

const COUNT = 120;

/** Cada tool con la colección que lista y lo que necesita cada documento. */
const LISTS: { tool: string; collection: string; doc?: Record<string, unknown>; args?: Record<string, unknown> }[] = [
  { tool: "list_payments", collection: "payments" },
  { tool: "list_chats", collection: "chats", doc: { participants: [] } },
  { tool: "get_chat_messages", collection: "chatmessages", doc: { chatId: "chat_seed_01" }, args: { chatId: "chat_seed_01" } },
  { tool: "list_notifications", collection: "notifications", doc: { userId: "user_admin" } },
  { tool: "list_audit_events", collection: "auditevents" },
  { tool: "list_rental_requests", collection: "rentalrequests" },
  { tool: "list_my_lands", collection: "lands", doc: { ownerId: "user_admin" } },
];

type Page = {
  items: { id: string }[];
  total: number;
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
};

async function call(name: string, args: Record<string, unknown>) {
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([createServer({ actingUser: ADMIN }).connect(serverTransport), client.connect(clientTransport)]);
  const res = await client.callTool({ name, arguments: args });
  await client.close();
  return { isError: res.isError === true, page: res.structuredContent as unknown as Page };
}

for (const { tool, collection, doc, args } of LISTS) {
  describe(`${tool}: paginación`, () => {
    beforeEach(async () => {
      const target = mongoose.connection.db!.collection(collection);
      await target.deleteMany({});
      // Todos con la misma fecha: el orden entre páginas tiene que ser estable igual.
      const createdAt = new Date();
      await target.insertMany(
        Array.from({ length: COUNT }, (_, i) => ({ id: `doc_${String(i).padStart(3, "0")}`, createdAt, ...doc })),
      );
    });

    it("sin indicar página devuelve 50 y el total real", async () => {
      const { page } = await call(tool, { ...args });
      expect(page.items.length).toBe(50);
      expect(page.total).toBe(COUNT);
      expect(page.pagination).toEqual({ page: 1, pageSize: 50, totalItems: COUNT, totalPages: 3 });
    });

    it("las páginas cubren todo sin repetir", async () => {
      const first = await call(tool, { ...args, page: 1, pageSize: 100 });
      const second = await call(tool, { ...args, page: 2, pageSize: 100 });
      const ids = [...first.page.items, ...second.page.items].map((item) => item.id);
      expect(ids.length).toBe(COUNT);
      expect(new Set(ids).size).toBe(COUNT);
    });

    it("rechaza más de 100 por página", async () => {
      expect((await call(tool, { ...args, pageSize: 101 })).isError).toBe(true);
    });
  });
}

describe("get_chat_messages: orden", () => {
  beforeEach(async () => {
    const target = mongoose.connection.db!.collection("chatmessages");
    await target.deleteMany({});
    await target.insertMany(
      [1, 2, 3].map((n) => ({ id: `m${n}`, chatId: "chat_seed_01", text: `${n}`, createdAt: new Date(2026, 0, n) })),
    );
  });

  it("la primera página trae los mensajes más recientes, en orden de lectura", async () => {
    const first = await call("get_chat_messages", { chatId: "chat_seed_01", pageSize: 2 });
    const second = await call("get_chat_messages", { chatId: "chat_seed_01", pageSize: 2, page: 2 });
    expect(first.page.items.map((m) => m.id)).toEqual(["m2", "m3"]);
    expect(second.page.items.map((m) => m.id)).toEqual(["m1"]);
  });
});

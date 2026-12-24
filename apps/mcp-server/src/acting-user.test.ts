import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { Land, User } from "@backend/db/schemas";
import { buildToolContext } from "./context";
import { createServer } from "./server";

/** El usuario se configura al arrancar, pero su rol y su estado pueden cambiar después. */
describe("identidad en cada llamada", () => {
  const original = process.env.MCP_ACTING_USER_ID;
  let client: Client;

  beforeEach(async () => {
    process.env.MCP_ACTING_USER_ID = "user_admin";
    client = new Client({ name: "test-client", version: "1.0.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const server = createServer(buildToolContext);
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  });
  afterEach(async () => {
    await client.close();
    if (original === undefined) delete process.env.MCP_ACTING_USER_ID;
    else process.env.MCP_ACTING_USER_ID = original;
  });

  async function call(name: string, args: Record<string, unknown> = {}) {
    const res = await client.callTool({ name, arguments: args });
    const [content] = res.content as { text: string }[];
    return {
      isError: res.isError === true,
      text: content.text,
      data: res.structuredContent as Record<string, unknown> | undefined,
    };
  }

  it("perder el rol de admin surte efecto sin reiniciar", async () => {
    expect((await call("list_leads")).isError).toBe(false);
    await User.updateOne({ clerkUserId: "user_admin" }, { role: "user" });

    const after = await call("list_leads");
    expect(after.isError).toBe(true);
    expect(after.text).toContain("administrador");
  });

  it("un bloqueo surte efecto sin reiniciar", async () => {
    expect((await call("list_my_lands")).isError).toBe(false);
    await User.updateOne({ clerkUserId: "user_admin" }, { status: "blocked" });

    const after = await call("list_my_lands");
    expect(after.isError).toBe(true);
    expect(after.text).toContain("bloqueado");
  });

  it("un bloqueo entre la vista previa y la confirmación impide la acción", async () => {
    const preview = await call("delete_land", { landId: "land_a" });
    await User.updateOne({ clerkUserId: "user_admin" }, { status: "blocked" });

    const confirmed = await call("delete_land", {
      landId: "land_a",
      confirmationToken: preview.data?.confirmationToken,
    });
    expect(confirmed.isError).toBe(true);
    expect((await Land.findOne({ id: "land_a" }).lean())?.status).toBe("active");
  });

  it("perder el rol entre la vista previa y la confirmación impide la acción", async () => {
    const preview = await call("delete_land", { landId: "land_a" });
    await User.updateOne({ clerkUserId: "user_admin" }, { role: "user" });

    const confirmed = await call("delete_land", {
      landId: "land_a",
      confirmationToken: preview.data?.confirmationToken,
    });
    expect(confirmed.text).toContain("No autorizado");
    expect((await Land.findOne({ id: "land_a" }).lean())?.status).toBe("active");
  });

  it("un usuario bloqueado usa las tools públicas como un visitante", async () => {
    expect((await call("get_land", { landId: "land_inactive" })).isError).toBe(false);
    await User.updateOne({ clerkUserId: "user_admin" }, { status: "blocked" });

    expect((await call("get_land", { landId: "land_a" })).isError).toBe(false);
    expect((await call("get_land", { landId: "land_inactive" })).isError).toBe(true);
  });

  it("si el usuario configurado no existe, lo dice en vez de «no configurado»", async () => {
    process.env.MCP_ACTING_USER_ID = "user_inexistente";

    const res = await call("list_my_lands");
    expect(res.isError).toBe(true);
    expect(res.text).toContain("user_inexistente");
    expect(res.text).toContain("no existe");
  });
});

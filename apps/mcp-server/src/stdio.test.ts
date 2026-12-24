import { beforeEach, describe, expect, it } from "bun:test";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import mongoose from "@backend/db/mongoose";
import { Notification, SavedSearch } from "@backend/db/schemas";

/** Arranca el servidor de verdad, como lo hace un cliente MCP. */
describe("servidor por stdio", () => {
  beforeEach(async () => {
    await SavedSearch.deleteMany({});
    await mongoose.connection.db!.collection("savedsearches").insertMany([
      { id: "ss_1", userId: "user_regular", name: "Terrenos en Panamá", filters: { province: "Panamá" } },
    ]);
  });

  it("termina cuando el cliente se desconecta", async () => {
    const server = Bun.spawn([process.execPath, "run", join(import.meta.dir, "index.ts")], {
      stdin: "pipe",
      stdout: "ignore",
      stderr: "pipe",
      env: { ...process.env, MCP_API_KEY: "" },
    });
    try {
      // Espera a que esté listo: el aviso sale por stderr.
      const decoder = new TextDecoder();
      let log = "";
      for await (const chunk of server.stderr) {
        log += decoder.decode(chunk);
        if (log.includes("listo (stdio)")) break;
      }

      server.stdin.end();
      const result = await Promise.race([server.exited, Bun.sleep(5_000).then(() => "sigue vivo")]);
      expect(result).toBe(0);
    } finally {
      server.kill();
    }
  }, 30_000);

  it("los avisos del backend no ensucian el canal del protocolo", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ["run", join(import.meta.dir, "index.ts")],
      env: {
        ...(process.env as Record<string, string>),
        MCP_ACTING_USER_ID: "user_seed",
        MCP_API_KEY: "",
      },
      stderr: "ignore",
    });
    const client = new Client({ name: "test-client", version: "1.0.0" });
    // Llega aquí cada línea de stdout que no sea un mensaje del protocolo.
    const garbage: Error[] = [];
    client.onerror = (err) => garbage.push(err);
    await client.connect(transport);

    try {
      // Publicar avisa por correo a la búsqueda guardada, y ese envío escribe en consola.
      const res = await client.callTool({
        name: "set_land_status",
        arguments: { landId: "land_inactive", status: "active" },
      });
      expect(res.isError).toBeFalsy();
      expect(await Notification.countDocuments({ type: "saved_search_match" })).toBe(1);
      expect(garbage).toEqual([]);
    } finally {
      await client.close();
    }
  }, 30_000);
});

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { connectMongoose, disconnectMongoose } from "@backend/db/mongoose";
import { config } from "./config";
import { assertStartupAuth } from "./auth";
import { buildToolContext } from "./context";
import { redirectConsoleToStderr } from "./lib/stdout-guard";
import { createServer } from "./server";
import { waitForRunningTools } from "./tools/define-tool";

/**
 * Entrypoint del servidor MCP de TerraShare. Transporte stdio para uso
 * local con clientes MCP. Conecta a la misma
 * MongoDB del backend y expone las tools registradas.
 *
 * Importante: en stdio, stdout es el canal del protocolo — el logging va a
 * stderr para no corromper los mensajes JSON-RPC.
 */
async function main(): Promise<void> {
  redirectConsoleToStderr();
  assertStartupAuth();

  await connectMongoose();
  console.error(`[mcp-server] Conectado a MongoDB (${config.mongoUri.replace(/\/\/[^@]*@/, "//***@")})`);

  const ctx = await buildToolContext();
  if (ctx.actingUser) {
    console.error(`[mcp-server] Actuando como ${ctx.actingUser.clerkUserId} (rol: ${ctx.actingUser.role})`);
  } else if (ctx.unknownUserId) {
    console.error(
      `[mcp-server] MCP_ACTING_USER_ID es '${ctx.unknownUserId}', pero ese usuario no existe: solo tools públicas`,
    );
  } else {
    console.error("[mcp-server] Sin identidad (MCP_ACTING_USER_ID no configurado): solo tools públicas");
  }

  const server = createServer(buildToolContext);
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // El cliente se fue: sin esto, la conexión a Mongo dejaría el proceso huérfano.
  process.stdin.once("end", async () => {
    await waitForRunningTools();
    await disconnectMongoose();
    process.exit(0);
  });

  console.error(`[mcp-server] ${config.serverName} v${config.serverVersion} listo (stdio)`);
}

main().catch((err) => {
  console.error("[mcp-server] Error fatal:", err);
  process.exit(1);
});

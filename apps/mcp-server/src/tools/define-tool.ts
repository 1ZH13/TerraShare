import type { McpServer, ToolCallback } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z, type ZodRawShape } from "zod";

import type { ContextSource, ToolContext } from "../context";
import { consumeToken, issueToken } from "./confirmation-store";

/**
 * Andamiaje común para definir tools MCP.
 *
 * Estandariza para todas las tools (y para quien las implemente):
 * - Validación de entrada con Zod (la hace el SDK a partir de `inputSchema`).
 * - Puerta de permisos declarativa (`requires`).
 * - Manejo de errores uniforme → resultado MCP con `isError` (nunca crash).
 * - Formato de salida consistente: texto JSON + `structuredContent`.
 * - Logging estructurado a stderr (stdout es el canal del protocolo).
 *
 * Así, añadir una tool (HU-64..HU-92) se reduce a: input Zod + handler que
 * consulta/muta Mongo usando `ctx.actingUser` y los helpers `can*`.
 */

/** Error de negocio en una tool → se devuelve como resultado de error legible. */
export class ToolError extends Error {}

/**
 * Texto que ve el cliente. Solo se cuentan los errores de negocio y los de
 * validación; el mensaje de cualquier otro fallo puede llevar datos internos.
 */
function describeError(err: unknown): string {
  if (err instanceof ToolError) return err.message;

  // Por nombre y no con `instanceof`: `shared` usa su propia copia de Zod.
  const { name, issues } = (err ?? {}) as Partial<z.ZodError>;
  if (name === "ZodError" && Array.isArray(issues)) {
    const details = issues.map(({ path, message }) =>
      path.length > 0 ? `${path.join(".")}: ${message}` : message,
    );
    return `Datos no válidos. ${details.join("; ")}`;
  }

  return "Error interno del servidor. Inténtalo de nuevo; si continúa, revisa el registro del servidor.";
}

export type ToolAccess = "public" | "user" | "admin";

/**
 * Configuración de seguridad de una tool sensible. Se aplica en el
 * andamiaje `registerTool`, de forma que las capas comunes no se reimplementan
 * por tool:
 *  - **A (confirm):** exige `confirm: true` en la llamada.
 *  - **B (preview 2 pasos):** si se define `preview`, la 1ª llamada devuelve un
 *    resumen + `confirmationToken` sin ejecutar; la acción solo procede en una 2ª
 *    llamada con ese token. Cuando hay `preview`, `confirm` es redundante y se ignora.
 *  - **F (interruptor):** si `enabled()` devuelve `false`, la tool queda desactivada.
 */
export interface SensitiveConfig {
  /** Capa A: exige `confirm: true`. Ignorado si se define `preview`. */
  confirm?: boolean;
  /** Capa B: genera un resumen legible de la acción a confirmar. Activa el flujo de 2 pasos. */
  preview?: (args: Record<string, unknown>, ctx: ToolContext) => Promise<unknown> | unknown;
  /** Capa F: si devuelve `false`, la tool está desactivada por configuración. */
  enabled?: () => boolean;
}

export interface ToolDefinition<Shape extends ZodRawShape> {
  name: string;
  title: string;
  description: string;
  inputSchema: Shape;
  /** Acceso requerido: `public` (por defecto), `user` (autenticado) o `admin`. */
  requires?: ToolAccess;
  /** Configuración de seguridad para acciones sensibles (confirmación / preview / interruptor). */
  sensitive?: SensitiveConfig;
  /** Lógica de la tool. Recibe los args validados y el contexto (usuario que actúa). */
  handler: (args: Record<string, unknown>, ctx: ToolContext) => Promise<unknown> | unknown;
}

type ToolResult = CallToolResult;

function ok(data: unknown): ToolResult {
  const isPlainObject = data !== null && typeof data === "object" && !Array.isArray(data);
  return {
    content: [{ type: "text", text: JSON.stringify(data ?? null, null, 2) }],
    ...(isPlainObject ? { structuredContent: data as Record<string, unknown> } : {}),
  };
}

function fail(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Comprueba el acceso declarado contra el usuario que actúa. Devuelve un mensaje si falla. */
function checkAccess(requires: ToolAccess, ctx: ToolContext): string | null {
  if (requires === "public") return null;
  if (!ctx.actingUser) {
    if (ctx.unknownUserId) {
      return `El usuario configurado en MCP_ACTING_USER_ID ('${ctx.unknownUserId}') no existe en la base de datos.`;
    }
    return "Esta tool requiere un usuario autenticado. Configura MCP_ACTING_USER_ID en el servidor.";
  }
  if (ctx.actingUser.status === "blocked") {
    return "El usuario configurado está bloqueado.";
  }
  if (requires === "admin" && ctx.actingUser.role !== "admin") {
    return "Esta tool requiere rol de administrador.";
  }
  return null;
}

/** Parámetros que el andamiaje añade al `inputSchema` de una tool sensible. */
const SENSITIVE_FIELDS = {
  confirm: z
    .boolean()
    .optional()
    .describe("Confirmación explícita de la acción sensible (debe ser true)."),
  confirmationToken: z
    .string()
    .optional()
    .describe("Token devuelto por la vista previa; requerido para ejecutar la acción."),
};

/**
 * Aplica las capas de seguridad declaradas en `def.sensitive` y, si todo
 * pasa, ejecuta el handler. Devuelve un `ToolResult`: la vista previa (paso 1),
 * un error legible, o el resultado del handler (paso 2 / acción confirmada).
 */
async function runSensitive<Shape extends ZodRawShape>(
  def: ToolDefinition<Shape>,
  s: SensitiveConfig,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolResult> {
  if (s.enabled && !s.enabled()) {
    return fail(`La tool '${def.name}' está desactivada por configuración.`);
  }

  // Separa los parámetros del andamiaje de los argumentos propios de la tool.
  const { confirm, confirmationToken, ...toolArgs } = args as {
    confirm?: unknown;
    confirmationToken?: unknown;
    [k: string]: unknown;
  };

  if (s.preview) {
    const token = typeof confirmationToken === "string" ? confirmationToken.trim() : "";
    if (!token) {
      // Paso 1: devuelve la vista previa + token, SIN ejecutar la acción.
      const preview = await s.preview(toolArgs, ctx);
      const issued = issueToken(def.name, toolArgs);
      return ok({
        requiresConfirmation: true,
        action: def.name,
        preview,
        confirmationToken: issued.token,
        expiresInSeconds: issued.ttlSeconds,
        hint: "Vuelve a llamar a esta tool con los mismos argumentos más 'confirmationToken' para ejecutar la acción.",
      });
    }
    // Paso 2: valida el token (un solo uso, no expirado, mismos args) y ejecuta.
    const check = consumeToken(token, def.name, toolArgs);
    if (!check.ok) return fail(check.message);
    return ok(await def.handler(toolArgs, ctx));
  }

  // Solo capa A (confirmación) sin vista previa.
  if (s.confirm && confirm !== true) {
    return fail("Esta acción sensible requiere confirmación explícita (confirm: true).");
  }
  return ok(await def.handler(toolArgs, ctx));
}

const running = new Set<Promise<unknown>>();

/** Termina cuando no queda ninguna tool a medias (p. ej. un reembolso en curso). */
export async function waitForRunningTools(): Promise<void> {
  while (running.size > 0) await Promise.allSettled(running);
}

/** Registra una tool en el servidor MCP aplicando el andamiaje común. */
export function registerTool<Shape extends ZodRawShape>(
  server: McpServer,
  context: ContextSource,
  def: ToolDefinition<Shape>,
): void {
  const requires = def.requires ?? "public";

  // Las tools sensibles anuncian además `confirm` y `confirmationToken`. El cast
  // acompaña al del callback: el SDK valida los args contra este shape en runtime.
  const inputSchema = (
    def.sensitive ? { ...def.inputSchema, ...SENSITIVE_FIELDS } : def.inputSchema
  ) as unknown as Shape;

  // El SDK ya valida los args contra `inputSchema` antes de llamar al callback;
  // aquí los tratamos como `Record<string, unknown>` (las tools los consumen con
  // su propio tipado). El cast salva la varianza del genérico del SDK.
  const run = async (args: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const resolved = typeof context === "function" ? await context() : context;
      // En una tool pública, quien está bloqueado es un visitante más, como en la API.
      const ctx: ToolContext =
        requires === "public" && resolved.actingUser?.status === "blocked"
          ? { actingUser: null }
          : resolved;

      const denied = checkAccess(requires, ctx);
      if (denied) return fail(denied);

      if (def.sensitive) {
        return await runSensitive(def, def.sensitive, args ?? {}, ctx);
      }

      const data = await def.handler(args, ctx);
      return ok(data);
    } catch (err) {
      // stderr: stdout es el canal JSON-RPC del protocolo.
      console.error(`[mcp-server] tool '${def.name}' error:`, err);
      return fail(describeError(err));
    }
  };

  const callback = ((args: Record<string, unknown>) => {
    const call = run(args).finally(() => running.delete(call));
    running.add(call);
    return call;
  }) as unknown as ToolCallback<Shape>;

  server.registerTool(
    def.name,
    { title: def.title, description: def.description, inputSchema },
    callback,
  );
}

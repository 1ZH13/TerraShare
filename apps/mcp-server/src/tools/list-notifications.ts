import { z } from "zod";

import { Notification } from "@backend/db/schemas";
import { findPage, paginationInput, type PagedResult, type PageRequest } from "../lib/pagination";
import { ToolError, type ToolDefinition } from "./define-tool";

/**
 * Tool HU-85: Listar notificaciones. Devuelve las notificaciones
 * del usuario autenticado, con opción de filtrar solo no leídas.
 * Es la misma colección que lee `GET /notifications`.
 */

export const listNotificationsInput = {
  unreadOnly: z.boolean().optional().describe("Mostrar solo notificaciones no leídas"),
  ...paginationInput,
};

export type ListNotificationsInput = z.infer<z.ZodObject<typeof listNotificationsInput>>;

/**
 * Función pura de búsqueda (testeable de forma aislada). Devuelve las
 * notificaciones del usuario, con filtro opcional de no leídas.
 */
export async function listNotifications(rawInput: PageRequest & {
  actingUserId: string | null;
  unreadOnly?: boolean;
}): Promise<PagedResult> {
  if (!rawInput.actingUserId) {
    throw new ToolError("Se requiere un usuario autenticado");
  }

  // Cada uno ve solo las suyas, también un administrador: igual que en la web.
  const query: Record<string, unknown> = { userId: rawInput.actingUserId };

  if (rawInput.unreadOnly) {
    query.read = false;
  }

  return findPage(Notification, query, rawInput);
}

/**
 * Definición de la tool. Requiere usuario autenticado (scope user).
 */
export const listNotificationsTool: ToolDefinition<typeof listNotificationsInput> = {
  name: "list_notifications",
  title: "Listar notificaciones",
  description:
    "Devuelve las notificaciones del usuario. Permite filtrar por no leídas.",
  inputSchema: listNotificationsInput,
  requires: "user",
  handler: (args, ctx) =>
    listNotifications({
      actingUserId: ctx.actingUser?.id ?? null,
      unreadOnly: args.unreadOnly as boolean | undefined,
      page: args.page as number | undefined,
      pageSize: args.pageSize as number | undefined,
    }),
};

import { Chat } from "@backend/db/schemas";
import { isAdmin } from "@backend/lib/auth-helpers";
import { findPage, paginationInput, type PagedResult, type PageRequest } from "../lib/pagination";
import { ToolError, type ToolDefinition } from "./define-tool";

/**
 * Tool HU-81: Listar chats. Devuelve los chats donde el usuario
 * es participante. Los administradores ven todos los chats.
 */

export const listChatsInput = paginationInput;

export async function listChats(rawInput: PageRequest & {
  actingUserId: string | null;
  actingUserRole?: string;
}): Promise<PagedResult> {
  if (!rawInput.actingUserId) {
    throw new ToolError("Se requiere un usuario autenticado");
  }

  const query: Record<string, unknown> = {};
  if (
    !isAdmin({
      id: rawInput.actingUserId,
      role: rawInput.actingUserRole ?? "user",
    } as any)
  ) {
    query["participants.userId"] = rawInput.actingUserId;
  }

  return findPage(Chat, query, rawInput);
}

/**
 * Definición de la tool. Requiere usuario autenticado.
 */
export const listChatsTool: ToolDefinition<typeof listChatsInput> = {
  name: "list_chats",
  title: "Listar chats",
  description:
    "Devuelve los chats donde el usuario es participante. Los administradores ven todos los chats.",
  inputSchema: listChatsInput,
  requires: "user",
  handler: (args, ctx) =>
    listChats({
      actingUserId: ctx.actingUser?.id ?? null,
      actingUserRole: ctx.actingUser?.role,
      page: args.page as number | undefined,
      pageSize: args.pageSize as number | undefined,
    }),
};

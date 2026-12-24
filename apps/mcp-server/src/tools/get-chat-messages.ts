import { z } from "zod";

import { Chat, ChatMessage } from "@backend/db/schemas";
import { canReadChat } from "@backend/lib/auth-helpers";
import { findPage, paginationInput, type PagedResult, type PageRequest } from "../lib/pagination";
import { ToolError, type ToolDefinition } from "./define-tool";

export const getChatMessagesInput = {
  chatId: z.string().min(1).describe("ID del chat"),
  ...paginationInput,
};

export async function getChatMessages(rawInput: PageRequest & {
  chatId: string;
  actingUserId: string | null;
  actingUserRole?: string;
}): Promise<PagedResult> {
  if (!rawInput.actingUserId) {
    throw new ToolError("Se requiere un usuario autenticado");
  }

  const chat = await Chat.findOne({ id: rawInput.chatId }).lean();
  if (!chat) throw new ToolError("Chat no encontrado");

  if (
    !canReadChat(
      { id: rawInput.actingUserId, role: rawInput.actingUserRole ?? "user" } as any,
      chat as any
    )
  ) {
    throw new ToolError("No autorizado para ver este chat");
  }

  const result = await findPage(ChatMessage, { chatId: rawInput.chatId }, rawInput);
  // La página llega de lo más nuevo a lo más viejo; se lee al revés.
  return { ...result, items: result.items.reverse() };
}

export const getChatMessagesTool: ToolDefinition<typeof getChatMessagesInput> = {
  name: "get_chat_messages",
  title: "Obtener mensajes de chat",
  description:
    "Devuelve los mensajes de un chat ordenados por fecha. La página 1 trae los más recientes. Solo los participantes o un administrador pueden verlos.",
  inputSchema: getChatMessagesInput,
  requires: "user",
  handler: (args, ctx) =>
    getChatMessages({
      chatId: args.chatId as string,
      actingUserId: ctx.actingUser?.id ?? null,
      actingUserRole: ctx.actingUser?.role,
      page: args.page as number | undefined,
      pageSize: args.pageSize as number | undefined,
    }),
};

import { z } from "zod";
import { AuditEvent } from "@backend/db/schemas";
import { canAccessAuditEvents } from "@backend/lib/auth-helpers";
import { findPage, paginationInput, type PagedResult, type PageRequest } from "../lib/pagination";
import { ToolError, type ToolDefinition } from "./define-tool";

export const listAuditEventsInput = {
  entity: z.enum(["auth", "user", "land", "rental_request", "contract", "payment", "chat", "report", "webhook", "backup"]).optional().describe("Filtrar por tipo de entidad"),
  action: z.enum(["created", "updated", "deleted", "approved", "rejected", "cancelled", "paid", "refunded", "signed", "completed", "status_changed", "verified"]).optional().describe("Filtrar por tipo de acción"),
  ...paginationInput,
};

export async function listAuditEvents(rawInput: PageRequest & {
  actingUserId: string | null;
  actingUserRole?: string;
  entity?: string;
  action?: string;
}): Promise<PagedResult> {
  if (!rawInput.actingUserId) {
    throw new ToolError("Se requiere un usuario autenticado");
  }

  if (!canAccessAuditEvents({ id: rawInput.actingUserId, role: rawInput.actingUserRole ?? "user" } as any)) {
    throw new ToolError("No autorizado");
  }

  const query: Record<string, unknown> = {};
  if (rawInput.entity) query.entity = rawInput.entity;
  if (rawInput.action) query.action = rawInput.action;

  return findPage(AuditEvent, query, rawInput);
}

export const listAuditEventsTool: ToolDefinition<typeof listAuditEventsInput> = {
  name: "list_audit_events",
  title: "Listar eventos de auditoría",
  description: "Devuelve los eventos de auditoría del sistema. Solo administradores. Permite filtrar por entidad y acción.",
  inputSchema: listAuditEventsInput,
  requires: "admin",
  handler: (args, ctx) =>
    listAuditEvents({
      actingUserId: ctx.actingUser?.id ?? null,
      actingUserRole: ctx.actingUser?.role,
      entity: args.entity as string | undefined,
      action: args.action as string | undefined,
      page: args.page as number | undefined,
      pageSize: args.pageSize as number | undefined,
    }),
};

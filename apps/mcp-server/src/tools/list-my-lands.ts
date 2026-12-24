import { z } from "zod";

import { Land } from "@backend/db/schemas";
import { findPage, paginationInput, type PagedResult, type PageRequest } from "../lib/pagination";
import { ToolError, type ToolDefinition } from "./define-tool";

/**
 * Tool HU-68: Listar mis terrenos. Devuelve todos los terrenos
 * pertenecientes al dueño autenticado, incluyendo estado y métricas básicas.
 */

export const listMyLandsInput = paginationInput;

export type ListMyLandsInput = z.infer<z.ZodObject<typeof listMyLandsInput>>;

/**
 * Función pura de búsqueda (testeable de forma aislada). Busca todos los
 * terrenos donde ownerId coincide con el usuario autenticado.
 */
export async function listMyLands(rawInput: PageRequest & { actingUserId: string | null }): Promise<PagedResult> {
  if (!rawInput.actingUserId) {
    throw new ToolError("Se requiere un usuario autenticado");
  }

  // Excluye terrenos con borrado lógico (soft-delete).
  const query = { ownerId: rawInput.actingUserId, deletedAt: null };
  return findPage(Land, query, rawInput);
}

/**
 * Definición de la tool. Requiere usuario autenticado (scope owner).
 */
export const listMyLandsTool: ToolDefinition<typeof listMyLandsInput> = {
  name: "list_my_lands",
  title: "Listar mis terrenos",
  description:
    "Devuelve, por páginas, los terrenos del dueño autenticado, incluyendo estado, área, precio y ubicación.",
  inputSchema: listMyLandsInput,
  requires: "user",
  handler: (args, ctx) =>
    listMyLands({
      actingUserId: ctx.actingUser?.id ?? null,
      page: args.page as number | undefined,
      pageSize: args.pageSize as number | undefined,
    }),
};

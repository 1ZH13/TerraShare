import { z } from "zod";

import { Land } from "@backend/db/schemas";
import { changeLandStatus } from "@backend/lib/land-status";
import type { ActingUser } from "../context";
import { ToolError, type ToolDefinition } from "./define-tool";
import { canMutateLand } from "../permissions";

/**
 * Tool HU-67: Cambiar estado de un terreno. Permite al dueño
 * activar, desactivar o poner en borrador su terreno.
 */

export const setLandStatusInput = {
  landId: z.string().min(1).describe("ID del terreno"),
  status: z.enum(["draft", "active", "inactive"]).describe("Nuevo estado del terreno"),
};

export type SetLandStatusInput = z.infer<z.ZodObject<typeof setLandStatusInput>>;

/**
 * Función pura (testeable de forma aislada). Cambia el estado igual que la API:
 * audita y, al publicar, avisa a las búsquedas guardadas que coinciden.
 */
export async function setLandStatus(rawInput: {
  landId: string;
  status: "draft" | "active" | "inactive";
  actingUserId: string | null;
  actingUserRole?: ActingUser["role"];
}): Promise<Record<string, unknown>> {
  if (!rawInput.actingUserId) {
    throw new ToolError("Se requiere un usuario autenticado");
  }

  const land = await Land.findOne({ id: rawInput.landId, deletedAt: null }).lean();
  if (!land) throw new ToolError("Terreno no encontrado");

  const actor = { id: rawInput.actingUserId, role: rawInput.actingUserRole ?? "user" };
  if (!canMutateLand(actor as ActingUser, land)) {
    throw new ToolError("No autorizado para modificar este terreno");
  }

  const { _id, __v, ...current } = land;
  const { updated, alerts } = await changeLandStatus(current, rawInput.status, actor);
  await alerts;
  return updated;
}

/**
 * Definición de la tool. Requiere usuario autenticado (scope owner).
 */
export const setLandStatusTool: ToolDefinition<typeof setLandStatusInput> = {
  name: "set_land_status",
  title: "Cambiar estado de terreno",
  description:
    "Cambia el estado de un terreno (draft/active/inactive). Solo el dueño o un administrador pueden modificarlo.",
  inputSchema: setLandStatusInput,
  requires: "user",
  handler: (args, ctx) =>
    setLandStatus({
      landId: args.landId as string,
      status: args.status as "draft" | "active" | "inactive",
      actingUserId: ctx.actingUser?.id ?? null,
      actingUserRole: ctx.actingUser?.role,
    }),
};

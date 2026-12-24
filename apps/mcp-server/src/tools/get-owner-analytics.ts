import { z } from "zod";

import { buildOwnerAnalytics } from "@backend/lib/owner-analytics";
import { ToolError, type ToolDefinition } from "./define-tool";
import { isOwnerOrAdmin } from "../permissions";

const getOwnerAnalyticsInput = {
  ownerId: z.string().optional().describe("ID del dueño (default: el usuario autenticado)"),
};

export type GetOwnerAnalyticsInput = z.infer<z.ZodObject<typeof getOwnerAnalyticsInput>>;

export async function getOwnerAnalytics(
  rawInput: unknown,
  actingUser: { id: string; role: string },
): Promise<Record<string, unknown>> {
  const schema = z.object(getOwnerAnalyticsInput);
  const input = schema.parse(rawInput ?? {});

  const targetOwnerId = input.ownerId ?? actingUser.id;

  if (!isOwnerOrAdmin(actingUser as never, targetOwnerId)) {
    throw new ToolError("No autorizado para ver analiticas de otro usuario");
  }

  // Las mismas cifras que ve el dueño en su panel.
  return buildOwnerAnalytics(targetOwnerId);
}

export const getOwnerAnalyticsTool: ToolDefinition<typeof getOwnerAnalyticsInput> = {
  name: "get_owner_analytics",
  title: "Analiticas del dueño",
  description:
    "Obtiene metricas de analiticas para un propietario: terrenos activos, solicitudes, tasa de aprobacion (en %), ingresos y mas.",
  inputSchema: getOwnerAnalyticsInput,
  requires: "user",
  handler: async (args, ctx) => {
    const actingUser = ctx.actingUser!;
    return getOwnerAnalytics(args, actingUser);
  },
};

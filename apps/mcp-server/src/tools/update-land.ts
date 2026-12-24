import { z, type ZodRawShape } from "zod";
import { UpdateLandSchema } from "@terrashare/shared";

import { Land } from "@backend/db/schemas";
import { lacksMonthlyPrice, mergeLandUpdate } from "@backend/lib/land-update";
import { createAuditEvent } from "@backend/store/audit";
import type { ActingUser } from "../context";
import { ToolError, type ToolDefinition } from "./define-tool";
import { canMutateLand } from "../permissions";

const LandIdSchema = z.object({
  landId: z.string().min(1).describe("ID del terreno a actualizar"),
});

const fields = UpdateLandSchema.shape;

// Campos y reglas del schema compartido con la API; aquí solo se describen. El
// cast adapta la copia de Zod de `shared` a la de este paquete (ver create-land).
const updateLandInput = {
  ...LandIdSchema.shape,
  title: fields.title.describe("Nuevo título (mín. 3 caracteres)"),
  description: fields.description.describe("Nueva descripción"),
  area: fields.area.describe("Nueva área (mayor a 0)"),
  allowedUses: fields.allowedUses.describe("Usos permitidos del terreno"),
  location: fields.location.describe("Ubicación; solo cambian los datos que se envían"),
  availability: fields.availability.describe("Disponibilidad temporal"),
  priceRule: fields.priceRule.describe("Renta mensual; 0 solo si el terreno es de pura venta"),
  operation: fields.operation.describe("Tipo de operación"),
  salePrice: fields.salePrice.describe("Precio de venta"),
  water: fields.water.describe("Disponibilidad de agua"),
  access: fields.access.describe("Acceso al terreno"),
  features: fields.features.describe("Características adicionales"),
} as unknown as ZodRawShape;

export async function updateLand(
  rawInput: unknown,
  actingUser: Pick<ActingUser, "id" | "role">,
): Promise<Record<string, unknown>> {
  const { landId } = LandIdSchema.parse(rawInput ?? {});
  const updates = UpdateLandSchema.parse(rawInput);

  const current = await Land.findOne({ id: landId, deletedAt: null }).lean();
  if (!current) throw new ToolError("Terreno no encontrado");

  if (!canMutateLand(actingUser as ActingUser, current)) {
    throw new ToolError("No autorizado para modificar este terreno");
  }

  // Solo lo editado: guardar el documento entero desharía un cambio simultáneo.
  const changes = { ...mergeLandUpdate(current, updates), updatedAt: new Date() };
  if (lacksMonthlyPrice({ ...current, ...changes })) {
    throw new ToolError("Un terreno en alquiler necesita un precio mensual mayor a 0");
  }

  const doc = await Land.findOneAndUpdate(
    { id: landId, deletedAt: null },
    { $set: changes },
    { returnDocument: "after" },
  );
  if (!doc) throw new ToolError("Terreno no encontrado");
  const { _id, __v, ...updated } = doc.toObject();

  await createAuditEvent({
    actor: { id: actingUser.id, role: actingUser.role },
    entity: "land",
    action: "updated",
    entityId: landId,
    metadata: { fields: Object.keys(updates) },
  });

  return updated;
}

export const updateLandTool: ToolDefinition<typeof updateLandInput> = {
  name: "update_land",
  title: "Actualizar terreno",
  description:
    "Actualiza los datos de un terreno existente. Solo el propietario o un administrador pueden modificarlo. Los campos id y ownerId no se alteran.",
  inputSchema: updateLandInput,
  requires: "user",
  handler: async (args, ctx) => {
    const actingUser = ctx.actingUser!;
    return updateLand(args, actingUser);
  },
};

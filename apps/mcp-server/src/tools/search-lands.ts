import { z } from "zod";

import { Land } from "@backend/db/schemas";
import { buildLandQuery } from "@backend/lib/land-query";
import { ToolError, type ToolDefinition } from "./define-tool";

/**
 * Tool HU-63: Buscar terrenos. Espeja los filtros públicos de
 * `GET /lands` del backend (solo publicaciones activas), resueltos en la BD.
 */

// Shape de entrada (ZodRawShape) para el registro en el SDK MCP.
export const searchLandsInput = {
  q: z.string().optional().describe("Texto en título, descripción, provincia o distrito (sin distinguir tildes)"),
  province: z.string().optional().describe("Filtrar por provincia"),
  district: z.string().optional().describe("Filtrar por distrito"),
  use: z
    .enum(["agricultura", "ganaderia", "forestal", "acuicultura", "mixto", "otro"])
    .optional()
    .describe("Uso permitido"),
  operation: z.enum(["alquiler", "venta", "ambas"]).optional().describe("Tipo de operación; 'alquiler' y 'venta' incluyen los terrenos que admiten ambas"),
  priceMin: z.number().nonnegative().optional().describe("Renta mensual mínima (descarta los terrenos solo en venta)"),
  priceMax: z.number().nonnegative().optional().describe("Renta mensual máxima (descarta los terrenos solo en venta)"),
  areaMin: z.number().nonnegative().optional().describe("Área mínima en hectáreas"),
  areaMax: z.number().nonnegative().optional().describe("Área máxima en hectáreas"),
  availableFrom: z.string().optional().describe("Disponible desde esta fecha (AAAA-MM-DD)"),
  availableTo: z.string().optional().describe("Disponible hasta esta fecha (AAAA-MM-DD)"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  sort: z.enum(["createdAt", "price", "area"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
};

const SearchLandsSchema = z.object(searchLandsInput);
export type SearchLandsInput = z.infer<typeof SearchLandsSchema>;

export interface SearchLandsResult {
  items: Record<string, unknown>[];
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
}

/**
 * Función pura de búsqueda (testeable de forma aislada). Usa los
 * mismos filtros que el catálogo (`buildLandQuery`), pagina y ordena.
 */
export async function searchLands(rawInput: unknown): Promise<SearchLandsResult> {
  const input = SearchLandsSchema.parse(rawInput ?? {});

  if (input.areaMin !== undefined && input.areaMax !== undefined && input.areaMin > input.areaMax) {
    throw new ToolError("El área mínima no puede superar la máxima.");
  }

  const query = { ...buildLandQuery(input), deletedAt: null };

  const sortField = input.sort === "price" ? "priceRule.pricePerMonth" : input.sort === "area" ? "area" : "createdAt";
  const sortDir = input.order === "asc" ? 1 : -1;

  const totalItems = await Land.countDocuments(query);
  const totalPages = Math.max(1, Math.ceil(totalItems / input.pageSize));
  const docs = await Land.find(query)
    // El id desempata: sin él, un terreno podría repetirse en dos páginas.
    .sort({ [sortField]: sortDir, id: 1 })
    .skip((input.page - 1) * input.pageSize)
    .limit(input.pageSize)
    .lean();

  const items = (docs as unknown as Record<string, unknown>[]).map((d) => {
    const { _id, __v, ...rest } = d;
    return rest;
  });

  return {
    items,
    pagination: { page: input.page, pageSize: input.pageSize, totalItems, totalPages },
  };
}

/**
 * Definición de la tool (referencia para las demás HU-64..HU-92). Es pública
 * (no requiere identidad): busca solo publicaciones activas.
 */
export const searchLandsTool: ToolDefinition<typeof searchLandsInput> = {
  name: "search_lands",
  title: "Buscar terrenos",
  description:
    "Busca terrenos publicados (activos) con filtros por texto, ubicación, uso, operación, precio y área. Devuelve resultados paginados.",
  inputSchema: searchLandsInput,
  requires: "public",
  handler: (args) => searchLands(args),
};

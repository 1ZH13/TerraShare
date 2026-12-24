import { z } from "zod";

/** Parámetros de paginación comunes a las tools que listan. */
export const paginationInput = {
  page: z.number().int().min(1).default(1).describe("Página (empieza en 1)"),
  pageSize: z.number().int().min(1).max(100).default(50).describe("Resultados por página (máx. 100)"),
};
const PaginationSchema = z.object(paginationInput);

/** Página pedida; `undefined` equivale al valor por defecto. */
export type PageRequest = { page?: number; pageSize?: number };

export interface PagedResult {
  items: Record<string, unknown>[];
  /** Total de resultados, no solo los de esta página. */
  total: number;
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
}

/** Lo que se usa de un modelo de Mongoose. */
interface ListableModel {
  countDocuments(query: Record<string, unknown>): PromiseLike<number>;
  // El tipo de la consulta depende de cada modelo.
  find(query: Record<string, unknown>): any;
}

/** Devuelve una página, de lo más reciente a lo más antiguo, sin campos internos. */
export async function findPage(
  model: ListableModel,
  query: Record<string, unknown>,
  request: PageRequest,
): Promise<PagedResult> {
  const { page, pageSize } = PaginationSchema.parse({ page: request.page, pageSize: request.pageSize });

  const [total, docs] = await Promise.all([
    model.countDocuments(query),
    model
      .find(query)
      // El id desempata: sin él, un resultado podría repetirse en dos páginas.
      .sort({ createdAt: -1, id: 1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean() as Promise<Record<string, unknown>[]>,
  ]);

  return {
    items: docs.map(({ _id, __v, ...rest }) => rest),
    total,
    pagination: { page, pageSize, totalItems: total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

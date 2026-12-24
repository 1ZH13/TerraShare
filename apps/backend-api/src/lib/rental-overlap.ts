import { RentalRequest } from "../db/schemas";

/** Estados en los que una solicitud ya reserva el terreno para sus fechas. */
const BLOCKING_STATUSES = ["approved", "pending_payment", "paid"] as const;

/**
 * ¿Hay ya un alquiler comprometido que pise estas fechas?
 *
 * Recorre TODAS las solicitudes comprometidas del terreno: mirar solo la primera
 * dejaba pasar solapes en cuanto había más de una en fechas distintas. La
 * comparten la API REST y las tools MCP.
 */
export async function hasOverlappingRental(
  landId: string,
  period: { startDate: string; endDate: string },
  excludeRequestId?: string,
): Promise<boolean> {
  const start = Date.parse(period.startDate);
  const end = Date.parse(period.endDate);

  const committed = await RentalRequest.find({
    landId,
    operation: { $ne: "venta" },
    status: { $in: BLOCKING_STATUSES },
    ...(excludeRequestId ? { id: { $ne: excludeRequestId } } : {}),
  }).lean();

  return committed.some(
    ({ period: other }) =>
      !!other?.startDate &&
      !!other.endDate &&
      start < Date.parse(other.endDate) &&
      end > Date.parse(other.startDate),
  );
}

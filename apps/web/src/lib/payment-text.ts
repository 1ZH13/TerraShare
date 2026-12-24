/**
 * Texto de pago confirmado. Si no se pudo leer la solicitud, no se afirma si
 * fue un alquiler o una compra.
 */
export function paidMessage(operation: string | undefined): string {
  if (operation === "venta") return "Tu compra quedó confirmada. El propietario ya fue notificado.";
  if (operation === "alquiler") return "Tu alquiler quedó activo. El propietario ya fue notificado.";
  return "Tu pago quedó registrado. El propietario ya fue notificado.";
}

/**
 * Muestra una fecha de calendario (inicio de un alquiler, disponibilidad). Se lee
 * en UTC porque es un día y no un instante: con la hora de Panamá, el 1 de enero
 * se convertía en el 31 de diciembre.
 */
export function formatCalendarDay(
  day: string | undefined,
  options: Intl.DateTimeFormatOptions,
  fallback = "—",
): string {
  const date = new Date(day ?? "");
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString("es-PA", { ...options, timeZone: "UTC" });
}

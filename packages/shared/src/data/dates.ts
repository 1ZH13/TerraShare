/** Panamá va siempre 5 horas por detrás de UTC, sin horario de verano. */
const PANAMA_OFFSET_MS = 5 * 60 * 60 * 1000;

export const PAST_START_MESSAGE = "La fecha de inicio no puede ser anterior a hoy.";

/** Día de hoy en Panamá, como `AAAA-MM-DD`. */
export function todayInPanama(now: Date = new Date()): string {
  return new Date(now.getTime() - PANAMA_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * ¿Empieza antes de hoy? Cuenta el día escrito, sin convertir la hora: quien elige
 * «24 de diciembre» se refiere a ese día, venga como fecha o como medianoche UTC.
 */
export function startsInThePast(startDate: string, now: Date = new Date()): boolean {
  const day = /^\d{4}-\d{2}-\d{2}/.exec(startDate)?.[0] ?? todayInPanama(new Date(startDate));
  return day < todayInPanama(now);
}

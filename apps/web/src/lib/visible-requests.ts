const MIN_SHOWN = 6;

/**
 * Solicitudes que enseña el inicio: primero y todas las que se pueden atender,
 * porque solo se atienden desde ahí. Las recién atendidas (`handled`) conservan
 * su sitio para que se vea en qué quedaron.
 */
export function visibleRequests<T extends { id: string }>(
  requests: T[],
  needsAction: (request: T) => boolean,
  handled: ReadonlySet<string>,
): T[] {
  const isFirst = (r: T) => needsAction(r) || handled.has(r.id);
  const first = requests.filter(isFirst);
  const rest = requests.filter((r) => !isFirst(r));
  return [...first, ...rest].slice(0, Math.max(MIN_SHOWN, first.length));
}

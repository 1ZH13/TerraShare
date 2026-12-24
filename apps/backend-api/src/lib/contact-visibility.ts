interface ContactProfile {
  phone?: string;
  showPhone?: boolean;
}

/**
 * Teléfono que puede ver quien pregunta. Los demás solo lo reciben si su dueño
 * lo ha activado en el perfil: sin una elección guardada, no se comparte.
 */
export function visiblePhone(
  owner: ContactProfile | null | undefined,
  isSelf: boolean,
): string | null {
  if (!isSelf && owner?.showPhone !== true) return null;
  return owner?.phone ?? null;
}

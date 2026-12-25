/** Acciones que piden sesión y se terminan al volver de iniciarla. */
export type PendingAction = "favorite" | "contact" | "report" | "visit" | "save-search";

const RETURN_KEY = "terrashare-volver";
const ACTION_KEY = "terrashare-accion";
/** Quien abandona el acceso y entra mucho después ya no espera que siga la acción. */
const ACTION_TTL_MS = 15 * 60 * 1000;

/** Solo rutas de esta web: un enlace no debe poder llevar fuera tras iniciar sesión. */
export function safeReturnTo(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^\/(?![/\\])/.test(value)) return undefined;
  const url = new URL(value, "http://web.invalid");
  return url.origin === "http://web.invalid" ? url.pathname + url.search : undefined;
}

export const rememberReturnTo = (path: string) => sessionStorage.setItem(RETURN_KEY, path);

export function takeReturnTo(): string | undefined {
  const path = safeReturnTo(sessionStorage.getItem(RETURN_KEY));
  sessionStorage.removeItem(RETURN_KEY);
  return path;
}

/** No viaja en la URL: así un enlace no puede hacer nada en nombre de quien lo abre. */
export const rememberAction = (action: PendingAction, landId = "") =>
  sessionStorage.setItem(ACTION_KEY, JSON.stringify({ action, landId, at: Date.now() }));

/** Devuelve el terreno de la acción pendiente, una sola vez, o `undefined` si no hay. */
export function takeAction(action: PendingAction, landId?: string): string | undefined {
  const pending = JSON.parse(sessionStorage.getItem(ACTION_KEY) ?? "null");
  if (pending?.action !== action || (landId !== undefined && pending.landId !== landId)) return undefined;
  sessionStorage.removeItem(ACTION_KEY);
  return Date.now() - pending.at < ACTION_TTL_MS ? pending.landId : undefined;
}

import { randomBytes } from "node:crypto";

import type { DemoAccount } from "../db/demo-accounts";

/** Archivo local con los accesos de prueba. Nunca debe entrar en git. */
export const CREDENTIALS_FILE = "credenciales-locales.md";

export interface Credential {
  account: DemoAccount;
  clerkUserId: string;
  /** Falta si la cuenta ya existía y no se conoce su contraseña. */
  password?: string;
}

/** 24 caracteres aleatorios sin símbolos que rompan la tabla. */
export const generatePassword = (): string => randomBytes(18).toString("base64url");

/** Lee las contraseñas ya guardadas, por correo. */
export function readPasswords(markdown: string): Map<string, string> {
  const passwords = new Map<string, string>();
  for (const line of markdown.split(/\r?\n/)) {
    const [email, password] = [...line.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
    if (line.startsWith("|") && email?.includes("@") && password && !password.startsWith("user_")) {
      passwords.set(email, password);
    }
  }
  return passwords;
}

export function renderCredentials(credentials: Credential[]): string {
  const rows = credentials.map(
    ({ account, clerkUserId, password }) =>
      `| ${account.purpose} | ${account.role} | \`${account.email}\` | ${password ? `\`${password}\`` : "no guardada"} | \`${clerkUserId}\` |`,
  );
  return `# Accesos de prueba (solo en este equipo)

Git y Docker ignoran este archivo. No lo compartas ni lo subas.

| Para | Rol | Correo | Contraseña | Id de Clerk |
|---|---|---|---|---|
${rows.join("\n")}

- **Código de verificación:** si Clerk pide un código por correo, siempre es \`424242\`.
  Los correos son ficticios y no reciben mensajes.
- **Recrear lo que falte:** \`bun run usuarios:prueba\` en \`apps/backend-api\`.
  No borra cuentas ni cambia las que ya existen.
- **Cambiar todas las contraseñas:** \`bun run usuarios:prueba --nuevas-contrasenas\`.
- **Cargar los datos de ejemplo:** \`bun run seed:demo\` en \`apps/backend-api\`.
  Borra y vuelve a crear los datos de la base local.
`;
}

/** Cambia o añade variables en el texto de un archivo .env sin tocar el resto. */
export function setEnvVars(content: string, vars: Record<string, string>): string {
  const pending = new Map(Object.entries(vars));
  const lines = content.split(/\r?\n/).map((line) => {
    const key = line.match(/^\s*([A-Z0-9_]+)\s*=/)?.[1];
    if (!key || !pending.has(key)) return line;
    const value = pending.get(key);
    pending.delete(key);
    return `${key}=${value}`;
  });
  while (lines.at(-1) === "") lines.pop();
  for (const [key, value] of pending) lines.push(`${key}=${value}`);
  return `${lines.join("\n")}\n`;
}

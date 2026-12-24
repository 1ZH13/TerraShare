/**
 * Crea en Clerk las cuentas de prueba que falten y guarda sus accesos.
 *
 *   bun run usuarios:prueba                       # crea solo las que falten
 *   bun run usuarios:prueba --nuevas-contrasenas  # además cambia todas las contraseñas
 *
 * No borra ninguna cuenta y solo funciona con una clave de desarrollo. Escribe
 * dos archivos ignorados por git: `credenciales-locales.md` en la raíz, con las
 * contraseñas, y `apps/backend-api/.env.local`, con los ids que usa `seed:demo`.
 */
import { createClerkClient, type User } from "@clerk/backend";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { DEMO_ACCOUNTS, type DemoAccount } from "../src/db/demo-accounts";
import {
  CREDENTIALS_FILE,
  generatePassword,
  readPasswords,
  renderCredentials,
  setEnvVars,
  type Credential,
} from "../src/lib/credentials-file";

const REPO = resolve(import.meta.dir, "../../..");
const CREDENTIALS_PATH = resolve(REPO, CREDENTIALS_FILE);
const ENV_LOCAL_PATH = resolve(import.meta.dir, "../.env.local");
const resetPasswords = process.argv.includes("--nuevas-contrasenas");

const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : "");
// Solo lectura y escritura para el dueño donde el sistema lo permita.
const write = (path: string, content: string) => writeFileSync(path, content, { mode: 0o600 });

/** Las contraseñas no se escriben si el archivo pudiera acabar en un commit. */
function assertIgnoredByGit(path: string): void {
  const { exitCode } = Bun.spawnSync(["git", "check-ignore", "-q", path], { cwd: REPO });
  if (exitCode !== 0) throw new Error(`git no ignora ${path}: añádelo a .gitignore antes de seguir`);
}

function getClerk() {
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  if (!secretKey.startsWith("sk_test_")) {
    throw new Error("CLERK_SECRET_KEY debe ser de desarrollo (sk_test_…)");
  }
  return createClerkClient({ secretKey });
}

async function main(): Promise<void> {
  const clerk = getClerk();
  assertIgnoredByGit(CREDENTIALS_PATH);
  assertIgnoredByGit(ENV_LOCAL_PATH);

  const accounts: DemoAccount[] = Object.values(DEMO_ACCOUNTS);
  const { data: users } = await clerk.users.getUserList({
    emailAddress: accounts.map((account) => account.email),
    limit: 100,
  });
  const existing = new Map<string, User>();
  for (const user of users) {
    for (const { emailAddress } of user.emailAddresses) existing.set(emailAddress, user);
  }

  const passwords = readPasswords(read(CREDENTIALS_PATH));
  // Parte de lo que ya hay: si algo falla a medias, no se pierde lo guardado.
  const credentials = new Map<DemoAccount, Credential>();
  for (const account of accounts) {
    const user = existing.get(account.email);
    if (user) {
      credentials.set(account, {
        account,
        clerkUserId: user.id,
        password: passwords.get(account.email),
      });
    }
  }

  for (const account of accounts) {
    let user = existing.get(account.email);
    let password = credentials.get(account)?.password;
    let result = "ya existía";

    if (!user) {
      password = generatePassword();
      user = await clerk.users.createUser({
        emailAddress: [account.email],
        password,
        firstName: account.firstName,
        lastName: account.lastName,
        publicMetadata: { role: account.role },
      });
      result = "creada";
    } else if (resetPasswords) {
      password = generatePassword();
      await clerk.users.updateUser(user.id, { password });
      result = "contraseña nueva";
    }

    credentials.set(account, { account, clerkUserId: user.id, password });
    // Se guarda tras cada cuenta: Clerk no vuelve a mostrar la contraseña.
    write(CREDENTIALS_PATH, renderCredentials([...credentials.values()]));

    const verified = user.primaryEmailAddress?.verification?.status === "verified";
    console.log(
      `${account.email}  rol ${String(user.publicMetadata.role)}  ${result}` +
        (verified ? "" : "  AVISO: correo sin verificar") +
        (password ? "" : "  AVISO: contraseña desconocida; usa --nuevas-contrasenas"),
    );
  }

  const ids = Object.fromEntries(
    [...credentials.values()].map((c) => [c.account.idVar, c.clerkUserId]),
  );
  write(ENV_LOCAL_PATH, setEnvVars(read(ENV_LOCAL_PATH), ids));
  console.log(`Accesos en ${CREDENTIALS_PATH}\nIds de los datos de ejemplo en ${ENV_LOCAL_PATH}`);
}

main().catch((error: unknown) => {
  // Los errores de Clerk pueden traer la petición entera: solo se muestra el motivo.
  const details = (error as { errors?: { message: string; longMessage?: string }[] }).errors;
  const reason = details?.map((e) => e.longMessage ?? e.message).join("; ");
  console.error("No se pudieron preparar las cuentas:", reason ?? (error as Error).message);
  process.exit(1);
});

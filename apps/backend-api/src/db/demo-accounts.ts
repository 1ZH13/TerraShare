/**
 * Cuentas de prueba con las que se inicia sesión. `scripts/crear-usuarios-prueba.ts`
 * las crea en Clerk y guarda sus ids en `.env.local`; el seed de demostración los
 * lee de ahí. Sin ese archivo se usan ids ficticios, que bastan para las pruebas.
 *
 * Las direcciones `+clerk_test` son de Clerk: no envían correo y su código de
 * verificación siempre es 424242.
 */
export interface DemoAccount {
  purpose: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "user" | "admin";
  /** Variable de entorno con su id de Clerk. */
  idVar: string;
  fallbackId: string;
}

export const DEMO_ACCOUNTS = {
  admin: {
    purpose: "Administrador: panel de administración",
    firstName: "Vero", lastName: "Administradora",
    email: "terra.admin+clerk_test@example.com",
    role: "admin", idVar: "SEED_ADMIN_CLERK_ID", fallbackId: "demo_admin",
  },
  main: {
    purpose: "Propietario principal: publica terrenos y también alquila",
    firstName: "Marta", lastName: "Ríos",
    email: "terra.marta+clerk_test@example.com",
    role: "user", idVar: "SEED_MAIN_CLERK_ID", fallbackId: "demo_main",
  },
  alice: {
    purpose: "Alice: dueña de los terrenos que alquila el propietario principal",
    firstName: "Alice", lastName: "Tester",
    email: "terra.alice+clerk_test@example.com",
    role: "user", idVar: "SEED_ALICE_CLERK_ID", fallbackId: "demo_alice",
  },
  bob: {
    purpose: "Bob: busca terrenos y hace solicitudes",
    firstName: "Bob", lastName: "Tester",
    email: "terra.bob+clerk_test@example.com",
    role: "user", idVar: "SEED_BOB_CLERK_ID", fallbackId: "demo_bob",
  },
} as const satisfies Record<string, DemoAccount>;

export const demoAccountId = (account: DemoAccount): string =>
  process.env[account.idVar]?.trim() || account.fallbackId;

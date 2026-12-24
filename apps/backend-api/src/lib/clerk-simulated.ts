import type { ClerkClient } from "@clerk/backend";

/**
 * Clerk de mentira para el entorno de QA: recuerda en memoria las cuentas
 * eliminadas y nunca sale a la red, así que no puede borrar ninguna real.
 * `adminId` es la única cuenta que se presenta como administradora.
 */
export function createSimulatedClerk(adminId?: string): ClerkClient {
  const deleted = new Set<string>();
  const assertExists = (userId: string) => {
    if (deleted.has(userId)) throw Object.assign(new Error("Not Found"), { status: 404 });
  };
  return {
    users: {
      getUser: async (userId: string) => {
        assertExists(userId);
        return {
          primaryEmailAddress: { emailAddress: `${userId.toLowerCase()}@qa.test` },
          primaryPhoneNumber: null,
          fullName: "Persona de prueba",
          publicMetadata: userId === adminId ? { role: "admin" } : {},
          twoFactorEnabled: false,
        };
      },
      deleteUser: async (userId: string) => {
        assertExists(userId);
        deleted.add(userId);
      },
    },
  } as unknown as ClerkClient;
}

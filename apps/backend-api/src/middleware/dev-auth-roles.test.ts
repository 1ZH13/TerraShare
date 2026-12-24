import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { User } from "../db/schemas";
import { requestJson } from "../lib/http-test-utils";
import { getStore } from "../store/in-memory-db";

const IDS = ["roles_user", "roles_admin", "roles_blocked"] as const;
const [USER, ADMIN, BLOCKED] = IDS;

const as = (id: string, role?: string) => ({
  headers: { "x-dev-user-id": id, ...(role ? { "x-dev-role": role } : {}) },
});

const clean = async () => {
  for (const id of IDS) getStore().users.delete(id);
  await User.deleteMany({ clerkUserId: { $in: IDS } });
};

beforeEach(async () => {
  await clean();
  await User.create([
    { clerkUserId: USER, email: "u@example.com", role: "user", status: "active", profile: { fullName: "Usuario", province: "Coclé" } },
    { clerkUserId: ADMIN, email: "a@example.com", role: "admin", status: "active", profile: { fullName: "Admin" } },
    { clerkUserId: BLOCKED, email: "b@example.com", role: "user", status: "blocked", profile: { fullName: "Bloqueado" } },
  ]);
});
afterEach(clean);

describe("acceso de desarrollo con usuarios de la base", () => {
  it("rechaza a un usuario bloqueado", async () => {
    const { response } = await requestJson("/api/v1/auth/me", as(BLOCKED));
    expect(response.status).toBe(403);
  });

  it("no deja saltarse el bloqueo pidiendo el rol admin", async () => {
    const { response } = await requestJson("/api/v1/auth/me", as(BLOCKED, "admin"));
    expect(response.status).toBe(403);
  });

  it("toma el rol guardado cuando no se indica otro", async () => {
    expect((await requestJson("/api/v1/admin/users", as(ADMIN))).response.status).toBe(200);
    expect((await requestJson("/api/v1/admin/users", as(USER))).response.status).toBe(403);
  });

  it("devuelve el perfil guardado", async () => {
    const { payload } = await requestJson("/api/v1/auth/me", as(USER));
    expect(payload.data).toMatchObject({ email: "u@example.com", profile: { fullName: "Usuario", province: "Coclé" } });
  });

  it("sin cabeceras sigue pidiendo sesión", async () => {
    expect((await requestJson("/api/v1/auth/me")).response.status).toBe(401);
  });
});

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { ClerkClient } from "@clerk/backend";

import { Land, User } from "../db/schemas";
import { __setClerkClientForTests } from "../lib/clerk-backend";
import { requestJson } from "../lib/http-test-utils";
import { getStore } from "../store/in-memory-db";

const ID = "deletion_user";
const headers = { "x-dev-user-id": ID };
const notFound = () => Object.assign(new Error("not found"), { status: 404 });

/** Clerk simulado: `deleteUser` puede fallar antes o después de borrar. */
const fakeClerk = (failure?: "before" | "after") => {
  const state = { exists: true, deletes: 0, failure };
  __setClerkClientForTests({
    users: {
      getUser: async () => {
        if (!state.exists) throw notFound();
        return { fullName: "Persona Real", primaryEmailAddress: null, primaryPhoneNumber: null };
      },
      deleteUser: async () => {
        state.deletes += 1;
        if (!state.exists) throw notFound();
        if (state.failure === "before") throw Object.assign(new Error("caído"), { status: 503 });
        state.exists = false;
        if (state.failure === "after") throw new Error("se cortó la conexión");
      },
    },
  } as unknown as ClerkClient);
  return state;
};

const remove = () => requestJson("/api/v1/me", { method: "DELETE", headers });
const saved = () => User.findOne({ clerkUserId: ID }).lean();

const clean = async () => {
  getStore().users.delete(ID);
  await User.deleteMany({ clerkUserId: ID });
  await Land.deleteMany({ ownerId: ID });
};

beforeEach(async () => {
  await clean();
  await User.create({
    clerkUserId: ID, email: "persona@example.com", role: "user", status: "active",
    profile: { fullName: "Persona Real" },
  });
  await Land.collection.insertOne({
    id: "deletion_land", ownerId: ID, title: "Finca", status: "active", deletedAt: null,
  } as never);
});
afterEach(async () => {
  __setClerkClientForTests(undefined);
  await clean();
});

describe("eliminar la cuenta también en Clerk (PRI-05)", () => {
  it("la borra en Clerk y deja de dar acceso", async () => {
    const clerk = fakeClerk();
    expect((await remove()).response.status).toBe(200);
    expect(clerk.exists).toBe(false);
    expect((await saved())?.deletedAt).toBeInstanceOf(Date);
    // El token anterior sigue siendo válido un rato: no debe servir de nada.
    expect((await requestJson("/api/v1/auth/me", { headers })).response.status).toBe(403);
    expect(JSON.stringify(await saved())).not.toContain("Persona Real");
  });

  it("si Clerk falla no cambia nada y se puede reintentar", async () => {
    const clerk = fakeClerk("before");
    const { response, payload } = await remove();
    expect(response.status).toBe(503);
    expect(payload.error.message).toContain("Inténtalo de nuevo");
    expect((await saved())?.profile.fullName).toBe("Persona Real");
    expect((await Land.findOne({ id: "deletion_land" }).lean())?.status).toBe("active");
    expect((await requestJson("/api/v1/auth/me", { headers })).response.status).toBe(200);

    clerk.failure = undefined;
    expect((await remove()).response.status).toBe(200);
    expect((await saved())?.deletedAt).toBeInstanceOf(Date);
  });

  it("si Clerk la borró pero la respuesta se perdió, termina el borrado", async () => {
    fakeClerk("after");
    expect((await remove()).response.status).toBe(200);
    expect((await saved())?.deletedAt).toBeInstanceOf(Date);
  });

  it("sin Clerk configurado no borra nada", async () => {
    __setClerkClientForTests(undefined);
    expect((await remove()).response.status).toBe(503);
    expect((await saved())?.deletedAt).toBeFalsy();
  });
});

describe("borrados interrumpidos al reiniciar", () => {
  const resume = async () => (await import("../lib/account-deletion")).resumePendingDeletions();
  beforeEach(async () => {
    await User.updateOne({ clerkUserId: ID }, { deletionRequestedAt: new Date() });
  });

  it("completa el de una cuenta que ya no está en Clerk", async () => {
    fakeClerk().exists = false;
    await resume();
    expect((await saved())?.deletedAt).toBeInstanceOf(Date);
    expect((await Land.findOne({ id: "deletion_land" }).lean())?.status).toBe("inactive");
  });

  it("nunca borra por su cuenta una que sigue en Clerk", async () => {
    const clerk = fakeClerk();
    await resume();
    expect(clerk.deletes).toBe(0);
    expect((await saved())?.deletedAt).toBeFalsy();
  });
});

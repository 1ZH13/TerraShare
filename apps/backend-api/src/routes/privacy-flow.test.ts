import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { Land, User } from "../db/schemas";
import { __setClerkClientForTests } from "../lib/clerk-backend";
import { createSimulatedClerk } from "../lib/clerk-simulated";
import { requestJson } from "../lib/http-test-utils";
import { getStore } from "../store/in-memory-db";

const ID = "privacy_user";
const OTHER = "privacy_other";
const PHONE = "+50761112222";
const headers = { "x-dev-user-id": ID };

const clean = async () => {
  for (const id of [ID, OTHER]) getStore().users.delete(id);
  await User.deleteMany({ clerkUserId: { $in: [ID, OTHER] } });
  await Land.deleteMany({ ownerId: { $in: [ID, OTHER] } });
};

beforeEach(async () => {
  __setClerkClientForTests(createSimulatedClerk());
  await clean();
  await User.create({
    clerkUserId: ID, email: "persona@example.com", role: "user", status: "active",
    profile: { fullName: "Persona Real", phone: PHONE, province: "Coclé" },
  });
  await Land.collection.insertMany([
    { id: "privacy_land", ownerId: ID, title: "Finca propia", status: "active", deletedAt: null },
    { id: "privacy_other_land", ownerId: OTHER, title: "Finca ajena", status: "active", deletedAt: null },
  ] as never);
});
afterEach(async () => {
  __setClerkClientForTests(undefined);
  await clean();
});

describe("privacidad de la cuenta", () => {
  it("exporta los datos propios", async () => {
    const { response, payload } = await requestJson("/api/v1/me/data-export", { headers });
    expect(response.status).toBe(200);
    expect(payload.data.user).toMatchObject({
      email: "persona@example.com",
      profile: { fullName: "Persona Real", phone: PHONE },
    });
  });

  it("al eliminar la cuenta no quedan datos personales a la vista", async () => {
    await requestJson("/api/v1/auth/me", { headers }); // deja la copia en memoria
    expect((await requestJson("/api/v1/me", { method: "DELETE", headers })).response.status).toBe(200);

    const saved = await User.findOne({ clerkUserId: ID }).lean();
    expect(JSON.stringify(saved)).not.toContain(PHONE);
    expect(JSON.stringify(saved)).not.toContain("Persona Real");
    expect(JSON.stringify(saved)).not.toContain("persona@example.com");
    expect(JSON.stringify([...getStore().users.values()])).not.toContain(PHONE);

    const { payload } = await requestJson(`/api/v1/users/${ID}/public`, { headers: { "x-dev-user-id": "web_viewer" } });
    expect(payload.data.displayName).toBe("Usuario Eliminado");
    expect(JSON.stringify(payload)).not.toContain("Persona Real");
  });

  it("al eliminar la cuenta se retiran sus terrenos, no los ajenos", async () => {
    await requestJson("/api/v1/me", { method: "DELETE", headers });
    expect((await requestJson("/api/v1/lands/privacy_land")).response.status).toBe(404);
    expect((await requestJson("/api/v1/lands/privacy_other_land")).response.status).toBe(200);
  });
});

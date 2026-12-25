import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { Land, User } from "../db/schemas";
import { requestJson } from "../lib/http-test-utils";

const OWNER = "guest_owner";
const PROVINCE = "Provincia visitante";
const asOwner = { "x-dev-user-id": OWNER };
const asOther = { "x-dev-user-id": "guest_other" };
const asAdmin = { "x-dev-user-id": "user_admin_01", "x-dev-role": "admin" };
const owners = [OWNER, "guest_blocked", "guest_deleted"];

const land = (id: string, over: Record<string, unknown> = {}) => ({
  id, ownerId: OWNER, title: id, area: 10, allowedUses: ["agricultura"],
  location: { province: PROVINCE, district: "Centro", lat: 8.5, lng: -80.1 },
  availability: {}, priceRule: { currency: "USD", pricePerMonth: 100 }, status: "active", ...over,
});
const clean = () =>
  Promise.all([
    Land.deleteMany({ ownerId: { $in: owners } }),
    User.deleteMany({ clerkUserId: { $in: owners } }),
  ]);
const list = async (headers?: Record<string, string>, extra = "") =>
  (await requestJson(`/api/v1/lands?province=${encodeURIComponent(PROVINCE)}${extra}`, { headers })).payload.data;

beforeEach(async () => {
  await clean();
  await User.create(
    owners.map((id) => ({
      clerkUserId: id, email: `${id}@example.com`, role: "user",
      status: id === "guest_blocked" ? "blocked" : "active",
      deletedAt: id === "guest_deleted" ? new Date() : null,
      profile: { fullName: "Nombre Privado", phone: "+50760000000" },
    })),
  );
  await Land.create([
    land("guest_active"),
    land("guest_draft", { status: "draft" }),
    land("guest_paused", { status: "inactive" }),
    land("guest_removed", { status: "inactive", deletedAt: new Date() }),
    land("guest_of_blocked", { ownerId: "guest_blocked", allowedUses: ["forestal"] }),
    land("guest_of_deleted", { ownerId: "guest_deleted" }),
  ]);
});
afterEach(clean);

describe("catálogo para visitantes", () => {
  it("solo lista lo publicado por cuentas activas, también al buscar por cercanía", async () => {
    for (const extra of ["", "&lat=8.5&lng=-80.1"]) {
      const { items, pagination } = await list(undefined, extra);
      expect(items.map((l: { id: string }) => l.id)).toEqual(["guest_active"]);
      expect(pagination.totalItems).toBe(1);
    }
  });

  it("la ficha de un terreno que no está publicado no existe para un visitante", async () => {
    for (const id of ["draft", "paused", "removed", "of_blocked", "of_deleted"]) {
      for (const path of ["", "/owner"]) {
        const { response } = await requestJson(`/api/v1/lands/guest_${id}${path}`);
        expect(`${id}${path} ${response.status}`).toBe(`${id}${path} 404`);
      }
    }
    expect((await requestJson("/api/v1/lands/guest_of_blocked", { headers: asAdmin })).response.status).toBe(200);
  });

  it("ninguna respuesta pública identifica al dueño", async () => {
    const bodies = [
      await list(),
      await list(undefined, "&lat=8.5&lng=-80.1"),
      (await requestJson("/api/v1/lands/guest_active")).payload,
      (await requestJson("/api/v1/lands/guest_active/owner")).payload,
    ];
    for (const body of bodies) {
      expect(JSON.stringify(body)).not.toMatch(/guest_owner|ownerId|Nombre Privado|example\.com|5076/);
    }
    expect(bodies[3].data).toMatchObject({ verified: false, activeLandsCount: 1, totalReviews: 0 });
  });

  it("con sesión se conoce al dueño, sin sus datos de contacto", async () => {
    expect((await list(asOther)).items[0].ownerId).toBe(OWNER);
    expect((await requestJson("/api/v1/lands/guest_active", { headers: asOwner })).payload.data.ownerId).toBe(OWNER);
    const { payload } = await requestJson("/api/v1/lands/guest_active/owner", { headers: asOther });
    expect(payload.data).toMatchObject({ id: OWNER, displayName: "Nombre Privado" });
    expect(JSON.stringify(payload)).not.toMatch(/example\.com|5076/);
  });

  it("el perfil, las reseñas y la nota de una persona piden sesión", async () => {
    for (const path of ["public", "reviews", "rating"]) {
      const { response } = await requestJson(`/api/v1/users/${OWNER}/${path}`);
      expect(`${path} ${response.status}`).toBe(`${path} 401`);
    }
  });
});

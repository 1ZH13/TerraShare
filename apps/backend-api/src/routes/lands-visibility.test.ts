import { beforeEach, describe, expect, it } from "bun:test";

import { Land } from "../db/schemas";
import { requestJson } from "../lib/http-test-utils";

const OWNER = { "x-dev-user-id": "user_owner_01" };
const OTHER = { "x-dev-user-id": "user_tenant_01" };
const ADMIN = { "x-dev-user-id": "admin_vis", "x-dev-role": "admin" };
const LAND = "/api/v1/lands/land_seed_01";

describe("Terrenos en borrador", () => {
  beforeEach(async () => {
    await Land.updateOne({ id: "land_seed_01" }, { $set: { status: "draft" } });
  });

  it("no se leen sin sesión, con un token inválido ni desde otra cuenta", async () => {
    expect((await requestJson(LAND)).response.status).toBe(404);
    expect(
      (await requestJson(LAND, { headers: { authorization: "Bearer falso" } })).response.status,
    ).toBe(404);
    expect((await requestJson(LAND, { headers: OTHER })).response.status).toBe(404);
  });

  it("los leen su dueño y un administrador", async () => {
    for (const headers of [OWNER, ADMIN]) {
      const { response, payload } = await requestJson(LAND, { headers });
      expect(response.status).toBe(200);
      expect(payload.data.id).toBe("land_seed_01");
    }
  });

  it("no se pueden leer guardándolos en favoritos", async () => {
    const saved = await requestJson("/api/v1/users/me/favorites/land_seed_01", {
      method: "POST",
      headers: OTHER,
    });
    expect(saved.response.status).toBe(404);
  });

  it("un favorito que vuelve a borrador deja de listarse", async () => {
    await Land.updateOne({ id: "land_seed_01" }, { $set: { status: "active" } });
    await requestJson("/api/v1/users/me/favorites/land_seed_01", { method: "POST", headers: OTHER });
    await Land.updateOne({ id: "land_seed_01" }, { $set: { status: "draft" } });

    const { payload } = await requestJson("/api/v1/users/me/favorites", { headers: OTHER });
    expect((payload.data as { id: string }[]).map((l) => l.id)).not.toContain("land_seed_01");
  });

  it("un terreno publicado se sigue leyendo aunque el token haya caducado", async () => {
    await Land.updateOne({ id: "land_seed_01" }, { $set: { status: "active" } });
    const { response } = await requestJson(LAND, { headers: { authorization: "Bearer falso" } });
    expect(response.status).toBe(200);
  });
});

describe("Borrado lógico de terrenos", () => {
  beforeEach(async () => {
    const { response } = await requestJson(LAND, { method: "DELETE", headers: OWNER });
    expect(response.status).toBe(200);
  });

  it("conserva el documento, retirado y con fecha de borrado", async () => {
    const land = await Land.findOne({ id: "land_seed_01" }).lean();
    expect(land?.status).toBe("inactive");
    expect(land?.deletedAt).toBeInstanceOf(Date);
  });

  it("desaparece del detalle, del catálogo y de los terrenos del dueño", async () => {
    expect((await requestJson(LAND, { headers: OWNER })).response.status).toBe(404);

    const catalog = await requestJson("/api/v1/lands?pageSize=100");
    expect(JSON.stringify(catalog.payload.data.items)).not.toContain("land_seed_01");

    const mine = await requestJson("/api/v1/lands/me", { headers: OWNER });
    expect(JSON.stringify(mine.payload.data)).not.toContain("land_seed_01");
  });

  it("no se puede editar, reactivar ni volver a borrar", async () => {
    const attempts = [
      requestJson(LAND, { method: "PATCH", headers: OWNER, body: { title: "Otra vez" } }),
      requestJson(`${LAND}/status`, { method: "PATCH", headers: OWNER, body: { status: "active" } }),
      requestJson("/api/v1/admin/lands/land_seed_01/status", {
        method: "PATCH",
        headers: ADMIN,
        body: { status: "active" },
      }),
      requestJson(LAND, { method: "DELETE", headers: OWNER }),
    ];
    for (const { response } of await Promise.all(attempts)) expect(response.status).toBe(404);
    expect((await Land.findOne({ id: "land_seed_01" }).lean())?.status).toBe("inactive");
  });
});

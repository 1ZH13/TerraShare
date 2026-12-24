import { expect, test } from "@playwright/test";

import { API_URL, como } from "./support.js";

const estado = async (request, path, persona) =>
  (await request.get(`${API_URL}${path}`, persona ? { headers: como(persona) } : {})).status();

test.describe("Permisos por rol", () => {
  test("PER-01: el visitante ve el catálogo pero no datos privados", async ({ request }) => {
    expect(await estado(request, "/lands")).toBe(200);
    expect(await estado(request, "/rental-requests")).toBe(401);
    expect(await estado(request, "/admin/users")).toBe(401);
  });

  test("PER-02: solo el administrador entra al panel", async ({ request }) => {
    expect(await estado(request, "/admin/users", "admin")).toBe(200);
    for (const persona of ["dueno", "interesado", "ajeno"]) {
      expect(await estado(request, "/admin/users", persona), persona).toBe(403);
    }
  });

  test("PER-03: el usuario bloqueado no puede usar rutas privadas", async ({ request }) => {
    for (const path of ["/auth/me", "/rental-requests", "/contracts"]) {
      expect(await estado(request, path, "bloqueado"), path).toBe(403);
    }
  });

  test("PER-04: un tercero no ve contratos ni solicitudes ajenas", async ({ request }) => {
    const { data } = await (
      await request.get(`${API_URL}/contracts`, { headers: como("dueno") })
    ).json();
    const ajeno = data.find((c) => c.ownerId !== "demo_diego" && c.tenantId !== "demo_diego");
    expect(ajeno, "falta un contrato sin relación con el tercero").toBeTruthy();
    for (const path of [`/contracts/${ajeno.id}`, `/rental-requests/${ajeno.rentalRequestId}`]) {
      expect(await estado(request, path, "dueno"), path).toBe(200);
      expect([403, 404], path).toContain(await estado(request, path, "ajeno"));
    }
  });
});

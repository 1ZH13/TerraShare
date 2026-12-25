import { expect, test } from "@playwright/test";

test.describe("Smoke E2E navegacion publica", () => {
  test("landing: carga correcta de hero y CTA principal", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: /Tierra fértil/ })).toBeVisible();

    await expect(page.getByRole("link", { name: /Explorar catálogo/ })).toBeVisible();
  });

  test("landing: el CTA de catalogo lleva al catalogo tambien a invitados", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("link", { name: /Explorar catálogo/ }).click();

    await expect(page).toHaveURL(/\/catalog$/);
  });

  test("catalogo: es publico y ofrece iniciar sesion", async ({ page }) => {
    await page.goto("/catalog");

    await expect(page.getByLabel("Buscar terreno")).toBeVisible();
    await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeVisible();
    await expect(page).toHaveURL(/\/catalog$/);
  });

  test("detalle: el detalle de terreno es publico (sin redireccion a login)", async ({ page }) => {
    await page.goto("/lands/land_0001");

    await expect(page).toHaveURL(/.*\/lands\/land_0001/);
    await expect(page).not.toHaveURL(/.*\/login/);
  });
});

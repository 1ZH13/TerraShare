import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

import { API_URL } from "./support.js";

test("FIL-01 y FIL-02: filtrar el catálogo por área", async ({ page }) => {
  test.skip(!process.env.CLERK_TESTING_TOKEN, "Clerk sin configurar (falta CLERK_SECRET_KEY)");
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: "terra.bob+clerk_test@example.com" });
  await page.goto("/catalog");

  const cards = page.locator(".cat-card__meta");
  await expect(cards.first()).toBeVisible();
  const before = await page.locator(".cat-listhead").innerText();

  await page.getByTestId("catalog-area-min-input").fill("20");
  await page.getByTestId("catalog-area-max-input").fill("60");
  await expect(page.locator(".cat-listhead")).not.toHaveText(before);
  const areas = (await cards.allInnerTexts()).map((text) => Number(text.match(/([\d.]+) ha/)[1]));
  expect(areas.length).toBeGreaterThan(0);
  for (const area of areas) {
    expect(area).toBeGreaterThanOrEqual(20);
    expect(area).toBeLessThanOrEqual(60);
  }

  await page.getByTestId("catalog-area-min-input").fill("90");
  await expect(page.getByTestId("catalog-area-error")).toHaveText("El área mínima no puede superar la máxima.");
  await expect(page.getByRole("button", { name: "Guardar búsqueda" })).toBeDisabled();
});

test("MAP-01: un visitante ve un marcador por terreno y abre su ficha desde el mapa", async ({ page }) => {
  await page.goto("/catalog");
  const cards = page.locator(".cat-card");
  await expect(cards.first()).toBeVisible();
  const markers = page.locator(".cat-mapcol .leaflet-marker-icon");
  await expect(markers).toHaveCount(await cards.count());
  await expect(page.getByRole("list", { name: "Leyenda del mapa" })).toContainText("Provincia con terrenos");
  await markers.last().dispatchEvent("click");
  await expect(page.locator(".land-popup h4")).toBeVisible();
  await expect(page.locator(".cat-mapcard__title")).toHaveText(await page.locator(".land-popup h4").innerText());
});

test("COM-01: un visitante compara terrenos desde sus fichas", async ({ page, request }) => {
  const { data } = await (await request.get(`${API_URL}/lands?pageSize=4`)).json();
  const [a, b, c, d] = data.items;
  const comparar = page.getByTestId("land-compare-button");
  for (const land of [a, b, c]) {
    await page.goto(`/lands/${land.id}`);
    await comparar.click();
    await expect(comparar).toHaveAttribute("aria-pressed", "true");
  }
  await page.goto(`/lands/${d.id}`);
  await expect(comparar).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), "ancho en móvil").toBeLessThanOrEqual(390);
  await page.getByTestId("land-compare-link").click();
  await expect(page).toHaveURL(/\/compare$/);

  const titulos = page.locator(".cmp-colhead__title");
  const fila = (nombre) => page.getByRole("row", { name: new RegExp(`^${nombre}`) }).getByRole("cell");
  await expect(titulos).toHaveText([a.title, b.title, c.title]);
  await expect(fila("Área")).toHaveText([a, b, c].map((land) => `${land.area} ha`));
  await expect(fila("Provincia / distrito")).toHaveText(
    [a, b, c].map((land) => `${land.location.province} · ${land.location.district}`),
  );
  for (const nombre of ["Precio", "Usos permitidos", "Disponibilidad"]) await expect(fila(nombre)).toHaveCount(3);

  await page.getByRole("button", { name: `Quitar ${b.title} de la comparación` }).click();
  await expect(titulos).toHaveText([a.title, c.title]);
  await page.reload();
  await expect(titulos).toHaveText([a.title, c.title]);
});

test("COM-02: el catálogo no deja comparar más de tres", async ({ page }) => {
  test.skip(!process.env.CLERK_TESTING_TOKEN, "Clerk sin configurar (falta CLERK_SECRET_KEY)");
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: "terra.bob+clerk_test@example.com" });
  await page.goto("/catalog");
  const anadir = page.locator(".cat-card__cmp[aria-pressed=false]");
  for (let i = 0; i < 3; i++) await anadir.first().click();
  await anadir.first().click();
  await expect(page.locator(".cmp-toast")).toHaveText("Solo puedes comparar hasta 3 terrenos");
  await expect(page.locator(".cmp-bar__text")).toContainText("3 de 3 en comparación");
});

import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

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

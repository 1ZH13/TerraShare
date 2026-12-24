import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

const TEST_EMAIL =
  process.env.E2E_CLERK_TEST_EMAIL?.trim() || "terra.marta+clerk_test@example.com";

const TILE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("Mapa del catálogo (con sesión)", () => {
  test.skip(
    !process.env.CLERK_TESTING_TOKEN,
    "Clerk sin configurar (falta CLERK_SECRET_KEY)",
  );

  test("usa un mapa base que no pide clave", async ({ page }) => {
    const hosts = new Set();
    await page.route(/\/\d+\/\d+\/\d+(@2x)?\.png/, (route) => {
      hosts.add(new URL(route.request().url()).hostname);
      return route.fulfill({ contentType: "image/png", body: TILE });
    });

    await page.goto("/");
    await clerk.signIn({ page, emailAddress: TEST_EMAIL });
    await page.goto("/catalog");

    await expect(page.locator(".leaflet-tile-loaded").first()).toBeVisible();
    // CARTO responde 200 sin clave, pero con «API KEY REQUIRED» sobre la imagen.
    expect([...hosts]).toEqual(["tile.openstreetmap.org"]);
  });
});

import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

const TEST_EMAIL =
  process.env.E2E_CLERK_TEST_EMAIL?.trim() || "terra.marta+clerk_test@example.com";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

// La API está simulada: ninguna cuenta se borra de verdad.
test.describe("Eliminar la cuenta (con sesión)", () => {
  test.skip(!process.env.CLERK_TESTING_TOKEN, "Clerk sin configurar (falta CLERK_SECRET_KEY)");

  test("avisa de que es definitivo, permite reintentar y cierra la sesión", async ({ page }) => {
    let attempts = 0;
    await page.goto("/");
    await clerk.signIn({ page, emailAddress: TEST_EMAIL });
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
      if (request.method() === "DELETE") {
        attempts += 1;
        return attempts === 1
          ? route.fulfill({ status: 503, headers: CORS, json: { ok: false, error: { message: "Inténtalo de nuevo en unos minutos." } } })
          : route.fulfill({ status: 200, headers: CORS, json: { ok: true, data: { deleted: true } } });
      }
      return route.fulfill({ status: 200, headers: CORS, json: { ok: true, data: [] } });
    });

    await page.goto("/dashboard/privacy");
    await page.getByTestId("privacy-delete-button").click();
    await expect(page.getByTestId("privacy-delete-warning")).toContainText("Es definitivo");
    await page.getByTestId("privacy-delete-confirm-button").click();
    await expect(page.getByTestId("privacy-message")).toContainText("Inténtalo de nuevo");

    await page.getByTestId("privacy-delete-confirm-button").click();
    await expect(page).toHaveURL(/\/$/);
    await page.waitForFunction(() => window.Clerk?.loaded);
    expect(await page.evaluate(() => window.Clerk.user)).toBeNull();
  });
});

import { expect, test } from "@playwright/test";

test.describe("Smoke E2E solicitar alquiler", () => {
  test("reserve land: redireccion a login para invitado", async ({ page }) => {
    await page.goto("/reserve/land_0001");

    await expect(page).toHaveURL(/.*\/login/);
  });

  test("reserve land: pagina de carga con formulario", async ({ page }) => {
    await page.goto("/reserve/land_0001");

    await expect(page.getByRole("heading", { name: /Entra a tu cuenta/i })).toBeVisible();
  });

  test("reserve land: detalle de terreno es publico", async ({ page }) => {
    await page.goto("/lands/land_0001");

    await expect(page).toHaveURL(/.*\/lands\/land_0001/);
    await expect(page).not.toHaveURL(/.*\/login/);
  });

  test("reserve land: el invitado que solicita ve el inicio de sesion", async ({ page }) => {
    await page.route("**/api/v1/lands/land_0001", (route) =>
      route.fulfill({
        headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
        json: {
          ok: true,
          data: {
            id: "land_0001", ownerId: "user_owner", title: "Finca de prueba", area: 10,
            allowedUses: ["ganaderia"], operation: "alquiler", status: "active", photos: [],
            location: { province: "Coclé", district: "Penonomé" },
            priceRule: { currency: "USD", pricePerMonth: 500 },
          },
        },
      }),
    );
    await page.goto("/lands/land_0001");
    await page.getByTestId("land-rent-button").click();

    await expect(page.locator(".cl-signIn-root")).toBeVisible();
  });
});

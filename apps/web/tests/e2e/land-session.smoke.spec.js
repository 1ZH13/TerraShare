import { expect, test } from "@playwright/test";

const LAND = {
  id: "land_0001", ownerId: "user_owner", title: "Finca de prueba", area: 10,
  allowedUses: ["ganaderia"], operation: "ambas", salePrice: 90000, status: "active", photos: [],
  location: { province: "Coclé", district: "Penonomé" },
  priceRule: { currency: "USD", pricePerMonth: 500 },
};

test("los botones del terreno esperan a conocer la sesión", async ({ page }) => {
  await page.route("**/api/v1/lands/land_0001", (route) =>
    route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { ok: true, data: LAND } }),
  );
  // Clerk no llega a cargar: la sesión queda sin resolver.
  await page.route(/clerk(\.browser|\.accounts)/, (route) => route.abort());
  await page.goto("/lands/land_0001");

  for (const id of ["land-rent-button", "land-buy-button", "land-contact-button"]) {
    await expect(page.getByTestId(id)).toBeDisabled();
  }
});

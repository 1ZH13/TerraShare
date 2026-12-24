import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

const TEST_EMAIL =
  process.env.E2E_CLERK_TEST_EMAIL?.trim() || "terra.marta+clerk_test@example.com";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

test.describe("Vuelta de Stripe (con sesión)", () => {
  test.skip(
    !process.env.CLERK_TESTING_TOKEN,
    "Clerk sin configurar (falta CLERK_SECRET_KEY)",
  );

  test("espera a la sesión antes de confirmar el pago", async ({ page }) => {
    await page.goto("/");
    await clerk.signIn({ page, emailAddress: TEST_EMAIL });

    // La API simulada solo reconoce el pago a quien se identifica, como la real.
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
      if (!request.headers().authorization) {
        return route.fulfill({ status: 401, headers: CORS, json: { error: { message: "Sin sesión" } } });
      }
      const payment = { id: "pay_e2e", rentalRequestId: "rr_e2e", amount: 885, currency: "USD", status: "paid" };
      const data = request.url().includes("/payments?") ? [payment] : payment;
      return route.fulfill({ status: 200, headers: CORS, json: { data } });
    });

    // Stripe devuelve al usuario con una carga completa: Clerk empieza de cero.
    await page.goto("/checkout/success?requestId=rr_e2e");

    await expect(page.getByRole("heading", { name: "¡Pago confirmado!" })).toBeVisible();
    await expect(page.getByText("pay_e2e")).toBeVisible();
  });
});

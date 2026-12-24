import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

const TEST_EMAIL =
  process.env.E2E_CLERK_TEST_EMAIL?.trim() || "terra.marta+clerk_test@example.com";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

test.describe("Preferencias y notificaciones (con sesión)", () => {
  test.skip(
    !process.env.CLERK_TESTING_TOKEN,
    "Clerk sin configurar (falta CLERK_SECRET_KEY)",
  );

  // API simulada con memoria: solo conserva lo que la web le envía de verdad.
  test.beforeEach(async ({ page }) => {
    const profile = { fullName: "Marta Ríos" };
    const notifications = [
      { id: "ntf_1", type: "system", title: "Aviso de prueba", read: false },
    ];
    await page.goto("/");
    await clerk.signIn({ page, emailAddress: TEST_EMAIL });
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
      let data = [];
      if (path.endsWith("/notifications/read-all") && request.method() === "PATCH") {
        for (const n of notifications) n.read = true;
        data = { updated: 1 };
      } else if (path.endsWith("/notifications")) {
        data = notifications;
      } else if (path.endsWith("/auth/profile") || path.endsWith("/auth/me")) {
        if (request.method() === "PATCH") Object.assign(profile, request.postDataJSON());
        data = { id: "user_e2e", email: TEST_EMAIL, role: "user", profile };
      }
      return route.fulfill({ status: 200, headers: CORS, json: { ok: true, data } });
    });
  });

  test("las preferencias del perfil siguen tras recargar", async ({ page }) => {
    await page.goto("/dashboard/profile");
    const email = page.getByRole("switch", { name: "Notificaciones por correo" });
    const phone = page.getByRole("switch", { name: "Mostrar mi teléfono en el chat" });
    await expect(email).toBeChecked();
    await expect(phone).not.toBeChecked();

    await email.click();
    await expect(email).not.toBeChecked();
    await phone.click();
    await expect(phone).toBeChecked();

    await page.reload();
    await expect(phone).toBeChecked();
    await expect(email).not.toBeChecked();
  });

  test("marcar todas como leídas sigue tras recargar", async ({ page }) => {
    await page.goto("/dashboard/notifications");
    const markAll = page.getByRole("button", { name: "Marcar todas como leídas" });
    await markAll.click();
    await expect(markAll).toBeHidden();

    await page.reload();
    await expect(page.getByText("Aviso de prueba")).toBeVisible();
    await expect(markAll).toBeHidden();
  });
});

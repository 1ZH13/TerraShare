import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

import { API_URL, como } from "./support.js";

const json = async (res) => (await res.json()).data;

test("ALE-01: el administrador recibe la alerta, abre el panel y ve que se resolvió", async ({ page, request }) => {
  test.skip(!process.env.CLERK_TESTING_TOKEN, "Clerk sin configurar (falta CLERK_SECRET_KEY)");
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: "terra.admin+clerk_test@example.com" });

  // La cuenta se registra en la primera petición; antes no hay a quién avisar.
  const registrada = page.waitForResponse((r) => r.url().startsWith(`${API_URL}/notifications`) && r.request().method() === "GET");
  await page.goto("/dashboard/notifications");
  expect((await registrada).status()).toBe(200);

  // QA no tiene Stripe: iniciar un pago responde 503, un error real del servidor.
  const solicitudes = await json(await request.get(`${API_URL}/rental-requests`, { headers: como("admin") }));
  const pagable = solicitudes.find((r) => ["approved", "pending_payment"].includes(r.status));
  for (let i = 0; i < 40; i++) {
    const res = await request.post(`${API_URL}/payments/create-intent`, {
      headers: como("admin"), data: { rentalRequestId: pagable.id, currency: "USD" },
    });
    expect(res.status()).toBe(503);
  }

  const aviso = page.getByRole("button", { name: /^Muchos errores en la API: falló el \d+ %/ });
  const resuelto = page.getByRole("button", { name: /^Resuelto: los errores de la API/ });
  const recargarHastaVer = (item) =>
    expect(async () => {
      await page.goto("/dashboard/notifications");
      await expect(item.first()).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 40000 });

  await recargarHastaVer(aviso);
  await recargarHastaVer(resuelto);
  await expect(aviso).toHaveCount(1);
  await expect(resuelto).toHaveCount(1);
  await aviso.click();
  await expect(page).toHaveURL(/\/dashboard\/admin\/observability$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

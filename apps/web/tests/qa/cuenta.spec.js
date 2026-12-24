import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

import { API_URL, como } from "./support.js";

const json = async (res) => (await res.json()).data;

test("PRI-05: una cuenta eliminada pierde el acceso y retira sus terrenos", async ({ request }) => {
  const headers = { "x-dev-user-id": "demo_user_05" };
  const mine = (await json(await request.get(`${API_URL}/lands/me`, { headers }))) ?? [];
  expect((await request.delete(`${API_URL}/me`, { headers })).status()).toBe(200);
  expect((await request.get(`${API_URL}/auth/me`, { headers })).status()).toBe(403);
  for (const land of mine) {
    expect((await request.get(`${API_URL}/lands/${land.id}`)).status()).toBe(404);
  }
});

test("ALQ-06: el interesado cancela su solicitud y el dueño recibe el aviso", async ({ browser, request }) => {
  test.skip(!process.env.CLERK_TESTING_TOKEN, "Clerk sin configurar (falta CLERK_SECRET_KEY)");
  const page = await (await browser.newContext()).newPage();
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: "terra.bob+clerk_test@example.com" });

  const dueno = como("dueno");
  const terrenos = await json(await request.get(`${API_URL}/lands/me`, { headers: dueno }));
  const terreno = terrenos.find((l) => l.status === "active" && l.operation !== "venta");
  const id = await page.evaluate(
    async ([url, landId, intendedUse]) => {
      const auth = { Authorization: `Bearer ${await window.Clerk.session.getToken()}`, "Content-Type": "application/json" };
      await fetch(`${url}/auth/profile`, { method: "PATCH", headers: auth, body: JSON.stringify({ marketPreference: "busco" }) });
      const res = await fetch(`${url}/rental-requests`, {
        method: "POST", headers: auth,
        body: JSON.stringify({ landId, operation: "alquiler", intendedUse, period: { startDate: "2090-01-01", endDate: "2090-06-30" } }),
      });
      return (await res.json()).data.id;
    },
    [API_URL, terreno.id, terreno.allowedUses[0]],
  );

  const canceladas = async () =>
    (await json(await request.get(`${API_URL}/notifications`, { headers: dueno }))).filter(
      (n) => n.type === "request_cancelled",
    ).length;
  const antes = await canceladas();

  await page.goto("/dashboard");
  const card = page.getByTestId(`sent-request-${id}`);
  await expect(card).toContainText(/ene.* 2090/);
  await card.getByTestId("sent-request-cancel-button").click();
  await card.getByTestId("sent-request-cancel-dismiss-button").click();
  await expect(card.getByTestId("sent-request-status")).toHaveText("Pendiente");
  await card.getByTestId("sent-request-cancel-button").click();
  await card.getByTestId("sent-request-cancel-confirm-button").click();
  await expect(card.getByTestId("sent-request-status")).toHaveText("Cancelada");
  await expect(card.getByTestId("sent-request-cancel-button")).toHaveCount(0);
  const guardada = await json(await request.get(`${API_URL}/rental-requests/${id}`, { headers: dueno }));
  expect(guardada.status).toBe("cancelled");
  expect(await canceladas()).toBe(antes + 1);
});

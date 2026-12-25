import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

import { API_URL, como } from "./support.js";

const DUENO = "terra.marta+clerk_test@example.com";
const INTERESADO = "terra.bob+clerk_test@example.com";

/** Abre una ventana aparte con la sesión de esa persona. */
const entrar = async (browser, emailAddress) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  await clerk.signIn({ page, emailAddress });
  return page;
};

/** Marta y Bob son cuentas nuevas en QA: aún no han elegido «Busco» u «Ofrezco». */
const elegirModo = async (page, marketPreference) => {
  const status = await page.evaluate(
    async ([url, preference]) => {
      const token = await window.Clerk.session.getToken();
      const res = await fetch(`${url}/auth/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ marketPreference: preference }),
      });
      return res.status;
    },
    [API_URL, marketPreference],
  );
  expect(status).toBe(200);
};

test.describe("Alquiler de principio a fin", () => {
  test.beforeEach(() => {
    test.skip(!process.env.CLERK_TESTING_TOKEN, "Clerk sin configurar (falta CLERK_SECRET_KEY)");
  });

  test("ALQ-01: publicar, solicitar y aprobar", async ({ browser, request }) => {
    const titulo = `Finca QA ${Date.now()}`;
    const dueno = await entrar(browser, DUENO);
    const interesado = await entrar(browser, INTERESADO);
    await elegirModo(dueno, "ofrezco");
    await elegirModo(interesado, "busco");

    let landId;
    await test.step("el dueño publica", async () => {
      await dueno.goto("/dashboard/lands/new");
      await dueno.getByTestId("publish-title-input").fill(titulo);
      await dueno.getByTestId("publish-area-input").fill("12");
      await dueno.getByTestId("publish-use-ganaderia").click();
      await dueno.getByTestId("publish-next-button").click();
      await dueno.getByTestId("publish-province-select").selectOption("Coclé");
      await dueno.getByTestId("publish-district-select").selectOption("Penonomé");
      const mapa = dueno.getByTestId("publish-map");
      await mapa.locator(".leaflet-container").click({ position: { x: 200, y: 120 } });
      await expect(mapa.locator(".leaflet-marker-icon")).toHaveCount(1);
      await dueno.getByTestId("publish-next-button").click();
      await dueno.getByTestId("publish-price-input").fill("450");
      await dueno.getByTestId("publish-next-button").click();
      await dueno.getByTestId("publish-submit-button").click();
      await expect(dueno).toHaveURL(/\/dashboard\/lands$/);
      const card = dueno.locator('a[data-testid^="my-land-"]', { hasText: titulo });
      await expect(card).toBeVisible();
      landId = (await card.getAttribute("href")).split("/").pop();
      const { data } = await (await request.get(`${API_URL}/lands/${landId}`)).json();
      expect(Math.abs(data.location.lat - 8.5186), "latitud cerca de Penonomé").toBeLessThan(0.1);
      expect(Math.abs(data.location.lng - -80.3553), "longitud cerca de Penonomé").toBeLessThan(0.2);
    });

    await test.step("el interesado lo solicita", async () => {
      await interesado.goto(`/lands/${landId}`);
      await expect(interesado.getByTestId("land-title")).toHaveText(titulo);
      await interesado.getByTestId("land-rent-button").click();
      await interesado.getByTestId("reserve-start-input").fill("2030-01-01");
      await interesado.getByTestId("reserve-end-input").fill("2030-12-31");
      await interesado.getByTestId("reserve-notes-input").fill("Solicitud del recorrido de QA");
      await interesado.getByTestId("reserve-submit-button").click();
      await expect(interesado).toHaveURL(/\/dashboard$/);
      await expect(interesado.getByTestId("sent-request-status").first()).toHaveText("Pendiente");
    });

    await test.step("el dueño aprueba", async () => {
      await dueno.goto("/dashboard");
      const card = dueno.locator('[data-testid^="received-request-"].hm-req', { hasText: titulo });
      await expect(card.getByTestId("received-request-status")).toHaveText("Pendiente");
      await card.getByTestId("received-request-approve-button").click();
      await expect(card.getByTestId("received-request-status")).toHaveText("Aprobada");
    });

    await test.step("el interesado lo ve aprobado y la base lo conserva", async () => {
      await interesado.reload();
      const card = interesado.locator('[data-testid^="sent-request-"].hm-req').first();
      await expect(card.getByTestId("sent-request-status")).toHaveText("Aprobada");
      const requestId = (await card.getAttribute("data-testid")).replace("sent-request-", "");
      const res = await request.get(`${API_URL}/rental-requests/${requestId}`, { headers: como("admin") });
      expect((await res.json()).data).toMatchObject({ landId, status: "approved" });
    });
  });
});

test("PRF-01: el modo elegido se conserva en otro navegador", async ({ browser }) => {
  test.skip(!process.env.CLERK_TESTING_TOKEN, "Clerk sin configurar (falta CLERK_SECRET_KEY)");
  const primero = await entrar(browser, INTERESADO);
  await elegirModo(primero, "busco");
  await primero.goto("/dashboard");
  const guardado = primero.waitForResponse(
    (r) => r.url().endsWith("/auth/profile") && r.request().method() === "PATCH",
  );
  await primero.getByRole("tab", { name: "Ofrezco" }).click();
  expect((await guardado).status()).toBe(200);

  const segundo = await entrar(browser, INTERESADO);
  await segundo.goto("/dashboard");
  await expect(segundo.getByRole("heading", { name: "Solicitudes recibidas" })).toBeVisible();
  await elegirModo(segundo, "busco");
});

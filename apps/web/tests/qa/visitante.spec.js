import AxeBuilder from "@axe-core/playwright";
import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

import { API_URL } from "./support.js";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const INTERESADO = "terra.bob+clerk_test@example.com";
const json = async (res) => (await res.json()).data;

/** Un terreno publicado que no es de la persona que entrará. */
const terrenoDeOtro = async (request) =>
  (await json(await request.get(`${API_URL}/lands?pageSize=50&operation=alquiler`))).items.find(
    (land) => land.operation === "alquiler" && !land.id.includes("bob"),
  );

test("INV-01: un visitante encuentra un terreno, inicia sesión y termina su solicitud", async ({ page, request }) => {
  test.skip(!process.env.CLERK_TESTING_TOKEN, "Clerk sin configurar (falta CLERK_SECRET_KEY)");
  const terreno = await terrenoDeOtro(request);
  const respuestas = [];
  page.on("response", (res) => {
    if (res.url().startsWith(API_URL) && /\/lands/.test(res.url()) && !/photos/.test(res.url())) respuestas.push(res);
  });

  await page.goto("/");
  await page.getByRole("link", { name: /Explorar catálogo/ }).first().click();
  await expect(page).toHaveURL(/\/catalog$/);
  await expect(page.getByRole("link", { name: "Notificaciones" })).toHaveCount(0);
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await page.getByLabel("Buscar terreno").fill(terreno.title);
  await page.locator(".cat-card").filter({ hasText: terreno.title }).first().dblclick();
  await expect(page).toHaveURL(new RegExp(`/lands/${terreno.id}$`));
  await expect(page.locator(".det-owner__name")).toHaveText("Propietario");

  expect(respuestas.length).toBeGreaterThan(2);
  for (const res of respuestas) {
    expect(await res.text(), res.url()).not.toMatch(/ownerId|user_[A-Za-z0-9]{20}|"demo_|@/);
  }

  await page.getByTestId("land-rent-button").click();
  await expect(page).toHaveURL(/\/login\?volver=/);
  await clerk.signIn({ page, emailAddress: INTERESADO });
  await expect(page).toHaveURL(new RegExp(`/reserve/${terreno.id}\\?modo=alquiler$`));
  await page.getByTestId("reserve-start-input").fill("2092-01-01");
  await page.getByTestId("reserve-end-input").fill("2092-06-30");
  await page.getByTestId("reserve-submit-button").click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("INV-02: guardar, preguntar y guardar una búsqueda siguen donde estaban al entrar", async ({ browser, request }) => {
  test.skip(!process.env.CLERK_TESTING_TOKEN, "Clerk sin configurar (falta CLERK_SECRET_KEY)");
  const terreno = await terrenoDeOtro(request);
  const comoVisitante = async (pasos) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await pasos(page);
    await context.close();
  };
  const entrar = async (page) => {
    await expect(page).toHaveURL(/\/login\?volver=/);
    await clerk.signIn({ page, emailAddress: INTERESADO });
  };

  await test.step("guardar un terreno", () => comoVisitante(async (page) => {
    await page.goto(`/lands/${terreno.id}`);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await entrar(page);
    await expect(page).toHaveURL(new RegExp(`/lands/${terreno.id}$`));
    await page.getByRole("button", { name: "Guardado", exact: true }).click();
    await expect(page.getByRole("button", { name: "Guardar", exact: true })).toBeVisible();
  }));

  await test.step("preguntar al dueño", () => comoVisitante(async (page) => {
    await page.goto(`/lands/${terreno.id}`);
    await page.getByTestId("land-contact-button").click();
    await entrar(page);
    await expect(page).toHaveURL(/\/dashboard\/chats/);
  }));

  await test.step("guardar una búsqueda", () => comoVisitante(async (page) => {
    await page.goto("/catalog?areaMin=20");
    await page.getByRole("button", { name: "Guardar búsqueda" }).click();
    await entrar(page);
    await expect(page).toHaveURL(/\/catalog\?areaMin=20$/);
    await expect(page.getByRole("dialog")).toBeVisible();
  }));

  await test.step("publicar", () => comoVisitante(async (page) => {
    await page.goto("/dashboard/lands/new");
    await entrar(page);
    await expect(page).toHaveURL(/\/dashboard\/lands\/new$/);
  }));
});

test("INV-05: el catálogo y la ficha, con datos, no tienen fallos graves de accesibilidad", async ({ page, request }) => {
  const terreno = await terrenoDeOtro(request);
  for (const [ruta, listo] of [["/catalog", ".cat-card"], [`/lands/${terreno.id}`, ".det-owner__name"]]) {
    await page.goto(ruta);
    await expect(page.locator(listo).first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    const graves = violations.filter((v) => ["serious", "critical"].includes(v.impact));
    expect(graves.map((v) => `${v.id}: ${v.nodes[0].html}`), ruta).toEqual([]);
  }
});

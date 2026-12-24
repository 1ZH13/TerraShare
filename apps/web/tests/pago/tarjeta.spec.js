import { clerk } from "@clerk/testing/playwright";

import { API_URL, como } from "../qa/support.js";
import { expect, stripeGet, test } from "./stripe.js";

/** Cada pasada crea 3 cobros de prueba y 1 reembolso; sin reintentos automáticos. */
const ACEPTADA = "4242424242424242";
const RECHAZADA = "4000000000000002";
const CON_3DS = "4000002500003155";

const json = async (res) => (await res.json()).data;

test.beforeEach(({ avisos }) => avisos.soltar());

/** Bob entra en la web con una solicitud que el dueño ya aprobó. */
const tratoAprobado = async (page, request, anio) => {
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: "terra.bob+clerk_test@example.com" });
  const dueno = como("dueno");
  const terreno = (await json(await request.get(`${API_URL}/lands/me`, { headers: dueno }))).find(
    (l) => l.status === "active" && l.operation !== "venta",
  );
  const id = await page.evaluate(
    async ([url, landId, intendedUse, year]) => {
      const auth = { Authorization: `Bearer ${await window.Clerk.session.getToken()}`, "Content-Type": "application/json" };
      await fetch(`${url}/auth/profile`, { method: "PATCH", headers: auth, body: JSON.stringify({ marketPreference: "busco" }) });
      const res = await fetch(`${url}/rental-requests`, {
        method: "POST", headers: auth,
        body: JSON.stringify({ landId, operation: "alquiler", intendedUse, period: { startDate: `${year}-01-01`, endDate: `${year}-06-30` } }),
      });
      return (await res.json()).data.id;
    },
    [API_URL, terreno.id, terreno.allowedUses[0], anio],
  );
  const res = await request.patch(`${API_URL}/rental-requests/${id}/status`, { headers: dueno, data: { status: "approved" } });
  expect(res.status()).toBe(200);
  return id;
};

/** Solicitud, pagos y contratos tal como los guarda la API. */
const estado = async (request, id) => {
  const headers = como("admin");
  const [solicitud, pagos, contratos] = await Promise.all(
    [`rental-requests/${id}`, `payments?rentalRequestId=${id}`, "contracts"].map(async (path) =>
      json(await request.get(`${API_URL}/${path}`, { headers })),
    ),
  );
  const deEsta = (items) => items.filter((item) => item.rentalRequestId === id);
  return {
    solicitud: solicitud.status,
    pagos: deEsta(pagos).map((p) => p.status),
    contratos: deEsta(contratos).map((c) => c.status),
    pago: deEsta(pagos)[0],
  };
};
const resumen = async (request, id) => {
  const { solicitud, pagos, contratos } = await estado(request, id);
  return { solicitud, pagos, contratos };
};
const PAGADO = { solicitud: "paid", pagos: ["paid"], contratos: ["draft"] };

const abrirPago = async (page, id) => {
  const creado = page.waitForResponse((r) => r.url().endsWith("/payments/create-intent") && r.request().method() === "POST");
  await page.goto(`/pay/${id}`);
  const { paymentId, clientSecret } = await json(await creado);
  return { paymentId, intentId: clientSecret.split("_secret_")[0] };
};

const pagarCon = async (page, numero) => {
  const tarjeta = page.frameLocator('iframe[title="Secure payment input frame"]').first();
  const campo = tarjeta.locator('[name="number"]');
  const opcion = tarjeta.getByRole("button", { name: /^(Card|Tarjeta)/ });
  await expect(campo.or(opcion).first()).toBeVisible();
  if (!(await campo.isVisible())) await opcion.click();
  await campo.fill(numero);
  await tarjeta.locator('[name="expiry"]').fill("12 / 40");
  await tarjeta.locator('[name="cvc"]').fill("123");
  await page.getByTestId("payment-submit-button").click();
};

/** La página del banco simulado ignora los clics hasta que carga su código. */
const responder3ds = async (page, boton) => {
  const respuesta = page
    .frameLocator('iframe[name^="__privateStripeFrame"][src*="three-ds-2-challenge"]')
    .frameLocator("#challengeFrame")
    .locator(boton);
  await respuesta.waitFor();
  await expect(async () => {
    if (await respuesta.isVisible()) await respuesta.click({ timeout: 2000 });
    await expect(respuesta).toBeHidden({ timeout: 3000 });
  }).toPass({ timeout: 30000 });
};

const cobrado = async (request, id, intentId) => {
  const intento = await stripeGet(`payment_intents/${intentId}`);
  const { pago } = await estado(request, id);
  expect(intento).toMatchObject({ livemode: false, status: "succeeded", amount_received: Math.round(pago.amount * 100) });
};

test("PAG-01, PAG-02 y PAG-04: tarjeta aceptada, avisos tardíos, pago repetido y reembolso", async ({ page, request, avisos }) => {
  // Sin avisos: la web debe confirmar el pago por su cuenta al volver de Stripe.
  avisos.retener(() => true);
  const id = await tratoAprobado(page, request, 2091);
  const { paymentId, intentId } = await abrirPago(page, id);

  await test.step("la tarjeta aceptada paga la solicitud", async () => {
    await pagarCon(page, ACEPTADA);
    await expect(page.getByTestId("payment-result-title")).toHaveText("¡Pago confirmado!");
    expect(await resumen(request, id)).toEqual(PAGADO);
    await cobrado(request, id, intentId);
  });

  await test.step("el aviso tardío y su repetición no cambian nada; el alterado se rechaza", async () => {
    const aviso = await avisos.esperar("payment_intent.succeeded", intentId);
    const alterado = { ...aviso, body: aviso.body.replace(intentId, `${intentId}x`) };
    expect((await avisos.entregar(alterado)).status).toBe(400);
    expect(await avisos.entregar(aviso)).toMatchObject({ status: 200, data: { paymentId, status: "paid" } });
    expect(await avisos.entregar(aviso)).toMatchObject({ status: 200, data: { duplicate: true } });
    expect(await resumen(request, id)).toEqual(PAGADO);
  });

  await test.step("no se puede pagar dos veces", async () => {
    await page.goto(`/pay/${id}`);
    await expect(page.getByRole("heading", { name: "¡Pago ya realizado!" })).toBeVisible();
    const otra = await request.post(`${API_URL}/payments/create-intent`, {
      headers: como("admin"), data: { rentalRequestId: id, currency: "USD" },
    });
    expect(otra.status()).toBe(422);
    expect(await resumen(request, id)).toEqual(PAGADO);
  });

  await test.step("el reembolso total devuelve el dinero y deshace el trato", async () => {
    const reembolsar = () =>
      request.post(`${API_URL}/payments/${paymentId}/refund`, { headers: como("admin"), data: { reason: "Prueba de QA" } });
    expect((await reembolsar()).status()).toBe(200);
    expect(await resumen(request, id)).toEqual({ solicitud: "cancelled", pagos: ["refunded"], contratos: ["cancelled"] });
    const cargo = await stripeGet(`charges?payment_intent=${intentId}`);
    expect(cargo.data.map((c) => [c.refunded, c.amount_refunded === c.amount])).toEqual([[true, true]]);
    expect((await reembolsar()).status()).toBe(422);
  });
});

test("PAG-07: tarjeta rechazada y reintento, confirmados solo por los avisos de Stripe", async ({ page, request, avisos }) => {
  const id = await tratoAprobado(page, request, 2092);
  // La web no puede confirmar: el resultado depende del aviso.
  await page.route("**/payments/confirm", (route) => route.abort());
  const { intentId } = await abrirPago(page, id);

  await pagarCon(page, RECHAZADA);
  await expect(page.getByTestId("payment-error")).toBeVisible();
  expect((await avisos.esperar("payment_intent.payment_failed", intentId)).respuesta.status).toBe(200);
  expect(await resumen(request, id)).toEqual({ solicitud: "pending_payment", pagos: ["failed"], contratos: [] });

  await pagarCon(page, ACEPTADA);
  await expect(page).toHaveURL(/\/checkout\/success/);
  expect((await avisos.esperar("payment_intent.succeeded", intentId)).respuesta.status).toBe(200);
  expect(await resumen(request, id)).toEqual(PAGADO);
  await cobrado(request, id, intentId);
});

test("PAG-08: 3D Secure cancelado y después aceptado, con el aviso del fallo al final", async ({ page, request, avisos }) => {
  avisos.retener((aviso) => aviso.type === "payment_intent.payment_failed");
  const id = await tratoAprobado(page, request, 2093);
  const { intentId } = await abrirPago(page, id);

  await pagarCon(page, CON_3DS);
  await responder3ds(page, "#test-source-fail-3ds");
  await expect(page.getByTestId("payment-error")).toBeVisible();
  const fallo = await avisos.esperar("payment_intent.payment_failed", intentId);
  expect(await stripeGet(`payment_intents/${intentId}`)).toMatchObject({ status: "requires_payment_method", amount_received: 0 });
  expect(await resumen(request, id)).toEqual({ solicitud: "pending_payment", pagos: ["pending"], contratos: [] });

  await pagarCon(page, CON_3DS);
  await responder3ds(page, "#test-source-authorize-3ds");
  await expect(page.getByTestId("payment-result-title")).toHaveText("¡Pago confirmado!");
  await cobrado(request, id, intentId);

  expect((await avisos.entregar(fallo)).status).toBe(200);
  expect(await resumen(request, id)).toEqual(PAGADO);
});

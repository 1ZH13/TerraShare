import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { test as base, expect } from "@playwright/test";

import { API_URL } from "../qa/support.js";

const PUERTO = 3499;
const TIPOS = ["payment_intent.succeeded", "payment_intent.payment_failed", "payment_intent.canceled"];

/** Consulta a Stripe sin pasar por el navegador: la clave no llega a la traza. */
export const stripeGet = async (path) => {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${process.env.STRIPE_API_KEY}` },
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Stripe respondió ${res.status}: ${body.error?.code ?? body.error?.type}`);
  return body;
};

const entregar = async ({ body, signature }) => {
  const res = await fetch(`${API_URL}/webhooks/stripe`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Stripe-Signature": signature },
    body,
  });
  return { status: res.status, data: (await res.json()).data };
};

/**
 * Recibe de Stripe CLI los avisos reales y los pasa a la API sin tocarlos.
 * `retener` los guarda para entregarlos tarde o repetidos, con su firma original.
 */
export const test = base.extend({
  avisos: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const recibidos = [];
      let retenido = () => false;
      const server = createServer(async (req, res) => {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = Buffer.concat(chunks).toString("utf8");
        const { type, data } = JSON.parse(body);
        const aviso = { type, intentId: data.object.id, body, signature: req.headers["stripe-signature"] };
        if (!retenido(aviso)) aviso.respuesta = await entregar(aviso).catch((error) => ({ status: 0, error }));
        recibidos.push(aviso);
        res.writeHead(200).end();
      });
      await new Promise((ok, mal) => server.once("error", mal).listen(PUERTO, "127.0.0.1", ok));

      const cli = spawn("stripe", [
        "listen", "--skip-update", "--events", TIPOS.join(","), "--forward-to", `http://127.0.0.1:${PUERTO}`,
      ]);
      await new Promise((ok, mal) => {
        const limite = setTimeout(() => mal(new Error("Stripe CLI no se conectó en 60 s")), 60000);
        const mirar = (chunk) => {
          if (!String(chunk).includes("Ready!")) return;
          clearTimeout(limite);
          ok();
        };
        cli.stdout.on("data", mirar);
        cli.stderr.on("data", mirar);
        cli.once("error", mal);
        cli.once("exit", (code) => mal(new Error(`Stripe CLI terminó con código ${code}`)));
      });

      await use({
        retener: (filtro) => { retenido = filtro; },
        soltar: () => { retenido = () => false; },
        entregar,
        /** Espera al aviso de ese intento de pago. */
        async esperar(type, intentId) {
          const buscar = () => recibidos.find((a) => a.type === type && a.intentId === intentId);
          await expect.poll(() => Boolean(buscar()), { message: `aviso ${type}`, timeout: 60000 }).toBe(true);
          return buscar();
        },
      });
      cli.removeAllListeners("exit");
      cli.kill();
      await new Promise((ok) => server.close(ok));
    },
    { scope: "worker", timeout: 90000 },
  ],
});
export { expect };

/** Pago con tarjeta en QA contra Stripe, solo con las claves de prueba del proyecto. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** Identificador público de la cuenta: forma parte de la clave publicable. */
const CUENTA = "51TPAma7QoS2cXCNv";

const noEjecutada = (motivo) => {
  console.error(`\nNO SE EJECUTÓ la prueba de pago con tarjeta: ${motivo}\nEsto no cuenta como aprobada.`);
  process.exit(2);
};

const file = resolve(root, ".env");
const lines = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/) : [];
const clave = (name) =>
  (process.env[name] ?? lines.find((line) => line.startsWith(`${name}=`))?.slice(name.length + 1) ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");

const claves = {};
for (const [name, prefix] of [["STRIPE_SECRET_KEY", "sk_test_"], ["VITE_STRIPE_PUBLISHABLE_KEY", "pk_test_"]]) {
  claves[name] = clave(name);
  if (!claves[name]) noEjecutada(`falta ${name} en .env.`);
  if (!claves[name].startsWith(prefix + CUENTA)) {
    noEjecutada(`${name} no es una clave de prueba (${prefix}…) de la cuenta de TerraShare.`);
  }
}

const env = { ...process.env, ...claves, STRIPE_API_KEY: claves.STRIPE_SECRET_KEY };
const cli = spawnSync("stripe", ["listen", "--print-secret", "--skip-update"], { env, encoding: "utf8" });
if (cli.error) noEjecutada("no se encuentra Stripe CLI: https://docs.stripe.com/stripe-cli/install");
env.STRIPE_WEBHOOK_SECRET = cli.stdout?.match(/whsec_\w+/)?.[0];
if (!env.STRIPE_WEBHOOK_SECRET) noEjecutada("Stripe CLI no pudo conectarse con esa clave.");

const compose = (files, ...args) =>
  spawnSync("docker", ["compose", "-p", "terrashare-qa", ...files.flatMap((f) => ["-f", f]), ...args], {
    cwd: root, env, stdio: "inherit",
  }).status === 0;
const QA = ["docker-compose.qa.yml"];
const PAGO = [...QA, "docker-compose.pago.yml"];

let status = 1;
try {
  const listo =
    compose(PAGO, "build", "qa-api", "qa-web") &&
    compose(PAGO, "up", "-d", "--wait", "qa-mongo") &&
    // La API guarda usuarios en memoria: se para antes de sembrar.
    compose(PAGO, "stop", "qa-api") &&
    compose(PAGO, "run", "--rm", "qa-seed") &&
    compose(PAGO, "up", "-d", "--wait", "qa-api", "qa-web");
  if (listo) {
    status = spawnSync(
      process.execPath,
      ["node_modules/@playwright/test/cli.js", "test", "--config", "playwright.pago.config.js", ...process.argv.slice(2)],
      { cwd: resolve(root, "apps/web"), env, stdio: ["ignore", "inherit", "inherit"] },
    ).status ?? 1;
  }
} finally {
  // QA vuelve a quedar sin claves de Stripe.
  const imagenes = spawnSync("docker", ["image", "inspect", "terrashare-qa-web"], { stdio: "ignore" }).status === 0;
  const limpio = imagenes ? compose(QA, "up", "-d", "--wait", "qa-api", "qa-web") : compose(PAGO, "stop", "qa-api", "qa-web");
  if (!limpio) {
    console.error("QA pudo quedar con las claves de Stripe: ejecuta «bun run qa:up».");
    status ||= 1;
  }
}
process.exit(status);

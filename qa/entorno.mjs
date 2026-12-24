/** Entorno de QA: `up` lo levanta sembrado, `reset` repone los datos y `down` lo borra. */
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PROJECT = "terrashare-qa";

const compose = (...args) => {
  const { status } = spawnSync(
    "docker",
    ["compose", "-p", PROJECT, "-f", "docker-compose.qa.yml", ...args],
    { cwd: root, stdio: "inherit" },
  );
  if (status !== 0) process.exit(status ?? 1);
};

/** La API guarda usuarios y contadores en memoria: se para antes de sembrar. */
const seed = () => {
  compose("stop", "qa-api");
  compose("run", "--rm", "qa-seed");
  compose("up", "-d", "--wait");
};

const actions = {
  up() {
    compose("build", "qa-api", "qa-web");
    compose("up", "-d", "--wait", "qa-mongo");
    seed();
    console.log("\nEntorno de QA listo: web http://localhost:8180 · API http://localhost:3400/api/v1");
  },
  reset: seed,
  down() {
    compose("--profile", "seed", "down", "--volumes");
    spawnSync("docker", ["image", "rm", "terrashare-qa-api", "terrashare-qa-web", "terrashare-qa-web-pago"], { stdio: "ignore" });
  },
};

const action = actions[process.argv[2]];
if (!action) {
  console.error("Uso: node qa/entorno.mjs up | reset | down");
  process.exit(1);
}
action();

/** Pruebas de carga con k6 sobre QA, con el catálogo ampliado mientras duran. */
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const qa = dirname(fileURLToPath(import.meta.url));
const TERRENOS = 5000;
const run = (command, args, options = {}) => spawnSync(command, args, { cwd: qa, encoding: "utf8", ...options });

if (run("k6", ["version"]).status !== 0) {
  console.error("No se encuentra k6. Instálalo y abre una terminal nueva: https://grafana.com/docs/k6/latest/set-up/install-k6/");
  process.exit(1);
}

/** Con los 36 terrenos sembrados no se nota si una consulta los recorre todos. */
const mongo = (script) => {
  const { status, stderr } = run("docker", [
    "compose", "-p", "terrashare-qa", "-f", "../docker-compose.qa.yml",
    "exec", "-T", "qa-mongo", "mongosh", "--quiet", "terrashare_qa", "--eval", script,
  ]);
  if (status !== 0) {
    console.error(`QA no está en marcha: levántalo con «bun run qa:up».\n${stderr}`);
    process.exit(1);
  }
};
const quitar = 'db.lands.deleteMany({ id: /^carga_/ });';
const ampliar = `${quitar}
  const base = db.lands.find({ status: "active" }).toArray();
  db.lands.insertMany(Array.from({ length: ${TERRENOS} }, (_, i) => {
    const { _id, ...land } = base[i % base.length];
    return { ...land, id: "carga_" + i, createdAt: new Date(Date.UTC(2026, 0, 1) + i * 60000) };
  }));`;

const [carga, ...args] = process.argv.slice(2);
mkdirSync(resolve(qa, "informes"), { recursive: true });
mongo(ampliar);
let status = 1;
try {
  status = run("k6", ["run", "--no-usage-report", ...(carga ? ["-e", `CARGA=${carga}`] : []), ...args, "k6/catalogo.js"], {
    stdio: "inherit",
    env: { ...process.env, K6_WEB_DASHBOARD: "true", K6_WEB_DASHBOARD_PORT: "-1", K6_WEB_DASHBOARD_EXPORT: "informes/k6.html" },
  }).status ?? 1;
} finally {
  mongo(quitar);
}
process.exit(status);

/** Comprueba la matriz: enlaces que existen, requisitos completos y resumen al día. */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const errors = [];

for (const file of ["qa/plan/matriz.md", "qa/plan/defectos.md", "qa/informes/informe-final.md", "qa/README.md", "qa/k6/README.md"]) {
  for (const [, link] of read(file).matchAll(/\]\((?!https?:|#)([^)#]+)[^)]*\)/g)) {
    if (!existsSync(resolve(root, dirname(file), link))) errors.push(`${file}: no existe ${link}`);
  }
}

const matriz = read("qa/plan/matriz.md");
const rows = matriz.split(/\r?\n/).filter((line) => /^\| *[A-Z]+-\d/.test(line));
const cells = (row) => row.split("|").slice(1, -1).map((cell) => cell.trim());
const inMatrix = new Set(rows.flatMap((row) => cells(row)[0].match(/[A-Z]+-\d+/g)));
const required = new Set([
  ...[...read("docs/PRD.md").matchAll(/^\| *((?:AUTH|CAT|PUB|SOL|CHAT|PAY|DASH|ADMIN|RN)-\d+) /gm)].map((m) => m[1]),
  ...[...read("docs/historias-usuario/index.html").matchAll(/class="num">(HU-\d+)</g)].map((m) => m[1]),
]);
for (const id of required) if (!inMatrix.has(id)) errors.push(`Falta en la matriz: ${id}`);
for (const id of inMatrix) if (!required.has(id)) errors.push(`Requisito desconocido: ${id}`);

const groups = new Set(JSON.parse(read("qa/postman/terrashare.postman_collection.json")).item.map((g) => g.name.slice(0, 2)));
for (const [, group] of matriz.matchAll(/Postman (\d\d)/g)) if (!groups.has(group)) errors.push(`No existe el grupo Postman ${group}`);

const cases = new Set(read("qa/plan/casos.md").match(/\b[A-Z]{3}-\d\d\b/g));
const states = {};
for (const row of rows) {
  const columns = cells(row);
  const flow = columns.length === 5;
  if (flow && !cases.has(columns[1])) errors.push(`No existe el caso ${columns[1]}`);
  const [tests, state] = columns.slice(flow ? 2 : 1);
  const kind = state.match(/^(Cubierto|Parcial|Sin prueba|No implementado|Fuera de alcance)/)?.[1];
  if (!kind) errors.push(`Estado desconocido: ${state}`);
  if (/^(Cubierto|Parcial)/.test(state) && !/\]\(|Postman/.test(tests)) errors.push(`Sin prueba enlazada: ${columns[0]}`);
  states[kind] = (states[kind] ?? 0) + 1;
}
for (const [kind, count] of Object.entries(states)) {
  if (!new RegExp(`^\\| ${kind} \\| ${count} \\|`, "m").test(matriz)) errors.push(`Resumen: «${kind}» debería ser ${count}`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`Matriz correcta: ${required.size} requisitos en ${rows.length} filas`, states);

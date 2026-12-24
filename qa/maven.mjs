/** Lanza un proyecto de pruebas con Maven Wrapper: basta con tener Java 21. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const qa = dirname(fileURLToPath(import.meta.url));
const [project, ...args] = process.argv.slice(2);
if (!["karate", "selenium"].includes(project)) {
  console.error("Uso: node qa/maven.mjs karate | selenium [opciones de Maven]");
  process.exit(1);
}

const env = { ...process.env };
// Selenium abre sesiones con la clave de Clerk; en local está en el `.env` de la raíz.
const envFile = resolve(qa, "../.env");
if (project === "selenium" && !env.CLERK_SECRET_KEY && existsSync(envFile)) {
  env.CLERK_SECRET_KEY = readFileSync(envFile, "utf8").match(/^CLERK_SECRET_KEY=(.*)$/m)?.[1].trim() ?? "";
}

const [command, wrapper] =
  process.platform === "win32" ? ["cmd.exe", ["/c", ".\\mvnw.cmd"]] : ["sh", ["mvnw"]];
const { status } = spawnSync(command, [...wrapper, "-q", "-f", `${project}/pom.xml`, "verify", ...args], {
  cwd: qa,
  env,
  stdio: "inherit",
});
process.exit(status ?? 1);

/** Lanza Karate con Maven Wrapper: basta con tener Java 21. */
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const cwd = resolve(dirname(fileURLToPath(import.meta.url)), "karate");
const [command, args] =
  process.platform === "win32" ? ["cmd.exe", ["/c", ".\\mvnw.cmd"]] : ["sh", ["mvnw"]];
const { status } = spawnSync(command, [...args, "-q", "test", ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
});
process.exit(status ?? 1);

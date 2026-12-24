import clerkGlobalSetup from "../e2e/global-setup.js";
import { API_URL } from "./support.js";

export default async function globalSetup() {
  const ready = await fetch(`${API_URL}/health/ready`).catch(() => null);
  if (!ready?.ok) {
    throw new Error(`El entorno de QA no responde en ${API_URL}. Levántalo con «bun run qa:up».`);
  }
  await clerkGlobalSetup();
}

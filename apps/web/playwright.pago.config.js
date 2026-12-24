import { defineConfig } from "@playwright/test";

import qa from "./playwright.qa.config.js";

/** Pago con tarjeta contra Stripe en modo de prueba. Se lanza con `bun run qa:pago`. */
export default defineConfig({
  ...qa,
  testDir: "./tests/pago",
  globalSetup: "./tests/pago/global-setup.js",
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report/pago" }]],
  outputDir: "test-results/pago",
  timeout: 150000,
  expect: { timeout: 30000 },
});

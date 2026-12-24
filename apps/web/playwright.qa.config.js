import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas contra la API y la base reales del entorno de QA. Nada se simula, así
 * que antes hay que levantarlo con `bun run qa:up` desde la raíz.
 */
export default defineConfig({
  testDir: "./tests/qa",
  globalSetup: "./tests/qa/global-setup.js",
  // Comparten base: en paralelo unas verían los datos de otras.
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report/qa" }]],
  outputDir: "test-results/qa",
  timeout: 90000,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.QA_WEB_URL || "http://localhost:8180",
    // La de los usuarios: con otra no se ven los errores de fechas corridas.
    timezoneId: "America/Panama",
    // La traza guarda la sesión: no debe acabar en un informe público de GitHub.
    trace: process.env.CI ? "off" : "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "qa", use: { ...devices["Desktop Chrome"] } }],
});

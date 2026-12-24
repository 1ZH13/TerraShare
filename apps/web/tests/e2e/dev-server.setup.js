import { expect, test as setup } from "@playwright/test";

/**
 * Playwright da por listo el servidor de desarrollo con el primer HTML, pero
 * Vite aún no ha procesado los módulos del navegador. Si las primeras pruebas
 * llegan a la vez, compiten por esa compilación y agotan su espera.
 */
setup("el servidor de desarrollo ya sirve la app completa", async ({ page }) => {
  setup.setTimeout(120000);
  await page.goto("/");
  await expect(page.locator("html[data-app-ready]")).toBeAttached({ timeout: 90000 });
});

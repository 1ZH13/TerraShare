import { expect, test } from "@playwright/test";

import { waitForClient } from "./support/interactivity.js";

test.describe("Critical flows - public navigation", () => {
  test("landing page loads with key elements", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL("/");
    // Verifica el punto de montaje de la app (único). Nota: en el build de
    // producción client-only, RootDocument renderiza <html>/<body> dentro de
    // #root, generando un <body> anidado; por eso no usamos locator("body")
    // (strict mode falla con 2 elementos). Fix de raíz pendiente.
    await expect(page.locator("#root")).toBeVisible();
  });

  test("catalog page is public", async ({ page }) => {
    await page.goto("/catalog");
    await expect(page.getByLabel("Buscar terreno")).toBeVisible();
    await expect(page).toHaveURL(/\/catalog$/);
  });

  test("land detail page loads", async ({ page }) => {
    await page.goto("/lands/land_0001");
    await waitForClient(page);
    // Verifica el punto de montaje de la app (único). Nota: en el build de
    // producción client-only, RootDocument renderiza <html>/<body> dentro de
    // #root, generando un <body> anidado; por eso no usamos locator("body")
    // (strict mode falla con 2 elementos). Fix de raíz pendiente.
    await expect(page.locator("#root")).toBeVisible();
  });

  test("navigation between public pages works", async ({ page }) => {
    await page.goto("/");
    await page.goto("/catalog");
    await expect(page).toHaveURL(/\/catalog$/);
    await page.goto("/");
    await expect(page).toHaveURL("/");
  });
});

test.describe("Critical flows - auth redirect", () => {
  test("protected routes redirect to login", async ({ page }) => {
    const protectedRoutes = [
      "/dashboard",
      "/dashboard/lands",
      "/dashboard/chats",
      "/dashboard/notifications",
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(/.*\/login/);
    }
  });

  test("login page has all required elements", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /Entra a tu cuenta/i })).toBeVisible();
    await expect(page.locator(".au-widget")).toBeVisible();
  });

  test("register page has all required elements", async ({ page }) => {
    await page.goto("/register");
    await expect(page.locator("h1.ts-title")).toBeVisible();
    await expect(page.locator(".au-widget")).toBeVisible();
  });
});

test.describe("Critical flows - error handling", () => {
  test("unknown route redirects to home", async ({ page }) => {
    await page.goto("/nonexistent-page");
    await expect(page).toHaveURL("/");
  });
});

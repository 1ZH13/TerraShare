import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { Hono } from "hono";

import { getMetrics, metricsMiddleware } from "../middleware/metrics";
import { checkAlerts } from "./alerts";

const names = () => checkAlerts().map((alert) => alert.name);
let clock: { mockRestore: () => void } | undefined;
afterEach(() => clock?.mockRestore());

/** Hace pasar peticiones por el contador real, con el resultado y la duración indicados. */
const traffic = async (count: number, status: 200 | 404 | 500, ms = 0) => {
  let now = 0;
  clock = spyOn(Date, "now").mockImplementation(() => (now += ms));
  const app = new Hono();
  app.use("*", metricsMiddleware);
  app.get("/x", (c) => c.text("", status));
  for (let i = 0; i < count; i++) await app.request("/x");
  clock.mockRestore();
};

// Los contadores son del proceso: se parte de lo que haya y se añade tráfico.
describe("reglas de alerta (HU-47)", () => {
  it("avisa cuando falla más del 10 % y deja de hacerlo al bajar", async () => {
    await traffic(200, 200);
    await traffic(getMetrics().totalErrors * 20, 404);
    expect(names()).not.toContain("high_error_rate");
    await traffic(getMetrics().totalRequests, 500);
    expect(checkAlerts()).toContainEqual({ name: "high_error_rate", severity: "critical" });
    await traffic(getMetrics().totalErrors * 10, 200);
    expect(names()).not.toContain("high_error_rate");
  });

  it("avisa cuando la espera media supera los 5 segundos", async () => {
    expect(names()).not.toContain("high_latency");
    await traffic(getMetrics().totalRequests, 200, 20000);
    expect(checkAlerts()).toContainEqual({ name: "high_latency", severity: "warning" });
  });
});

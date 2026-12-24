import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { createApp } from "../app";
import { envSchema } from "../config/env";
import { resetRateLimitStore } from "./rate-limit";

const VARS = ["RATE_LIMIT_IP_PER_MINUTE", "RATE_LIMIT_USER_PER_MINUTE"] as const;
const saved = Object.fromEntries(VARS.map((name) => [name, process.env[name]]));

const hit = async (app: ReturnType<typeof createApp>, times: number, ip = "10.0.0.1") => {
  const statuses: number[] = [];
  let last: Response | undefined;
  for (let i = 0; i < times; i++) {
    last = await app.request("/api/v1/health", { headers: { "x-real-ip": ip } });
    statuses.push(last.status);
  }
  return { statuses, last: last! };
};

beforeEach(() => {
  resetRateLimitStore();
  for (const name of VARS) delete process.env[name];
});

afterEach(() => {
  resetRateLimitStore();
  for (const name of VARS) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

describe("límite de peticiones por minuto", () => {
  it("sin configurar deja pasar 100 por IP y rechaza la 101", async () => {
    const { statuses, last } = await hit(createApp(), 101);
    expect(statuses.slice(0, 100).every((s) => s === 200)).toBe(true);
    expect(statuses[100]).toBe(429);
    expect(last.headers.get("X-RateLimit-Limit")).toBe("100");
    expect(Number(last.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(((await last.json()) as { error: { code: string } }).error.code).toBe("RATE_LIMIT_EXCEEDED");
  });

  it("RATE_LIMIT_IP_PER_MINUTE cambia el límite por IP", async () => {
    process.env.RATE_LIMIT_IP_PER_MINUTE = "3";
    const { statuses } = await hit(createApp(), 4);
    expect(statuses).toEqual([200, 200, 200, 429]);
  });

  it("cada IP tiene su propia cuenta", async () => {
    process.env.RATE_LIMIT_IP_PER_MINUTE = "1";
    const app = createApp();
    expect((await hit(app, 2, "10.0.0.1")).statuses).toEqual([200, 429]);
    expect((await hit(app, 1, "10.0.0.2")).statuses).toEqual([200]);
  });

  it("RATE_LIMIT_USER_PER_MINUTE cambia el límite por usuario", async () => {
    process.env.RATE_LIMIT_USER_PER_MINUTE = "2";
    const app = createApp();
    const limits: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await app.request("/api/v1/contracts", {
        headers: { "x-real-ip": `10.0.1.${i}`, "x-dev-user-id": "limite_usuario" },
      });
      limits.push(`${res.headers.get("X-RateLimit-Limit")}:${res.status === 429}`);
    }
    expect(limits).toEqual(["2:false", "2:false", "2:true"]);
  });

  it("terrenos y favoritos usan el mismo límite por usuario", async () => {
    process.env.RATE_LIMIT_USER_PER_MINUTE = "7";
    const app = createApp();
    for (const path of ["/api/v1/lands/me", "/api/v1/users/me/favorites"]) {
      const res = await app.request(path, { headers: { "x-dev-user-id": "limite_rutas" } });
      expect(res.headers.get("X-RateLimit-Limit")).toBe("7");
    }
  });

  it("rechaza valores que desactivarían el límite", () => {
    const base = { MONGODB_URI: "mongodb://x", CLERK_JWKS_URL: "https://x.test/jwks", CLERK_ISSUER: "https://x.test" };
    for (const value of ["0", "-1", "abc", "1.5"]) {
      expect(envSchema.safeParse({ ...base, RATE_LIMIT_IP_PER_MINUTE: value }).success).toBe(false);
    }
  });
});

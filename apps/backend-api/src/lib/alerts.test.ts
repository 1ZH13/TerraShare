import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { Hono } from "hono";

import { AppSetting, Notification, User } from "../db/schemas";
import { metricsMiddleware } from "../middleware/metrics";
import { createAlertMonitor } from "./alerts";

const ADMIN = "alerts_admin";
const BLOCKED = "alerts_blocked";
const REGULAR = "alerts_user";
const people = [ADMIN, BLOCKED, REGULAR];

/** Pasa peticiones por el contador real, con el resultado y la duración indicados. */
const traffic = async (count: number, status: 200 | 404 | 500, ms = 0) => {
  let now = 0;
  const clock = spyOn(Date, "now").mockImplementation(() => (now += ms));
  const app = new Hono();
  app.use("*", metricsMiddleware);
  app.get("/x", (c) => c.text("", status));
  for (let i = 0; i < count; i++) await app.request("/x");
  clock.mockRestore();
};
const notices = async (userId = ADMIN) =>
  (await Notification.find({ userId }).sort({ createdAt: 1 }).lean()).map((n) => n.title);
const quiet = async (check: () => Promise<void>, times: number) => {
  for (let i = 0; i < times; i++) await check();
};

const clean = () =>
  Promise.all([
    User.deleteMany({ clerkUserId: { $in: people } }),
    Notification.deleteMany({ userId: { $in: people } }),
    AppSetting.deleteMany({ key: /^alert:/ }),
  ]);
beforeEach(async () => {
  await clean();
  await User.create(
    people.map((id) => ({
      clerkUserId: id, email: `${id}@example.com`, role: id === REGULAR ? "user" : "admin",
      status: id === BLOCKED ? "blocked" : "active", profile: { fullName: id },
    })),
  );
});
afterEach(clean);

describe("alertas de operación (HU-47)", () => {
  it("avisa solo a los administradores activos, con enlace al panel", async () => {
    const check = createAlertMonitor();
    await traffic(50, 200);
    await traffic(50, 500);
    await check();
    const [notice] = await Notification.find({ userId: ADMIN }).lean();
    expect(notice).toMatchObject({
      type: "system", read: false, actionUrl: "/dashboard/admin/observability",
      title: "Muchos errores en la API: falló el 50 % de las últimas 100 peticiones",
    });
    expect([...(await notices(BLOCKED)), ...(await notices(REGULAR))]).toEqual([]);
  });

  it("no repite el aviso mientras sigue el problema, ni al reiniciar la API", async () => {
    const check = createAlertMonitor();
    for (let i = 0; i < 3; i++) {
      await traffic(30, 500);
      await check();
    }
    const restarted = createAlertMonitor();
    await quiet(restarted, 2);
    await traffic(30, 500);
    await restarted();
    expect(await notices()).toHaveLength(1);
  });

  it("dos copias de la API a la vez avisan una sola vez", async () => {
    const checks = [createAlertMonitor(), createAlertMonitor()];
    await traffic(30, 500);
    await Promise.all(checks.map((check) => check()));
    expect(await notices()).toHaveLength(1);
  });

  it("avisa cuando se resuelve y vuelve a avisar si se repite", async () => {
    const check = createAlertMonitor();
    await traffic(30, 500);
    await check();
    await quiet(check, 4);
    expect(await notices()).toHaveLength(1);
    await quiet(check, 2);
    expect((await notices())[1]).toBe("Resuelto: los errores de la API volvieron a la normalidad");
    await traffic(30, 500);
    await check();
    expect(await notices()).toHaveLength(3);
  });

  it("avisa si las respuestas tardan más de 5 segundos de media", async () => {
    const check = createAlertMonitor();
    await traffic(30, 200, 6000);
    await check();
    expect(await notices()).toEqual(["La API responde lento: 6,0 segundos de media"]);
  });

  it("no avisa por pocas peticiones, por errores del cliente ni por un 10 % justo", async () => {
    const check = createAlertMonitor();
    await traffic(19, 500);
    await check();
    await quiet(check, 6);
    await traffic(100, 404);
    await check();
    await quiet(check, 6);
    await traffic(90, 200);
    await traffic(10, 500);
    await check();
    expect(await notices()).toEqual([]);
  });

  it("si no puede guardar el aviso, lo intenta otra vez", async () => {
    const check = createAlertMonitor();
    const insert = spyOn(Notification, "insertMany").mockRejectedValueOnce(new Error("sin conexión") as never);
    await traffic(30, 500);
    await check().catch(() => {});
    insert.mockRestore();
    expect(await notices()).toEqual([]);
    await check();
    expect(await notices()).toHaveLength(1);
  });
});

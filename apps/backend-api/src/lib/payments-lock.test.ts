import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import mongoose from "../db/mongoose";
import { withRequestLock } from "./payments-lock";

/** La API y el servidor MCP son procesos distintos: el bloqueo no puede vivir en memoria. */
const spawnWorker = (requestId: string, mode: "hold" | "crash", ttlMs: number) =>
  Bun.spawn(
    [process.execPath, "run", join(import.meta.dir, "payments-lock-worker.ts"), requestId, mode, String(ttlMs)],
    { env: { ...process.env }, stdout: "ignore", stderr: "ignore" },
  );

const logOf = (requestId: string) =>
  mongoose.connection.db!.collection("lock_test_log").find({ requestId }).sort({ _id: 1 }).toArray();

const waitForEntry = async (requestId: string) => {
  while ((await logOf(requestId)).length === 0) await Bun.sleep(20);
};

describe("bloqueo de pagos por solicitud", () => {
  it("dos procesos no entran a la vez", async () => {
    const requestId = `lock_${crypto.randomUUID()}`;
    const workers = [1, 2, 3].map(() => spawnWorker(requestId, "hold", 5_000));
    expect(await Promise.all(workers.map((w) => w.exited))).toEqual([0, 0, 0]);

    const events = (await logOf(requestId)).sort((a, b) => a.at - b.at || (a.event === "out" ? -1 : 1));
    expect(events.map((e) => e.event)).toEqual(["in", "out", "in", "out", "in", "out"]);
  }, 30_000);

  it("si un proceso se cae con el bloqueo tomado, caduca solo", async () => {
    const requestId = `lock_${crypto.randomUUID()}`;
    const worker = spawnWorker(requestId, "crash", 3_000);
    expect(await worker.exited).toBe(1);
    const enteredAt = (await logOf(requestId))[0].at as number;

    const acquiredAt = await withRequestLock(requestId, async () => Date.now());

    expect(acquiredAt - enteredAt).toBeGreaterThan(1_500);
    expect(acquiredAt - enteredAt).toBeLessThan(10_000);
  }, 30_000);

  it("una tarea más larga que la caducidad conserva el bloqueo", async () => {
    const requestId = `lock_${crypto.randomUUID()}`;
    const worker = spawnWorker(requestId, "hold", 150);
    await waitForEntry(requestId);

    const acquiredAt = await withRequestLock(requestId, async () => Date.now());
    await worker.exited;

    const out = (await logOf(requestId)).find((e) => e.event === "out");
    expect(acquiredAt).toBeGreaterThanOrEqual(out!.at as number);
  }, 30_000);

  it("se suelta aunque la tarea falle, y solicitudes distintas no se esperan", async () => {
    const requestId = `lock_${crypto.randomUUID()}`;
    const error = await withRequestLock(requestId, async () => {
      // Otra solicitud entra mientras esta sigue tomada.
      await withRequestLock(`${requestId}_otra`, async () => {});
      throw new Error("falla");
    }).then(() => null, (err: Error) => err.message);
    expect(error).toBe("falla");
    expect(await withRequestLock(requestId, async () => "libre")).toBe("libre");
  });
});

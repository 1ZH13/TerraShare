/**
 * Proceso auxiliar de `payments-lock.test.ts`: toma el bloqueo de una solicitud
 * y anota en Mongo cuándo entra y cuándo sale. Con `crash` muere sin soltarlo.
 */
import mongoose, { connectMongoose, disconnectMongoose } from "../db/mongoose";
import { withRequestLock } from "./payments-lock";

const [requestId, mode, ttlMs] = process.argv.slice(2);

await connectMongoose();
const log = mongoose.connection.db!.collection("lock_test_log");

await withRequestLock(
  requestId,
  async () => {
    await log.insertOne({ requestId, pid: process.pid, event: "in", at: Date.now() });
    if (mode === "crash") process.exit(1);
    await Bun.sleep(300);
    await log.insertOne({ requestId, pid: process.pid, event: "out", at: Date.now() });
  },
  { ttlMs: Number(ttlMs) },
);
await disconnectMongoose();

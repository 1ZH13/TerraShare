import { PaymentLock } from "../db/schemas";

/** Lo que tarda en liberarse el bloqueo de un proceso que se cayó. */
const DEFAULT_TTL_MS = 30_000;
const MIN_WAIT_MS = 25;
const MAX_WAIT_MS = 250;

const queues = new Map<string, Promise<unknown>>();

const isDuplicateKeyError = (err: unknown) => (err as { code?: number } | null)?.code === 11000;

/**
 * Intenta tomar el bloqueo. Es una sola operación atómica y usa el reloj de
 * Mongo (`$$NOW`), así que no depende de que los procesos tengan la misma hora.
 */
async function tryAcquire(requestId: string, holder: string, ttlMs: number): Promise<boolean> {
  const free = { $lte: [{ $ifNull: ["$expiresAt", new Date(0)] }, "$$NOW"] };
  try {
    const lock = await PaymentLock.findOneAndUpdate(
      { _id: requestId },
      [
        {
          $set: {
            holder: { $cond: [free, holder, "$holder"] },
            expiresAt: { $cond: [free, { $add: ["$$NOW", ttlMs] }, "$expiresAt"] },
          },
        },
      ],
      { upsert: true, returnDocument: "after", updatePipeline: true },
    ).lean();
    return lock?.holder === holder;
  } catch (err) {
    // Otro proceso lo creó en el mismo instante.
    if (isDuplicateKeyError(err)) return false;
    throw err;
  }
}

/** Alarga el bloqueo mientras la tarea sigue en marcha. */
function keepAlive(requestId: string, holder: string, ttlMs: number) {
  return setInterval(() => {
    PaymentLock.updateOne(
      { _id: requestId, holder },
      [{ $set: { expiresAt: { $add: ["$$NOW", ttlMs] } } }],
      { updatePipeline: true },
    ).catch((err: unknown) => console.error("[payments-lock] no se pudo renovar:", err));
  }, ttlMs / 3);
}

async function runLocked<T>(requestId: string, task: () => Promise<T>, ttlMs: number): Promise<T> {
  const holder = crypto.randomUUID();
  for (let wait = MIN_WAIT_MS; !(await tryAcquire(requestId, holder, ttlMs)); ) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    wait = Math.min(wait * 2, MAX_WAIT_MS);
  }

  const timer = keepAlive(requestId, holder, ttlMs);
  try {
    return await task();
  } finally {
    clearInterval(timer);
    // Si no se puede borrar, caduca solo: el resultado de la tarea ya es válido.
    await PaymentLock.deleteOne({ _id: requestId, holder }).catch((err: unknown) =>
      console.error("[payments-lock] no se pudo soltar:", err),
    );
  }
}

/**
 * Ejecuta en serie las operaciones de pago de una misma solicitud, también entre
 * procesos: la API y el servidor MCP comparten el bloqueo a través de Mongo.
 * Dentro de un mismo proceso se respeta el orden de llegada.
 */
export async function withRequestLock<T>(
  requestId: string,
  task: () => Promise<T>,
  { ttlMs = DEFAULT_TTL_MS }: { ttlMs?: number } = {},
): Promise<T> {
  const previous = queues.get(requestId) ?? Promise.resolve();
  const current = previous.catch(() => {}).then(() => runLocked(requestId, task, ttlMs));
  queues.set(requestId, current);
  try {
    return await current;
  } finally {
    if (queues.get(requestId) === current) queues.delete(requestId);
  }
}

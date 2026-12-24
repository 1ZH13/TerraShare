import { AppSetting, Notification, User } from "../db/schemas";
import { getMetrics } from "../middleware/metrics";

/** Lo ocurrido entre dos lecturas de los contadores. */
interface TrafficWindow {
  requests: number;
  errors: number;
  averageLatency: number;
}

interface AlertRule {
  name: string;
  fires: (window: TrafficWindow) => boolean;
  title: (window: TrafficWindow) => string;
  resolved: string;
}

/** Con menos peticiones, un solo fallo ya parecería un problema general. */
const MIN_REQUESTS = 20;
/** Lecturas que abarca la ventana: con una por minuto, los últimos 5 minutos. */
const WINDOW_CHECKS = 5;

const rules: AlertRule[] = [
  {
    name: "high_error_rate",
    fires: (w) => w.requests >= MIN_REQUESTS && w.errors / w.requests > 0.1,
    title: (w) =>
      `Muchos errores en la API: falló el ${Math.round((w.errors / w.requests) * 100)} % de las últimas ${w.requests} peticiones`,
    resolved: "Resuelto: los errores de la API volvieron a la normalidad",
  },
  {
    name: "high_latency",
    fires: (w) => w.requests >= MIN_REQUESTS && w.averageLatency > 5000,
    title: (w) => `La API responde lento: ${(w.averageLatency / 1000).toFixed(1).replace(".", ",")} segundos de media`,
    resolved: "Resuelto: la API vuelve a responder con rapidez",
  },
];

const readCounters = () => {
  const { totalRequests, totalErrors, averageLatency } = getMetrics();
  return { requests: totalRequests, errors: totalErrors, latency: averageLatency * totalRequests };
};

async function notifyAdmins(title: string): Promise<void> {
  const admins = await User.find({ role: "admin", status: "active", deletedAt: null }).select("clerkUserId").lean();
  await Notification.insertMany(
    admins.map((admin) => ({
      id: `notif_${crypto.randomUUID()}`,
      userId: admin.clerkUserId,
      type: "system",
      title,
      actionUrl: "/dashboard/admin/observability",
    })),
  );
}

/** Marca la alerta como activa. Falso si ya lo estaba o la marcó otra copia de la API. */
async function activate(key: string): Promise<boolean> {
  try {
    const { upsertedCount } = await AppSetting.updateOne(
      { key },
      { $setOnInsert: { value: true } },
      { upsert: true },
    );
    return upsertedCount > 0;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}

/**
 * Devuelve la revisión periódica de las alertas (HU-47). Las activas se guardan
 * en Mongo: así no se repiten al reiniciar ni con varias copias de la API.
 */
export function createAlertMonitor(): () => Promise<void> {
  const samples = [readCounters()];

  return async () => {
    samples.push(readCounters());
    if (samples.length > WINDOW_CHECKS + 1) samples.shift();
    const first = samples[0]!;
    const last = samples[samples.length - 1]!;
    const requests = last.requests - first.requests;
    const window: TrafficWindow = {
      requests,
      errors: last.errors - first.errors,
      averageLatency: requests > 0 ? (last.latency - first.latency) / requests : 0,
    };

    for (const rule of rules) {
      const key = `alert:${rule.name}`;
      if (rule.fires(window)) {
        if (!(await activate(key))) continue;
        try {
          await notifyAdmins(rule.title(window));
        } catch (error) {
          // Sin aviso guardado, la próxima revisión debe volver a intentarlo.
          await AppSetting.deleteOne({ key });
          throw error;
        }
      } else if (samples.length > WINDOW_CHECKS) {
        // Recién arrancada aún no sabe si el problema anterior sigue.
        const { deletedCount } = await AppSetting.deleteOne({ key });
        if (deletedCount) await notifyAdmins(rule.resolved);
      }
    }
  };
}

export function startAlertMonitor(intervalSeconds: number): void {
  const check = createAlertMonitor();
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    await check().catch((error) => console.error("[alerts] No se pudieron revisar las alertas:", error));
    running = false;
  }, intervalSeconds * 1000).unref();
}

import type { ErrorHandler } from "hono";
import { failure } from "../lib/api-response";

interface AppError extends Error {
  statusCode?: number;
  code?: string;
}

export const errorHandler: ErrorHandler = (error, c) => {
  const requestId = c.get("requestId") ?? "unknown";
  const traceId = c.get("traceId") ?? "unknown";
  const appError = error as AppError;

  console.error(JSON.stringify({
    level: "error",
    timestamp: new Date().toISOString(),
    requestId,
    traceId,
    error: appError.message,
    stack: appError.stack,
  }));

  // Sin `statusCode` es un fallo no previsto: el detalle queda en el log, porque
  // el mensaje puede llevar datos internos (consultas, URIs, claves duplicadas).
  if (!appError.statusCode) {
    return failure(c, 500, "INTERNAL_ERROR", "Internal server error");
  }

  const code = (appError.code as any) ?? "INTERNAL_ERROR";
  return failure(c, appError.statusCode as any, code, appError.message);
};

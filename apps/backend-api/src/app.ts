import { Hono } from "hono";
import { cors } from "hono/cors";

import { failure } from "./lib/api-response";
import { securityHeaders } from "./middleware/security-headers";
import { requestIdMiddleware } from "./middleware/request-id";
import { loggerMiddleware } from "./middleware/logger";
import { errorHandler } from "./middleware/error-handler";
import { metricsMiddleware } from "./middleware/metrics";
import { rateLimitByIP, rateLimitByUser } from "./middleware/rate-limit";
import { requireAuth } from "./middleware/require-auth";
import { authRoutes } from "./routes/auth";
import { healthRoutes } from "./routes/health";
import { adminRoutes } from "./routes/admin";
import { adminSecurityRoutes } from "./routes/admin-security";
import { landRoutes } from "./routes/lands";
import { favoriteRoutes } from "./routes/favorites";
import { leadRoutes } from "./routes/leads";
import { rentalRequestRoutes } from "./routes/rental-requests";
import { contractRoutes } from "./routes/contracts";
import { paymentRoutes } from "./routes/payments";
import { chatRoutes } from "./routes/chat";
import { analyticsRoutes } from "./routes/analytics";
import { notificationRoutes } from "./routes/notifications";
import { metricsRoutes } from "./routes/metrics";
import { privacyRoutes } from "./routes/privacy";
import { reportRoutes } from "./routes/reports";
import { backupRoutes } from "./routes/backups";
import { reviewRoutes } from "./routes/reviews";
import { savedSearchRoutes } from "./routes/saved-searches";
import { visitRoutes } from "./routes/visits";
import type { AppEnv } from "./types";
import { corsAllowHeaders, env, resolveCorsOrigin } from "./config/env";

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use("*", securityHeaders);
  app.use("*", cors({
    origin: resolveCorsOrigin,
    allowMethods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowHeaders: corsAllowHeaders(),
    exposeHeaders: [
      "x-request-id",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
    ],
    credentials: false,
    maxAge: 86400,
  }));
  app.use("*", requestIdMiddleware);
  app.use("*", loggerMiddleware);
  app.use("*", metricsMiddleware);
  app.use("/api/v1/*", rateLimitByIP(env.rateLimitPerIp));
  // `/x/*` cubre también `/x`; `/x*` no es un comodín en Hono y no casaba nunca.
  app.use("/api/v1/rental-requests/*", requireAuth, rateLimitByUser(env.rateLimitPerUser));
  app.use("/api/v1/contracts/*", requireAuth, rateLimitByUser(env.rateLimitPerUser));
  app.use("/api/v1/payments/*", requireAuth, rateLimitByUser(env.rateLimitPerUser));
  app.use("/api/v1/chats/*", requireAuth, rateLimitByUser(env.rateLimitPerUser));
  app.use("/api/v1/admin/*", requireAuth, rateLimitByUser(env.rateLimitPerUser));
  app.use("/api/v1/analytics/*", requireAuth, rateLimitByUser(env.rateLimitPerUser));
  app.use("/api/v1/reports/*", requireAuth, rateLimitByUser(env.rateLimitPerUser));

  app.get("/", (c) => {
    return c.json({
      service: "backend-api",
      version: "v1",
      basePath: "/api/v1",
    });
  });

  app.route("/api/v1", healthRoutes);
  app.route("/api/v1", authRoutes);
  app.route("/api/v1", adminRoutes);
  app.route("/api/v1", adminSecurityRoutes);
  app.route("/api/v1", backupRoutes);
  app.route("/api/v1", landRoutes);
  app.route("/api/v1", favoriteRoutes);
  app.route("/api/v1", leadRoutes);
  app.route("/api/v1", rentalRequestRoutes);
  app.route("/api/v1", contractRoutes);
  app.route("/api/v1", paymentRoutes);
  app.route("/api/v1", chatRoutes);
  app.route("/api/v1", analyticsRoutes);
  app.route("/api/v1", notificationRoutes);
  app.route("/api/v1", metricsRoutes);
  app.route("/api/v1", privacyRoutes);
  app.route("/api/v1", reportRoutes);
  app.route("/api/v1", reviewRoutes);
  app.route("/api/v1", savedSearchRoutes);
  app.route("/api/v1", visitRoutes);

  app.notFound((c) => failure(c, 404, "NOT_FOUND", "Route not found"));

  app.onError(errorHandler);

  return app;
}
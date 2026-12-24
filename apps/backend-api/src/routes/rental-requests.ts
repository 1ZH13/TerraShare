import { Hono } from "hono";
import {
  PAST_START_MESSAGE,
  startsInThePast,
  UpdateRentalRequestStatusSchema,
} from "@terrashare/shared";

import { failure, success } from "../lib/api-response";
import { validateBody } from "../lib/validate";
import {
  canCreateRentalRequest,
  canListRentalRequests,
  canReadRentalRequest,
  canTransitionRentalRequest,
} from "../lib/auth-helpers";
import { requireAuth } from "../middleware/require-auth";
import { hasOverlappingRental } from "../lib/rental-overlap";
import { PaymentInProgressError } from "../lib/payments-open-session";
import { cancelRentalRequest } from "../lib/rental-cancellation";
import { notifyRentalRequest } from "../lib/rental-request-notices";
import { canTransition } from "../lib/rental-transitions";
import { createAuditEvent } from "../store/audit";
import { getStripeClient } from "./payments";
import { Land, RentalRequest } from "../db/schemas";
import type { RentalRequestStatus } from "../db/schemas";
import type { AppEnv } from "../types";

export const rentalRequestRoutes = new Hono<AppEnv>();

rentalRequestRoutes.post("/rental-requests", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const body = (await c.req.json().catch(() => null)) as
    | {
        landId?: string;
        operation?: "alquiler" | "venta";
        period?: { startDate?: string; endDate?: string };
        intendedUse?: string;
        offerAmount?: number;
        notes?: string;
      }
    | null;

  if (!body?.landId) {
    return failure(c, 400, "VALIDATION_ERROR", "Missing required rental request fields");
  }

  const operation = body.operation === "venta" ? "venta" : "alquiler";

  const land = await Land.findOne({ id: body.landId }).lean();
  // Un terreno pausado, en borrador o borrado no admite solicitudes.
  if (!land || land.status !== "active" || land.deletedAt) {
    return failure(c, 404, "NOT_FOUND", "Land not found");
  }

  if (!canCreateRentalRequest(authUser, land)) {
    return failure(c, 422, "BUSINESS_RULE_VIOLATION", "Owner cannot create request for own land");
  }

  // La operación solicitada debe estar permitida por el terreno ("ambas" acepta
  // las dos). Evita ofertar compra sobre un terreno que solo se alquila.
  const landOperation = land.operation ?? "alquiler";
  if (landOperation !== "ambas" && landOperation !== operation) {
    return failure(
      c,
      422,
      "BUSINESS_RULE_VIOLATION",
      `Este terreno no admite la operación '${operation}'`,
    );
  }

  // A new request always awaits owner approval; it must not be auto-approved.
  const initialStatus = "pending_owner";

  if (operation === "venta") {
    const offerAmount = Number(body.offerAmount);
    if (!Number.isFinite(offerAmount) || offerAmount <= 0) {
      return failure(c, 400, "VALIDATION_ERROR", "offerAmount must be a positive number");
    }

    const record = await RentalRequest.create({
      id: `rr_${crypto.randomUUID()}`,
      landId: body.landId,
      tenantId: authUser.id,
      operation: "venta",
      offerAmount,
      notes: body.notes,
      status: initialStatus,
    });

    await createAuditEvent({
      actor: authUser,
      entity: "rental_request",
      action: "created",
      entityId: record.id,
      metadata: { landId: record.landId, operation: "venta", offerAmount },
    });

    await notifyRentalRequest("received", { land, tenantId: authUser.id, actorId: authUser.id });
    return success(c, record, 201);
  }

  // ── Alquiler ──
  if (!body.period?.startDate || !body.period?.endDate || !body.intendedUse) {
    return failure(c, 400, "VALIDATION_ERROR", "Missing required rental request fields");
  }

  const allowedUses = (land.allowedUses ?? []) as string[];
  if (allowedUses.length > 0 && !allowedUses.includes(body.intendedUse)) {
    return failure(
      c,
      422,
      "BUSINESS_RULE_VIOLATION",
      `El uso '${body.intendedUse}' no esta permitido en este terreno`,
    );
  }

  const periodStart = Date.parse(body.period.startDate);
  const periodEnd = Date.parse(body.period.endDate);
  if (Number.isNaN(periodStart) || Number.isNaN(periodEnd) || periodEnd <= periodStart) {
    return failure(c, 400, "VALIDATION_ERROR", "Invalid rental period");
  }
  if (startsInThePast(body.period.startDate)) {
    return failure(c, 400, "VALIDATION_ERROR", PAST_START_MESSAGE);
  }

  const period = { startDate: body.period.startDate, endDate: body.period.endDate };
  if (await hasOverlappingRental(body.landId, period)) {
    return failure(
      c,
      409,
      "CONFLICT",
      "Land already has an overlapping approved/pending rental request",
    );
  }

  const record = await RentalRequest.create({
    id: `rr_${crypto.randomUUID()}`,
    landId: body.landId,
    tenantId: authUser.id,
    operation: "alquiler",
    period,
    intendedUse: body.intendedUse,
    notes: body.notes,
    status: initialStatus,
  });

  await createAuditEvent({
    actor: authUser,
    entity: "rental_request",
    action: "created",
    entityId: record.id,
    metadata: {
      landId: record.landId,
      period: record.period,
    },
  });

  await notifyRentalRequest("received", { land, tenantId: authUser.id, actorId: authUser.id });
  return success(c, record, 201);
});

rentalRequestRoutes.get("/rental-requests", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const role = c.req.query("role");

  // role=owner: requests received on the caller's own lands. Unblocks the
  // "Solicitudes recibidas" block of the "Ofrezco" home.
  if (role === "owner") {
    const ownerLands = await Land.find({ ownerId: authUser.id }).lean();
    const ownerLandIds = ownerLands.map((land) => land.id);

    if (ownerLandIds.length === 0) {
      return success(c, []);
    }

    const items = await RentalRequest.find({ landId: { $in: ownerLandIds } }).sort({ createdAt: -1 }).lean();
    return success(c, items);
  }

  const ownerLandIds = authUser.role === "admin"
    ? []
    : (await Land.find({ ownerId: authUser.id }).lean()).map((l) => l.id);

  const query = canListRentalRequests(authUser, ownerLandIds);
  const items = await RentalRequest.find(query).sort({ createdAt: -1 }).lean();

  return success(c, items);
});

rentalRequestRoutes.get("/rental-requests/:requestId", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const requestId = c.req.param("requestId");

  const record = await RentalRequest.findOne({ id: requestId }).lean();
  if (!record) {
    return failure(c, 404, "NOT_FOUND", "Rental request not found");
  }

  const land = await Land.findOne({ id: record.landId }).lean();

  if (!canReadRentalRequest(authUser, record, land ?? { ownerId: "" })) {
    return failure(c, 403, "FORBIDDEN", "Not allowed to access this rental request");
  }

  return success(c, record);
});

rentalRequestRoutes.patch("/rental-requests/:requestId/status", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const requestId = c.req.param("requestId");

  const current = await RentalRequest.findOne({ id: requestId }).lean();
  if (!current) {
    return failure(c, 404, "NOT_FOUND", "Rental request not found");
  }

  const land = await Land.findOne({ id: current.landId }).lean();
  if (!land) {
    return failure(c, 404, "NOT_FOUND", "Related land not found");
  }

  const parsed = await validateBody(c, UpdateRentalRequestStatusSchema);
  if (!parsed.success) return parsed.response;
  const nextStatus = parsed.data.status as RentalRequestStatus;
  const body = parsed.data;

  if (!canTransition(current.status, nextStatus)) {
    return failure(c, 409, "CONFLICT", `Invalid status transition ${current.status} -> ${nextStatus}`);
  }

  if (!canTransitionRentalRequest(authUser, current, land, nextStatus)) {
    if (nextStatus === "cancelled") {
      return failure(c, 403, "FORBIDDEN", "Not allowed to cancel this request");
    }
    return failure(c, 403, "FORBIDDEN", "Not allowed to apply this status change");
  }

  // Dos solicitudes pendientes pueden pisarse; al aprobar la segunda hay que
  // volver a comprobarlo, o el terreno queda alquilado dos veces.
  if (
    nextStatus === "approved" &&
    current.operation !== "venta" &&
    current.period?.startDate &&
    (await hasOverlappingRental(current.landId, current.period, current.id))
  ) {
    return failure(
      c,
      409,
      "CONFLICT",
      "Land already has an overlapping approved/pending rental request",
    );
  }

  if (nextStatus === "cancelled") {
    try {
      if (!(await cancelRentalRequest(getStripeClient(), requestId))) {
        return failure(c, 409, "CONFLICT", "La solicitud cambió y ya no se puede cancelar");
      }
    } catch (error) {
      if (error instanceof PaymentInProgressError) {
        return failure(c, 409, "CONFLICT", error.message);
      }
      console.error("[rental-requests] No se pudo cerrar el pago abierto:", error);
      return failure(
        c,
        503,
        "INTERNAL_ERROR",
        "No pudimos cerrar el pago abierto y la solicitud sigue igual. Inténtalo de nuevo.",
      );
    }
  } else {
    await RentalRequest.updateOne(
      { id: requestId },
      { status: nextStatus, updatedAt: new Date() },
    );
  }

  await createAuditEvent({
    actor: authUser,
    entity: "rental_request",
    action:
      nextStatus === "approved"
        ? "approved"
        : nextStatus === "rejected"
          ? "rejected"
          : nextStatus === "cancelled"
            ? "cancelled"
            : "status_changed",
    entityId: current.id,
    metadata: {
      from: current.status,
      to: nextStatus,
      reason: body?.reason,
    },
  });

  await notifyRentalRequest(nextStatus, { land, tenantId: current.tenantId, actorId: authUser.id });

  const updated = await RentalRequest.findOne({ id: requestId }).lean();
  return success(c, updated);
});

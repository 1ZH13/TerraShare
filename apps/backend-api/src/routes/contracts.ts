import { Hono } from "hono";
import PDFDocument from "pdfkit";
import { CreateContractSchema, UpdateContractStatusSchema } from "@terrashare/shared";

import { failure, success } from "../lib/api-response";
import { validateBody } from "../lib/validate";
import {
  canCreateContract,
  canMutateContract,
  canReadContract,
} from "../lib/auth-helpers";
import { requireAdmin, requireAuth } from "../middleware/require-auth";
import { createAuditEvent } from "../store/audit";
import { Contract, AuditEvent, RentalRequest, Land, User } from "../db/schemas";
import type { ContractStatus } from "../db/schemas";
import type { AppEnv } from "../types";

export const contractRoutes = new Hono<AppEnv>();

/** Un contrato completado o cancelado es definitivo. */
const allowedTransitions: Record<ContractStatus, ContractStatus[]> = {
  draft: ["active", "cancelled"],
  active: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

contractRoutes.post("/contracts", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const parsed = await validateBody(c, CreateContractSchema);
  if (!parsed.success) return parsed.response;
  const body = parsed.data;

  const request = await RentalRequest.findOne({ id: body.rentalRequestId }).lean();
  if (!request) {
    return failure(c, 404, "NOT_FOUND", "Rental request not found");
  }

  const land = await Land.findOne({ id: request.landId }).lean();
  if (!land) {
    return failure(c, 404, "NOT_FOUND", "Related land not found");
  }

  if (!canCreateContract(authUser, land)) {
    return failure(c, 403, "FORBIDDEN", "Only owner or admin can create contracts");
  }

  const contract = await Contract.create({
    id: `contract_${crypto.randomUUID()}`,
    rentalRequestId: request.id,
    ownerId: land.ownerId,
    tenantId: request.tenantId,
    terms: {
      summary: body.terms.summary,
      signedAt: body.terms.signedAt,
      startsAt: body.terms.startsAt,
      endsAt: body.terms.endsAt,
    },
    status: "draft",
  });

  await createAuditEvent({
    actor: authUser,
    entity: "contract",
    action: "created",
    entityId: contract.id,
    metadata: {
      rentalRequestId: contract.rentalRequestId,
    },
  });

  return success(c, contract, 201);
});

contractRoutes.get("/contracts", requireAuth, async (c) => {
  const authUser = c.get("authUser");

  const query = authUser.role === "admin"
    ? {}
    : { $or: [{ ownerId: authUser.id }, { tenantId: authUser.id }] };

  const contracts = await Contract.find(query).sort({ createdAt: -1 }).lean();
  return success(c, contracts);
});

contractRoutes.get("/contracts/:contractId", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const contractId = c.req.param("contractId");

  const contract = await Contract.findOne({ id: contractId }).lean();
  if (!contract) {
    return failure(c, 404, "NOT_FOUND", "Contract not found");
  }

  if (!canReadContract(authUser, contract)) {
    return failure(c, 403, "FORBIDDEN", "Not allowed to access this contract");
  }

  return success(c, contract);
});

contractRoutes.patch("/contracts/:contractId/status", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const contractId = c.req.param("contractId");

  const current = await Contract.findOne({ id: contractId }).lean();
  if (!current) {
    return failure(c, 404, "NOT_FOUND", "Contract not found");
  }

  if (!canMutateContract(authUser, current)) {
    return failure(c, 403, "FORBIDDEN", "Only owner or admin can update contract status");
  }

  const parsed = await validateBody(c, UpdateContractStatusSchema);
  if (!parsed.success) return parsed.response;
  const status = parsed.data.status;
  const body = parsed.data;

  if (!allowedTransitions[current.status].includes(status)) {
    return failure(c, 409, "CONFLICT", `Invalid status transition ${current.status} -> ${status}`);
  }

  await Contract.updateOne(
    { id: contractId },
    { status, updatedAt: new Date() },
  );

  await createAuditEvent({
    actor: authUser,
    entity: "contract",
    action: "status_changed",
    entityId: contractId,
    metadata: { from: current.status, to: status, reason: body?.reason },
  });

  const updated = await Contract.findOne({ id: contractId }).lean();
  return success(c, updated);
});

contractRoutes.post("/contracts/:contractId/sign", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const contractId = c.req.param("contractId");

  const current = await Contract.findOne({ id: contractId }).lean();
  if (!current) {
    return failure(c, 404, "NOT_FOUND", "Contract not found");
  }

  if (!canReadContract(authUser, current)) {
    return failure(c, 403, "FORBIDDEN", "Not allowed to sign this contract");
  }

  if (current.status !== "draft") {
    return failure(c, 400, "INVALID_TRANSITION", `Cannot sign contract in '${current.status}' status`);
  }

  await Contract.updateOne(
    { id: contractId },
    {
      status: "active",
      "terms.signedAt": new Date().toISOString(),
      updatedAt: new Date(),
    },
  );

  await createAuditEvent({
    actor: authUser,
    entity: "contract",
    action: "signed",
    entityId: contractId,
    metadata: { from: current.status, to: "active" },
  });

  const updated = await Contract.findOne({ id: contractId }).lean();
  return success(c, updated);
});

contractRoutes.post("/contracts/:contractId/complete", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const contractId = c.req.param("contractId");

  const current = await Contract.findOne({ id: contractId }).lean();
  if (!current) {
    return failure(c, 404, "NOT_FOUND", "Contract not found");
  }

  if (!canMutateContract(authUser, current)) {
    return failure(c, 403, "FORBIDDEN", "Only owner or admin can complete this contract");
  }

  if (current.status !== "active") {
    return failure(c, 400, "INVALID_TRANSITION", `Cannot complete contract in '${current.status}' status`);
  }

  await Contract.updateOne(
    { id: contractId },
    { status: "completed", updatedAt: new Date() },
  );

  await createAuditEvent({
    actor: authUser,
    entity: "contract",
    action: "completed",
    entityId: contractId,
    metadata: { from: current.status, to: "completed" },
  });

  const updated = await Contract.findOne({ id: contractId }).lean();
  return success(c, updated);
});

contractRoutes.get("/audit-events", requireAuth, requireAdmin, async (c) => {
  const actorId = c.req.query("actorId");
  const entity = c.req.query("entity");
  const action = c.req.query("action");
  const entityIdQuery = c.req.query("entityId");

  const query: Record<string, any> = {};
  if (actorId) query.actorId = actorId;
  if (entity) query.entity = entity;
  if (action) query.action = action;
  if (entityIdQuery) query.entityId = entityIdQuery;

  const events = await AuditEvent.find(query).sort({ createdAt: -1 }).lean();
  return success(c, events);
});

contractRoutes.get("/audit-events/:eventId", requireAuth, requireAdmin, async (c) => {
  const eventId = c.req.param("eventId");

  const event = await AuditEvent.findOne({ id: eventId }).lean();
  if (!event) {
    return failure(c, 404, "NOT_FOUND", "Audit event not found");
  }

  return success(c, event);
});

// ─── PDF Export (HU-101) ──────────────────────────────────────────────

contractRoutes.get("/contracts/:id/pdf", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const contractId = c.req.param("id");

  const contract = await Contract.findOne({ id: contractId }).lean();
  if (!contract) {
    return failure(c, 404, "NOT_FOUND", "Contract not found");
  }

  if (!canReadContract(authUser, contract)) {
    return failure(c, 403, "FORBIDDEN", "You are not a party to this contract");
  }

  const request = await RentalRequest.findOne({ id: contract.rentalRequestId }).lean();
  const isSale = request?.operation === "venta";

  const doc = new PDFDocument({ size: "letter", margin: 50 });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  const pdfReady = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  doc.fontSize(20).text(`TerraShare - Contrato de ${isSale ? "Compraventa" : "Arrendamiento"}`, { align: "center" });
  doc.moveDown();
  doc.fontSize(12).text(`Contrato #: ${contract.id}`);
  doc.text(`Estado: ${contract.status}`);
  doc.moveDown();

  const owner = await User.findOne({ clerkUserId: contract.ownerId }).lean();
  const tenant = await User.findOne({ clerkUserId: contract.tenantId }).lean();

  doc.fontSize(14).text("Partes");
  doc.fontSize(12);
  doc.text(`Propietario: ${owner?.profile?.fullName ?? contract.ownerId}`);
  doc.text(`${isSale ? "Comprador" : "Arrendatario"}: ${tenant?.profile?.fullName ?? contract.tenantId}`);
  doc.moveDown();

  doc.fontSize(14).text("Terminos");
  doc.fontSize(12);
  if (contract.terms?.summary) doc.text(`Resumen: ${contract.terms.summary}`);
  if (contract.terms?.startsAt) doc.text(`Inicio: ${new Date(contract.terms.startsAt).toLocaleDateString("es-PA", { timeZone: "UTC" })}`);
  if (contract.terms?.endsAt) doc.text(`Fin: ${new Date(contract.terms.endsAt).toLocaleDateString("es-PA", { timeZone: "UTC" })}`);
  doc.moveDown();

  if (contract.status === "active" || contract.status === "completed") {
    doc.fontSize(14).text("Firma");
    doc.fontSize(12);
    // Firma única (PRD RN-06): no se puede afirmar que firmaron ambas partes.
    doc.text("Contrato firmado electronicamente en TerraShare.");
    if (contract.terms?.signedAt) {
      doc.text(`Fecha de firma: ${new Date(contract.terms.signedAt).toLocaleDateString("es-PA")}`);
    }
  }

  doc.moveDown(2);
  doc.fontSize(10).text("Generado por TerraShare", { align: "center" });

  doc.end();

  const pdfBuffer = await pdfReady;

  return new Response(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="contrato-${contract.id}.pdf"`,
    },
  });
});

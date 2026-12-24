import { Land, Payment, RentalRequest } from "../db/schemas";

/** Métricas de un dueño: terrenos publicados, solicitudes recibidas e ingresos. */
export async function buildOwnerAnalytics(ownerId: string) {
  const now = Date.now();
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);

  const [ownerLands, ownerRequests, payments] = await Promise.all([
    Land.find({ ownerId }).lean(),
    RentalRequest.find().lean(),
    Payment.find().lean(),
  ]);

  const activeOwnerLands = ownerLands.filter((l) => l.status === "active");
  const ownerLandIds = new Set(activeOwnerLands.map((l) => l.id));

  const filteredRequests = ownerRequests.filter((r) => ownerLandIds.has(r.landId));
  const recentRequests = filteredRequests.filter((r) => new Date(r.createdAt) >= thirtyDaysAgo);

  const pendingOwner = filteredRequests.filter((r) => r.status === "pending_owner").length;
  const approved = filteredRequests.filter((r) => r.status === "approved" || r.status === "pending_payment" || r.status === "paid").length;
  const rejected = filteredRequests.filter((r) => r.status === "rejected").length;
  const totalRequests = filteredRequests.length;

  const landsByCategory: Record<string, number> = {};
  for (const land of activeOwnerLands) {
    for (const use of land.allowedUses) {
      landsByCategory[use] = (landsByCategory[use] || 0) + 1;
    }
  }

  let avgTimeToDecisionMs = 0;
  const decidedRequests = filteredRequests.filter(
    (r) => r.status !== "draft" && r.status !== "pending_owner" && r.status !== "pending_payment",
  );
  if (decidedRequests.length > 0) {
    let totalDecisionTime = 0;
    for (const req of decidedRequests) {
      const created = new Date(req.createdAt).getTime();
      const updated = new Date(req.updatedAt).getTime();
      totalDecisionTime += updated - created;
    }
    avgTimeToDecisionMs = totalDecisionTime / decidedRequests.length;
  }

  const approvedRequestIds = new Set(
    filteredRequests
      .filter((r) => r.status === "paid" || r.status === "approved" || r.status === "pending_payment")
      .map((r) => r.id),
  );
  const totalRevenue = payments
    .filter((p) => p.status === "paid" && approvedRequestIds.has(p.rentalRequestId))
    .reduce((sum, p) => sum + p.amount, 0);

  return {
    totalLands: activeOwnerLands.length,
    totalRequests,
    pendingOwner,
    approved,
    rejected,
    requestsLast30Days: recentRequests.length,
    requestsLast7Days: recentRequests.filter((r) => new Date(r.createdAt) >= sevenDaysAgo).length,
    avgTimeToDecisionHours: avgTimeToDecisionMs > 0 ? Math.round(avgTimeToDecisionMs / (1000 * 60 * 60) * 10) / 10 : 0,
    requestApprovalRate: totalRequests > 0 ? Math.round((approved / totalRequests) * 100 * 10) / 10 : 0,
    totalRevenue,
    landsByCategory,
  };
}

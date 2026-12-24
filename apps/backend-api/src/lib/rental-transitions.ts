import type { RentalRequestStatus } from "../db/schemas";

const allowedTransitions: Record<RentalRequestStatus, RentalRequestStatus[]> = {
  draft: ["pending_owner", "cancelled"],
  pending_owner: ["approved", "rejected", "cancelled"],
  approved: ["pending_payment", "cancelled"],
  rejected: [],
  cancelled: [],
  pending_payment: ["paid", "cancelled"],
  paid: [],
};

/** ¿Puede una solicitud pasar de un estado a otro? Los permisos se miran aparte. */
export function canTransition(from: RentalRequestStatus, to: RentalRequestStatus) {
  return allowedTransitions[from].includes(to);
}

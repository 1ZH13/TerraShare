import type { ContractDto, ContractStatus } from "@terrashare/shared";

/** Aspecto de cada estado y su posición en el recorrido del contrato. */
export const contractStatusConfig: Record<
  ContractStatus,
  { label: string; color: string; bg: string; step: number }
> = {
  draft: { label: "Pendiente de firma", color: "#997a00", bg: "rgba(200, 170, 0, 0.15)", step: 1 },
  active: { label: "Activo", color: "var(--leaf-700)", bg: "rgba(11, 95, 55, 0.12)", step: 3 },
  completed: { label: "Completado", color: "var(--success, #059669)", bg: "rgba(11, 95, 55, 0.12)", step: 4 },
  cancelled: { label: "Cancelado", color: "var(--danger, #dc2626)", bg: "rgba(180, 40, 40, 0.12)", step: 0 },
};

export type ContractAction = "sign" | "complete";

type ContractParties = Pick<ContractDto, "status" | "ownerId" | "tenantId">;

/**
 * Siguiente paso que puede dar un usuario en un contrato, o `null` si no le
 * toca. Refleja las reglas del backend: firma única de cualquiera de las partes
 * y cierre solo por parte del propietario.
 */
export function nextContractAction(
  contract: ContractParties,
  userId: string | undefined,
): ContractAction | null {
  if (!userId) return null;
  const isOwner = userId === contract.ownerId;
  const isParty = isOwner || userId === contract.tenantId;

  if (contract.status === "draft" && isParty) return "sign";
  if (contract.status === "active" && isOwner) return "complete";
  return null;
}

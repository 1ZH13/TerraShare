import { describe, expect, it } from "bun:test";

import { nextContractAction } from "./contract-status";

const contract = (status: "draft" | "active" | "completed" | "cancelled") => ({
  status,
  ownerId: "owner",
  tenantId: "tenant",
});

describe("nextContractAction", () => {
  it("cualquiera de las partes puede firmar un borrador", () => {
    expect(nextContractAction(contract("draft"), "owner")).toBe("sign");
    expect(nextContractAction(contract("draft"), "tenant")).toBe("sign");
  });

  it("solo el propietario completa un contrato activo", () => {
    expect(nextContractAction(contract("active"), "owner")).toBe("complete");
    expect(nextContractAction(contract("active"), "tenant")).toBeNull();
  });

  it("un contrato terminado no admite más pasos", () => {
    expect(nextContractAction(contract("completed"), "owner")).toBeNull();
    expect(nextContractAction(contract("cancelled"), "owner")).toBeNull();
  });

  it("quien no es parte, o no tiene sesión, no puede hacer nada", () => {
    expect(nextContractAction(contract("draft"), "otro")).toBeNull();
    expect(nextContractAction(contract("draft"), undefined)).toBeNull();
  });
});

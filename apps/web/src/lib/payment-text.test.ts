import { describe, expect, it } from "bun:test";

import { paidMessage } from "./payment-text";

describe("paidMessage", () => {
  it("habla de compra en una venta, no de alquiler", () => {
    expect(paidMessage("venta")).toContain("compra");
    expect(paidMessage("venta")).not.toContain("alquiler");
  });

  it("habla de alquiler en un alquiler", () => {
    expect(paidMessage("alquiler")).toContain("alquiler");
  });

  it("sin saber la operación no afirma ninguna de las dos", () => {
    expect(paidMessage(undefined)).not.toMatch(/alquiler|compra/);
  });
});

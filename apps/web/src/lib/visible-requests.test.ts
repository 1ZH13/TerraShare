import { describe, expect, it } from "bun:test";

import { visibleRequests } from "./visible-requests";

const make = (n: number, status: string, prefix = status) =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}-${i}`, status }));
const isPending = (r: { status: string }) => r.status === "pending";
const ids = (list: { id: string }[]) => list.map((r) => r.id);

describe("visibleRequests", () => {
  it("muestra todas las que esperan respuesta, aunque sean más de seis", () => {
    const shown = visibleRequests([...make(3, "paid"), ...make(8, "pending")], isPending, new Set());
    expect(ids(shown)).toEqual(ids(make(8, "pending")));
  });

  it("completa hasta seis con las demás", () => {
    const shown = visibleRequests([...make(9, "paid"), ...make(2, "pending")], isPending, new Set());
    expect(ids(shown)).toEqual(["pending-0", "pending-1", "paid-0", "paid-1", "paid-2", "paid-3"]);
  });

  it("la recién respondida sigue visible y en su sitio", () => {
    const list = make(8, "pending").map((r, i) => (i === 3 ? { ...r, status: "approved" } : r));
    const shown = visibleRequests(list, isPending, new Set(["pending-3"]));
    expect(shown[3]).toEqual({ id: "pending-3", status: "approved" });
    expect(shown).toHaveLength(8);
  });
});

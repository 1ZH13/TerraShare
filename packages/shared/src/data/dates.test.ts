import { describe, expect, it } from "bun:test";
import { startsInThePast, todayInPanama } from "./dates";

describe("fechas de Panamá", () => {
  // 02:00 del 25 en UTC son las 21:00 del 24 en Panamá.
  const night = new Date("2026-12-25T02:00:00Z");

  it("de noche, hoy sigue siendo el día de Panamá", () => {
    expect(todayInPanama(night)).toBe("2026-12-24");
    expect(todayInPanama(new Date("2026-12-25T05:00:00Z"))).toBe("2026-12-25");
  });

  it("admite empezar hoy y rechaza ayer", () => {
    expect(startsInThePast("2026-12-24", night)).toBe(false);
    expect(startsInThePast("2026-12-24T00:00:00.000Z", night)).toBe(false);
    expect(startsInThePast("2026-12-23", night)).toBe(true);
    expect(startsInThePast("Dec 23, 2026", night)).toBe(true);
  });
});

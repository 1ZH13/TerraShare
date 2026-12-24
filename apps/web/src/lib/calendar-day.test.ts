import { afterAll, beforeAll, expect, it } from "bun:test";
import { formatCalendarDay } from "./calendar-day";

const previous = process.env.TZ;
beforeAll(() => { process.env.TZ = "America/Panama"; });
afterAll(() => {
  if (previous === undefined) delete process.env.TZ;
  else process.env.TZ = previous;
});

it("en Panamá, el 1 de enero no se muestra como diciembre", () => {
  const month = { month: "short", year: "numeric" } as const;
  expect(new Date("2030-01-01").toLocaleDateString("es-PA", month)).toContain("2029"); // el fallo
  expect(formatCalendarDay("2030-01-01", month)).toContain("ene");
  expect(formatCalendarDay("2030-01-01", month)).toContain("2030");
});

it("sin fecha válida muestra el texto alternativo", () => {
  expect(formatCalendarDay(undefined, {})).toBe("—");
  expect(formatCalendarDay("", {}, "Inmediata")).toBe("Inmediata");
});

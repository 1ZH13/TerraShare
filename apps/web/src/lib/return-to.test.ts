import { beforeEach, describe, expect, it, setSystemTime } from "bun:test";

import { rememberAction, rememberReturnTo, safeReturnTo, takeAction, takeReturnTo } from "./return-to";

const saved = new Map<string, string>();
globalThis.sessionStorage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value),
  removeItem: (key: string) => void saved.delete(key),
} as Storage;

describe("volver tras iniciar sesión", () => {
  beforeEach(() => {
    saved.clear();
    setSystemTime();
  });

  it("solo acepta rutas de esta web", () => {
    expect(safeReturnTo("/reserve/land_1?modo=venta")).toBe("/reserve/land_1?modo=venta");
    for (const bad of ["https://malo.example", "//malo.example", "/\\malo.example", "/\t/malo.example", "javascript:alert(1)", "", undefined, 3]) {
      expect(safeReturnTo(bad)).toBeUndefined();
    }
  });

  it("el destino guardado se usa una sola vez", () => {
    rememberReturnTo("/catalog?use=forestal");
    expect(takeReturnTo()).toBe("/catalog?use=forestal");
    expect(takeReturnTo()).toBeUndefined();
  });

  it("la acción se retoma una vez y solo en su terreno", () => {
    rememberAction("contact", "land_1");
    expect(takeAction("favorite")).toBeUndefined();
    expect(takeAction("contact", "land_2")).toBeUndefined();
    expect(takeAction("contact", "land_1")).toBe("land_1");
    expect(takeAction("contact", "land_1")).toBeUndefined();
  });

  it("la acción caduca a los 15 minutos", () => {
    rememberAction("favorite", "land_1");
    setSystemTime(Date.now() + 16 * 60 * 1000);
    expect(takeAction("favorite")).toBeUndefined();
  });
});

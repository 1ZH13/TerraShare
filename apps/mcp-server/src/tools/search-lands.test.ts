import { beforeEach, describe, expect, it } from "bun:test";

import mongoose from "@backend/db/mongoose";
import { searchLands } from "./search-lands";

describe("search_lands tool (HU-63)", () => {
  it("devuelve solo terrenos activos (excluye inactivos)", async () => {
    const res = await searchLands({});
    expect(res.items.length).toBe(3);
    expect(res.items.some((l) => (l as { id: string }).id === "land_inactive")).toBe(false);
  });

  it("filtra por provincia", async () => {
    const res = await searchLands({ province: "Chiriqui" });
    expect(res.items.length).toBe(2);
    expect(res.items.every((l) => (l as { location: { province: string } }).location.province === "Chiriqui")).toBe(true);
  });

  it("filtra por uso permitido", async () => {
    const res = await searchLands({ use: "forestal" });
    expect(res.items.length).toBe(1);
    expect((res.items[0] as { id: string }).id).toBe("land_c");
  });

  it("filtra por operación (venta)", async () => {
    const res = await searchLands({ operation: "venta" });
    expect(res.items.length).toBe(1);
    expect((res.items[0] as { id: string }).id).toBe("land_b");
  });

  it("filtra por rango de precio mensual", async () => {
    // land_b cuesta 800, pero solo se vende: no tiene una renta que comparar.
    const res = await searchLands({ priceMin: 200, priceMax: 1000 });
    expect(res.items.length).toBe(1);
    expect((res.items[0] as { id: string }).id).toBe("land_a");
  });

  it("busca por texto en el título", async () => {
    const res = await searchLands({ q: "forestal" });
    expect(res.items.length).toBe(1);
    expect((res.items[0] as { id: string }).id).toBe("land_c");
  });

  it("ordena por precio ascendente", async () => {
    const res = await searchLands({ sort: "price", order: "asc" });
    const prices = res.items.map((l) => (l as { priceRule: { pricePerMonth: number } }).priceRule.pricePerMonth);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it("pagina los resultados", async () => {
    const res = await searchLands({ pageSize: 2, page: 1 });
    expect(res.items.length).toBe(2);
    expect(res.pagination.totalItems).toBe(3);
    expect(res.pagination.totalPages).toBe(2);
  });

  it("no expone campos internos de Mongo (_id, __v)", async () => {
    const res = await searchLands({});
    expect(res.items.every((l) => !("_id" in l) && !("__v" in l))).toBe(true);
  });
});

describe("search_lands: mismas reglas que el catálogo", () => {
  beforeEach(async () => {
    const base = { ownerId: "user_seed", area: 5, allowedUses: ["mixto"], status: "active", availability: {}, createdAt: new Date() };
    await mongoose.connection.db!.collection("lands").insertMany([
      { ...base, id: "land_ambas", title: "Lote céntrico", operation: "ambas", location: { province: "Coclé", district: "Natá" }, priceRule: { currency: "USD", pricePerMonth: 450 }, salePrice: 50000 },
      { ...base, id: "land_venta", title: "Lote en venta", operation: "venta", location: { province: "Herrera", district: "Chitré" }, priceRule: { currency: "USD", pricePerMonth: 0 }, salePrice: 20000 },
      { ...base, id: "land_borrado", title: "Lote retirado", operation: "alquiler", location: { province: "Herrera", district: "Ocú" }, priceRule: { currency: "USD", pricePerMonth: 100 }, deletedAt: new Date() },
      { ...base, id: "land_temporada", title: "Lote de temporada", operation: "alquiler", location: { province: "Los Santos", district: "Guararé" }, priceRule: { currency: "USD", pricePerMonth: 2000 }, availability: { availableFrom: "2027-03-01" } },
    ]);
  });

  const ids = async (filters: Record<string, unknown>) =>
    (await searchLands(filters)).items.map((l) => (l as { id: string }).id).sort();

  it("la provincia y el distrito no distinguen tildes ni mayúsculas", async () => {
    expect(await ids({ province: "cocle" })).toEqual(["land_ambas", "land_c"]);
    expect(await ids({ district: "NATA" })).toEqual(["land_ambas"]);
  });

  it("«ambas» aparece al buscar alquiler y al buscar venta", async () => {
    expect(await ids({ operation: "alquiler" })).toContain("land_ambas");
    expect(await ids({ operation: "venta" })).toEqual(["land_ambas", "land_b", "land_venta"]);
  });

  it("filtra por área y rechaza un rango imposible", async () => {
    await mongoose.connection.db!.collection("lands").updateOne({ id: "land_ambas" }, { $set: { area: 7777 } });
    expect(await ids({ areaMin: 7777, areaMax: 7777 })).toEqual(["land_ambas"]);
    expect(await ids({ areaMax: 7776 })).not.toContain("land_ambas");
    await expect(searchLands({ areaMin: 60, areaMax: 20 })).rejects.toThrow("El área mínima no puede superar la máxima.");
    await expect(searchLands({ areaMin: -1 })).rejects.toThrow();
  });

  it("un terreno solo en venta no aparece al filtrar por renta", async () => {
    expect(await ids({ priceMax: 500 })).toEqual(["land_a", "land_ambas"]);
  });

  it("el texto libre también busca en provincia y distrito, sin tildes", async () => {
    expect(await ids({ q: "chitre" })).toEqual(["land_venta"]);
    expect(await ids({ q: "herrera" })).toEqual(["land_venta"]);
    expect(await ids({ q: "centrico" })).toEqual(["land_ambas"]);
  });

  it("no devuelve terrenos borrados", async () => {
    expect(await ids({})).not.toContain("land_borrado");
  });

  it("filtra por disponibilidad", async () => {
    expect(await ids({ availableFrom: "2027-01-01" })).not.toContain("land_temporada");
    expect(await ids({ availableFrom: "2027-04-01" })).toContain("land_temporada");
  });
});

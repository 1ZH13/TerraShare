import { describe, expect, it } from "bun:test";

import { mergeLandUpdate } from "./land-update";

const current = { location: { province: "Chiriquí", district: "Boquete", lat: 8.78, lng: -82.43 } };

describe("mergeLandUpdate — punto en el mapa", () => {
  it("lo conserva si la edición no muda el terreno", () => {
    const patch = { location: { addressLine: "Junto al río" } as object };
    expect(mergeLandUpdate(current, patch).location).toMatchObject({ lat: 8.78, lng: -82.43 });
  });

  it("lo descarta al cambiar de distrito sin indicar uno nuevo", () => {
    expect(mergeLandUpdate(current, { location: { district: "David" } }).location).toEqual({
      province: "Chiriquí",
      district: "David",
    });
  });

  it("usa el nuevo si llega con el cambio", () => {
    const location = { district: "David", lat: 8.43, lng: -82.43 };
    expect(mergeLandUpdate(current, { location }).location).toMatchObject(location);
  });
});

import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  PANAMA_DISTRICTS,
  PANAMA_DISTRICT_CENTERS,
  PANAMA_TERRITORIES,
  districtCenter,
  pointNear,
  type PanamaTerritory,
} from "@terrashare/shared";

import { getLandPosition } from "./land-position";

type Ring = [number, number][];
type Geometry = { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };

const polygonsOf = (g: Geometry): Ring[][] => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

const shapes = JSON.parse(
  readFileSync(resolve(import.meta.dir, "../../public/panama-provinces.geojson"), "utf8"),
) as { features: { properties: { NOMBRE: string }; geometry: Geometry }[] };

const inRing = (x: number, y: number, ring: Ring): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/** Cada isla o pedazo con su rectángulo, para no recorrer todos los vértices por cada punto. */
const pieces = shapes.features.flatMap((f) =>
  polygonsOf(f.geometry).map(([outer, ...holes]) => {
    let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of outer) {
      west = Math.min(west, x);
      east = Math.max(east, x);
      south = Math.min(south, y);
      north = Math.max(north, y);
    }
    return { name: f.properties.NOMBRE, outer, holes, west, south, east, north };
  }),
);

const shapeAt = (lat: number, lng: number): string | undefined =>
  pieces.find(
    (p) =>
      lng >= p.west && lng <= p.east && lat >= p.south && lat <= p.north &&
      inRing(lng, lat, p.outer) && !p.holes.some((h) => inRing(lng, lat, h)),
  )?.name;

/** Los límites del INEC aún no separan la comarca naso de Bocas del Toro. */
const SHAPE_OF: Partial<Record<PanamaTerritory, string>> = { "Naso Tjër Di": "Bocas del Toro" };

describe("siluetas de provincia", () => {
  it("hay una por territorio, con su mismo nombre", () => {
    const expected = PANAMA_TERRITORIES.filter((t) => !SHAPE_OF[t]);
    expect(shapes.features.map((f) => f.properties.NOMBRE).sort()).toEqual([...expected].sort());
  });

  it("los límites entre provincias caen donde deben", () => {
    expect(shapeAt(8.2417, -80.5448)).toBe("Coclé"); // Aguadulce
    expect(shapeAt(8.421, -80.6511)).toBe("Coclé"); // Olá
    expect(shapeAt(8.32, -80.84)).toBe("Veraguas"); // Calobre
    expect(shapeAt(8.8803, -79.7833)).toBe("Panamá Oeste"); // La Chorrera
  });
});

describe("centros de distrito", () => {
  it("hay uno por cada distrito del desplegable", () => {
    for (const territory of PANAMA_TERRITORIES) {
      expect(Object.keys(PANAMA_DISTRICT_CENTERS[territory]).sort()).toEqual(
        [...PANAMA_DISTRICTS[territory]].sort(),
      );
    }
  });

  it("ellos y su alrededor caen en tierra y en su provincia", () => {
    const wrong: string[] = [];
    const extra: [PanamaTerritory, string][] = [
      ["Bocas del Toro", "Isla Colón"], ["Chiriquí", "Volcán"], ["Darién", "Yaviza"],
      ["Darién", "La Palma"], ["Darién", "Metetí"], ["Panamá", "Panamá Este"],
    ];
    const all = PANAMA_TERRITORIES.flatMap((t) =>
      PANAMA_DISTRICTS[t].map((d): [PanamaTerritory, string] => [t, d]),
    );
    for (const [province, district] of [...all, ...extra]) {
      const { center } = districtCenter({ province, district })!;
      const points = [center, ...Array.from({ length: 8 }, (_, i) => pointNear(center, i / 8, 1))];
      const bad = points.map(([a, b]) => shapeAt(a, b)).filter((s) => s !== (SHAPE_OF[province] ?? province));
      if (bad.length) wrong.push(`${province}/${district}: ${bad.map((s) => s ?? "mar").join(", ")}`);
    }
    expect(wrong).toEqual([]);
  });
});

describe("getLandPosition", () => {
  const location = { province: "Chiriquí", district: "Boquete" };

  it("usa el punto propio del terreno", () => {
    expect(getLandPosition({ id: "a", location: { ...location, lat: 8.7, lng: -82.4 } })).toEqual({
      position: [8.7, -82.4],
      precision: "exact",
    });
  });

  it("sin punto propio va al distrito, siempre al mismo sitio y sin tapar a otro", () => {
    const a = getLandPosition({ id: "a", location })!;
    expect(a.precision).toBe("district");
    expect(getLandPosition({ id: "a", location })).toEqual(a);
    expect(getLandPosition({ id: "b", location })!.position).not.toEqual(a.position);
  });

  it("con un distrito desconocido se queda en la provincia", () => {
    const land = { id: "a", location: { province: "cocle", district: "Otro sitio" } };
    expect(getLandPosition(land)!.precision).toBe("province");
  });

  it("sin provincia reconocible no se pinta", () => {
    expect(getLandPosition({ id: "a", location: { province: "fffff" } })).toBeNull();
  });
});

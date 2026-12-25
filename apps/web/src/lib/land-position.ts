import { approximatePosition, type LatLng } from "@terrashare/shared";

interface LandLike {
  id: string;
  location?: {
    province?: string | null;
    district?: string | null;
    lat?: number | null;
    lng?: number | null;
  } | null;
}

export interface LandPosition {
  position: LatLng;
  /** `exact`: punto propio del terreno. Lo demás se deduce de su distrito o provincia. */
  precision: "exact" | "district" | "province";
}

export function getLandPosition(land: LandLike): LandPosition | null {
  const { lat, lng } = land.location ?? {};
  if (typeof lat === "number" && typeof lng === "number") {
    return { position: [lat, lng], precision: "exact" };
  }
  return approximatePosition(land.location ?? {}, land.id) ?? null;
}

interface LocationLike {
  province?: string;
  district?: string;
  lat?: number;
  lng?: number;
}

/** Al mudar el terreno de provincia o distrito, el punto anterior ya no vale. */
function mergeLocation(current: LocationLike = {}, patch: LocationLike): LocationLike {
  const merged = { ...current, ...patch };
  const moved = merged.province !== current.province || merged.district !== current.district;
  if (moved && patch.lat === undefined && patch.lng === undefined) {
    delete merged.lat;
    delete merged.lng;
  }
  return merged;
}

interface LandLike {
  location?: LocationLike;
  availability?: object;
  priceRule?: { pricePerMonth: number };
  operation?: string;
}

/**
 * Combina una edición parcial con el terreno actual. `location` y `availability`
 * se fusionan campo a campo: reemplazarlas enteras borraba, p. ej., la provincia
 * al editar solo el distrito.
 */
export function mergeLandUpdate<P extends LandLike>(current: LandLike, patch: P): P {
  return {
    ...patch,
    ...(patch.location ? { location: mergeLocation(current.location, patch.location) } : {}),
    ...(patch.availability
      ? { availability: { ...current.availability, ...patch.availability } }
      : {}),
  };
}

/** Solo un terreno de pura venta puede quedarse sin renta mensual. */
export function lacksMonthlyPrice(land: LandLike): boolean {
  return (land.operation ?? "alquiler") !== "venta" && !((land.priceRule?.pricePerMonth ?? 0) > 0);
}

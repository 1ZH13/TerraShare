import { accentInsensitiveRegex } from "./text-search";

/**
 * Construye la query de Mongo con TODOS los filtros de catálogo (A-4): antes se
 * resolvían en JS sobre el resultado completo; ahora los resuelve la BD.
 */
export function buildLandQuery(params: {
  use?: string;
  province?: string;
  district?: string;
  operation?: string;
  priceMin?: number;
  priceMax?: number;
  areaMin?: number;
  areaMax?: number;
  availableFrom?: string;
  availableTo?: string;
  q?: string;
}): Record<string, unknown> {
  const query: Record<string, unknown> = { status: "active" };

  if (params.use) query.allowedUses = params.use;

  // ── Operación ──
  // Se resuelve como un conjunto de operaciones admisibles y se aplica UNA vez,
  // porque dos criterios distintos lo restringen: el filtro explícito de
  // operación y el de precio.
  const ALL_OPERATIONS = ["alquiler", "venta", "ambas"];
  let operations = ALL_OPERATIONS;

  // «ambas» satisface tanto a quien busca alquiler como a quien busca compra,
  // igual que en el catálogo y en el emparejador de búsquedas guardadas.
  if (params.operation && params.operation !== "todas") {
    operations = operations.filter((op) => op === params.operation || op === "ambas");
  }

  // Sin tildes también encuentra: filtrar por «Chiriqui» devolvía 0 y por
  // «Chiriquí» devolvía 3, así que quien escribe desde un móvil veía la
  // plataforma vacía.
  if (params.province) {
    query["location.province"] = accentInsensitiveRegex(params.province, { exact: true });
  }
  if (params.district) {
    query["location.district"] = accentInsensitiveRegex(params.district, { exact: true });
  }

  if (params.priceMin !== undefined || params.priceMax !== undefined) {
    const price: Record<string, number> = {};
    if (params.priceMin !== undefined) price.$gte = params.priceMin;
    if (params.priceMax !== undefined) price.$lte = params.priceMax;
    query["priceRule.pricePerMonth"] = price;
    // El precio filtra la RENTA, así que solo puede estrechar el conjunto a lo
    // que se alquila: un terreno de solo venta lleva `pricePerMonth: 0` y
    // colaba en cualquier tramo «hasta $X» (mismo fallo corregido en la
    // interfaz y en el emparejador). Si alguien pide «en venta»
    // *y* un máximo mensual, la intersección queda vacía — que es la respuesta
    // honesta: una venta no tiene renta con la que comparar.
    operations = operations.filter((op) => op !== "venta");
  }

  if (params.areaMin !== undefined || params.areaMax !== undefined) {
    query.area = {
      ...(params.areaMin !== undefined ? { $gte: params.areaMin } : {}),
      ...(params.areaMax !== undefined ? { $lte: params.areaMax } : {}),
    };
  }

  if (operations.length !== ALL_OPERATIONS.length) {
    query.operation = { $in: operations };
  }

  const and: Record<string, unknown>[] = [];
  if (params.availableFrom) {
    and.push({
      $or: [
        { "availability.availableFrom": { $in: [null, undefined, ""] } },
        { "availability.availableFrom": { $lte: params.availableFrom } },
      ],
    });
  }
  if (params.availableTo) {
    and.push({
      $or: [
        { "availability.availableTo": { $in: [null, undefined, ""] } },
        { "availability.availableTo": { $gte: params.availableTo } },
      ],
    });
  }
  // Texto libre. Antes usaba `$text`, que solo cubre el índice de texto
  // (título + descripción) y empareja palabras completas con stemming. El
  // catálogo, que filtraba en el cliente, buscaba SUBCADENAS y también por
  // provincia y distrito: al mover el filtro al servidor, `$text` habría hecho
  // que escribir «Coclé» o «boque» no devolviera nada.
  //
  // El regex es insensible a mayúsculas Y a tildes: buscar «Cocle» devolvía 0
  // resultados mientras «Coclé» devolvía 3, y desde un teclado de móvil la
  // plataforma parecía vacía. No usa índice, así que a escala grande
  // habrá que pasar a un buscador de verdad — pero eso es un cambio de
  // producto, no una regresión silenciosa.
  if (params.q) {
    const rx = accentInsensitiveRegex(params.q);
    and.push({
      $or: [
        { title: rx },
        { description: rx },
        { "location.province": rx },
        { "location.district": rx },
      ],
    });
  }

  if (and.length > 0) query.$and = and;

  return query;
}

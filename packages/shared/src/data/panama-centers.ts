/**
 * Dónde cae en el mapa cada distrito de Panamá.
 *
 * Es la única fuente para situar un terreno que no trae punto propio (la web),
 * para sembrar los de ejemplo (el backend) y para reparar los ya guardados (la
 * migración 003). Las coordenadas son las de la cabecera o un poblado del
 * distrito, no su centro geométrico: el centro de un distrito costero o con
 * islas puede quedar en el agua.
 *
 * Fuente: Wikidata (CC0).
 */
import { canonicalTerritory, foldName, type PanamaTerritory } from "./panama";

export type LatLng = [lat: number, lng: number];

/** Rectángulo que contiene todo el país; fuera de él una coordenada es un error. */
export const PANAMA_BOUNDS = { minLat: 7, maxLat: 9.8, minLng: -83.1, maxLng: -77.1 } as const;

/** Distritos de `PANAMA_DISTRICTS`, por territorio. */
export const PANAMA_DISTRICT_CENTERS: Record<PanamaTerritory, Record<string, LatLng>> = {
  "Bocas del Toro": {
    Almirante: [9.3, -82.41], "Bocas del Toro": [9.385, -82.2685],
    Changuinola: [9.43, -82.52], "Chiriquí Grande": [8.94, -82.13],
  },
  Chiriquí: {
    Alanje: [8.4, -82.54], Barú: [8.2833, -82.8621], Boquerón: [8.5, -82.56], Boquete: [8.78, -82.4328],
    Bugaba: [8.5167, -82.6167], David: [8.4333, -82.4333], Dolega: [8.56, -82.42], Gualaca: [8.53, -82.29],
    Remedios: [8.2385, -81.8364], Renacimiento: [8.82, -82.84], "San Félix": [8.2782, -81.8721],
    "San Lorenzo": [8.32, -82.1], "Tierras Altas": [8.772, -82.639], Tolé: [8.2434, -81.6719],
  },
  Coclé: {
    Aguadulce: [8.24, -80.55], Antón: [8.41, -80.26], "La Pintada": [8.6011, -80.4489],
    Natá: [8.33, -80.52], Olá: [8.421, -80.6511], Penonomé: [8.5186, -80.3553],
  },
  Colón: {
    Chagres: [9.2, -80.08], Colón: [9.3333, -79.88], Donoso: [9.13, -80.3],
    "Omar Torrijos Herrera": [8.8173, -80.5558], Portobelo: [9.535, -79.65], "Santa Isabel": [9.5, -79.3167],
  },
  Darién: { Chepigana: [8.4038, -78.1452], Pinogana: [8.1103, -77.7348], "Santa Fe": [8.657, -78.156] },
  Herrera: {
    Chitré: [7.9667, -80.4333], "Las Minas": [7.7993, -80.746], "Los Pozos": [7.8, -80.6333],
    Ocú: [7.94, -80.78], Parita: [7.996, -80.5189], Pesé: [7.9, -80.61], "Santa María": [8.1142, -80.6647],
  },
  "Los Santos": {
    Guararé: [7.82, -80.2805], "Las Tablas": [7.7667, -80.2833], "Los Santos": [7.93, -80.4143],
    Macaracas: [7.73, -80.54], Pedasí: [7.53, -80.04], Pocrí: [7.7, -80.15], Tonosí: [7.4, -80.44],
  },
  Panamá: {
    Balboa: [8.38, -78.9], Chepo: [9.17, -79.1], Chimán: [8.735, -78.61], Panamá: [9.02, -79.51],
    "San Miguelito": [9.05, -79.48], Taboga: [8.792, -79.562],
  },
  "Panamá Oeste": {
    Arraiján: [8.95, -79.66], Capira: [8.7576, -79.8773], Chame: [8.58, -79.89],
    "La Chorrera": [8.8803, -79.7833], "San Carlos": [8.5, -79.96],
  },
  Veraguas: {
    Atalaya: [8.05, -80.92], Calobre: [8.32, -80.84], Cañazas: [8.32, -81.21], "La Mesa": [8.1481, -81.1827],
    "Las Palmas": [8.1333, -81.45], Mariato: [7.7167, -80.95], Montijo: [7.9922, -81.0544],
    "Río de Jesús": [7.98, -81.15], "San Francisco": [8.2467, -80.9721], "Santa Fe": [8.5124, -81.0789],
    Santiago: [8.1, -80.9667], Soná: [8.0167, -81.3167],
  },
  "Emberá-Wounaan": { Cémaco: [8.4365, -77.6145], Sambú: [7.7823, -78.082] },
  "Guna Yala": { "Guna Yala": [9.5566, -79.0068] },
  "Naso Tjër Di": { "Naso Tjër Di": [9.2448, -82.7708] },
  "Ngäbe-Buglé": {
    Besikó: [8.5488, -82.05], Jirondai: [8.8194, -82.0121], Kankintú: [8.85, -81.82], Kusapín: [8.8896, -81.6846],
    Mironó: [8.3814, -81.828], Müna: [8.3729, -81.6684], "Nole Duima": [8.2982, -81.7962],
    Ñürüm: [8.4667, -81.504], "Santa Catalina o Calovébora": [8.7753, -81.3333],
  },
};

/** Poblados que no son distrito pero con los que ya hay terrenos guardados. */
const LOCALITY_CENTERS: Partial<Record<PanamaTerritory, Record<string, LatLng>>> = {
  "Bocas del Toro": { "Isla Colón": [9.385, -82.2685] },
  Chiriquí: { Volcán: [8.7806, -82.6443] },
  Darién: { Yaviza: [8.165, -77.68], "La Palma": [8.4038, -78.1452], Metetí: [8.4995, -77.9798] },
  Panamá: { "Panamá Este": [9.1393, -79.3948] },
};

/** Distrito que representa al territorio cuando el del terreno no se reconoce. */
const MAIN_DISTRICT: Record<PanamaTerritory, string> = {
  "Bocas del Toro": "Changuinola",
  Chiriquí: "David",
  Coclé: "Penonomé",
  Colón: "Colón",
  Darién: "Santa Fe",
  Herrera: "Chitré",
  "Los Santos": "Las Tablas",
  Panamá: "Panamá",
  "Panamá Oeste": "La Chorrera",
  Veraguas: "Santiago",
  "Emberá-Wounaan": "Cémaco",
  "Guna Yala": "Guna Yala",
  "Naso Tjër Di": "Naso Tjër Di",
  "Ngäbe-Buglé": "Mironó",
};

/** Radio (en grados, ~800 m) en el que se reparten los terrenos de un distrito. */
export const SPREAD_DEGREES = 0.0075;

interface Place {
  province?: string | null;
  district?: string | null;
}

/** Punto del distrito o, si no se reconoce, el del distrito principal del territorio. */
export const districtCenter = (place: Place): { center: LatLng; precision: "district" | "province" } | undefined => {
  const territory = canonicalTerritory(place.province);
  if (!territory) return undefined;
  const districts = PANAMA_DISTRICT_CENTERS[territory];
  const wanted = foldName(place.district ?? "");
  const found = Object.entries({ ...districts, ...LOCALITY_CENTERS[territory] }).find(
    ([name]) => foldName(name) === wanted,
  );
  return found
    ? { center: found[1], precision: "district" }
    : { center: districts[MAIN_DISTRICT[territory]], precision: "province" };
};

/** Punto a menos de `SPREAD_DEGREES` del centro; `u` y `v` van de 0 a 1. */
export const pointNear = ([lat, lng]: LatLng, u: number, v: number): LatLng => {
  const angle = u * 2 * Math.PI;
  const radius = Math.sqrt(v) * SPREAD_DEGREES;
  return [lat + radius * Math.sin(angle), lng + radius * Math.cos(angle)];
};

/** Fracción 0–1 estable para un texto (FNV-1a). */
const fraction = (text: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
};

/**
 * Posición aproximada de un terreno sin punto propio. Depende solo de su `key`
 * (el id): sale siempre igual y dos terrenos del mismo distrito no se tapan.
 */
export const approximatePosition = (
  place: Place,
  key: string,
): { position: LatLng; precision: "district" | "province" } | undefined => {
  const found = districtCenter(place);
  if (!found) return undefined;
  return {
    position: pointNear(found.center, fraction(`${key}:a`), fraction(`${key}:b`)),
    precision: found.precision,
  };
};

import { check, fail } from "k6";
import http from "k6/http";

import { escenarios, umbrales } from "./carga.js";

// Solo el entorno de QA de este equipo: una carga contra otra dirección podría
// tumbar un servicio real o gastar el límite de peticiones de alguien.
const API = __ENV.QA_API_URL || "http://127.0.0.1:3400/api/v1";
if (!/^http:\/\/(localhost|127\.0\.0\.1):3400\/api\/v1$/.test(API)) {
  throw new Error(`Carga rechazada: ${API} no es el entorno de QA de este equipo`);
}

export const options = {
  scenarios: escenarios(__ENV.CARGA),
  thresholds: umbrales(__ENV.CARGA),
  summaryTrendStats: ["med", "p(95)", "p(99)", "max"],
};

/** El puerto no basta: solo QA admite actuar como una persona sembrada. */
export function setup() {
  const quien = http.get(`${API}/admin/summary`, { headers: { "x-dev-user-id": "demo_admin" } });
  if (quien.status !== 200) fail("Lo que responde en el puerto 3400 no es QA. Levántalo con «bun run qa:up».");
  const { items } = http.get(`${API}/lands?pageSize=100`).json("data");
  return { ids: items.map((land) => land.id), provincias: [...new Set(items.map((land) => land.location.province))] };
}

const alAzar = (lista) => lista[Math.floor(Math.random() * lista.length)];

/** Reparto de una visita: sobre todo mirar el catálogo, a veces filtrar y abrir un terreno. */
export default function ({ ids, provincias }) {
  const dado = Math.random();
  let pagina;
  let ruta;
  if (dado < 0.4) [pagina, ruta] = ["catalogo", "/lands?page=1&pageSize=12"];
  else if (dado < 0.6) [pagina, ruta] = ["filtro", `/lands?province=${encodeURIComponent(alAzar(provincias))}&sort=price&order=asc&pageSize=12`];
  else if (dado < 0.7) [pagina, ruta] = ["opciones", "/lands/facets"];
  else [pagina, ruta] = ["detalle", `/lands/${alAzar(ids)}`];

  const res = http.get(`${API}${ruta}`, { tags: { name: pagina } });
  check(res, { "responde 200 con datos": (r) => r.status === 200 && r.json("ok") === true });
}

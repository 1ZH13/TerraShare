/** Cargas y umbrales. De dónde sale cada número: README.md de esta carpeta. */
const CARGAS = {
  humo: {
    segundos: 10,
    escenario: { executor: "constant-vus", vus: 1, duration: "10s" },
    umbrales: { mediana: 50, p95: 200, sinEnviar: 1 },
  },
  normal: {
    segundos: 40,
    escenario: { executor: "constant-arrival-rate", rate: 30, timeUnit: "1s", duration: "40s", preAllocatedVUs: 20, maxVUs: 60 },
    umbrales: { mediana: 50, p95: 500, sinEnviar: 60 },
  },
  pico: {
    segundos: 45,
    escenario: {
      executor: "ramping-arrival-rate", startRate: 30, timeUnit: "1s", preAllocatedVUs: 40, maxVUs: 150,
      stages: [{ target: 80, duration: "15s" }, { target: 80, duration: "20s" }, { target: 30, duration: "10s" }],
    },
    umbrales: { mediana: 100, p95: 1000, sinEnviar: 150 },
  },
};
const PAUSA = 5;

const elegidas = (nombre) => {
  if (!nombre) return Object.keys(CARGAS);
  if (!CARGAS[nombre]) throw new Error(`Carga desconocida: ${nombre}. Usa humo, normal o pico`);
  return [nombre];
};

/** Una detrás de otra: a la vez se estorbarían y no se sabría cuál falla. */
export function escenarios(nombre) {
  let inicio = 0;
  const salida = {};
  for (const n of elegidas(nombre)) {
    salida[n] = Object.assign({ startTime: `${inicio}s`, gracefulStop: `${PAUSA}s` }, CARGAS[n].escenario);
    inicio += CARGAS[n].segundos + PAUSA;
  }
  return salida;
}

export function umbrales(nombre) {
  const salida = { checks: ["rate>0.99"] };
  for (const n of elegidas(nombre)) {
    const { mediana, p95, sinEnviar } = CARGAS[n].umbrales;
    salida[`http_req_duration{scenario:${n}}`] = [`med<${mediana}`, `p(95)<${p95}`];
    salida[`http_req_failed{scenario:${n}}`] = ["rate<0.01"];
    salida[`dropped_iterations{scenario:${n}}`] = [`count<${sinEnviar}`];
  }
  return salida;
}

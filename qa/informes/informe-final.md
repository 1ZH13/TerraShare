# Informe final de QA

Ronda del 24 de diciembre de 2026, en local. Los flujos críticos de TerraShare (alquiler, permisos,
pagos y privacidad) tienen prueba automática y pasan, salvo escribir la contraseña y pagar con
tarjeta, que solo se cubren en parte. Se hallaron 17 defectos: 16 están corregidos y
queda abierto uno leve, el filtro por área. No se han probado un cobro real ni un entorno de producción.

## Resultados

Pasada completa desde `qa:reset`, con el entorno reconstruido:

| Herramienta | Qué comprueba | Resultado |
|---|---|---|
| Bun, paquete compartido | Reglas comunes | 21 de 21 |
| Bun, API | Rutas, permisos, pagos y límites | 562 de 562 |
| Bun, servidor MCP | Sus herramientas y permisos | 379 de 379 |
| Bun, web | Lógica de la interfaz | 53 de 53 |
| Playwright, API simulada | Pantallas, accesibilidad y sesión | 60 de 60 |
| Playwright, QA | Web, API y base reales | 8 de 8 |
| Postman | Todos los grupos de la API | 103 peticiones, 301 comprobaciones |
| Karate | Flujos de alquiler y permisos | 55 de 55 |
| Selenium y Screenplay | Recorridos en Edge | 8 de 8 |
| k6 | Catálogo con unos 5 000 terrenos | 3 cargas dentro de sus umbrales |

Los tipos de la API, la web y el servidor MCP también compilan sin errores.

Postman falló una comprobación de 301 al lanzarla a la vez que Karate: comparten dueño y Karate le
creó avisos justo antes de comprobar que no quedaba ninguno sin leer. Ejecutada sola pasó dos
veces seguidas. Las suites de QA se lanzan de una en una.

### Carga

| Carga | Mediana | p95 | Errores |
|---|---|---|---|
| Humo, 1 persona | 11 ms | 34 ms | 0 % |
| Normal, 30 peticiones por segundo | 6 ms | 23 ms | 0 % |
| Pico, 80 peticiones por segundo | 9 ms | 50 ms | 0 % |

Son medidas de este portátil y varían entre ejecuciones; [k6](../k6/README.md) explica los umbrales.

## Defectos

| Id | Defecto | Severidad | Estado | Prueba que evita que vuelva |
|---|---|---|---|---|
| DEF-01 | Con más de 6 solicitudes, el dueño no ve las nuevas | Alta | Corregido | `list-order.test.ts` |
| DEF-02 | Al eliminar la cuenta, sus terrenos siguen publicados y el teléfono, en memoria | Alta | Corregido | `privacy-flow.test.ts` |
| DEF-03 | Nadie recibe avisos de las solicitudes | Alta | Corregido | `rental-requests-rules.test.ts` |
| DEF-04 | El inicio ignora el modo «Ofrezco» elegido en el registro | Media | Corregido | ALQ-01 y PRF-01, `alquiler.spec.js` |
| DEF-05 | «Solicitar alquiler» no hace nada si se pulsa mientras carga la sesión | Baja | Corregido | `land-session.smoke.spec.js` |
| DEF-06 | Tras eliminar la cuenta se puede seguir entrando con ella | Media | Corregido | `account-deletion.test.ts`, PRI-05 |
| DEF-07 | La API acepta solicitudes con fechas pasadas | Media | Corregido | `rental-requests-rules.test.ts`, `dates.test.ts` |
| DEF-08 | El interesado no puede cancelar su solicitud desde la web | Media | Corregido | ALQ-06 |
| DEF-09 | Una solicitud cancelada se puede seguir pagando | Alta | Corregido | `rental-requests-cancel.test.ts` |
| DEF-10 | Los meses del alquiler se muestran adelantados | Media | Corregido | `calendar-day.test.ts`, ALQ-06 |
| DEF-11 | Se pueden pedir visitas para días pasados | Baja | Corregido | `visits.test.ts` |
| DEF-12 | Un error de analíticas no lleva identificador de petición | Baja | Corregido | `analytics.test.ts` |
| DEF-13 | Terrenos y favoritos ignoran el límite de peticiones configurado | Baja | Corregido | `rate-limit-config.test.ts` |
| DEF-14 | El administrador no puede bloquear a nadie desde el panel | Alta | Corregido | `admin-users.test.ts`, PER-07 |
| DEF-15 | Con 6 o más pendientes, la solicitud desaparece al responderla | Baja | Corregido | `visible-requests.test.ts`, ALQ-02 |
| DEF-16 | El catálogo se vuelve muy lento con miles de terrenos | Media | Corregido | `lands-filters.test.ts`, `qa:k6` |
| DEF-17 | Falta el filtro por área que pide el PRD | Baja | Abierto | Ninguna: falta la función |

El detalle y los pasos están en [defectos](../plan/defectos.md).

## Cobertura

La [matriz](../plan/matriz.md) recorre todos los requisitos del PRD y las 101 historias de usuario:
104 filas cubiertas, 16 parciales, 6 sin prueba, 2 sin implementar y 1 fuera de alcance. «Cubierta»
significa que hay una prueba del resultado principal, no de todas las combinaciones.

## Riesgos y lo que no se ha cubierto

| Riesgo | Por qué queda |
|---|---|
| Cobro con tarjeta | QA no lleva claves de Stripe; se probó a mano en modo de prueba. Nunca con dinero real |
| Contraseña, segundo factor y recuperación | Los gestiona Clerk; las pruebas entran con un pase de un solo uso |
| Borrado de cuentas en Clerk | Se prueba con un Clerk simulado |
| Búsqueda por texto y por distancia con muchos datos | Siguen recorriendo muchos terrenos y no se midieron con carga |
| Carga al escribir, pagar o iniciar sesión | k6 solo mide el catálogo y el detalle |
| Otros navegadores y móviles | Solo se usan Edge y Chromium de escritorio |
| Karate, Selenium y k6 | Se ejecutan en local; GitHub Actions no los lanza |
| Dependencias de Newman | Dos avisos sin versión corregida (`@faker-js/faker`, alto; `csv-parse`, medio). Solo se usa para probar en local y en CI |

Sin prueba automática: comparador de terrenos, historial de estados de una solicitud, chat ligado a
una solicitud, alertas de operación, idiomas y recuperación de contraseña.

## Criterios de salida

| Criterio | Cumple |
|---|---|
| Los casos de prioridad alta tienen prueba automática y pasan | En parte: SES-01 y PAG-01 son parciales |
| Ningún defecto crítico o alto abierto | Sí |
| Los defectos abiertos están anotados con su motivo | Sí |

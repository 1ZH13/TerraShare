# Informe final de QA

Ronda del 24 de diciembre de 2026, en local. Los flujos críticos de TerraShare (alquiler, permisos,
pagos y privacidad) tienen prueba automática y pasan, salvo escribir la contraseña, que solo se
cubre en parte. Se hallaron 28 defectos: 27 están corregidos y uno se descartó, porque la
web queda solo en español. No se han probado un cobro real ni un entorno de producción.

## Resultados

Pasada completa desde `qa:reset`, con el entorno reconstruido. El pago no se repitió con el último
cambio, que no lo toca:

| Herramienta | Qué comprueba | Resultado |
|---|---|---|
| Bun, paquete compartido | Reglas comunes | 21 de 21 |
| Bun, API | Rutas, permisos, pagos y límites | 585 de 585 |
| Bun, servidor MCP | Sus herramientas y permisos | 380 de 380 |
| Bun, web | Lógica de la interfaz | 60 de 60 |
| Playwright, API simulada | Pantallas, accesibilidad y sesión | 61 de 61 |
| Playwright, QA | Web, API y base reales | 15 de 15 |
| Postman | Todos los grupos de la API | 107 peticiones, 312 comprobaciones |
| Karate | Alquiler, permisos, filtro por área y visitantes | 69 de 69 |
| Selenium y Screenplay | Recorridos en Edge | 8 de 8 |
| Playwright, pago | Tarjeta aceptada, rechazada y con 3D Secure, en Stripe de prueba | 3 de 3, dos veces seguidas y otra al final |
| k6 | Catálogo con unos 5 000 terrenos | 3 cargas dentro de sus umbrales; ver abajo |

Los tipos de la API, la web y el servidor MCP también compilan sin errores.

La suite de Playwright con API simulada fallaba a ratos: cuatro pruebas abrían a la vez el servidor de
desarrollo recién arrancado y la página tardaba 20,6 s, más que su espera. Ahora un paso previo
aguarda a que la página cargue entera, y la web descarga solo el español de los textos de Clerk.
Cada prueba tarda ahora unos 12 s. No se usaron reintentos ni se amplió su espera.
Con los 8 GB del portátil casi llenos, una ejecución se cortó antes de empezar: conviene parar QA antes.

### Carga

| Carga | Mediana | p95 | Errores |
|---|---|---|---|
| Humo, 1 persona | 15 ms | 49 ms | 0 % |
| Normal, 30 peticiones por segundo | 12 ms | 69 ms | 0 % |
| Pico, 80 peticiones por segundo | 11 ms | 169 ms | 0 % |

k6 detectó un problema al abrir el catálogo a visitantes: ocultar los terrenos de cuentas bloqueadas
obligaba a leer todos los terrenos en cada visita, y el pico superó su umbral (p95 de 1,02 s). Ahora
se resuelve con el índice y volvió a pasar, medido a solas. Antes de ese cambio, el p95 del pico era de 16 ms.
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
| DEF-17 | Falta el filtro por área que pide el PRD | Baja | Corregido | `lands-filters.test.ts`, FIL-01 y FIL-02 |
| DEF-18 | El historial de la solicitud no guarda los cambios que hace el pago | Media | Corregido | `rental-request-history.test.ts` |
| DEF-19 | Cualquiera puede ligar un chat a la solicitud de otra persona | Media | Corregido | `chat-request.test.ts` |
| DEF-20 | Un visitante no puede añadir terrenos al comparador | Baja | Corregido | COM-01 |
| DEF-21 | La ficha del terreno se sale de la pantalla en móvil | Baja | Corregido | COM-01 |
| DEF-22 | Las alertas de operación no avisan a nadie | Media | Corregido | `alerts.test.ts`, ALE-01 |
| DEF-23 | No se puede cambiar de idioma | Baja | Descartado | Fuera de alcance |
| DEF-24 | El catálogo de la web exige iniciar sesión | Media | Corregido | INV-01 |
| DEF-25 | La API da a cualquiera el id de Clerk de los dueños | Media | Corregido | `lands-guest.test.ts`, INV-03 e INV-04 |
| DEF-26 | Los terrenos de una cuenta bloqueada siguen publicados | Media | Corregido | `lands-guest.test.ts` |
| DEF-27 | Al iniciar sesión se pierde la pantalla y la acción | Media | Corregido | INV-01 e INV-02 |
| DEF-28 | Botones del catálogo y la ficha que un lector de pantalla no distingue | Media | Corregido | INV-05 |

El detalle y los pasos están en [defectos](../plan/defectos.md).

## Cobertura

La [matriz](../plan/matriz.md) recorre todos los requisitos del PRD y las 101 historias de usuario:
115 filas cubiertas, 17 parciales, 1 sin prueba, 2 sin implementar y 1 fuera de alcance. «Cubierta»
significa que hay una prueba del resultado principal, no de todas las combinaciones.

## Riesgos y lo que no se ha cubierto

| Riesgo | Por qué queda |
|---|---|
| Cobro con dinero real | `qa:pago` usa Stripe en modo de prueba, y solo en local |
| Contraseña, segundo factor y recuperación | Los gestiona Clerk; las pruebas entran con un pase de un solo uso |
| Borrado de cuentas en Clerk | Se prueba con un Clerk simulado |
| Búsqueda por texto y por distancia con muchos datos | Siguen recorriendo muchos terrenos y no se midieron con carga |
| Carga al escribir, pagar o iniciar sesión | k6 solo mide el catálogo y el detalle |
| Otros navegadores y móviles | Solo se usan Edge y Chromium de escritorio |
| Karate, Selenium y k6 | Se ejecutan en local; GitHub Actions no los lanza |
| Alertas de operación | Llegan dentro de la aplicación: si la API o la base se caen, no pueden avisar |
| Fotos de terrenos sin publicar | Quien guardó la dirección de una foto puede abrirla aunque el terreno se retire |
| Dependencias de Newman | Dos avisos sin versión corregida (`@faker-js/faker`, alto; `csv-parse`, medio). Solo se usa para probar en local y en CI |
| Driver de MongoDB de las pruebas | Tres avisos (crítico, alto y medio) en la copia 7.5.0 que trae `mongodb-memory-server`. La aplicación usa versiones ya corregidas |

Sin prueba automática: la recuperación de contraseña, que gestiona Clerk.

## Criterios de salida

| Criterio | Cumple |
|---|---|
| Los casos de prioridad alta tienen prueba automática y pasan | En parte: SES-01 es parcial |
| Ningún defecto crítico o alto abierto | Sí |
| Los defectos abiertos están anotados con su motivo | No queda ninguno abierto |

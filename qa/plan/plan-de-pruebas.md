# Plan de pruebas

## Objetivo

Comprobar que una persona puede publicar un terreno, alquilarlo y pagarlo sin que nadie
vea ni cambie lo que no le corresponde.

## Alcance

| Dentro | Fuera por ahora |
|---|---|
| Alquiler: publicar, solicitar, aprobar, contrato | Servidor MCP más allá de sus pruebas propias |
| Permisos por rol y usuario bloqueado | Inicio de sesión de Clerk y pantalla de Stripe, que son de terceros |
| Pagos: estados, duplicados y reembolsos | Aplicación móvil nativa |
| Privacidad: teléfono, exportar y eliminar cuenta | Envío real de correos: no hay servicio conectado |

## Riesgos

| Riesgo | Impacto | Probabilidad | Cómo se cubre |
|---|---|---|---|
| Cobrar dos veces o perder un pago | Alto | Media | Pruebas de API de pagos, webhooks repetidos |
| Ver datos de otra persona | Alto | Media | Casos PER y PRI |
| Alquilar dos veces las mismas fechas | Alto | Media | ALQ-03 y ALQ-04 |
| No enterarse de una solicitud | Medio | Media | ALQ-01, ALQ-02 y ALQ-07 |
| Lentitud con muchos usuarios | Medio | Media | Carga con k6 sobre 5 000 terrenos |

## Entornos

| Entorno | Uso | Datos |
|---|---|---|
| Pruebas unitarias y de API | Cada cambio, en local y en GitHub | Base temporal en memoria |
| Web simulada (Playwright) | Cada cambio, en local y en GitHub | Respuestas simuladas |
| QA (`qa:up`) | Recorridos completos, Postman, Karate, Selenium y k6 | Fijos y repetibles |

## Niveles y herramientas

| Nivel | Herramienta | Estado |
|---|---|---|
| Unitarias y API | Bun | En uso |
| Navegador | Playwright | En uso |
| Colecciones de API | Postman y Newman | En uso |
| Contratos y flujos de API | Karate | En uso |
| Aceptación con Screenplay | Selenium y Serenity BDD | En uso |
| Carga | k6 | En uso |

## Criterios de entrada

- `qa:up` termina con todos los servicios sanos.
- Los tipos y las pruebas de API, MCP y web pasan.

## Criterios de salida

- Todos los casos de prioridad alta tienen prueba automática y pasan.
- No queda ningún defecto abierto de severidad crítica o alta.
- Los defectos medios y bajos abiertos están anotados con su motivo.

## Severidad y prioridad

| Severidad | Significado |
|---|---|
| Crítica | Pérdida de dinero o datos, o acceso a datos ajenos sin restricción |
| Alta | Un flujo principal no se puede completar, o se exponen datos personales |
| Media | El flujo se completa, pero con información incorrecta o un rodeo |
| Baja | Molestia sin consecuencias |

La prioridad de un caso (alta, media o baja) indica en qué orden se automatiza.

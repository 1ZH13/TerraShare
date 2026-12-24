# Matriz de trazabilidad

Requisito → caso → prueba. Los requisitos son los de [PRD](../../docs/PRD.md) y las
[historias de usuario](../../docs/historias-usuario/index.html).

- **Cubierto:** una prueba automática comprueba el resultado esperado.
- **Parcial:** se comprueba solo una parte; se indica cuál falta.
- **Pendiente:** no hay prueba automática.

Rutas: `api` es `apps/backend-api/src/routes`, `mw` es `apps/backend-api/src/middleware`,
`e2e` es `apps/web/tests/e2e` y `qa` es `apps/web/tests/qa`.
`karate` son los `.feature` de `qa/karate/src/test/resources` y `selenium`, los recorridos de
`qa/selenium/src/test/java/terrashare/objetivos`. «Postman 05» es ese grupo de la
[colección](../postman/terrashare.postman_collection.json).

| Requisito | Caso | Prueba | Estado |
|---|---|---|---|
| HU-09, HU-14, HU-17, SOL-01, SOL-03 | ALQ-01 | `qa/alquiler.spec.js`, `selenium/AlquilerTest` | Cubierto |
| HU-15, DASH-01 | ALQ-02 | `api/list-order.test.ts`, `selenium/AlquilerTest` | Cubierto |
| HU-18, RN-02, SOL-04 | ALQ-03 | `api/hardening.test.ts`, `karate/fechas` | Cubierto |
| HU-18, RN-02, SOL-04 | ALQ-04 | `api/hardening.test.ts`, `karate/fechas` | Cubierto |
| HU-14 | ALQ-05 | `api/rental-requests-rules.test.ts` | Cubierto |
| SOL-06 | ALQ-06 | `qa/cuenta.spec.js`, Postman 05, `karate/respuesta`, `selenium/AlquilerTest` | Cubierto |
| SOL-02 | ALQ-07 | `api/rental-requests-rules.test.ts`, `karate/respuesta`, `selenium/AlquilerTest` | Cubierto |
| HU-14 | ALQ-08 | `api/rental-requests-rules.test.ts`, Postman 05, `karate/fechas` | Cubierto |
| HU-20, HU-21, RN-06 | ALQ-09 | `api/contracts.test.ts`, Postman 07, `karate/flujo-completo`, `selenium/AlquilerTest` | Cubierto |
| SOL-06, HU-42 | ALQ-10 | `api/rental-requests-cancel.test.ts`, `karate/respuesta` | Cubierto con Stripe simulado |
| HU-01 | SES-01 | `selenium/AccesoTest` | Parcial: no se escribe la contraseña |
| HU-03, CAT-07 | PER-01 | `qa/roles.api.spec.js` | Cubierto |
| HU-03, HU-35 | PER-02 | `qa/roles.api.spec.js`, `karate/roles`, `selenium/AccesoTest` | Cubierto |
| AUTH-06, RN-04 | PER-03 | `qa/roles.api.spec.js`, `mw/dev-auth-roles.test.ts` | Cubierto |
| HU-16, HU-35 | PER-04 | `qa/roles.api.spec.js`, `api/authorization.test.ts`, `karate/roles` | Cubierto |
| HU-17, RN-03 | PER-05 | `api/authorization.test.ts`, `karate/roles` | Cubierto |
| HU-10, HU-12 | PER-06 | `api/authorization.test.ts`, `karate/roles` | Cubierto |
| HU-29, ADMIN-02 | PER-07 | `api/hardening.test.ts`, Postman 13, `selenium/AccesoTest` | Cubierto |
| HU-23, PAY-01, PAY-05 | PAG-01 | `api/payments.test.ts` | Parcial: el pago con tarjeta solo se ha probado a mano |
| HU-24, HU-42 | PAG-02 | `api/payments.test.ts`, Postman 06 | Cubierto |
| HU-42 | PAG-03 | `api/payments-open-intent.test.ts` | Cubierto |
| HU-43 | PAG-04 | `api/payments.test.ts` | Cubierto |
| HU-33 | PAG-05 | `api/payments.test.ts` | Cubierto |
| HU-43 | PAG-06 | `api/payments.test.ts` | Cubierto |
| HU-28, CHAT-03 | PRI-01 | `api/user-preferences.test.ts` | Cubierto |
| HU-57 | PRI-02 | `api/privacy-flow.test.ts` | Cubierto |
| HU-57 | PRI-03 | `api/privacy-flow.test.ts` | Cubierto |
| HU-08 | PRI-04 | `api/lands-visibility.test.ts` | Cubierto |
| HU-57 | PRI-05 | `api/account-deletion.test.ts`, `qa/cuenta.spec.js`, `e2e/account-deletion.authenticated.spec.js`, Postman 15 | Cubierto con Clerk simulado |
| HU-100 | VIS-01 | `api/visits.test.ts`, Postman 11 | Cubierto |
| HU-02 | PRF-01 | `qa/alquiler.spec.js` | Cubierto |
| HU-02, HU-60, DASH-05 | PRF-02 | `api/user-preferences.test.ts`, `e2e/preferences.authenticated.spec.js` | Cubierto |
| HU-40 | LIM-01 | `mw/rate-limit-config.test.ts` | Cubierto |

## Resumen

| Estado | Casos |
|---|---|
| Cubierto | 28 |
| Parcial | 4 |
| Pendiente | 0 |

El resto de historias de usuario tiene pruebas propias o no, pero aún no se ha
revisado: esta matriz solo responde por los flujos críticos.

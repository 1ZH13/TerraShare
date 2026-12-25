# Matriz de trazabilidad

Requisito → caso → prueba → resultado, con todos los requisitos del [PRD](../../docs/PRD.md)
y las [historias de usuario](../../docs/historias-usuario/index.html). Los resultados son los del
[informe final](../informes/informe-final.md).

| Estado | Filas | Significado |
|---|---|---|
| Cubierto | 116 | Una prueba automática comprueba el resultado esperado |
| Parcial | 16 | Se comprueba una parte; se indica cuál falta |
| Sin prueba | 1 | Existe en la aplicación, sin prueba automática |
| No implementado | 2 | La aplicación no lo tiene |
| Fuera de alcance | 1 | No aplica a este proyecto |

`bun run qa:matriz` comprueba que los enlaces existen y que no falta ningún requisito. «Postman 05»
es ese grupo de la [colección](../postman/terrashare.postman_collection.json).

## Flujos críticos

Cada caso está descrito en [casos de prueba](casos.md).

| Requisito | Caso | Prueba | Estado | Resultado |
|---|---|---|---|---|
| HU-09, HU-14, HU-17, SOL-01, SOL-03 | ALQ-01 | [qa/alquiler](../../apps/web/tests/qa/alquiler.spec.js), [selenium/AlquilerTest](../selenium/src/test/java/terrashare/objetivos/AlquilerTest.java) | Cubierto | Pasa |
| HU-15, DASH-01 | ALQ-02 | [api/list-order](../../apps/backend-api/src/routes/list-order.test.ts), [selenium/AlquilerTest](../selenium/src/test/java/terrashare/objetivos/AlquilerTest.java) | Cubierto | Pasa |
| HU-18, RN-02, SOL-04 | ALQ-03 | [api/hardening](../../apps/backend-api/src/routes/hardening.test.ts), [karate/fechas](../karate/src/test/resources/alquiler/fechas.feature) | Cubierto | Pasa |
| HU-18, RN-02, SOL-04 | ALQ-04 | [api/hardening](../../apps/backend-api/src/routes/hardening.test.ts), [karate/fechas](../karate/src/test/resources/alquiler/fechas.feature) | Cubierto | Pasa |
| HU-14 | ALQ-05 | [api/rental-requests-rules](../../apps/backend-api/src/routes/rental-requests-rules.test.ts) | Cubierto | Pasa |
| SOL-06 | ALQ-06 | [qa/cuenta](../../apps/web/tests/qa/cuenta.spec.js), Postman 05, [karate/respuesta](../karate/src/test/resources/alquiler/respuesta.feature), [selenium/AlquilerTest](../selenium/src/test/java/terrashare/objetivos/AlquilerTest.java) | Cubierto | Pasa |
| SOL-02 | ALQ-07 | [api/rental-requests-rules](../../apps/backend-api/src/routes/rental-requests-rules.test.ts), [karate/respuesta](../karate/src/test/resources/alquiler/respuesta.feature), [selenium/AlquilerTest](../selenium/src/test/java/terrashare/objetivos/AlquilerTest.java) | Cubierto | Pasa |
| HU-14 | ALQ-08 | [api/rental-requests-rules](../../apps/backend-api/src/routes/rental-requests-rules.test.ts), Postman 05, [karate/fechas](../karate/src/test/resources/alquiler/fechas.feature) | Cubierto | Pasa |
| HU-20, HU-21, RN-06 | ALQ-09 | [api/contracts](../../apps/backend-api/src/routes/contracts.test.ts), Postman 07, [karate/flujo-completo](../karate/src/test/resources/alquiler/flujo-completo.feature), [selenium/AlquilerTest](../selenium/src/test/java/terrashare/objetivos/AlquilerTest.java) | Cubierto | Pasa |
| SOL-06, HU-42 | ALQ-10 | [api/rental-requests-cancel](../../apps/backend-api/src/routes/rental-requests-cancel.test.ts), [karate/respuesta](../karate/src/test/resources/alquiler/respuesta.feature) | Cubierto con Stripe simulado | Pasa |
| CAT-05 | FIL-01 | [api/lands-filters](../../apps/backend-api/src/routes/lands-filters.test.ts), [lib/match-saved-searches](../../apps/backend-api/src/lib/match-saved-searches.test.ts), [mcp/search-lands](../../apps/mcp-server/src/tools/search-lands.test.ts), [karate/area](../karate/src/test/resources/catalogo/area.feature), [qa/catalogo](../../apps/web/tests/qa/catalogo.spec.js), Postman 03 | Cubierto | Pasa |
| CAT-05 | FIL-02 | [api/lands-filters](../../apps/backend-api/src/routes/lands-filters.test.ts), [karate/area](../karate/src/test/resources/catalogo/area.feature), [qa/catalogo](../../apps/web/tests/qa/catalogo.spec.js), Postman 03 | Cubierto | Pasa |
| HU-05, HU-08, HU-14 | INV-01 | [qa/visitante](../../apps/web/tests/qa/visitante.spec.js) | Cubierto | Pasa |
| HU-94, HU-99, HU-09 | INV-02 | [qa/visitante](../../apps/web/tests/qa/visitante.spec.js) | Cubierto | Pasa |
| HU-05, CAT-01 | INV-03 | [api/lands-guest](../../apps/backend-api/src/routes/lands-guest.test.ts), [karate/visitante](../karate/src/test/resources/catalogo/visitante.feature), Postman 03 | Cubierto | Pasa |
| HU-08, HU-96 | INV-04 | [api/lands-guest](../../apps/backend-api/src/routes/lands-guest.test.ts), [karate/visitante](../karate/src/test/resources/catalogo/visitante.feature), Postman 03 | Cubierto | Pasa |
| HU-01 | SES-01 | [selenium/AccesoTest](../selenium/src/test/java/terrashare/objetivos/AccesoTest.java) | Parcial: no se escribe la contraseña | Pasa |
| HU-03, CAT-07 | PER-01 | [qa/roles.api](../../apps/web/tests/qa/roles.api.spec.js) | Cubierto | Pasa |
| HU-03, HU-35 | PER-02 | [qa/roles.api](../../apps/web/tests/qa/roles.api.spec.js), [karate/roles](../karate/src/test/resources/permisos/roles.feature), [selenium/AccesoTest](../selenium/src/test/java/terrashare/objetivos/AccesoTest.java) | Cubierto | Pasa |
| AUTH-06, RN-04 | PER-03 | [qa/roles.api](../../apps/web/tests/qa/roles.api.spec.js), [mw/dev-auth-roles](../../apps/backend-api/src/middleware/dev-auth-roles.test.ts) | Cubierto | Pasa |
| HU-16, HU-35 | PER-04 | [qa/roles.api](../../apps/web/tests/qa/roles.api.spec.js), [api/authorization](../../apps/backend-api/src/routes/authorization.test.ts), [karate/roles](../karate/src/test/resources/permisos/roles.feature) | Cubierto | Pasa |
| HU-17, RN-03 | PER-05 | [api/authorization](../../apps/backend-api/src/routes/authorization.test.ts), [karate/roles](../karate/src/test/resources/permisos/roles.feature) | Cubierto | Pasa |
| HU-10, HU-12 | PER-06 | [api/authorization](../../apps/backend-api/src/routes/authorization.test.ts), [karate/roles](../karate/src/test/resources/permisos/roles.feature) | Cubierto | Pasa |
| HU-29, ADMIN-02 | PER-07 | [api/hardening](../../apps/backend-api/src/routes/hardening.test.ts), Postman 13, [selenium/AccesoTest](../selenium/src/test/java/terrashare/objetivos/AccesoTest.java) | Cubierto | Pasa |
| HU-23, PAY-01, PAY-05 | PAG-01 | [pago/tarjeta](../../apps/web/tests/pago/tarjeta.spec.js), [api/payments](../../apps/backend-api/src/routes/payments.test.ts) | Cubierto con Stripe en modo de prueba | Pasa |
| HU-23 | PAG-07 | [pago/tarjeta](../../apps/web/tests/pago/tarjeta.spec.js) | Cubierto con Stripe en modo de prueba | Pasa |
| HU-24 | PAG-08 | [pago/tarjeta](../../apps/web/tests/pago/tarjeta.spec.js) | Cubierto con Stripe en modo de prueba | Pasa |
| HU-24, HU-42 | PAG-02 | [pago/tarjeta](../../apps/web/tests/pago/tarjeta.spec.js), [api/payments](../../apps/backend-api/src/routes/payments.test.ts), Postman 06 | Cubierto | Pasa |
| HU-42 | PAG-03 | [api/payments-open-intent](../../apps/backend-api/src/routes/payments-open-intent.test.ts) | Cubierto | Pasa |
| HU-43 | PAG-04 | [pago/tarjeta](../../apps/web/tests/pago/tarjeta.spec.js), [api/payments](../../apps/backend-api/src/routes/payments.test.ts) | Cubierto | Pasa |
| HU-33 | PAG-05 | [api/payments](../../apps/backend-api/src/routes/payments.test.ts) | Cubierto | Pasa |
| HU-43 | PAG-06 | [api/payments](../../apps/backend-api/src/routes/payments.test.ts) | Cubierto | Pasa |
| HU-28, CHAT-03 | PRI-01 | [api/user-preferences](../../apps/backend-api/src/routes/user-preferences.test.ts) | Cubierto | Pasa |
| HU-57 | PRI-02 | [api/privacy-flow](../../apps/backend-api/src/routes/privacy-flow.test.ts) | Cubierto | Pasa |
| HU-57 | PRI-03 | [api/privacy-flow](../../apps/backend-api/src/routes/privacy-flow.test.ts) | Cubierto | Pasa |
| HU-08 | PRI-04 | [api/lands-visibility](../../apps/backend-api/src/routes/lands-visibility.test.ts) | Cubierto | Pasa |
| HU-57 | PRI-05 | [api/account-deletion](../../apps/backend-api/src/routes/account-deletion.test.ts), [qa/cuenta](../../apps/web/tests/qa/cuenta.spec.js), [e2e/account-deletion.authenticated](../../apps/web/tests/e2e/account-deletion.authenticated.spec.js), Postman 15 | Cubierto con Clerk simulado | Pasa |
| HU-100 | VIS-01 | [api/visits](../../apps/backend-api/src/routes/visits.test.ts), Postman 11 | Cubierto | Pasa |
| HU-02 | PRF-01 | [qa/alquiler](../../apps/web/tests/qa/alquiler.spec.js) | Cubierto | Pasa |
| HU-02, HU-60, DASH-05 | PRF-02 | [api/user-preferences](../../apps/backend-api/src/routes/user-preferences.test.ts), [e2e/preferences.authenticated](../../apps/web/tests/e2e/preferences.authenticated.spec.js) | Cubierto | Pasa |
| HU-40 | LIM-01 | [mw/rate-limit-config](../../apps/backend-api/src/middleware/rate-limit-config.test.ts) | Cubierto | Pasa |

## Resto de requisitos

Se han enlazado a las pruebas que ya existían; no tienen un caso escrito aparte.

### Cuenta y acceso

| Requisito | Prueba | Estado | Resultado |
|---|---|---|---|
| AUTH-01 | [e2e/auth-protected.smoke](../../apps/web/tests/e2e/auth-protected.smoke.spec.js) | Parcial: el alta la hace Clerk; se comprueba la pantalla | Pasa |
| AUTH-02 | [selenium/AccesoTest](../selenium/src/test/java/terrashare/objetivos/AccesoTest.java) | Parcial: no se escribe la contraseña | Pasa |
| AUTH-03 | [e2e/account-deletion.authenticated](../../apps/web/tests/e2e/account-deletion.authenticated.spec.js) | Parcial: solo el cierre tras eliminar la cuenta | Pasa |
| AUTH-04 | [mw/require-auth](../../apps/backend-api/src/middleware/require-auth.test.ts) | Cubierto | Pasa |
| AUTH-05 | [api/auth](../../apps/backend-api/src/routes/auth.test.ts), [api/auth-extra](../../apps/backend-api/src/routes/auth-extra.test.ts) | Parcial: teléfono y provincia; no el nombre | Pasa |
| HU-04 | [mw/dev-auth-roles](../../apps/backend-api/src/middleware/dev-auth-roles.test.ts) | Cubierto | Pasa |
| HU-37 | [api/admin-security](../../apps/backend-api/src/routes/admin-security.test.ts), [web/admin-mfa](../../apps/web/src/lib/admin-mfa.test.ts) | Parcial: el segundo factor lo pide Clerk | Pasa |
| HU-38 | — | Sin prueba: la recuperación es de Clerk | — |

### Catálogo

| Requisito | Prueba | Estado | Resultado |
|---|---|---|---|
| HU-05, CAT-01 | [api/lands-filters](../../apps/backend-api/src/routes/lands-filters.test.ts), [k6/catalogo](../k6/catalogo.js) | Cubierto | Pasa |
| HU-06, CAT-02, CAT-03, CAT-04 | [api/lands-filters](../../apps/backend-api/src/routes/lands-filters.test.ts), [web/catalog-filters](../../apps/web/src/lib/catalog-filters.test.ts) | Cubierto | Pasa |
| CAT-06 | [e2e/catalog-map.authenticated](../../apps/web/tests/e2e/catalog-map.authenticated.spec.js), [qa/catalogo](../../apps/web/tests/qa/catalogo.spec.js), [web/land-position](../../apps/web/src/lib/land-position.test.ts) | Cubierto | Pasa |
| CAT-08, HU-59 | [api/lands-filters](../../apps/backend-api/src/routes/lands-filters.test.ts), [lib/text-search](../../apps/backend-api/src/lib/text-search.test.ts) | Cubierto | Pasa |
| HU-07 | [api/lands-filters](../../apps/backend-api/src/routes/lands-filters.test.ts) | Cubierto | Pasa |
| HU-93 | [api/favorites](../../apps/backend-api/src/routes/favorites.test.ts), Postman 04 | Cubierto | Pasa |
| HU-98 | [qa/catalogo](../../apps/web/tests/qa/catalogo.spec.js) | Cubierto | Pasa |
| HU-99 | [api/saved-searches](../../apps/backend-api/src/routes/saved-searches.test.ts), [lib/match-saved-searches](../../apps/backend-api/src/lib/match-saved-searches.test.ts), Postman 04 | Cubierto | Pasa |

### Publicación

| Requisito | Prueba | Estado | Resultado |
|---|---|---|---|
| PUB-01 | [karate/flujo-completo](../karate/src/test/resources/alquiler/flujo-completo.feature), Postman 03 | Cubierto | Pasa |
| PUB-02 | [api/lands-extra](../../apps/backend-api/src/routes/lands-extra.test.ts) | Cubierto | Pasa |
| HU-11, PUB-03 | [api/lands-extra](../../apps/backend-api/src/routes/lands-extra.test.ts), Postman 03 | Cubierto | Pasa |
| HU-13, DASH-02 | [api/lands-extra](../../apps/backend-api/src/routes/lands-extra.test.ts), [api/lands-visibility](../../apps/backend-api/src/routes/lands-visibility.test.ts) | Cubierto | Pasa |
| PUB-04 | [api/validation](../../apps/backend-api/src/routes/validation.test.ts), [e2e/publish-land.authenticated](../../apps/web/tests/e2e/publish-land.authenticated.spec.js) | Cubierto | Pasa |
| PUB-05 | [api/lands](../../apps/backend-api/src/routes/lands.test.ts) | Cubierto | Pasa |
| PUB-06, HU-58 | [api/lands-photos](../../apps/backend-api/src/routes/lands-photos.test.ts) | Parcial: una foto por prueba; sin CDN ni miniaturas | Pasa |
| PUB-07 | [lib/payments-money](../../apps/backend-api/src/lib/payments-money.test.ts) | Parcial: el cobro en PAB; no publicar con esa moneda | Pasa |
| PUB-08, RN-01 | [api/lands-filters](../../apps/backend-api/src/routes/lands-filters.test.ts), [api/validation](../../apps/backend-api/src/routes/validation.test.ts) | Cubierto | Pasa |

### Solicitudes, chat y contratos

| Requisito | Prueba | Estado | Resultado |
|---|---|---|---|
| RN-05 | [api/rental-requests-extra](../../apps/backend-api/src/routes/rental-requests-extra.test.ts), [api/rental-requests-cancel](../../apps/backend-api/src/routes/rental-requests-cancel.test.ts), [api/hardening](../../apps/backend-api/src/routes/hardening.test.ts) | Cubierto | Pasa |
| SOL-05 | [api/rental-request-history](../../apps/backend-api/src/routes/rental-request-history.test.ts), [mcp/create-payment-session](../../apps/mcp-server/src/tools/create-payment-session.test.ts) | Cubierto | Pasa |
| CHAT-01, HU-26, HU-27 | [api/chat](../../apps/backend-api/src/routes/chat.test.ts), Postman 09 | Cubierto | Pasa |
| CHAT-02 | [api/chat-request](../../apps/backend-api/src/routes/chat-request.test.ts) | Parcial: la API lo cumple, pero la web solo abre el chat del terreno | Pasa |
| CHAT-04 | [api/chat](../../apps/backend-api/src/routes/chat.test.ts), Postman 09 | Cubierto | Pasa |
| DASH-03 | [api/chat](../../apps/backend-api/src/routes/chat.test.ts), [api/list-order](../../apps/backend-api/src/routes/list-order.test.ts) | Cubierto | Pasa |
| HU-19 | [api/contracts](../../apps/backend-api/src/routes/contracts.test.ts), Postman 07 | Cubierto | Pasa |
| HU-22 | [api/contracts](../../apps/backend-api/src/routes/contracts.test.ts), [api/lands](../../apps/backend-api/src/routes/lands.test.ts), Postman 13 | Cubierto | Pasa |
| HU-97 | [api/reviews](../../apps/backend-api/src/routes/reviews.test.ts), Postman 08 | Cubierto | Pasa |
| HU-101 | [api/contracts](../../apps/backend-api/src/routes/contracts.test.ts), Postman 07 | Cubierto | Pasa |

### Pagos

| Requisito | Prueba | Estado | Resultado |
|---|---|---|---|
| PAY-02 | [api/payments](../../apps/backend-api/src/routes/payments.test.ts), Postman 06 | Cubierto | Pasa |
| PAY-03 | [api/payments](../../apps/backend-api/src/routes/payments.test.ts), [lib/stripe-webhook](../../apps/backend-api/src/lib/stripe-webhook.test.ts), Postman 06 | Cubierto con avisos simulados | Pasa |
| PAY-04, HU-25, DASH-04 | [api/authorization](../../apps/backend-api/src/routes/authorization.test.ts) | Parcial: la API; no la pantalla | Pasa |
| RN-07 | [api/payments](../../apps/backend-api/src/routes/payments.test.ts), [api/payments-open-intent](../../apps/backend-api/src/routes/payments-open-intent.test.ts) | Cubierto | Pasa |
| HU-41 | [lib/payments-reconciliation](../../apps/backend-api/src/lib/payments-reconciliation.test.ts), [api/payments](../../apps/backend-api/src/routes/payments.test.ts) | Parcial: solo el modo de prueba de Stripe | Pasa |

### Administración

| Requisito | Prueba | Estado | Resultado |
|---|---|---|---|
| ADMIN-01 | [api/admin-users](../../apps/backend-api/src/routes/admin-users.test.ts), [selenium/AccesoTest](../selenium/src/test/java/terrashare/objetivos/AccesoTest.java) | Cubierto | Pasa |
| ADMIN-03 | [api/admin-lands](../../apps/backend-api/src/routes/admin-lands.test.ts) | Cubierto | Pasa |
| ADMIN-04, HU-30 | [api/lands-visibility](../../apps/backend-api/src/routes/lands-visibility.test.ts), [mcp/moderate-land](../../apps/mcp-server/src/tools/moderate-land.test.ts) | Parcial: desactivar solo se prueba en el servidor MCP | Pasa |
| ADMIN-05, HU-32 | [api/analytics](../../apps/backend-api/src/routes/analytics.test.ts), Postman 13, Postman 14 | Cubierto | Pasa |
| HU-31 | [api/leads](../../apps/backend-api/src/routes/leads.test.ts), Postman 12 | Cubierto | Pasa |
| HU-94, HU-95 | [api/reports](../../apps/backend-api/src/routes/reports.test.ts), Postman 08 | Cubierto | Pasa |
| HU-96 | [api/lands-guest](../../apps/backend-api/src/routes/lands-guest.test.ts), [api/public-owner](../../apps/backend-api/src/routes/public-owner.test.ts), Postman 02 | Cubierto | Pasa |

### Seguridad, operación y calidad

| Requisito | Prueba | Estado | Resultado |
|---|---|---|---|
| HU-34 | [api/validation](../../apps/backend-api/src/routes/validation.test.ts), [api/hardening](../../apps/backend-api/src/routes/hardening.test.ts) | Cubierto | Pasa |
| HU-36 | [config/security-check](../../apps/backend-api/src/config/security-check.test.ts), [lib/credentials-file](../../apps/backend-api/src/lib/credentials-file.test.ts) | Parcial: no se prueba la rotación | Pasa |
| HU-39 | [mw/cors](../../apps/backend-api/src/middleware/cors.test.ts), [mw/security-headers](../../apps/backend-api/src/middleware/security-headers.test.ts) | Cubierto | Pasa |
| HU-44 | [mw/logger](../../apps/backend-api/src/middleware/logger.test.ts) | Cubierto | Pasa |
| HU-45 | [mw/metrics](../../apps/backend-api/src/middleware/metrics.test.ts) | Parcial: sin tablero | Pasa |
| HU-46 | — | No implementado: hay identificador de traza, pero no trazas distribuidas | — |
| HU-47 | [lib/alerts](../../apps/backend-api/src/lib/alerts.test.ts), [qa/alertas](../../apps/web/tests/qa/alertas.spec.js) | Parcial: avisa de errores y lentitud; si la API o la base se caen, no puede avisar | Pasa |
| HU-48 | [api/health](../../apps/backend-api/src/routes/health.test.ts), Postman 01 | Cubierto | Pasa |
| HU-49 | [mw/error-handler](../../apps/backend-api/src/middleware/error-handler.test.ts), [api/hardening](../../apps/backend-api/src/routes/hardening.test.ts) | Cubierto | Pasa |
| HU-50 | [lib/circuit-breaker](../../apps/backend-api/src/lib/circuit-breaker.test.ts) | Cubierto | Pasa |
| HU-51 | [api/lands](../../apps/backend-api/src/routes/lands.test.ts) | Cubierto | Pasa |
| HU-52 | [qa/alquiler](../../apps/web/tests/qa/alquiler.spec.js), [e2e/critical-flows.smoke](../../apps/web/tests/e2e/critical-flows.smoke.spec.js), [selenium/AlquilerTest](../selenium/src/test/java/terrashare/objetivos/AlquilerTest.java) | Cubierto | Pasa |
| HU-53 | [ci.yml](../../.github/workflows/ci.yml) | Cubierto | Pasa |
| HU-54 | — | Fuera de alcance: el proyecto es local | — |
| HU-55 | [lib/migrator](../../apps/backend-api/src/lib/migrator.test.ts), [api/admin-migrations](../../apps/backend-api/src/routes/admin-migrations.test.ts) | Cubierto | Pasa |
| HU-56 | [lib/backup](../../apps/backend-api/src/lib/backup.test.ts), [api/backups](../../apps/backend-api/src/routes/backups.test.ts) | Cubierto | Pasa |
| HU-61 | INV-05 | [qa/visitante](../../apps/web/tests/qa/visitante.spec.js), [e2e/a11y.smoke](../../apps/web/tests/e2e/a11y.smoke.spec.js) | Parcial: inicio, acceso, catálogo y ficha; faltan las pantallas con sesión | Pasa |
| HU-62 | — | No implementado: falta la especificación OpenAPI. La traducción queda fuera de alcance | — |

### Servidor MCP

| Requisito | Prueba | Estado | Resultado |
|---|---|---|---|
| HU-63 | [mcp/search-lands](../../apps/mcp-server/src/tools/search-lands.test.ts) | Cubierto | Pasa |
| HU-64 | [mcp/get-land](../../apps/mcp-server/src/tools/get-land.test.ts) | Cubierto | Pasa |
| HU-65 | [mcp/create-land](../../apps/mcp-server/src/tools/create-land.test.ts) | Cubierto | Pasa |
| HU-66 | [mcp/update-land](../../apps/mcp-server/src/tools/update-land.test.ts) | Cubierto | Pasa |
| HU-67 | [mcp/set-land-status](../../apps/mcp-server/src/tools/set-land-status.test.ts) | Cubierto | Pasa |
| HU-68 | [mcp/list-my-lands](../../apps/mcp-server/src/tools/list-my-lands.test.ts) | Cubierto | Pasa |
| HU-69 | [mcp/delete-land](../../apps/mcp-server/src/tools/delete-land.test.ts) | Cubierto | Pasa |
| HU-70 | [mcp/create-rental-request](../../apps/mcp-server/src/tools/create-rental-request.test.ts) | Cubierto | Pasa |
| HU-71 | [mcp/list-rental-requests](../../apps/mcp-server/src/tools/list-rental-requests.test.ts) | Cubierto | Pasa |
| HU-72 | [mcp/update-rental-request-status](../../apps/mcp-server/src/tools/update-rental-request-status.test.ts) | Cubierto | Pasa |
| HU-73 | [mcp/create-contract](../../apps/mcp-server/src/tools/create-contract.test.ts) | Cubierto | Pasa |
| HU-74 | [mcp/sign-contract](../../apps/mcp-server/src/tools/sign-contract.test.ts) | Cubierto | Pasa |
| HU-75 | [mcp/complete-contract](../../apps/mcp-server/src/tools/complete-contract.test.ts) | Cubierto | Pasa |
| HU-76 | [mcp/get-contract](../../apps/mcp-server/src/tools/get-contract.test.ts) | Cubierto | Pasa |
| HU-77 | [mcp/create-payment-session](../../apps/mcp-server/src/tools/create-payment-session.test.ts), [mcp/create-payment-session-stripe](../../apps/mcp-server/src/tools/create-payment-session-stripe.test.ts) | Cubierto con Stripe simulado | Pasa |
| HU-78 | [mcp/get-payment-status](../../apps/mcp-server/src/tools/get-payment-status.test.ts) | Cubierto | Pasa |
| HU-79 | [mcp/list-payments](../../apps/mcp-server/src/tools/list-payments.test.ts) | Cubierto | Pasa |
| HU-80 | [mcp/refund-payment](../../apps/mcp-server/src/tools/refund-payment.test.ts) | Cubierto con Stripe simulado | Pasa |
| HU-81 | [mcp/list-chats](../../apps/mcp-server/src/tools/list-chats.test.ts) | Cubierto | Pasa |
| HU-82 | [mcp/get-chat-messages](../../apps/mcp-server/src/tools/get-chat-messages.test.ts) | Cubierto | Pasa |
| HU-83 | [mcp/send-message](../../apps/mcp-server/src/tools/send-message.test.ts) | Cubierto | Pasa |
| HU-84 | [mcp/get-external-contact](../../apps/mcp-server/src/tools/get-external-contact.test.ts) | Cubierto | Pasa |
| HU-85 | [mcp/list-notifications](../../apps/mcp-server/src/tools/list-notifications.test.ts), [mcp/mark-notification-read](../../apps/mcp-server/src/tools/mark-notification-read.test.ts) | Cubierto | Pasa |
| HU-86 | [mcp/capture-lead](../../apps/mcp-server/src/tools/capture-lead.test.ts) | Cubierto | Pasa |
| HU-87 | [mcp/list-leads](../../apps/mcp-server/src/tools/list-leads.test.ts) | Cubierto | Pasa |
| HU-88 | [mcp/get-analytics-overview](../../apps/mcp-server/src/tools/get-analytics-overview.test.ts) | Cubierto | Pasa |
| HU-89 | [mcp/get-owner-analytics](../../apps/mcp-server/src/tools/get-owner-analytics.test.ts) | Cubierto | Pasa |
| HU-90 | [mcp/moderate-land](../../apps/mcp-server/src/tools/moderate-land.test.ts) | Cubierto | Pasa |
| HU-91 | [mcp/manage-user-status](../../apps/mcp-server/src/tools/manage-user-status.test.ts) | Cubierto | Pasa |
| HU-92 | [mcp/list-audit-events](../../apps/mcp-server/src/tools/list-audit-events.test.ts) | Cubierto | Pasa |

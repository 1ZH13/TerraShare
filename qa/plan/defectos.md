# Defectos

Hallados el 24 de diciembre de 2026 al preparar el entorno de QA y las pruebas de API.

| Id | Defecto | Severidad | Estado |
|---|---|---|---|
| DEF-01 | Con más de 6 solicitudes, el dueño no ve las nuevas | Alta | Corregido |
| DEF-02 | Al eliminar la cuenta, sus terrenos siguen publicados y el teléfono, en memoria | Alta | Corregido |
| DEF-03 | Nadie recibe avisos de las solicitudes | Alta | Corregido |
| DEF-04 | El inicio ignora el modo «Ofrezco» elegido en el registro | Media | Corregido |
| DEF-05 | «Solicitar alquiler» no hace nada si se pulsa mientras carga la sesión | Baja | Corregido |
| DEF-06 | Tras eliminar la cuenta se puede seguir entrando con ella | Media | Corregido |
| DEF-07 | La API acepta solicitudes con fechas pasadas | Media | Corregido |
| DEF-08 | El interesado no puede cancelar su solicitud desde la web | Media | Corregido |
| DEF-09 | Una solicitud cancelada se puede seguir pagando | Alta | Corregido |
| DEF-10 | Los meses del alquiler se muestran adelantados | Media | Corregido |
| DEF-11 | Se pueden pedir visitas para días pasados | Baja | Corregido |
| DEF-12 | Un error de analíticas no lleva identificador de petición | Baja | Corregido |
| DEF-13 | Terrenos y favoritos ignoran el límite de peticiones configurado | Baja | Corregido |
| DEF-14 | El administrador no puede bloquear a nadie desde el panel | Alta | Corregido |
| DEF-15 | Con 6 o más pendientes, la solicitud desaparece al responderla | Baja | Corregido |
| DEF-16 | El catálogo se vuelve muy lento con miles de terrenos | Media | Corregido |
| DEF-17 | Falta el filtro por área que pide el PRD | Baja | Corregido |
| DEF-18 | El historial de la solicitud no guarda los cambios que hace el pago | Media | Corregido |
| DEF-19 | Cualquiera puede ligar un chat a la solicitud de otra persona | Media | Corregido |
| DEF-20 | Un visitante no puede añadir terrenos al comparador | Baja | Corregido |
| DEF-21 | La ficha del terreno se sale de la pantalla en móvil | Baja | Corregido |
| DEF-22 | Las alertas de operación no avisan a nadie | Media | Corregido |
| DEF-23 | No se puede cambiar de idioma | Baja | Descartado |
| DEF-24 | El catálogo de la web exige iniciar sesión | Media | Corregido |
| DEF-25 | La API da a cualquiera el id de Clerk de los dueños | Media | Corregido |
| DEF-26 | Los terrenos de una cuenta bloqueada siguen publicados | Media | Corregido |
| DEF-27 | Al iniciar sesión se pierde la pantalla y la acción | Media | Corregido |
| DEF-28 | Botones del catálogo y la ficha que un lector de pantalla no distingue | Media | Corregido |

## DEF-01. Solicitudes nuevas fuera de la vista

1. Tener más de 6 solicitudes recibidas.
2. Recibir otra y abrir el inicio en modo «Ofrezco».

**Esperado:** se ve y se puede responder. **Pasaba:** la API las daba sin orden y la
web mostraba solo las 6 primeras; no hay otro sitio donde aprobarlas.
**Prueba:** `list-order.test.ts`.

## DEF-02. Cuenta eliminada a medias

1. Con un terreno publicado y un teléfono guardado, llamar a `DELETE /me`.
2. Abrir el terreno sin sesión.

**Esperado:** el terreno se retira y no quedan datos personales. **Pasaba:** el terreno
seguía publicado y la API conservaba el nombre y el teléfono en memoria hasta
reiniciarse. **Prueba:** `privacy-flow.test.ts`.

## DEF-03. Solicitudes sin aviso

1. Enviar una solicitud y abrir las notificaciones del dueño.
2. Aprobarla y abrir las del interesado.

**Esperado:** un aviso para cada uno (SOL-02). **Pasaba:** ninguno.
**Prueba:** `rental-requests-rules.test.ts`.

## DEF-04. Modo «Ofrezco» perdido

1. Registrarse eligiendo «Ofrezco» y abrir el inicio, o entrar desde otro navegador.

**Esperado:** se ve el inicio de «Ofrezco». **Pasaba:** se veía el de «Busco», sin las
solicitudes recibidas, porque la elección solo se guardaba en el navegador.
**Prueba:** ALQ-01 y PRF-01 en `alquiler.spec.js`.

## DEF-05. Clic perdido al cargar

1. Abrir un terreno con la sesión iniciada y pulsar «Solicitar alquiler» enseguida.

**Esperado:** se abre el formulario. **Pasaba:** nada. Ahora el botón se activa cuando
se conoce la sesión. **Prueba:** `land-session.smoke.spec.js`.

## DEF-06. La cuenta eliminada sigue dando acceso

1. Eliminar la cuenta en «Privacidad» y volver a iniciar sesión.

**Esperado:** no se puede entrar. **Pasaba:** se entraba con normalidad porque la cuenta
seguía en Clerk. Ahora se borra primero en Clerk y después aquí: si Clerk falla no cambia
nada y se puede reintentar, y un borrado interrumpido se completa al arrancar.
**Prueba:** `account-deletion.test.ts` y PRI-05.

## DEF-07. Fechas pasadas

1. `POST /rental-requests` con un periodo de 2020.

**Esperado:** error 400. **Pasaba:** respondía 201. La web sí lo impedía, pero contaba el
día en UTC: desde las 19:00 de Panamá ya no dejaba elegir el día actual. La regla es ahora
la misma en la web, la API y el servidor MCP, con el día de Panamá.
**Prueba:** `rental-requests-rules.test.ts` y `dates.test.ts`.

## DEF-08. Falta el botón de cancelar

1. Enviar una solicitud y buscar en la web cómo cancelarla.

**Esperado:** se puede cancelar (SOL-06). **Pasaba:** solo lo permitía la API. Ahora hay
un botón con confirmación mientras la solicitud no esté pagada. **Prueba:** ALQ-06.

## DEF-09. Pagar una solicitud cancelada

1. Con una solicitud aprobada, abrir la página de pago y no terminar.
2. Cancelar la solicitud y volver a la página de pago.

**Esperado:** ya no se puede pagar. **Pasaba:** la página seguía activa; al pagar, la
solicitud cancelada pasaba a «Pagada» y se creaba el contrato. Ahora se cierra el pago
antes de cancelar y, si ya se está cobrando, no se cancela.
**Prueba:** `rental-requests-cancel.test.ts`, con Stripe simulado.

## DEF-10. Meses adelantados

1. Con la hora de Panamá, solicitar un alquiler desde el 1 de enero de 2030.

**Esperado:** «ene 2030». **Pasaba:** «dic 2029», porque el día se convertía desde UTC.
También ocurría en la disponibilidad del terreno. **Prueba:** `calendar-day.test.ts` y ALQ-06.

## DEF-11. Visitas en el pasado

1. `POST /lands/:id/visits` con una fecha de 2020.

**Esperado:** error 400. **Pasaba:** respondía 201. **Prueba:** `visits.test.ts`.

## DEF-12. Error sin identificador

1. Pedir `GET /analytics/owner/:id` de otro dueño.

**Esperado:** el formato común de error, con `requestId`. **Pasaba:** faltaba ese campo.
**Prueba:** `analytics.test.ts` y la comprobación común de la colección de Postman.

## DEF-13. Límite de peticiones fijo

1. Arrancar la API con `RATE_LIMIT_USER_PER_MINUTE` distinto de 200.
2. Pedir `GET /lands/me` y mirar la cabecera `X-RateLimit-Limit`.

**Esperado:** el valor configurado. **Pasaba:** siempre 200. **Prueba:** `rate-limit-config.test.ts`.

## DEF-14. Bloqueo desde el panel

1. Entrar como administrador en «Usuarios».
2. Pulsar «Bloquear» en una cuenta.

**Esperado:** la cuenta queda bloqueada. **Pasaba:** la API no enviaba el `id`, la web pedía
`/admin/users/undefined/status` y fallaba con 404. **Prueba:** `admin-users.test.ts` y PER-07.

## DEF-15. Solicitud respondida que desaparece

1. Como dueño con 7 solicitudes pendientes, aprobar una desde el inicio.

**Esperado:** la tarjeta muestra «Aprobada». **Pasaba:** desaparecía, porque el inicio solo
enseñaba las pendientes cuando eran 6 o más. Al interesado le ocurría igual al cancelar.
**Prueba:** `visible-requests.test.ts` y ALQ-02.

## DEF-16. Catálogo lento

1. Tener unos 5 000 terrenos publicados.
2. Abrir el catálogo con 30 visitas por segundo.

**Esperado:** responde en menos de medio segundo. **Pasaba:** la mediana era de 3,2 s porque leía
todos los terrenos en cada visita. **Prueba:** `qa:k6` y `lands-filters.test.ts`.

## DEF-17. Sin filtro por área

1. Abrir los filtros del catálogo.

**Esperado:** filtrar por un rango de área (CAT-05). **Pasaba:** no existía ni en la web ni en la
API; solo se podía ordenar por área. Ahora está en la web, la API, las búsquedas guardadas y el
servidor MCP. **Prueba:** FIL-01, FIL-02 y `lands-filters.test.ts`.

## DEF-18. Historial incompleto

1. Aprobar una solicitud, iniciar el pago y completarlo.
2. Mirar sus eventos en la auditoría.

**Esperado:** todos los cambios de estado (SOL-05). **Pasaba:** faltaban «pendiente de pago» y
«pagada», también al iniciar el pago desde el servidor MCP. Lo ocurrido antes del arreglo no se
puede reconstruir. **Prueba:** `rental-request-history.test.ts`.

## DEF-19. Chat ligado a una solicitud ajena

1. Como una tercera persona, `POST /chats` con el `rentalRequestId` de otra.

**Esperado:** 403. **Pasaba:** respondía 201, sin comprobar que la solicitud existiera ni de quién
era. No daba acceso a sus mensajes ni a sus datos. Además, dos solicitudes del mismo terreno
compartían chat. Ahora cada una tiene el suyo, solo entre sus dos partes.
**Prueba:** `chat-request.test.ts`.

## DEF-20. Comparador sin visitantes

1. Sin iniciar sesión, abrir la ficha de un terreno e intentar compararlo.

**Esperado:** se puede añadir (HU-98). **Pasaba:** solo se podía desde el catálogo, que exige
sesión. Ahora la ficha tiene el botón «Comparar». **Prueba:** COM-01.

## DEF-21. Ficha más ancha que el móvil

1. Abrir la ficha de un terreno en una pantalla de 390 px.

**Esperado:** cabe a lo ancho. **Pasaba:** la barra superior la ensanchaba hasta 479 px.
**Prueba:** COM-01.

## DEF-22. Alertas que no llegan

1. Provocar más de un 10 % de errores en la API.

**Esperado:** aviso a los administradores (HU-47). **Pasaba:** `checkAlerts` lo detectaba, pero
nada la ejecutaba, y los contadores sumaban desde el arranque, así que un pico corto se diluía.

Ahora la API revisa cada minuto lo ocurrido en los últimos cinco. Avisa si falla más del 10 % de
las peticiones o si tardan más de 5 segundos de media, siempre con 20 peticiones como mínimo. El
aviso llega a las notificaciones de los administradores activos, con enlace al panel. No se repite
mientras el problema siga, y otro informa de que se resolvió. **Prueba:** `alerts.test.ts` y ALE-01.

## DEF-23. Cambio de idioma (descartado)

1. Buscar cómo ver la web en inglés.

**Decisión:** la web queda solo en español y la traducción, fuera de alcance. Solo «Privacidad»
tenía textos en inglés, que nadie podía activar; se quitó ese código.

## DEF-24. Catálogo cerrado

1. Sin iniciar sesión, abrir `/catalog`.

**Esperado:** se ve (HU-05). **Pasaba:** enviaba a iniciar sesión, aunque la API y las fichas ya
eran públicas. **Prueba:** INV-01.

## DEF-25. Id del dueño a la vista

1. Pedir `GET /lands` sin sesión.

**Esperado:** nada que identifique al dueño. **Pasaba:** cada terreno llevaba su id de Clerk, y con
él se obtenían su nombre y sus reseñas, también sin sesión. Ahora el visitante solo recibe
señales de confianza. **Prueba:** `lands-guest.test.ts`, INV-03 e INV-04.

## DEF-26. Terrenos de cuentas bloqueadas

1. Bloquear a un dueño desde el panel.
2. Abrir el catálogo.

**Esperado:** sus terrenos no aparecen. **Pasaba:** seguían publicados y se podían abrir. Vuelven
al desbloquearlo. **Prueba:** `lands-guest.test.ts`.

## DEF-27. Vuelta tras iniciar sesión

1. Sin sesión, abrir una pantalla privada, como «Publicar», e iniciar sesión.

**Esperado:** volver a ella. **Pasaba:** se acababa siempre en el inicio. Ahora se vuelve a la misma
pantalla y se termina la acción. Tras crear una cuenta también, aunque eso no tiene prueba en navegador. **Prueba:** INV-01 e INV-02.

## DEF-28. Botones sin separar para lectores de pantalla

1. Abrir el catálogo y una ficha con axe.

**Esperado:** sin fallos graves. **Pasaba:** cada tarjeta era un botón con otros dos dentro, y los
filtros, «Visitar» y «Reportar» se anunciaban con un nombre distinto del que se ve. La prueba que
existía no lo detectaba: sin sesión, acababa revisando la pantalla de acceso. **Prueba:** INV-05.

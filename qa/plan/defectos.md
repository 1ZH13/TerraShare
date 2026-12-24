# Defectos

Hallados al preparar el entorno de QA, el 24 de diciembre de 2026.

| Id | Defecto | Severidad | Estado |
|---|---|---|---|
| DEF-01 | Con más de 6 solicitudes, el dueño no ve las nuevas | Alta | Corregido |
| DEF-02 | Al eliminar la cuenta, sus terrenos siguen publicados y el teléfono, en memoria | Alta | Corregido |
| DEF-03 | Nadie recibe avisos de las solicitudes | Alta | Corregido |
| DEF-04 | El inicio ignora el modo «Ofrezco» elegido en el registro | Media | Corregido |
| DEF-05 | «Solicitar alquiler» no hace nada si se pulsa mientras carga la sesión | Baja | Corregido |
| DEF-06 | Tras eliminar la cuenta se puede seguir entrando con ella | Media | Abierto |
| DEF-07 | La API acepta solicitudes con fechas pasadas | Media | Abierto |
| DEF-08 | El interesado no puede cancelar su solicitud desde la web | Media | Abierto |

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

**Esperado:** no se puede entrar, o se empieza de cero. **Pasa:** se entra con normalidad
porque la cuenta sigue en Clerk. **Por qué sigue abierto:** hay que decidir si se borra
también en Clerk, qué pasa con los contratos en curso y si se guarda 30 días.

## DEF-07. Fechas pasadas

1. `POST /rental-requests` con un periodo de 2020.

**Esperado:** error 400. **Pasa:** responde 201. La web sí lo impide. **Por qué sigue
abierto:** la regla también afecta al servidor MCP y falta fijar si «hoy» se calcula con
la hora de Panamá.

## DEF-08. Falta el botón de cancelar

1. Enviar una solicitud y buscar en la web cómo cancelarla.

**Esperado:** se puede cancelar antes de la respuesta (SOL-06). **Pasa:** solo lo permite
la API. **Por qué sigue abierto:** es una pantalla por diseñar, no un error de código.

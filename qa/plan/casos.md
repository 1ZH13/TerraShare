# Casos de prueba

Personas y datos: ver [README](../README.md#actuar-como-cada-persona).
La prueba de cada caso y su estado están en la [matriz](matriz.md).

## Alquiler

| Caso | Prioridad | Pasos | Resultado esperado |
|---|---|---|---|
| ALQ-01 | Alta | El dueño publica; el interesado solicita; el dueño aprueba | El interesado ve «Aprobada» y la base lo conserva |
| ALQ-02 | Alta | Con más de 6 solicitudes, llega una nueva | Aparece la primera y el dueño puede responderla |
| ALQ-03 | Alta | Solicitar fechas que pisan una solicitud aprobada | Error 409 y no se crea |
| ALQ-04 | Alta | Aprobar dos solicitudes que se pisan | La segunda da 409 |
| ALQ-05 | Alta | Solicitar el terreno propio | Error 422 |
| ALQ-06 | Media | El interesado cancela y confirma antes de pagar | Pasa a «Cancelada» y avisa al dueño; un tercero no puede hacerlo |
| ALQ-07 | Alta | Crear, aprobar, rechazar o cancelar una solicitud | La otra parte recibe un aviso |
| ALQ-08 | Media | Solicitar con una fecha de inicio pasada | Se rechaza |
| ALQ-09 | Alta | Firmar y completar el contrato | Pasa de borrador a activo y a completado |
| ALQ-10 | Alta | Cancelar con la página de pago abierta | El pago se cierra; si ya se está cobrando, no se cancela |

## Catálogo

| Caso | Prioridad | Pasos | Resultado esperado |
|---|---|---|---|
| FIL-01 | Media | Filtrar por área mínima, máxima o ambas | Solo salen terrenos dentro del rango, con los extremos incluidos |
| FIL-02 | Baja | Poner un mínimo mayor que el máximo o un valor negativo | La web lo explica y no busca; la API responde 400 |
| COM-01 | Media | Sin iniciar sesión, comparar tres terrenos desde sus fichas, quitar uno y recargar | Se ven lado a lado, la lista se conserva y la ficha cabe en un móvil |
| COM-02 | Baja | Añadir un cuarto terreno a la comparación desde el catálogo | Avisa del máximo y no lo añade |
| MAP-01 | Media | Abrir el catálogo sin sesión y pulsar un marcador del mapa | Hay un marcador por terreno, en tierra y en su distrito, y se abre su resumen |
| INV-01 | Alta | Sin sesión, buscar un terreno, abrir su ficha y solicitarlo | Solo entonces pide entrar, y vuelve a la solicitud para enviarla |
| INV-02 | Media | Sin sesión, guardar un terreno, preguntar al dueño, guardar una búsqueda y publicar | Tras entrar, vuelve a la misma pantalla y termina la acción |
| INV-03 | Alta | Pedir el catálogo a la API sin sesión | Ningún terreno lleva el id del dueño |
| INV-04 | Alta | Pedir a la API sin sesión una ficha y los datos de su dueño | Sin nombre, contacto ni id; solo verificación, antigüedad y nota |
| INV-05 | Media | Auditar con axe el catálogo y una ficha, con terrenos cargados | Sin fallos graves de WCAG 2.1 AA |

## Sesión

| Caso | Prioridad | Pasos | Resultado esperado |
|---|---|---|---|
| SES-01 | Alta | Abrir el inicio sin sesión, probar un correo desconocido y entrar con una cuenta | Pide sesión, muestra el error y después entra |

## Permisos

| Caso | Prioridad | Pasos | Resultado esperado |
|---|---|---|---|
| PER-01 | Alta | Visitante abre catálogo, solicitudes y administración | 200, 401 y 401 |
| PER-02 | Alta | Cada rol abre el panel de administración | Solo entra el administrador |
| PER-03 | Alta | El usuario bloqueado usa rutas privadas | Siempre 403 |
| PER-04 | Alta | Un tercero abre un contrato y una solicitud ajenos | 403 o 404 |
| PER-05 | Alta | El interesado intenta aprobar su solicitud | 403 |
| PER-06 | Alta | Editar o borrar un terreno ajeno | 403 |
| PER-07 | Media | El administrador bloquea a un usuario desde el panel | El usuario pierde el acceso |

## Pagos

| Caso | Prioridad | Pasos | Resultado esperado |
|---|---|---|---|
| PAG-01 | Alta | Pagar con tarjeta una solicitud aprobada | Pago y solicitud quedan «Pagada» y se crea el contrato |
| PAG-02 | Alta | Recibir dos veces el mismo aviso de Stripe | Se aplica una sola vez |
| PAG-03 | Alta | Pagar en dos pestañas a la vez | Un solo cobro |
| PAG-04 | Alta | Reembolso total y parcial | El total cancela el contrato; el parcial no |
| PAG-05 | Alta | Aviso de Stripe sin firma en producción | Se rechaza y queda registrado |
| PAG-06 | Media | Descargar el recibo | Lo obtiene quien pagó |
| PAG-07 | Alta | Pagar con una tarjeta rechazada y reintentar con otra | Explica el rechazo sin crear contrato; el reintento paga en el mismo intento |
| PAG-08 | Alta | Cancelar 3D Secure, aceptarlo después y recibir tarde el aviso del fallo | Solo se cobra al aceptar, y el aviso tardío no deshace el pago |

## Privacidad

| Caso | Prioridad | Pasos | Resultado esperado |
|---|---|---|---|
| PRI-01 | Alta | Pedir el contacto de un dueño que no muestra su teléfono | La API no lo devuelve |
| PRI-02 | Alta | Eliminar la cuenta | No quedan datos personales y sus terrenos se retiran |
| PRI-03 | Media | Exportar los datos propios | Contiene correo y perfil |
| PRI-04 | Alta | Abrir un terreno en borrador ajeno | 404 |
| PRI-05 | Alta | Eliminar la cuenta desde la web y volver a entrar | La cuenta ya no da acceso |

## Visitas

| Caso | Prioridad | Pasos | Resultado esperado |
|---|---|---|---|
| VIS-01 | Media | Proponer una visita y confirmarla | Solo la responde el dueño; no admite días pasados |

## Perfil y límites

| Caso | Prioridad | Pasos | Resultado esperado |
|---|---|---|---|
| PRF-01 | Media | Elegir «Ofrezco» y entrar desde otro navegador | Se mantiene «Ofrezco» |
| PRF-02 | Media | Cambiar avisos y teléfono y recargar | Los cambios siguen |
| LIM-01 | Media | Superar 100 peticiones por minuto | 429 con el tiempo de espera |

## Alertas de operación

| Caso | Prioridad | Pasos | Resultado esperado |
|---|---|---|---|
| ALE-01 | Media | Provocar errores en la API y esperar a que cesen | El administrador recibe un solo aviso, con enlace al panel, y otro al resolverse |

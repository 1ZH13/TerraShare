# Endpoints de la API

Prefijo `/api/v1`. Acceso: **público**, **sesión** (cualquier usuario), **partes**
(los implicados en ese recurso, o un admin), **dueño** (del terreno, o un admin) y
**admin**.

## Convenciones

- Sesión: `Authorization: Bearer <token de Clerk>`.
- Éxito: `{ "ok": true, "data": …, "meta": { "requestId": … } }`.
- Error: `{ "ok": false, "error": { "code": …, "message": …, "details": [{ "field", "message" }] } }`.
- Límite: 100 peticiones por minuto e IP, y 200 por usuario en la mayoría de rutas con sesión.
- Cuerpos y tipos: `packages/shared/src/schemas` y `packages/shared/src/dto`.

| Código | HTTP |
|---|---|
| `VALIDATION_ERROR` | 400 |
| `UNAUTHORIZED` | 401 |
| `FORBIDDEN`, `MFA_REQUIRED` | 403 |
| `NOT_FOUND` | 404 |
| `CONFLICT` | 409 |
| `BUSINESS_RULE_VIOLATION` | 422 |
| `INVALID_TRANSITION` | 400 |
| `RATE_LIMIT_EXCEEDED` | 429 |
| `INTERNAL_ERROR` | 500 |
| `STRIPE_NOT_CONFIGURED`, `STRIPE_UPSTREAM_ERROR` | 503 |

## Cuenta y perfiles

| Método | Ruta | Acceso | Para qué |
|---|---|---|---|
| GET | `/auth/me` | sesión | Usuario actual |
| PATCH | `/auth/profile` | sesión | Editar el perfil |
| GET | `/auth/admin/ping` | admin | Comprobar acceso admin |
| GET | `/users/:userId/public` | sesión | Perfil público de un dueño |
| GET | `/users/:userId/reviews` | sesión | Reseñas recibidas |
| GET | `/users/:userId/rating` | sesión | Calificación media |
| GET | `/me/data-export` | sesión | Exportar mis datos |
| DELETE | `/me` | sesión | Eliminar mi cuenta |

## Terrenos

| Método | Ruta | Acceso | Para qué |
|---|---|---|---|
| GET | `/lands` | público | Catálogo con filtros y paginación |
| GET | `/lands/facets` | público | Provincias y usos para los filtros |
| GET | `/lands/me` | sesión | Mis terrenos |
| GET | `/lands/:landId` | público | Detalle |
| GET | `/lands/:landId/owner` | público | Señales de confianza del dueño; el nombre, con sesión |
| POST | `/lands` | sesión | Publicar |
| PATCH | `/lands/:landId` | dueño | Editar |
| PATCH | `/lands/:landId/status` | dueño | Cambiar estado |
| DELETE | `/lands/:landId` | dueño | Eliminar |
| GET | `/lands/:landId/photos/:fileId` | público | Ver una foto |
| POST | `/lands/:landId/photos` | dueño | Subir fotos |
| DELETE | `/lands/:landId/photos/:fileId` | dueño | Borrar una foto |

Sin sesión, los terrenos no llevan `ownerId`.

Filtros de `GET /lands`: `q`, `use`, `province`, `district`, `operation`,
`priceMin`, `priceMax`, `areaMin`, `areaMax`, `availableFrom`, `availableTo`, `sort`, `order`, `page`, `pageSize`.

## Favoritos, búsquedas y visitas

| Método | Ruta | Acceso | Para qué |
|---|---|---|---|
| GET | `/users/me/favorites` | sesión | Mis favoritos |
| POST, DELETE | `/users/me/favorites/:landId` | sesión | Añadir o quitar |
| GET, POST | `/users/me/saved-searches` | sesión | Listar o guardar búsquedas |
| DELETE | `/users/me/saved-searches/:id` | sesión | Borrar una búsqueda |
| POST | `/lands/:id/visits` | sesión | Pedir una visita |
| GET | `/users/me/visits` | sesión | Mis visitas |
| PATCH | `/visits/:id` | solo el dueño del terreno | Confirmar, reprogramar o rechazar |

## Solicitudes y contratos

| Método | Ruta | Acceso | Para qué |
|---|---|---|---|
| POST | `/rental-requests` | sesión | Solicitar alquiler o hacer una oferta |
| GET | `/rental-requests` | sesión | Mis solicitudes, enviadas y recibidas |
| GET | `/rental-requests/:requestId` | partes | Detalle |
| PATCH | `/rental-requests/:requestId/status` | partes | Aprobar, rechazar o cancelar, según quién |
| POST | `/contracts` | dueño | Crear a mano (lo normal es que lo genere el pago) |
| GET | `/contracts` | sesión | Mis contratos |
| GET | `/contracts/:contractId` | partes | Detalle |
| POST | `/contracts/:contractId/sign` | partes | Firmar: `draft` → `active` |
| POST | `/contracts/:contractId/complete` | dueño | Completar: `active` → `completed` |
| PATCH | `/contracts/:contractId/status` | dueño | Otros cambios, como cancelar |
| GET | `/contracts/:id/pdf` | partes | Descargar en PDF |
| POST | `/reviews` | partes | Reseñar tras completar el contrato |

## Pagos

| Método | Ruta | Acceso | Para qué |
|---|---|---|---|
| POST | `/payments/create-intent` | arrendatario o admin | Iniciar el pago integrado en la web |
| POST | `/payments/checkout-session` | arrendatario o admin | Iniciar el pago en la página de Stripe (`409` si ya hay uno en curso o cobrado) |
| POST | `/payments/confirm` | partes | Consultar a Stripe si ya se pagó |
| GET | `/payments` | sesión | Mis pagos |
| GET | `/payments/:paymentId` | partes | Detalle |
| GET | `/payments/:paymentId/receipt` | partes | Recibo |
| POST | `/payments/:paymentId/refund` | admin | Reembolsar |
| GET | `/payments/reconciliation` | admin | Conciliación con Stripe |
| POST | `/webhooks/stripe` | firma de Stripe | Avisos de Stripe |

La redirección tras pagar no confirma nada: el estado lo fija el webhook o `/payments/confirm`.

## Chat y notificaciones

| Método | Ruta | Acceso | Para qué |
|---|---|---|---|
| GET, POST | `/chats` | sesión | Listar o abrir (reutiliza el abierto). Con `rentalRequestId`, solo las dos partes de esa solicitud |
| GET, POST | `/chats/:chatId/messages` | partes | Leer o enviar mensajes |
| GET | `/chats/:chatId/external-contact` | partes | Contacto por WhatsApp, si está activado |
| GET | `/notifications` | sesión | Mis notificaciones |
| GET | `/notifications/:notificationId` | partes | Detalle |
| PATCH | `/notifications/:notificationId/read` | partes | Marcar como leída |

## Reportes y leads

| Método | Ruta | Acceso | Para qué |
|---|---|---|---|
| POST | `/reports` | sesión | Reportar un terreno |
| POST | `/leads` | público | Dejar el correo en la portada |
| GET | `/leads` | admin | Correos captados |

## Administración

| Método | Ruta | Para qué |
|---|---|---|
| GET | `/admin/summary` | Resumen del panel |
| GET | `/admin/users`, `/admin/users/:userId` | Usuarios |
| PATCH | `/admin/users/:userId/status` | Bloquear o activar |
| GET | `/admin/lands` | Terrenos |
| PATCH | `/admin/lands/:landId/status` | Moderar |
| GET | `/admin/rental-requests`, `/admin/leads` | Solicitudes y leads |
| GET | `/admin/reports`, `/admin/reports/:reportId` | Reportes |
| PATCH | `/admin/reports/:reportId` | Resolver un reporte |
| GET, PATCH | `/admin/security-settings` | Exigencia de 2FA |
| GET, POST | `/admin/backups` | Listar o crear respaldos |
| GET | `/admin/backups/:id` | Detalle de un respaldo |
| POST | `/admin/backups/:id/verify` | Verificar un respaldo |
| GET | `/admin/migrations` | Estado de las migraciones |
| GET | `/audit-events`, `/audit-events/:eventId` | Auditoría |
| GET | `/analytics/overview`, `/analytics/lands`, `/analytics/requests` | Métricas |
| GET | `/metrics` | Métricas del servicio |

`GET /analytics/owner/:ownerId` también lo puede consultar el propio dueño.

## Salud

`GET /health`, `/health/live` y `/health/ready`, públicos.

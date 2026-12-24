# backend-api

API principal de TerraShare usando Bun + Hono.

- Rutas y permisos: [docs/API_ENDPOINTS.md](docs/API_ENDPOINTS.md)
- Correcciones de seguridad: [docs/SECURITY_FIXES.md](docs/SECURITY_FIXES.md)
- Organización del código: [arquitectura](../../docs/ARCHITECTURE.md)

## Pagos

- Proveedor: Stripe Checkout Session.
- Fuente de verdad: webhook `POST /api/v1/webhooks/stripe`.
- No usar `success_url` como confirmacion final.
- `POST /api/v1/payments/confirm` (`{rentalRequestId}` o `{paymentId}`): verifica el
  estado del pago consultando Stripe directamente (retrieve de la session/intent) y,
  si esta pagado, aplica la misma transicion que el webhook (idempotente). Sirve como
  respaldo cuando el webhook no llega (tipico en local).

### Webhooks en local

Stripe no alcanza `localhost`. Para recibir el webhook en desarrollo, reenvialo con la CLI:

```bash
stripe listen --forward-to localhost:3000/api/v1/webhooks/stripe
```

El `whsec_...` que imprime va en `STRIPE_WEBHOOK_SECRET`. Sin esto, usar `/payments/confirm`
para reflejar el pago en la UI.

## Variables de entorno

Copiar `.env.example` a `.env`: cada variable está explicada allí.

## Comandos

```bash
bun install
bun run dev
bun run build
bun run test  # unit tests del store y routes
bun run migrate
bun run seed:demo  # datos de demostración (BORRA y repuebla)
```

### Datos de demostración

`bun run seed:demo` deja la base con un juego de datos **coherente** para
recorrer la app: terrenos con fotos, solicitudes en los siete estados,
contratos en los cuatro, pagos (incluidos reembolsos), chats con conversación,
favoritos, reportes, reseñas, búsquedas guardadas, visitas y notificaciones.

Todo cuelga de las cuentas de prueba de Clerk, porque las rutas filtran por
`authUser.id`, que *es* el id de Clerk: sin eso una sesión real no ve nada
suyo. La cuenta principal aparece a la vez como **dueña** (los terrenos
`land_me_*`) y como **arrendataria** (solicitudes sobre los de Alice), para
que las dos caras del producto tengan datos en la misma sesión.

Antes de sembrar, crea las cuentas (un admin, un propietario, Alice y Bob):

```bash
bun run usuarios:prueba
```

Solo funciona con una clave `sk_test_` de Clerk, crea las que falten y no borra
ninguna. Guarda las contraseñas en `credenciales-locales.md` (raíz) y los ids en
`apps/backend-api/.env.local`; git ignora los dos. Sin ese paso los datos usan ids
ficticios y ninguna sesión los ve como suyos.

El script aplica las migraciones pendientes antes de escribir y borra las
colecciones de negocio (no `_migrations`). Se niega a correr con
`NODE_ENV=production` salvo `--force`.

## Testing y CI

Los tests van junto a su código (`*.test.ts`) y usan un MongoDB en memoria. El CI
los corre en cada PR.

## Versionado

- Prefijo de API: `/api/v1`.
- Cambios breaking deben crear nueva version o estrategia de compatibilidad.

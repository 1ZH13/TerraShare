# Configuración de seguridad

Comportamiento por entorno del backend.

## Verificación automática al arrancar

`src/config/security-check.ts` se ejecuta al iniciar el backend. En **producción**
(`NODE_ENV=production`, que es como corre la API con Docker Compose, también en local):

- **Aborta el arranque (fatal)** si `ALLOW_DEV_AUTH_BYPASS` está activo — el bypass
  `x-dev-*` permitiría suplantar a cualquier usuario sin token.
- **Advierte** si `CORS_ALLOWED_ORIGINS` está vacío (ningún origen del navegador
  podría llamar a la API).
- **Advierte** si hay `STRIPE_SECRET_KEY` pero falta `STRIPE_WEBHOOK_SECRET`
  (los webhooks se rechazarían).

Fuera de producción no hay comprobaciones fatales (el entorno de dev usa valores
relajados a propósito).

## CORS y bypass de autenticación

| Variable | Dev | Producción |
|----------|-----|------------|
| `CORS_ALLOWED_ORIGINS` (lista separada por comas) | Además, `localhost`/`127.0.0.1` se permiten automáticamente | **Solo** los orígenes de la allowlist; `localhost` solo si está en la lista (con Docker, `http://localhost`) |
| `ALLOW_DEV_AUTH_BYPASS` | `true` por defecto (headers `x-dev-role`/`x-dev-user-id`) | `false` por defecto; forzar `true` aborta el arranque |

El origen se resuelve en `resolveCorsOrigin` (`config/env.ts`): nunca se usa `*`.
Los headers de bypass solo se aceptan cuando el bypass está activo.

## Credenciales de admin

- La contraseña de admin de desarrollo **no se documenta** en el repo.
- El rol admin se asigna con `public_metadata.role` en Clerk.
- `ADMIN_SEED_EMAIL` es opcional y no tiene valor por defecto: da el rol en la API a
  la primera cuenta, solo si Clerk tiene ese correo verificado.

## Verificación de webhooks de Stripe

`POST /api/v1/webhooks/stripe` (`routes/payments.ts`):

- **Producción**: verificación **estricta** siempre. Sin firma válida y sin
  `STRIPE_WEBHOOK_SECRET` configurado, el evento se **rechaza** (`mustVerify = !isDev`).
- **Desarrollo**: solo se verifica si hay secreto configurado *y* llega firma; de
  lo contrario se acepta sin firma (cómodo para pruebas locales), registrando el
  motivo. Para recibirlos en local, ver [Stripe en desarrollo](STRIPE_DEV_SETUP.md).

## Variables de entorno relevantes

Plantillas: `.env.example` (Docker Compose) y `apps/backend-api/.env.example` (API
sin Docker). Con Docker Compose, confirmar:

- [ ] `CORS_ALLOWED_ORIGINS` con el origen de la web
- [ ] `STRIPE_WEBHOOK_SECRET` configurado, si se usan pagos
- [ ] `ADMIN_SEED_EMAIL` vacío o con una cuenta controlada
- [ ] `REQUIRE_ADMIN_MFA=false` si la cuenta admin no tiene 2FA

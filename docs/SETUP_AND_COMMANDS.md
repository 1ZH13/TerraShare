# Setup y comandos de entorno

## 1. Requisitos
- Bun, y Node con npm (los scripts de la raíz lo usan)
- MongoDB accesible (local o remoto)
- Variables de entorno por modulo

## 2. Variables base (referencia)
Cada ámbito tiene su plantilla; cópiala a `.env` en la misma carpeta:
- Docker Compose: `.env.example` (raíz)
- API en local: `apps/backend-api/.env.example`
- Web en local: `apps/web/.env.example`

Cuentas de prueba (admin, propietario y dos usuarios): se crean en Clerk con
`bun run usuarios:prueba` desde `apps/backend-api`. Ver su README.

## 3. Comandos raiz
```bash
bun run install:all  # dependencias de todos los módulos
bun run dev          # inicia web + backend-api en paralelo
bun run dev:web      # solo frontend (puerto 5173)
bun run dev:api       # solo backend (puerto 3000)
bun run build        # build por modulo
bun run test         # tests de shared, API, MCP y web
bun run test:e2e     # tests e2e (playwright)
```

## 3.1 Playwright (tests E2E)
Carpeta tests/e2e:
- Convencion: `<pagina-o-feature>.<test-type>.spec.js`
- Browsers: chromium, firefox, webkit

Scripts:
- `bun run test:e2e` - headless
- `bun run test:e2e:headed` - con UI

`playwright.config.js` levanta la web por su cuenta. No hace falta la API.

## 4. Scripts por modulo
- web:
  - `bun run dev` (puerto 5173)
  - `bun run build`
  - `bun run test:e2e`
- backend-api:
  - `bun run dev` (puerto 3000)
  - `bun run test`
  - `bun run typecheck`

## 4.1 Variables de entorno por frontend
web (unificado):
- `VITE_API_BASE_URL=http://localhost:3000`
- `VITE_CLERK_PUBLISHABLE_KEY=pk_test_...`
- `VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...` (sin ella no se puede pagar)

backend-api:
- `CLERK_JWKS_URL=https://tu-proyecto.clerk.accounts.dev/.well-known/jwks.json`
- `CLERK_ISSUER=https://tu-proyecto.clerk.accounts.dev`
- `ALLOW_DEV_AUTH_BYPASS=true` (solo dev)
- `STRIPE_SECRET_KEY=sk_test_...`
- `STRIPE_WEBHOOK_SECRET=whsec_...`

Nota:
- El frontend necesita la API en marcha también en desarrollo.
- Referencia de la API: `apps/backend-api/docs/API_ENDPOINTS.md`.
- Setup detallado de Stripe en dev: `docs/STRIPE_DEV_SETUP.md`.

## 4.2 Autenticacion en desarrollo

El backend admite dos modos de autenticacion en dev, conmutables por entorno:

- **Dev-bypass** (`ALLOW_DEV_AUTH_BYPASS=true`, valor por defecto fuera de
  produccion): enviando las cabeceras `x-dev-user-id` y opcionalmente
  `x-dev-role: admin` se sintetiza un usuario sin pasar por Clerk. Util para
  probar rutas sin tokens. **Los usuarios dev viven en el store en memoria**, no
  se sincronizan a Mongo.
- **Token real de Clerk**: enviando `Authorization: Bearer <jwt>` con un token de
  sesion real, el backend lo valida contra el JWKS (`CLERK_JWKS_URL` /
  `CLERK_ISSUER`). Este camino **hace upsert del usuario en la coleccion `users`
  de Mongo** (aparece en el panel admin, D-4) y enriquece email/nombre via la
  Clerk Backend API cuando el token no los trae (requiere `CLERK_SECRET_KEY`). El bypass sigue disponible aunque haya token real, segun la cabecera.

Para forzar solo tokens reales en un entorno (o en produccion), poner
`ALLOW_DEV_AUTH_BYPASS=false`.

**Rol admin (D-5):** se asigna con `public_metadata.role` en Clerk.
`ADMIN_SEED_EMAIL` es opcional: da el rol en la API a ese correo si Clerk lo tiene
verificado. La web solo mira el rol de Clerk.

## 5. CI

`.github/workflows/ci.yml` corre en cada PR a `main`: tipos y tests de API, MCP,
web y shared, build de la web, E2E y construcción de las imágenes Docker.

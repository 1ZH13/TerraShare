# 🌱 TerraShare

**El marketplace de tierras productivas de Panamá.** Conecta a dueños de terrenos con agricultores y ganaderos: publica, explora en el mapa, solicita en **alquiler o venta**, y cierra el trato con contrato y pago en línea — todo dentro de la plataforma.

[![CI](https://github.com/1ZH13/TerraShare/actions/workflows/ci.yml/badge.svg)](https://github.com/1ZH13/TerraShare/actions/workflows/ci.yml)

---

## ✨ Qué hace

TerraShare cubre el ciclo completo de un trato de tierra, de la búsqueda al pago:

| | Capacidad |
|---|---|
| 🗺️ **Catálogo con mapa** | Explora terrenos sobre el mapa de Panamá, con filtros por provincia, distrito, uso, operación, precio y área, búsquedas guardadas y comparador. |
| 🌾 **Alquiler y venta** | Cada terreno se publica en alquiler, venta o ambas; el detalle ofrece «Solicitar alquiler» y/o «Solicitar compra». |
| 📸 **Publicación guiada** | Asistente por pasos: datos, ubicación (provincia → distrito dependiente), precio y hasta 10 fotos, con galería en mosaico y visor a pantalla completa. |
| 📩 **Solicitudes y ofertas** | El interesado solicita o hace una oferta; el dueño ve quién, qué uso, periodo o importe, y el mensaje, y aprueba o rechaza. |
| 📄 **Contratos y pagos** | Contrato generado (descargable en PDF) y pago en línea con **Stripe**, con recibos y reembolsos. |
| 💬 **Chat y confianza** | Chat entre las partes, reseñas y calificaciones, verificación de propietarios y reporte/moderación. |
| 🛡️ **Panel de administración** | Usuarios, terrenos, solicitudes, leads, reportes, conciliación de pagos, observabilidad, respaldos y ajustes de seguridad (2FA de admins). |
| 🔌 **Servidor MCP** | Expone el dominio de TerraShare como herramientas MCP (buscar, publicar, solicitar, contratar, pagar, moderar) para clientes MCP. |

---

## 🧱 Stack tecnológico

- **Frontend:** TanStack Start (React en modo SPA) sobre Vite 7 + Clerk — enrutado por archivos en `apps/web/src/routes/`.
- **Backend:** Bun + Hono + Zod (`apps/backend-api`).
- **Base de datos:** MongoDB + Mongoose.
- **Pagos:** Stripe (checkout, webhooks, reembolsos).
- **Servidor MCP:** `apps/mcp-server` (Model Context Protocol).
- **Tipos compartidos:** `packages/shared` (DTOs y esquemas Zod).
- **Testing E2E:** Playwright · **CI:** GitHub Actions · **Entorno local:** Docker Compose.

## 📦 Estructura del monorepo

```
apps/
  web/           Frontend (landing + dashboard + panel admin)
  backend-api/   API (auth, lands, solicitudes, contratos, pagos, chat)
  mcp-server/    Servidor MCP
packages/
  shared/        DTOs y tipos compartidos
docs/            Documentación del proyecto
qa/              Entorno, casos y pruebas de QA
```

---

## 🚀 Puesta en marcha (local)

Con Docker en marcha, copia `.env.example` a `.env` en la raíz y completa las claves de Clerk y Stripe. Si tu cuenta de administrador no tiene 2FA, añade `REQUIRE_ADMIN_MFA=false`. Después levanta la web, la API y MongoDB:

```bash
docker compose up --build
```

Web en `http://localhost` (`WEB_PORT`) y API en `http://localhost:3000` (`API_PORT`). Si cambias los puertos, ajusta también `VITE_API_BASE_URL` y `CORS_ALLOWED_ORIGINS`.

### Datos de ejemplo

La base empieza vacía. Con las dependencias (`bun run install:all`) y `apps/backend-api/.env` listos, crea las cuentas de prueba en Clerk:

```bash
cd apps/backend-api
bun run usuarios:prueba
```

Desde la raíz, arranca con los ids de esas cuentas y carga los datos. El segundo comando borra los datos que haya en la base de Docker:

```bash
docker compose --env-file .env --env-file apps/backend-api/.env.local up --build -d
docker compose exec backend-api bun run seed:demo --force
```

Los correos y contraseñas quedan en `credenciales-locales.md`, que git ignora.

> Detalle de comandos, variables y flujo de trabajo en [docs/SETUP_AND_COMMANDS.md](docs/SETUP_AND_COMMANDS.md).

---

## 🔐 Acceso admin

El panel `/dashboard/admin` está protegido por rol. Un usuario es admin cuando su `publicMetadata.role` en Clerk es `"admin"`. Con `NODE_ENV=production` (el caso de Docker), `/admin/*` exige además **2FA** (`REQUIRE_ADMIN_MFA`), configurable desde la propia página de Seguridad del panel.

> Cómo conceder el rol, cómo llega al backend y el detalle de la 2FA: ver la sección ampliada más abajo.

## 🧪 QA

| Nivel | Herramienta | Dónde se ejecuta |
|---|---|---|
| Unitarias y API | Bun | Local y GitHub Actions |
| Navegador | Playwright | Local y GitHub Actions |
| Colección de API | Postman y Newman | Local y GitHub Actions |
| Flujos y permisos por API | Karate | Local |
| Aceptación | Selenium, Serenity BDD y Screenplay | Local |
| Carga | k6 | Local |

Las pruebas usan un entorno aislado con datos fijos: `bun run qa:up`. Qué se cubre, qué no y los
defectos hallados están en el [informe final](qa/informes/informe-final.md) y la
[matriz de trazabilidad](qa/plan/matriz.md).

## 📚 Documentación

| Para | Documento |
|---|---|
| **Retomar el trabajo** | [Estado del proyecto](docs/ESTADO.md) |
| Ramas, commits y PR | [Flujo de trabajo](docs/WORKFLOW.md) |
| Arrancar y probar | [Puesta en marcha](docs/SETUP_AND_COMMANDS.md) · [Stripe en desarrollo](docs/STRIPE_DEV_SETUP.md) |
| Probar a fondo (QA) | [Entorno, plan y casos](qa/README.md) |
| Entender el código | [Arquitectura](docs/ARCHITECTURE.md) · [Endpoints](apps/backend-api/docs/API_ENDPOINTS.md) · [Migraciones](docs/MIGRATION.md) |
| Producto | [PRD](docs/PRD.md) · [Historias de usuario](docs/historias-usuario/index.html) |
| Seguridad | [Configuración](docs/SECURITY_CONFIG.md) · [Reglas del MCP](docs/MCP_SECURITY_RULES.md) · [Correcciones](apps/backend-api/docs/SECURITY_FIXES.md) |

## 🗺️ Rutas principales

| Ruta | Descripción | Acceso |
|------|-------------|--------|
| `/` | Landing | Público |
| `/catalog` | Catálogo con mapa | Auth |
| `/lands/:id` | Detalle de terreno | Público |
| `/dashboard` | Panel del usuario | Auth |
| `/dashboard/admin` | Panel de administración | Admin |

---

<details>
<summary><strong>Detalle: acceso admin, rol y 2FA</strong></summary>

### Conceder rol admin real

1. **Cuenta de prueba:** `bun run usuarios:prueba` en `apps/backend-api` crea en Clerk un admin y tres usuarios (solo en desarrollo).
2. **Cualquier cuenta:** en el [Dashboard de Clerk](https://dashboard.clerk.com) → Users → (usuario) → **Metadata → Public**, agrega `{ "role": "admin" }` y guarda. Al re-loguear, tendrá acceso al panel.

> Los usuarios `role:"admin"` creados por `apps/backend-api/src/db/seed.ts` (emails `@terrashare.test`) son datos de relleno; **no permiten iniciar sesión** porque no existen como identidades en Clerk.

### Cómo llega el rol al backend

El token de sesión por defecto de Clerk **no incluye `public_metadata`**, así que el backend no lee el rol de los claims. `resolveClerkAuthUser` consulta la **Clerk Backend API** (con `CLERK_SECRET_KEY`, cacheada 5 min) para obtener rol y estado de 2FA.

- **`CLERK_SECRET_KEY` es obligatoria** para reconocer a un admin real: sin ella, todos llegan como `role:"user"` y `/api/v1/admin/*` responde `403`.
- Alternativa: añadir un claim `role` (o `public_metadata`) al token vía **JWT template / custom session claims** en Clerk; con el claim presente, el backend no consulta la API.

### MFA para admins

`requireAdmin` puede exigir 2FA en `/admin/*` según `REQUIRE_ADMIN_MFA`:

- **Producción:** activo por defecto — un admin sin 2FA recibe `403 MFA_REQUIRED`.
- **Fuera de producción:** desactivado por defecto.

El estado de 2FA se lee del usuario real en Clerk (`twoFactorEnabled`), no de un claim.

</details>

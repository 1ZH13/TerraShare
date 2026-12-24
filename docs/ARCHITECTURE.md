# Arquitectura

```mermaid
flowchart LR
    U[Navegador] --> WEB[apps/web]
    WEB -->|HTTP /api/v1| API[apps/backend-api]
    AG[Cliente MCP] -->|stdio| MCP[apps/mcp-server]
    API --> DB[(MongoDB)]
    MCP --> DB
    WEB --> CLERK[Clerk]
    API --> CLERK
    API <-->|API y webhooks| STRIPE[Stripe]
```

## Módulos

| Ruta | Qué es |
|---|---|
| `apps/web` | Web única: portada, catálogo, cuenta de usuario y panel admin. TanStack Start en modo SPA sobre Vite. |
| `apps/backend-api` | API con las reglas de negocio, la validación y los permisos. Bun + Hono + Mongoose. |
| `apps/mcp-server` | Expone el dominio como herramientas MCP. Va directo a MongoDB, pero reutiliza modelos y permisos de la API (`@backend/*`). |
| `packages/shared` | Tipos y esquemas Zod comunes a la web y la API. |
| `docker-compose.yml` | Levanta web, API y MongoDB en local. |
| `scripts/` | Utilidades de mantenimiento. |

## Dónde va cada cosa

**API (`apps/backend-api/src`)**
- `routes/`: un archivo por recurso. Validan con Zod y responden con `lib/api-response`.
- `lib/auth-helpers.ts`: matriz de permisos `can*`. Una regla de acceso nueva va
  aquí, no en la ruta, para que también la aplique el servidor MCP.
- `db/schemas.ts`: modelos. `migrations/`: cambios de esquema ([guía](MIGRATION.md)).
- `store/in-memory-db.ts`: caché de usuarios ya autenticados; se vacía al
  reiniciar. Los datos de verdad están en MongoDB.

**Web (`apps/web/src`)**
- `routes/`: rutas por archivo; solo montan guardas, layout y página.
- `pages/`: pantallas. `components/`: piezas reutilizables; `components/ui`, el sistema visual.
- `services/api.ts`: única puerta a la API; adjunta la sesión.
- `lib/`: lógica sin interfaz, con sus pruebas al lado.

## Identidad y permisos

- Clerk gestiona las cuentas. La web envía el token y la API lo valida; el id de
  usuario es el de Clerk.
- Hay dos roles, `user` y `admin`. Propietario y arrendatario no son roles:
  dependen de a quién pertenece cada terreno o solicitud.
- En desarrollo se puede simular un usuario con cabeceras ([puesta en marcha](SETUP_AND_COMMANDS.md)).

## Recorrido de un trato

```mermaid
stateDiagram-v2
    [*] --> pending_owner: solicitud u oferta
    pending_owner --> approved: acepta el dueño
    pending_owner --> rejected
    pending_owner --> cancelled
    approved --> pending_payment: inicia el pago
    pending_payment --> paid: confirma Stripe
```

Al confirmarse el pago se genera el contrato: `draft` → (firma) → `active` →
(cierre del propietario) → `completed`, y entonces ambas partes pueden reseñarse.

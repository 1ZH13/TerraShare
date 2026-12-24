# TerraShare MCP Server

Servidor **MCP (Model Context Protocol)** que expone el dominio de TerraShare como
*tools* consumibles por clientes MCP.

Las tools se registran en `src/server.ts`. Las sensibles piden confirmación: ver
[reglas de seguridad](../../docs/MCP_SECURITY_RULES.md).

## Arquitectura

- Runtime **Bun** (alineado con `apps/backend-api`).
- SDK oficial `@modelcontextprotocol/sdk` (TypeScript).
- **Reutiliza** del backend los datos (`@backend/db/*`) y las reglas de negocio
  (`@backend/lib/*`): lo que cambia en la API cambia aquí. La misma `MONGODB_URI`.
- Cada tool valida su entrada con Zod y devuelve `structuredContent`.

## Ejecutar

```bash
cd apps/mcp-server
bun install
MONGODB_URI="mongodb://127.0.0.1:27017/terrashare" bun run start
```

El servidor habla por **stdio**: stdout es el canal del protocolo, así que todo lo
que se escribe en consola va a stderr. Termina solo cuando el cliente se desconecta.

## Variables de entorno

| Variable | Requerida | Descripción |
|----------|-----------|-------------|
| `MONGODB_URI` | recomendado | Misma BD que el backend. Default: `mongodb://127.0.0.1:27017/terrashare`. |
| `MCP_ACTING_USER_ID` | para tools con permisos | `clerkUserId` del usuario en cuyo nombre actúa el servidor. Su rol y su estado se leen de Mongo en cada llamada. Sin él, o si no existe, solo funcionan las tools públicas. |
| `MCP_ALLOW_SIGN` | opcional | `false` desactiva la firma de contratos. |
| `MCP_ALLOW_REFUND` | opcional | `false` desactiva los reembolsos. |
| `MCP_REFUND_MAX` | opcional | Importe máximo reembolsable por MCP; por encima hay que usar el panel. |
| `STRIPE_SECRET_KEY` | opcional | Sin una clave real, los pagos y reembolsos se simulan. |
| `STRIPE_PLATFORM_FEE_BPS` | opcional | Comisión en puntos básicos; la misma que el backend (default `500`). |
| `WHATSAPP_CONTACT_ENABLED` | opcional | `true` permite `get_external_contact`. |
| `MCP_API_KEY` | opcional | Si se define, activa la autenticación por API key (para transportes remotos). |
| `MCP_PROVIDED_KEY` | si hay `MCP_API_KEY` | Key que aporta el proceso que lanza el servidor; debe coincidir. |

En uso local por stdio la confianza es del proceso que lo lanza; la API key está
pensada para el transporte remoto (HTTP/SSE), a añadir después.

## Identidad y permisos

Las tools que exponen o mutan datos con permisos usan los helpers `can*` del
backend (reexportados en `src/permissions.ts`), que necesitan saber **quién
actúa**. Ese usuario se configura con `MCP_ACTING_USER_ID` (su `clerkUserId`); el
servidor lee su rol y su estado de Mongo **en cada llamada** y los expone como
`ctx.actingUser`: un bloqueo o un cambio de rol surten efecto al momento, también
entre la vista previa y la confirmación.

Cada tool declara su acceso con `requires`:

| `requires` | Significado |
|------------|-------------|
| `"public"` (default) | No requiere identidad (p. ej. `search_lands`). |
| `"user"` | Requiere `MCP_ACTING_USER_ID` (usuario activo, no bloqueado). |
| `"admin"` | Requiere que ese usuario tenga rol `admin`. |

El andamiaje (`src/tools/define-tool.ts`) aplica esta puerta automáticamente y
devuelve un error legible si no se cumple.

## Errores y listados

- Al cliente solo llegan los errores de negocio (`ToolError`) y los de validación.
  Cualquier otro fallo da un mensaje genérico y su detalle queda en stderr.
- Los listados aceptan `page` y `pageSize` (50 por defecto, 100 como máximo) y
  devuelven el `total` real. En `get_chat_messages` la página 1 es la más reciente.

## Pagos

`create_payment_session` continúa la sesión que ya estaba abierta si el importe y la
moneda no cambiaron; si no, la caduca antes de crear otra. Las llamadas de una misma
solicitud van en serie, también con las de la API: comparten un bloqueo en Mongo que
caduca solo si un proceso se cae.

## Cómo construir una tool

Cada tool es independiente. Pasos:

1. Copia `src/tools/_template.ts` a `src/tools/<mi-tool>.ts`.
2. Define el `inputSchema` (shape Zod, con `.describe()` en cada campo).
3. Escribe la lógica en el `handler(args, ctx)`:
   - Usa `ctx.actingUser` (garantizado si `requires` es `"user"`/`"admin"`).
   - Aplica permisos por recurso con los helpers de `../permissions`
     (p. ej. `canMutateLand(ctx.actingUser!, land)`).
   - Lanza `ToolError("mensaje")` para errores de negocio (se devuelven como
     resultado de error, sin tumbar el servidor).
   - Devuelve un objeto plano (se serializa a JSON + `structuredContent`).
4. Regístrala añadiéndola al array `TOOLS` de `src/server.ts`.
5. Añade `src/tools/<mi-tool>.test.ts` (el preload levanta Mongo en memoria y
   siembra terrenos/usuarios; ver `search-lands.test.ts` y `define-tool.test.ts`).

No copies reglas de la API: si una vive en una ruta, muévela a
`apps/backend-api/src/lib` y úsala desde los dos sitios. No importes
`@backend/config/env`, que exige la configuración de Clerk; pasa los valores como
parámetros. Si la acción tiene vista previa, comparte con ella las comprobaciones.

## Conectar un cliente MCP

Añade el servidor a la configuración MCP del cliente, normalmente `.mcp.json`
(plantilla: `.mcp.json.example` en la raíz):

```json
{
  "mcpServers": {
    "terrashare": {
      "command": "bun",
      "args": ["run", "C:/ruta/al/repo/apps/mcp-server/src/index.ts"],
      "env": {
        "MONGODB_URI": "mongodb://127.0.0.1:27017/terrashare",
        "MCP_ACTING_USER_ID": "<clerkUserId opcional para tools con permisos>"
      }
    }
  }
}
```

Tras reiniciar el cliente, la tool `search_lands` aparecerá disponible.

## Tools

| Tool | HU | Estado |
|------|-----|--------|
| `search_lands` | HU-63 | ✅ implementada |
| `create_land` | HU-65 | ✅ implementada |
| `create_rental_request` | HU-70 | ✅ implementada |
| `create_contract` | HU-73 | ✅ implementada |
| `create_payment_session` | HU-77 | ✅ implementada |
| `refund_payment` | HU-80 | ✅ implementada |
| `moderate_land` | HU-90 | ✅ implementada |
| `manage_user_status` | HU-91 | ✅ implementada |
| `get_analytics_overview` | HU-88 | ✅ implementada |
| `get_land` | HU-64 | ✅ implementada |
| `set_land_status` | HU-67 | ✅ implementada |
| `list_my_lands` | HU-68 | ✅ implementada |
| `list_rental_requests` | HU-71 | ✅ implementada |
| `get_contract` | HU-76 | ✅ implementada |
| `get_payment_status` | HU-78 | ✅ implementada |
| `list_payments` | HU-79 | ✅ implementada |
| `list_chats` | HU-81 | ✅ implementada |
| `get_chat_messages` | HU-82 | ✅ implementada |
| `capture_lead` | HU-86 | ✅ implementada |
| `list_leads` | HU-87 | ✅ implementada |
| `list_audit_events` | HU-92 | ✅ implementada |
| `list_notifications` | HU-85 | ✅ implementada |
| `mark_notification_read` | HU-85 | ✅ implementada |
| `update_land` | HU-66 | ✅ implementada |
| `delete_land` | HU-69 | ✅ implementada |
| `update_rental_request_status` | HU-72 | ✅ implementada |
| `sign_contract` | HU-74 | ✅ implementada |
| `complete_contract` | HU-75 | ✅ implementada |
| `send_message` | HU-83 | ✅ implementada |
| `get_external_contact` | HU-84 | ✅ implementada |
| `get_owner_analytics` | HU-89 | ✅ implementada |

## Tests

```bash
bun test        # tools + auth + E2E (cliente MCP real contra Mongo en memoria)
bun run typecheck
```

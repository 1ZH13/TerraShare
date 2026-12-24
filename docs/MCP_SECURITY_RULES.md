# TerraShare — Reglas de seguridad para tools sensibles del MCP

> Decisiones acordadas para **endurecer** (no eliminar) las tools del servidor MCP que ejecutan
> acciones legales, financieras, de moderación o destructivas en nombre del usuario.
> El objetivo es que un cliente MCP no pueda ejecutar acciones irreversibles sin control humano.

---

## Capas de seguridad (legenda)

| Capa | Nombre | Qué hace |
|------|--------|----------|
| **A** | Confirmación | Exige `confirm: true` en la llamada. Barrera mínima. |
| **B** | Preview en 2 pasos | 1ª llamada devuelve un resumen de la acción + un `confirmationToken`; la acción solo procede si la 2ª llamada trae ese token. Evita ejecuciones "a ciegas". |
| **C** | Restringir rol/ownership | Verificación estricta de que el `actingUser` es realmente la parte autorizada (owner/tenant/admin). |
| **D** | Límites/umbrales | La acción se bloquea o exige doble confirmación por encima de cierto valor. |
| **E** | Notificar al usuario | Cada ejecución notifica a los afectados (defensa en profundidad + trazabilidad). |
| **F** | Interruptor por config | Env var para desactivar la tool en despliegues sensibles. |
| **G** | Solo-preparar | La tool no ejecuta la acción irreversible, solo la prepara (ej.: devolver un link, no cobrar). |

> Estado: todas las reglas de este documento están implementadas. Donde hay vista previa (**B**), el
> `confirmationToken` sustituye a `confirm: true`. El rol y el estado del usuario se comprueban en las
> dos llamadas, y la vista previa valida lo mismo que la acción.

---

## Reglas por tool

### 🖋️ `sign_contract` (HU-74) — Firmar contrato
**Capas: B + C + E + F**
- **B:** la 1ª llamada devuelve los términos del contrato + `confirmationToken`; la firma solo procede con ese token.
- **C:** verificar estrictamente que `actingUser` es `owner` o `tenant` del contrato.
- **E:** notificación a ambas partes al firmarse vía cliente MCP.
- **F:** `MCP_ALLOW_SIGN=false` para desactivar la firma por MCP.

### 💸 `refund_payment` (HU-80) — Reembolsar pago (admin)
**Capas: B + D + E + F**
- **B:** preview con el monto y el pago a reembolsar antes de ejecutar.
- **D:** por encima de `MCP_REFUND_MAX` se rechazan; hay que usar el panel de administración.
- **E:** notificar al arrendatario que pagó.
- **F:** `MCP_ALLOW_REFUND=false` para desactivar reembolsos por MCP.
- Un reembolso total cancela además el contrato en borrador o activo y la solicitud, igual que en la API.

### 💳 `create_payment_session` (HU-77) — Crear sesión de pago
**Capas: A + C + G**
- **A:** `confirm: true`.
- **C:** verificar que `actingUser` es el arrendatario dueño de la solicitud a pagar.
- **G:** la tool solo devuelve el `checkoutUrl`; nunca cobra ni expone secretos de Stripe.
- Repetir la llamada continúa la sesión abierta: una solicitud no acumula varias páginas de pago.

### 🚫 `manage_user_status` (HU-91) — Bloquear/activar usuario (admin)
**Capas: B + E**
- **B:** preview ("vas a bloquear/activar a <usuario>") antes de ejecutar.
- **E:** notificar al usuario afectado + registrar auditoría. Solo admin, y nunca sobre la propia cuenta.

### 🛡️ `moderate_land` (HU-90) — Moderar terreno (admin)
**Capas: A + E**
- **A:** `confirm: true`.
- **E:** notificar al dueño del terreno. Solo admin.

### 🗑️ `delete_land` (HU-69) — Eliminar terreno
**Capas: B + C + E + soft-delete**
- **B:** preview de lo que se eliminará.
- **C:** solo el dueño o un admin, también para ver la preview.
- **E:** notificar al dueño.
- **soft-delete:** marcar con `deletedAt` (recuperable) en lugar de borrado físico.

### 💬 `send_message` (HU-83) — Enviar mensaje
**Capas: A + marca de transparencia**
- **A:** `confirm: true`.
- **Transparencia:** marcar el mensaje como "enviado vía cliente MCP" (`viaAssistant`) para que el receptor sepa que no fue escrito a mano. Toque ligero (bajo riesgo).

---

## Resumen

| HU | Tool | Capas |
|----|------|-------|
| 74 | `sign_contract` | B + C + E + F |
| 80 | `refund_payment` | B + D + E + F |
| 77 | `create_payment_session` | A + C + G |
| 91 | `manage_user_status` | B + E |
| 90 | `moderate_land` | A + E |
| 69 | `delete_land` | B + C + E + soft-delete |
| 83 | `send_message` | A + transparencia |

`get_payment_status` (HU-78) y el resto de tools de solo lectura no requieren cambios.

---

## Notas de implementación

- El andamiaje `registerTool` (`define-tool.ts`) aplica las capas **A** (confirm), **B** (token de preview)
  y **F** (interruptor), de modo que no se reimplementan en cada tool.
- La capa **E** escribe en el centro de notificaciones de la app (`apps/mcp-server/src/lib/notify.ts`).
  No envía correo.
- Los límites e interruptores (**D** y **F**) se leen en `apps/mcp-server/src/config.ts`.
- Cada tool sensible debe tener tests para: sin `confirm` → error, token inválido → error,
  rol/ownership incorrecto → error, umbral superado → error.

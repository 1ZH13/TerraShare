# Estado del proyecto

Memoria de trabajo: lo que hay que saber para retomar TerraShare sin releerlo
todo. **Leer al empezar una sesión y actualizar al terminarla.** Aquí va solo lo
que no se deduce del código; el detalle vive en los documentos enlazados.

Última actualización: 2026-12-24

## Contexto

- Marketplace de alquiler y venta de terrenos en Panamá.
- El proyecto se ejecuta y se prueba en **local**.

## Normas fijas

- Los nombres de ramas y commits siguen [WORKFLOW.md](WORKFLOW.md).
- Código, commits y documentación en español.

## Decisiones que conviene recordar

| Tema | Decisión |
|---|---|
| Contratos | Firma única: la hace cualquiera de las partes y activa el contrato. Solo el propietario (o un admin) lo completa. Completado y cancelado son definitivos. |
| Reseñas | Solo sobre contratos completados, una por parte. |
| Solicitudes | Nadie salvo un admin marca `paid` a mano: lo hace el pago. Los solapes se comprueban al crear y al aprobar. |
| Pagos | La verdad la tiene Stripe, por webhook o por `/payments/confirm`. Un evento tardío no revierte un pago ya resuelto. |
| Terrenos | Un borrador solo lo leen su dueño y los administradores. El borrado es lógico, igual en la API y en el servidor MCP. |
| Visitantes | Ven el catálogo, las fichas, el mapa y el comparador, pero no quién es el dueño. |
| Usuarios bloqueados | El bloqueo vive en Mongo, no en memoria ni en Clerk. Sus terrenos dejan de publicarse. |
| Pruebas E2E | No necesitan la API: en el CI apuntan a un puerto local sin servicio. |

## Pendiente

- Sin probar: un cobro con dinero real. `bun run qa:pago` usa Stripe en modo de prueba.
- `BACKUP_ENCRYPTION_KEY` es opcional: sin ella no hay respaldos desde el panel.

## Trampas conocidas

- `VITE_*` se incrusta al construir la web: cambiarla exige reconstruir.
- `apps/web/src/routeTree.gen.ts` lo genera el build; sin él fallan los tipos.
- Con Docker la API corre como producción: sin `CORS_ALLOWED_ORIGINS` la web no
  conecta, y el panel admin exige 2FA salvo `REQUIRE_ADMIN_MFA=false`.
- `bun run seed:demo` **borra** los datos de negocio antes de sembrar.

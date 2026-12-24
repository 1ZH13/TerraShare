# Flujo de trabajo

Proyecto personal: una sola persona desarrolla, revisa y fusiona.

## Ramas

Salen siempre de `main` y se borran al fusionarlas.

| Tipo | Formato | Ejemplo |
|---|---|---|
| Funcionalidad | `feature/<módulo>/<issue>-<slug>` | `feature/web/8-filtro-precio` |
| Corrección | `fix/<issue>-<slug>` | `fix/12-solape-de-fechas` |
| Mantenimiento | `chore/<slug>` | `chore/actualizar-dependencias` |

- Módulos: `web`, `backend-api`, `mcp-server`, `shared`.
- El slug va en minúsculas, sin tildes y con guiones, y describe el cambio.

## Commits

`tipo(ámbito): resumen en español`, con `feat`, `fix`, `docs`, `chore`, `ci`,
`test` o `refactor`. Si el motivo no es evidente, se explica en el cuerpo.

## Ciclo

1. Abrir un issue con el alcance y los criterios de aceptación.
2. Crear la rama y trabajar en cambios pequeños.
3. Pasar en local `bun run test` y los `typecheck` de lo que se haya tocado.
4. Actualizar [ESTADO.md](ESTADO.md) y la documentación afectada.
5. Abrir el PR con `Closes #<issue>` en la descripción: el CI lo exige.
6. Con el CI en verde, *squash merge*.

## Protección de `main`

GitHub exige CI en verde y una aprobación. Nadie puede aprobar su propio PR, así
que trabajando en solitario hay que quitar ese requisito en *Settings → Branches*
o fusionar con el permiso de administrador.

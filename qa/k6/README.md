# Carga con k6

`bun run qa:k6` mide el catálogo y el detalle de un terreno. Solo funciona contra el entorno de
QA de este equipo: rechaza cualquier otra dirección. No incluye el inicio de sesión, que es de Clerk.

Necesita `qa:up` en marcha y [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/). Tarda
unos 2 minutos; el informe queda en `qa/informes/k6.html`. Una sola carga: `bun run qa:k6 normal`.

## Datos

Mientras dura, el catálogo pasa de 36 a unos 5 000 terrenos y al terminar se quitan. Con 36 no se
nota si una consulta los recorre todos.

Cada visita hace una petición: 40 % portada del catálogo, 20 % filtro por provincia, 10 % opciones
de los filtros y 30 % detalle.

## Cargas y umbrales

| Carga | Qué simula | Mediana | p95 | Sin enviar |
|---|---|---|---|---|
| Humo | 1 persona sin pausas, 10 s | < 50 ms | < 200 ms | 0 |
| Normal | 30 peticiones por segundo, 40 s | < 50 ms | < 500 ms | < 60 |
| Pico | Sube a 80 por segundo y baja, 45 s | < 100 ms | < 1 000 ms | < 150 |

En todas, menos del 1 % de errores. «Sin enviar» cuenta las peticiones que k6 no pudo lanzar a
tiempo porque las anteriores no habían vuelto: si crece, el sistema no da abasto.

Salen de medir en este portátil (8 núcleos lógicos, 4 GB para Docker), con el catálogo ampliado:

| Medida base | Mediana | p95 |
|---|---|---|
| Humo, 3 veces | 8–11 ms | 34–37 ms |
| Normal, 7 veces | 6–12 ms | 23–253 ms |
| Pico, 4 veces | 9–13 ms | 50–424 ms |

La mediana apenas cambia entre ejecuciones y es la que delata una regresión. El p95 depende de
pausas de uno o dos segundos del propio equipo, así que su umbral deja más margen. Son límites para
comparar versiones en esta máquina, no una promesa de rendimiento en un servidor.

## Cuello de botella corregido

El catálogo leía todos los terrenos publicados en cada visita para ordenarlos y quedarse con 12.
Ahora ordena y pagina MongoDB, con un índice por estado y fecha y otro por estado y provincia.
El filtro por área tiene el suyo: contar los resultados bajó de 18 a 3 ms.

| Con unos 5 000 terrenos | Antes | Después |
|---|---|---|
| Portada, una petición cada vez (mediana) | 244 ms | 15 ms |
| Terrenos leídos para la portada | 5 032 | 12 |
| Carga normal, mediana | 3,2 s | 10 ms |
| Carga normal, p95 | 15 s | 46 ms |
| Peticiones por segundo atendidas, de 30 | 7,7 | 29,7 |

Con el código anterior, `qa:k6 normal` falla; con el actual, pasa.

Siguen recorriendo muchos terrenos la búsqueda por texto, la búsqueda por distancia y el total de
resultados. No se han medido con carga.

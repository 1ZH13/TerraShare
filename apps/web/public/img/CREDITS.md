# Imágenes estáticas de la web

## `landing-hero.jpg`

Foto del hero del landing. Reemplaza al recuadro gris que rotulaba
«Foto — potrero / cultivo al amanecer».

- **Origen**: [Unsplash](https://unsplash.com), `photo-1560493676-04071c5f467b`
  («rows of green crops in field at sunset»).
- **Licencia**: [Licencia Unsplash](https://unsplash.com/license) — uso gratuito,
  también comercial, sin permiso previo. Atribución no obligatoria.
- **Obtenida con**: `scripts/fetch-demo-photos.sh`, a 1400 px de ancho y calidad
  72. El hero se pinta a ~514×548 px CSS, así que ese ancho cubre pantallas de
  densidad doble sin pixelarse.

A diferencia de las fotos de terreno, esta es decorativa y **no** viene de la
base de datos: es parte del diseño de la página, no un dato de ninguna
publicación.

## Límites de las provincias

`public/panama-provinces.geojson`: límites administrativos de 2023 del Instituto
Nacional de Estadística y Censo (INEC), publicados por OCHA en
[Humanitarian Data Exchange](https://data.humdata.org/dataset/cod-ab-pan) con
licencia CC BY-IGO. Modificados: simplificados al 15 % de los vértices y con los
nombres que usa la aplicación.

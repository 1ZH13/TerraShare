# QA de TerraShare

Entorno de pruebas aislado: web, API y MongoDB con datos que se repiten siempre.

## Uso

Requisitos: Docker en marcha, Node y las claves de Clerk en `.env` (ver `.env.example`).

| Comando | Qué hace |
|---|---|
| `bun run qa:up` | Construye, siembra y levanta todo. Sirve también para probar cambios de código |
| `bun run qa:reset` | Vuelve a los datos iniciales sin reconstruir |
| `bun run qa:down` | Borra contenedores, datos e imágenes de `terrashare-qa`, y nada más |
| `bun run test:e2e:qa` | Pruebas de Playwright contra este entorno |
| `bun run qa:postman` | Colección de Postman con Newman |
| `bun run qa:karate` | Flujos de alquiler y permisos por API con Karate |
| `bun run qa:selenium` | Recorridos en Edge con Selenium, Serenity BDD y Screenplay |
| `bun run qa:k6` | Carga sobre el catálogo con k6 ([detalle](k6/README.md)) |
| `bun run qa:matriz` | Comprueba los enlaces y requisitos de la matriz |

Lanza las pruebas de una en una: comparten las mismas personas y se estorbarían.

| Servicio | Dirección |
|---|---|
| Web | http://localhost:8180 |
| API | http://localhost:3400/api/v1 |
| MongoDB (Compass) | `mongodb://127.0.0.1:27019/terrashare_qa` |

Usa siempre estos comandos y no `docker compose` a mano: `COMPOSE_PROJECT_NAME` del
`.env` haría que se mezclara con los contenedores de la aplicación.

## Datos fijos

Los datos cuelgan del `2026-12-01T12:00:00Z` (`SEED_BASE_DATE`), así que ids, fechas y
fotos no cambian. `qa:reset` imprime una huella de la base: si dos ejecuciones dan
huellas distintas sin haber tocado los datos de prueba, algo dejó de ser repetible.

Las visitas y contratos «futuros» lo son respecto a esa fecha. Para crear solicitudes
nuevas usa fechas lejanas, por ejemplo de 2030.

## Actuar como cada persona

Sin Clerk, envía la cabecera `x-dev-user-id`:

| Persona | `x-dev-user-id` |
|---|---|
| Visitante | *(sin cabecera)* |
| Dueño | `demo_main` |
| Interesado | `demo_bob` |
| Tercero ajeno | `demo_diego` |
| Administrador | `demo_admin` |
| Usuario bloqueado | `demo_user_08` |

El rol, el perfil y el bloqueo salen de la base. Este acceso solo existe fuera de
producción: con `NODE_ENV=production` la API se niega a arrancar si está activo.

En el navegador se entra con las cuentas de prueba de Clerk. En QA empiezan de cero,
sin los datos de `demo_main` ni `demo_bob`.

La API de QA usa un Clerk simulado (`CLERK_SIMULATED`), así que eliminar una cuenta aquí
nunca borra una real. En producción la API no arranca con esa opción.

## Límite de peticiones

Aquí está en 100 000 por minuto para no estorbar a las pruebas de carga; en la
aplicación son 100 por IP y 200 por usuario. Para probar el límite real:

```sh
QA_RATE_LIMIT_IP_PER_MINUTE=100 bun run qa:reset
```

## Pagos

El entorno no lleva claves de Stripe. Se puede simular el resultado de un pago con
`POST /webhooks/stripe` sin firma, que solo se acepta fuera de producción.

El pago con tarjeta se prueba aparte, contra Stripe en modo de prueba:

```sh
bun run qa:pago
```

- Necesita Stripe CLI y, en el `.env` de la raíz, `STRIPE_SECRET_KEY` y
  `VITE_STRIPE_PUBLISHABLE_KEY`. No hace falta iniciar sesión en Stripe CLI.
- Solo acepta claves `sk_test_` y `pk_test_` de la cuenta de TerraShare. Sin ellas avisa de
  que **no se ejecutó** y termina con error (código 2).
- Reinicia los datos de QA y, al acabar, vuelve a dejar QA sin claves de Stripe. Si se
  interrumpe, ejecuta `bun run qa:up`.
- Cada pasada crea 3 cobros de prueba y 1 reembolso, y tarda unos 3 minutos. No reintenta.
- Los avisos los envía Stripe de verdad. La prueba puede retenerlos para entregarlos tarde
  o repetidos.

## Postman

La primera vez, instala Newman en el proyecto con `cd qa && bun install`. Después,
`bun run qa:postman` ejecuta la colección y deja el informe en `qa/informes/postman.html`.

Para usarla en la aplicación de Postman, importa los dos archivos de `qa/postman` y elige
el entorno «TerraShare QA (local)». Ejecútala entera y en orden: cada grupo usa lo que
crearon los anteriores. Crea sus propios datos, así que se puede repetir sin reiniciar.

## Karate

Necesita Java 21 y `JAVA_HOME`; Maven se descarga solo la primera vez. El informe queda en
`qa/karate/target/karate-reports/karate-summary.html`.

- `alquiler`: el alquiler completo, fechas que se pisan, rechazo y cancelación.
- `catalogo`: el filtro por área.
- `permisos`: qué recibe cada una de las seis personas ante cada recurso.
- `comun`: pasos que reutilizan los demás. Cada escenario crea su terreno, así que se
  ejecutan en paralelo y se pueden repetir sin reiniciar.

Para lanzar contra otra dirección: `bun run qa:karate -Dapi.url=http://localhost:3400/api/v1`.

## Selenium y Screenplay

Necesita Java 21, Edge y las cuentas de prueba de Clerk (`bun run usuarios:prueba`). El
informe queda en `qa/selenium/target/site/serenity/index.html`, con capturas si algo falla.

| Carpeta | Contenido |
|---|---|
| `actores` | Quién participa: Marta (dueña), Bob (interesado), Alice y Vero (administradora) |
| `habilidades` | Tener una cuenta y usar la API con su sesión |
| `tareas` | Lo que hacen: publicar, solicitar, responder, firmar |
| `preguntas` | Lo que ven en la web o quedó guardado en la API |
| `pantallas` | Dónde está cada elemento, por `data-testid` |
| `objetivos` | Los recorridos |

Las sesiones se abren con un pase de un solo uso de Clerk, sin escribir contraseñas; solo
funciona con una clave de desarrollo. En QA, la única administradora es la cuenta
`SEED_ADMIN_CLERK_ID` del `.env`.

Un solo recorrido: `bun run qa:selenium -Dit.test=AccesoTest#panelReservado`. Para ver el
navegador, quita `headless=new` de `serenity.conf`.

## Identificadores para pruebas

Los elementos de los flujos críticos llevan `data-testid` con la forma
`pantalla-elemento-tipo`, en inglés y minúsculas:

- `publish-title-input`, `reserve-submit-button`, `payment-error`.
- Tipos: `input`, `select`, `button`, `link`, `switch`, `status`, `title`, `error`.
- En listas, la fila lleva el id del dato, `received-request-<id>`, y dentro los
  nombres son fijos: `received-request-approve-button`.

No uses clases CSS ni textos como selector cuando exista un `data-testid`.
`<html data-app-ready>` indica que la página ya atiende clics.

## Documentos

- [Plan de pruebas](plan/plan-de-pruebas.md)
- [Casos](plan/casos.md)
- [Matriz de trazabilidad](plan/matriz.md)
- [Defectos](plan/defectos.md)
- [Informe final](informes/informe-final.md)

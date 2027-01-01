# Despliegue

`deploy/compose.yaml` levanta la instancia completa: PostgreSQL, migraciones, el
backend y Caddy, que obtiene el certificado HTTPS y sirve el frontend.

> Probado solo en local, con Docker Desktop y un certificado interno de Caddy
> (último ensayo completo, 2027-01-01: arranque desde una copia limpia, cuenta,
> subidas, copia, restauración sobre volúmenes vacíos y reconstrucción).
> **Nunca se ha desplegado en un servidor ni con un dominio público.**

## Antes de empezar

- El dominio es definitivo: cambiarlo rompe la identidad federada.
- Empieza con una base de datos vacía; no reutilices la de desarrollo.
- El dominio apunta al servidor y los puertos 80 y 443 están abiertos.
- Hacen falta Docker con Compose y el código del repositorio. Node no es necesario:
  ffmpeg y el resto van dentro de las imágenes.
- Nada más puede estar usando los puertos 80 y 443. Si el servidor ya tiene otro proxy
  (nginx, Apache) con más sitios, esta configuración no sirve tal cual.

## Llevar el código al servidor

Sin repositorio remoto, con los cambios ya confirmados:

```bash
git bundle create neurea.bundle main      # en el equipo de desarrollo
git clone -b main neurea.bundle neurea # en el servidor
```

No copies la carpeta entera: llevarías los `.env` de desarrollo y de ensayo.

## Si el dominio ya sirve otra instancia

Esta aplicación no importa nada de Pleroma, Mastodon ni ningún otro programa, así que
sustituir uno **no se puede deshacer de cara al resto del Fediverso** una vez que la
nueva federe: cambian la dirección y las claves del actor, y se pierden seguidores,
publicaciones y enlaces. Guarda antes una copia completa de la instancia anterior.

## Primera vez

```powershell
docker run --rm -v "${PWD}:/repo" -w /repo node:26-bookworm-slim node scripts/setup-env.mjs --deploy tu-dominio.example
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d --build --wait
docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm app node dist/modules/identity/cli/account.js create
```

La última orden pide el usuario, la contraseña y el nombre de la instancia. El usuario
y el dominio forman tu dirección (`@usuario@tu-dominio.example`) y no se pueden cambiar;
el nombre, la descripción y el logotipo se cambian después en **Configuración → Instancia**.

Guarda `KEY_ENCRYPTION_KEY` (en `deploy/.env`) fuera del servidor. Con el contenedor,
el archivo queda a nombre de root.

Si activas la verificación en dos pasos y pierdes el móvil y los códigos de
recuperación, se desactiva desde el servidor:

```powershell
docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm app node dist/modules/identity/cli/account.js disable-2fa
```

## Comprobar

- `https://tu-dominio.example/api/health/ready` responde.
- Puedes entrar, publicar y subir una foto y un audio o vídeo.
- Desde una cuenta de Mastodon: buscarte, seguirte, contestar y mandar un mensaje
  directo. Es la primera prueba real; anota el resultado en
  [interoperabilidad.md](interoperabilidad.md).

Para actualizar, trae el código nuevo y repite la segunda orden; las migraciones se
aplican solas. Haz antes una copia.

## Actualizar a una versión nueva

Mira antes el [CHANGELOG](../CHANGELOG.md) y haz una copia (ver abajo). En el servidor,
desde un clon del repositorio:

```bash
git fetch --tags
git checkout v0.2.0
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d --build --wait
```

Las migraciones de la base de datos se aplican solas. `/nodeinfo/2.1` muestra la versión
que está funcionando. Volver a una versión anterior puede exigir restaurar la copia.

## Copia y restauración

Los scripts leen las mismas variables que Docker Compose:

```bash
export COMPOSE_FILE=deploy/compose.yaml COMPOSE_ENV_FILES=deploy/.env
node scripts/backup.mjs
```

Para restaurar sobre la instancia, para antes la aplicación. En un servidor nuevo,
recupera `deploy/.env` y haz primero el arranque de "Primera vez", sin crear la cuenta.

```bash
docker compose stop web app
node scripts/restore.mjs backups/ARCHIVO.dump --force
docker compose up -d --wait
```

Sin Node en el servidor, ejecútalos desde un contenedor:

```bash
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD:/repo" -w /repo \
  -e COMPOSE_FILE=deploy/compose.yaml -e COMPOSE_ENV_FILES=deploy/.env \
  docker:cli sh -c 'apk add -q nodejs && node scripts/backup.mjs'
```

El socket de Docker da control total del servidor: úsalo solo para esto.

## Ensayo en local

Con `node scripts/setup-env.mjs --deploy localhost:8443`, pon en `deploy/.env`
`HTTP_PORT=8080`, `HTTPS_PORT=8443` y `BIND_ADDRESS=127.0.0.1`. El navegador avisará
del certificado interno.

## Código fuente (AGPL-3.0)

NodeInfo anuncia dónde está el código. Sin configurar nada es
`https://github.com/tarteka/neurea`; si modificas el programa, publica tu versión y
pon su dirección en `deploy/.env`:

```
SOURCE_URL=https://ejemplo.org/tu-usuario/neurea
```

Después repite la segunda orden de «Primera vez».

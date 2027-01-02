# Desarrollo

[English](development.md) · **Español**

## Requisitos

- Node.js 26 LTS
- pnpm 12
- Docker con Docker Compose (en Windows, Docker Desktop en marcha)
- ffmpeg, para subir audio o vídeo (quita sus metadatos). La imagen de producción ya
  lo incluye; en local: `winget install Gyan.FFmpeg.Essentials` en Windows o el paquete
  `ffmpeg` de la distribución en Linux. Sin él se rechazan esos archivos.

## Instalación

```
pnpm install
```

```
pnpm run setup
```

```
pnpm db:up
```

```
pnpm db:migrate
```

```
pnpm account:create
```

```
pnpm dev
```

`pnpm run setup` crea `.env` con una contraseña aleatoria para PostgreSQL y no
sobrescribe uno existente.

- Frontend: <http://localhost:5173>
- Backend: <http://127.0.0.1:3000/api/health/ready>

## Scripts

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Backend y frontend con recarga |
| `pnpm account:create` | Crea la única cuenta (pide usuario, contraseña y nombre de la instancia) |
| `pnpm account:password` | Cambia la contraseña sin saber la anterior y cierra todas las sesiones |
| `pnpm account:disable-2fa` | Desactiva la verificación en dos pasos si se pierden el móvil y los códigos |
| `pnpm build` | Compila ambos |
| `pnpm check` | Formato, lint, tipos, pruebas unitarias y compilación |
| `pnpm test` | Pruebas unitarias |
| `pnpm test:integration` | Pruebas con PostgreSQL (crea la base `*_test`) |
| `pnpm db:up` / `pnpm db:down` | Arranca / para PostgreSQL (conserva los datos) |
| `pnpm db:generate` | Genera una migración a partir de los esquemas |
| `pnpm db:migrate` | Aplica las migraciones pendientes |
| `pnpm backup` | Copia la base de datos en `backups/` |
| `pnpm restore <archivo>` | Restaura una copia (`--force` sustituye una instancia existente) |
| `pnpm format` | Formatea el código |

## Configuración

| Variable | Uso |
| --- | --- |
| `APP_ORIGIN` | Origen público. En producción, `https://`. **No lo cambies después de federar** |
| `HOST`, `PORT` | Dónde escucha el backend |
| `DATABASE_URL` | Conexión de la aplicación |
| `KEY_ENCRYPTION_KEY` | Cifra las claves del actor y la de la verificación en dos pasos. La genera `pnpm run setup` |
| `TEST_DATABASE_URL` | Base de pruebas; el nombre debe acabar en `_test` |
| `SOURCE_URL` | Dónde está publicado el código (por defecto, el repositorio original); se anuncia en NodeInfo y en `/api/instance`; la web no lo muestra |
| `TRUSTED_PROXY` | Dirección del proxy propio (`loopback`, `uniquelocal`, IP o CIDR). Sin definirla se ignora `X-Forwarded-For` |
| `LOG_LEVEL` | `debug`, `info`, `warning` o `error` |
| `POSTGRES_*` | Usados por Docker Compose |

El primer arranque guarda `APP_ORIGIN` en la base de datos. Si luego no coincide,
en producción el backend se niega a arrancar; en desarrollo solo avisa.

## API

| Método y ruta | Sesión | Descripción |
| --- | --- | --- |
| `POST /api/session` | No | Inicia sesión con `{ username, password, code? }` |
| `GET /api/session` | Sí | Sesión actual |
| `DELETE /api/session` | — | Cierra la sesión |
| `PUT /api/session/password` | Sí | Cambia la contraseña y cierra las demás sesiones |
| `GET /api/session/two-factor` | Sí | Estado de la verificación en dos pasos |
| `POST`, `PUT`, `DELETE /api/session/two-factor` | Sí | Prepararla, confirmarla o desactivarla |
| `GET /api/profile` | Sí | Perfil |
| `PATCH /api/profile` | Sí | Nombre, biografía, campos y aprobación de seguidores |
| `GET /api/avatar` | No | Imagen del avatar |
| `PUT /api/profile/avatar` | Sí | Sube JPEG, PNG, WebP o GIF (máx. 5 MB) como cuerpo |
| `DELETE /api/profile/avatar` | Sí | Quita el avatar |
| `GET /api/posts?cursor=&limit=` | Sí | Publicaciones, de más reciente a más antigua |
| `POST /api/posts` | Sí | Publica `{ content, media?, visibility?, contentWarning?, sensitive?, format? }` y, al responder, `inReplyToId` o `inReplyToRemoteId` |
| `PATCH /api/posts/:id` | Sí | Editar texto, adjuntos, aviso y marca de sensible |
| `POST /api/media` | Sí | Subir imagen, audio o vídeo (cuerpo binario) |
| `GET /api/emojis`, `GET /api/emojis/:nombre` | No | Emoticonos propios |
| `PUT`, `DELETE /api/emojis/:nombre` | Sí | Añadir (imagen como cuerpo, con `?category=` opcional) o quitar |
| `GET /api/link-cards/:id/image` | Sí | Miniatura de una vista previa |
| `GET /api/instance/manifest`, `/api/instance/icons/:id` | No | Instalación como aplicación |
| `GET /api/about` | No | Datos de la página «Acerca de» |
| `GET`, `PUT /api/about/settings` | Sí | Texto, reglas, correo y publicación de la moderación |
| `PUT /api/moderation/domains/:dominio/reason` | Sí | Motivo público de un servidor moderado |
| `GET /api/media/:id` | No | Archivo ya publicado (admite `Range`) |
| `GET /api/tags/:tag` | Sí | Publicaciones con una etiqueta |
| `GET /api/timeline` | Sí | Inicio: lo propio y lo de quien sigues |
| `GET /api/accounts/search?q=` | Sí | Buscar una cuenta |
| `GET /api/accounts/:id`, `GET /api/accounts/:id/posts` | Sí | Cuenta remota y lo recibido de ella |
| `PUT`, `DELETE /api/accounts/:id/follow` | Sí | Seguir o dejar de seguir |
| `GET /api/following`, `GET /api/followers` | Sí | Conexiones |
| `PUT`, `DELETE /api/remote-posts/:id/like` y `/boost` | Sí | Favorito y republicación |
| `GET /api/notifications`, `GET /api/notifications/unread` | Sí | Avisos |
| `POST /api/notifications/read` | Sí | Marcarlos como leídos |
| `POST /api/remote-posts/:id/refresh` | Sí | Volver a pedir una publicación ajena a su servidor |
| `DELETE /api/notifications`, `DELETE /api/notifications/:id` | Sí | Borrar todos los avisos o uno |
| `GET`, `POST /api/blocks`; `DELETE /api/blocks/:id` | Sí | Bloqueos |
| `GET /api/health/live`, `GET /api/health/ready` | No | Estado del proceso y de la base |
| `GET /api/messages` | Sí | Mensajes directos enviados y recibidos |
| `GET /api/follow-requests` | Sí | Solicitudes de seguimiento pendientes |
| `PUT`, `DELETE /api/accounts/:id/follower` | Sí | Aceptar, o rechazar y expulsar |
| `GET /api/search/posts?q=` | Sí | Buscar publicaciones |
| `GET /api/conversations/:id` | Sí | Conversación completa; con `?stored=1`, solo lo guardado |
| `GET /api/favourites` | Sí | Publicaciones marcadas como favoritas |
| `PUT`, `DELETE /api/posts/:id/pin`; `GET /api/posts/:id/pin`, `/api/pins` | Sí | Fijar en el perfil, y las fijadas |
| `GET`, `POST /api/lists`; `GET`, `DELETE /api/lists/:id` | Sí | Listas |
| `PUT`, `DELETE /api/lists/:id/members/:accountId` | Sí | Cuentas de una lista |
| `GET /api/lists/:id/posts` | Sí | Publicaciones de una lista |
| `GET /api/followed-tags`; `PUT`, `DELETE /api/followed-tags/:tag` | Sí | Etiquetas seguidas |
| `PUT /api/tag-servers`, `POST /api/followed-tags/refresh` | Sí | Dónde y cuándo buscarlas |
| `GET /api/timeline/federated` | Sí | Todo lo público conocido |
| `GET`, `POST /api/relays`; `DELETE /api/relays/:id` | Sí | Relays |
| `GET`, `PUT /api/instance/retention` | Sí | Días que se guarda lo remoto |
| `GET /api/moderation` | Sí | Medidas e instancias conocidas |
| `GET`, `PUT /api/moderation/accounts/:id` | Sí | Medidas sobre una cuenta |
| `POST /api/moderation/accounts/:id/report` | Sí | Denuncia ante el servidor de la cuenta (`Flag`), con un comentario |
| `GET`, `PUT /api/instance/bots` | Sí | Si los bots que no sigues quedan fuera de la cronología federada |
| `PUT /api/moderation/domains/:domain` | Sí | Medidas sobre una instancia |
| `PUT`, `DELETE /api/profile/header` | Sí | Imagen de cabecera |
| `GET /api/header` | No | Cabecera publicada |
| `GET /api/instance` | No | Presentación para la pantalla de acceso |
| `PATCH /api/instance` | Sí | Cambia `name` y `description` |
| `PUT`, `DELETE /api/instance/logo` | Sí | Sube o quita el logotipo |
| `GET /api/instance/logo` | No | Logotipo subido |
| `GET /api/posts/:id` | Sí | Publicación, su padre y respuestas (410 si se eliminó) |
| `DELETE /api/posts/:id` | Sí | Elimina una publicación propia |
| `PUT`, `DELETE /api/posts/:id/bookmark` y `/api/remote-posts/:id/bookmark` | Sí | Guardar o quitar un marcador |
| `GET /api/bookmarks` | Sí | Publicaciones guardadas |
| `GET`, `POST /api/filters`; `DELETE /api/filters/:id` | Sí | Filtros por palabras o etiquetas |
| `POST /api/remote-posts/:id/vote` | Sí | Votar en una encuesta (`{ choices }`); las propias se crean con `poll` en `POST /api/posts` |
| `GET /api/push/key`; `PUT`, `DELETE /api/push/subscription` | Sí | Notificaciones del navegador |

| `GET`, `POST /api/oauth/authorize` | Sí | Comprobar y aprobar lo que pide una aplicación |
| `GET /api/oauth/apps`; `DELETE /api/oauth/apps/:id` | Sí | Aplicaciones autorizadas y quitarles el acceso |

Las peticiones que modifican deben enviar `Origin` igual a `APP_ORIGIN`.

### API compatible con Mastodon

Para aplicaciones. Usa un token, no la sesión, y no exige `Origin`. Cómo se concede y se quita
el acceso está en [architecture.es.md](architecture.es.md).

| Ruta | Descripción |
| --- | --- |
| `POST /api/v1/apps`, `/oauth/token`, `/oauth/revoke`, `/.well-known/oauth-authorization-server` | OAuth |
| `/api/v1/instance`, `/api/v2/instance`, `/api/v1/custom_emojis` | Instancia, sin token |
| `/api/v1/accounts/verify_credentials`, `lookup`, `relationships`, `:id`, `:id/statuses` | Cuentas y perfiles |
| `/api/v1/timelines/home`, `public`, `tag/:tag`, `list/:id`; `/api/v1/lists` | Cronologías |
| `/api/v1/statuses/:id`, `:id/context` | Una publicación y su conversación |
| `POST /api/v1/statuses`; `DELETE /api/v1/statuses/:id` | Publicar o responder (con encuestas) y borrar lo propio |
| `POST /api/v1/media`, `/api/v2/media`; `GET`, `PUT /api/v1/media/:id` | Subir archivos y describirlos |
| `POST /api/v1/statuses/:id/favourite`, `reblog` y sus `un…` | Favorito y republicar lo ajeno |
| `POST /api/v1/accounts/:id/follow`, `unfollow` | Seguir y dejar de seguir |
| `/api/v1/notifications` (lista, descartar, borrar, sin leer); `/api/v1/markers` | Avisos y posición de lectura |
| `/api/v1/follow_requests` | Aceptar o rechazar solicitudes de seguimiento |
| `/api/v2/search`, `/api/v1/accounts/search` | Buscar cuentas, publicaciones y etiquetas |
| `/api/v1/bookmarks`; `…/statuses/:id/bookmark`, `unbookmark` | Marcadores |
| `…/statuses/:id/pin`, `unpin` | Fijar en el perfil lo propio |
| `/api/v1/favourites` | Favoritos |
| `/api/v1/polls/:id`, `:id/votes` | Encuestas |
| `/api/v2/filters` (y `/api/v1/filters`, solo lectura) | Filtros |
| `/api/v1/lists` y sus `accounts` | Crear, renombrar, borrar y llenar listas |
| `/api/v1/push/subscription` (permiso `push`) | Avisos push |
| `/api/v1/accounts/:id/followers`, `following` | Tus seguidores y seguidos |
| `/api/v1/conversations` | Mensajes directos, agrupados por persona |

Desde una aplicación aún no se puede: editar o programar publicaciones, bloquear ni silenciar,
editar el perfil, borrar conversaciones ni ver las listas de bloqueados, silenciados o
etiquetas seguidas. De las demás cuentas, las listas de seguidores y seguidos salen
vacías. No se admite marcar como favorita ni republicar una publicación propia, igual que en la
web, y no hay aviso cuando termina una encuesta. Los contadores de publicaciones y cuentas
ajenas van a 0, y las respuestas no se cuentan.

Diferencias con Mastodon:

- Un filtro es una sola palabra o frase, se aplica en todas partes y no caduca: un filtro con
  varias palabras se convierte en varios filtros.
- Descartar un aviso lo quita de la aplicación y de la web, sin bajar los contadores de
  favoritos y republicaciones.

Los avisos push usan Web Push, con el cifrado actual o el anterior, según pida cada aplicación.
Solo dicen quién ha hecho qué, nunca el texto de una publicación, y el título va en castellano. La
dirección que da la aplicación debe ser pública y con HTTPS. Tusky necesita además un
distribuidor de [UnifiedPush](https://unifiedpush.org), como ntfy, instalado en el móvil.

Con Tusky se ha comprobado entrar, ver el inicio y publicar con emoticonos propios. El resto,
incluidos los avisos push, no se ha verificado con ninguna aplicación.

## Copia de seguridad y restauración

La identidad federada son tres cosas, y hacen falta **las tres**:

1. La base de datos (`pnpm backup`).
2. `KEY_ENCRYPTION_KEY`, guardada **aparte** de la copia.
3. El dominio (`APP_ORIGIN`).

Para restaurar: para la aplicación, recupera `.env` con la misma clave y el mismo
origen, ejecuta `pnpm db:up` y después:

```
pnpm restore backups\fediverso-FECHA.dump
```

La copia contiene tus publicaciones, el hash de la contraseña y las claves
cifradas: trátala como un secreto.

## Web del proyecto

La carpeta `site/` es la página pública, en inglés, español y euskera. Se publica en GitHub
Pages con `.github/workflows/pages.yml` al subir cambios a `main`. Las imágenes no están en
`site/`: el flujo las copia de `docs/images` y del icono del frontend. Para verla en local,
cópialas en `site/img/` y sirve la carpeta `site/`.

## Problemas habituales

- **El puerto 5432 está ocupado:** cambia `POSTGRES_PORT` y el puerto de las dos
  URL en `.env`.
- **`password authentication failed`:** el volumen se creó con otra contraseña.
  Restaura el `.env` anterior, o borra el volumen (**destruye los datos**).

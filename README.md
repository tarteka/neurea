# Neurea

**Tu red social de una sola persona en el fediverso.** «Neurea» significa «la mía» en
euskera.

Es un servidor de microblogging federado (ActivityPub) y autoalojado, no un cliente de
Mastodon.

**Estado:** las 7 fases del roadmap, probadas solo en local. Sin desplegar. **No se ha
probado la interoperabilidad con Mastodon, Pleroma ni ningún otro servidor**: las
pruebas usan un segundo servidor Fedify en la misma máquina. Ver el [roadmap](docs/roadmap.md).

## Qué hace

- **Publicar:** texto, imágenes, audio y vídeo (sin metadatos), texto alternativo, aviso
  de contenido, marca de sensible, visibilidad, edición y borrado.
- **Relacionarte:** seguir y aprobar seguidores, responder, favoritos, republicar,
  mensajes directos y avisos.
- **Explorar:** inicio, cronología «Fediverso» con relays, búsqueda, listas, etiquetas
  seguidas y conversaciones completas.
- **Moderar:** silenciar, forzar contenido sensible, rechazar multimedia o bloquear
  cuentas e instancias.
- **Ajustar:** perfil con cabecera y campos verificados, nombre y logotipo de la
  instancia, tema y plazo de limpieza de lo remoto (90 días por defecto).

El multimedia de otros servidores no se copia: tu navegador lo carga desde el origen.

## Montar tu propia instancia

Para usarla con tu dominio, sigue la guía de [despliegue](docs/despliegue.md): solo hace
falta Docker. Lo que viene a continuación es para desarrollar en local.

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
| `KEY_ENCRYPTION_KEY` | Cifra las claves del actor. La genera `pnpm run setup` |
| `TEST_DATABASE_URL` | Base de pruebas; el nombre debe acabar en `_test` |
| `SOURCE_URL` | Dónde está publicado el código; se anuncia en NodeInfo y en `/api/instance`; la web no lo muestra |
| `TRUSTED_PROXY` | Dirección del proxy propio (`loopback`, `uniquelocal`, IP o CIDR). Sin definirla se ignora `X-Forwarded-For` |
| `LOG_LEVEL` | `debug`, `info`, `warning` o `error` |
| `POSTGRES_*` | Usados por Docker Compose |

El primer arranque guarda `APP_ORIGIN` en la base de datos. Si luego no coincide,
en producción el backend se niega a arrancar; en desarrollo solo avisa.

## API

| Método y ruta | Sesión | Descripción |
| --- | --- | --- |
| `POST /api/session` | No | Inicia sesión con `{ username, password }` |
| `GET /api/session` | Sí | Sesión actual |
| `DELETE /api/session` | — | Cierra la sesión |
| `GET /api/profile` | Sí | Perfil |
| `PATCH /api/profile` | Sí | Nombre, biografía, campos y aprobación de seguidores |
| `GET /api/avatar` | No | Imagen del avatar |
| `PUT /api/profile/avatar` | Sí | Sube JPEG, PNG o WebP (máx. 5 MB) como cuerpo |
| `DELETE /api/profile/avatar` | Sí | Quita el avatar |
| `GET /api/posts?cursor=&limit=` | Sí | Publicaciones, de más reciente a más antigua |
| `POST /api/posts` | Sí | Publica `{ content, media?, visibility?, contentWarning?, sensitive? }` y, al responder, `inReplyToId` o `inReplyToRemoteId` |
| `PATCH /api/posts/:id` | Sí | Editar texto, adjuntos, aviso y marca de sensible |
| `POST /api/media` | Sí | Subir imagen, audio o vídeo (cuerpo binario) |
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
| `GET`, `POST /api/blocks`; `DELETE /api/blocks/:id` | Sí | Bloqueos |
| `GET /api/health/live`, `GET /api/health/ready` | No | Estado del proceso y de la base |
| `GET /api/messages` | Sí | Mensajes directos enviados y recibidos |
| `GET /api/follow-requests` | Sí | Solicitudes de seguimiento pendientes |
| `PUT`, `DELETE /api/accounts/:id/follower` | Sí | Aceptar, o rechazar y expulsar |
| `GET /api/search/posts?q=` | Sí | Buscar publicaciones |
| `GET /api/conversations/:id` | Sí | Conversación completa |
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
| `PUT /api/moderation/domains/:domain` | Sí | Medidas sobre una instancia |
| `PUT`, `DELETE /api/profile/header` | Sí | Imagen de cabecera |
| `GET /api/header` | No | Cabecera publicada |
| `GET /api/instance` | No | Presentación para la pantalla de acceso |
| `PATCH /api/instance` | Sí | Cambia `name` y `description` |
| `PUT`, `DELETE /api/instance/logo` | Sí | Sube o quita el logotipo |
| `GET /api/instance/logo` | No | Logotipo subido |
| `GET /api/posts/:id` | Sí | Publicación, su padre y respuestas (410 si se eliminó) |
| `DELETE /api/posts/:id` | Sí | Elimina una publicación propia |

Las peticiones que modifican deben enviar `Origin` igual a `APP_ORIGIN`.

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

Las limitaciones y mejoras pendientes están en
[docs/limitaciones.md](docs/limitaciones.md).

## Producción

- [Despliegue](docs/despliegue.md)
- [Revisión de seguridad](docs/seguridad.md)
- [Interoperabilidad probada](docs/interoperabilidad.md)

## Problemas habituales

- **El puerto 5432 está ocupado:** cambia `POSTGRES_PORT` y el puerto de las dos
  URL en `.env`.
- **`password authentication failed`:** el volumen se creó con otra contraseña.
  Restaura el `.env` anterior, o borra el volumen (**destruye los datos**).

## Documentación

- [Arquitectura y decisiones](docs/architecture.md)
- [Roadmap](docs/roadmap.md)
- [Reglas para agentes](AGENTS.md)

## Licencia

[GNU AGPL-3.0](LICENSE). Puedes usarlo, modificarlo y redistribuirlo. Si lo modificas y
otras personas lo usan a través de la red, tienes que ofrecerles tu código: publícalo y
pon su dirección en `SOURCE_URL`.

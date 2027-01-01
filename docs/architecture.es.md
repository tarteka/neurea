# Arquitectura

[English](architecture.md) · **Español**

Neurea es un monolito modular con arquitectura hexagonal ligera: un proceso backend,
un PostgreSQL y un frontend estático.

```mermaid
flowchart LR
  navegador([Navegador])
  caddy["Caddy (HTTPS)"]
  web["Frontend · React"]
  api["API · Fastify"]
  ap["Federación · Fedify"]
  db[(PostgreSQL)]

  navegador --> caddy
  caddy --> web
  caddy -->|/api| api
  caddy -->|ActivityPub| ap
  api --> ap
  api --> db
  ap --> db
```

- Todo se sirve desde **un único origen** (`APP_ORIGIN`): no hace falta CORS y las
  cookies son `SameSite`.
- PostgreSQL guarda los datos, las sesiones, los archivos subidos y el almacén y la
  cola de Fedify. No hay otros servicios.
- En desarrollo no hay Caddy: Vite (puerto 5173) reenvía al backend (puerto 3000).

## Backend

```
backend/src/
  main.ts          Configuración, conexiones, servidor y apagado
  app.ts           Aplicación Fastify (recibe sus dependencias, no escucha)
  api.ts           Compone los módulos
  config/          Variables de entorno validadas
  shared/          Base de datos, cifrado, HTML, imágenes, red, HTTP y logs
  modules/<módulo>/
    domain/          Entidades, reglas y puertos
    application/     Casos de uso
    infrastructure/  Adaptadores de salida (Drizzle, Fedify, ficheros)
    http/            Adaptadores de entrada (plugins de Fastify)
```

Las dependencias apuntan hacia dentro: `http` e `infrastructure` → `application` →
`domain`. ESLint impide que `domain` y `application` importen librerías de
infraestructura. Cada módulo tiene solo las capas que necesita.

| Módulo | Responsabilidad |
| --- | --- |
| `identity` | Cuenta local, sesiones, verificación en dos pasos y perfil propio |
| `instance` | Nombre, descripción, logotipo y plazo de limpieza |
| `accounts` | Cuentas remotas conocidas y búsqueda |
| `posts` | Publicaciones propias y sus archivos, marcadores y encuestas |
| `relationships` | Seguidores, seguidos, solicitudes, listas y relays |
| `timeline` | Cronologías, búsqueda de publicaciones y etiquetas seguidas |
| `notifications` | Avisos y Web Push |
| `moderation` | Bloqueos, filtros y medidas sobre cuentas e instancias |
| `federation` | Fedify y traducción entre ActivityStreams y el dominio |

Los módulos se comunican por casos de uso o puertos. El dominio no conoce ActivityPub.

## Frontend

```
frontend/src/
  app/             Rutas, disposición y menú
  features/<x>/    Componentes y acceso a la API de cada funcionalidad
  shared/          Componentes reutilizables, cliente HTTP y utilidades
```

El estado compartido (sesión, perfil, instancia) va en contextos de React y las listas
en hooks; no hay librería de estado ni de datos. El tema sigue al sistema y se puede
fijar en Configuración. El único HTML que se inserta como tal es el saneado por el
backend.

## Decisiones

| Tema | Decisión | Motivo |
| --- | --- | --- |
| Servidor HTTP | Fastify 5 | Es compatible con `@fedify/fastify` |
| TypeScript | 6.0.x | `typescript-eslint` 8 exige `<6.1.0` |
| Ejecución | Node 26 ejecuta TypeScript en desarrollo; `tsc` compila para producción | Sin herramientas extra |
| Base de datos | PostgreSQL 18 | Sirve también de almacén y cola de Fedify |
| ORM | Drizzle 0.45.x | Versión estable |
| Controlador | postgres.js 3.4.x | Lo exige `@fedify/postgres` |
| Migraciones | `drizzle-kit` las genera y el backend las aplica | Producción no necesita `drizzle-kit` |
| Logs | LogTape | Es lo que usa Fedify |
| URL propias | Salen de `APP_ORIGIN`, guardado en el primer arranque | No dependen de cabeceras; cambiar de dominio rompe la identidad |
| Rutas del frontend | `react-router`, en español; el perfil propio en `/@usuario` | `/users/*` queda para ActivityPub |

## Seguridad

| Tema | Decisión |
| --- | --- |
| Contraseña | Argon2id de `node:crypto`, formato PHC |
| Segundo factor | TOTP opcional; secreto cifrado, códigos de un solo uso y de recuperación |
| Sesiones | Token opaco de 30 días; en la base solo su SHA-256 |
| Cookie | `__Host-session`, `HttpOnly`, `Secure`, `SameSite=Lax` (sin prefijo ni `Secure` en HTTP local) |
| CSRF | Todo lo que modifica bajo `/api` exige `Origin` igual a `APP_ORIGIN` |
| Intentos de acceso | 5 por IP cada 15 minutos y 30 globales por minuto, en memoria |
| IP del cliente | `X-Forwarded-For` solo si la conexión llega de `TRUSTED_PROXY` |
| Peticiones salientes | Fuera de Fedify, siempre por `shared/net/safe-get.ts` o `safe-post.ts`: HTTPS, direcciones públicas, tamaño y tiempo limitados |
| HTML remoto | Se sanea en el backend antes de guardarlo |

Sin sesión, la web solo muestra la pantalla de acceso y «Acerca de». Los servidores
moderados solo se publican si se activa, y nunca las cuentas concretas. La API responde además a la
presentación de la instancia y a las imágenes, que otros servidores necesitan.

## Federación

| Tema | Decisión |
| --- | --- |
| Actor | `/users/{uuid}`, permanente; `acct:usuario@dominio` se traduce a él |
| Objetos | `/users/{uuid}/posts/{id}`; los eliminados responden 410 con `Tombstone` |
| Claves | RSA y Ed25519; la privada cifrada con AES-256-GCM (`KEY_ENCRYPTION_KEY`) |
| Cola | `PostgresMessageQueue`, atendida por el proceso web |
| Orden | Las entregas de una publicación van en orden: un borrado no adelanta al alta |
| Firmas | Las verifica Fedify |
| SSRF | Cargadores de Fedify; las direcciones privadas solo se permiten en las pruebas |
| Límites del inbox | 256 KB, `Content-Length` obligatorio y 300 POST por minuto e IP |

Se atienden `Follow`, `Accept`, `Reject`, `Create`, `Update`, `Delete`, `Like`,
`Announce` y `Undo`.

## Publicaciones y archivos

- Texto plano o Markdown, con un límite elegido en la configuración (500 de fábrica).
  Los enlaces, menciones y etiquetas se resuelven al publicar. Identificador UUIDv7.
- El HTML de lo propio lo genera el servidor, sin admitir HTML escrito a mano ni
  imágenes en el Markdown.
- El primer enlace lleva vista previa. La página la lee el servidor con `safe-get` y
  guarda una miniatura, así que el navegador no contacta con ese sitio.
- Los emoticonos propios se escriben `:así:` y viajan como etiquetas `Emoji`; los
  ajenos se muestran enlazando la imagen de su servidor.
- Visibilidad pública, sin listar, solo seguidores o directa. Las dos últimas solo se
  entregan a sus destinatarios.
- El borrado vacía el texto y conserva la fila, para no romper los hilos.
- En avatar, cabecera y emoticonos se conserva la animación.
- Las imágenes se recodifican a WebP, y al audio y al vídeo se les quitan los metadatos
  con ffmpeg. Todo se guarda en PostgreSQL y entra en la copia de seguridad.
- De los archivos remotos se guarda la dirección, no el archivo.

## Cronologías, conversaciones y etiquetas

- Inicio: lo propio y lo de las cuentas seguidas. «Fediverso»: todo lo público que hay
  en la base. Se paginan con un cursor por fecha e identificador.
- Las conversaciones se completan al abrirlas, con consultas firmadas y un límite de
  peticiones y de tiempo.
- Las etiquetas seguidas preguntan a la API pública de los servidores elegidos qué
  publicaciones hay; cada una se pide después a su origen.
- Lo remoto antiguo se borra según el plazo configurado (90 días por defecto).
  No se borra lo guardado en marcadores ni las encuestas en las que has votado.

## Encuestas y avisos

- Una encuesta es un `Question` en la misma dirección que una publicación. Un voto es una
  `Note` con la opción en `name` y sin texto, que solo va al autor; no se guarda como
  respuesta ni genera aviso. Los resultados de las propias se envían como mucho una vez por minuto.
- Las notificaciones del navegador usan Web Push (`web-push`): cifradas de extremo a extremo y
  firmadas con un par VAPID que se crea al usarlo por primera vez (la privada, cifrada con
  `KEY_ENCRYPTION_KEY`). Dicen quién ha hecho qué, nunca el texto de la publicación. Pasan por
  el servicio de avisos del navegador, así que el servidor necesita salida HTTPS. Un dispositivo
  deja de recibirlas al cerrarse su sesión.

## Relays y moderación

- A un relay se le envía un `Follow` de lo público. Lo que reenvía se acepta por la
  firma del autor; si solo lo anuncia, se pide a su origen.
- Bloquear una cuenta o un dominio (con sus subdominios) corta las relaciones, y sus
  envíos se rechazan antes de procesarlos. Sus borrados sí se atienden.
- Silenciar, forzar contenido sensible y rechazar multimedia solo cambian lo que ves.

## Reparto de rutas en producción

El proxy sirve el frontend y envía al backend `/api/*`, `/.well-known/*`,
`/nodeinfo/*`, `/users/*` e `/inbox`, sin modificar `Host`, `Accept`, `Content-Type`
ni el cuerpo.

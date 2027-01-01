# Arquitectura

Monolito modular con arquitectura hexagonal ligera. Un solo proceso backend, un
PostgreSQL y un frontend estático.

```
Navegador ─┐                        ┌─ /api/*   API propia del frontend
           ├─ Caddy (HTTPS) ─ Fastify ┤
Fediverso ─┘   (producción)         └─ Fedify   WebFinger, NodeInfo, actor, inbox, outbox
                                          │
                                     PostgreSQL  datos, sesiones, KV y cola de Fedify
```

En producción todo se sirve desde **un único origen** (`APP_ORIGIN`): no hace
falta CORS y las cookies pueden ser `SameSite`. En desarrollo, Vite (puerto 5173)
reenvía `/api` al backend (puerto 3000).

## Backend

```
backend/src/
  main.ts          Composición: configuración, conexiones, servidor, apagado
  app.ts           Aplicación Fastify (no escucha; recibe sus dependencias)
  config/          Variables de entorno validadas
  shared/          Código transversal: base de datos, logs, HTTP
  modules/<módulo>/
    domain/          Entidades, reglas y puertos. Sin librerías de infraestructura
    application/     Casos de uso. Dependen solo de domain
    infrastructure/  Adaptadores de salida (Drizzle, Fedify, ficheros)
    http/            Adaptadores de entrada (plugins de Fastify)
```

Las dependencias apuntan hacia dentro: `http` e `infrastructure` →
`application` → `domain`. ESLint impide que `domain` y `application` importen
Fastify, Drizzle, Fedify, postgres.js o `infrastructure`.

Una carpeta se crea cuando tiene contenido. Un caso de uso que sea un simple
CRUD no necesita capas vacías.

| Módulo          | Responsabilidad                                          |
| --------------- | -------------------------------------------------------- |
| `identity`      | Cuenta local, credenciales, sesiones, perfil propio      |
| `accounts`      | Cuentas conocidas (locales y remotas), búsqueda          |
| `posts`         | Publicaciones, respuestas, borrado, saneado de contenido |
| `relationships` | Seguidores, seguidos, solicitudes de seguimiento         |
| `timeline`      | Lectura cronológica paginada                             |
| `notifications` | Menciones, favoritos, republicaciones, seguimientos      |
| `federation`    | Fedify, identidad de la instancia, entrada/salida AP     |
| `moderation`    | Bloqueo de cuentas y dominios                            |

Los módulos se comunican por casos de uso o puertos, nunca leyendo las tablas de
otro. `federation` traduce ActivityStreams ↔ dominio; el dominio no conoce
ActivityPub.

## Frontend

```
frontend/src/
  app/             Arranque, rutas, proveedores
  features/<x>/    components/, hooks/, api.ts, types.ts
  shared/          Componentes reutilizables, cliente HTTP, estilos
```

Funcionalidades actuales: `session`, `profile` y `posts`. El estado compartido
(sesión y perfil) va en contextos de React; las listas, en hooks. No hay librería
de estado ni de datos. El tema sigue al sistema y se puede fijar en
Configuración.

`backend/src/api.ts` compone los módulos. `posts` no lee las tablas de
`identity`: recibe el autor por una función.

## Decisiones

| Tema | Decisión | Motivo |
| --- | --- | --- |
| Servidor HTTP | Fastify 5 (antes Hono) | `@fedify/fastify` 2.4.7 admite `fastify ^5.2.0`; `@fedify/hono` se quedaba en Hono 4, con parches solo hasta abril de 2027 |
| TypeScript | 6.0.x, no 7.x | `typescript-eslint` 8 exige `<6.1.0` |
| Drizzle | 0.45.x estable | 1.0 sigue en candidata |
| postgres.js | 3.4.x, no 4.x | Lo exige `@fedify/postgres` |
| PostgreSQL | 18 | 19.0 acaba de publicarse; 18 tiene ya varios parches |
| Ejecución TS | Nativa de Node 26 en desarrollo, `tsc` para producción | Sin herramientas extra |
| Logs | LogTape | Es lo que usa Fedify; una sola configuración |
| Migraciones | `drizzle-kit` genera, el backend aplica | Producción no necesita `drizzle-kit` |
| Proxy inverso | Origen fijo en `APP_ORIGIN` | Las URL no se deducen de cabeceras `X-Forwarded-*` |
| IP del cliente | `X-Forwarded-For` solo si la conexión llega de `TRUSTED_PROXY` | El límite de intentos necesita la IP real tras Caddy, sin que se pueda suplantar |
| Contraseña | Argon2id de `node:crypto` (19 MiB, 2 pasadas), formato PHC | Mínimo de OWASP, sin dependencias |
| Sesiones | Token opaco; en la base solo su SHA-256; 30 días | Se revocan en el servidor |
| Cookie | `__Host-session`, `HttpOnly`, `Secure`, `SameSite=Lax` (sin prefijo ni `Secure` en HTTP local) | El navegador no la envía desde otros sitios |
| CSRF | `Origin` debe ser `APP_ORIGIN` en todo método que modifica bajo `/api` | Simple y estricto |
| Intentos de acceso | En memoria: 5 por IP cada 15 min y 30 globales por minuto | Un solo proceso; se reinicia con él |
| Avatar | En PostgreSQL, recodificado con `sharp` a WebP 400×400 | Entra en el volcado y pierde EXIF/GPS |
| Publicaciones | Texto plano de hasta 500 caracteres; identificador UUIDv7 | El HTML se generará al federar |
| Borrado | Lógico: se vacía el texto y queda la fila | Conserva los hilos y permite responder `Tombstone` |
| Paginación | Cursor sobre (`created_at`, `id`), fechas en milisegundos | Sin duplicados ni huecos al publicar o borrar |
| Rutas del frontend | `react-router`, en español | `/users/*` queda libre para el actor |
| Dominio | Se guarda en la base de datos en el primer arranque | Cambiarlo rompe la identidad federada |

## Federación

| Tema | Decisión |
| --- | --- |
| Actor | `/users/{uuid}`: el identificador no cambia; `acct:usuario@dominio` se traduce a él |
| Objetos | `/users/{uuid}/posts/{id}`; eliminados responden 410 con `Tombstone` |
| Claves | RSA y Ed25519, generadas una vez; la privada cifrada con AES-256-GCM (`KEY_ENCRYPTION_KEY`) |
| Cola y KV | `PostgresMessageQueue` y `PostgresKvStore`, con conexiones propias; el proceso web también trabaja la cola |
| Orden | `orderingKey` por publicación: un `Delete` no adelanta a su `Create` |
| Repetidos | Fedify descarta actividades ya vistas; además `follower.actor_uri` es único |
| Firmas | Las verifica Fedify; no se desactiva nada |
| SSRF | Cargadores de Fedify; `allowPrivateAddress` solo lo activan las pruebas, no hay variable de entorno |
| Límites del inbox | 256 KB, `Content-Length` obligatorio y 300 POST por minuto e IP |
| HTML saliente | Texto escapado en párrafos; sin enlaces automáticos todavía |

`federation` lee perfil, publicaciones y seguidores por puertos, y los módulos le
avisan de los cambios por `PostPublisher` y `ProfilePublisher`.

Se atiende: `Follow`, `Undo(Follow)`, `Accept`, `Reject`, `Create`, `Update` y
`Delete`, `Like` y `Announce`. Lo demás se ignora.

## Relaciones y timeline

| Tema | Decisión |
| --- | --- |
| Búsqueda | `@usuario@dominio` o URL; solo con sesión, porque consulta otros servidores |
| Seguimiento | `pending` hasta recibir `Accept`; `Reject` lo elimina |
| Qué se guarda | Solo publicaciones públicas, escritas por una cuenta seguida y de su mismo origen |
| Borrados | Dejan una lápida: un `Create` tardío o repetido no las resucita |
| HTML remoto | Se sanea en el backend antes de guardarlo (`sanitize-html`): texto y enlaces, sin imágenes |
| Timeline | `/api/timeline` mezcla propias y remotas con un cursor por fecha e id |

El frontend inserta como HTML únicamente `contentHtml` y `bioHtml`, ya saneados.

## Imágenes, etiquetas y edición

Las imágenes propias se recodifican a WebP y se guardan en PostgreSQL, así que entran
en la copia de seguridad. `/api/media/:id` solo sirve las ya publicadas. De los
adjuntos remotos se guarda la dirección, no el archivo. Las etiquetas se extraen al
publicar. Editar envía un `Update` a seguidores y mencionados, antes y después del
cambio. Responder a otro servidor guarda en la publicación una copia de a qué se
responde, para que `posts` no dependa de las tablas remotas.

## Acceso

Sin sesión la web solo muestra la pantalla de acceso, y la API solo responde a
`/api/instance`, al inicio de sesión y a las imágenes, que otros servidores necesitan.
El módulo `instance` guarda
nombre, descripción y logotipo, que se editan en Configuración. ActivityPub
no cambia: lo publicado sigue siendo público.

## Visibilidad y seguidores

Una publicación es pública, sin listar, solo para seguidores o directa. Las dos
últimas no se sirven por ActivityPub ni salen en el outbox; se entregan a sus
destinatarios, igual que sus ediciones y borrados. `follower.state` distingue las
solicitudes pendientes, que no reciben nada. Al audio y al vídeo ffmpeg les quita los
metadatos sin recodificarlos, antes de guardarlos; se sirven por tramos.

## Conversaciones, etiquetas y enlaces

Las conversaciones se recomponen al pedirlas (`federation/application/conversation.ts`)
con consultas firmadas y un presupuesto de peticiones y tiempo. Las etiquetas
seguidas preguntan a la API pública de los servidores elegidos solo qué direcciones
hay; cada publicación se pide después a su origen y pasa las mismas reglas que lo
recibido. Toda petición HTTP fuera de Fedify usa `shared/net/safe-get.ts`: HTTPS, solo
direcciones públicas y tamaño y tiempo limitados.

## Interacciones, avisos y bloqueos

| Tema | Decisión |
| --- | --- |
| Menciones | Se resuelven al publicar y se guardan con la publicación; se entregan también a quien no nos sigue |
| Enlaces | URL y menciones resueltas salen como HTML enlazado |
| Favorito | `Like` al autor |
| Republicación | `Announce` público a los seguidores y al autor |
| Recibidas | Se guardan las republicaciones de cuentas seguidas; la publicación se pide a su servidor |
| Avisos | Seguimiento, favorito, republicación y mención; sin duplicados |
| Bloqueo | Por cuenta o dominio (con subdominios); corta las relaciones sin avisar |
| Envíos bloqueados | Se rechazan por el `keyId` de la firma, antes de pedir la clave al firmante |

Los borrados de una cuenta bloqueada sí se atienden: solo eliminan datos.

Las limitaciones conocidas están en [limitaciones.md](limitaciones.md).

## Fediverso, relays y moderación

- «Fediverso» es todo lo público que hay en la base: lo propio y lo remoto.
- A un relay se le envía un `Follow` de «todo lo público». Lo que reenvía se acepta por
  la firma del autor, que comprueba Fedify; si solo lo anuncia, se pide a su origen.
- Las publicaciones públicas propias se envían también a los relays aceptados.
- El bloqueo corta la relación. Las medidas suaves (`restriction`) no: silenciar oculta,
  «sensible» y «rechazar multimedia» cambian cómo se presenta. Un dominio silenciado solo
  desaparece de lo público y de los avisos de quien no se sigue.

## Producción: reparto de rutas

El proxy sirve el frontend estático y envía al backend `/api/*`, `/.well-known/*`,
`/nodeinfo/*`, `/users/*` e `/inbox`. No debe modificar `Host`, `Accept`,
`Content-Type` ni el cuerpo.

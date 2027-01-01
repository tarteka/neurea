# Roadmap

Una fase se cierra cuando se cumplen todos sus criterios y `pnpm check` pasa.

## Fase 1 — Infraestructura, backend y PostgreSQL

- [x] PostgreSQL en Docker Compose, solo accesible desde `127.0.0.1`.
- [x] Configuración validada al arrancar; `.env.example` sin secretos.
- [x] Backend HTTP con comprobaciones de vida y disponibilidad.
- [x] Límites de tamaño y tiempo, cabeceras de seguridad, errores sin detalles internos.
- [x] Migraciones versionadas y aplicadas desde el backend.
- [x] El origen público queda fijado en la base de datos.
- [x] ESLint, Prettier, TypeScript estricto, pruebas unitarias y de integración.
- [x] Scripts desde la raíz y documentación de instalación.

## Fase 2 — Identidad y autenticación

- [x] Comando CLI que crea la única cuenta; no existe registro público.
- [x] La base de datos impide una segunda cuenta local.
- [x] Inicio y cierre de sesión; el cierre invalida la sesión en el servidor.
- [x] Límite de intentos de inicio de sesión (429).
- [x] Peticiones modificadoras de otro origen rechazadas (pruebas).
- [x] Perfil con nombre, biografía y avatar (tipo y tamaño validados).

## Fase 3 — Publicaciones locales y React

- [x] Crear, leer, responder y borrar publicaciones propias.
- [x] Timeline cronológico con paginación por cursor, sin duplicados ni huecos.
- [x] Pantallas de inicio de sesión y configuración del perfil.
- [x] Frontend por funcionalidades conectado a la API, sin datos simulados.
- [x] Interfaz responsive, accesible con teclado, en claro y oscuro.

## Fase 4 — Federación ActivityPub

- [x] Recibir `Follow` y `Undo Follow`, y entregar a los seguidores.
- [x] WebFinger, NodeInfo, actor, inbox y outbox con Fedify y `@fedify/fastify`.
- [x] Los borrados publican `Delete` y el objeto responde como `Tombstone`.
- [x] Biografía y publicaciones escapadas como HTML; avatar con URL y cabeceras aptas para otros servidores.
- [x] Dependencias de Fedify sin avisos (`es-toolkit`, `@opentelemetry/core`).
- [x] Claves persistentes y cifradas; procedimiento de copia y restauración probado.
- [x] Cola y KV en PostgreSQL con reintentos; reinicio sin perder envíos.
- [x] La misma actividad recibida dos veces produce un solo efecto.
- [x] Actividades sin firma válida rechazadas (pruebas).
- [x] Protecciones SSRF de Fedify activas y límites en el inbox.
- [x] Pruebas de federación automatizadas en local.
- [ ] Prueba manual contra Mastodon y Pleroma reales, con resultado anotado
      (necesita un dominio HTTPS público: requiere autorización).

## Fase 5 — Relaciones y timeline federado

- [x] Módulo `timeline` que mezcla publicaciones propias y seguidas (hasta
      ahora `GET /api/posts` sigue sirviendo las propias, públicas).
- [x] Buscar cuentas remotas por `@usuario@dominio`.
- [x] Seguir y dejar de seguir (aceptar seguidores ya está en la fase 4).
- [x] Listas de seguidores y seguidos.
- [x] El timeline incluye publicaciones de cuentas seguidas; los borrados remotos se aplican.
- [ ] Buscar, seguir y recibir publicaciones probado contra Mastodon o Pleroma
      (requiere un dominio HTTPS público y tu autorización).

## Fase 6 — Interacciones, notificaciones y moderación

- [x] Favoritos, republicaciones y menciones en ambos sentidos.
- [x] Enlaces y menciones como HTML enlazado en las publicaciones.
- [x] Notificaciones básicas.
- [x] Bloqueo de cuentas y dominios: no entra ni sale nada de lo bloqueado.
- [ ] Favoritos, republicaciones, menciones y bloqueos probados contra Mastodon o
      Pleroma (requiere un dominio HTTPS público y tu autorización).

## Fase 7 — Pruebas, seguridad y despliegue

- [x] Revisión de seguridad y `pnpm audit` limpio.
- [x] Contenedores de la aplicación y ejemplo con Caddy.
- [x] Copia y restauración completas verificadas en Linux (contenedores de Docker
      Desktop, no un servidor).
- [x] Matriz de interoperabilidad con lo realmente probado.
- [ ] Despliegue con dominio público (requiere tu autorización).

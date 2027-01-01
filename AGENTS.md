# Instrucciones para agentes

Servidor ActivityPub de microblogging, autoalojado y con un único usuario local.
No es un cliente de Mastodon. Lee [docs/architecture.md](docs/architecture.md) antes de
cambiar código.

## Entorno

- Desarrollo en Windows con PowerShell; producción futura en Linux. Los scripts
  deben funcionar en ambos (usa Node, no comandos de shell).
- Node 26, pnpm 12, PostgreSQL 18 en Docker. **Nunca SQLite.**

## Comandos

- `pnpm check`: formato, lint, tipos, pruebas unitarias y compilación.
- `pnpm test:integration`: requiere `pnpm db:up`.
- `pnpm db:generate` después de cambiar un `*.schema.ts`; revisa el SQL generado.

## Reglas de código

- TypeScript estricto. En el backend, imports relativos con extensión `.ts` y
  solo sintaxis borrable (sin `enum`, `namespace` ni propiedades en parámetros).
- `domain/` y `application/` no importan librerías de infraestructura.
- Cada esquema Drizzle vive en `modules/<módulo>/infrastructure/*.schema.ts`.
- No edites migraciones ya publicadas; crea una nueva.
- Sin abstracciones ni carpetas vacías "por si acaso".
- Documentación en inglés (`*.md`) y en español (`*.es.md`): cambia siempre las dos. Identificadores
  en inglés. Los textos de interfaz van en
  `frontend/src/locales` (español de referencia, euskera e inglés), nunca en los componentes; ver
  [CONTRIBUTING.md](CONTRIBUTING.md).

## Seguridad

- Valida toda entrada externa con Zod.
- No desactives protecciones de Fedify (`allowPrivateAddress`, verificación de firmas).
  Solo las pruebas en local permiten direcciones privadas.
- No cambies los identificadores del actor, las claves ni las URL de objetos ya publicados.
- No registres en logs cookies, contraseñas, claves ni parámetros de consulta.
- No subas `.env` ni claves. Actualiza `.env.example` al añadir variables.
- No despliegues ni toques infraestructura externa sin autorización.

## Honestidad

No afirmes interoperabilidad con Mastodon, Pleroma u otros sin haberla probado.

## Dependencias

Antes de añadir o actualizar: documentación oficial, versión estable, compatible
y sin avisos de seguridad (`pnpm audit`). Las restricciones de versión están
explicadas en la tabla de decisiones de la arquitectura.

## Versiones

Al subir de versión, actualiza también `docs/images/badges/version.svg` y `version.es.svg`.

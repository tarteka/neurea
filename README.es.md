<p align="center">
  <img src="docs/images/banner.es.svg" alt="Neurea: tu instancia personal en el fediverso" width="720">
</p>

<p align="center">
  <img src="docs/images/badges/version.es.svg" alt="Versión 0.17.5">
  <img src="docs/images/badges/license.es.svg" alt="Licencia AGPL-3.0">
  <img src="docs/images/badges/activitypub.es.svg" alt="Protocolo ActivityPub">
  <img src="docs/images/badges/node.svg" alt="Node.js 26">
  <img src="docs/images/badges/postgres.svg" alt="PostgreSQL 18">
  <img src="docs/images/badges/docker.es.svg" alt="Despliegue con Docker">
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Español</strong>
</p>

<p align="center">
  <a href="#instalación">Instalación</a> ·
  <a href="#arquitectura">Arquitectura</a> ·
  <a href="#desarrollo">Desarrollo</a> ·
  <a href="#documentación">Documentación</a> ·
  <a href="CHANGELOG.md">Cambios</a> ·
  <a href="#licencia">Licencia</a>
</p>

**Neurea** («la mía», en euskera) es un servidor de microblogging autoalojado, conectado al
fediverso mediante [ActivityPub](https://www.w3.org/TR/activitypub/).

Escribe en texto plano o Markdown, con vista previa de enlaces y emoticonos propios, e
instálala como aplicación en el móvil o el ordenador desde el navegador. La interfaz está
en español, euskera e inglés, y [puedes ayudar a traducirla](CONTRIBUTING.es.md).

Tiene además encuestas, favoritos, marcadores, filtros por palabras y etiquetas, y notificaciones en
el móvil o el ordenador aunque la web esté cerrada. Permite moderar cuentas y servidores,
denunciar una cuenta ante su instancia, silenciar una conversación, fijar publicaciones en el perfil y ocultar los bots que no sigues. Los mensajes directos
se agrupan por conversación.

También ofrece una [API compatible con la de Mastodon](docs/development.es.md), pensada para
usar aplicaciones del móvil. Se ha empezado a probar con Tusky.

![Inicio, con publicaciones propias y de otras instancias](docs/images/inicio.png)

| Perfil | Acceso |
| --- | --- |
| ![Perfil con cabecera, campo verificado y contadores](docs/images/perfil.png) | ![Pantalla de acceso](docs/images/acceso.png) |


## Instalación

Necesitas un servidor con Docker y un dominio. La guía de
[despliegue](docs/deployment.es.md) explica los pasos, cómo crear tu cuenta y cómo
[actualizar](docs/deployment.es.md#actualizar-a-una-versión-nueva).

## Arquitectura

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

Un proceso backend, un PostgreSQL y un frontend estático. Más detalle en
[docs/architecture.es.md](docs/architecture.es.md).

## Desarrollo

Hecho con TypeScript, Node.js 26, Fastify, [Fedify](https://fedify.dev/), PostgreSQL,
Drizzle, React y Vite.

```
pnpm install
pnpm run setup
pnpm db:up
pnpm db:migrate
pnpm account:create
pnpm dev
```

Requisitos, órdenes, variables y API en [docs/development.es.md](docs/development.es.md).

## Documentación

- [Despliegue](docs/deployment.es.md)
- [Desarrollo](docs/development.es.md)
- [Colaborar y traducir](CONTRIBUTING.es.md)
- [Avisar de un fallo de seguridad](SECURITY.es.md)
- [Arquitectura y decisiones](docs/architecture.es.md)
- [Reglas para agentes](AGENTS.md)

## Inspiración

El aspecto y varias ideas de la interfaz se inspiran en [Mastodon](https://joinmastodon.org);
el menú lateral, en [Nicolium](https://codeberg.org/nicolium/nicolium), y algunos detalles, como los
contadores del perfil, en [Pleroma](https://pleroma.social). Neurea es un proyecto
independiente, sin relación con ellos.

## Licencia

[GNU AGPL-3.0](LICENSE). Puedes usarlo, modificarlo y redistribuirlo. Si lo modificas y
otras personas lo usan a través de la red, tienes que ofrecerles tu código: publícalo y
pon su dirección en `SOURCE_URL`.

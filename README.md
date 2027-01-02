<p align="center">
  <img src="docs/images/banner.svg" alt="Neurea: your own instance in the fediverse" width="720">
</p>

<p align="center">
  <img src="docs/images/badges/version.svg" alt="Version 0.17.5">
  <img src="docs/images/badges/license.svg" alt="AGPL-3.0 licence">
  <img src="docs/images/badges/activitypub.svg" alt="ActivityPub protocol">
  <img src="docs/images/badges/node.svg" alt="Node.js 26">
  <img src="docs/images/badges/postgres.svg" alt="PostgreSQL 18">
  <img src="docs/images/badges/docker.svg" alt="Deployed with Docker">
</p>

<p align="center">
  <strong>English</strong> · <a href="README.es.md">Español</a>
</p>

<p align="center">
  <a href="#installation">Installation</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#development">Development</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="#licence">Licence</a>
</p>

**Neurea** (“mine”, in Basque) is a self-hosted, single-user microblogging server, connected
to the fediverse through [ActivityPub](https://www.w3.org/TR/activitypub/).

Write in plain text or Markdown, with link previews and your own custom emoji, and install
it as an app on your phone or computer from the browser. The interface is available in
Spanish, Basque and English, and [you can help translate it](CONTRIBUTING.md).

It also has polls, favourites, bookmarks, word and tag filters, and notifications on your phone or
computer even with the site closed. It lets you moderate accounts and servers, report an
account to its own instance, mute a conversation, pin posts to your profile and hide the bots you do not follow. Direct messages are grouped
into conversations.

It also offers a [Mastodon-compatible API](docs/development.md), meant for mobile apps.
Testing with Tusky has started.

![Home, with your own posts and posts from other instances](docs/images/inicio.png)

| Profile | Sign in |
| --- | --- |
| ![Profile with header, verified field and counters](docs/images/perfil.png) | ![Sign-in screen](docs/images/acceso.png) |


## Installation

You need a server with Docker and a domain. The [deployment](docs/deployment.md) guide
covers the steps, how to create your account and how to
[upgrade](docs/deployment.md#upgrading-to-a-new-version).

## Architecture

```mermaid
flowchart LR
  browser([Browser])
  caddy["Caddy (HTTPS)"]
  web["Frontend · React"]
  api["API · Fastify"]
  ap["Federation · Fedify"]
  db[(PostgreSQL)]

  browser --> caddy
  caddy --> web
  caddy -->|/api| api
  caddy -->|ActivityPub| ap
  api --> ap
  api --> db
  ap --> db
```

One backend process, one PostgreSQL and a static frontend. More in
[docs/architecture.md](docs/architecture.md).

## Development

Built with TypeScript, Node.js 26, Fastify, [Fedify](https://fedify.dev/), PostgreSQL,
Drizzle, React and Vite.

```
pnpm install
pnpm run setup
pnpm db:up
pnpm db:migrate
pnpm account:create
pnpm dev
```

Requirements, commands, variables and API in [docs/development.md](docs/development.md).

## Documentation

- [Deployment](docs/deployment.md)
- [Development](docs/development.md)
- [Contributing and translating](CONTRIBUTING.md)
- [Reporting a security issue](SECURITY.md)
- [Architecture and decisions](docs/architecture.md)
- [Rules for agents](AGENTS.md) (in Spanish)

## Inspiration

The look and several ideas of the interface are inspired by
[Mastodon](https://joinmastodon.org); the side menu, by
[Nicolium](https://codeberg.org/nicolium/nicolium); and some details, such as the profile
counters, by [Pleroma](https://pleroma.social). Neurea is an independent project, not
affiliated with any of them.

## Licence

[GNU AGPL-3.0](LICENSE). You may use, modify and redistribute it. If you modify it and other
people use it over a network, you must offer them your code: publish it and set its address
in `SOURCE_URL`.

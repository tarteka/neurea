# Deployment

**English** · [Español](deployment.es.md)

`deploy/compose.yaml` brings up the whole instance: PostgreSQL, migrations, the backend and
Caddy, which obtains the HTTPS certificate and serves the frontend.

## Before you start

- The domain is permanent: changing it breaks the federated identity.
- Start with an empty database; do not reuse the development one.
- The domain points to the server and ports 80 and 443 are open.
- You need Docker with Compose and the repository code. Node is not required: ffmpeg and
  everything else are inside the images.
- Nothing else may be using ports 80 and 443. If the server already has another proxy
  (nginx, Apache) with more sites, this configuration will not work as is.

## Getting the code onto the server

Without a remote repository, with your changes already committed:

```bash
git bundle create neurea.bundle main      # on the development machine
git clone -b main neurea.bundle neurea # on the server
```

Do not copy the whole folder: you would take the development and rehearsal `.env` files.

## If the domain already serves another instance

This application imports nothing from Pleroma, Mastodon or any other software, so replacing
one **cannot be undone as far as the rest of the fediverse is concerned** once the new one
federates: the actor's address and keys change, and followers, posts and links are lost.
Make a full backup of the previous instance first.

## First time

```powershell
docker run --rm -v "${PWD}:/repo" -w /repo node:26-bookworm-slim node scripts/setup-env.mjs --deploy your-domain.example
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d --build --wait
docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm app node dist/modules/identity/cli/account.js create
```

The last command asks for the user, the password and the instance name. The user and the
domain make up your address (`@user@your-domain.example`) and cannot be changed; the name,
description and logo can be changed later in **Settings → Instance**.

Keep `KEY_ENCRYPTION_KEY` (in `deploy/.env`) off the server. With the container, the file is
owned by root.

If you turn on two-step verification and lose both the phone and the recovery codes, turn it
off from the server:

```powershell
docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm app node dist/modules/identity/cli/account.js disable-2fa
```

## Check

- `https://your-domain.example/api/health/ready` responds.
- You can sign in, post and upload a photo and an audio or video file.
- From a Mastodon account: search for yourself, follow, reply and send a direct message.

## Upgrading to a new version

Read the [CHANGELOG](../CHANGELOG.md) (in Spanish) first and make a backup (see below). On
the server, from a clone of the repository:

```bash
git fetch --tags
git checkout v0.17.4
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d --build --wait
```

Database migrations are applied automatically. `/nodeinfo/2.1` shows the running version.
Going back to an earlier version may require restoring the backup.

## Backup and restore

The scripts read the same variables as Docker Compose:

```bash
export COMPOSE_FILE=deploy/compose.yaml COMPOSE_ENV_FILES=deploy/.env
node scripts/backup.mjs
```

To restore over the instance, stop the application first. On a new server, recover
`deploy/.env` and run the "First time" start first, without creating the account.

```bash
docker compose stop web app
node scripts/restore.mjs backups/FILE.dump --force
docker compose up -d --wait
```

Without Node on the server, run them from a container:

```bash
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD:/repo" -w /repo \
  -e COMPOSE_FILE=deploy/compose.yaml -e COMPOSE_ENV_FILES=deploy/.env \
  docker:cli sh -c 'apk add -q nodejs && node scripts/backup.mjs'
```

The Docker socket gives full control of the server: use it only for this.

## Local rehearsal

With `node scripts/setup-env.mjs --deploy localhost:8443`, set `HTTP_PORT=8080`,
`HTTPS_PORT=8443` and `BIND_ADDRESS=127.0.0.1` in `deploy/.env`. The browser will warn
about the internal certificate.

## Source code (AGPL-3.0)

NodeInfo announces where the code is. With nothing configured it is
`https://github.com/tarteka/neurea`; if you modify the program, publish your version and set
its address in `deploy/.env`:

```
SOURCE_URL=https://example.org/your-user/neurea
```

Then run the second command of “First time” again.

# Self-hosting

Pagewright needs Node.js 22 or newer.

## Local trial

```bash
npm ci
npm run build
PAGEWRIGHT_DEV_OIDC=1 PAGEWRIGHT_PUBLIC_URL=http://127.0.0.1:8787 npm start
```

Open http://127.0.0.1:8787 and sign in as Maya Chen or Jonah Ellis. The process binds `127.0.0.1` by default. The local OIDC provider is off unless `PAGEWRIGHT_DEV_OIDC=1`, is refused unless `PAGEWRIGHT_PUBLIC_URL` is a loopback address, and is refused when `NODE_ENV=production`.

Docker trial, published only on loopback:

```bash
docker compose up --build
```

## Production compose

Copy `.env.example` to `.env`, fill in real values, then:

```bash
docker compose -f docker-compose.prod.yml up --build
```

The production file does not enable the development provider. Put a reverse proxy in front of the container. The sample compose file exposes port 8787 to the compose network and does not publish it on the host. Inside the container the process binds `0.0.0.0` so the proxy can reach it.

The container runs as the non-root `node` user. The image installs runtime dependencies only, including TypeScript and esbuild for page checks, and leaves `/app` non-writable.

## Environment variables

| Name | Required | Meaning |
| --- | --- | --- |
| `NODE_ENV` | production yes | `production` refuses the development provider and requires secrets. |
| `PORT` | no | Listen port. Default `8787`. |
| `PAGEWRIGHT_BIND` | no | Listen address. Default `127.0.0.1`. Docker images set `0.0.0.0`. |
| `PAGEWRIGHT_PUBLIC_URL` | yes in production | Browser origin, no trailing slash. Used for OIDC redirects and sandbox ancestors. Production requires `https://`. |
| `PAGEWRIGHT_DATA_DIR` | no | SQLite directory. Default `./data`. |
| `PAGEWRIGHT_SECRET` | yes in production | HMAC secret for sessions and frame tickets. Production requires at least 32 characters and rejects documented placeholders. |
| `PAGEWRIGHT_OIDC_ISSUER` | yes in production | Issuer URL. Production requires `https://`. |
| `PAGEWRIGHT_OIDC_CLIENT_ID` | yes in production | Confidential client id. |
| `PAGEWRIGHT_OIDC_CLIENT_SECRET` | yes in production | Confidential client secret. |
| `PAGEWRIGHT_ADMIN_ISSUER` | recommended | Issuer of the first admin. |
| `PAGEWRIGHT_ADMIN_SUBJECT` | recommended | Subject of the first admin. |
| `PAGEWRIGHT_ALLOWED_EMAIL_DOMAINS` | no | Comma-separated email domains allowed to sign in. |
| `PAGEWRIGHT_SANDBOX_ORIGIN` | no | Optional separate origin for sandbox frames. |
| `PAGEWRIGHT_DEV_OIDC` | no | `1` enables the local provider. Forbidden in production and on non-loopback public URLs. |
| `PAGEWRIGHT_ROOT` | no | Project root for SDK, fonts, and built UI. Default is the process cwd. |

## Reverse proxy

Terminate TLS at the proxy. Forward `Host` and the original scheme. Set `PAGEWRIGHT_PUBLIC_URL` to the public HTTPS origin.

Example nginx location:

```nginx
location / {
  proxy_pass http://127.0.0.1:8787;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

Do not strip cookies. Session cookies are `HttpOnly` and `SameSite=Lax`. They are `Secure` when `PAGEWRIGHT_PUBLIC_URL` starts with `https://`.

If you set `PAGEWRIGHT_SANDBOX_ORIGIN`, proxy that origin to the same app and keep it distinct from the UI origin.

## Backup

Stop writes or copy a consistent SQLite snapshot:

```bash
sqlite3 data/pagewright.sqlite ".backup data/pagewright-backup.sqlite"
```

Also keep `PAGEWRIGHT_SECRET`. Frame tickets and any derived HMACs depend on it. Store the OIDC client secret separately.

## Upgrade

1. Read the release notes.
2. Back up the database and secret.
3. Install the new version with `npm ci` and `npm run build`, or rebuild the image.
4. Start the server. Schema creation is additive for v0.1.
5. Sign in and open a published page to confirm the sandbox still loads.

Do not enable `PAGEWRIGHT_DEV_OIDC` on an upgraded production host.

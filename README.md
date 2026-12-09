# anatolii.tsi-ko.com

A personal website with a résumé and a portfolio, edited in place through a built-in admin mode and exportable as
styled PDFs.

- **Public pages:** home (`/`), résumé (`/resume`) and portfolio (`/portfolio`). PDF downloads are at
  `/resume.pdf`, `/resume-single-page.pdf` and `/portfolio.pdf` (the old `?pdf=true` URLs redirect there).
- **Admin mode:** log in at `/account/login` to edit sections, records and images directly on the pages.
- **PDF export:** headless Chromium renders a JavaScript-free copy of the page. Exports are cached and rebuilt after
  every edit. Visitors get the public version; a logged-in admin's résumé PDF also includes the phone number.

## Stack

Next.js 16 (Pages Router) with React 18 and TypeScript, NextAuth (credentials, JWT sessions), MongoDB 7,
puppeteer-core with the system Chromium, and SCSS modules. Runs in Docker Compose behind an nginx reverse proxy.
Tests use Vitest; CI runs on GitHub Actions.

## Repository layout

| Path | Contents |
| --- | --- |
| `src/pages/` | Pages and API routes (`api/resume/*`, `api/portfolio/*`, `api/pagePreviews/*`, `api/auth/*`, `api/health`, `api/sitemap`). |
| `src/lib/` | Server code: auth, client IP, data loaders, export service, image handling, validation, rate limits. |
| `src/utils/resume/api-helper.ts` | Generic CRUD route factories that every collection route uses. |
| `src/components/` | React components (résumé sections, portfolio, layout, admin controls). |
| `src/fixtures/` | Placeholder content for local development. |
| `scripts/` | Secret setup, password hashing and backup scripts. |
| `docker/mongo-init/` | MongoDB user provisioning. |
| `tests/` | Vitest unit and integration tests. |
| `docs/` | [Deployment and operations](docs/deployment.md), [security model](docs/security.md). |

## Local development

Requirements: Node.js 24 (see `.nvmrc`) and Docker.

```sh
npm ci
cp .env.example .env && chmod 600 .env
```

In `.env`, set `USER_FULL_NAME`, `USER_EMAIL` and `NEXTAUTH_URL=http://localhost:3000`, and point the database
setting at the local URI file: `MONGODB_URI_FILE=./secrets/local_mongodb_uri`. Then create the local secrets. The
app refuses secret files that group or other users can read.

```sh
mkdir -m 700 -p secrets
printf 'mongodb://127.0.0.1:27015/resume' > secrets/local_mongodb_uri
openssl rand -base64 48 | tr -d '\n' > secrets/auth_secret
printf 'admin' > secrets/admin_username
node scripts/hash-admin-password.cjs > secrets/admin_password_hash     # prompts for a password (16+ characters)
chmod 600 secrets/*
```

For PDF export in development, also set `PUPPETEER_EXECUTABLE_PATH` in `.env` to a local Chrome or Chromium binary.

Start a local MongoDB, without authentication and listening on 127.0.0.1:27015 only, then run the dev server:

```sh
docker compose -f docker-compose.local.yml up -d mongo
npm run dev          # http://localhost:3000
```

`docker-compose.local.yml` is for development machines only. It uses the same container names and `./data`
directory as the production file, and its Mongo has no authentication, so never run it on a server.

### Seed placeholder content

The pages return 503 until the database has at least the `personalInfo` and `skills` records. To load the
placeholder content from `src/fixtures/`:

```sh
for f in src/fixtures/*.json; do
  c=$(basename "$f" .json); [ "$c" = sampleResume ] && continue
  a=; head -c1 "$f" | grep -q '\[' && a=--jsonArray
  docker compose -f docker-compose.local.yml exec -T mongo mongoimport --quiet --db resume --collection "$c" $a < "$f"
done
```

On a production stack Mongo requires authentication, so run the import with the root credentials from the
mounted secrets:

```sh
for f in src/fixtures/*.json; do
  c=$(basename "$f" .json); [ "$c" = sampleResume ] && continue
  a=; head -c1 "$f" | grep -q '\[' && a=1
  docker compose exec -T mongo sh -c 'mongoimport --quiet --username "$(cat /run/secrets/mongo_root_username)" \
    --password "$(cat /run/secrets/mongo_root_password)" --authenticationDatabase admin \
    --db <database-name> --collection "$0" ${1:+--jsonArray}' "$c" "$a" < "$f"
done
```

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with hot reload. |
| `npm run typecheck` | TypeScript check. |
| `npm run lint` | ESLint (flat config, `next/core-web-vitals`). |
| `npm test` | Vitest suite. |
| `npm run build` | Production build (standalone output). |
| `npm run e2e` | Playwright end-to-end gates against the built app (see below). |
| `docker build -t site .` | Production image, the same build CI runs. |

CI runs install, typecheck, lint, test, build, `npm audit --omit=dev --audit-level=high` and a Docker build on pushes
to `main` and `develop` and on pull requests.

A second CI job, `e2e`, starts the standalone build against a MongoDB service with sample data and throw-away
secrets (`tests/e2e/serve.mjs`) and runs Playwright: smoke checks of every public page (status, headings, no console
errors or failed requests, CSP without inline scripts, one PDF download), axe WCAG 2.2 AA checks in light and dark on
Chromium and WebKit with an iPhone profile, and the admin editor round trip. To run it locally:

```sh
npx playwright install chromium webkit
npm run build
E2E_MONGO_URI=mongodb://127.0.0.1:27017 npm run e2e   # drops and reseeds the database `resume_e2e` only
```

## Deployment

See [docs/deployment.md](docs/deployment.md). It is not just `docker compose up`. A new host first needs a shared
Docker network and a TLS reverse proxy, a `.env` file, and generated secrets with the right ownership. After the
first start, it needs content: either restore a backup or seed placeholders.

## Security

See [docs/security.md](docs/security.md) for the security model and the deployment invariants. Please report
vulnerabilities privately through the contact address on the website rather than in a public issue.

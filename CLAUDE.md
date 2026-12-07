# CLAUDE.md

Personal résumé and portfolio site: Next.js 15 Pages Router, NextAuth credentials login, MongoDB, PDF export
through puppeteer-core with system Chromium, deployed with Docker Compose behind nginx. See `README.md` for setup,
`docs/deployment.md` for operations and `docs/security.md` for the security model.

## Commands

Use Node 24 (`.nvmrc`). If the default `node` is older, prefix PATH with a Node 24 install.

```sh
npm run typecheck && npm run lint && npm test && npm run build   # all must pass before committing
npx vitest run tests/<file>.test.ts                               # a single test file
docker build -t site-check .                                      # production image (also run in CI)
```

Lint has about 22 pre-existing warnings and must have 0 errors. Send long output to a file and read its tail.

## Architecture

- **API routes** are thin. Collection routes are 3-line files that call `crudCollectionRoute` or `crudRecordRoute`
  from `src/utils/resume/api-helper.ts`. Custom routes use `createRoute` from `src/lib/api/route.ts`, which provides
  method dispatch, 405 with `Allow`, a generic 500, and a guaranteed response. Set `bodyParser.sizeLimit` to 64kb
  on JSON routes.
- **Auth:**
  - `getAuthOptions()` in `src/lib/auth-options.ts` is lazy and cached, so the build reads no secrets;
  - API routes check `isAdminRequest`, and mutations also check `hasTrustedOrigin` (`src/lib/admin-auth.ts`);
  - pages use `getServerSession(req, res, getAuthOptions())`.
- **Client IP:** use only `getClientIp(req)` (`src/lib/client-ip.ts`). It trusts `X-Real-IP` only from
  `TRUSTED_PROXY_IPS`, never reads `X-Forwarded-For`, and `rateLimitKey` groups IPv6 by /64. NextAuth's `authorize`
  gets the IP through `src/lib/request-context.ts` (AsyncLocalStorage).
- **Data loaders:**
  - `src/lib/resume-data.ts` and `src/lib/portfolio-data.ts` take an audience, `public` or `admin`;
  - the public audience blanks private fields such as the phone number;
  - queries use `limit()` and `maxTimeMS()`;
  - records are validated in `src/lib/record-validation.ts`.
- **Exports:** `src/lib/export-service.ts` provides the cache with TTL, single-flight, a render queue and
  `ExportBusyError`. A content generation counter (`src/lib/content-version.ts`) invalidates the cache; call
  `onContentChanged()` after every write or upload. Exports use public data. The only exception is the admin's own
  résumé PDF (`src/lib/resume-pdf.ts`), which adds the phone number under `:owner` cache keys with
  `private, no-store`. Never serve an `:owner` export, or admin-audience data, to anyone else. Render helpers live in
  `src/lib/page-exports.tsx`, not in page files, so mongodb stays out of the client bundle.
- **Process-wide state** (rate limits, throttles, caches) must use `processState()` from `src/lib/process-state.ts`.
  Next builds API routes and pages in separate webpack runtimes, so module-level singletons are not shared.
- **Images:** uploads go through `src/lib/parse-form.ts`: random names, signature-checked JPEG, PNG, GIF and WebP,
  no SVG. Serving goes through `servePublicImage` (`src/lib/serve-image.ts`), which streams with `pipeline` and
  checks name patterns and the upload root.
- **Secrets:** read them with `readRuntimeSecret(NAME)` (`src/lib/runtime-secrets.ts`). In production it requires
  `NAME_FILE`. A file must be a regular file (not a symlink), non-empty, at most 16 KB, and have no group or other
  permission bits.
- **Audit:** use `auditLog(event, fields)` (`src/lib/audit-log.ts`), which writes one JSON line to stdout. Never
  log secrets or request bodies.

## Rules

- Keep every security property in `docs/security.md` intact. In particular:
  - no route reaches the DB before the auth check;
  - no inline `<script>` (the CSP blocks it; scripts go in `public/`);
  - no `next/image` optimizer;
  - no new published ports in `docker-compose.yml`;
  - never trust `X-Forwarded-For`.
- New API behaviour needs tests in `tests/` (Vitest, Node environment, `@/` alias). Tests must fail without the
  change: check this with a negative run.
- Do not commit `.env`, `secrets/`, `data/`, `uploads/` content, `reviews/` (internal notes, gitignored) or
  `src/fixtures/sampleResume.json`.
- Docs are public: keep them generic, with no hostnames, IPs, account names or incident details.
- Do not touch running containers or local data folders unless asked. Use separate container names for any test
  stack.

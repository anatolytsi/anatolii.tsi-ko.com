# Security model

This page describes how the site protects itself, and which deployment settings the protections depend on. Setup
steps are in [deployment.md](deployment.md).

## Trust boundaries

- **Anonymous visitors** can read the public pages, public images and PDF exports. Everything they receive comes
  from loaders that drop private fields and hidden or unpublished records. The phone number, for example, is
  visible only to the admin.
- **The admin** is a single account. It is the only identity that can call the write APIs, upload files or see
  private fields.
- **The reverse proxy** is trusted only for the client IP header (`X-Real-IP`), and only when the connection comes
  from an address listed in `TRUSTED_PROXY_IPS`.
- **MongoDB** is reachable only on an internal Docker network, and only with credentials.

## Authentication

- Credentials login through NextAuth. The password is checked against a salted scrypt hash read from a secret file;
  the plaintext password is never stored. The username comparison takes constant time.
- Sessions are encrypted JWTs (NextAuth) keyed with a random secret, and expire after 8 hours.
- Brute-force protection, per client IP (IPv6 grouped by /64):
  - after 5 failures within 15 minutes, further attempts are rejected without hashing;
  - only one attempt per client is checked at a time, so parallel bursts cannot overrun the limit;
  - a server-wide cap on password checks per minute and a single hashing slot keep CPU use bounded.
- Every login attempt and throttle event is written to the audit log. Throttle events are logged once per window,
  so floods cannot fill the log.

## Authorization and API hardening

- The collection routes go through a shared route wrapper. The upload routes make the same admin-session and
  `Origin` checks in their own handlers. The wrapper does the following:
  - the admin session is checked before any database access;
  - unknown methods get `405`;
  - errors return a generic `500` without internal details;
  - a response is always sent.
- State-changing requests must carry an `Origin` matching `NEXTAUTH_URL` and, for JSON, a JSON content type. This
  blocks cross-site request forgery.
- JSON bodies are limited to 64 KB. Uploads are limited to 10 files of up to 10 MB each, and 12 MB per request.
- Records are validated against per-collection schemas. Unknown fields and operator keys such as `$where` are
  rejected. The public page loaders cap how many documents they read and how long a query may run.
- Every write, delete and upload is recorded in the audit log, together with the client IP.

## Content and browser protections

- The Content Security Policy allows scripts only from the site itself and Google Analytics: no inline scripts and
  no `eval` in production. Frames, plugins and foreign form targets are blocked.
- JSON data blocks (`application/ld+json`, with `<` escaped) are the only inline `<script>` elements allowed. The
  browser does not execute them.
- Other response headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a strict `Referrer-Policy`,
  a restrictive `Permissions-Policy`, and `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy` set to
  `same-origin`.
- Markdown in records is rendered without raw HTML. Links may only use safe schemes or site-relative paths.
- **Uploads:**
  - only JPEG, PNG, GIF and WebP are accepted, verified by file signature; SVG is refused;
  - stored files get random names;
  - images are served with `nosniff` and a sandboxing CSP, and only names matching a strict pattern resolve,
    inside the upload root.
- The Next.js image optimizer (`/_next/image`) is disabled.

## PDF exports

- Visitors' exports are built from public data only. An admin's own résumé export has the same public content plus
  the private contact details. It is cached under separate keys and sent with `Cache-Control: private, no-store`,
  and the public résumé export carries `Vary: Cookie`, so the two are never mixed up. Public exports never carry a
  `Set-Cookie`. Exports are served by API routes (`/resume.pdf`, `/resume-single-page.pdf`, `/portfolio.pdf`).
- The admin's preview of the one-page PDF is a picture made in the same render queue from public data. Its route
  checks the admin session first and answers with `Cache-Control: private, no-store`. Nothing is shown in a frame.
- Chromium renders with JavaScript disabled, and every network request is blocked except inline `data:` resources.
  Each render uses a fresh temporary profile and has a hard timeout.
- Renders are queued, and limited in concurrency and per client, so exports cannot exhaust CPU or memory. Results are
  cached and rebuilt after content changes.

## Runtime and data

- Containers:
  - the app runs as an unprivileged user, on a read-only root filesystem, with no Linux capabilities and
    `no-new-privileges`, under memory, CPU and process limits;
  - logs are size-capped;
  - both containers have health checks.
- Secrets (session secret, admin credentials, database credentials) are files mounted read-only. The app refuses
  secret files that group or other users can read, and they are never in the image, `.env` or logs.
- MongoDB runs with authentication and has no published port. The app's database user has `readWrite` on its own
  database only.

## Deployment invariants

The protections above hold only when the deployment keeps these rules:

1. **Never publish MongoDB's port, and never run it without authentication.** Docker-published ports bypass host
   firewalls such as `ufw`.
2. **Set `TRUSTED_PROXY_IPS` to the proxy's exact address, never a whole shared network.** The proxy must set
   `X-Real-IP` and clear `X-Forwarded-For`. If the client IP is wrong, all visitors share one throttle bucket.
3. Keep `secrets/` files at mode `0400`, owned by the container user that reads them, and outside version control.
4. Rate-limit the login endpoints at the proxy. The app's own limits protect a single instance; edge limits also
   absorb distributed floods.
5. Rebuild images regularly (base OS, Chromium, Node.js), and merge dependency updates once CI passes.

## Known limitations

- A flood of login attempts spread over many IP addresses can exhaust the server-wide hashing budget, which delays
  or rejects legitimate logins for its duration. Proxy rate limits reduce the risk, but there is no CAPTCHA and no
  second factor.
- Rate-limit state is per process and resets when the container restarts.
- Analytics loads a third-party script (Google Tag Manager). The CSP allows only that origin.

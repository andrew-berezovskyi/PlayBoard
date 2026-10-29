# Security boundaries

Playboard uses React/TypeScript in `apps/web`, a Fastify/TypeScript API in `apps/server`, and PostgreSQL. The browser receives only `dist/web`; server bundles, environment files, mail, dumps and database drivers are not public assets. ESLint rejects server/Node-only imports in browser source. Vite also restricts development filesystem access to frontend source, shared packages and dependencies. Production browser source maps are disabled.

Developer tools cannot be disabled as a security boundary. A player can inspect downloaded JavaScript, public game rules, their own data and their own authenticated requests. Authorization must protect every API/Socket.IO operation independently of the UI. Database credentials, mail keys, password hashes and session-token hashes are never returned by profile or match APIs. Keep secrets outside `VITE_*` variables.

## Authentication and recovery

- Argon2id hashes passwords; registration/reset accept 12–128 characters without truncation. Unknown logins verify a dummy hash. Sessions and single-use email/reset tokens use 256-bit random credentials; only SHA-256 token hashes are stored.
- Production sessions use Secure, HttpOnly, SameSite=Lax, Path=/ and `__Host-` cookie names. Login rotates the current session. Logout, password changes and recovery revoke sessions server-side; each WebSocket action rechecks authentication. Broadcasts only signal a changed match ID and never include private snapshots.
- Reset links expire after one hour, are sent in URL fragments and can be consumed once transactionally. Recovery invalidates all sessions and outstanding reset links. Responses to forgotten-password requests do not disclose whether an account exists. Provider timing can still vary; a generic response is not a promise of constant-time email delivery.
- Auth routes have 10/minute/IP and general API routes 120/minute/IP limits. An additional atomic PostgreSQL budget limits login attempts per email to 15 per 15 minutes, and reset/verification mail to five per hour per destination/account. Subjects are hashed. Limits expire automatically and never permanently lock an account.
- Account owners can list opaque session IDs/timestamps and revoke other sessions after current-password verification under a user row lock. No raw/hash session credential is exposed. Sensitive password/deletion operations likewise require current credentials.
- Recovery assumes continued access to the verified mailbox. MFA/passkeys and recovery codes are not implemented; do not claim protection against every phishing or stolen-mailbox scenario.

## Uploads and profile privacy

Verified accounts may store one avatar and one background in PostgreSQL. Inputs must be static JPEG, PNG or WebP, at most 2 MiB and 16,777,216 decoded pixels, with both dimensions at least 32. The API validates signatures, decodes with Sharp safety limits, rejects animation/active formats, removes original metadata and re-encodes to WebP. Avatars become 256×256 (maximum 70,000 stored bytes); backgrounds fit within 1600×1600 (maximum 400,000 stored bytes). Original filenames and original files are discarded. Processing has an eight-second timeout and a two-job process concurrency cap; uploads have an account budget of 12/hour and an additional IP limit. JSON upload bodies alone have a larger bounded body limit; other routes keep the 16 KiB limit.

Media URLs use generated versions. Responses have a fixed `image/webp` type, nosniff and private/no-store caching. Backgrounds are owner-only. Private avatars are available only to the owner and actual match opponents; blocks are enforced. Public avatars are intentionally visible on public profiles. Replacing/removing media makes the previous version URL return 404. Account deletion cascades media. Country/region is an optional, validated, self-selected public/opponent label, not verified residence or IP geolocation. Flags are bundled locally under their MIT license; no flag CDN receives visitor IPs.

## Requests, storage and deployment

Writes require an exact allowed Origin, a custom client header and JSON. Cross-site API fetches are rejected. Helmet provides CSP, nosniff, frame restrictions, no-referrer and a restrictive permissions policy. React escapes text; no uploaded SVG/HTML or arbitrary CSS/remote background URL is accepted. SQL uses parameters, strict schemas reject extra fields, and error responses omit SQL/stacks. Logs omit bodies and token-bearing queries and redact cookies/authorization. Private routes/API responses are noindex; robots.txt is not an access-control mechanism.

Production PostgreSQL verifies TLS certificate/hostname. Proxy trust remains fail-safe: only explicitly configured, verified IP/CIDR ranges are trusted. Shared proxy addresses can share IP rate limits; verify the hosting proxy chain before tuning. Never blindly trust arbitrary forwarded headers. Migrations use an advisory lock and a transaction. Saved-game quotas, retention and backup/restore procedures are documented in DATABASE.md and OPERATIONS.md. Backups include personal data and must stay private.

The service runs on Render Free with Neon and Brevo. Cold starts, provider quotas, physical-device checks, external backup scheduling, operational monitoring and comprehensive abuse detection remain separate operational concerns. Automated dependency, secret, integration, browser and accessibility checks reduce risk; they do not establish that every possible vulnerability has been ruled out.

References: [OWASP uploads](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html), [authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [recovery](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

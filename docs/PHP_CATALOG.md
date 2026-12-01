# PHP catalog API · Залікова робота

Playboard combines a Vue 3 storefront, a PHP JSON catalog API and the existing PostgreSQL database. PHP has an explicit responsibility: read active products and return their public fields. Accounts, games, orders and payments are handled by the TypeScript modular monolith.

## Request path

1. `apps/web/src/shop/Shop.vue` loads `/api/shop/catalog` through the fetch-based `api` helper.
2. `apps/server/src/catalog-service.ts` forwards to the fixed loopback PHP address, validates JSON with Zod and caches public responses for 30 seconds. It never substitutes a static catalog.
3. `apps/catalog-api/public/index.php` uses PDO PostgreSQL, a read-only transaction, a three-second SQL timeout and explicit public columns.
4. `shop_products` contains 13 initial products. Migration `0013_shop_catalog.sql` seeds once; redeployments preserve edited prices.
5. Vue renders components reactively. Search/category filters/sorting/totals use `computed`, components use props/emits and a deep `watch` persists the cart.

`GET /api/shop/catalog` returns `{ "products": [...] }`. Each item has `id`, `category`, integer UAH `price`, bilingual `name`/`description`, local `image` and optional `game`. Unknown PHP routes return JSON 404, writes return 405, failures return generic JSON 503. Catalog errors offer retry without erasing localStorage.

Order creation reads the same PostgreSQL table and never accepts client pricing. Orders keep historical item snapshots; repeated requestId returns the original order even after catalog changes.

## Assignment evidence

- Catalog: 13 database items with names/prices/images/categories, loaded through HTTP JSON.
- Vue: computed search/category filtering without reload, plus price sorting.
- Cart: add, quantity +/−, remove, immediate header counter and total.
- Components: `ProductCard.vue`, `CartItem.vue`, typed props and emits.
- Persistence: localStorage through `watch`, defensive parsing and failed-request retention.
- States: separate empty cart, no results, loading and retryable errors.
- Responsive layout: browser checks include 320px without horizontal overflow.
- Extras: validated checkout, nationwide pickup lookup, persisted orders, signed sandbox LiqPay callbacks and staff processing.
- PHP requirement: a real SQL-backed PHP API replaces the imported frontend product array.
- Submission: bilingual README, launch instructions, screenshot, meaningful commits and root `AGENTS.md`. The student prepares lecture notes personally.

**Database choice:** the teacher names MySQL or SQLite. By the owner's decision this project keeps PostgreSQL/Neon. PDO supports PostgreSQL; one database avoids migrating existing transactional account/game/order data and maintaining duplicate stores. This is a deliberate documented deviation; acceptance remains the teacher's decision.

## Local verification

Use Node.js 24, PHP 8.5 with `pdo_pgsql`, and PostgreSQL (`npm run db:local`). Follow README for environment/migrations, then `npm run dev`. PHP:127.0.0.1:3002, Fastify:3001, Vite:5173. Set `PHP_BIN` if needed.

Stop dev before `npm test`: real PHP integration tests own port 3002. Tests verify SQL-backed JSON, price changes/deactivation and route protection. The shop browser scenario uses the real PHP catalog; its auth/delivery/checkout providers are explicit fixtures. CI checks PHP syntax and builds the production Docker image.

## Production access and deployment

Provision `playboard_catalog` outside source control: LOGIN, NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, connection limit 4. Grant database CONNECT, public-schema USAGE and SELECT on `shop_products` only. The migration grants SELECT if this role exists; existing installations can grant it explicitly after migration. Do not grant `neon_superuser`, ownership, user/order reads or product writes.

Store the role's URL in Render `CATALOG_DATABASE_URL`, using `sslmode=verify-full`. The owner URL remains `DATABASE_URL`. PHP receives a filtered environment, verifies TLS and rejects account-read/catalog-write/admin privileges. No credentials enter Docker layers, Git, public JSON or logs. PHP does not receive payment/email keys.

The Dockerfile runs Node/FrankenPHP as UID 10001. Only Node's public listener is exposed; PHP is loopback-only. The supervisor runs migrations, checks PHP readiness and starts Node; signals/failures stop both processes. Render checks database-free `/api/health`; `/api/ready` explicitly probes PostgreSQL/PHP. External database failures still return safe API errors.

## Neon review — 1 December 2026

The account console showed Free: 1 GB storage/project, 100 compute hours/month and 10 branches. A read-only SQL diagnostic measured `neondb` at 10,059,776 bytes (9.59 MiB), below 1% of 1 GB. New December counters initially showed zero compute/network usage; this is not a full-month measurement. An archived inactive branch resumed automatically on a query.

The published Free plan also lists 5 GB public network transfer/month. Catalog pictures are static Render assets; product rows contain image URLs. Other platform data shares the database quota.

Maintenance schedules actual clock deadlines/pending bot moves instead of querying every two seconds. Auth cleanup runs at most hourly on real application activity, and hosting liveness avoids SQL. This reduces idle wakeups; continuous player activity and provider quotas still require measurement, capacity planning and budgeting.

References: [PDO PostgreSQL](https://www.php.net/manual/en/ref.pdo-pgsql.php), [FrankenPHP Docker](https://frankenphp.dev/docs/docker/), [Render Docker](https://render.com/docs/docker), [Neon pricing](https://neon.com/pricing).

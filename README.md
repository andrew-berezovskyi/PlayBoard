# Playboard

[![Quality checks](https://github.com/andrew-berezovskyi/PlayBoard/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/andrew-berezovskyi/PlayBoard/actions/workflows/check.yml)

**An online board-game platform with lessons, matchmaking and a Vue storefront.**

[Українською](README.uk.md) · [Live beta](https://playboard-rc19.onrender.com/) · [Documentation](docs/ARCHITECTURE.md)

Playboard brings Chess, Draughts-64 and Wayline—an original game with movement cards—into a responsive Ukrainian and English interface. Start as a guest, challenge a friend or practice with a bot, then create an account to keep your progress across devices.

## Games and learning

- **Play:** private invitations, matchmaking, ranked and casual games, server clocks, reconnection and replays. Three bot levels use bounded server-side search; stronger levels look further ahead, with tactical exchange analysis in chess and draughts.
- **Learn:** guided courses, tactical exercises, hints, daily challenges and practice games.
- **Progress:** separate ratings, XP, achievements, streaks and friends. Bookmark up to 10 finished games; unsaved full replays expire after 90 days.
- **Personalize:** six board palettes, piece styles, backgrounds, glass surfaces, sound and motion controls. Upload an avatar and choose an optional country flag.
- **Stay focused:** a collapsible sidebar holds navigation and account controls. Language and theme controls appear in the expanded menu; the brand opens Home.

Designed for phones and desktops with CSS Grid/Flex, media queries, touch and keyboard controls, locally hosted Fixel, and light/dark themes.

## Vue shop · Practical assignment 2

[Open the shop](https://playboard-rc19.onrender.com/shop) for 13 board-game sets, accessories and merchandise. Vue 3 handles search, category filtering, sorting, cart quantities, totals and checkout. The browser restores the cart from localStorage. Checkout supports Nova Poshta pickup-point lookup and LiqPay sandbox when configured.

Follow the [local setup](#run-locally), then open [localhost:5173/shop](http://localhost:5173/shop). The storefront fetches its catalog from the real PHP API.

The assignment implementation is in `apps/web/src/shop`. `Shop.vue` uses `computed` for filtering, sorting, quantities and totals, and a deep `watch` to persist the cart. `ProductCard.vue` and `CartItem.vue` communicate through typed props and emitted events. Empty-cart and no-results states are separate. Browser tests cover cart updates, reload persistence, checkout validation and a 320px viewport.

Submission also requires the student's own JavaScript and Vue lecture notes.

The PHP final assignment moves the catalog into PostgreSQL and serves JSON through PHP/PDO. Both Vue reads and server order pricing use `shop_products`. See [assignment evidence and database rationale](docs/PHP_CATALOG.md) and bilingual [agent instructions](AGENTS.md). PostgreSQL deliberately differs from the teacher's MySQL/SQLite wording.

![Playboard Shop catalog](docs/screenshots/shop-desktop.png)

Signed-in shoppers can track their orders and resume payment. Payment status updates automatically. Authorized staff can filter orders and update their handling status. [Shop operations and photo credits](docs/SHOP_OPERATIONS.md) · [Privacy policy](https://playboard-rc19.onrender.com/privacy)

## Texas Hold’em

Texas Hold’em supports private, two-player fixed-limit tables with virtual chips. Open Poker from the game library, or learn the rules in Learn. Tables are stored in PostgreSQL and can be reopened after navigation or a server restart. Inactive tables expire after 90 days.

## Architecture

The browser uses React for games and learning and Vue for the shop. Fastify and Socket.IO handle API requests and live games. The PHP/PDO service reads the catalog from PostgreSQL through a dedicated read-only database account.

React · Vue 3 storefront · TypeScript · PHP 8.5/PDO · Vite · Fastify · Socket.IO · PostgreSQL

- `apps/web` — browser interface, localization and styles.
- `apps/server` — authentication, authorization, matches, bot workers and migrations.
- `apps/catalog-api` — PHP JSON catalog with an isolated read-only database login.
- `packages/games` — shared game rules; the server validates every move.
- `packages/shared` — contracts, learning content and ratings.
- `tests` — unit, database integration and browser checks.

Database credentials and email keys belong only on the server. Sessions use HttpOnly cookies; passwords use Argon2id. Photo uploads are size-limited, decoded and re-encoded by the server. Build checks reject server credential markers and source maps in browser output. See [security](docs/SECURITY.md) for controls and limitations.

## Run locally

Requires Node.js 24, PostgreSQL and PHP 8.5 with `pdo_pgsql` (set `PHP_BIN` if needed). On Windows:

```powershell
npm ci
Copy-Item .env.example .env
npm run db:local
```

Keep the database terminal open. In another terminal:

```powershell
npm run db:migrate
npm run dev
```

Open [localhost:5173](http://localhost:5173). Alternatively, use `docker compose up -d` for the local database. Development email is written to ignored `.local/mail` files. Configuration is documented in [.env.example](.env.example); never place secrets in `VITE_*` variables.

## Automated quality checks

GitHub Actions runs on pushes to `main` and pull requests. Documentation-only changes skip CI. New commits cancel outdated runs on the same branch to reduce unnecessary usage.

Each automatic run checks for secrets, applies migrations to disposable PostgreSQL, runs TypeScript, ESLint, unit/integration tests and the production build, then checks Home at 320–1920 px across both languages, themes and account states, including automated accessibility checks. Failures retain browser diagnostics for seven days.

To run all browser scenarios, choose **Actions → Quality checks → Run workflow → Full browser suite**. Locally:

Stop the dev server before unit tests because the real PHP integration test uses port 3002. CI installs PHP and builds the Node/PHP production Docker image.

```powershell
npm run check
npx playwright install chromium firefox webkit
npm run test:e2e
```

The badge reports the latest workflow result. Tests use local fixtures and an isolated database.

## Hosting and project status

[Live beta](https://playboard-rc19.onrender.com/) runs on Render Free with Neon PostgreSQL and Brevo email. The server can take about a minute to wake after inactivity. Free quotas limit capacity and availability.

The project remains in beta. Rare chess dead positions, tournament-specific draughts exceptions, long-term Wayline balance, advanced abuse prevention and physical-device accessibility reviews remain areas for improvement. Bots have no certified Elo rating. MFA, OAuth, chat, PWA and Stockfish are not implemented. Operational backup scheduling and proxy/client-IP validation require ongoing attention.

## Further reading

[Architecture](docs/ARCHITECTURE.md) · [Game rules](docs/GAME_RULES.md) · [API](docs/API.md) · [Database](docs/DATABASE.md) · [Deployment](docs/DEPLOYMENT.md) · [Security](docs/SECURITY.md) · [Licenses](docs/LICENSES.md)

Andrew Berezovskyi reserves all rights in his original project code, text, and assets. See [the copyright notice](LICENSE). Fixel (SIL OFL), flag-icons (MIT), credited photographs, and dependencies retain their own terms. See [the license inventory](docs/LICENSES.md) and [photo credits](apps/web/public/shop/photo-credits.txt).

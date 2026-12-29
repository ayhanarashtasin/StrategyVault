# StrategyVault

Next.js (App Router) + Neon Postgres web app for exploring, grouping, filtering, and reviewing all **7,781** TradingView strategies (including **5,403** open-source Pine Scripts and TradingView chart screenshots).

## Stack
- **Frontend:** Next.js App Router, React 19, Tailwind CSS v4, Apple-inspired dark glassmorphic UI, Lucide icons, native `<dialog closedby="any">` modal
- **Database:** Neon Postgres 17 (`node-postgres` with `@vercel/functions` `attachDatabasePool`)
- **Hosting:** Vercel (with pooled `DATABASE_URL` and optional `TEAM_ACCESS_CODE` gate)

## Environment Variables (`.env`)
- `DATABASE_URL` — Neon pooled connection string (`-pooler`) for runtime queries
- `DATABASE_URL_UNPOOLED` — Neon direct connection string for schema creation and imports
- `DATA_SOURCE_DIR` — Local path to `E:/EC/Strategy_List_TradingView` (importer only)
- `TEAM_ACCESS_CODE` — Optional passcode to gate the app behind a team login screen
- `SESSION_SECRET` — Secret used to sign HttpOnly team session cookies

## Commands
```bash
npm install
npm run import:neon   # Idempotent schema creation + bulk import into Neon
npm run dev           # Local dev server (http://localhost:3000)
npm run build         # Production build
npm start             # Serve production build
```

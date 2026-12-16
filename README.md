# Paradent POS

Point of sale and back office for **Paradent Enterprises** (motorbike riding gear, retail and wholesale, with in-house production). Amounts are in Sri Lankan rupees (Rs.).

## What it does

- **Tills:** retail and wholesale point of sale, receipts and A4 invoices, returns.
- **Cash:** retail, wholesale and main cash trays, with a full log; cheques in and out.
- **Customers:** dealer accounts, credit limits, balances and payments.
- **Stock:** products and variants, raw materials, production lines, adjustments and transfers between central, retail and wholesale stock.
- **Purchasing:** suppliers, purchase orders, receiving (weighted-average cost) and the supplier ledger.
- **Reports:** dashboard and sales, stock and cash reports.
- **Settings:** store details, promo codes, main cash, encrypted backups.

## Stack

| Part | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4, shadcn/Radix components, lucide icons |
| Data | PostgreSQL with Prisma 5 |
| Sign-in | NextAuth v4 (credentials, JWT) |
| Files and backups | UploadThing |
| Tests | Playwright |

Note: Next 16 differs from older versions. Read the guides in `node_modules/next/dist/docs/` before changing framework code (see `AGENTS.md`).

## Roles

| Login | Role | Sees |
| --- | --- | --- |
| admin | Super admin | Everything |
| retail | Cashier | Retail till, its cash tray, sales, returns, stock view |
| wholesale | Wholesale staff | Wholesale till, its cash tray, dealers, sales, returns, stock view |

Each role is checked twice: pages and API calls in `proxy.ts` (rules in `lib/route-access.ts` and `lib/api-access.ts`), and inside the API handlers for trays and channels (`lib/api-auth.ts`).

The logins come from environment variables. **Unset values fall back to `admin / Admin@123`, `retail / Retail@123` and `wholesale / Wholesale@123`**, so production must set all six.

## Run it locally

Needs Node 20+ and PostgreSQL.

```bash
npm install
cp .env.example .env        # fill in DATABASE_URL, DIRECT_URL and NEXTAUTH_SECRET at least
npm run db:push             # create the tables
npx tsx prisma/seed.ts      # optional sample data (downloads tsx on first run)
npm run dev                 # http://localhost:3000
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Develop, build (runs `prisma generate`), serve |
| `npm run lint` | ESLint |
| `npm run test:security` | Role checks: API rules, live requests per role, every screen per role (no 403s, no console or hydration errors). Never writes data. |
| `npm run test:integrity` | Concurrency and money tests. **Writes data**, so it only runs when `DATABASE_URL` names a throwaway database containing `integrity_tmp`. |
| `npm run baseline` | Screenshots of every screen per role at phone, tablet and desktop sizes |
| `npm run a11y` | Accessibility scan of every screen |

Set `BASELINE_URL` (for example `http://localhost:3000`) to test a running server; otherwise Playwright starts one on port 3100.

## Backups

Backups are encrypted (AES-256-GCM, `BACKUP_ENCRYPTION_KEY`) and uploaded to UploadThing. They run on the schedule set in **Settings → Backup**, when an admin opens the app, and from `GET /api/cron/backup` with `Authorization: Bearer <BACKUP_CRON_SECRET>`. The old `?secret=` form still works but logs a warning and will be removed.

## Project layout

```
app/(dashboard)/   screens (server layout reads the login, client shell draws menus)
app/api/           API route handlers
app/login/         sign-in screen
components/        UI: pos/, print/ (receipts, invoices: keep layouts unchanged), ui/, layout/ …
lib/               business logic: cash drawer, pricing, document numbers, access rules …
prisma/            schema and seed
tests/             Playwright: security/, integrity/, visual/
docs/              redesign plan and design system, security and data-integrity notes, release checklist
```

## Documentation

- `docs/ui-redesign/`: the redesign plan, design system, workflow checklist and release steps.
- `docs/security/`: role checks, data-integrity fixes and follow-ups.

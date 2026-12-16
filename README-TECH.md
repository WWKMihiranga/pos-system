# Paradent POS: technical README

Point of sale and back office for Paradent Enterprises (motorbike riding gear: retail, wholesale and in-house production). Currency is Sri Lankan rupees (Rs.). This file is for developers. The product overview is in [README.md](README.md).

## Contents

1. [Stack](#stack)
2. [Run it locally](#run-it-locally)
3. [Environment](#environment)
4. [Architecture](#architecture)
5. [Roles and access](#roles-and-access)
6. [Money, stock and numbering rules](#money-stock-and-numbering-rules)
7. [UI and design system](#ui-and-design-system)
8. [Tests](#tests)
9. [Backups](#backups)
10. [Deploy, release and rollback](#deploy-release-and-rollback)
11. [Project layout](#project-layout)
12. [Conventions](#conventions)
13. [Known gaps](#known-gaps)

## Stack

| Part | Choice |
| --- | --- |
| Framework | Next.js 16.3 (App Router, Turbopack), React 19.2, TypeScript |
| Styling | Tailwind CSS v4 with design tokens in `app/globals.css`; shadcn/Radix primitives; lucide icons |
| UI helpers | `sonner` (toasts), `vaul` (bottom sheets), `cmdk` (Ctrl+K palette), `recharts` (reports, loaded on demand) |
| Data | PostgreSQL with Prisma 5 |
| Sign-in | NextAuth v4: credentials provider, JWT sessions |
| Files and backups | UploadThing |
| Tests | Playwright (browser, API and direct route-handler tests), axe-core |
| Hosting | Vercel (`main` deploys to production) |

**Next 16 is not the Next.js you may know.** Read the guides in `node_modules/next/dist/docs/` before changing framework code. For example, `middleware.ts` is now `proxy.ts` and exports `proxy`.

## Run it locally

Needs Node 20+ and PostgreSQL.

```bash
npm install
cp .env.example .env        # fill in at least DATABASE_URL, DIRECT_URL and NEXTAUTH_SECRET
npm run db:push             # create the tables from prisma/schema.prisma
npx tsx prisma/seed.ts      # optional sample data (fictional dealers and products)
npm run dev                 # http://localhost:3000
```

Sign in with the logins from `.env`. Unset values fall back to `admin / Admin@123`, `retail / Retail@123` and `wholesale / Wholesale@123`.

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | yes | Postgres (pooled and direct). Prisma uses the direct URL for schema changes. |
| `NEXTAUTH_SECRET` | yes in production | Signs login tokens. In production a missing value is an error (`lib/auth-secret.ts`); a development-only fallback exists locally. |
| `NEXTAUTH_URL` | yes | Public URL of the app. |
| `ADMIN_*`, `RETAIL_*`, `WHOLESALE_*` (`_USERNAME`, `_PASSWORD`) | yes in production | The three logins. **Unset values fall back to the defaults above**, so set all six. |
| `UPLOADTHING_TOKEN` | for uploads and backups | Product images and backup uploads. Leave it blank in test runs so no backup is uploaded. |
| `BACKUP_ENCRYPTION_KEY` | for backups | AES-256-GCM key for backup files. |
| `BACKUP_CRON_SECRET` | for scheduled backups | Bearer token for `GET /api/cron/backup`. |

## Architecture

```
Browser ──► proxy.ts ──► app/(dashboard)/…   screens: server layout + client shell
              │                 │
              │                 └─► app/api/…  route handlers ──► lib/* business rules ──► Prisma ──► Postgres
              └─ checks the login and the role for every page and every /api call
```

- **Screens:** `app/(dashboard)/layout.tsx` is a server component. It reads the session with `getServerSession` and passes it to `SessionProvider`, so pages render on the server with no client-side loading gate. `components/layout/DashboardShell.tsx` is the client frame: sidebar, header, phone tab bar, Ctrl+K palette and the role redirect.
- **API:** route handlers in `app/api/**`. Business rules live in `lib/`, notably:
  - `cash-drawer-server.ts`: the three cash trays and their log
  - `sale-validation.ts`: price and total checks
  - `doc-numbers.ts`: document numbering
  - `production-line-stock.ts`, `material-type-stock.ts`: production and material stock
  - `weighted-cost.ts`: cost price on receipt
  - `pricing-engine.ts`: wholesale volume tiers
  - `backup*.ts`: backups
- **Stock** is held in three pools per variant: `centralStock` (workshop and store), `retailStock` and `wholesaleStock`. `stockQuantity` is their total. Purchases of bought-in items land in retail, made items in central, and transfers move stock between pools.
- **Cash** is held in three trays: `RETAIL`, `WHOLESALE` and `MAIN`. Each change writes a `CashDrawerLog` row, and logs are never deleted.
- **Printing:** receipts and A4 invoices are in `components/print/*`. Their layout is fixed by agreement with the client, so don't change it as a side effect of UI work.

## Roles and access

| Login | Role | Access |
| --- | --- | --- |
| admin | `SUPER_ADMIN` | Everything |
| retail | `CASHIER` | Retail till, retail tray, sales and returns (retail only), stock view |
| wholesale | `WHOLESALE_STAFF` | Wholesale till, wholesale tray, dealers, sales and returns (wholesale only), stock view |

`MANAGER` exists in the permission matrix (`lib/permissions.ts`), but no login uses it yet.

Access is enforced on the server in two layers:

1. **`proxy.ts`**: every page is checked against `lib/route-access.ts` and every `/api` request against `lib/api-access.ts` (`API_RULES`, by path and HTTP method). The gate fails closed: an API route that isn't listed is admin only. Signed out gives 401; wrong role gives 403.
2. **Inside handlers** (`lib/api-auth.ts`): rules that depend on the request body or record.
   - A cash drawer action must target the caller's own tray.
   - A single-channel role sees and returns only its own channel's sales.
   - `GET /api/cash-drawer` returns only the caller's own tray and log to till roles (no Main Cash).
   - The low-stock count is forced to the caller's channel.

**When you add an API route, add it to `API_RULES`.** `npm run test:security` checks that every screen a role can open can still make all of its API calls.

## Money, stock and numbering rules

- **One transaction per business action.** A sale saves the sale, its items, stock decrements, payments, cheques, the promo use, the change top-up and the cash-tray credit together, or saves nothing.
- **Concurrency:**
  - Cash trays are locked with `SELECT … FOR UPDATE`, in sorted order, before they're read.
  - Stock is decremented conditionally (`updateMany … where pool >= qty`), so two sales can't sell the last unit twice.
  - Returns lock the sale row.
- **Server-side checks** (`lib/sale-validation.ts`):
  - Retail unit prices must equal the current catalogue price.
  - Wholesale prices are typed in, but must be 0 or more.
  - Line totals, subtotal and grand total must add up.
  - Discounts are capped: the dealer discount at the dealer's percentage, the promo discount at the code's value.
- **Promo codes** are re-validated and counted inside the sale's transaction, and the limit is enforced in SQL.
- **Wholesale change:** the server tops up the wholesale tray from Main Cash inside the sale (`fundChangeFromMainInTx`) when `changeDue` is sent.
- **Who did it:** sales, returns, adjustments and payments store `userId`. The three logins map to `User` rows (`lib/session-user.ts`).
- **Cost price** on PO receipt is the weighted average: `(on hand × old cost + received × new cost) ÷ (on hand + received)`. Past sales keep their snapshot cost.
- **Document numbers** (`lib/doc-numbers.ts`):
  - Returns, transfers, POs and production lines are `PREFIX-YYYY-NNNN`, highest + 1, restarting each year (Sri Lanka time).
  - The tills propose an invoice number. If it's taken, the server saves `-2`, `-3` and so on, and the receipt prints the saved number.

## UI and design system

- **Tokens** are in `app/globals.css`:
  - ink graphite (`--ink`) with one brand red (`--brand`)
  - channel colours: retail teal, wholesale amber, central indigo
  - fonts: Saira Semi Condensed for headings, IBM Plex Sans and Mono for text and numbers
- **The colour rule (non-negotiable):** text and icons never share a colour family with their background. A solid button gets white text and icons.
- **No dots before words:** when colour is the indicator, the whole label is filled. On light surfaces use a soft tint, matching border and ink text (`Badge`, `InventoryLocationBadge`). On photos or dark backgrounds use a solid colour with white text. Neutral states stay uncoloured.
- **Icons:** don't use generic trend arrows or sparkles (lucide `TrendingUp`, `TrendingDown`, `Sparkles`); they look AI-generated. Pick an icon that names the thing: `ReceiptText` for sales, `Undo2` for refunds, `Gauge` for credit headroom, `Layers3` for price tiers.
- **Building blocks:**
  - `components/ui`: `Button` (44 px, or 48 px on touch screens), `Input`, `SelectField`, `ResponsiveDialog` (a dialog on desktop, a bottom sheet on phones), `ConfirmDialog` / `useConfirm()` (replaces `confirm()`), `StatCard`, `PageHeader`, `Pagination`, `EmptyState`
  - `lib/toast.ts`: replaces `alert()`
  - `components/shadcn/*`: Radix primitives
- **Layout:**
  - phones: bottom tab bar
  - tablets: icon rail
  - desktop: collapsible sidebar, plus the Ctrl+K palette (`lib/navigation.ts` is the single menu list)
  - tables become one card per row on phones (`data-table` + `data-label` on each cell)
- **Tables on tablet/desktop:** shared spacing and no-wrap rules live in `app/globals.css`. Right-align money (header and cells). Wrap free text in a `md:line-clamp-2` block with a min/max width; never put `max-w-* truncate` on a `<td>`, because table cells ignore `max-width`. Keep about 7 columns at 1280 px by stacking the date under the ID and secondary facts under the main value.
- **Motion:** CSS only, 150–220 ms on `transform` and `opacity`, and `prefers-reduced-motion` is honoured. Anything heavier must check `shouldUseRichMotion()` (`lib/motion`) and load client-only.
- **Accessibility:** labelled fields and text contrast are checked by `npm run a11y`.

## Tests

| Command | What it covers | Writes data? |
| --- | --- | --- |
| `npm run test:security` | Access rules; live API calls per role; every screen per role opened with writes blocked (no 403s, no console or hydration errors) | No |
| `npm run test:integrity` | Concurrency and money rules: cash trays, stock races, returns, numbering, promo limits, price checks, change funding, weighted cost, adjustments, production | **Yes**: only runs when `DATABASE_URL` names a database containing `integrity_tmp` |
| `npm run a11y` | axe-core scan of every screen per role | No |
| `npm run baseline` | Screenshots of every screen per role at phone, tablet and desktop sizes | No |

The browser tests start their own server on port 3100, or use `BASELINE_URL` (for example `http://localhost:3000`) to target a running one. Opening the app as admin can trigger a scheduled backup, so run tests with `UPLOADTHING_TOKEN` blank.

Throwaway database for the integrity tests:

```bash
createdb paradent_pos_integrity_tmp
DATABASE_URL=postgresql://…/paradent_pos_integrity_tmp DIRECT_URL=$DATABASE_URL npx prisma db push --skip-generate
DATABASE_URL=postgresql://…/paradent_pos_integrity_tmp npm run test:integrity
dropdb paradent_pos_integrity_tmp
```

Before merging: `npx tsc --noEmit`, lint the files you changed (no file should get worse), `npm run build`, and the tests above.

## Backups

Backups are encrypted with AES-256-GCM (`BACKUP_ENCRYPTION_KEY`) and uploaded to UploadThing. They run:

- on the schedule in **Settings → Backup**, when an admin opens the app and a backup is due
- from `GET /api/cron/backup` with `Authorization: Bearer <BACKUP_CRON_SECRET>`; the old `?secret=` form still works, logs a deprecation warning and will be removed

## Deploy, release and rollback

- **Deploy:** merge to `main` and Vercel deploys to production. Check the production env first (see [Environment](#environment)).
- **After a deploy:**
  - Hard-refresh every shop device (Ctrl+Shift+R, or close and reopen the tab on phones). Open till tabs from an older version must be refreshed.
  - Smoke-test each role with real logins **without completing a real sale**, unless the client wants a test sale that they then return through the normal workflow.
- **Rollback:** in Vercel, promote the previous deployment (seconds), or revert the commit on `main`. There are no schema migrations, and data written by a newer version stays valid.

## Project layout

```
app/(dashboard)/   screens (server layout reads the session, client shell draws the frame)
app/api/           route handlers
app/login/         sign-in screen
app/manifest.ts    install-to-home-screen manifest (icons in public/icons/)
components/        pos/ (tills), print/ (receipts and invoices: fixed layout), layout/, ui/, shadcn/, …
lib/               business rules, access rules, helpers
prisma/            schema and seed
proxy.ts           page and API role gate
tests/             security/, integrity/, visual/ (screenshots and a11y)
.github/readme/    images used by README.md
```

## Conventions

- **Documents stay local.** `docs/`, `AGENTS.md`, `CLAUDE.md`, every Markdown file except the two READMEs, and office/PDF files are git-ignored. Plans and notes live in a local `docs/` folder.
- **UI changes are UI only.** Keep API, calculation and print changes in separate, separately tested changes.
- **No `alert()` or `confirm()`:** use toasts and `useConfirm()`.
- Fields have visible labels. Touch targets are at least 44 px.

## Known gaps

- **Login fallbacks:** the logins fall back to default passwords when the env vars are unset (see [Environment](#environment)).
- **No user management yet:** the Users page is a placeholder, and there are three shared logins. Attribution is per login, not per person.
- **Lint debt:** about 170 lint errors predate the redesign, mostly `any` in business code.
- **Wholesale change:** the payment screen doesn't allow paying more than the invoice total, so the server-side change top-up is in place but unused today.
- **F2 shortcut:** "F2 = Pay" on the tills is waiting for the client's decision.

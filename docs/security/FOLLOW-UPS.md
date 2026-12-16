# Remaining issues: plan

This closes out the issues found in the first review and in the role-check and data-integrity work that were left as follow-ups. For the team building and reviewing this change.

## Decisions made with the owner (17 Dec 2026)

| Question | Decision |
|---|---|
| Cost price on PO receive | **Weighted average** |
| `NEXTAUTH_SECRET` in production | **Confirmed set**, so remove the fallback in production |
| Document numbers in a new year | **Restart each year** (already built) |
| Backup cron secret in the URL | Owner left it to us. The `Authorization: Bearer` header is the supported method. The `?secret=` URL form keeps working, but logs a deprecation warning until the scheduler is switched. Removing it outright could silently stop backups, and a leaked cron secret can only trigger an extra backup. |

## Items

| # | Issue | Fix | Risk notes |
|---|---|---|---|
| 1 | Login token secret falls back to a constant written in the source, so tokens can be forged if the env var is unset | `lib/auth-secret.ts`, used by the proxy, NextAuth, the API helpers and the dealer route. In production a missing `NEXTAUTH_SECRET` is an error; the local-development fallback stays. | Confirmed set in production. |
| 2 | Cron secret accepted in the URL | Header preferred. The URL form still works, with a server warning. Documented. | No behaviour change for a working scheduler. |
| 3 | `middleware.ts` deprecated in Next 16 | Rename to `proxy.ts`, exporting `proxy` (Next docs: Node.js runtime by default). | Same logic and matcher. |
| 4 | The cash log deletes everything beyond the newest 500 entries | Stop deleting. Screens still load the newest 500, as today. | The table grows by a few rows per sale; it is indexed. |
| 5 | Till roles can read main cash and every tray's log through `GET /api/cash-drawer` | For single-channel roles: their own tray's figures and logs only, with other trays and the main cash summary zeroed or empty. | The wholesale till read main cash in the browser to fund change, so step 6 moves that to the server first. |
| 6 | Wholesale "fund change from main cash" runs before the sale, as a separate request | Optional `changeDue` in `POST /api/sales`. The server tops up the tray from main cash inside the sale's transaction, with the same rule, note and error text. The till sends it and skips the separate call. | Old tabs still work until refreshed, except after step 5: an old wholesale tab would see main cash as 0 and refuse change it can't cover. The release note says to refresh tills. |
| 7 | Low-stock count can be asked for another channel | Single-channel roles always get their own channel. | — |
| 8 | Promo use is counted in a separate request nobody waits for | Optional `promoCode` in `POST /api/sales`. The server re-validates the code, checks the promo amount and counts the use in the sale's transaction, refusing it if the limit was reached meanwhile. The till sends it and skips `/redeem`. | Old tabs keep calling `/redeem`. |
| 9 | Server saves whatever prices and totals the browser sends | Server recomputes line totals, subtotal and grand total, and rejects inconsistent ones. **Retail** unit prices must equal the current catalogue price; the message tells the cashier to reload the till if the price changed. **Wholesale** keeps typed prices (dealer negotiation) but they must be ≥ 0, and the dealer discount can't exceed the dealer's discount %. The retail discount field stays free (agreed workflow); it is capped at the subtotal. | A till open since before a price change must reload, which the message says. |
| 10 | No record of who made a sale (`Sale.userId` empty; receipt says "Terminal Cashier") | The three env logins get matching `User` rows (created on first use; the password stays in env). Sales, returns, adjustments and dealer payments store `userId`. Receipts and history show the login's name. | Attribution is per login (shared logins), not per person. Real user accounts are a separate feature. |
| 11 | Receiving a PO overwrites cost price | Weighted average: `(on hand × old cost + received × unit cost) ÷ (on hand + received)`. Applies to product variants and materials if both are received. | Future COGS only; past sales keep their snapshot cost. |
| 12 | Production-line material issue and stock adjustments check stock and then decrement without a guard | Conditional decrement (`updateMany … gte`), with the same error messages. | Recipe execution already does this. |
| 13 | Tills show "Loading Paradent POS..." until the browser fetches the session | The dashboard layout gets the session on the server and passes it to `SessionProvider`, so pages render straight away. | Pages now render fully on the server, so every screen is checked for hydration errors in all three roles. |
| 14 | README is the default create-next-app text | Write a real README: setup, environment, roles, scripts, tests, docs. | — |

## Not included (with reasons)

- **About 170 pre-existing lint errors** (mostly `any` in business code). Code style, not bugs; retyping about 140 lines of live business logic carries risk for no behaviour gain. Best done as a separate cleanup.
- **User management** (the Users page is a static mock; real per-person accounts). A feature that needs the owner's requirements, not a fix. Item 10 prepares the data model for it.
- **F2 = Pay shortcut.** Still waiting for the client.

## Testing

- **Throwaway database** (`npm run test:integrity`), extended:
  - promo counted with the sale and limit respected under concurrency
  - price checks (retail catalogue, totals, dealer discount cap)
  - weighted average cost
  - `userId` stored
  - wholesale change funded inside the sale (and nothing moved when the sale fails)
  - no cash log deletion
  - conditional material and adjustment stock
- **Security:** `npm run test:security` (role gate unchanged), plus the narrowed cash drawer read and the low-stock scope.
- **Screens:** every screen for all three roles with writes blocked, checking for no 403s and **no hydration or console errors** (item 13).
- **Till flows** with mocked sale responses: `cashToTray`, `changeDue` and `promoCode` are sent, and no separate cash, fund or redeem call is made.
- **Build:** TypeScript, lint (no file worse than before), production build, and the accessibility check.

## Status (17 Dec 2026): built and tested, not yet released

All 14 items are built. Notes from building them:

- **Item 6.** The wholesale payment screen refuses payments above the invoice total, so today the wholesale till always sends `changeDue: 0`. The server rule is in place, and tested, for when that changes.
- **Item 9.** Retail prices fall back to the cost price when a variant has no retail price (`lib/variant-catalog-price.ts`). The local database has none of those (0 of 18 variants). If production has any, their shelf price will follow the averaged cost after a delivery, just as it followed the overwritten cost before.
- **Item 10.** Reprints and history show the login as "Retail Cashier / CASHIER" (name / role), the format the reprint code already used.
- **Item 13.** Pages are now fully rendered on the server. The screen test now fails on any console or hydration error, and passes for all three roles.
- **New finding (not fixed):** the three logins fall back to the default passwords in `lib/auth-options.ts` (`Admin@123` and so on) when `ADMIN_PASSWORD`, `RETAIL_PASSWORD` and `WHOLESALE_PASSWORD` aren't set. Making production refuse the defaults would lock staff out if they aren't set, so it needs the owner to confirm first. `.env.example` and the README now list these variables.

Results:

- `npm run test:integrity`: 21/21 on a throwaway database, 3 runs in a row (8 new tests in `tests/integrity/follow-ups.spec.ts`). The database was dropped afterwards.
- `npm run test:security`: 50/50 (2 new: cash drawer view, low-stock scope). The screen test now also checks console and hydration errors.
- Till flows (sale responses faked): the retail till sends the sale only, and the receipt shows "Retail Cashier". The wholesale till sends one request with `changeDue` and makes no separate Main Cash call.
- `npm run a11y` passes. TypeScript, lint (no file worse than before) and the production build pass; the build shows `ƒ Proxy`.

## Rollback

Still no schema change. Item 10 only inserts `User` rows into a table that already exists. Reverting the commit restores the old behaviour.

# UI redesign: release pack

For the team shipping the redesign (Phases 1–7) to the live Paradent POS. The full design and phase record is in [PLAN.md](PLAN.md). Component rules are in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

**What this release is:** a UI and UX change only. No API route, database schema, calculation, or printed receipt or invoice layout changed in any phase. There are **no database migrations**, so rollback is a code-only operation.

Configuration-level changes to know about:

| File | Change | Why |
|---|---|---|
| `middleware.ts` | `webmanifest` added to the static file list | So the install manifest loads when logged out (Phase 6). No role or login rule changed. |
| `next.config.ts` | `images.formats` (AVIF, WebP), `images.qualities: [50, 75]` | Smaller login hero (Phase 7). Only the login page uses `next/image`. |
| `app/layout.tsx` | Icons and manifest metadata, plus a tiny pre-paint script that marks low-end devices | Phases 5 and 6 |
| `package.json` | radix-ui, vaul, sonner, cmdk, class-variance-authority, tw-animate-css; dev: @playwright/test | UI components; tests |

---

## 1. Before release

- [ ] All phase branches are merged into `main`, and `main` builds locally: `npm run build`.
- [ ] `npx tsc --noEmit` is clean.
- [ ] The Vercel **preview** deployment of `main` builds and opens.
- [ ] On the preview, run the per-role smoke test (§4) on at least one real phone and one shop desktop.
- [ ] Every row in [WORKFLOW-CHECKLIST.md](WORKFLOW-CHECKLIST.md) is ticked on the preview.
- [ ] Device QA (§5) is done and the results are noted.
- [ ] Accessibility check (§2) passes.
- [ ] The client has seen the preview and approved it.
- [ ] Note the **current production deployment** in Vercel (its URL or ID). This is the rollback target.
- [ ] Agree a release window **outside shop hours** with the client, and tell the shop staff that the screens will look different the next morning.

## 2. Automated checks (run locally, against a local database)

| Command | What it does | Pass condition |
|---|---|---|
| `npm run baseline` | Screenshots every page for admin, cashier and wholesale at 360, 768 and 1440 px | Runs to the end; compare against the previous set by eye |
| `npm run a11y` | axe-core WCAG 2.1 A/AA scan of 26 pages × 2 sizes | **0 issues** (the test fails otherwise; details in `tests/visual/screenshots/a11y/`) |

Both commands start their own dev server on port 3100 with `UPLOADTHING_TOKEN` blanked. Admin page visits can trigger the scheduled backup, so this stops a test run from uploading one. To use a server you already have running, set `BASELINE_URL=http://localhost:3000`, and check first that no backup is due. Both block every write request (any non-GET `/api` call except sign-in).

## 3. Deploy

1. Inside the agreed window, promote or merge to production as usual (`main` → Vercel production).
2. When the deployment is live, hard-refresh once on each shop device: **Ctrl+Shift+R** on desktop, or close and reopen the tab on phones. Static files are versioned, so old caches don't cause errors, but staff may otherwise keep an open tab on the old UI until they next navigate.
3. Run the smoke test (§4) on production with real logins. **Don't complete a real sale** unless the client wants a test sale that they then void or return through the normal workflow.
4. Stay reachable for the first shop morning.

## 4. Smoke test per role (about 10 minutes)

**Cashier (retail), on a phone and on the shop desktop:**
- [ ] Sign in, and land on the retail till.
- [ ] Scan a barcode: the product is found and the variant picker opens.
- [ ] Tap or click a product, pick a variant, and add it. The cart bar (phone) or cart column (desktop) updates.
- [ ] Open the cart and change a quantity. Apply and remove a promo code.
- [ ] Open payment, then press the quick-cash buttons. The change figure is correct. Cancel without paying.
- [ ] Cash drawer pill: the balance shows and the drawer opens.
- [ ] F1 focuses the scan box. Esc closes dialogs.

**Wholesale:**
- [ ] Sign in, and land on the wholesale till.
- [ ] Search for a dealer and pick one. The prices switch to the dealer tier.
- [ ] Add items and open payment (cash, credit and cheque options all visible). Cancel.

**Admin:**
- [ ] The dashboard loads, with the channel cards and the low-stock line.
- [ ] Reports: switch tabs and periods. The charts load.
- [ ] Products: the list shows as cards on a phone and a table on desktop. Open edit, then cancel.
- [ ] Sales history: open an invoice and **print preview** it. The layout matches the old printout.
- [ ] Ctrl+K opens search. Go to Cheques with it.
- [ ] Phone: the bottom tabs work and the menu sheet opens.

**Printing (shop printer):**
- [ ] Thermal receipt from a sale-complete screen: print preview only, or a test print the client approves.
- [ ] A4 invoice from sales history: print preview.

## 5. Device QA matrix (manual, on the preview)

| Device | Browser | Check |
|---|---|---|
| Low-end Android (about 2 GB RAM) | Chrome | Login; retail till add → cart → pay sheet; scrolling the product grid; the bottom sheet swipes closed |
| iPhone | Safari | The same, plus: inputs don't zoom on focus; the bottom bar clears the home indicator; Add to Home Screen opens full screen |
| iPad | Safari | The till cart slide-over; the sidebar rail; dialogs centred |
| Windows desktop, 1366×768 | Chrome and Edge | Till cart column fits without scrolling; Ctrl+K; tables; print preview |
| USB barcode scanner | (desktop) | A scan in the till adds or opens the right product; the scan box keeps focus after adding |
| Thermal printer | (desktop) | The receipt prints the same as before the redesign |

Record anything odd with a screenshot and the device name.

## 6. Rollback

There are no data or schema changes, so rollback is safe and quick:

1. **Fastest:** in Vercel, **Promote to Production** the deployment you noted in §1. This takes effect in seconds.
2. **In git:** revert the merge commit(s) on `main` and push. Vercel then redeploys the old UI.
3. Ask the staff to refresh their open tabs.

Sales, stock, cash and cheques recorded under the new UI stay valid after a rollback, because the same API and database handled them.

## 7. Measured results (Phase 7)

These were measured on a production build with 4× CPU slowdown, 150 ms round trip and about 1.6 Mbps download, with an empty cache:

| | Phone 360 | Desktop 1366 | Budget |
|---|---|---|---|
| Login LCP | 1.2 s | 1.8 s | < 2.5 s |
| CLS (login and tills) | 0–0.002 | 0–0.002 | < 0.05 |
| Slowest till tap (retail) | 112 ms | 64 ms | < 200 ms |
| Login repeat visit | 0.24 s, 0 KB re-downloaded | 0.26 s | — |

Accessibility: 0 axe issues across 26 pages at phone and desktop sizes. Keyboard: full tab order, visible focus, and Esc closes dialogs with focus returned to the opener.

## 8. Known exceptions (accepted on purpose)

- **Print layouts** (`components/print/*`, the wholesale payment receipt, the barcode tag) were not restyled, so printouts stay exactly as before. `ReceiptPreview.tsx` keeps its raw colours because it is the on-screen copy of the paper receipt.
- **Sale-complete, invoice-view and barcode overlays** keep their hand-built overlay, because moving `#printable-*` into a dialog shifts the printout.
- **Chart internals** (recharts SVG) are not covered by our token rules.
- **Lint:** about 170 errors and 46 warnings already existed before the redesign, mostly `any` in business code. No redesigned file has more than it had before.
- **The tills wait for the session check** ("Loading Paradent POS..." for about 2 s on a slow phone after the first paint). This gate has been in the dashboard layout since the first version. Fixing it means passing the server session into `SessionProvider`, which is an auth change. It is listed as a follow-up below.
- `BarcodeGeneratorModal` isn't used anywhere in the app; only its frame was restyled.

## 9. Not part of this release: follow-up workstreams

These were found in the first project review. They are **not** UI work and need their own plan, testing and release:

1. **Server-side role checks on API routes.** Built: see `docs/security/ROLE-CHECKS.md`.
2. **Data integrity.** Built: see `docs/security/DATA-INTEGRITY.md`.
3. **Server-side price validation**, and recording the cashier on each sale (`Sale.userId`). Built: see `docs/security/FOLLOW-UPS.md` (items 9, 10).
4. **Cash log retention:** stop deleting history beyond 500 rows. Built (item 4).
5. **Cost price averaging** when purchase orders are received. Built (item 11).
6. Rename `middleware.ts` to `proxy.ts` (Next 16 deprecation). Built (item 3). The cron secret in the URL still works but logs a warning (item 2).
7. **Faster till start:** pass the server session to `SessionProvider`. Built (item 13).
8. Client decision still open: the **F2 = Pay** keyboard shortcut on the tills.

### When releasing the follow-ups

- **Refresh every open till tab after deploying.** Old tabs keep working, but an old wholesale tab can no longer read Main Cash, so it would refuse change it can't cover. Retail tabs opened before a price change must reload, which the error message says.
- **Backup scheduler:** if it calls `/api/cron/backup?secret=…`, switch it to the header `Authorization: Bearer <BACKUP_CRON_SECRET>`. Check the server log for the deprecation warning.
- **Check production env:** `NEXTAUTH_SECRET` must be set (the app now refuses to start without it), and so must all six login variables (see the README).

# Server-side role checks: plan

Workstream 1 from `docs/ui-redesign/RELEASE.md` §9. For the team building and reviewing this change.

## 1. The problem

Pages are protected by role in `middleware.ts` (now `proxy.ts`), through `canAccessRoute`. **API routes are not.** Middleware only checks that *some* valid login token exists. A cashier who is signed in can therefore call any API directly (browser devtools, curl) and:

- download, restore or delete database backups (`/api/settings/backup/*`)
- create, edit or delete products, prices, suppliers, purchase orders, cheques and promo codes
- move cash between trays, including the main cash
- record a wholesale sale from the retail login, and the reverse
- read reports, the supplier ledger and every customer's ledger

Only one route checks a role today: deleting a dealer (`DELETE /api/customers/[id]`, admin only).

## 2. Research findings

- **Logins.** There are three real logins in `lib/auth-options.ts`: `CASHIER`, `WHOLESALE_STAFF` and `SUPER_ADMIN`. `MANAGER` exists in `lib/permissions.ts` but has no login. The rules still treat it through its permissions, so it works correctly if one is added later.
- **Roles.** The role is in the NextAuth JWT (`token.role`). Middleware already decodes it for every `/api` request.
- **Routes.** There are 56 API route files and about 110 route × method pairs. No server actions (`'use server'`) exist.
- **Callers.** Every `fetch('/api/…')` in the app was mapped to the screen that makes it. Each screen is already role-gated by `canAccessRoute`. The resulting matrix is in §4.
- **Shared callers:**
  - **Cash drawer.** Tills, cash drawer page and main cash all post to `/api/cash-drawer` with an `action` and a `tray`. A cashier's UI only ever uses the `RETAIL` tray and a wholesale user's only `WHOLESALE`. Moving cash between trays (`transfer`) is only shown with `canTransferCashTrays`. The till actions that pull from or drop to main cash (`addCashFromMainToPosTray`, `dropCashFromPosTray`, `resetPosCashDrawerWithMainSync`) are part of the till workflow and stay allowed for that till's own tray.
  - **Sales.** `POST /api/sales` carries `saleType`. Cashiers only sell retail and wholesale staff only wholesale.
  - **History and returns.** Sales history and returns already limit cashiers to retail and wholesale staff to wholesale, **in the browser only**. The server returns everything.
  - **Cash drawer GET.** It returns all trays, including main cash, to every role. The tills read parts of it. Narrowing it changes the response shape, so it is deferred (§6).
- **No callers in the app:** `POST /api/inventory/receive`, `POST /api/sales/[id]/payments` and `GET /api/bank-accounts`. They get the permission of the screen family they belong to.
- **Token secret.** `NEXTAUTH_SECRET` falls back to a constant written in the source (`middleware.ts`, `lib/auth-options.ts`, `app/api/customers/[id]/route.ts`). **If production doesn't set `NEXTAUTH_SECRET`, anyone can forge an admin token, and no role check helps.** Production must be confirmed to have it set. Removing the fallback is a separate change, because it would lock everyone out if the variable is missing. **Update:** confirmed set; the fallback now only works outside production (`lib/auth-secret.ts`, FOLLOW-UPS item 1).

## 3. Design

Two layers, both reading the role from the same JWT, with the same secret resolution as today:

1. **Route and method gate in middleware.** This is the single choke point, so a forgotten handler can't skip it.
   - `lib/api-access.ts` holds the matrix: a path pattern, then per HTTP method the permission(s) required. It uses the existing `hasPermission` keys, so pages and APIs share one source of truth.
   - **Fail closed:** an `/api` path or method missing from the matrix is allowed for `SUPER_ADMIN` only. A new route then works for the admin and is visibly blocked for staff until someone adds it.
   - A denied request returns `403 { success: false, error: "You don't have permission to do this." }`. The screens already show `data.error` in a toast.
2. **Body and record checks inside handlers,** where the decision depends on the request content. Middleware can't read bodies cheaply.
   - `lib/api-auth.ts`: `getApiRole(request)`, `forbidden()`, and the pure rule functions `allowedTrays(role)`, `canRunCashDrawerAction(role, payload)`, `saleTypesForRole(role)`.
   - `POST /api/cash-drawer`: the action and tray must be allowed for the role (§4.2).
   - `POST /api/sales`: `saleType` must be a channel the role can sell on.
   - `GET /api/sales`: for single-channel roles, the channel filter is forced. The UI already sends the same filter.
   - `GET /api/sales/[id]`: a single-channel role can only open a sale from its own channel.
   - `GET /api/returns/lookup` and `POST /api/returns`: the invoice must be from the role's channel. The error text is the one the UI already shows ("Only retail invoices can be processed here.").
   - `GET /api/returns`: for single-channel roles, only returns of its own channel are listed. The UI already filters the same way.

The existing business logic is **not** changed. The checks run before it and only reject.

## 4. Access matrix

Permission keys are from `lib/permissions.ts`. "Any" means any signed-in role, as today.

### 4.1 Routes

| Route | GET | Writes (POST/PATCH/PUT/DELETE) | Screen(s) |
|---|---|---|---|
| `/api/analytics` | canViewReports | n/a | Reports |
| `/api/bank-accounts` | cheques screen* | cheques screen* | Cheques |
| `/api/brands`, `/api/categories` (+ `[id]`) | canManageInventory | canManageInventory | Products |
| `/api/cash-drawer` | Any | handler rules §4.2 | Tills, cash drawer, main cash |
| `/api/cheques` (+ `[id]`) | cheques screen* or canManageSuppliers | cheques screen* | Cheques, supplier page |
| `/api/customers` (+ `[id]`, `ledger`, `payments`) | canManageCustomers | canManageCustomers (DELETE stays SUPER_ADMIN in handler) | Dealers, wholesale till |
| `/api/inventory/adjustments` | canAdjustStock | canAdjustStock | Adjustments |
| `/api/inventory/low-stock-count` | Any | n/a | Header (all roles) |
| `/api/inventory/receive` | n/a | canManageInventory | (no caller) |
| `/api/inventory/transfer` | canManageInventory | canManageInventory | Transfers |
| `/api/material-recipes`, `/api/materials`, `/api/production-lines` (+ sub-routes) | canManageInventory | canManageInventory | Materials, production |
| `/api/material-types` (+ `[id]`) | canManageInventory or canManagePurchaseOrders | canManageInventory | Materials, purchase orders |
| `/api/products` (+ `[id]`, variants) | canManageInventory | canManageInventory | Products |
| `/api/promo-codes` (+ `[id]`) | canManageCreditLimits | canManageCreditLimits | Promo codes |
| `/api/promo-codes/validate`, `/redeem` | n/a | canAccessRetailPos or canAccessWholesalePos | Retail till |
| `/api/purchase-ledger` | canManagePurchaseOrders | n/a | Ledger |
| `/api/purchase-orders` (+ `[id]`, `receive`) | canManagePurchaseOrders | canManagePurchaseOrders | Purchase orders |
| `/api/returns`, `/api/returns/lookup` | canProcessReturns (+ channel) | canProcessReturns (+ channel) | Returns |
| `/api/sales` | canViewSalesHistory (+ channel) | canAccessRetailPos or canAccessWholesalePos (+ channel) | History, tills |
| `/api/sales/[id]` | canViewSalesHistory or canManageCustomers (+ channel) | n/a | History, dealer page |
| `/api/sales/[id]/payments` | n/a | canManageCustomers | (no caller) |
| `/api/settings/backup/**` | canManageUsers | canManageUsers | Backup |
| `/api/settings/store` | canManageCreditLimits | canManageCreditLimits | Store settings |
| `/api/suppliers` (+ `[id]`, `ledger`, `payments`) | canManageSuppliers | canManageSuppliers | Suppliers |
| `/api/uploads/product-image` | n/a | canManageInventory | Products |
| `/api/auth/**`, `/api/cron/**` | unchanged (public / cron secret) | unchanged | n/a |

\* "Cheques screen" means canManagePurchaseOrders or canManageCreditLimits, the same as the page rule.

Net effect for the live logins:
- **SUPER_ADMIN:** nothing changes.
- **CASHIER:** the retail till, cash drawer (retail tray), sales history and returns (retail), and promo codes still work. Everything else returns 403.
- **WHOLESALE_STAFF:** the wholesale till, dealers (except delete), cash drawer (wholesale tray), and sales history and returns (wholesale) still work. Everything else returns 403.

### 4.2 Cash drawer actions

| Action | Rule |
|---|---|
| `recordCashSale`, `recordCashAdd`, `setOpeningFloat`, `resetCashDrawer`, `recordCashDrop` | `tray` must be in `allowedTrays(role)` |
| `addCashFromMainToPosTray`, `dropCashFromPosTray`, `resetPosCashDrawerWithMainSync` | `tray` (a till tray) must be in `allowedTrays(role)` |
| `transfer` | canTransferCashTrays |

`allowedTrays(role)` contains:
- `RETAIL` if canAccessRetailPos
- `WHOLESALE` if canAccessWholesalePos
- `MAIN` if canManageCreditLimits (the main cash page rule)

## 5. Testing (no writes to the database)

1. **Rule unit tests** (Playwright test runner, pure functions):
   - every matrix row for every role
   - the cash drawer action × tray × role table
   - the sale channel rules
   - unknown paths are admin-only
2. **HTTP tests against the dev server**, signed in as cashier, wholesale and admin:
   - **Denied cases:** writes and reads that must return 403. Middleware rejects them before any handler runs, so nothing is written.
   - **Allowed reads** must not return 403.
   - **Allowed writes** use only endpoints that reject an empty body with 400 before touching the database (sales, returns, customers, customer payments, promo redeem with no code). They must not return 403.
   - **Never called:** backup POST/restore/upload, and cash drawer writes for allowed roles. The cash drawer rules are covered by unit tests instead.
3. **UI regression:** visit every screen as each role, and open the tills and returns with writes blocked as in the earlier phases. Fail if any API response is 403.
4. TypeScript, lint (no file worse than before), and the production build.

## 5a. Status: built, awaiting review

- **Code:**
  - `lib/api-access.ts`: the matrix, enforced in `middleware.ts` (renamed `proxy.ts` in FOLLOW-UPS item 3).
  - `lib/api-auth.ts`: handler helpers.
  - Handler checks in `app/api/cash-drawer`, `sales`, `sales/[id]`, `returns` and `returns/lookup`.
  - 53 lines changed across 5 route files and the middleware. No business logic changed, and there are no schema changes.
- **Tests:** `npm run test:security` (`tests/security/`) has 48 tests, all passing against a local database:
  - **Rules:** every screen a role can open can make all of its API calls; no rule shadows another; 36 allow/deny cases; the cash drawer action × tray table; sale channels.
  - **Server:** signed out returns 401; cashier and wholesale staff get 403 on admin and other-channel APIs (21 and 7 cases, nothing written); allowed reads and validating writes pass; history, sale detail and returns are scoped to the role's channel, including the returns screen's own error wording.
  - **Screens:** every screen for cashier, wholesale staff and admin (24 admin routes), plus opening an invoice, a returns lookup and a dealer search. No API call returned 403.
- TypeScript, lint (no file worse than before) and the production build pass.

## 6. Out of scope (later steps)

- Narrowing `GET /api/cash-drawer` per role (main cash balance and logs are visible to till roles today).
- Channel scoping of `GET /api/customers/[id]/ledger` and the low-stock count.
- Removing the `NEXTAUTH_SECRET` fallback (after production is confirmed to set it).
- Workstream 2 (atomic cash updates, transactions, document numbers) and the rest of RELEASE.md §9.

## 7. Rollback

There is no schema or data change. Reverting the commit restores today's behaviour.

# Workflow Parity Checklist

Used at the end of **every** redesign phase (see `PLAN.md` §7). The redesign may change how a screen *looks*. It must not change *what it does*.

**How to use**
- Copy this file into the phase's PR description, or into `docs/ui-redesign/qa/<phase>.md`, and tick each box on the preview URL.
- Run every flow on **phone (360 px), tablet (768 px) and desktop (≥1280 px)** unless a row says otherwise.
- Use a **local or staging database**, never production.
- Compare against the baseline screenshots: `git checkout 381a8da && npm run baseline`, which writes to `tests/visual/screenshots/baseline/`. After a phase, run `SHOT_LABEL=<phase> npm run baseline` and review the two side by side.
- "Same result" means the same records are created and the same totals, stock movements, cash movements and printed output are produced.

Logins (defaults unless overridden in `.env`): `admin` (Super Admin), `retail` (Cashier), `wholesale` (Wholesale Staff). The Manager role has no login yet; it reuses the admin screens.

---

## A. Global (all roles)

- [ ] Login with valid credentials lands on the role's home: Cashier → `/pos/retail`, Wholesale → `/pos/wholesale`, Admin → `/dashboard`
- [ ] Wrong password shows "Invalid username or password" and doesn't log in
- [ ] Visiting a page the role can't access redirects to the role's home (e.g. the cashier opens `/reports`)
- [ ] Signed-out visit to any page redirects to `/login?callbackUrl=…`
- [ ] Navigation shows **exactly** the same set of destinations per role as the baseline
- [ ] Cash tray pills show the same tray balances as the baseline (Retail / Wholesale / Main, depending on role)
- [ ] The low-stock alert count matches, and tapping it opens the right inventory pool
- [ ] Sign out works and returns to `/login`
- [ ] The page-loading indicator appears on navigation and never gets stuck
- [ ] No horizontal page scroll at 360 px (tables may scroll inside their own container)

## B. Retail POS — Cashier (and Admin)

- [ ] **F1** focuses the search box
- [ ] Barcode scan or typing a SKU, then Enter, adds the item (or opens the variant picker), and the scan confirmation message shows
- [ ] Category chips filter the product grid; "All" resets it
- [ ] Tapping a product opens the variant selector. Colour and size choice, the stock shown and quantity limits match the baseline
- [ ] Out-of-stock variants can't be added; quantity can't exceed retail stock
- [ ] Cart: change quantity, remove a line, **Clear** cart
- [ ] Cart survives a page reload (stored locally) and is reconciled with current stock
- [ ] Line discount and cart **Discount** field change the total correctly
- [ ] **Promo code**: valid code applies the right discount; invalid or expired code shows its error; minimum order is enforced
- [ ] **Checkout** opens payment
  - [ ] Cash: amount tendered, change due shown
  - [ ] If the change exceeds the Retail tray, the blocking message appears and the sale is **not** saved
  - [ ] Other methods available exactly as in the baseline
- [ ] Complete sale:
  - [ ] the invoice is saved (`INV-RET-…`)
  - [ ] retail stock decreases
  - [ ] the cash tray increases by the net cash
  - [ ] promo usage is counted
- [ ] Sale-complete confirmation, **receipt preview**, **Print** produces the same thermal receipt layout. **Done — new sale** clears the cart
- [ ] Add a customer from the POS (if available for the role) still works

## C. Wholesale POS — Wholesale Staff (and Admin)

- [ ] Dealer must be selected (search combobox); **add new dealer** from the POS works and selects them
- [ ] Dealer's discount, credit limit and outstanding balance shown as in the baseline
- [ ] Scan, search and category filtering, variant selection; quantity limited by **wholesale** stock
- [ ] Volume **pricing tiers** apply at the right quantities
- [ ] Payment, **split lines**:
  - [ ] cash and/or cheque lines
  - [ ] cheque requires number, bank and date
  - [ ] total paid can't exceed the invoice
  - [ ] the unpaid remainder becomes a balance due with a due date
- [ ] Complete:
  - [ ] the invoice is saved
  - [ ] wholesale stock decreases
  - [ ] the dealer balance increases by the unpaid part
  - [ ] cheque recorded in the register (IN_HAND), cash lines go to the Wholesale tray
- [ ] A4 invoice preview and print are **identical** to the baseline

## D. Cash drawer — `/pos/cash-drawer` (per tray) and Main Cash

- [ ] Tray balances and log list match the baseline for each tray
- [ ] **+ Add** cash (and from Main to a POS tray where allowed)
- [ ] **Cash Drop** (to Main or out)
- [ ] **Reset** (and the "Reset Main Cash?" warning)
- [ ] Tray-to-tray **transfer** (Admin only: `canTransferCashTrays`)
- [ ] `/settings/main-cash`: summary, cheques-in-register total, **Add or withdraw**

## E. Inventory — Admin / Manager (Cashier and Wholesale see their pool only)

- [ ] `/inventory`: stock overview per pool (`?pool=RETAIL|WHOLESALE` for staff), flow legend, **Receive**, links to Transfer and Production
- [ ] **Products** (`/inventory/products`):
  - [ ] add product (with initial variant and image upload)
  - [ ] edit product
  - [ ] add and edit variant, including pricing tiers, SKU and barcode **Generate**
  - [ ] **Manage categories** and **Manage brands**
  - [ ] barcode label modal and **Print label**
- [ ] **Raw materials** (`/inventory/materials`):
  - [ ] add and edit material
  - [ ] **Manage types**
  - [ ] **Recipes**: new recipe, edit, delete, cost preview, **run** recipe (batches/override), recent runs
- [ ] **Production** (`/inventory/production`):
  - [ ] new production line (materials, outputs/variants)
  - [ ] status changes
  - [ ] **Complete** with actual output quantities
  - [ ] Cancel
- [ ] **Transfers**: Transfer Stock modal (source, destination, quantity limited by source stock), history and search
- [ ] **Adjustments**: record adjustment (location, type, quantity, reason), history

## F. Purchasing — Admin / Manager

- [ ] **Suppliers**: add and edit supplier, open **Ledger**
- [ ] Supplier detail `/purchasing/suppliers/[id]`: ledger lines and totals, **Add payment** (cash, or a cheque from the register)
- [ ] **Purchase orders**:
  - [ ] create a PO (product variants and/or materials)
  - [ ] **Receive** (partial or full, unit cost, optional supplier payment by cash or register cheque)
  - [ ] status changes to PARTIAL or RECEIVED
- [ ] **Purchase ledger** totals and links
- [ ] **Cheque register**:
  - [ ] list and filters
  - [ ] **Add company cheque**
  - [ ] **Add bank account**
  - [ ] status changes (in hand → deposited/cleared → bounced, issued → cleared) with the matching Main Cash effects

## G. Customers / dealers — Admin, Manager, Wholesale

- [ ] List, search, **Add dealer**, **Edit**
- [ ] Dealer detail `/customers/[id]`:
  - [ ] ledger, display controls
  - [ ] **Edit dealer**
  - [ ] **Add payments** (cash/cheque, allocated to invoices)
  - [ ] payment receipt print

## H. Sales — all roles with access

- [ ] **Sales history**:
  - [ ] period filter and search
  - [ ] retail/wholesale filter
  - [ ] open invoice view
  - [ ] print / reprint (sales ledger print)
- [ ] **Returns**:
  - [ ] **Process New Return**: look up invoice, choose items and quantities (limited to returnable), refund method, reason, submit
  - [ ] stock goes back to the right pool and the cash refund comes out of the right tray
  - [ ] **Returns History** tab and search

## I. Reports and dashboard — Admin / Manager

- [ ] Dashboard KPIs (net sales, dealer credit, finished-goods and raw-material valuation) **match the baseline numbers**
- [ ] Dashboard links: Production, Product Inventory, Detailed Reports, Manage Lines
- [ ] Reports: period selector; every chart and table present:
  - [ ] Revenue trend
  - [ ] Channel mix
  - [ ] Payments collected
  - [ ] Revenue by category
  - [ ] Top products
  - [ ] Revenue vs COGS
  - [ ] Units by pool
  - [ ] Cost valuation
  - [ ] Manufacturing snapshot
  - [ ] Top outstanding dealers

## J. Settings — Admin

- [ ] **Store** profile edit and save (name, phone, address, tax ID, default wholesale discount)
- [ ] **Promo codes**: add, edit, toggle active
- [ ] **Users** page renders (static today)
- [ ] **Backup**:
  - [ ] interval setting
  - [ ] create backup
  - [ ] Download, Restore, Delete
  - [ ] upload-restore

  ⚠️ Test restore **only** on a disposable local database.

## K. Printing (must be pixel-identical to the baseline)

- [ ] Thermal receipt (`#printable-thermal-receipt`)
- [ ] A4 invoice (`#printable-a4-invoice`)
- [ ] Wholesale payment receipt (`#printable-payment-receipt`)
- [ ] Barcode label (`#printable-barcode-tag`)
- [ ] Sales ledger (`#printable-sales-ledger`)

## L. Hardware and devices

- [ ] USB barcode scanner on the Retail and Wholesale POS (desktop and tablet)
- [ ] Thermal printer prints the receipt correctly from Chrome on the shop PC
- [ ] Low-end Android (about 2 GB RAM, Chrome): POS stays responsive while adding 20+ lines
- [ ] iPhone Safari and iPad Safari: login, POS and one data screen

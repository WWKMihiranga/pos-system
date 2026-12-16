# Data integrity fixes: plan

Workstream 2 from `docs/ui-redesign/RELEASE.md` §9. For the team building and reviewing this change.

## 1. Research findings

### 1.1 Cash trays can lose money in the records
- **Each tray is one row** (`CashDrawerTray`: openingFloat, cashSales, manualAdds, cashDrops). Every change in `lib/cash-drawer-server.ts` reads the row, adds in JavaScript and writes all four numbers back.
- **Lost updates.** Two changes to the same tray at the same moment (two retail sales, a sale during a cash drop, a refund during a sale) both read the same starting figures. The second write wipes out the first.
- **Transactions don't prevent it.** The `…InTx` helpers used by sales, returns, cheques and supplier payments run inside a transaction, but Postgres's default isolation level (read committed) doesn't stop two transactions reading the same row before either writes.
- **Till actions aren't atomic.** Add cash, cash drop, reset, transfer, drop to main and reset-with-main-sync are several separate statements. A failure part-way through can move cash out of one tray without adding it to the other, or update a tray without writing its log line.
- **The available-cash check is outside any lock.** Transfers and drops check it first and write later, so two at once can overdraw a tray.

### 1.2 Cash sales are recorded in a second request
- Both tills save the sale (`POST /api/sales`), and only then call `POST /api/cash-drawer` with `recordCashSale`.
- If the second call fails (network drop, tab closed, server error), the sale exists but the tray never receives the cash. The cashier sees a warning, but the books are already out.

### 1.3 Stock can go negative
- **Sales** check the pool stock and then decrement it, inside a transaction but without a lock. Two sales of the last unit can both pass.
- **Stock transfers** (`POST /api/inventory/transfer`) aren't in a transaction at all:
  - the stock check is stale
  - stock moves first and the transfer record is created second
  - if creating the record fails, stock has moved with no record (see 1.4: the record's number can clash)

- **Returns** check "returnable quantity" (sold minus already returned) without a lock. Two returns of the same item at once can return more units than were sold.

### 1.4 Document numbers clash
| Document | How it's numbered | What breaks |
|---|---|---|
| Return `RET-2026-0001` | row count + 1 | Two returns at once get the same number, and the second fails |
| Stock transfer `TRF-2026-0001` | row count + 1 | The same, plus stock is moved with no record (1.3) |
| Purchase order `PO-2026-0001` | row count + 1 | **After any PO is deleted, every new PO gets an existing number and creating one fails every time** |
| Production line `PL-2026-001` | row count + 1 | Same as POs (lines can be deleted) |
| Invoice `INV-RET-123456` / `INV-WHS-123456` | the till, from the last 6 digits of the clock | Repeats every ~16.7 minutes. A sale clashes with any earlier sale that has the same 6 digits, and the chance grows with every sale stored (1% per sale at 10,000 sales). The sale then fails and the cashier has to retry. |
- The year is fixed as `2026` in the code, so documents would say 2026 in 2027.
- All these number columns are already `@unique`, so a clash is an error, not a silent duplicate.

## 2. Design

No schema change and no migration. The amounts, messages and workflow are unchanged.

1. **Cash trays.** Every tray change runs in one transaction that first **locks the tray rows** (`SELECT … FOR UPDATE`, trays always locked in the same order to avoid deadlocks), then does the same read, calculation and write as today, plus the log line.
   - The `…InTx` helpers lock too.
   - Transfer, drop-to-main and reset-with-main-sync become one transaction each, with the available-cash check inside the lock.
   - The arithmetic, log types, notes and error messages stay exactly the same.
2. **Cash sale saved with the sale.** `POST /api/sales` accepts an optional `cashToTray` amount. When it is present, the tray is credited inside the sale's transaction, with the same note ("Retail Invoice #…" / "Wholesale Invoice #…"), and the response says `cashRecorded: true`.
   - The tills send the amount they send today and skip the second call when `cashRecorded` is true.
   - A till tab still running the old code doesn't send the field and keeps working as today, with no double count.
3. **Stock.** Decrement only when enough is left: `updateMany … where pool >= qty`. If no row is updated, the operation fails with the same "Insufficient … stock" message.
   - This applies to sales and stock transfers.
   - A stock transfer and its record are saved in one transaction.
   - A return locks its sale row first (`SELECT … FOR UPDATE`), so two returns on one invoice run one after the other.
4. **Document numbers.** Returns, transfers, POs and production lines use the highest existing number for the year + 1 (same format and padding), retried if two clash at the same moment.
   - The year comes from the current date in Sri Lanka time. Until 31 December 2026 nothing visible changes; from 1 January 2027 numbers restart at `…-2027-0001`.
5. **Invoices.** The till still proposes its number. If that number is already taken, the server uses `<number>-2`, `-3` and so on, and returns the number it saved.
   - The tills print and log the returned number, so the receipt always matches the database.
   - Old tabs still print the number they generated. That only differs when a clash happened, which today would have made the sale fail outright.

## 3. Testing

**Throwaway database:**
- The tests use a separate local database, `paradent_pos_integrity_tmp`, created with the current schema, used only by the tests, and dropped at the end.
- **Your working database (`paradent_pos`) isn't written to.**

**Concurrency tests (they must fail on the old code and pass on the new):**
- 20 simultaneous cash sales to one tray: the total equals the sum and there are 20 log lines.
- Simultaneous transfers and drops can't overdraw a tray.
- 2 simultaneous sales of the last unit: exactly one succeeds and the stock ends at 0.
- 2 simultaneous transfers bigger than half the stock: exactly one succeeds.
- Creating a PO after deleting an earlier PO works.
- 5 simultaneous returns or transfers all get different numbers.
- 2 simultaneous returns of the last returnable unit: only one unit is returned.
- A clashing invoice number is saved as `-2`.

**Other checks:**
- **Sale with `cashToTray`:** the tray is credited exactly once, and a sale that fails credits nothing.
- **Existing suites:** `npm run test:security` and `npm run a11y` still pass on the dev server.
- **Build:** TypeScript, lint (no file worse than before) and the production build pass.

## 3a. Status: built, awaiting review

- **Code:**
  - `lib/cash-drawer-server.ts`: row locks and one transaction per tray operation, plus `recordCashSaleInTx`.
  - `lib/doc-numbers.ts`: the number helpers.
  - `app/api/sales`: conditional stock decrement, unique invoice number, `cashToTray`.
  - `inventory/transfer`: one transaction, conditional decrement, safe number.
  - `returns`: sale row lock, safe number.
  - `purchase-orders` and `production-lines`: safe numbers.
  - Both tills send `cashToTray` and print the saved invoice number.
- **Tests:** `npm run test:integrity` (13 tests).
  - **Before the fix,** 8 of the 9 original tests failed on the old code:
    - 20 × Rs. 100 sales recorded Rs. 1,600
    - 3 transfers of Rs. 50 succeeded from a Rs. 100 tray
    - a stock transfer left -2 in central stock
    - 5 units were returned from a 3-unit sale
    - POs failed after a delete
    - an invoice clash returned 409
  - **After the fix,** all 13 pass, 5 runs in a row.
- **Till check:** the receipt shows the server's invoice number. When the cash is recorded with the sale, no second cash call is made; otherwise exactly one is.
- **Regression:** `npm run test:security` (48 tests), TypeScript, lint (no file worse than before) and the production build all pass.

### Running the integrity tests
They write data, so they refuse to run unless `DATABASE_URL` names a database containing `integrity_tmp`:

```bash
# create a throwaway copy of the schema (local Postgres)
export TMPURL="postgresql://USER:PASS@localhost:5432/paradent_pos_integrity_tmp"
DATABASE_URL="$TMPURL" DIRECT_URL="$TMPURL" npx prisma db push --skip-generate
DATABASE_URL="$TMPURL" DIRECT_URL="$TMPURL" npm run test:integrity
# afterwards
psql "postgresql://USER:PASS@localhost:5432/postgres" -c "DROP DATABASE paradent_pos_integrity_tmp;"
```

## 4. Out of scope (next steps)

- Cash log retention: `trimLogs` still deletes logs beyond 500 (RELEASE.md §9, item 4).
- Stock decrements in recipe execution and production completion. These are admin-only and low-concurrency; the same pattern applies.
- Promo code redemption in the same transaction as the sale (part of item 3, server-side prices).
- Wholesale "fund change from Main Cash" happens before the sale is saved. It's a real cash movement for change; changing it alters the workflow.

## 5. Rollback

No schema or data changes. Reverting the commit restores the old behaviour. Data written by the new code is in the same format.

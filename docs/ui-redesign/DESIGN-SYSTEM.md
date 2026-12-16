# Design system — how to use it

Phase 1 output. The live reference is the **`/design-system`** page (Admin/Manager; not in the nav). It renders the real components. The direction and rules are in `PLAN.md` §3.

## Tokens (`app/globals.css`)

- Hex values live **only** in `:root`. Components use Tailwind utilities generated from `@theme inline`.
- **Legacy names are aliases. Keep them working; don't add new uses of them.**

  | Legacy class | Now resolves to | Prefer in new code |
  |---|---|---|
  | `bg-accent`, `text-accent` | ink | `bg-ink`, `text-ink` (or `<Button>`) |
  | `bg-accent-soft` | chrome-100 | `bg-chrome-100` |
  | `text-success` / `bg-success-soft` | ok | `text-ok` / `bg-ok-soft` |
  | `text-text-secondary` etc. | chrome scale | keep, these are fine |

- **Channels:** `retail`, `wholesale`, `central` (with `-soft` and `-border` variants). Use the `<ChannelTag>` component rather than raw classes where you can.
- **Status:** `ok`, `warn` (text) / `warn-dot` (marker), `danger`.
- **Text contrast (Phase 7):** every text token passes WCAG AA (4.5:1) on white, `canvas` and `chrome-100`. Use `text-text-tertiary` (`#646c78`) for the faintest text. **Never use `text-chrome-500` or lighter for words**; it is for icons and borders only. `wholesale` is `#965c0c` for the same reason.
- **Brand red** (`brand`) is for identity only: the logo, the active marker, small highlights. **Never** use it for delete or error (that's `danger`), and never as a plain primary button.
- **Fonts:**
  - `font-sans` (IBM Plex Sans): UI text
  - `font-display` (Saira Semi Condensed): page titles, totals, KPIs
  - `font-mono` (IBM Plex Mono): SKUs and invoice/cheque numbers
  - The font files are committed in `app/fonts` (OFL licences alongside).

## The colour rule (non-negotiable)

An icon must **never** share a colour family with the background it sits on.
- Tinted chip → ink icon/text; the colour fills the whole label (soft tint + matching border). **No dots before words** (owner, 17 Dec 2026).
- On photos or dark backgrounds → solid colour with white text.
- Solid colour button → white icon/text.
- `Badge` and `ChannelTag` already follow this rule. Use them instead of hand-made pills.

## Components

| Need | Use | Notes |
|---|---|---|
| Button | `components/ui/Button` | `variant`: primary, secondary, ghost, danger. `size`: sm (36 px), md (44 px, default), lg (52 px), xl (60 px), icon (44 px), icon-sm (36 px). On touch screens sm/md/icon grow to 44–48 px. `asChild` to style a `<Link>`. Any plain `<button>`/`<select>` is at least 40 px tall on touch (globals.css). |
| Status pill | `components/ui/Badge` | success, warning, danger, neutral. Soft tint + matching border, ink text and icon. |
| Retail / Wholesale / Central / Main | `components/ui/ChannelTag` | Use it everywhere a channel, pool or tray is named. |
| Text field | `components/ui/Input` (`Input`) | 40 px tall (44 px on touch). Set `aria-invalid` for error state. 16 px text on touch, so iOS doesn't zoom. |
| Dropdown | `Select` from `components/ui/Input` (code in `components/ui/SelectField.tsx`) | **Same API as a native `<select>`**: `value`, `onChange={(e) => …e.target.value}`, `<option>` children. Mouse/keyboard: styled list with check mark; lists over 8 options get a search box (`searchPlaceholder`). Touch: the phone's own picker, restyled. `density="compact"` for filter bars. Never use a raw `<select>`. |
| Navigation entries | `lib/navigation.ts` | One list feeds the sidebar, phone menu, tab bar and Ctrl+K search. Add a screen here once, with its permission check. |
| Modal / form popup | `components/ui/ResponsiveDialog` | Dialog on ≥768 px, swipe-down sheet on phones. Pass `footer` for the actions. `dismissible={false}` while saving. **Replaces hand-built `fixed inset-0` modals.** |
| `window.confirm()` | `useConfirm()` from `components/ui/ConfirmDialog` | `if (!(await confirm('…'))) return;`. Use `tone: 'danger'` for delete, reset or restore. Cancel is focused by default. |
| `window.alert()` | `toast` from `lib/toast` | **Keep the same message text.** Errors that block a checkout step must *also* be shown inline. |
| Loading placeholder | `Skeleton` from `components/shadcn/skeleton` | Match the shape of the real content. |
| Raw shadcn primitives | `components/shadcn/*` | Vendor code; restyle through tokens, not per-use classes. Add more with `npx shadcn@latest add <name>` (output goes to `components/shadcn`). |

## App shell (Phase 2)

- **Phones (<768 px):** bottom tab bar (4 role-specific screens + Menu); Menu opens the full list as a left sheet. The bar is hidden on the two tills.
- **Tablets (768–1279 px):** icon rail with tooltips.
- **Desktop (≥1280 px):** full sidebar; "Collapse" folds it to the rail (remembered per device).
- **Header:** page title on phones, cash trays (channel-coloured edge) on desktop or as a swipeable strip under the header on smaller screens, Ctrl+K search, minute clock, low-stock bell, account menu with sign out.
- **POS screens** keep the sidebar hidden at every size; the header's menu button opens the sheet.
- Page changes use a short React View Transition (fade out, rise in); the loader is a thin brand-red bar at the top.

## POS tills (Phase 3)

- Shared pieces live in `components/pos/PosParts.tsx`: `PosSearchField`, `CategoryChips`, `ProductTile`, `ProductGrid`, `QtyStepper`, `CartSurface` (column ≥1024 px; bottom sheet on phones; slide-over on tablets) and `CartBar`. They hold no sale state.
- **Never move `ThermalReceipt` / `A4Invoice` inside a Radix/vaul dialog** — print uses absolute positioning and a transformed parent shifts it. The sale-complete screen keeps its own fixed overlay for this reason.
- Till errors use `toast.blocking()` (stays until closed), with the original message text.

## Operations screens (Phase 4)

- **Tables on phones:** add `data-table` to the `<table>` and `data-label="Column"` to each `<td>`. Below 768 px each row becomes a card: first cell is the title, the rest form a 2-column grid with the label above the value.
  - `data-cell="actions"`: full-width button row at the bottom of the card (use `data-label=""`).
  - `data-cell="wide"`: full-width value. `data-cell="title"`: card title when it isn't the first cell. `data-cell="hide-mobile"`: hidden on cards (e.g. tiny thumbnails).
- **Tables on tablet/desktop (≥768 px):** shared rules in `app/globals.css` set the padding (12 × 16 px, 20 px at the outer edges), the header style (12 px, sentence case, never wraps) and stop IDs, money, dates, chips and buttons from wrapping. Don't fight them with per-cell padding.
  - Money columns: right-align the header **and** the cells.
  - Free text (reasons, notes, addresses): wrap it in `<div className="md:line-clamp-2 md:min-w-36 md:max-w-52" title={text}>`. Never `max-w-* truncate` on a `<td>`: table cells ignore `max-width`, so the column grows to the full sentence.
  - Keep tables to about 7 columns at 1280 px: put the date under the ID, secondary facts (customer, payment method, refund method) under the main value in the same cell.
  - Wider tables scroll inside their card; soft edge shadows show there is more.
  - Channel in a cell: `ChannelTag`, never coloured text.
- **Modals:** wrap forms in `ModalFrame` (`components/ui/ModalFrame.tsx`): bottom sheet on phones, centred from `md`, outside clicks don't close it (forms keep their data), Esc and the close button do. Keep the header `sticky top-0` with a `size-10` close button.
- **Printing modals are the exception:** anything containing a `#printable-*` element keeps its own fixed overlay (see POS section).
- **Feedback:** `toast.error()` / `toast.success()` instead of `alert()`; `await confirmAction({ title, tone: 'danger', confirmLabel })` from `useConfirm()` instead of `confirm()`. Keep the original wording.
- **Channels:** Central / Retail / Wholesale use `ChannelTag`, `StatCard tone="central|retail|wholesale"` or `INVENTORY_LAYERS[...]` classes. Never `success`/`accent` for a channel.

## Dashboard and reports (Phase 5)

- **Charts** live in `components/reports/ReportCharts.tsx` and are loaded with `next/dynamic({ ssr: false })` inside a fixed-height `ChartFrame`. Use the `CHART` colours (CSS variables), never hex. Retail, wholesale and central always use their channel colours. Revenue is ink, COGS danger and profit ok.
- **Card stagger:** add `stagger-rise` to a grid or stack and its children rise in on first paint. It is CSS only and off for reduced motion, print and `html[data-lite]`.
- **Lite mode:** `html[data-lite]` is set before first paint on low-RAM, 2-core, 2G or Save-Data devices. Gate any new non-essential motion on it in CSS, or on `shouldUseRichMotion()` in JS.
- **Border colours:** the default border colour lives in `@layer base`, so any `border-*` colour utility now works. Before Phase 5 an unlayered rule silently overrode all of them.

## Accessibility (Phase 7)

- **Every field has a name.** Link the label with `htmlFor`/`id`. If the label isn't linked, or there is no visible label, add `aria-label` with the same words. `Select` (SelectField) puts the `id` on its visible trigger, so `<label htmlFor>` works.
- **Icon-only buttons** need `aria-label`.
- **Links inside text** are underlined, not told apart by colour alone.
- **Dialogs:** use `ResponsiveDialog`. It traps focus, closes on Esc and returns focus to the opener.
- **Check:** before merging UI work, run the axe scan in `RELEASE.md` §2. It must report zero issues.

## Motion

- CSS transitions of 150–220 ms on `transform` and `opacity` only. `animate-fadeIn` and `animate-pop` are available.
- `prefers-reduced-motion` turns decorative animation off globally. Spinners keep spinning.
- Anything heavier (GSAP, Lottie) must check `shouldUseRichMotion()` from `lib/motion` and load with `dynamic(…, { ssr: false })`.

## Migration rules for Phases 2–7

1. One screen or feature area per PR. **No changes** to `app/api/**`, `prisma/**`, calculations, or print layouts (`#printable-*`).
2. Replace hand-built modals with `ResponsiveDialog`, `confirm()` with `useConfirm`, and `alert()` with `toast` (same text).
3. Replace raw palette classes (`bg-blue-600`, `text-green-700`, …) with tokens.
4. Check every changed screen at 360, 768 and 1440 px, and run `SHOT_LABEL=<phase> npm run baseline` to compare.
5. Tick `WORKFLOW-CHECKLIST.md` on the preview before merging.

## Known accepted `unslop` findings

- The swatch hex labels on `/design-system`.
- The literal `themeColor` in `app/layout.tsx` (Next metadata needs a literal value).
- Button size classes being reported as "icon sizes".
- The `dvh` and safe-area values in `ResponsiveDialog`.

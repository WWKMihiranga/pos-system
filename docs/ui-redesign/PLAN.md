# Paradent POS — UI/UX Redesign Plan

Status: **Draft for approval** · Prepared 2026-12-16 · No code has been changed yet.

## 1. Goal and hard rules

Give Paradent POS a new look and faster everyday UX **without changing any business behaviour**. The system is live and its workflows were agreed with the client.

| # | Rule | How we enforce it |
|---|------|-------------------|
| R1 | Every workflow, field, calculation and API call stays the same | UI-only diff: `app/api/**`, `prisma/**`, business logic in `lib/**` and print layouts are out of bounds. A reviewer checks every PR for this. |
| R2 | Responsive on mobile, tablet and desktop. Mobile comes first, because most staff log in on phones. | Each screen is signed off at 360, 768, 1024 and 1440 px before merge. |
| R3 | Consistent while live | We change the shared tokens and components first, so old and new screens look the same at every stage. Work ships in phases to a preview URL, then to production. |
| R4 | No "AI-generated" look | Brand-led palette and type, the icon/background colour rule (§3.4), and an `npm run unslop` gate. |
| R5 | Smooth on low-end devices | Motion budget (§5), lazy-loading heavy libraries, honouring `prefers-reduced-motion`, and a performance budget (§7). |

## 2. What the research found

**Current UI**
- The design tokens are in one place (`app/globals.css`, `@theme`), and screens mostly use them (`bg-accent`, `text-text-secondary`, …). **This is the main lever:** changing the tokens re-skins about 80% of the app in one consistent step.
- There are 5 shared primitives (`Button`, `Card`, `Badge`, `Input`/`Select`). They are used about 450 times, but there are also **115 hand-written `<button>`s** and **106 raw Tailwind palette colours** that skip the tokens.
- There are **29 hand-built modals**; only 2 use `ModalPortal`. None of the important POS modals (`PaymentModal`, `VariantSelectorModal`, `CashDrawerModal`, `DealerAccountModal`, `CustomerSearchCombobox`) has any responsive rule.
- The app uses **110 `alert()`s and 17 `confirm()`s** for feedback. On a phone these are blocking browser pop-ups, which is the single worst part of the current UX.
- The sidebar is always on screen and can only be resized with a mouse. There is **no mobile navigation**.
- On a phone, the POS cart stacks *under* the product grid. The cashier has to scroll past every product to reach the cart.
- The brand doesn't come through. The UI is Vercel-default Geist plus generic blue, but the Paradent logo is **graphite black, chrome silver and deep red**, with a sporty italic wordmark.
- Two animation classes are used but never defined (`animate-fadeIn`, `animate-in`), so those animations silently do nothing.
- The only keyboard shortcut is F1 (focus search on the retail POS). It must be kept.

**Toolkit check**
- **shadcn/ui**: the v4 CLI supports Tailwind v4, React 19 and Next 16 natively. ⚠️ Its files (`button.tsx`) would collide with ours (`Button.tsx`) on macOS's case-insensitive disk, so shadcn files go in `components/shadcn/`.
- **GSAP**: 100% free including all plugins since April 2025. `@gsap/react` gives us `useGSAP()` with automatic cleanup.
- **React `<ViewTransition>`**: built into Next 16 with no config, using the browser's View Transitions API. It costs almost no JavaScript, so route transitions use this instead of GSAP. Browsers without support simply don't animate.
- **Animated Lucide icons** (lucide-animated): copy-paste, MIT licensed, but they depend on the `motion` library. Shipping GSAP *and* motion would duplicate effort, so we recreate the few animated icons we need with CSS keyframes and keep `lucide-react`.
- **LottieFiles**: use `@lottiefiles/dotlottie-react`. It loads a WASM runtime, so it must be lazy-loaded and used only at a few moments.
- **three.js**: about 150 KB+ gzipped plus a 3D model. That's not appropriate for a daily POS screen on low-end phones. It's optional, login screen only, desktop only (§5.3).
- **Next 16** ships guides for view transitions, instant navigation, PWA manifest and offline support, all usable without new dependencies.

## 3. Design direction — "Workshop Chrome"

A professional tool for a riding-gear manufacturer: calm graphite surfaces, chrome-silver neutrals, and Paradent red as a **signature accent, not a paint bucket**. Colour carries meaning (sales channel, status), not decoration.

### 3.1 Colour

| Role | Token | Value (draft) | Used for |
|------|-------|---------------|----------|
| Ink | `--ink` | `#16171A` | Primary buttons, nav rail, totals, headings |
| Chrome neutrals | `--chrome-50…900` | cool greys tinted slightly blue-steel | Surfaces, borders, secondary text |
| Brand red | `--brand` | `#B0121B` (from the printed logo) | Logo, active nav marker, focus ring, key highlights. **Never for "delete" and never for plain primary buttons.** |
| Retail channel | `--retail` | deep teal `#0E7C74` | Everything about the Retail till, tray and stock pool |
| Wholesale channel | `--wholesale` | ochre `#B7791F` | Everything about the Wholesale till, tray and dealers |
| Main cash / central stock | `--central` | slate indigo `#3F4A8A` | Main cash, central stock |
| Success | `--ok` | `#1E7F45` | Paid, completed, in stock |
| Warning | `--warn` | amber `#C27803` | Low stock, partial payment, cheque due |
| Danger | `--danger` | vermilion `#D2391F` (orange-red, clearly not the brand red) | Delete, bounced, out of stock, errors |

**Why channel colours:** "clear identification" was a client request. A cashier should know at a glance whether they're in Retail or Wholesale. The channel colour appears on the till header, cart, tray pill, stock badges and sale-history rows.

All text and background pairs must meet WCAG AA (4.5:1 for body text, 3:1 for large text and UI). Final values are tuned with a contrast checker in Phase 1.

### 3.2 Typography (self-hosted with `next/font`, no external requests)

- **Display and figures:** *Saira Semi Condensed*. It echoes the logo's sporty, condensed lettering and is used for page titles, totals, KPI numbers and the "Charge" amount.
- **UI text:** *IBM Plex Sans*. It's industrial, very legible at small sizes and has tabular figures for prices.
- **Codes:** *IBM Plex Mono*, for SKUs, barcodes, invoice and cheque numbers.
- Minimum UI text is 13 px on desktop and 14 px on mobile. The 10–11 px "micro" sizes used today are retired from interactive elements.

### 3.3 Shape, spacing, depth

- 4-pt spacing scale. Mobile pages use 16 px side gutters, tablet 24 px, desktop 32 px.
- Radii: 6 px for inputs and chips, 10 px for cards, 16 px for sheets and dialogs. Pills only for status.
- Depth comes from **surface contrast, not drop-shadows**. There's one floating shadow, used only for overlays.
- Touch targets are at least 44×44 px on touch devices. POS product tiles and keypad buttons are at least 56 px.

### 3.4 Anti-"AI look" rules (team checklist)

1. **Never give an icon the same colour family as its button background.** No red icon on pale-red, no teal on pale-teal. A tinted button gets an ink icon and the colour sits in a small marker (dot, bar or edge) instead. The current active-nav and `Badge` styles break this rule and will be fixed.
2. No purple or blue gradients, no glassmorphism, no emoji in the UI, no "✨" icons.
3. Not every block is a card. Use dividers and whitespace for grouping, and cards only for things you can act on.
4. Real photography from Unsplash, self-hosted, with credit, plus the client's own logo and products. No generic 3D blobs.
5. Content leads. Totals, stock counts and the customer's name are the biggest things on their screens.
6. One icon size per context: 16 px inline, 20 px in buttons and nav, 24 px for touch-first POS actions.

## 4. UX upgrades (same workflows, fewer taps)

### 4.1 App shell and navigation
| Device | Navigation |
|--------|------------|
| Phone (< 768) | **Bottom tab bar** with 4–5 role-based destinations (e.g. Cashier: Till · Sales · Returns · Cash · More). "More" opens a full-height sheet with the rest of the menu. |
| Tablet (768–1279) | Collapsible **icon rail** (72 px) that expands on tap. The POS uses the full width. |
| Desktop (≥ 1280) | Sidebar with the same groups as today. It collapses to the rail with a single toggle (state remembered), replacing the mouse-drag resize. |

- **Command palette (⌘K / Ctrl+K, plus a search icon on mobile)** to jump to any page, product, customer or invoice. It only links to existing pages, so no new workflow.
- The top bar is simplified: page title, cash-tray pill, low-stock bell and user menu. The seconds-ticking clock (one re-render per second on every page) becomes a minute-level clock.
- Every route permission and role landing page stays exactly as in `lib/route-access.ts`.

### 4.2 POS terminals (highest daily use)
- **Phone:** 2-column product grid, sticky search and category chips, and a **sticky bottom cart bar** ("3 items · Rs 12,450 · Review"). The bar opens the cart as a bottom sheet with the Pay button inside.
- **Tablet landscape and desktop:** products on the left, cart on the right, as today but cleaner. **Tablet portrait:** the cart is a slide-over panel.
- Bigger, faster tap targets. Variant picking (`VariantSelectorModal`) becomes a bottom sheet with large colour and size chips, so it can be done with one thumb.
- **Payment:** a responsive dialog (desktop) or full-height sheet (phone) with a big numeric amount, quick-cash chips (exact amount, next round notes), and clear change-due figures. Steps, validation and API calls are unchanged.
- Sale complete: a short success animation (Lottie or GSAP, under 1.2 s), then the existing print and new-sale actions.
- Keyboard: F1 is kept. New shortcuts that only trigger existing actions, such as F2 for Pay and Esc for close, will be listed in a "?" help overlay. These need the client's OK first.

### 4.3 Feedback and confirmations
- Replace the 110 `alert()`s with **toasts** (shadcn Sonner): success, error and info, with the same message text. Errors that block checkout stay **inline** next to the field or total, so the cashier can't miss them.
- Replace the 17 `confirm()`s with an **async confirmation dialog** (`await confirm({...})`). It reads like the old code, so the logic order doesn't change.
- Skeleton loaders that match each page's layout replace the generic overlay. Route changes use a subtle `<ViewTransition>` cross-fade.

### 4.4 Data screens (inventory, purchasing, customers, sales, cheques)
- One shared **responsive data table**: a real table on desktop, and on phones **stacked row cards** showing the 3–4 key fields with a tap to expand. Sorting, filters, search and pagination behave as today.
- Filters move to a "Filters" sheet on mobile. Primary page actions become a floating action button on mobile and stay in the page header on desktop.
- Status is always shown as **colour + icon + text**, never colour alone (accessibility and the anti-AI rule).

### 4.5 Out of scope (unchanged)
- Printed documents: `ThermalReceipt`, `A4Invoice`, `WholesalePaymentReceipt`, barcode tags, and the `@media print` CSS. Their layout is a business record. Only the *preview modals* around them get restyled.
- All API routes, the database schema and calculations.
- The security and data-integrity issues found in the codebase review (API role checks, cash-drawer atomicity, etc.). These need a **separate, prioritised workstream** and should not be mixed into UI pull requests.

## 5. Motion and media budget

### 5.1 Motion rules
- **CSS first.** Hover and press states, toasts, sheets and dialogs use CSS transitions (150–220 ms, ease-out). They only animate `transform` and `opacity`, which the GPU handles.
- **`<ViewTransition>`** for route changes and Suspense reveals. No JavaScript cost.
- **GSAP** (lazy-loaded, only where CSS can't do it):
  - dashboard KPI count-up
  - stagger of report cards on first view
  - the sale-complete timeline
  - the login intro
- **`prefers-reduced-motion`:** all non-essential motion turns off and Lottie shows a static first frame. Devices reporting `navigator.deviceMemory ≤ 2` or Save-Data get the same "lite" mode.
- Nothing animates while a cashier is typing or scanning. A barcode scan gives instant feedback only: a row highlight and an optional short beep.

### 5.2 Lottie
- At most 4 animations: sale complete, empty states (no results / empty cart), offline, backup done.
- Files are self-hosted `.lottie` in `/public/lottie`, under 30 KB each, loaded on demand with `dynamic(..., { ssr: false })`.
- Each animation must have a commercial licence, which we check per file on LottieFiles.

### 5.3 three.js (optional, Phase 6)
- At most one moment: a slowly rotating riding helmet on the **desktop login screen**. It's loaded only after the form is interactive, on desktop, without reduced motion and when the device isn't low-end.
- Phones and tablets get a static brand photo instead.
- It needs a licensed `.glb` model (Draco-compressed, under 1 MB). **Client decision:** we can skip this without losing anything.

### 5.4 Images
- Login and empty-state photography from Unsplash (motorbike, workshop and riding themes). Images are downloaded, self-hosted and served through `next/image` as AVIF or WebP with sizes for each breakpoint. The photographer is credited in an "About" sheet, as the Unsplash licence asks.
- Product thumbnails keep coming from UploadThing. We add `sizes` and lazy loading so phones don't download desktop-sized images.

## 6. Technical approach

1. **Token layer.** Rewrite `@theme` in `globals.css` with the new palette, fonts, radii and spacing. **Alias the old token names** (`--color-accent`, `--color-text-secondary`, …) to the new values, so every untouched screen picks up the new look on day one with no broken styles. Add shadcn's CSS variables on top of the same values.
2. **shadcn install.** Run `shadcn@latest init` with `components.json` aliasing ui to `@/components/shadcn`. Add Dialog, Drawer (vaul), Sheet, Sonner, AlertDialog, DropdownMenu, Command, Tooltip, Tabs, Popover, Select, Skeleton and Table.
3. **Keep our component APIs.** Rebuild `components/ui/Button|Card|Badge|Input|Select` internally on shadcn + `class-variance-authority`, **keeping the same props and variant names** (`primary|secondary|ghost|danger`, `sm|md|lg`). All 450 call sites keep working unchanged.
4. **New shared pieces:**
   - `ResponsiveDialog` (a Dialog on desktop, a bottom sheet on mobile)
   - `useConfirm()`
   - `toast`
   - `DataTable` with mobile cards
   - `PageShell`
   - `MobileTabBar`
   - `CommandPalette`
   - `StatusBadge` (colour + icon + text)
   - `ChannelTag` (Retail / Wholesale / Central)
5. **Migrate screen by screen.** Replace hand-built modals, raw `<button>`s and raw palette colours. Each PR covers one screen or feature area, and a PR may not touch business logic.
6. **Performance and cache:**
   - Fonts and images self-hosted, with long-lived cache headers.
   - Recharts, GSAP, Lottie and three.js are loaded with `dynamic()` only on the routes that use them.
   - Add `app/manifest.ts` and icons so phones can "Add to Home Screen" and run full-screen. There's no offline caching of business data; only static assets are cached.
7. **Guardrails:** `tsc` and ESLint must stay clean for touched files. `npm run unslop` (already installed) runs in CI, with its rules raised from warn to error for new files.

## 7. Quality gates

- **Workflow parity checklist:** before Phase 2 we write an inventory of every screen × role × action (e.g. "Retail POS · Cashier · scan → variant → cash pay → change → print"). QA ticks it on the preview URL for every phase.
- **Visual baseline:** Playwright screenshots of every route for each role at 360, 768 and 1440 px, captured **before** any change. They serve as the reference for parity, not pixel-matching.
- **Devices:**
  - a low-end Android phone (about 2 GB RAM, Chrome)
  - an iPhone (Safari)
  - an iPad (Safari)
  - a Windows desktop with a 1366×768 screen (common in shops), Chrome and Edge
  - plus a USB barcode scanner and the thermal printer
- **Performance budget, mobile (throttled mid-tier Android):**
  - login LCP under 2.5 s
  - POS INP under 200 ms
  - added client JavaScript per route under 60 KB gzipped, excluding the lazy chunks
  - CLS under 0.05
- **Accessibility:**
  - AA contrast
  - visible focus rings
  - full keyboard use on desktop POS
  - screen-reader labels on icon-only buttons

## 8. Phases

| Phase | Scope | Output | Client checkpoint |
|-------|-------|--------|-------------------|
| **0 — Safety net** | `git init` and push to a private remote, branch strategy, Vercel preview env, baseline screenshots, workflow parity checklist | Nothing visible changes | — |
| **1 — Design system** | Tokens, fonts, shadcn install, rebuilt primitives, ResponsiveDialog, toast, confirm, motion utilities, style tile and component sheet | Whole app re-skinned through the token aliases | ✅ Approve palette, type and components |
| **2 — App shell** | Bottom tabs, rail and sidebar, top bar, command palette, route transitions, skeletons | Navigation works on every device | ✅ Try on phone and tablet |
| **3 — POS** | Retail and wholesale tills, cart sheet, variant sheet, payment, cash drawer, receipt preview, success moment | Fast mobile and tablet checkout | ✅ Cashier trial on a real device |
| **4 — Operations** | Inventory (products, materials, production, transfers, adjustments), purchasing (suppliers, orders, ledger, cheques), customers, sales history and returns, settings | Responsive tables and forms | ✅ Manager walkthrough |
| **5 — Insight** | Dashboard and reports restyle, lazy charts, KPI motion | — | ✅ |
| **6 — Login and delight** | Login redesign, Unsplash imagery, Lottie moments, optional 3D helmet, PWA install | — | ✅ |
| **7 — Hardening** | Device QA, performance and a11y audit, `alert()` and `confirm()` sweep to zero, production release with rollback plan | Release | ✅ Final sign-off |

Each phase goes to the Vercel preview first. Production deploys happen outside shop hours, and rollback means re-promoting the previous Vercel deployment.

## 9. Decisions log

| # | Topic | Decision | Date |
|---|-------|----------|------|
| 1 | Version control | GitHub repo `pos-system`; `main` = production. One branch per phase (`redesign/phase-N-…`), merged by PR after client approval. | 2026-12-16 |
| 2 | Palette and fonts | **Approved**: "Workshop Chrome" (§3) | 2026-12-16 |
| 3 | Dark mode | Open. Tokens are built so a dark theme can be added later without rework. | — |
| 4 | three.js login helmet | **Skipped.** The login screen uses brand photography instead (§5.3 no longer applies). | 2026-12-16 |
| 5 | New POS shortcuts | Open — awaiting client. Phase 3 only made F1 focus search (as the checklist already documents). Proposed: F2 = Checkout/Pay, Esc = close dialog (already works). | — |

## 10. Phase 2 detailed plan: app shell and client feedback

Client feedback on Phase 1 (2026-12-16): (a) clickable elements should be larger, and (b) dropdowns look too basic. Both are folded into Phase 2.

### 10.1 Research findings
- **Navigation.** All nav logic lives in `Sidebar.tsx`: role-dependent labels ("Retail Inventory" vs "Product Inventory"), query-string items (`/pos/cash-drawer?tray=…`), and one hidden item (User Management, `allowed: false`).
  - POS till routes hide the sidebar for a full-screen till.
  - Admins get no POS link in the nav today; this stays as is (parity).
- **Header (`TopHeader`).**
  - The cash-tray pills, POS shortcut links and the back link to stock depend on role and route.
  - The low-stock alert is hidden below 1024 px.
  - The clock re-renders every second.
- **Navigation loader.** It shows a full overlay card after 60 ms on every navigation, which is heavy and distracting.
- **Dropdowns.** 46 `<Select>` plus 7 raw `<select>`, all with an identical contract:
  - `value` + `onChange(e)` reading only `e.target.value`
  - plain `<option>` children (38 mapped), 30 with a `value=""` placeholder
  - no `multiple`, optgroups, disabled options or form `name`
- **Buttons.** `size="sm"` (32 px) is used 93×, the default 40 px 76×, plus 116 hand-written `<button>`s.
- **Page transitions.** React `<ViewTransition>` is typed and exported in this Next/React. Layouts persist, so the wrapper needs `key={pathname}`. A `template.tsx` only re-keys its own segment, so it would miss sibling pages.

### 10.2 Decisions
1. **One navigation model** (`lib/navigation.ts`), extracted verbatim from the sidebar: same labels, hrefs and permission checks. Sidebar, mobile menu, bottom tabs and command palette all read it, so the set of destinations per role can't drift (checklist §A).
2. **Responsive shell**

   | Width | Navigation |
   |---|---|
   | Phone (< 768) | Bottom tab bar with 4 role-based shortcuts + **Menu**, which opens the full menu as a sheet |
   | Tablet (768–1279) | Icon rail with tooltips, expandable |
   | Desktop (≥ 1280) | Full sidebar, collapsible to the rail (remembered). Replaces the mouse-only drag resize. |

   - POS tills keep a full-screen layout. They get a **Menu** button in the header instead of a bar.
   - Tabs only use destinations that already exist for that role.
3. **Header**
   - Page title on phones.
   - Cash-tray pills restyled with channel colours; on phones they move to a scrollable strip under the header.
   - The low-stock bell becomes visible at every size.
   - A search button / Ctrl-K opens the command palette.
   - User menu (name, friendly role name, Sign out).
   - The clock ticks per minute.
4. **Command palette.** Ctrl/⌘ K jumps to any page the role can open. It contains the same list as the nav and nothing new. Product, customer and invoice search waits for Phase 4, because those pages aren't URL-addressable yet.
5. **Page transitions.** A 180 ms fade-and-rise of the page area via `<ViewTransition key={pathname}>`. The shell never animates. Reduced motion turns it off. The loading overlay card is replaced by a thin brand-red progress bar plus layout-shaped skeletons (`loading.tsx`, with a separate POS skeleton).
6. **Larger click targets (client feedback a)**

   | Shared size | Today | New |
   |---|---|---|
   | Button `sm` | 32 px | 36 px |
   | Button `md` | 40 px | 44 px |
   | Button `lg` | 48 px | 52 px |
   | Button `xl` | 56 px | 60 px |
   | Fields | — | at least 40 px (44 px on touch) |

   - On touch screens, every `button`, `select` and `[role=button]` gets at least 40 px height through a zero-specificity rule; `min-h-0` opts out.
   - The shell's own controls are 44 px or more.
7. **Better dropdowns (client feedback b)**
   - A new `Select` with the **same API**. It always renders the real native `<select>` underneath, so `value`, `onChange(e.target.value)` and `ref` behave exactly as before.
   - On mouse/keyboard devices a styled list appears: chevron, check mark on the selected item, keyboard navigation and type-ahead. Lists with more than 8 options get a **search box**.
   - On touch devices the native picker stays: the iOS/Android wheel or sheet is faster and more accessible than any custom list. The closed field has the same new look.
   - Picking an option sets the native select and fires a real `change` event, so React runs each screen's existing `onChange` unchanged.
   - The 7 raw `<select>`s move to the shared component with identical props.
8. **`PageHeader`** restyled: display-font title, actions that wrap on phones. It's used by 23 pages.

### 10.3 Out of scope for Phase 2 (stays as is)
- Page contents: tables, forms and modals inside pages (Phases 3–4).
- POS till internals (Phase 3).
- No routes, permissions, API or business logic change.

## 12. Phase 3 detailed plan: POS tills

Written 2026-12-16 after reading every POS component end to end. Nothing in this section changes what a sale saves.

### 12.1 What the research found
- **Both tills share one shape:** catalog (search, scan, category chips, product grid) + cart column + four modals (variant picker, payment, sale complete, cash drawer). All state and money maths live in `RetailPosTerminal.tsx` / `WholesalePosTerminal.tsx`; the modals only collect input and call back.
- **Phones:** the cart sits *under* the whole product grid (`flex-col`), so the cashier scrolls past every product to reach Checkout. Product grid is 1 column on phones. Quantity buttons are 24 px; the cart's delete icon is ~22 px.
- **Modals** are hand-built `fixed inset-0` overlays with no phone layout; the payment modal's quick-cash chips are 30 px tall.
- **F1 does not focus the search box today** — the handler only calls `preventDefault()`. The checklist (B.1) says it should; Phase 3 makes F1 do what the checklist documents.
- **Printing** uses the `visibility` trick in `globals.css`: the printable (`#printable-thermal-receipt` / `#printable-a4-invoice`) is `position:absolute; top:0; left:0` relative to its nearest positioned ancestor. Moving it inside a transformed dialog (Radix/vaul) would shift or clip the print. **So the sale-complete screen keeps its own fixed overlay and DOM position for the printables; only its visible parts are restyled.** The payment modal's Print button prints the printable rendered in the till root, which does not move.
- 6 `alert()` calls in the tills carry checkout errors (tray shortfall, save failure, drawer not updated, no dealer).

### 12.2 Decisions
1. **Layout by size** (same components, same state):
   - **≥1024 px:** products left, cart column right (380 px retail / 400 px wholesale), as today.
   - **<1024 px:** products use the full width; a **sticky cart bar** sits at the bottom ("3 items · Rs 12,450 · View cart"). It opens the cart as a **bottom sheet on phones** and a **right slide-over on tablets**. The Checkout / Process invoice button is inside the sheet and also on the bar once the cart has items.
   - The cart markup is rendered once (one place in the DOM at a time), so inputs never duplicate.
2. **Product grid:** 2 columns on phones, 3 on tablets, 3–4 on desktop. Bigger tiles (≥ 56 px tap height) with thumbnail, two-line name, price and a stock dot (text + colour, never colour alone). Category chips 40 px (44 px on touch), horizontally scrollable, sticky with the search box.
3. **Cart lines:** 44 px quantity steppers and delete; wholesale unit-price field 40 px. Totals, tier badges and dealer discount unchanged in meaning.
4. **Variant picker →** `ResponsiveDialog` (bottom sheet on phones). Larger colour/size chips, 48 px stepper; "Add to cart" in the thumb-reach footer. Same selection, stock and quantity rules (code untouched).
5. **Payment →** `ResponsiveDialog`, cannot be dismissed while saving. Big amount display; quick-cash chips become 48 px buttons (same presets); change/balance figures large. Wholesale split lines, cheque fields and validation unchanged.
6. **Sale complete:** keeps its overlay (print safety, see 12.1); full-screen on phones; a short **CSS/SVG check-mark draw** (~700 ms, no library, off with reduced motion) replaces Lottie — zero download cost on low-end phones.
7. **Cash drawer modal →** `ResponsiveDialog` shell; its tabs, amounts, reasons and API calls unchanged. Its inner reset confirmation keeps its text.
8. **Feedback:** the till `alert()`s become toasts with the **same text** (error toasts stay until dismissed). The tray-shortfall flow still opens the Add-cash dialog exactly as now.
9. **Keyboard:** F1 focuses search (fix, per checklist). **No new shortcuts** (F2 = Pay etc.) until the client says yes — decision 5 stays open.
10. **Print verification:** before any change, capture the receipt/invoice in print media from the current code; after the change, capture again and compare. Sales in tests are **mocked at the network layer** (no writes to the database or cash trays).

### 12.3 Out of scope for Phase 3
- The dealer form (`DealerAccountModal`) — Phase 4 with customers.
- `/pos/cash-drawer` log page layout — Phase 4 (it is a table screen).
- Any change to prices, tiers, discounts, promo validation, stock limits, invoice numbers or the API payloads.

## 13. Phase 4 detailed plan: operations screens

Written 2026-12-16 after surveying every operations screen (inventory, purchasing, customers, sales, settings, cash-drawer log): about 13,000 lines in 20 screens. Nothing in this section changes data, API calls, calculations or print layouts.

### 13.1 What the research found
- **Tables (20):** all use the same markup — `<div className="overflow-x-auto"><table className="w-full …">`. On a 360 px phone the columns squeeze until invoice numbers wrap one fragment per line (e.g. Sales history). The plan (§4.4) promised stacked row cards on phones.
- **Hand-built pop-ups (20 + 4 shared):** `fixed inset-0` overlays with no phone layout, no focus trap and no Esc handling. Three of them contain or open printables: `BarcodeGeneratorModal` (`#printable-barcode-tag`), `SaleInvoiceViewModal` (receipt/A4) — and the customer-payment and sales-history pages render their printables at page level.
- **`alert()` × 90 and `confirm()` × 16** across these screens.
- **Raw palette colours:** 15 outside print components (returns page, cheques, main cash). `WholesalePaymentReceipt` has 13 but it is a print layout — not touched.
- **Filter bars, tabs and stat grids** mostly wrap acceptably after Phase 2; tab strips overflow on phones (Sales history, Cheques).

### 13.2 Decisions
1. **One responsive table pattern** (`data-table` CSS + `TableScroll` wrapper):
   - ≥768 px: a real table — sticky header, 48 px rows, tabular numbers, row hover.
   - <768 px: every row becomes a **card**. The first cell is the card title; the other cells show as "label — value" pairs (label from the column header via `data-label`); the actions cell becomes a full-width button row. Expanded sub-rows (`colSpan`) render full width.
   - Same rows, same order, same sorting/filters/pagination — only presentation changes.
2. **Pop-ups → `ModalFrame`:** a Radix Dialog shell that keeps each modal's existing inner markup (header, fields, buttons) but becomes a bottom sheet on phones and a centred dialog on larger screens, with focus trap, Esc and an accessible title. Closing still calls the screen's own `onClose`.
   - **Exception (print safety, as in Phase 3):** `BarcodeGeneratorModal` and `SaleInvoiceViewModal` keep their own fixed overlays because they contain printables; they only get phone full-screen styling.
3. **`alert()` → toast with the same text** (success wording → success toast; anything else → error toast). **`confirm()` → `useConfirm()`** with the same question text; destructive ones use the danger tone and focus Cancel.
4. **Raw palette colours → tokens** (except print layouts).
5. **Phones:** tab strips scroll horizontally; filter bars stack; page actions wrap (already done by `PageHeader`); stat grids 2 columns.
6. **Delivery in four slices** that can be reviewed one by one, each verified the same way (screenshots at 360/768/1440 for all roles, interactive checks with **mocked writes**, print parity, build):
   - **4a** shared pieces + sales history, returns, customers, dealer page, cash-drawer log
   - **4b** inventory: overview, products, materials, production, transfers, adjustments
   - **4c** purchasing: suppliers, supplier page, orders, ledger, cheques
   - **4d** settings: store, promo codes, main cash, backup, users

### 13.3 Out of scope for Phase 4
- Dashboard and reports (Phase 5), login (Phase 6).
- Print layouts (`components/print/*`, `WholesalePaymentReceipt`, barcode tag).
- Any change to what a screen saves or loads.

## 14. Phase 5 detailed plan: dashboard and reports

### 14.1 What the research found
- **Dashboard** (`app/(dashboard)/dashboard/page.tsx`, server component). It calls `maybeRunScheduledBackupForAdmin`, so opening it as admin can start a real backup. Tests must only open it when no backup is due (checked: next due ~2026-12-17 13:58 UTC).
- Colours are off-system:
  - Net sales value is green.
  - Wholesale is shown in ink (the old "accent").
  - Retail stock is shown in "success" green.
  - A stock *valuation* turns red when any pool is low, which reads as "the valuation is bad".
- The allocation note is an ink-tinted box with an ink icon, which breaks the §3.4 icon rule.
- **Reports** (`components/reports/ReportsDashboard.tsx`, client, fetches `/api/analytics`):
  - Recharts is imported eagerly with hard-coded colours: retail green `#16a34a`, wholesale blue `#2563eb`. These clash with the approved channel colours (retail teal, wholesale amber).
  - Charts have fixed 240–300 px heights.
  - Tabs are small pills (32 px).
  - Loading is a plain "Loading analytics…" card.
  - The warning and error banners use tinted backgrounds with same-colour icons.
  - The two tables are not card-friendly on phones.
- **GSAP and Lottie are not installed.** The only motion the plan asks for here is the KPI motion and the report-card stagger.

### 14.2 Decisions
1. **No number count-up.** The dashboard is server-rendered, so a count-up would show the real figure, then flash to 0, then count back up. A business screen should show its numbers immediately. Instead, KPI and report cards **rise in with a CSS stagger**: it starts at first paint, costs no JS and no GSAP download, and is off under reduced motion and in lite mode. GSAP stays reserved for Phase 6 (login) if needed.
2. **Charts are lazy.** Chart blocks move into `components/reports/ReportCharts.tsx`, loaded with `next/dynamic({ ssr: false })` behind fixed-height skeletons. The page shell, filters and KPIs show without waiting for Recharts, and there is no layout shift.
3. **Charts use the design tokens through CSS variables:**
   - retail `var(--retail)`, wholesale `var(--wholesale)`, central `var(--central)`
   - revenue `var(--ink)`, COGS `var(--danger)`, profit `var(--ok)`
   - neutral `var(--chrome-400)`
   - Axes, grid and tooltip use the chrome scale and the app font.
   - Heights are responsive (≈220 px on phones, 280 px from `md`).
4. **Channel identification everywhere:** `StatCard tone="retail|wholesale|central"`, channel-edged tiles for the retail/wholesale split and the stock distribution, and `ChannelTag` for the pool column in the low-stock table.
5. **Status, not panic:** valuations stay ink. A low-stock count is shown as a status line with a coloured dot, and the number itself is not coloured. Banners become neutral with a coloured edge and a coloured icon.
6. **Reports controls:** the period selects stretch full-width on phones. The 5 report tabs become a 40 px segmented bar that scrolls sideways on phones, with `role="tablist"`.
7. **Tables:** `data-table` cards on phones (top products, low stock).
8. **Loading:** skeleton cards in the final layout replace the text card.

### 14.3 Unchanged
- Every query, figure, label meaning, period logic, API call and route.
- The `print:` classes on reports.
- The dashboard's backup trigger.
- All text stays, apart from shortening one phone-only label where noted.

### 14.4 Verification
- Screenshots at 360/768/1440 with writes blocked:
  - dashboard (admin, opened only while no backup is due)
  - reports: every tab, "All time", and a past month
- A diff check that only presentation changed.
- tsc, lint on changed files, production build.
- Compare the bundle: the Recharts chunk must no longer be in the reports page's first-load JS.

## 15. Phase 6 detailed plan: login and delight

### 15.1 What the research found
- **`app/login/page.tsx`** (client): `signIn('credentials')` → `getSession()` → `router.push(getDefaultRouteForRole(role))`. The texts are "Invalid username or password", "An unexpected authentication error occurred", "Authenticating..." and "Sign In".
- Layout problems:
  - Desktop shows the grey logo full-bleed on the left.
  - **Phones get no brand at all**, just a white page with a 64 px logo.
  - The inputs are raw, 36 px tall, `focus:border-accent`, with no `<label for>`, no `autocomplete` and no password reveal.
  - The error is a red-tinted box with red text.
- The images are plain `<img>` tags with 1024 px JPEGs (no AVIF/WebP, no `sizes`).
- **Unsplash blocks automated downloads** (bot challenge), so photography can't be fetched from this environment. The client's own **dark logo art** (`paradent-logo-dark.jpg`: textured graphite, chrome wings, red rule) is on-brand and licence-free. It becomes the hero, and the slot is a single constant so a hand-picked Unsplash photo can replace it later.
- **No PWA manifest or icons.** `middleware.ts` sends every unauthenticated request it doesn't recognise to `/login`, so `/manifest.webmanifest` would be redirected and installing to the home screen would fail.
- GSAP, Lottie and three.js are not installed. 3D was skipped by the client.

### 15.2 Decisions
1. **Layout:**
   - Desktop (≥1024 px): ink brand panel (logo art, tagline, three channel dots) beside the form.
   - Phones and tablets: an ink brand band at the top with the logo art and a short tagline, and the form card overlapping it.
   - The same markup serves every size. Nothing heavy is added for phones.
2. **Images:** served through `next/image` (AVIF/WebP, `sizes`, `priority` only for the visible hero) for a fast LCP on phones.
3. **Form UX (same submit logic):**
   - Labelled fields on the shared `Input` (44 px on touch, 16 px text so iOS doesn't zoom).
   - `autocomplete="username"` / `"current-password"` so password managers and autofill work.
   - Show/hide password button. Caps Lock hint.
   - Neutral error with a red edge, an icon and `role="alert"`.
   - Spinner plus the same "Authenticating..." text.
   - Placeholders unchanged.
4. **Motion:** a CSS-only intro (brand fades, form rises, ~300 ms). It's off for reduced motion and `html[data-lite]`. **No GSAP or Lottie:** CSS covers the login intro and the sale-complete tick already shipped in Phase 3, so we add 0 KB of animation libraries.
5. **PWA install:**
   - `app/manifest.ts` (name, short name, ink theme, standalone, start `/`) plus 192/512/maskable and an Apple touch icon generated from the dark logo.
   - **One-line change in `middleware.ts`:** add `webmanifest` to the static-file extension list it already skips. It's not an auth rule change: the manifest has no data.
   - No service worker and no offline caching of business data (§6.6).

### 15.3 Unchanged
- Authentication, session lookup, role redirect, error texts and footer credits.
- The test login placeholders ("Enter username", "Enter password") and the "Sign in" button name.

### 15.4 Verification
- Screenshots at 360/768/1440 (logged out).
- Error state with a wrong password: this hits only NextAuth, nothing is written.
- Real sign-in for each role still lands on its home page.
- The manifest is served to a logged-out browser.
- tsc, lint, production build.

## 16. Phase 7 detailed plan: hardening and release

### 16.1 What the research found
- **`alert()` / `confirm()` / `prompt()` are already at zero** in app code. The remaining hits are the design-system demo (which uses `useConfirm`) and code comments.
- **Raw palette colours** remain only in `components/pos/ReceiptPreview.tsx`, the on-screen copy of the paper receipt. They stay on purpose, like the print components.
- **Hand-built overlays** remain only where printing needs them (sale complete, invoice view, unused barcode modal) plus `ModalFrame` itself.
- **`axe-core` 4.13** is already installed (through `eslint-plugin-jsx-a11y`). It can be injected into Playwright pages with no new dependency.
- No performance numbers exist yet. Dev-server timings are meaningless, so we measure a **production build** (`next start` on a second port, backup upload disabled) under a throttled mid-tier phone profile.

### 16.2 Work
1. **Accessibility audit:**
   - Run axe (WCAG 2.1 A/AA rules) on every route at phone and desktop sizes: admin for the back office, cashier and wholesale staff for their tills, plus logged-out login.
   - Fix what's in the UI: names on icon-only buttons, form labels, contrast, landmark and list structure.
   - Print layouts and third-party chart internals are out of scope and recorded as known exceptions.
2. **Keyboard:**
   - Tab through login, the retail till, and a dialog on desktop.
   - Focus must always be visible and Esc must close dialogs.
3. **Performance:**
   - Login LCP and CLS, POS JavaScript transferred and route switch time, under 4× CPU slowdown with a fast-3G-like network.
   - Compare against the §7 budget (LCP < 2.5 s, CLS < 0.05). Fix anything over budget if it's presentation-side.
4. **Lint hygiene:** remove imports that became unused in the files the redesign touched (left over from converting modals and colours). No behaviour change.
5. **Release pack** (`docs/ui-redesign/RELEASE.md`):
   - pre-release checklist
   - production deploy steps (outside shop hours)
   - smoke test per role
   - rollback plan (re-promote the previous Vercel deployment, or revert the merge; no database migrations in any phase)
   - the manual device QA matrix the team must run (low-end Android, iPhone, iPad, 1366×768 Windows, barcode scanner, thermal printer)
   - known exceptions and the separate security workstream.

### 16.4 Results

**Accessibility (axe-core 4.13, WCAG 2.1 A/AA, 78 page scans):** login logged out, 23 admin routes, both tills, at 360 px touch and 1440 px.
- First run: 757 issues (718 contrast, 21 unlabelled fields, 12 unnamed dropdowns, 3 links told apart by colour only, 3 invalid ARIA).
- Final run: **0 violations.**
- Fixes:
  - `--color-text-tertiary` darkened from chrome-500 `#737c8a` (3.6 to 4.2:1) to `#646c78` (4.6:1 or better on white, canvas and chrome-100).
  - `--wholesale` darkened from `#a2650f` to `#965c0c`, so wholesale text passes 4.5:1 on grey surfaces. It looks almost identical.
  - The phone tab bar's inactive labels now use the tertiary token.
  - 132 form fields carry an `aria-label` copied from their visible label.
  - 24 more fields, dropdowns and search boxes were named by hand.
  - `SelectField` moves the `id` onto its visible trigger, so `<label htmlFor>` names it.
  - Inline text links are underlined.

**Keyboard (desktop, cashier):**
- Login tab order: username, password, show/hide, Sign In. Enter signs in.
- Till tab order: menu, back, cash pill, Ctrl+K, low stock, account, scan box, categories, product cards.
- Every focused element shows a ring.
- Product dialog: Enter opens it with focus inside, and Esc closes it.
- Ctrl+K palette: Esc closes it.
- **Fixed:** focus used to fall to the page after a dialog closed, because callers unmount the dialog. `ResponsiveDialog` now returns focus to the element that opened it, unless the page has already moved focus (the till's scan box keeps priority).

**Performance (production build, 4× CPU slowdown, 150 ms RTT, ~1.6 Mbps down, cold cache):**

| Measure | Phone 360 | Desktop 1366 | Budget |
|---|---|---|---|
| Login LCP | 1.2 s | 1.8 s (was 3.3 s) | < 2.5 s ✅ |
| Login CLS | 0 | 0 | < 0.05 ✅ |
| Login JS transferred | 216 KB | 216 KB | — |
| Login repeat visit LCP | 0.24 s | 0.26 s (0 KB re-downloaded) | — |
| Till CLS | 0.001 | 0.002 | < 0.05 ✅ |
| Till JS transferred | ~275–290 KB | ~275–290 KB | — |
| Retail till slowest tap (INP proxy) | 112 ms | 64 ms | < 200 ms ✅ |

- **Fixed:** the login hero was the desktop LCP. It now uses AVIF at quality 50: 26 KB on desktop and 11 KB on phones, down from 160 KB and 96 KB. `next.config.ts` has `images.formats` and `images.qualities: [50, 75]`. Only the login hero uses `next/image`.
- **Pre-existing, not changed:** a till shows "Loading Paradent POS..." until the JS is in and `/api/auth/session` answers (about 2.7 s on this profile; first paint is at 1.2 s). The dashboard layout has gated on the client session since the first commit. Removing the gate means passing the server session into `SessionProvider`, which touches auth on every route. It is recorded as a follow-up in `RELEASE.md`, not done in a UI pass.
- The wholesale till's tap timing was not measured separately (test selector). It uses the same card, dialog and cart components as retail.

**Lint hygiene:** the unused-variable warnings in redesigned files were checked against the first commit. All 19 were already there, in business code, so nothing was removed.

### 16.3 Unchanged
- No API, database, calculation or print changes.
- The security and data-integrity findings from the first review remain a separate, prioritised workstream (§4.5).

## 11. Phase status

| Phase | Status | Notes |
|-------|--------|-------|
| 0 — Safety net | ✅ Done | Branch `redesign/phase-0-safety-net`. Playwright baseline harness (`npm run baseline`, 114 screenshots across 3 roles × 3 viewports). Workflow checklist in `WORKFLOW-CHECKLIST.md`. **Vercel preview per branch must be confirmed by the team.** |
| 1 — Design system | ✅ Approved and merged (client feedback folded into Phase 2) | Branch `redesign/phase-1-design-system`. Tokens with legacy aliases (the whole app is re-skinned with no markup changes); self-hosted fonts; shadcn (new-york, in `components/shadcn`); rebuilt Button/Badge/Card/Input with unchanged APIs; ResponsiveDialog, useConfirm, toast, ChannelTag, motion helpers. Client reviews the `/design-system` page. Guide: `DESIGN-SYSTEM.md`. Production build passes. |
| 2 — App shell | ✅ Merged | Section 10. Sidebar → rail/collapsible; phone tab bar + menu sheet; Ctrl+K search; new header; channel-edged cash pills; thin loader; skeletons; view transitions. Client feedback done: bigger buttons/fields (44 px default, 48 px on touch) and the new dropdown on every dropdown in the app (the 6 hand-built ones converted too). Nav parity with the old sidebar verified entry by entry. 117 screenshots (`SHOT_LABEL=phase-2`, phone/tablet as touch devices); interactive checks of dropdown, search, collapse, menu and tabs; tsc, lint on changed files, production build all pass. |
| 3 — POS | ✅ Merged | Section 12. Phone: 2-column grid, sticky cart bar, cart bottom sheet; tablet: cart slide-over; desktop: cart column. Variant picker, payment and cash drawer on `ResponsiveDialog`; sale-complete keeps its overlay for print safety, with a CSS tick animation. Till `alert()`s → persistent toasts (same text). F1 now focuses search. **Print parity verified:** receipt and A4 invoice captured in print media before and after — pixel-identical apart from the clock-based invoice digits. Flows checked with mocked sales (no DB writes): phone add → cart → pay → done; tablet slide-over; desktop F1 + scan; wholesale cash invoice; change-shortfall → Add cash; cash drawer tabs. tsc and production build pass. |
| 4 — Operations screens | ✅ Merged | Section 13. Every list table in customers, sales, inventory, purchasing and settings becomes a card per row on phones (`table.data-table` + `data-label`). 22 hand-built modals → `ModalFrame` (bottom sheet on phones, centred on desktop, sticky header, 40 px close). `alert()` → toast (same text) and `confirm()` → `useConfirm` (same wording; destructive ones red) across these screens. Stock pools use the channel colours everywhere (Central indigo, Retail teal, Wholesale amber) as neutral chips with a coloured edge; success banners are neutral with a green edge. Small icon buttons are 36 px. Print untouched: the invoice-view and barcode overlays only restyled; receipt verified at 0,0 in print media. Screens checked at 360/768/1440 with every write blocked; sheets, confirm and toast clicked through on a phone. tsc, lint (no file worse than before) and production build pass. |
| 5 — Insight | ✅ Merged | Section 14. Dashboard and reports restyled on the channel colours; valuations stay ink and low stock shows as a dot status line. Recharts moved to `components/reports/ReportCharts.tsx` and loaded with `next/dynamic` behind fixed-height shimmer frames (no layout shift); chart colours come from the design tokens, heights are responsive, and chart animation is off for reduced motion and lite devices. KPI and report cards rise in with a CSS stagger (no count-up: it would flash on a server-rendered page). A pre-paint script sets `html[data-lite]` on low-end or Save-Data devices. Reports tabs are a 40 px segmented bar; period pickers go full width on phones; tables are cards on phones. **App-wide fix:** the original unlayered `* { border-color }` rule overrode every border-colour utility, so channel edges, `focus:border-ink` and danger borders never showed. It now sits in `@layer base`. Reports data logic verified byte-identical; dashboard queries untouched. Screens checked at 360/768/1440, plus every report tab and All time; tsc, lint (no file worse), production build pass. |
| 6 — Login and delight | ✅ Merged | Section 15. Login rebuilt: ink brand panel on desktop, brand band with an overlapping form card on phones and tablets; the hero is the client's dark logo art through `next/image` (AVIF/WebP, blur placeholder, sized per breakpoint). Labelled 44 px fields with autocomplete, show/hide password, Caps Lock hint, alert-role error, spinner. Sign-in logic, texts and placeholders unchanged. CSS-only intro (no GSAP or Lottie, 0 KB added). PWA: `app/manifest.ts` + 192/512/maskable/Apple icons; `middleware.ts` now lets `.webmanifest` through like other static files. Unsplash downloads are blocked to automation; the hero slot is one import if the client wants a photo. Checked at 360/768/1366/1440, wrong-password error, real retail and wholesale sign-in (writes blocked), manifest and icons served logged out; tsc, lint, build pass. |
| 7 — Hardening | 🟡 Built, awaiting review | Section 16. axe audit 757 → 0 issues across 78 page scans (tertiary text and wholesale tokens darkened for AA, 156 fields named, SelectField label link, underlined inline links). Keyboard pass with focus return after dialogs. Production performance measured under throttle: login LCP 1.2 s phone / 1.8 s desktop (hero to AVIF), CLS ≈ 0, slowest till tap 112 ms. Release pack in `RELEASE.md`. tsc, lint (no file worse) and production build pass. |

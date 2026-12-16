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
- **Brand red** (`brand`) is for identity only: the logo, the active marker, small highlights. **Never** use it for delete or error (that's `danger`), and never as a plain primary button.
- **Fonts:**
  - `font-sans` (IBM Plex Sans): UI text
  - `font-display` (Saira Semi Condensed): page titles, totals, KPIs
  - `font-mono` (IBM Plex Mono): SKUs and invoice/cheque numbers
  - The font files are committed in `app/fonts` (OFL licences alongside).

## The colour rule (non-negotiable)

An icon must **never** share a colour family with the background it sits on.
- Tinted chip → ink icon/text, with the colour in a dot or edge.
- Solid colour button → white icon/text.
- `Badge` and `ChannelTag` already follow this rule. Use them instead of hand-made pills.

## Components

| Need | Use | Notes |
|---|---|---|
| Button | `components/ui/Button` | `variant`: primary, secondary, ghost, danger. `size`: sm, md, lg, xl, icon, icon-sm. `asChild` to style a `<Link>`. Touch devices automatically get taller hit areas. |
| Status pill | `components/ui/Badge` | success, warning, danger, neutral. Shows a dot, or tints the badge's own icon. |
| Retail / Wholesale / Central / Main | `components/ui/ChannelTag` | Use it everywhere a channel, pool or tray is named. |
| Text field / select | `components/ui/Input` (`Input`, `Select`) | Set `aria-invalid` for error state. 16 px text on touch, so iOS doesn't zoom. |
| Modal / form popup | `components/ui/ResponsiveDialog` | Dialog on ≥768 px, swipe-down sheet on phones. Pass `footer` for the actions. `dismissible={false}` while saving. **Replaces hand-built `fixed inset-0` modals.** |
| `window.confirm()` | `useConfirm()` from `components/ui/ConfirmDialog` | `if (!(await confirm('…'))) return;`. Use `tone: 'danger'` for delete, reset or restore. Cancel is focused by default. |
| `window.alert()` | `toast` from `lib/toast` | **Keep the same message text.** Errors that block a checkout step must *also* be shown inline. |
| Loading placeholder | `Skeleton` from `components/shadcn/skeleton` | Match the shape of the real content. |
| Raw shadcn primitives | `components/shadcn/*` | Vendor code; restyle through tokens, not per-use classes. Add more with `npx shadcn@latest add <name>` (output goes to `components/shadcn`). |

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

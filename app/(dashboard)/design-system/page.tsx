'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Check,
  CircleAlert,
  PackagePlus,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChannelTag } from '@/components/ui/ChannelTag';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Input, Select } from '@/components/ui/Input';
import { ResponsiveDialog } from '@/components/ui/ResponsiveDialog';
import { Skeleton } from '@/components/shadcn/skeleton';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';

/**
 * Phase 1 component sheet ("style tile") for client approval — PLAN.md §8.
 * Renders the real production components. Not linked from navigation;
 * reachable by Admin / Manager only (route-access fallback).
 */

const SWATCHES: Array<{ group: string; items: Array<{ name: string; varName: string; hex: string; use: string; dark?: boolean }> }> = [
  {
    group: 'Neutrals',
    items: [
      { name: 'Ink', varName: '--ink', hex: '#16171A', use: 'Primary actions, totals, headings', dark: true },
      { name: 'Chrome 600', varName: '--chrome-600', hex: '#5B6370', use: 'Secondary text', dark: true },
      { name: 'Chrome 300', varName: '--chrome-300', hex: '#C9CED6', use: 'Field borders' },
      { name: 'Chrome 100', varName: '--chrome-100', hex: '#ECEEF1', use: 'Hover, selected rows' },
      { name: 'Canvas', varName: '--chrome-50', hex: '#F5F6F8', use: 'App background' },
    ],
  },
  {
    group: 'Brand',
    items: [{ name: 'Paradent red', varName: '--brand', hex: '#B0121B', use: 'Logo, active marker — never "delete"', dark: true }],
  },
  {
    group: 'Channels',
    items: [
      { name: 'Retail', varName: '--retail', hex: '#0E7C74', use: 'Retail till, tray, stock', dark: true },
      { name: 'Wholesale', varName: '--wholesale', hex: '#A2650F', use: 'Wholesale till, dealers', dark: true },
      { name: 'Central / Main', varName: '--central', hex: '#3F4A8A', use: 'Central stock, main cash', dark: true },
    ],
  },
  {
    group: 'Status',
    items: [
      { name: 'OK', varName: '--ok', hex: '#1E7F45', use: 'Paid, in stock', dark: true },
      { name: 'Warning', varName: '--warn-dot', hex: '#D48806', use: 'Low stock, partial', dark: true },
      { name: 'Danger', varName: '--danger', hex: '#C4321A', use: 'Delete, bounced, out', dark: true },
    ],
  },
];

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-1 border-b border-border pb-3 sm:flex-row sm:items-end sm:justify-between">
        <h2 className="font-display text-xl font-semibold tracking-tight text-text-primary">{title}</h2>
        {hint && <p className="text-sm text-text-secondary">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  const confirm = useConfirm();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [lastConfirm, setLastConfirm] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-6xl space-y-12 pb-16">
      {/* Intro */}
      <header className="space-y-3">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-text-secondary">
          <span className="h-3 w-1 rounded-full bg-brand" aria-hidden />
          Phase 1 · Design system
        </p>
        <h1 className="font-display text-3xl font-semibold leading-none tracking-tight text-text-primary sm:text-4xl">
          Workshop Chrome
        </h1>
        <p className="max-w-2xl text-base text-text-secondary">
          Graphite surfaces, chrome-steel neutrals and Paradent red as a signature — not a paint bucket.
          Colour carries meaning: which channel you are in, and whether something needs attention.
        </p>
      </header>

      {/* Colour */}
      <Section title="Colour" hint="All text pairs meet WCAG AA">
        <div className="space-y-6">
          {SWATCHES.map((group) => (
            <div key={group.group} className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-secondary">{group.group}</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {group.items.map((s) => (
                  <div key={s.name} className="overflow-hidden rounded-md border border-border bg-surface">
                    <div
                      className={cn('flex h-20 items-end p-2.5 font-mono text-xs', s.dark ? 'text-white' : 'text-text-primary')}
                      style={{ background: `var(${s.varName})` }}
                    >
                      {s.hex}
                    </div>
                    <div className="space-y-0.5 p-2.5">
                      <p className="text-sm font-semibold text-text-primary">{s.name}</p>
                      <p className="text-xs text-text-secondary">{s.use}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Type */}
      <Section title="Typography" hint="Self-hosted · Saira Semi Condensed · IBM Plex Sans · IBM Plex Mono">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-4 p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Display · totals & titles</p>
            <p className="font-display text-5xl font-semibold leading-none tracking-tight tabular-nums text-text-primary">
              Rs. 145,000.00
            </p>
            <p className="font-display text-2xl font-semibold tracking-tight text-text-primary">Retail Point of Sale</p>
          </Card>
          <Card className="space-y-3 p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Body · UI text</p>
            <p className="text-base text-text-primary">
              AGV K6 S Full Face Helmet — 4 variants, 9 in retail stock.
            </p>
            <p className="text-sm text-text-secondary">
              Secondary text explains, it never shouts. Minimum 13 px on desktop, 16 px inputs on phones.
            </p>
            <p className="font-mono text-sm text-text-primary">
              SKU AGV-K6S-BLK-L · INV-RET-482193 · CHQ 004512
            </p>
          </Card>
        </div>
      </Section>

      {/* Buttons */}
      <Section title="Buttons" hint="Icons inherit text colour — never the background's colour family">
        <Card className="space-y-6 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button><Check className="size-4" /> Complete sale</Button>
            <Button variant="secondary"><Printer className="size-4" /> Print receipt</Button>
            <Button variant="ghost"><RotateCcw className="size-4" /> Reset</Button>
            <Button variant="danger"><Trash2 className="size-4" /> Delete</Button>
            <Button disabled>Disabled</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm"><Plus className="size-3.5" /> Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg">Large</Button>
            <Button size="xl"><Banknote className="size-5" /> Charge Rs. 12,450.00</Button>
            <Button size="icon" variant="secondary" aria-label="Scan barcode"><ScanBarcode className="size-5" /></Button>
            <Button size="icon-sm" variant="ghost" aria-label="Remove"><X className="size-4" /></Button>
          </div>

          {/* The rule, shown */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-border p-4">
              <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-ok">
                <Check className="size-3.5" /> Do — contrasting icon
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm"><PackagePlus className="size-3.5" /> Receive stock</Button>
                <span className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border bg-surface px-3 text-xs font-semibold text-text-primary">
                  <span className="size-1.5 rounded-full bg-retail" aria-hidden /> Retail selected
                </span>
              </div>
            </div>
            <div className="rounded-md border border-dashed border-danger-soft-border p-4">
              <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-danger">
                <X className="size-3.5" /> Don&apos;t — icon in background&apos;s colour family
              </p>
              <div className="flex flex-wrap gap-2 opacity-80" aria-hidden>
                <span className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-ok-soft px-3 text-xs font-semibold text-ok">
                  <PackagePlus className="size-3.5" /> Receive stock
                </span>
                <span className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-retail-soft px-3 text-xs font-semibold text-retail">
                  <ShoppingCart className="size-3.5" /> Retail
                </span>
              </div>
            </div>
          </div>
        </Card>
      </Section>

      {/* Status + channels */}
      <Section title="Status & channels" hint="Colour + icon/dot + text — never colour alone">
        <Card className="space-y-5 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">9 left</Badge>
            <Badge variant="warning">Low stock</Badge>
            <Badge variant="danger">Out</Badge>
            <Badge variant="neutral">Helmets</Badge>
            <Badge variant="success"><Check className="size-3" /> Paid</Badge>
            <Badge variant="danger"><CircleAlert className="size-3" /> Bounced</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ChannelTag channel="RETAIL" />
            <ChannelTag channel="WHOLESALE" />
            <ChannelTag channel="CENTRAL" />
            <ChannelTag channel="MAIN" />
            <ChannelTag channel="RETAIL" size="md" label="Retail POS" />
            <ChannelTag channel="WHOLESALE" size="md" label="Wholesale POS" />
          </div>
        </Card>
      </Section>

      {/* Forms */}
      <Section title="Fields" hint="16 px text on touch devices — no iOS zoom on focus">
        <Card className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-text-primary">Search product</span>
            <span className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-tertiary" />
              <Input aria-label="Search product" placeholder="Scan barcode or type SKU" className="pl-9" />
            </span>
          </label>
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-text-primary">Stock pool</span>
            <Select aria-label="Stock pool" defaultValue="RETAIL">
              <option value="CENTRAL">Central</option>
              <option value="RETAIL">Retail</option>
              <option value="WHOLESALE">Wholesale</option>
            </Select>
          </label>
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-text-primary">Cheque number</span>
            <Input aria-invalid defaultValue="00A" />
            <span className="flex items-center gap-1 text-xs font-medium text-danger">
              <CircleAlert className="size-3.5" /> Cheque number is required for cheque payments
            </span>
          </label>
        </Card>
      </Section>

      {/* Feedback */}
      <Section title="Feedback" hint="Replaces alert() and confirm() — same wording, better on phones">
        <Card className="space-y-5 p-5">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => toast.success('Sale saved', 'Invoice INV-RET-482193')}>
              Success toast
            </Button>
            <Button variant="secondary" size="sm" onClick={() => toast.error('Could not save sale to the ledger. Please try again.')}>
              Error toast
            </Button>
            <Button variant="secondary" size="sm" onClick={() => toast.warning('28 selling pool lines low or out of stock')}>
              Warning toast
            </Button>
            <Button variant="secondary" size="sm" onClick={() => toast.info('Cash drawer synced')}>
              Info toast
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => setLastConfirm((await confirm('Apply this promo code to the order?')) ? 'Confirmed' : 'Cancelled')}
            >
              Confirm (default)
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () =>
                setLastConfirm(
                  (await confirm({
                    title: 'Reset Main Cash?',
                    description: 'The balance returns to the new opening float. This is recorded in the cash log.',
                    confirmLabel: 'Reset Main Cash',
                    tone: 'danger',
                  }))
                    ? 'Confirmed'
                    : 'Cancelled'
                )
              }
            >
              Confirm (danger)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDialogOpen(true)}>
              Responsive dialog / sheet <ArrowRight className="size-3.5" />
            </Button>
            {lastConfirm && <span className="text-sm text-text-secondary">Result: {lastConfirm}</span>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Loading skeleton example">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2 rounded-md border border-border p-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-8 w-full" />
              </div>
            ))}
          </div>
        </Card>
      </Section>

      {/* Direction preview */}
      <Section title="Direction preview" hint="How the POS will read in Phase 3 (illustrative)">
        <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { name: 'AGV K6 S Full Face', cat: 'Helmets', stock: 9, price: '48,500.00' },
              { name: 'Alpinestars GP Pro', cat: 'Gloves', stock: 3, price: '12,900.00' },
              { name: 'Rev’It Eclipse 2', cat: 'Jackets', stock: 0, price: '36,750.00' },
            ].map((p) => (
              <button
                key={p.name}
                type="button"
                disabled={p.stock === 0}
                className="group flex flex-col gap-3 rounded-md border border-border bg-surface p-3 text-left transition-[border-color,transform] duration-150 hover:border-chrome-400 active:translate-y-px disabled:opacity-60"
              >
                <div className="flex aspect-4/3 items-center justify-center rounded-sm bg-canvas">
                  <ShoppingCart className="size-6 text-chrome-400" aria-hidden />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-text-primary">{p.name}</p>
                  <p className="text-xs text-text-secondary">{p.cat}</p>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2">
                  <span className="font-display text-base font-semibold tabular-nums text-text-primary">Rs. {p.price}</span>
                  <Badge variant={p.stock === 0 ? 'danger' : p.stock <= 5 ? 'warning' : 'success'}>
                    {p.stock === 0 ? 'Out' : `${p.stock} left`}
                  </Badge>
                </div>
              </button>
            ))}
          </div>
          <Card className="flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <ChannelTag channel="RETAIL" label="Retail POS" />
              <span className="text-xs text-text-secondary">2 items</span>
            </div>
            <div className="space-y-1 px-4 py-3 text-sm">
              <div className="flex justify-between text-text-secondary"><span>Subtotal</span><span className="tabular-nums">Rs. 61,400.00</span></div>
              <div className="flex justify-between text-text-secondary"><span>Promo PARADENT10</span><span className="tabular-nums">−Rs. 6,140.00</span></div>
            </div>
            <div className="mt-auto space-y-3 border-t border-border px-4 py-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-text-secondary">Total</span>
                <span className="font-display text-3xl font-semibold tabular-nums text-text-primary">Rs. 55,260.00</span>
              </div>
              <Button size="xl" className="w-full"><Banknote className="size-5" /> Checkout</Button>
            </div>
          </Card>
        </div>
      </Section>

      <ResponsiveDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Receive stock"
        description="Desktop shows a dialog. On a phone this is a bottom sheet you can swipe down."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                setDialogOpen(false);
                toast.success('Example only — nothing was saved');
              }}
            >
              <PackagePlus className="size-4" /> Receive
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <ChannelTag channel="CENTRAL" />
            <span className="font-mono text-sm text-text-secondary">AGV-K6S-BLK-L</span>
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-text-primary">Quantity</span>
            <Input type="number" inputMode="numeric" defaultValue={10} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-text-primary">Unit cost (Rs.)</span>
            <Input type="number" inputMode="decimal" defaultValue={32200} />
          </label>
        </div>
      </ResponsiveDialog>
    </div>
  );
}

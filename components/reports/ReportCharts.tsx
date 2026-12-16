'use client';

/**
 * Recharts blocks for the Reports screen. Loaded with next/dynamic (ssr: false)
 * from ReportsDashboard so the page shell, filters and KPIs never wait for the
 * chart library (PLAN.md §14.2). Data shapes and figures are unchanged; only
 * colours (design tokens) and sizing are presentation.
 */
import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { formatCurrency } from '@/lib/pricing-engine';
import { shouldUseRichMotion } from '@/lib/motion';

// Client-only module (ssr: false): decide once whether charts draw themselves in.
const ANIMATE = shouldUseRichMotion();

/** Channel and money colours come from the approved tokens (app/globals.css). */
export const CHART = {
  retail: 'var(--retail)',
  wholesale: 'var(--wholesale)',
  central: 'var(--central)',
  ink: 'var(--ink)',
  cogs: 'var(--danger)',
  profit: 'var(--ok)',
  neutral: 'var(--chrome-400)',
  muted: 'var(--chrome-300)',
  grid: 'var(--chrome-200)',
  axis: 'var(--chrome-500)',
};

const AXIS_TICK = { fontSize: 10, fill: CHART.axis };
const GRID = { strokeDasharray: '3 3', stroke: CHART.grid };
const TOOLTIP_STYLE = {
  contentStyle: {
    background: 'var(--color-surface, #fff)',
    border: '1px solid var(--chrome-200)',
    borderRadius: 8,
    fontSize: 12,
    boxShadow: '0 8px 24px -12px rgb(22 23 26 / 0.25)',
  },
  labelStyle: { color: 'var(--chrome-600)', fontWeight: 500 },
  cursor: { fill: 'var(--chrome-100)' },
};
const LEGEND_STYLE = { fontSize: 12, color: 'var(--chrome-600)' };

/** Light series fills take ink text; every other fill is dark enough for white. */
const LIGHT_FILLS = new Set<string>([CHART.muted, CHART.neutral]);

/**
 * Legend as labels filled with their series colour (no swatch dot before the word).
 * Text is white on dark fills and ink on light ones, never the fill's own colour family.
 */
function LegendLabels({ items }: { items: Array<{ value: string; color?: string }> }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap justify-center gap-1.5 pt-2">
      {items.map((item) => (
        <li
          key={item.value}
          className="rounded-sm px-2 py-0.5 text-2xs font-semibold"
          style={{
            background: item.color,
            color: item.color && LIGHT_FILLS.has(item.color) ? 'var(--ink)' : '#fff',
          }}
        >
          {item.value}
        </li>
      ))}
    </ul>
  );
}

const legend = (
  <Legend
    wrapperStyle={LEGEND_STYLE}
    content={({ payload }) => (
      <LegendLabels items={(payload ?? []).map((p) => ({ value: String(p.value), color: p.color }))} />
    )}
  />
);

/** Compact axis label that stays readable for small and negative values. */
function compactAmount(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `${(value / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return String(Math.round(value));
}

const money = (value: unknown) => formatCurrency(Number(value ?? 0));

export function TrendChart({
  data,
}: {
  data: Array<{ date: string; label: string; retail: number; wholesale: number; total: number }>;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid {...GRID} vertical={false} />
        <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" tickLine={false} axisLine={{ stroke: CHART.grid }} />
        <YAxis tick={AXIS_TICK} tickFormatter={(v) => compactAmount(Number(v))} tickLine={false} axisLine={false} width={44} />
        <Tooltip
          {...TOOLTIP_STYLE}
          cursor={{ stroke: CHART.muted }}
          formatter={money}
          labelFormatter={(_, payload) => {
            const row = payload?.[0]?.payload as { date?: string } | undefined;
            return row?.date ?? '';
          }}
        />
        {legend}
        <Line isAnimationActive={ANIMATE} type="monotone" dataKey="retail" name="Retail" stroke={CHART.retail} strokeWidth={2.25} dot={false} activeDot={{ r: 4 }} />
        <Line isAnimationActive={ANIMATE} type="monotone" dataKey="wholesale" name="Wholesale" stroke={CHART.wholesale} strokeWidth={2.25} dot={false} activeDot={{ r: 4 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function ChannelMixChart({ data }: { data: Array<{ name: string; value: number }> }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie isAnimationActive={ANIMATE} data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius="58%" outerRadius="84%" paddingAngle={2} stroke="var(--color-surface, #fff)">
          {data.map((_, i) => (
            <Cell key={i} fill={i === 0 ? CHART.retail : CHART.wholesale} />
          ))}
        </Pie>
        <Tooltip {...TOOLTIP_STYLE} formatter={money} />
        {legend}
      </PieChart>
    </ResponsiveContainer>
  );
}

export function PaymentsChart({ data }: { data: Array<{ method: string; amount: number; share: number }> }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: 16 }}>
        <CartesianGrid {...GRID} horizontal={false} />
        <XAxis type="number" tick={AXIS_TICK} tickFormatter={(v) => compactAmount(Number(v))} tickLine={false} axisLine={false} />
        <YAxis type="category" dataKey="method" width={96} tick={AXIS_TICK} tickLine={false} axisLine={false} />
        <Tooltip
          cursor={TOOLTIP_STYLE.cursor}
          content={({ active, payload }) => {
            const row = payload?.[0]?.payload as { share?: number } | undefined;
            return active && payload?.[0] ? (
              <div className="bg-surface border border-border rounded-md px-2.5 py-1.5 text-xs shadow-float">
                <span className="tabular-nums font-medium">{formatCurrency(payload[0].value as number)}</span>
                <span className="text-text-tertiary"> · {(row?.share ?? 0).toFixed(1)}%</span>
              </div>
            ) : null;
          }}
        />
        <Bar isAnimationActive={ANIMATE} dataKey="amount" fill={CHART.ink} radius={[0, 4, 4, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CategoryChart({ data }: { data: Array<{ name: string; revenue: number; units: number }> }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ left: -8, right: 4 }}>
        <CartesianGrid {...GRID} vertical={false} />
        <XAxis dataKey="name" tick={{ ...AXIS_TICK, fontSize: 9 }} interval={0} angle={-25} textAnchor="end" height={56} tickLine={false} axisLine={{ stroke: CHART.grid }} />
        <YAxis tick={AXIS_TICK} tickFormatter={(v) => compactAmount(Number(v))} tickLine={false} axisLine={false} width={44} />
        <Tooltip {...TOOLTIP_STYLE} formatter={money} />
        <Bar isAnimationActive={ANIMATE} dataKey="revenue" fill={CHART.ink} radius={[4, 4, 0, 0]} maxBarSize={40} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function MarginChart({
  data,
}: {
  data: Array<{ channel: string; revenue: number; cogs: number; profit: number }>;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ left: -8, right: 4 }}>
        <CartesianGrid {...GRID} vertical={false} />
        <XAxis dataKey="channel" tick={{ ...AXIS_TICK, fontSize: 11 }} tickLine={false} axisLine={{ stroke: CHART.grid }} />
        <YAxis tick={AXIS_TICK} tickFormatter={(v) => compactAmount(Number(v))} tickLine={false} axisLine={false} width={44} />
        <Tooltip {...TOOLTIP_STYLE} formatter={money} />
        {legend}
        <Bar isAnimationActive={ANIMATE} dataKey="revenue" name="Revenue" fill={CHART.ink} radius={[4, 4, 0, 0]} maxBarSize={44} />
        <Bar isAnimationActive={ANIMATE} dataKey="cogs" name="COGS" fill={CHART.cogs} radius={[4, 4, 0, 0]} maxBarSize={44} />
        <Bar isAnimationActive={ANIMATE} dataKey="profit" name="Gross profit" fill={CHART.profit} radius={[4, 4, 0, 0]} maxBarSize={44} />
      </BarChart>
    </ResponsiveContainer>
  );
}

const POOL_FILL: Record<string, string> = {
  Central: CHART.central,
  Retail: CHART.retail,
  Wholesale: CHART.wholesale,
  Materials: CHART.neutral,
};

export function InventoryUnitsChart({ data }: { data: Array<{ pool: string; units: number }> }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ left: -8, right: 4 }}>
        <CartesianGrid {...GRID} vertical={false} />
        <XAxis dataKey="pool" tick={{ ...AXIS_TICK, fontSize: 11 }} tickLine={false} axisLine={{ stroke: CHART.grid }} />
        <YAxis tick={AXIS_TICK} allowDecimals={false} tickLine={false} axisLine={false} width={44} />
        <Tooltip {...TOOLTIP_STYLE} />
        <Bar isAnimationActive={ANIMATE} dataKey="units" radius={[4, 4, 0, 0]} maxBarSize={56}>
          {data.map((d) => (
            <Cell key={d.pool} fill={POOL_FILL[d.pool] ?? CHART.neutral} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function InventoryValueChart({ data }: { data: Array<{ pool: string; value: number }> }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ left: -8, right: 4 }}>
        <CartesianGrid {...GRID} vertical={false} />
        <XAxis dataKey="pool" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
        <YAxis tick={AXIS_TICK} tickFormatter={(v) => compactAmount(Number(v))} tickLine={false} axisLine={false} width={44} />
        <Tooltip {...TOOLTIP_STYLE} formatter={money} />
        <Bar isAnimationActive={ANIMATE} dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={56}>
          {data.map((d) => (
            <Cell key={d.pool} fill={POOL_FILL[d.pool] ?? CHART.neutral} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DealerBalanceChart({
  data,
}: {
  data: Array<{ name: string; balance: number; limit: number }>;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ left: -8, right: 4 }}>
        <CartesianGrid {...GRID} vertical={false} />
        <XAxis dataKey="name" tick={{ ...AXIS_TICK, fontSize: 9 }} interval={0} angle={-20} textAnchor="end" height={64} tickLine={false} axisLine={{ stroke: CHART.grid }} />
        <YAxis tick={AXIS_TICK} tickFormatter={(v) => compactAmount(Number(v))} tickLine={false} axisLine={false} width={44} />
        <Tooltip {...TOOLTIP_STYLE} formatter={money} />
        {legend}
        <Bar isAnimationActive={ANIMATE} dataKey="balance" name="Outstanding" fill={CHART.wholesale} radius={[4, 4, 0, 0]} maxBarSize={40} />
        <Bar isAnimationActive={ANIMATE} dataKey="limit" name="Credit limit" fill={CHART.muted} radius={[4, 4, 0, 0]} maxBarSize={40} />
      </BarChart>
    </ResponsiveContainer>
  );
}

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import type { ReactNode } from 'react';

const AXIS = { stroke: 'transparent', tick: { fill: '#6b746e', fontSize: 11 }, tickLine: false } as const;
const LIME = '#B5F36B';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

interface TipProps {
  active?: boolean;
  label?: string | number;
  payload?: readonly { value?: unknown; name?: unknown; color?: string; dataKey?: unknown }[];
}

function makeTip(unit: string, fmt?: (v: number) => string) {
  return function Tip({ active, payload, label }: TipProps) {
    if (!active || !payload?.length) return null;
    return (
      <div className="rounded-xl border border-line bg-card-2/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
        <p className="mb-0.5 text-faint">{label}</p>
        {payload.map((p, i) => (
          <p key={i} className="tabular flex items-center gap-1.5 font-semibold text-ink">
            {payload.length > 1 && <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />}
            {payload.length > 1 && <span className="font-normal text-mute">{String(p.name)}</span>}
            {typeof p.value === 'number' ? (fmt ? fmt(p.value) : p.value.toLocaleString(undefined, { maximumFractionDigits: 1 })) : String(p.value)}
            {unit && <span className="font-normal text-mute"> {unit}</span>}
          </p>
        ))}
      </div>
    );
  };
}

export function TrendChart({ data, x, y, unit = '', height = 180, domain, fmt, name }: {
  data: Row[]; x: string; y: string; unit?: string; height?: number;
  domain?: [number | string, number | string]; fmt?: (v: number) => string; name?: string;
}) {
  const id = `g-${y}`;
  return (
    <div style={{ height }} role="img" aria-label={`${name ?? y} trend chart`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={LIME} stopOpacity={0.28} />
              <stop offset="100%" stopColor={LIME} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#262c28" strokeDasharray="0" strokeOpacity={0.6} />
          <XAxis dataKey={x} {...AXIS} minTickGap={24} />
          <YAxis {...AXIS} domain={domain ?? ['auto', 'auto']} width={44} tickFormatter={(v: number) => (fmt ? fmt(v) : String(Math.round(v * 10) / 10))} />
          <Tooltip content={makeTip(unit, fmt)} cursor={{ stroke: '#9aa39d', strokeWidth: 1, strokeDasharray: '3 3' }} />
          <Area
            type="monotone" dataKey={y} name={name ?? y} stroke={LIME} strokeWidth={2} fill={`url(#${id})`}
            dot={data.length < 16 ? { r: 3, fill: LIME, stroke: '#161a18', strokeWidth: 2 } : false}
            activeDot={{ r: 5, fill: LIME, stroke: '#161a18', strokeWidth: 2 }}
            connectNulls isAnimationActive animationDuration={700}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarsChart({ data, x, y, unit = '', height = 170, highlightLast = true, name, fmt }: {
  data: Row[]; x: string; y: string; unit?: string; height?: number; highlightLast?: boolean; name?: string; fmt?: (v: number) => string;
}) {
  return (
    <div style={{ height }} role="img" aria-label={`${name ?? y} bar chart`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -18, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="#262c28" strokeOpacity={0.6} />
          <XAxis dataKey={x} {...AXIS} minTickGap={8} />
          <YAxis {...AXIS} width={44} allowDecimals={false} tickFormatter={(v: number) => (fmt ? fmt(v) : v >= 10000 ? `${Math.round(v / 1000)}k` : String(v))} />
          <Tooltip content={makeTip(unit, fmt)} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Bar dataKey={y} name={name ?? y} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive animationDuration={600}>
            {data.map((_, i) => (
              <Cell key={i} fill={LIME} fillOpacity={highlightLast && i !== data.length - 1 ? 0.45 : 1} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Stacked bars for macro split (validated categorical palette: s1/s2/s3) */
export const MACRO_COLORS = { protein: '#72A336', carbs: '#3F8FDB', fat: '#CF7638' } as const;

export function MacroBars({ data, x, height = 180 }: { data: Row[]; x: string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label="Macronutrient grams per day">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -18, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="#262c28" strokeOpacity={0.6} />
          <XAxis dataKey={x} {...AXIS} />
          <YAxis {...AXIS} width={44} />
          <Tooltip content={makeTip('g')} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Bar dataKey="protein" name="Protein" stackId="m" fill={MACRO_COLORS.protein} stroke="#161a18" strokeWidth={2} maxBarSize={28} />
          <Bar dataKey="carbs" name="Carbs" stackId="m" fill={MACRO_COLORS.carbs} stroke="#161a18" strokeWidth={2} maxBarSize={28} />
          <Bar dataKey="fat" name="Fat" stackId="m" fill={MACRO_COLORS.fat} stroke="#161a18" strokeWidth={2} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5 text-xs text-mute">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function ChartEmpty({ children }: { children: ReactNode }) {
  return <div className="grid h-36 place-items-center rounded-2xl bg-card-2/40 px-6 text-center text-sm text-faint">{children}</div>;
}

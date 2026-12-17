import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, X, type LucideIcon } from 'lucide-react';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      className={cx(
        'block w-full rounded-3xl border border-line/60 bg-card p-4 text-left',
        onClick && 'transition active:scale-[0.985] active:bg-card-2',
        className,
      )}
    >
      {children}
    </Comp>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({
  variant = 'primary', icon: Icon, children, className, size = 'md', ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: LucideIcon; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100',
        size === 'sm' && 'h-9 px-3 text-sm',
        size === 'md' && 'h-11 px-4 text-[15px]',
        size === 'lg' && 'h-14 px-6 text-base',
        variant === 'primary' && 'bg-lime text-bg shadow-[0_8px_30px_-10px_rgba(181,243,107,0.6)]',
        variant === 'secondary' && 'bg-card-2 text-ink border border-line',
        variant === 'ghost' && 'text-mute hover:text-ink',
        variant === 'danger' && 'bg-rose/15 text-rose border border-rose/30',
        className,
      )}
    >
      {Icon && <Icon size={size === 'sm' ? 16 : 18} strokeWidth={2.4} />}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      {...rest}
      className={cx('grid h-10 w-10 place-items-center rounded-full bg-card-2 text-ink transition active:scale-90 disabled:opacity-40', className)}
    >
      <Icon size={19} />
    </button>
  );
}

export function PageHeader({ title, subtitle, back, action }: { title: string; subtitle?: string; back?: boolean; action?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="pt-safe sticky top-0 z-20 -mx-4 mb-2 bg-bg/95 px-4 pb-3 backdrop-blur-xl">
      <div className="flex min-h-11 items-center gap-3">
        {back && <IconButton icon={ChevronLeft} label="Back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} />}
        <div className="min-w-0 flex-1">
          {subtitle && <p className="text-xs font-medium uppercase tracking-[0.14em] text-faint">{subtitle}</p>}
          <h1 className="truncate font-display text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
        </div>
        {action}
      </div>
    </header>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx('pb-nav mx-auto max-w-xl animate-fade-up px-4', className)}>{children}</main>;
}

export function Section({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('mt-6', className)}>
      {(title || action) && (
        <div className="mb-2.5 flex items-center justify-between px-1">
          {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, unit, sub, accent }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xs font-medium text-mute">{label}</p>
      <p className={cx('tabular mt-0.5 truncate font-display text-2xl font-bold tracking-tight', accent ? 'text-lime' : 'text-ink')}>
        {value}
        {unit && <span className="ml-1 text-sm font-medium text-mute">{unit}</span>}
      </p>
      {sub && <p className="truncate text-xs text-faint">{sub}</p>}
    </div>
  );
}

export function Ring({ value, max, size = 120, stroke = 10, color = 'var(--color-lime)', children }: {
  value: number; max: number; size?: number; stroke?: number; color?: string; children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-card-2)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Bar({ value, max, color = 'bg-lime', className }: { value: number; max: number; color?: string; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={cx('h-2 overflow-hidden rounded-full bg-card-2', className)}>
      <div className={cx('h-full rounded-full transition-all duration-700', color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Empty({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-line px-6 py-10 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-lime/10 text-lime"><Icon size={22} /></div>
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-mute">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-3xl bg-card', className)} />;
}

export function LoadingPage() {
  return (
    <Page>
      <div className="pt-safe" />
      <Skeleton className="mt-4 h-9 w-40" />
      <Skeleton className="mt-6 h-40" />
      <Skeleton className="mt-4 h-24" />
      <Skeleton className="mt-4 h-24" />
    </Page>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);
  if (!open) return null;
  // Portal to <body> so page animations (which create stacking contexts) can't trap the sheet under the nav bar
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="pb-safe relative max-h-[92dvh] w-full max-w-xl animate-sheet overflow-y-auto rounded-t-[28px] border-t border-line bg-surface">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-surface/95 px-5 pb-2 pt-3 backdrop-blur">
          <div className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-line" />
          <h3 className="pt-2 text-lg font-bold">{title}</h3>
          <IconButton icon={X} label="Close" onClick={onClose} className="mt-2 h-8 w-8" />
        </div>
        <div className="px-5 pb-6 pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string;
}) {
  return (
    <div className={cx('no-scrollbar flex gap-1 overflow-x-auto rounded-2xl bg-card p-1', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-9 flex-1 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition',
            value === o.value ? 'bg-card-2 text-ink shadow' : 'text-mute',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        'h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium transition active:scale-95',
        active ? 'border-lime bg-lime text-bg' : 'border-line bg-card text-mute',
      )}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
    </label>
  );
}

/** Numeric input that keeps a string while typing (allows "", "7.", etc.) */
export function NumInput({ value, onChange, placeholder, step = 'any', min = 0, className, ariaLabel }: {
  value: number | undefined | ''; onChange: (v: number | undefined) => void; placeholder?: string; step?: string; min?: number; className?: string; ariaLabel?: string;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={ariaLabel}
      step={step}
      min={min}
      className={cx('field tabular', className)}
      placeholder={placeholder}
      value={value === undefined ? '' : value}
      onChange={(e) => {
        const raw = e.target.value.replace(',', '.');
        if (raw === '') return onChange(undefined);
        const n = Number(raw);
        if (!Number.isNaN(n)) onChange(n);
      }}
    />
  );
}

export function Badge({ children, tone = 'lime' }: { children: ReactNode; tone?: 'lime' | 'sky' | 'amber' | 'rose' | 'mute' }) {
  const tones = {
    lime: 'bg-lime/12 text-lime', sky: 'bg-sky/12 text-sky', amber: 'bg-amber/12 text-amber',
    rose: 'bg-rose/12 text-rose', mute: 'bg-card-2 text-mute',
  };
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', tones[tone])}>{children}</span>;
}

export function EstimateNote({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-[11px] leading-snug text-faint">{children}</p>;
}

export function Rating({ value, onChange, labels }: { value: number; onChange: (v: number) => void; labels: [string, string] }) {
  return (
    <div>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-label={`${n} of 5`}
            className={cx('h-11 flex-1 rounded-xl border text-sm font-bold transition', value === n ? 'border-lime bg-lime text-bg' : 'border-line bg-card-2 text-mute')}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-faint"><span>{labels[0]}</span><span>{labels[1]}</span></div>
    </div>
  );
}

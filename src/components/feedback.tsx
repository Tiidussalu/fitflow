import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, Trophy } from 'lucide-react';
import { Button, cx } from './ui';

type ToastKind = 'success' | 'error' | 'info' | 'pr';
interface Toast { id: number; kind: ToastKind; text: string }
interface ConfirmOpts { title: string; text?: string; confirm?: string; danger?: boolean }

interface Ctx {
  toast: (text: string, kind?: ToastKind) => void;
  confirm: (o: ConfirmOpts) => Promise<boolean>;
}
const FeedbackCtx = createContext<Ctx | null>(null);

export function useFeedback() {
  const c = useContext(FeedbackCtx);
  if (!c) throw new Error('FeedbackProvider missing');
  return c;
}

/** Run an async action and toast on failure. Returns true on success. */
export function useSafeAction() {
  const { toast } = useFeedback();
  return useCallback(async (fn: () => Promise<unknown>, success?: string) => {
    try {
      await fn();
      if (success) toast(success, 'success');
      return true;
    } catch (err) {
      console.error(err);
      const msg = err instanceof Error ? err.message : String(err);
      toast(/quota/i.test(msg) ? 'Storage is full — export a backup and delete old photos.' : `Something went wrong: ${msg}`, 'error');
      return false;
    }
  }, [toast]);
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const idRef = useRef(0);

  const toast = useCallback((text: string, kind: ToastKind = 'info') => {
    const id = ++idRef.current;
    setToasts((t) => [...t.slice(-2), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'pr' ? 5000 : 3200);
  }, []);

  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setDialog({ ...o, resolve })), []);
  const close = (v: boolean) => { dialog?.resolve(v); setDialog(null); };

  const icons = { success: CheckCircle2, error: AlertTriangle, info: Info, pr: Trophy };

  return (
    <FeedbackCtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex flex-col items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),12px)]">
        {toasts.map((t) => {
          const Icon = icons[t.kind];
          return (
            <div
              key={t.id}
              role="status"
              className={cx(
                'pointer-events-auto flex w-full max-w-md animate-pop items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur-xl',
                t.kind === 'error' ? 'border-rose/40 bg-[#2a1416]/95 text-rose' : t.kind === 'pr' ? 'border-lime/50 bg-[#1a2410]/95 text-lime' : 'border-line bg-card-2/95 text-ink',
              )}
            >
              <Icon size={18} className={t.kind === 'success' ? 'text-lime' : undefined} />
              <span>{t.text}</span>
            </div>
          );
        })}
      </div>
      {dialog && (
        <div className="fixed inset-0 z-[80] grid place-items-center p-6" role="alertdialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => close(false)} />
          <div className="relative w-full max-w-sm animate-pop rounded-3xl border border-line bg-surface p-5">
            <h3 className="text-lg font-bold">{dialog.title}</h3>
            {dialog.text && <p className="mt-2 text-sm text-mute">{dialog.text}</p>}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => close(false)}>Cancel</Button>
              <Button variant={dialog.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{dialog.confirm ?? 'Confirm'}</Button>
            </div>
          </div>
        </div>
      )}
    </FeedbackCtx.Provider>
  );
}

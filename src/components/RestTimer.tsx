import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Minus, Plus, Timer, X } from 'lucide-react';
import { useSettings } from '../db/kv';
import { fmtDuration } from '../lib/date';

interface RestCtx {
  start: (seconds?: number) => void;
  stop: () => void;
  running: boolean;
}
const Ctx = createContext<RestCtx | null>(null);
export const useRestTimer = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('RestTimerProvider missing');
  return c;
};

const STORAGE_KEY = 'fitflow.restEnd';

let audioCtx: AudioContext | null = null;
/** iOS only allows audio after a user gesture, so we create/resume the context on start(). */
function primeAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    audioCtx ??= new AC();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch { /* audio unavailable */ }
}
function beep() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [0, 0.22, 0.44].forEach((d, i) => {
    const o = audioCtx!.createOscillator();
    const g = audioCtx!.createGain();
    o.frequency.value = i === 2 ? 1320 : 880;
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
    o.connect(g).connect(audioCtx!.destination);
    o.start(t0 + d);
    o.stop(t0 + d + 0.2);
  });
}

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const settings = useSettings();
  // End timestamp (ms). Persisted so the timer survives app switching / reloads.
  const [end, setEnd] = useState<number | null>(() => {
    try {
      const v = Number(localStorage.getItem(STORAGE_KEY));
      return v > Date.now() ? v : null;
    } catch { return null; }
  });
  const [total, setTotal] = useState(90);
  const [now, setNow] = useState(Date.now());
  const firedRef = useRef(false);

  useEffect(() => {
    try {
      if (end) localStorage.setItem(STORAGE_KEY, String(end));
      else localStorage.removeItem(STORAGE_KEY);
    } catch { /* storage unavailable */ }
  }, [end]);

  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [end]);

  const remaining = end ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;

  useEffect(() => {
    if (end && remaining === 0 && !firedRef.current) {
      firedRef.current = true;
      if (settings?.sound !== false) beep();
      navigator.vibrate?.([200, 100, 200]);
      const t = setTimeout(() => setEnd(null), 2500);
      return () => clearTimeout(t);
    }
  }, [remaining, end, settings?.sound]);

  const start = useCallback((seconds?: number) => {
    primeAudio();
    const s = seconds ?? settings?.restSeconds ?? 90;
    firedRef.current = false;
    setTotal(s);
    setNow(Date.now());
    setEnd(Date.now() + s * 1000);
  }, [settings?.restSeconds]);
  const stop = useCallback(() => setEnd(null), []);
  const adjust = (d: number) => {
    if (!end) return;
    firedRef.current = false;
    const next = Math.max(Date.now() + 1000, end + d * 1000);
    setTotal((t) => Math.max(5, t + d));
    setEnd(next);
  };

  const pct = total > 0 ? remaining / total : 0;

  return (
    <Ctx.Provider value={{ start, stop, running: !!end }}>
      {children}
      {end && (
        <div className="fixed inset-x-0 z-40 flex justify-center px-4" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}>
          <div className="relative flex w-full max-w-md animate-pop items-center gap-3 overflow-hidden rounded-2xl border border-lime/30 bg-card-2/95 px-3 py-2.5 shadow-2xl backdrop-blur-xl">
            <div className="absolute inset-y-0 left-0 bg-lime/10 transition-[width] duration-300" style={{ width: `${pct * 100}%` }} />
            <Timer size={20} className="relative text-lime" />
            <div className="relative flex-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-mute">{remaining === 0 ? 'Rest over — go!' : 'Rest'}</p>
              <p className="tabular font-display text-2xl font-bold leading-none">{fmtDuration(remaining)}</p>
            </div>
            <button className="relative grid h-9 w-9 place-items-center rounded-full bg-card" onClick={() => adjust(-15)} aria-label="Subtract 15 seconds"><Minus size={16} /></button>
            <button className="relative grid h-9 w-9 place-items-center rounded-full bg-card" onClick={() => adjust(15)} aria-label="Add 15 seconds"><Plus size={16} /></button>
            <button className="relative grid h-9 w-9 place-items-center rounded-full bg-card" onClick={stop} aria-label="Stop rest timer"><X size={16} /></button>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

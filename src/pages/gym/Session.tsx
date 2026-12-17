import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, Check, Dumbbell, Info, Lightbulb, Plus, Timer, Trash2, X } from 'lucide-react';
import { db } from '../../db/db';
import { getKV } from '../../db/kv';
import type { ActiveSession, Workout } from '../../db/types';
import { useFeedback, useSafeAction } from '../../components/feedback';
import { ExercisePickerSheet } from '../../components/ExercisePicker';
import { useRestTimer } from '../../components/RestTimer';
import { Button, Card, Empty, IconButton, LoadingPage, Page, cx } from '../../components/ui';
import { fmtDuration } from '../../lib/date';
import { exerciseName } from '../../lib/exercises';
import { doneSets } from '../../lib/fitness';
import { discardSession, finishSession, saveSessionDraft, startSession } from '../../lib/session';
import { overloadAdvice } from '../../coach/engine';

export default function Session() {
  const nav = useNavigate();
  const { confirm, toast } = useFeedback();
  const run = useSafeAction();
  const rest = useRestTimer();
  const [s, setS] = useState<ActiveSession | null>(null);
  const [history, setHistory] = useState<Workout[]>([]);
  const [picker, setPicker] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [saving, setSaving] = useState(false);
  const loaded = useRef(false);

  // Load (or create) the active session once
  useEffect(() => {
    (async () => {
      const existing = await getKV<ActiveSession>('activeSession');
      setS(existing ?? (await startSession()));
      setHistory(await db.workouts.toArray());
      loaded.current = true;
    })().catch((e) => toast(String(e), 'error'));
  }, [toast]);

  // Write-through persistence: survives reloads, app switching and crashes
  useEffect(() => {
    if (s && loaded.current) void saveSessionDraft(s).catch(() => toast('Could not save workout draft', 'error'));
  }, [s, toast]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const prevByExercise = useMemo(() => {
    const m = new Map<string, { weight: number; reps: number }[]>();
    [...history].sort((a, b) => b.date.localeCompare(a.date)).forEach((w) => w.exercises.forEach((e) => {
      if (!m.has(e.exerciseId)) m.set(e.exerciseId, doneSets(e.sets));
    }));
    return m;
  }, [history]);

  if (!s) return <LoadingPage />;

  const update = (fn: (draft: ActiveSession) => void) => setS((cur) => {
    if (!cur) return cur;
    const next: ActiveSession = structuredClone(cur);
    fn(next);
    return next;
  });

  const totalDone = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);
  const volume = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).reduce((b, x) => b + x.weight * x.reps, 0), 0);

  const finish = async () => {
    if (totalDone === 0) {
      const ok = await confirm({ title: 'No completed sets', text: 'Tick at least one set to save this workout. Discard it instead?', confirm: 'Discard', danger: true });
      if (ok) { await discardSession(); nav('/gym'); }
      return;
    }
    const unfinished = s.exercises.reduce((a, e) => a + e.sets.filter((x) => !x.done).length, 0);
    if (unfinished > 0) {
      const ok = await confirm({ title: 'Finish workout?', text: `${unfinished} unticked set(s) will not be saved.`, confirm: 'Finish' });
      if (!ok) return;
    }
    setSaving(true);
    rest.stop();
    let result: Awaited<ReturnType<typeof finishSession>> | undefined;
    const ok = await run(async () => { result = await finishSession(s); });
    setSaving(false);
    if (!ok || !result) return;
    if (result.prs.length) {
      toast(`🏆 New PR${result.prs.length > 1 ? 's' : ''}: ${result.prs.map((p) => `${exerciseName(p.exerciseId)} ${p.value} kg${p.kind === 'e1rm' ? ' e1RM' : ''}`).join(', ')}`, 'pr');
    } else toast('Workout saved', 'success');
    nav(`/gym/workout/${result.id}`, { replace: true });
  };

  const cancel = async () => {
    const ok = await confirm({ title: 'Discard workout?', text: 'All sets logged in this session will be lost.', confirm: 'Discard', danger: true });
    if (!ok) return;
    rest.stop();
    await discardSession();
    nav('/gym');
  };

  return (
    <Page>
      <header className="pt-safe sticky top-0 z-20 -mx-4 bg-bg/90 px-4 pb-3 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <IconButton icon={X} label="Discard workout" onClick={cancel} />
          <div className="min-w-0 flex-1 text-center">
            <p className="tabular font-display text-xl font-bold">{fmtDuration((now - new Date(s.startedAt).getTime()) / 1000)}</p>
            <p className="tabular text-[11px] text-mute">{totalDone} sets · {Math.round(volume).toLocaleString()} kg</p>
          </div>
          <Button size="sm" onClick={finish} disabled={saving}>{saving ? 'Saving…' : 'Finish'}</Button>
        </div>
      </header>

      <input
        className="mt-2 w-full bg-transparent font-display text-[26px] font-bold tracking-tight outline-none"
        value={s.name}
        onChange={(e) => update((d) => { d.name = e.target.value; })}
        aria-label="Workout name"
      />

      {s.exercises.length === 0 && (
        <div className="mt-4">
          <Empty icon={Dumbbell} title="Add your first exercise" text="Pick from the library or create your own." action={<Button icon={Plus} onClick={() => setPicker(true)}>Add exercise</Button>} />
        </div>
      )}

      <div className="mt-3 space-y-3">
        {s.exercises.map((ex, ei) => {
          const prev = prevByExercise.get(ex.exerciseId) ?? [];
          const adv = overloadAdvice(ex.exerciseId, history, ex.targetReps, ex.sets.length);
          return (
            <Card key={`${ex.exerciseId}-${ei}`} className="!p-3.5">
              <div className="flex items-center gap-2">
                <Link to={`/gym/exercise/${ex.exerciseId}`} className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-bold text-lime">{exerciseName(ex.exerciseId)}</p>
                </Link>
                <IconButton icon={ArrowUp} label="Move up" className="h-8 w-8" disabled={ei === 0} onClick={() => update((d) => { [d.exercises[ei - 1], d.exercises[ei]] = [d.exercises[ei], d.exercises[ei - 1]]; })} />
                <IconButton icon={ArrowDown} label="Move down" className="h-8 w-8" disabled={ei === s.exercises.length - 1} onClick={() => update((d) => { [d.exercises[ei + 1], d.exercises[ei]] = [d.exercises[ei], d.exercises[ei + 1]]; })} />
                <IconButton icon={Trash2} label="Remove exercise" className="h-8 w-8 text-rose" onClick={async () => {
                  if (ex.sets.some((x) => x.done) && !(await confirm({ title: 'Remove exercise?', text: 'Completed sets for this exercise will be lost.', confirm: 'Remove', danger: true }))) return;
                  update((d) => { d.exercises.splice(ei, 1); });
                }} />
              </div>
              <p className="mt-1 flex gap-1.5 text-xs text-mute"><Lightbulb size={13} className="mt-0.5 shrink-0 text-amber" />{adv.message}</p>

              <div className="mt-3 grid grid-cols-[28px_1fr_1fr_1fr_44px] items-center gap-2 px-0.5 text-[11px] font-semibold uppercase tracking-wider text-faint">
                <span>Set</span><span>Previous</span><span className="text-center">kg</span><span className="text-center">Reps</span><span />
              </div>
              <div className="mt-1 space-y-1.5">
                {ex.sets.map((set, si) => (
                  <div key={si} className={cx('grid grid-cols-[28px_1fr_1fr_1fr_44px] items-center gap-2 rounded-xl px-0.5 py-0.5 transition', set.done && 'bg-lime/8')}>
                    <button
                      className="tabular h-8 text-sm font-bold text-mute"
                      aria-label={`Delete set ${si + 1}`}
                      onClick={() => update((d) => { d.exercises[ei].sets.splice(si, 1); })}
                      title="Tap to delete set"
                    >{si + 1}</button>
                    <span className="tabular truncate text-xs text-faint">{prev[si] ? `${prev[si].weight}×${prev[si].reps}` : '—'}</span>
                    <input
                      type="number" inputMode="decimal" step="any" min={0} aria-label={`Set ${si + 1} weight`}
                      className="field tabular !rounded-lg !px-2 !py-1.5 text-center"
                      value={Number.isNaN(set.weight) ? '' : set.weight}
                      onChange={(e) => update((d) => { d.exercises[ei].sets[si].weight = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value.replace(',', '.'))); })}
                    />
                    <input
                      type="number" inputMode="numeric" min={0} aria-label={`Set ${si + 1} reps`}
                      className="field tabular !rounded-lg !px-2 !py-1.5 text-center"
                      value={set.reps}
                      onChange={(e) => update((d) => { d.exercises[ei].sets[si].reps = e.target.value === '' ? 0 : Math.max(0, Math.round(Number(e.target.value))); })}
                    />
                    <button
                      aria-label={set.done ? `Unmark set ${si + 1}` : `Complete set ${si + 1}`}
                      onClick={() => {
                        const willBeDone = !set.done;
                        update((d) => { d.exercises[ei].sets[si].done = willBeDone; });
                        if (willBeDone && set.reps > 0) rest.start();
                      }}
                      className={cx('grid h-9 w-11 place-items-center rounded-xl transition active:scale-90', set.done ? 'bg-lime text-bg' : 'bg-card-2 text-faint')}
                    >
                      <Check size={18} strokeWidth={3} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 flex gap-2">
                <Button variant="secondary" size="sm" icon={Plus} className="flex-1" onClick={() => update((d) => {
                  const last = d.exercises[ei].sets[d.exercises[ei].sets.length - 1];
                  d.exercises[ei].sets.push({ weight: last?.weight ?? adv.weight ?? 0, reps: last?.reps ?? adv.reps, done: false });
                })}>Add set</Button>
                <Button variant="secondary" size="sm" icon={Timer} onClick={() => rest.start()}>Rest</Button>
              </div>
            </Card>
          );
        })}
      </div>

      {s.exercises.length > 0 && (
        <Button variant="secondary" icon={Plus} className="mt-3 w-full" onClick={() => setPicker(true)}>Add exercise</Button>
      )}

      <textarea
        className="field mt-4 min-h-20"
        placeholder="Workout notes (optional)"
        value={s.notes ?? ''}
        onChange={(e) => update((d) => { d.notes = e.target.value; })}
      />
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-faint"><Info size={12} /> Tap ✓ to complete a set and start the rest timer. Tap a set number to delete it. Progress is saved automatically.</p>

      <ExercisePickerSheet
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(e) => {
          const adv = overloadAdvice(e.id, history);
          update((d) => { d.exercises.push({ exerciseId: e.id, targetReps: adv.reps, sets: Array.from({ length: 3 }, () => ({ weight: adv.weight ?? 0, reps: adv.reps, done: false })) }); });
          setPicker(false);
        }}
      />
    </Page>
  );
}

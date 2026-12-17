import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, Dumbbell, Save, Trash2, Trophy } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { Workout } from '../../db/types';
import { useFeedback, useSafeAction } from '../../components/feedback';
import { Badge, Button, Card, Empty, Field, LoadingPage, NumInput, Page, PageHeader, Section, Stat } from '../../components/ui';
import { fmtDate, fmtDuration, fmtTime } from '../../lib/date';
import { exerciseName } from '../../lib/exercises';
import { e1rm, newRecordsIn, round, workoutSetCount, workoutVolume } from '../../lib/fitness';
import { hasActiveSession } from '../../lib/session';
import { setKV } from '../../db/kv';

export default function WorkoutDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { confirm } = useFeedback();
  const run = useSafeAction();
  const w = useLiveQuery(async () => (await db.workouts.get(Number(id))) ?? null, [id]);
  const all = useLiveQuery(() => db.workouts.toArray(), []);
  const [edit, setEdit] = useState<Workout | null>(null);

  const prs = useMemo(() => (w && all ? newRecordsIn(w, all) : []), [w, all]);

  if (w === undefined || !all) return <LoadingPage />;
  if (w === null) return <Page><PageHeader title="Workout" back /><Empty icon={Dumbbell} title="Workout not found" text="It may have been deleted." /></Page>;

  const view = edit ?? w;
  const set = (fn: (x: Workout) => void) => setEdit((cur) => { const n = structuredClone(cur ?? w); fn(n); return n; });

  return (
    <Page>
      <PageHeader
        title={w.name}
        subtitle={`${fmtDate(w.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${fmtTime(w.date)}`}
        back
        action={edit ? <Button size="sm" icon={Save} onClick={async () => { if (await run(() => db.workouts.put(edit), 'Workout updated')) setEdit(null); }}>Save</Button> : <Button size="sm" variant="secondary" onClick={() => setEdit(structuredClone(w))}>Edit</Button>}
      />
      <Card className="grid grid-cols-3 gap-3">
        <Stat label="Duration" value={fmtDuration(view.durationSec)} />
        <Stat label="Sets" value={workoutSetCount(view)} />
        <Stat label="Volume" value={Math.round(workoutVolume(view)).toLocaleString()} unit="kg" accent />
      </Card>

      {prs.length > 0 && (
        <Card className="mt-3 border-lime/40 bg-lime/5">
          <p className="flex items-center gap-2 font-semibold text-lime"><Trophy size={18} /> Personal records</p>
          <ul className="mt-2 space-y-1 text-sm">
            {prs.map((p) => <li key={p.exerciseId}>{exerciseName(p.exerciseId)} — {p.value} kg {p.kind === 'e1rm' ? '(estimated 1RM)' : '(heaviest)'}</li>)}
          </ul>
        </Card>
      )}

      {edit && (
        <Section title="Details">
          <div className="space-y-3">
            <Field label="Name"><input className="field" value={edit.name} onChange={(e) => set((x) => { x.name = e.target.value; })} /></Field>
            <Field label="Duration (minutes)"><NumInput value={Math.round(edit.durationSec / 60)} onChange={(v) => set((x) => { x.durationSec = Math.max(0, (v ?? 0) * 60); })} /></Field>
          </div>
        </Section>
      )}

      <Section title="Exercises">
        <div className="space-y-2.5">
          {view.exercises.map((ex, ei) => (
            <Card key={ei} className="!p-3.5">
              <Link to={`/gym/exercise/${ex.exerciseId}`} className="font-display text-lg font-bold text-lime">{exerciseName(ex.exerciseId)}</Link>
              <div className="mt-2 space-y-1">
                {ex.sets.map((s, si) => (
                  <div key={si} className="tabular grid grid-cols-[28px_1fr_1fr_auto] items-center gap-2 text-sm">
                    <span className="text-faint">{si + 1}</span>
                    {edit ? (
                      <>
                        <NumInput ariaLabel="Weight" className="!py-1.5" value={s.weight} onChange={(v) => set((x) => { x.exercises[ei].sets[si].weight = v ?? 0; })} />
                        <NumInput ariaLabel="Reps" className="!py-1.5" step="1" value={s.reps} onChange={(v) => set((x) => { x.exercises[ei].sets[si].reps = Math.round(v ?? 0); })} />
                        <button className="text-rose" aria-label="Delete set" onClick={() => set((x) => { x.exercises[ei].sets.splice(si, 1); })}><Trash2 size={16} /></button>
                      </>
                    ) : (
                      <>
                        <span className="font-semibold">{s.weight} kg × {s.reps}</span>
                        <span className="text-xs text-faint">e1RM ~{round(e1rm(s.weight, s.reps))}</span>
                        <span />
                      </>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </Section>

      {w.notes && !edit && <Section title="Notes"><Card className="whitespace-pre-wrap text-sm text-mute">{w.notes}</Card></Section>}
      {w.demo && <div className="mt-3"><Badge tone="amber">Demo data</Badge></div>}

      <div className="mt-6 grid grid-cols-2 gap-2">
        <Button variant="secondary" icon={Copy} onClick={async () => {
          if (await hasActiveSession() && !(await confirm({ title: 'Replace current workout?', confirm: 'Replace', danger: true }))) return;
          await run(() => setKV('activeSession', {
            startedAt: new Date().toISOString(), name: w.name, planId: w.planId, planDay: w.planDay,
            exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: false })) })),
          }));
          nav('/gym/session');
        }}>Repeat</Button>
        <Button variant="danger" icon={Trash2} onClick={async () => {
          if (!(await confirm({ title: 'Delete workout?', text: 'This cannot be undone (except by restoring a backup).', confirm: 'Delete', danger: true }))) return;
          if (await run(() => db.workouts.delete(w.id!), 'Workout deleted')) nav('/gym', { replace: true });
        }}>Delete</Button>
      </div>
    </Page>
  );
}

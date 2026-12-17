import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ClipboardList, Copy, Play, Plus, Trash2, Wand2 } from 'lucide-react';
import { db } from '../../db/db';
import type { Plan } from '../../db/types';
import { ExercisePickerSheet } from '../../components/ExercisePicker';
import { useFeedback, useSafeAction } from '../../components/feedback';
import { Button, Card, Empty, Field, IconButton, LoadingPage, NumInput, Page, PageHeader, Section, cx } from '../../components/ui';
import { exerciseLookup, exerciseName } from '../../lib/exercises';
import { hasActiveSession, startSession } from '../../lib/session';
import { overloadAdvice } from '../../coach/engine';

const newPlan = (): Plan => ({ name: '', description: '', days: [{ name: 'Day 1', exercises: [] }], createdAt: new Date().toISOString() });

export default function PlanEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const { confirm, toast } = useFeedback();
  const run = useSafeAction();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [saved, setSaved] = useState('');
  const [missing, setMissing] = useState(false);
  const [activeDay, setActiveDay] = useState(0);
  const [pickerFor, setPickerFor] = useState<number | null>(null);

  useEffect(() => {
    if (isNew) { const p = newPlan(); setPlan(p); setSaved(JSON.stringify(p)); return; }
    db.plans.get(Number(id)).then((p) => {
      if (!p) { setMissing(true); return; }
      setPlan(p); setSaved(JSON.stringify(p));
    });
  }, [id, isNew]);

  if (missing) return <Page><PageHeader title="Plan" back /><Empty icon={ClipboardList} title="Plan not found" /></Page>;
  if (!plan) return <LoadingPage />;

  const set = (fn: (p: Plan) => void) => setPlan((cur) => { const n = structuredClone(cur!); fn(n); return n; });
  const day = plan.days[Math.min(activeDay, plan.days.length - 1)];
  const dayIdx = plan.days.indexOf(day);
  const totalExercises = plan.days.reduce((a, d) => a + d.exercises.length, 0);
  const emptyDays = plan.days.filter((d) => d.exercises.length === 0).length;
  const dirty = JSON.stringify(plan) !== saved;
  const canSave = !!plan.name.trim() && totalExercises > 0;

  const persist = async () => {
    const clean: Plan = {
      ...plan,
      name: plan.name.trim(),
      days: plan.days.map((d, i) => ({ ...d, name: d.name.trim() || `Day ${i + 1}` })),
    };
    let newId: number | undefined;
    const ok = await run(async () => {
      if (isNew) { const { id: _drop, demo: _demo, ...rest } = clean; void _drop; void _demo; newId = (await db.plans.add(rest)) as number; }
      else await db.plans.put(clean);
    }, 'Plan saved');
    if (ok) { setSaved(JSON.stringify(clean)); setPlan(clean); }
    return ok ? (newId ?? clean.id) : undefined;
  };

  const save = async () => {
    if (emptyDays && !(await confirm({ title: 'Some days are empty', text: `${emptyDays} day(s) have no exercises yet. Save anyway?`, confirm: 'Save' }))) return;
    if (await persist()) nav('/gym');
  };

  const fillFromCoach = async () => {
    const workouts = await db.workouts.toArray();
    const weights = day.exercises.map((pe) => {
      const adv = overloadAdvice(pe.exerciseId, workouts, pe.reps, pe.sets);
      return adv.weight != null && adv.action !== 'start' ? adv.weight : undefined;
    });
    const filled = weights.filter((w) => w != null).length;
    set((p) => {
      p.days[dayIdx].exercises.forEach((pe, i) => { if (weights[i] != null) pe.weight = weights[i]; });
    });
    toast(filled ? `Filled ${filled} weight(s) from your history` : 'No history yet for these exercises — enter weights manually', filled ? 'success' : 'info');
  };

  const startDay = async () => {
    if (dirty) {
      const ok = await confirm({ title: 'Save changes first?', text: 'The workout starts from the saved plan.', confirm: 'Save & start' });
      if (!ok) return;
      if (!canSave) { toast('Give the plan a name and at least one exercise', 'error'); return; }
      const savedId = await persist();
      if (!savedId) return;
      const fresh = await db.plans.get(savedId);
      if (!fresh) return;
      if (await hasActiveSession() && !(await confirm({ title: 'Replace current workout?', text: 'Your in-progress workout will be discarded.', confirm: 'Replace', danger: true }))) return;
      await run(() => startSession(fresh, dayIdx));
      nav('/gym/session');
      return;
    }
    if (await hasActiveSession() && !(await confirm({ title: 'Replace current workout?', text: 'Your in-progress workout will be discarded.', confirm: 'Replace', danger: true }))) return;
    await run(() => startSession(plan, dayIdx));
    nav('/gym/session');
  };

  return (
    <Page>
      <PageHeader title={isNew ? 'New plan' : 'Edit plan'} back action={<Button size="sm" onClick={save} disabled={!canSave || (!dirty && !isNew)}>Save</Button>} />
      <div className="space-y-3">
        <Field label="Plan name"><input className="field" value={plan.name} onChange={(e) => set((p) => { p.name = e.target.value; })} placeholder="e.g. Upper / Lower split" /></Field>
        <Field label="Description (optional)"><input className="field" value={plan.description ?? ''} onChange={(e) => set((p) => { p.description = e.target.value; })} placeholder="Goal, notes…" /></Field>
      </div>

      {/* Day tabs */}
      <Section title={`Days (${plan.days.length})`} action={
        <Button size="sm" variant="secondary" icon={Plus} onClick={() => { set((p) => { p.days.push({ name: `Day ${p.days.length + 1}`, exercises: [] }); }); setActiveDay(plan.days.length); }}>Add day</Button>
      }>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Plan days">
          {plan.days.map((d, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={i === dayIdx}
              onClick={() => setActiveDay(i)}
              className={cx('shrink-0 rounded-2xl border px-4 py-2 text-left transition', i === dayIdx ? 'border-lime bg-lime text-bg' : 'border-line bg-card text-mute')}
            >
              <span className="block text-sm font-bold">{d.name || `Day ${i + 1}`}</span>
              <span className={cx('block text-[11px]', i === dayIdx ? 'text-bg/70' : 'text-faint')}>{d.exercises.length} exercise{d.exercises.length === 1 ? '' : 's'}</span>
            </button>
          ))}
        </div>
      </Section>

      {/* Active day */}
      <Card className="mt-3 !p-3.5">
        <Field label={`Day ${dayIdx + 1} name`}>
          <input className="field" value={day.name} onChange={(e) => set((p) => { p.days[dayIdx].name = e.target.value; })} placeholder="e.g. Upper A" />
        </Field>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <IconButton icon={ArrowUp} label="Move day earlier" className="h-9 w-9" disabled={dayIdx === 0} onClick={() => { set((p) => { [p.days[dayIdx - 1], p.days[dayIdx]] = [p.days[dayIdx], p.days[dayIdx - 1]]; }); setActiveDay(dayIdx - 1); }} />
          <IconButton icon={ArrowDown} label="Move day later" className="h-9 w-9" disabled={dayIdx === plan.days.length - 1} onClick={() => { set((p) => { [p.days[dayIdx + 1], p.days[dayIdx]] = [p.days[dayIdx], p.days[dayIdx + 1]]; }); setActiveDay(dayIdx + 1); }} />
          <IconButton icon={Copy} label="Duplicate day" className="h-9 w-9" onClick={() => { set((p) => { p.days.splice(dayIdx + 1, 0, { ...structuredClone(p.days[dayIdx]), name: `${p.days[dayIdx].name} (copy)` }); }); setActiveDay(dayIdx + 1); }} />
          <IconButton icon={Trash2} label="Delete day" className="h-9 w-9 text-rose" disabled={plan.days.length === 1} onClick={async () => {
            if (day.exercises.length && !(await confirm({ title: `Delete “${day.name}”?`, text: 'Its exercises will be removed from the plan.', confirm: 'Delete day', danger: true }))) return;
            set((p) => { p.days.splice(dayIdx, 1); });
            setActiveDay(Math.max(0, dayIdx - 1));
          }} />
          <Button size="sm" variant="secondary" icon={Wand2} className="ml-auto" disabled={!day.exercises.length} onClick={fillFromCoach}>Fill kg</Button>
        </div>

        <div className="mt-3 space-y-2">
          {day.exercises.length === 0 && (
            <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-mute">No exercises on this day yet.</p>
          )}
          {day.exercises.map((pe, i) => {
            const bodyweight = exerciseLookup(pe.exerciseId)?.equipment === 'bodyweight';
            return (
              <div key={`${pe.exerciseId}-${i}`} className="rounded-2xl bg-card-2 p-3">
                <div className="flex items-center gap-1.5">
                  <p className="min-w-0 flex-1 truncate font-semibold">{exerciseName(pe.exerciseId)}</p>
                  <IconButton icon={ArrowUp} label="Move up" className="h-8 w-8 bg-card" disabled={i === 0} onClick={() => set((p) => { const ex = p.days[dayIdx].exercises; [ex[i - 1], ex[i]] = [ex[i], ex[i - 1]]; })} />
                  <IconButton icon={ArrowDown} label="Move down" className="h-8 w-8 bg-card" disabled={i === day.exercises.length - 1} onClick={() => set((p) => { const ex = p.days[dayIdx].exercises; [ex[i + 1], ex[i]] = [ex[i], ex[i + 1]]; })} />
                  <IconButton icon={Trash2} label="Remove exercise" className="h-8 w-8 bg-card text-rose" onClick={() => set((p) => { p.days[dayIdx].exercises.splice(i, 1); })} />
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Field label="Sets"><NumInput ariaLabel={`${exerciseName(pe.exerciseId)} sets`} value={pe.sets} step="1" onChange={(v) => set((p) => { p.days[dayIdx].exercises[i].sets = Math.max(1, Math.round(v ?? 1)); })} /></Field>
                  <Field label="Reps"><NumInput ariaLabel={`${exerciseName(pe.exerciseId)} reps`} value={pe.reps} step="1" onChange={(v) => set((p) => { p.days[dayIdx].exercises[i].reps = Math.max(1, Math.round(v ?? 1)); })} /></Field>
                  <Field label={bodyweight ? 'Extra kg' : 'Weight kg'}>
                    <NumInput ariaLabel={`${exerciseName(pe.exerciseId)} weight kg`} value={pe.weight} placeholder="auto" onChange={(v) => set((p) => { p.days[dayIdx].exercises[i].weight = v == null ? undefined : Math.max(0, v); })} />
                  </Field>
                </div>
                <p className="tabular mt-1.5 text-xs text-faint">{pe.sets} × {pe.reps}{pe.weight != null ? ` @ ${pe.weight} kg` : ' · weight suggested by coach'}</p>
              </div>
            );
          })}
          <Button variant="secondary" icon={Plus} className="w-full" onClick={() => setPickerFor(dayIdx)}>Add exercise to {day.name || `Day ${dayIdx + 1}`}</Button>
        </div>
        <p className="mt-2 text-[11px] text-faint">Leave weight empty (“auto”) to let the coach suggest it from your history. “Fill kg” copies the coach's suggestions into this day.</p>
      </Card>

      {!isNew && (
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button variant="secondary" icon={Play} disabled={!day.exercises.length} onClick={startDay}>Start {day.name || `Day ${dayIdx + 1}`}</Button>
          <Button variant="danger" icon={Trash2} onClick={async () => {
            if (!(await confirm({ title: 'Delete plan?', text: 'All its days are removed. Past workouts are kept.', confirm: 'Delete', danger: true }))) return;
            if (await run(() => db.plans.delete(plan.id!), 'Plan deleted')) nav('/gym');
          }}>Delete plan</Button>
        </div>
      )}
      {isNew && <Button className="mt-6 w-full" disabled={!canSave} onClick={save}>Save plan</Button>}

      <ExercisePickerSheet
        open={pickerFor !== null}
        onClose={() => setPickerFor(null)}
        selected={new Set(pickerFor !== null ? plan.days[pickerFor]?.exercises.map((e) => e.exerciseId) : [])}
        onPick={(e) => {
          const target = pickerFor ?? dayIdx;
          set((p) => { p.days[target].exercises.push({ exerciseId: e.id, sets: 3, reps: e.compound ? 8 : 12 }); });
          setPickerFor(null);
        }}
      />
    </Page>
  );
}

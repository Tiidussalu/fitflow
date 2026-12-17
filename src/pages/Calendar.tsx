import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bike, Check, ChevronLeft, ChevronRight, Dumbbell, Moon, Play, Plus, Star, Trash2 } from 'lucide-react';
import { db } from '../db/db';
import type { ScheduledItem, ScheduleKind } from '../db/types';
import { usePlans } from '../hooks/useData';
import { addDays, dayKey, fmtDate, fmtMinutes, fromKey, startOfMonth, startOfWeek } from '../lib/date';
import { CARDIO_LABEL, workoutVolume } from '../lib/fitness';
import { hasActiveSession, startSession } from '../lib/session';
import { useFeedback, useSafeAction } from '../components/feedback';
import { Button, Card, Field, IconButton, LoadingPage, Page, PageHeader, Section, Segmented, Sheet, cx } from '../components/ui';

const KIND_ICON = { gym: Dumbbell, cardio: Bike, rest: Moon, other: Star } as const;

export default function CalendarPage() {
  const [params] = useSearchParams();
  const initial = params.get('d') ?? dayKey();
  const [selected, setSelected] = useState(initial);
  const [month, setMonth] = useState(() => startOfMonth(fromKey(initial)));
  const [draft, setDraft] = useState<ScheduledItem | null>(null);
  const plans = usePlans();
  const nav = useNavigate();
  const run = useSafeAction();
  const { confirm } = useFeedback();

  const gridStart = startOfWeek(month);
  const gridEnd = addDays(gridStart, 42);
  const fromK = dayKey(gridStart);
  const toK = dayKey(gridEnd);
  const range = useLiveQuery(async () => {
    const [w, c, s] = await Promise.all([
      db.workouts.where('date').between(gridStart.toISOString(), gridEnd.toISOString()).toArray(),
      db.cardio.where('date').between(gridStart.toISOString(), gridEnd.toISOString()).toArray(),
      db.schedule.where('date').between(fromK, toK, true, false).toArray(),
    ]);
    return { w, c, s };
  }, [fromK, toK]);

  const byDay = useMemo(() => {
    const m = new Map<string, { gym: number; cardio: number; sched: ScheduledItem[] }>();
    const get = (k: string) => { if (!m.has(k)) m.set(k, { gym: 0, cardio: 0, sched: [] }); return m.get(k)!; };
    range?.w.forEach((x) => get(dayKey(x.date)).gym++);
    range?.c.forEach((x) => get(dayKey(x.date)).cardio++);
    range?.s.forEach((x) => get(x.date).sched.push(x));
    return m;
  }, [range]);

  if (!range || !plans) return <LoadingPage />;
  const today = dayKey();
  const sel = byDay.get(selected);
  const dayWorkouts = range.w.filter((x) => dayKey(x.date) === selected);
  const dayCardio = range.c.filter((x) => dayKey(x.date) === selected);
  const monthActive = [...byDay.entries()].filter(([k, v]) => k.startsWith(dayKey(month).slice(0, 7)) && (v.gym || v.cardio)).length;

  const saveDraft = async () => {
    if (!draft) return;
    if (await run(() => db.schedule.put(draft), draft.id ? 'Updated' : 'Added to calendar')) setDraft(null);
  };

  return (
    <Page>
      <PageHeader title="Calendar" subtitle="Plan your training" back action={<Button size="sm" icon={Plus} onClick={() => setDraft({ date: selected, kind: 'gym', title: '', done: false })}>Plan</Button>} />

      <Card className="!p-3">
        <div className="mb-2 flex items-center justify-between">
          <IconButton icon={ChevronLeft} label="Previous month" className="bg-transparent" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} />
          <div className="text-center">
            <p className="font-display text-lg font-bold">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
            <p className="text-[11px] text-faint">{monthActive} active day{monthActive === 1 ? '' : 's'}</p>
          </div>
          <IconButton icon={ChevronRight} label="Next month" className="bg-transparent" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} />
        </div>
        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-faint">
          {Array.from({ length: 7 }, (_, i) => <span key={i} className="py-1">{addDays(gridStart, i).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 42 }, (_, i) => {
            const d = addDays(gridStart, i);
            const k = dayKey(d);
            const info = byDay.get(k);
            const inMonth = d.getMonth() === month.getMonth();
            const done = (info?.gym ?? 0) + (info?.cardio ?? 0) > 0;
            const pending = info?.sched.filter((s) => !s.done) ?? [];
            return (
              <button
                key={k}
                onClick={() => setSelected(k)}
                aria-label={fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}
                className={cx(
                  'relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm transition',
                  !inMonth && 'opacity-30',
                  k === selected ? 'bg-lime font-bold text-bg' : done ? 'bg-lime/12 font-semibold text-ink' : 'text-mute',
                  k === today && k !== selected && 'ring-1 ring-lime',
                )}
              >
                <span className="tabular">{d.getDate()}</span>
                <span className="mt-0.5 flex h-1.5 gap-0.5">
                  {info?.gym ? <span className={cx('h-1.5 w-1.5 rounded-full', k === selected ? 'bg-bg' : 'bg-lime')} /> : null}
                  {info?.cardio ? <span className={cx('h-1.5 w-1.5 rounded-full', k === selected ? 'bg-bg' : 'bg-sky')} /> : null}
                  {pending.length ? <span className={cx('h-1.5 w-1.5 rounded-full border', k === selected ? 'border-bg' : 'border-amber')} /> : null}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-mute">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-lime" />Strength</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky" />Cardio</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full border border-amber" />Planned</span>
        </div>
      </Card>

      <Section title={fmtDate(selected, { weekday: 'long', day: 'numeric', month: 'long' })}>
        <div className="space-y-2">
          {dayWorkouts.map((w) => (
            <Card key={`w${w.id}`} onClick={() => nav(`/gym/workout/${w.id}`)} className="flex items-center gap-3 !py-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-lime/12 text-lime"><Dumbbell size={18} /></span>
              <div className="flex-1"><p className="font-semibold">{w.name}</p><p className="text-xs text-mute">Completed · {Math.round(w.durationSec / 60)} min · {Math.round(workoutVolume(w)).toLocaleString()} kg</p></div>
              <Check size={18} className="text-lime" />
            </Card>
          ))}
          {dayCardio.map((c) => (
            <Card key={`c${c.id}`} onClick={() => nav('/cardio')} className="flex items-center gap-3 !py-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky/12 text-sky"><Bike size={18} /></span>
              <div className="flex-1"><p className="font-semibold">{CARDIO_LABEL[c.type]}</p><p className="text-xs text-mute">Completed · {fmtMinutes(c.durationMin)}{c.distanceKm ? ` · ${c.distanceKm} km` : ''}</p></div>
              <Check size={18} className="text-sky" />
            </Card>
          ))}
          {sel?.sched.map((s) => {
            const Icon = KIND_ICON[s.kind];
            const plan = plans.find((p) => p.id === s.planId);
            const planDay = plan ? Math.min(s.planDay ?? 0, plan.days.length - 1) : 0;
            return (
              <Card key={`s${s.id}`} className={cx('!py-3', s.done && 'opacity-60')}>
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-dashed border-amber/60 text-amber"><Icon size={18} /></span>
                  <button className="min-w-0 flex-1 text-left" onClick={() => setDraft({ ...s })}>
                    <p className={cx('truncate font-semibold', s.done && 'line-through')}>{s.title}</p>
                    <p className="truncate text-xs text-mute">{s.done ? 'Done' : 'Planned'}{plan ? ` · ${plan.days.length > 1 ? `${plan.name} – ${plan.days[planDay].name}, ` : ''}${plan.days[planDay].exercises.length} exercises` : ''}{s.notes ? ` · ${s.notes}` : ''}</p>
                  </button>
                  {s.kind === 'gym' && plan && !s.done && selected === today && (
                    <IconButton icon={Play} label="Start workout" className="bg-lime text-bg" onClick={async () => {
                      if (await hasActiveSession() && !(await confirm({ title: 'Replace current workout?', confirm: 'Replace', danger: true }))) return;
                      await run(() => startSession(plan, planDay));
                      nav('/gym/session');
                    }} />
                  )}
                  <IconButton icon={Check} label={s.done ? 'Mark not done' : 'Mark done'} className={s.done ? 'bg-lime text-bg' : ''} onClick={() => run(() => db.schedule.update(s.id!, { done: !s.done }))} />
                </div>
              </Card>
            );
          })}
          {!dayWorkouts.length && !dayCardio.length && !sel?.sched.length && (
            <Card className="text-center text-sm text-mute">Nothing on this day.</Card>
          )}
          <Button variant="secondary" icon={Plus} className="w-full" onClick={() => setDraft({ date: selected, kind: 'gym', title: '', done: false })}>Plan something</Button>
        </div>
      </Section>

      <Sheet open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Edit plan' : 'Plan a session'}>
        {draft && (
          <div className="space-y-3">
            <Segmented<ScheduleKind> value={draft.kind} onChange={(k) => setDraft({ ...draft, kind: k, planId: k === 'gym' ? draft.planId : undefined, planDay: k === 'gym' ? draft.planDay : undefined })} options={[{ value: 'gym', label: 'Strength' }, { value: 'cardio', label: 'Cardio' }, { value: 'rest', label: 'Rest' }, { value: 'other', label: 'Other' }]} />
            <Field label="Date"><input type="date" className="field" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value || draft.date })} /></Field>
            {draft.kind === 'gym' && (
              <Field label="Workout plan">
                <select className="field" value={draft.planId ?? ''} onChange={(e) => {
                  const p = plans.find((x) => x.id === Number(e.target.value));
                  setDraft({ ...draft, planId: p?.id, planDay: p ? 0 : undefined, title: p ? p.days[0]?.name ?? p.name : draft.title });
                }}>
                  <option value="">— none —</option>
                  {plans.map((p) => <option key={p.id} value={p.id}>{p.name}{p.days.length > 1 ? ` (${p.days.length} days)` : ''}</option>)}
                </select>
              </Field>
            )}
            {draft.kind === 'gym' && (() => {
              const p = plans.find((x) => x.id === draft.planId);
              if (!p || p.days.length < 2) return null;
              return (
                <Field label="Which day">
                  <select className="field" value={draft.planDay ?? 0} onChange={(e) => {
                    const i = Number(e.target.value);
                    setDraft({ ...draft, planDay: i, title: p.days[i].name });
                  }}>
                    {p.days.map((d, i) => <option key={i} value={i}>{d.name} · {d.exercises.length} exercises</option>)}
                  </select>
                </Field>
              );
            })()}
            <Field label="Title"><input className="field" value={draft.title} placeholder={draft.kind === 'rest' ? 'Rest & mobility' : draft.kind === 'cardio' ? 'Easy run 5 km' : 'Upper body'} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
            <Field label="Notes"><input className="field" value={draft.notes ?? ''} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></Field>
            <div className="flex gap-2">
              {draft.id && <Button variant="danger" icon={Trash2} onClick={async () => {
                if (await run(() => db.schedule.delete(draft.id!), 'Removed')) setDraft(null);
              }}>Delete</Button>}
              <Button className="flex-1" disabled={!draft.title.trim()} onClick={saveDraft}>Save</Button>
            </div>
          </div>
        )}
      </Sheet>
    </Page>
  );
}

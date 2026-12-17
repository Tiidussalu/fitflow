import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, Bike, Flame, Footprints, Gauge, HeartPulse, Mountain, Plus, Timer, Trash2, Zap } from 'lucide-react';
import { db } from '../db/db';
import { useProfile } from '../db/kv';
import type { CardioSession, CardioType } from '../db/types';
import { useCardio, useLatestWeight } from '../hooks/useData';
import { addDays, dayKey, fmtDate, fmtMinutes, keyToIso, relativeDay, startOfMonth, startOfWeek, timeOf } from '../lib/date';
import {
  CARDIO_HAS_DISTANCE, CARDIO_LABEL, CARDIO_TYPES, estimateCardioCalories, fmtPace, paceMinPerKm, round, speedKmh, weekKeyRange,
} from '../lib/fitness';
import { BarsChart, ChartEmpty, TrendChart } from '../components/charts';
import { useFeedback, useSafeAction } from '../components/feedback';
import {
  Badge, Button, Card, Chip, Empty, EstimateNote, Field, LoadingPage, NumInput, Page, PageHeader, Section, Segmented, Sheet, Stat, cx,
} from '../components/ui';

const ICONS: Record<CardioType, typeof Bike> = {
  running: Footprints, walking: Footprints, treadmill: Gauge, cycling: Bike, elliptical: Activity, stairmaster: Mountain, hiit: Zap,
};

type Draft = Omit<CardioSession, 'calories' | 'date'> & { day: string; time: string };

function blankDraft(): Draft {
  return { type: 'running', day: dayKey(), time: timeOf(new Date().toISOString()), durationMin: 30, intensity: 'moderate' };
}

export default function Cardio() {
  const sessions = useCardio();
  const profile = useProfile();
  const weight = useLatestWeight();
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [filter, setFilter] = useState<CardioType | 'all'>('all');
  const [range, setRange] = useState<'week' | 'month'>('week');
  const { confirm } = useFeedback();
  const run = useSafeAction();

  useEffect(() => {
    if (params.get('new')) { setDraft(blankDraft()); setParams({}, { replace: true }); }
  }, [params, setParams]);

  const filtered = useMemo(() => (sessions ?? []).filter((s) => filter === 'all' || s.type === filter), [sessions, filter]);

  const stats = useMemo(() => {
    const from = range === 'week' ? startOfWeek() : startOfMonth();
    const inRange = filtered.filter((s) => new Date(s.date) >= from);
    const weeks = weekKeyRange(8).map(({ start, label }) => {
      const end = addDays(start, 7);
      const ws = filtered.filter((s) => new Date(s.date) >= start && new Date(s.date) < end);
      return { week: label, km: round(ws.reduce((a, s) => a + (s.distanceKm ?? 0), 0)), min: Math.round(ws.reduce((a, s) => a + s.durationMin, 0)) };
    });
    const paceSeries = [...filtered].reverse()
      .filter((s) => (s.type === 'running' || s.type === 'treadmill') && s.distanceKm)
      .map((s) => ({ date: fmtDate(s.date), pace: round(paceMinPerKm(s.distanceKm, s.durationMin)!, 2) }));
    const hrSeries = [...filtered].reverse().filter((s) => s.avgHr).map((s) => ({ date: fmtDate(s.date), hr: s.avgHr! }));
    return {
      count: inRange.length,
      km: round(inRange.reduce((a, s) => a + (s.distanceKm ?? 0), 0)),
      min: inRange.reduce((a, s) => a + s.durationMin, 0),
      kcal: inRange.reduce((a, s) => a + s.calories, 0),
      weeks, paceSeries, hrSeries,
    };
  }, [filtered, range]);

  if (!sessions || !profile || weight === undefined) return <LoadingPage />;

  const calc = draft ? estimateCardioCalories({
    type: draft.type, intensity: draft.intensity, durationMin: draft.durationMin, distanceKm: draft.distanceKm,
    incline: draft.incline, avgHr: draft.avgHr, weightKg: weight ?? undefined, profile,
  }) : null;

  const save = async () => {
    if (!draft || !calc) return;
    const { day, time, ...rest } = draft;
    const row: CardioSession = {
      ...rest,
      distanceKm: CARDIO_HAS_DISTANCE[draft.type] ? draft.distanceKm : undefined,
      date: keyToIso(day, time),
      calories: calc.kcal,
    };
    if (await run(() => (row.id ? db.cardio.put(row) : db.cardio.add(row)), row.id ? 'Session updated' : 'Cardio logged')) {
      if (!row.id) {
        const sched = await db.schedule.where('date').equals(day).filter((x) => x.kind === 'cardio' && !x.done).first();
        if (sched) await db.schedule.update(sched.id!, { done: true });
      }
      setDraft(null);
    }
  };

  const pace = draft ? paceMinPerKm(draft.distanceKm, draft.durationMin) : undefined;
  const speed = draft ? speedKmh(draft.distanceKm, draft.durationMin) : undefined;

  return (
    <Page>
      <PageHeader title="Cardio" subtitle="Engine work" action={<Button size="sm" icon={Plus} onClick={() => setDraft(blankDraft())}>Log</Button>} />

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')}>All</Chip>
        {CARDIO_TYPES.map((t) => <Chip key={t} active={filter === t} onClick={() => setFilter(t)}>{CARDIO_LABEL[t]}</Chip>)}
      </div>

      <Card className="mt-3">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold">{range === 'week' ? 'This week' : 'This month'}</p>
          <Segmented value={range} onChange={setRange} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} className="w-40" />
        </div>
        <div className="grid grid-cols-4 gap-2">
          <Stat label="Sessions" value={stats.count} />
          <Stat label="Distance" value={stats.km} unit="km" accent />
          <Stat label="Time" value={fmtMinutes(stats.min)} />
          <Stat label="Est. kcal" value={stats.kcal.toLocaleString()} />
        </div>
      </Card>

      <Section title="Weekly distance">
        <Card>
          {stats.weeks.some((w) => w.km > 0) ? <BarsChart data={stats.weeks} x="week" y="km" unit="km" name="Distance" fmt={(v) => String(round(v))} /> : <ChartEmpty>No distance logged in the last 8 weeks.</ChartEmpty>}
        </Card>
      </Section>

      <Section title="Running pace">
        <Card>
          {stats.paceSeries.length >= 2 ? (
            <TrendChart data={stats.paceSeries} x="date" y="pace" unit="min/km" name="Pace" fmt={(v) => fmtPace(v)} domain={['dataMin', 'dataMax']} />
          ) : <ChartEmpty>Log at least two runs with distance to see your pace trend.</ChartEmpty>}
          <p className="mt-1 text-[11px] text-faint">Lower is faster.</p>
        </Card>
      </Section>

      <Section title="Average heart rate">
        <Card>
          {stats.hrSeries.length >= 2 ? <TrendChart data={stats.hrSeries} x="date" y="hr" unit="bpm" name="Avg HR" /> : <ChartEmpty>Enter heart rate manually when logging to track it here.</ChartEmpty>}
        </Card>
      </Section>

      <Section title="History">
        {filtered.length === 0 ? (
          <Empty icon={HeartPulse} title="No cardio sessions" text="Log a run, ride, walk or HIIT session to start tracking." action={<Button icon={Plus} onClick={() => setDraft(blankDraft())}>Log cardio</Button>} />
        ) : (
          <div className="space-y-2">
            {filtered.map((s) => {
              const Icon = ICONS[s.type];
              const p = paceMinPerKm(s.distanceKm, s.durationMin);
              return (
                <Card key={s.id} className="flex items-center gap-3 !py-3" onClick={() => setDraft({ ...s, day: dayKey(s.date), time: timeOf(s.date) })}>
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-sky/12 text-sky"><Icon size={19} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-semibold">{CARDIO_LABEL[s.type]} <Badge tone={s.intensity === 'hard' ? 'rose' : s.intensity === 'moderate' ? 'amber' : 'lime'}>{s.intensity}</Badge></p>
                    <p className="tabular truncate text-xs text-mute">
                      {fmtMinutes(s.durationMin)}{s.distanceKm ? ` · ${s.distanceKm} km` : ''}{p && s.type !== 'cycling' ? ` · ${fmtPace(p)}/km` : ''}{s.type === 'cycling' && s.distanceKm ? ` · ${round(speedKmh(s.distanceKm, s.durationMin)!)} km/h` : ''}{s.avgHr ? ` · ${s.avgHr} bpm` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="tabular text-sm font-semibold">~{s.calories}</p>
                    <p className="text-[11px] text-faint">{relativeDay(s.date)}</p>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Section>

      <Sheet open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Edit session' : 'Log cardio'}>
        {draft && (
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-2">
              {CARDIO_TYPES.map((t) => {
                const Icon = ICONS[t];
                return (
                  <button key={t} onClick={() => setDraft({ ...draft, type: t })} className={cx('flex flex-col items-center gap-1 rounded-2xl border py-2.5 text-[11px] font-semibold transition', draft.type === t ? 'border-lime bg-lime/10 text-lime' : 'border-line bg-card text-mute')}>
                    <Icon size={18} />{CARDIO_LABEL[t]}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date"><input type="date" className="field" value={draft.day} max={dayKey()} onChange={(e) => setDraft({ ...draft, day: e.target.value || dayKey() })} /></Field>
              <Field label="Start time"><input type="time" className="field" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value || '12:00' })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Duration (min)"><NumInput value={draft.durationMin} onChange={(v) => setDraft({ ...draft, durationMin: v ?? 0 })} /></Field>
              {CARDIO_HAS_DISTANCE[draft.type] && <Field label="Distance (km)"><NumInput value={draft.distanceKm} placeholder="optional" onChange={(v) => setDraft({ ...draft, distanceKm: v })} /></Field>}
              {draft.type === 'treadmill' && <Field label="Incline (%)"><NumInput value={draft.incline} placeholder="0" onChange={(v) => setDraft({ ...draft, incline: v })} /></Field>}
            </div>
            <Field label="Intensity">
              <Segmented value={draft.intensity} onChange={(v) => setDraft({ ...draft, intensity: v })} options={[{ value: 'easy', label: 'Easy' }, { value: 'moderate', label: 'Moderate' }, { value: 'hard', label: 'Hard' }]} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Avg heart rate"><NumInput value={draft.avgHr} placeholder="bpm (optional)" step="1" onChange={(v) => setDraft({ ...draft, avgHr: v && Math.round(v) })} /></Field>
              <Field label="Max heart rate"><NumInput value={draft.maxHr} placeholder="bpm (optional)" step="1" onChange={(v) => setDraft({ ...draft, maxHr: v && Math.round(v) })} /></Field>
            </div>
            <Field label="Notes"><input className="field" value={draft.notes ?? ''} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="Route, how it felt…" /></Field>

            <Card className="grid grid-cols-3 gap-2 !bg-card-2">
              <Stat label="Pace" value={draft.type === 'cycling' ? '—' : fmtPace(pace)} unit={pace && draft.type !== 'cycling' ? '/km' : undefined} />
              <Stat label="Speed" value={speed ? round(speed) : '—'} unit={speed ? 'km/h' : undefined} />
              <Stat label="Est. calories" value={calc?.kcal ?? 0} accent />
            </Card>
            <EstimateNote>
              <Flame size={11} className="inline" /> Calories are an estimate using {calc?.method === 'heart-rate' ? 'your heart rate, age, sex and weight (Keytel formula)' : calc?.method === 'MET' ? 'MET values × your logged body weight' : 'MET values with a default 70 kg body weight — log your weight in Progress for a better estimate'}.
            </EstimateNote>

            <div className="flex gap-2">
              {draft.id && (
                <Button variant="danger" icon={Trash2} onClick={async () => {
                  if (!(await confirm({ title: 'Delete session?', confirm: 'Delete', danger: true }))) return;
                  if (await run(() => db.cardio.delete(draft.id!), 'Session deleted')) setDraft(null);
                }}>Delete</Button>
              )}
              <Button className="flex-1" icon={Timer} disabled={draft.durationMin <= 0} onClick={save}>{draft.id ? 'Save changes' : 'Save session'}</Button>
            </div>
          </div>
        )}
      </Sheet>
    </Page>
  );
}

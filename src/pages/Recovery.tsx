import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BedDouble, HeartPulse, Moon, Plus, Trash2 } from 'lucide-react';
import { db } from '../db/db';
import { MUSCLE_LABEL, MUSCLES } from '../db/exerciseLibrary';
import type { RecoveryLog } from '../db/types';
import { useCoachData } from '../hooks/useData';
import { suggestNextWorkout } from '../coach/engine';
import { addDays, dayKey, fmtDate, relativeDay } from '../lib/date';
import { estimateRecovery, recoveryLabelColor, round } from '../lib/fitness';
import { BarsChart, ChartEmpty, TrendChart } from '../components/charts';
import { useFeedback, useSafeAction } from '../components/feedback';
import {
  Badge, Button, Card, Chip, Empty, EstimateNote, Field, LoadingPage, NumInput, Page, PageHeader, Rating, Ring, Section, Sheet, Stat, cx,
} from '../components/ui';

function blank(date = dayKey()): RecoveryLog {
  return { date, sleepHours: 7.5, sleepQuality: 3, fatigue: 2, soreness: 2, sorenessAreas: [] };
}

export default function Recovery() {
  const data = useCoachData();
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState<RecoveryLog | null>(null);
  const run = useSafeAction();
  const { confirm } = useFeedback();

  const logs = useMemo(() => [...(data?.recovery ?? [])].sort((a, b) => b.date.localeCompare(a.date)), [data]);
  const todayLog = logs.find((l) => l.date === dayKey());

  useEffect(() => {
    if (params.get('new') && data) { setDraft(todayLog ? { ...todayLog } : blank()); setParams({}, { replace: true }); }
  }, [params, setParams, data, todayLog]);

  if (!data) return <LoadingPage />;
  const est = estimateRecovery(data.recovery, data.workouts, data.cardio);
  const next = suggestNextWorkout(data);
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const k = dayKey(addDays(new Date(), i - 13));
    const l = logs.find((x) => x.date === k);
    return { day: fmtDate(k, { day: 'numeric' }), sleep: l?.sleepHours ?? 0 };
  });
  const rhr = [...logs].reverse().filter((l) => l.restingHr).slice(-30).map((l) => ({ date: fmtDate(l.date), bpm: l.restingHr! }));
  const avgSleep = logs.slice(0, 7).length ? round(logs.slice(0, 7).reduce((a, l) => a + l.sleepHours, 0) / logs.slice(0, 7).length) : null;

  const save = async () => {
    if (!draft) return;
    const ok = await run(async () => {
      const existing = await db.recovery.where('date').equals(draft.date).first();
      const { id: _id, ...rest } = draft;
      void _id;
      if (existing) await db.recovery.put({ ...rest, id: existing.id });
      else await db.recovery.add(rest);
    }, 'Recovery logged');
    if (ok) setDraft(null);
  };

  return (
    <Page>
      <PageHeader title="Recovery" subtitle="Readiness" back action={<Button size="sm" icon={Plus} onClick={() => setDraft(todayLog ? { ...todayLog } : blank())}>{todayLog ? 'Edit today' : 'Log'}</Button>} />

      <Card>
        {est ? (
          <div className="flex items-center gap-5">
            <Ring value={est.score} max={100} size={124} stroke={11} color={recoveryLabelColor(est.score)}>
              <div><p className="tabular font-display text-4xl font-bold leading-none">{est.score}</p><p className="mt-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: recoveryLabelColor(est.score) }}>{est.label}</p></div>
            </Ring>
            <div className="flex-1 space-y-1">
              {est.factors.map((f) => (
                <div key={f.name} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-mute">{f.name}</span>
                  <span className={cx('tabular font-semibold', f.impact > 0 ? 'text-lime' : f.impact < 0 ? 'text-rose' : 'text-faint')}>{f.impact > 0 ? '+' : ''}{f.impact}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-card-2 text-faint"><Moon size={26} /></span>
            <div className="flex-1">
              <p className="font-semibold">No recent log</p>
              <p className="text-sm text-mute">Log last night's sleep, fatigue and soreness to get a recovery estimate.</p>
            </div>
          </div>
        )}
        <EstimateNote>Recovery score is a rule-based estimate (base 70, adjusted by your inputs and the last 48 h of training). It is not a medical measurement.</EstimateNote>
      </Card>

      <Section title="Recommendation">
        <Card className={cx(next.kind === 'rest' && 'border-amber/40')}>
          <div className="flex items-center gap-2">
            <Badge tone={next.kind === 'rest' ? 'amber' : next.kind === 'active-recovery' ? 'sky' : 'lime'}>{next.kind === 'rest' ? 'Rest day' : next.kind === 'active-recovery' ? 'Go easy' : 'Good to train'}</Badge>
            <p className="font-semibold">{next.title}</p>
          </div>
          <ul className="mt-2 space-y-1">
            {next.reasons.map((r, i) => <li key={i} className="flex gap-2 text-sm text-mute"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-lime" />{r}</li>)}
          </ul>
        </Card>
      </Section>

      <Section title="Sleep · last 14 days">
        <Card>
          <div className="mb-2 grid grid-cols-2 gap-3">
            <Stat label="7-day average" value={avgSleep ?? '—'} unit={avgSleep ? 'h' : undefined} accent />
            <Stat label="Last night" value={logs[0] && logs[0].date >= dayKey(addDays(new Date(), -1)) ? logs[0].sleepHours : '—'} unit="h" />
          </div>
          {last14.some((d) => d.sleep > 0) ? <BarsChart data={last14} x="day" y="sleep" unit="h" name="Sleep" fmt={(v) => String(round(v))} /> : <ChartEmpty>No sleep logged in the last two weeks.</ChartEmpty>}
        </Card>
      </Section>

      <Section title="Resting heart rate">
        <Card>
          {rhr.length >= 2 ? <TrendChart data={rhr} x="date" y="bpm" unit="bpm" name="Resting HR" domain={['dataMin - 3', 'dataMax + 3']} /> : <ChartEmpty>Enter resting HR (e.g. from your watch or a morning pulse count) to track it.</ChartEmpty>}
          <p className="mt-1 text-[11px] text-faint">A resting HR several beats above your usual can indicate fatigue, stress or illness.</p>
        </Card>
      </Section>

      <Section title="History">
        {logs.length === 0 ? <Empty icon={BedDouble} title="No recovery logs" text="A 20-second daily check-in powers your readiness estimate." /> : (
          <div className="space-y-2">
            {logs.slice(0, 30).map((l) => (
              <Card key={l.id} onClick={() => setDraft({ ...l })} className="flex items-center gap-3 !py-3">
                <BedDouble size={18} className="text-sky" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.sleepHours} h sleep <span className="font-normal text-mute">· quality {l.sleepQuality}/5</span></p>
                  <p className="truncate text-xs text-mute">Fatigue {l.fatigue}/5 · Soreness {l.soreness}/5{l.restingHr ? ` · ${l.restingHr} bpm` : ''}{l.sorenessAreas.length ? ` · ${l.sorenessAreas.map((m) => MUSCLE_LABEL[m]).join(', ')}` : ''}</p>
                </div>
                <span className="text-xs text-faint">{relativeDay(l.date)}</span>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Sheet open={!!draft} onClose={() => setDraft(null)} title="Recovery check-in">
        {draft && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date"><input type="date" className="field" value={draft.date} max={dayKey()} onChange={(e) => setDraft({ ...draft, date: e.target.value || dayKey() })} /></Field>
              <Field label="Sleep (hours)"><NumInput value={draft.sleepHours} onChange={(v) => setDraft({ ...draft, sleepHours: Math.min(24, v ?? 0) })} /></Field>
            </div>
            <Field label="Sleep quality"><Rating value={draft.sleepQuality} onChange={(v) => setDraft({ ...draft, sleepQuality: v })} labels={['Poor', 'Excellent']} /></Field>
            <Field label="Fatigue"><Rating value={draft.fatigue} onChange={(v) => setDraft({ ...draft, fatigue: v })} labels={['Fresh', 'Exhausted']} /></Field>
            <Field label="Muscle soreness"><Rating value={draft.soreness} onChange={(v) => setDraft({ ...draft, soreness: v })} labels={['None', 'Very sore']} /></Field>
            <Field label="Sore areas">
              <div className="flex flex-wrap gap-1.5">
                {MUSCLES.map((m) => {
                  const on = draft.sorenessAreas.includes(m);
                  return <Chip key={m} active={on} onClick={() => setDraft({ ...draft, sorenessAreas: on ? draft.sorenessAreas.filter((x) => x !== m) : [...draft.sorenessAreas, m] })}>{MUSCLE_LABEL[m]}</Chip>;
                })}
              </div>
            </Field>
            <Field label="Resting heart rate (optional)" hint="Measure lying down right after waking, before coffee.">
              <div className="relative"><HeartPulse size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-rose" /><NumInput className="pl-10" value={draft.restingHr} placeholder="bpm" step="1" onChange={(v) => setDraft({ ...draft, restingHr: v && Math.round(v) })} /></div>
            </Field>
            <Field label="Notes"><input className="field" value={draft.notes ?? ''} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="Stress, illness, travel…" /></Field>
            <div className="flex gap-2">
              {draft.id && <Button variant="danger" icon={Trash2} onClick={async () => {
                if (!(await confirm({ title: 'Delete log?', confirm: 'Delete', danger: true }))) return;
                if (await run(() => db.recovery.delete(draft.id!), 'Log deleted')) setDraft(null);
              }}>Delete</Button>}
              <Button className="flex-1" onClick={save}>Save check-in</Button>
            </div>
          </div>
        )}
      </Sheet>
    </Page>
  );
}

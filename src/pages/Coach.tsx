import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bike, CalendarPlus, Dumbbell, Lightbulb, Moon, Play, Send, Sparkles, Trophy, Wand2 } from 'lucide-react';
import { db } from '../db/db';
import { setKV } from '../db/kv';
import { MUSCLE_LABEL } from '../db/exerciseLibrary';
import type { Experience, Goal } from '../db/types';
import { useCoachData } from '../hooks/useData';
import {
  answer, generateProgram, suggestNextWorkout, type Block, type CoachData, type NextWorkout, type Program,
} from '../coach/engine';
import { addDays, dayKey, startOfDay, startOfWeek } from '../lib/date';
import { exerciseName } from '../lib/exercises';
import { CARDIO_LABEL, recoveryLabelColor, round } from '../lib/fitness';
import { hasActiveSession, startSession } from '../lib/session';
import { useFeedback, useSafeAction } from '../components/feedback';
import { Badge, Button, Card, EstimateNote, Field, LoadingPage, Page, PageHeader, Ring, Section, Segmented, cx } from '../components/ui';

interface Msg { from: 'user' | 'coach'; text: string; blocks?: Block[] }

const PROMPTS = ['What should I train today?', 'Do I need a rest day?', 'Progressive overload', 'Make me a hybrid program', 'Explain Romanian deadlift', 'Weekly summary', 'Cardio this week'];

const GOALS: { value: Goal; label: string }[] = [
  { value: 'strength', label: 'Strength' }, { value: 'hypertrophy', label: 'Muscle' }, { value: 'fat_loss', label: 'Fat loss' },
  { value: 'endurance', label: 'Endurance' }, { value: 'hybrid', label: 'Hybrid' }, { value: 'general', label: 'General' },
];

function loadMsgs(): Msg[] {
  try { return JSON.parse(sessionStorage.getItem('coachChat') ?? '[]') as Msg[]; } catch { return []; }
}

export default function Coach() {
  const data = useCoachData();
  const [msgs, setMsgs] = useState<Msg[]>(loadMsgs);
  const [input, setInput] = useState('');
  const [goal, setGoal] = useState<Goal | null>(null);
  const [days, setDays] = useState<number | null>(null);
  const [exp, setExp] = useState<Experience | null>(null);
  const [program, setProgram] = useState<Program | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { sessionStorage.setItem('coachChat', JSON.stringify(msgs.slice(-30))); } catch { /* ignore */ }
  }, [msgs]);

  if (!data) return <LoadingPage />;
  const next = suggestNextWorkout(data);

  const ask = (q: string) => {
    const text = q.trim();
    if (!text) return;
    const reply = answer(text, data);
    setMsgs((m) => [...m, { from: 'user', text }, { from: 'coach', text: reply.text, blocks: reply.blocks }]);
    setInput('');
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50);
  };

  return (
    <Page>
      <PageHeader title="Coach" subtitle="Offline · on-device" />

      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-lime/10 blur-3xl" />
        <Badge><Sparkles size={11} /> Today</Badge>
        <NextCard next={next} data={data} />
      </Card>

      <Section title="Ask the coach">
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
          {PROMPTS.map((p) => (
            <button key={p} onClick={() => ask(p)} className="h-9 shrink-0 rounded-full border border-line bg-card px-3.5 text-sm text-mute active:scale-95">{p}</button>
          ))}
        </div>
        <div className="mt-2 space-y-3">
          {msgs.map((m, i) => (
            <div key={i} className={cx('flex animate-fade-up', m.from === 'user' ? 'justify-end' : 'justify-start')}>
              {m.from === 'user' ? (
                <p className="max-w-[80%] rounded-2xl rounded-br-md bg-lime px-3.5 py-2 text-sm font-medium text-bg">{m.text}</p>
              ) : (
                <div className="w-full max-w-[95%] space-y-2">
                  <p className="flex gap-2 text-sm"><Sparkles size={15} className="mt-0.5 shrink-0 text-lime" />{m.text}</p>
                  {m.blocks?.map((b, j) => <BlockView key={j} block={b} data={data} />)}
                </div>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
          <input className="field" placeholder="Ask about training, recovery, exercises…" value={input} onChange={(e) => setInput(e.target.value)} aria-label="Ask the coach" />
          <Button type="submit" aria-label="Send" className="w-12 shrink-0 !px-0" disabled={!input.trim()}><Send size={18} /></Button>
        </form>
        {msgs.length > 0 && <button className="mt-2 text-xs text-faint" onClick={() => setMsgs([])}>Clear conversation</button>}
      </Section>

      <Section title="Program generator">
        <Card className="space-y-4">
          <Field label="Goal">
            <div className="grid grid-cols-3 gap-1.5">
              {GOALS.map((g) => (
                <button key={g.value} onClick={() => setGoal(g.value)} className={cx('h-10 rounded-xl border text-sm font-semibold', (goal ?? data.profile.goal) === g.value ? 'border-lime bg-lime text-bg' : 'border-line bg-card-2 text-mute')}>{g.label}</button>
              ))}
            </div>
          </Field>
          <Field label="Days per week">
            <Segmented value={String(days ?? Math.min(6, Math.max(2, data.profile.weeklyGoal)))} onChange={(v) => setDays(Number(v))} options={[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))} />
          </Field>
          <Field label="Experience">
            <Segmented value={exp ?? data.profile.experience} onChange={setExp} options={[{ value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced' }]} />
          </Field>
          <Button icon={Wand2} className="w-full" onClick={() => setProgram(generateProgram(goal ?? data.profile.goal, days ?? data.profile.weeklyGoal, exp ?? data.profile.experience))}>Generate program</Button>
        </Card>
        {program && <div className="mt-3"><ProgramView program={program} /></div>}
      </Section>

      <EstimateNote>
        The coach is rule-based and runs entirely on your phone. It only uses data you've logged and established training guidelines; all numbers are estimates, not medical advice.
        If you have pain, injury or a medical condition, consult a professional.
      </EstimateNote>
    </Page>
  );
}

function NextCard({ next, data }: { next: NextWorkout; data: CoachData }) {
  const nav = useNavigate();
  const { confirm } = useFeedback();
  const run = useSafeAction();
  const Icon = next.kind === 'gym' ? Dumbbell : next.kind === 'cardio' ? Bike : Moon;

  const start = async () => {
    if (next.kind === 'cardio' || next.kind === 'active-recovery') { nav('/cardio?new=1'); return; }
    if (await hasActiveSession() && !(await confirm({ title: 'Replace current workout?', confirm: 'Replace', danger: true }))) return;
    const plan = data.plans.find((p) => p.id === next.planId);
    const ok = await run(async () => {
      if (plan) await startSession(plan, next.planDay ?? 0);
      else await setKV('activeSession', {
        startedAt: new Date().toISOString(), name: next.title,
        exercises: (next.exercises ?? []).map((e) => ({ exerciseId: e.exerciseId, targetReps: e.reps, sets: Array.from({ length: e.sets }, () => ({ weight: e.weight ?? 0, reps: e.reps, done: false })) })),
      });
    });
    if (ok) nav('/gym/session');
  };

  return (
    <div className="mt-2">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lime/12 text-lime"><Icon size={22} /></span>
        <p className="flex-1 font-display text-2xl font-bold leading-tight">{next.title}</p>
      </div>
      <ul className="mt-3 space-y-1.5">
        {next.reasons.map((r, i) => <li key={i} className="flex gap-2 text-sm text-mute"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-lime" />{r}</li>)}
      </ul>
      {next.cardio && <p className="mt-3 rounded-2xl bg-card-2 p-3 text-sm">{CARDIO_LABEL[next.cardio.type]} · {next.cardio.minutes} min — {next.cardio.description}</p>}
      {next.exercises && (
        <div className="mt-3 divide-y divide-line/60 rounded-2xl bg-card-2 px-3">
          {next.exercises.map((e) => (
            <div key={e.exerciseId} className="py-2.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <Link to={`/gym/exercise/${e.exerciseId}`} className="truncate font-semibold">{e.name}</Link>
                <span className="tabular shrink-0 font-semibold text-lime">{e.sets}×{e.reps}{e.weight ? ` @ ${e.weight} kg` : ''}</span>
              </div>
              <p className="mt-0.5 text-xs text-faint">{e.message}</p>
            </div>
          ))}
        </div>
      )}
      {next.kind !== 'rest' && <Button icon={Play} className="mt-4 w-full" onClick={start}>{next.kind === 'gym' ? 'Start this workout' : 'Log cardio'}</Button>}
      <EstimateNote>Suggestion is an estimate from your logged training, recovery and calendar.</EstimateNote>
    </div>
  );
}

function ProgramView({ program }: { program: Program }) {
  const run = useSafeAction();
  const { confirm } = useFeedback();
  const nav = useNavigate();
  const [weeks, setWeeks] = useState(4);

  const save = async () => {
    const ok = await confirm({ title: 'Save program?', text: `Creates one plan with ${program.days.filter((d) => d.kind === 'gym').length} training days and schedules ${weeks} weeks in your calendar starting today.`, confirm: 'Save' });
    if (!ok) return;
    const done = await run(async () => {
      await db.transaction('rw', [db.plans, db.schedule], async () => {
        // One multi-day plan holding every strength day of the program
        const gymDays = program.days.filter((d) => d.kind === 'gym' && d.exercises);
        const dayIndexOf = new Map(gymDays.map((d, i) => [d, i]));
        const planId = gymDays.length
          ? ((await db.plans.add({
            name: program.name, description: program.summary, createdAt: new Date().toISOString(),
            days: gymDays.map((d) => ({ name: d.title, exercises: d.exercises! })),
          })) as number)
          : undefined;
        const today = startOfDay();
        const w0 = startOfWeek();
        for (let w = 0; w < weeks; w++) {
          for (let i = 0; i < program.days.length; i++) {
            const date = addDays(w0, w * 7 + program.weekdays[i] - 1);
            if (date < today) continue;
            const d = program.days[i];
            await db.schedule.add({
              date: dayKey(date), kind: d.kind, title: d.title,
              planId: d.kind === 'gym' ? planId : undefined, planDay: dayIndexOf.get(d), done: false,
              notes: d.cardio ? `${CARDIO_LABEL[d.cardio.type]} ${d.cardio.minutes} min — ${d.cardio.description}` : (w === weeks - 1 && weeks >= 4 ? 'Lighter week: ~40% fewer sets' : undefined),
            });
          }
        }
      });
    }, 'Program saved to plans & calendar');
    if (done) nav('/calendar');
  };

  const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return (
    <Card className="space-y-3">
      <div>
        <p className="font-display text-xl font-bold">{program.name}</p>
        <p className="text-xs text-mute">{program.summary}</p>
      </div>
      {program.days.map((d, i) => (
        <div key={i} className="rounded-2xl bg-card-2 p-3">
          <div className="flex items-center gap-2">
            <Badge tone={d.kind === 'gym' ? 'lime' : 'sky'}>{WD[program.weekdays[i] - 1]}</Badge>
            <p className="font-semibold">{d.title}</p>
            <span className="ml-auto text-xs text-faint">{d.focus}</span>
          </div>
          {d.exercises && (
            <ul className="mt-2 space-y-1 text-sm">
              {d.exercises.map((e) => <li key={e.exerciseId} className="flex justify-between gap-2"><span className="truncate text-mute">{exerciseName(e.exerciseId)}</span><span className="tabular shrink-0">{e.sets}×{e.reps}</span></li>)}
            </ul>
          )}
          {d.cardio && <p className="mt-1.5 text-sm text-mute">{d.cardio.description}</p>}
        </div>
      ))}
      <ul className="space-y-1">
        {program.notes.map((n, i) => <li key={i} className="flex gap-2 text-xs text-mute"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-lime" />{n}</li>)}
      </ul>
      <div className="flex items-center gap-2">
        <select className="field !w-32" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} aria-label="Weeks to schedule">
          {[1, 2, 4, 6, 8].map((n) => <option key={n} value={n}>{n} week{n > 1 ? 's' : ''}</option>)}
        </select>
        <Button icon={CalendarPlus} className="flex-1" onClick={save}>Save & schedule</Button>
      </div>
    </Card>
  );
}

function BlockView({ block, data }: { block: Block; data: CoachData }) {
  switch (block.type) {
    case 'next': return <Card><NextCard next={block.next} data={data} /></Card>;
    case 'program': return <ProgramView program={block.program} />;
    case 'list':
      return (
        <Card className="space-y-2 !py-3">
          {block.items.map((t, i) => <p key={i} className="flex gap-2 text-sm text-mute"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-lime" />{t}</p>)}
        </Card>
      );
    case 'overload':
      return (
        <Card className="divide-y divide-line/60 !py-1">
          {block.items.map((a) => (
            <div key={a.exerciseId} className="py-2.5">
              <div className="flex items-center justify-between gap-2">
                <Link to={`/gym/exercise/${a.exerciseId}`} className="font-semibold">{a.name}</Link>
                <Badge tone={a.action === 'increase' ? 'lime' : a.action === 'deload' ? 'rose' : 'amber'}>{a.action}</Badge>
              </div>
              <p className="mt-1 text-sm text-mute">{a.message}</p>
              {a.basis && <p className="mt-0.5 text-xs text-faint">{a.basis}</p>}
            </div>
          ))}
        </Card>
      );
    case 'exercise': {
      const { exercise: ex, record, advice } = block;
      return (
        <Card>
          <Link to={`/gym/exercise/${ex.id}`} className="font-display text-lg font-bold text-lime">{ex.name}</Link>
          <p className="text-xs text-mute">{MUSCLE_LABEL[ex.muscle]}{ex.secondary.length ? ` + ${ex.secondary.map((m) => MUSCLE_LABEL[m]).join(', ')}` : ''} · {ex.equipment}</p>
          <ol className="mt-3 space-y-2">
            {ex.steps.map((s, i) => <li key={i} className="flex gap-2 text-sm"><span className="tabular text-lime">{i + 1}.</span><span className="text-ink/90">{s}</span></li>)}
          </ol>
          {ex.tips && <p className="mt-3 flex gap-2 text-sm text-mute"><Lightbulb size={15} className="mt-0.5 shrink-0 text-amber" />{ex.tips}</p>}
          {record && <p className="mt-3 flex items-center gap-2 text-sm"><Trophy size={14} className="text-amber" /> Your best: {record.maxWeight} kg · e1RM ~{round(record.bestE1rm)} kg</p>}
          {advice && <p className="mt-1 text-sm text-mute">Next: {advice.message}</p>}
        </Card>
      );
    }
    case 'recovery': {
      const e = block.estimate;
      return (
        <Card>
          {e ? (
            <div className="flex items-center gap-4">
              <Ring value={e.score} max={100} size={80} stroke={8} color={recoveryLabelColor(e.score)}>
                <span className="tabular font-display text-2xl font-bold">{e.score}</span>
              </Ring>
              <div className="flex-1 space-y-0.5">
                {e.factors.map((f) => (
                  <p key={f.name} className="flex justify-between text-xs"><span className="text-mute">{f.name}</span><span className={cx('tabular font-semibold', f.impact >= 0 ? 'text-lime' : 'text-rose')}>{f.impact >= 0 ? '+' : ''}{f.impact}</span></p>
                ))}
              </div>
            </div>
          ) : <p className="text-sm text-mute">No recent recovery log.</p>}
          <ul className="mt-3 space-y-1.5">
            {block.advice.map((a, i) => <li key={i} className="flex gap-2 text-sm text-mute"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-lime" />{a}</li>)}
          </ul>
          <Link to="/recovery" className="mt-3 inline-block text-sm font-semibold text-lime">Open Recovery →</Link>
        </Card>
      );
    }
  }
}

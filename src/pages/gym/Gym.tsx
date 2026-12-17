import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ClipboardList, Dumbbell, History, Pencil, Play, Plus, Trophy } from 'lucide-react';
import { useFeedback, useSafeAction } from '../../components/feedback';
import { ExerciseList } from '../../components/ExercisePicker';
import { BarsChart, ChartEmpty } from '../../components/charts';
import { Badge, Bar, Button, Card, Empty, LoadingPage, Page, PageHeader, Section, Segmented, Stat, cx } from '../../components/ui';
import { MUSCLE_LABEL, MUSCLES } from '../../db/exerciseLibrary';
import type { Plan } from '../../db/types';
import { usePlans, useWorkouts } from '../../hooks/useData';
import { addDays, fmtDuration, relativeDay, startOfWeek } from '../../lib/date';
import { exerciseName } from '../../lib/exercises';
import { computeRecords, round, setsPerMuscle, weekKeyRange, workoutSetCount, workoutVolume } from '../../lib/fitness';
import { hasActiveSession, startSession } from '../../lib/session';
import { nextPlanDay } from '../../lib/plans';
import { useActiveSession } from '../../db/kv';

type Tab = 'plans' | 'history' | 'library' | 'stats';

export default function Gym() {
  const [tab, setTab] = useState<Tab>(() => { try { return (sessionStorage.getItem('gymTab') as Tab) || 'plans'; } catch { return 'plans'; } });
  const setTabP = (t: Tab) => { setTab(t); try { sessionStorage.setItem('gymTab', t); } catch { /* ignore */ } };
  const workouts = useWorkouts();
  const plans = usePlans();
  const active = useActiveSession();
  const nav = useNavigate();
  const { confirm } = useFeedback();
  const run = useSafeAction();

  const begin = async (plan?: Plan, dayIndex = 0) => {
    if (await hasActiveSession()) {
      const ok = await confirm({ title: 'Workout in progress', text: 'Resume your current workout instead? Starting a new one will discard it.', confirm: 'Start new', danger: true });
      if (!ok) { nav('/gym/session'); return; }
    }
    await run(() => startSession(plan, dayIndex));
    nav('/gym/session');
  };

  if (!workouts || !plans) return <LoadingPage />;

  return (
    <Page>
      <PageHeader title="Gym" subtitle="Strength training" />
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lime/15 blur-3xl" />
        <p className="text-sm text-mute">{active ? 'You have a workout in progress' : 'Ready to lift?'}</p>
        <p className="mt-1 font-display text-2xl font-bold">{active ? active.name : 'Start a workout'}</p>
        <div className="mt-4 flex gap-2">
          {active ? (
            <Button icon={Play} className="flex-1" onClick={() => nav('/gym/session')}>Resume</Button>
          ) : (
            <Button icon={Play} className="flex-1" onClick={() => begin()}>Quick start</Button>
          )}
          <Button variant="secondary" icon={Plus} onClick={() => nav('/gym/plan/new')}>New plan</Button>
        </div>
      </Card>

      <Segmented
        className="mt-5"
        value={tab}
        onChange={setTabP}
        options={[{ value: 'plans', label: 'Plans' }, { value: 'history', label: 'History' }, { value: 'library', label: 'Library' }, { value: 'stats', label: 'Stats' }]}
      />

      {tab === 'plans' && (
        <Section>
          {plans.length === 0 ? (
            <Empty icon={ClipboardList} title="No workout plans yet" text="Create a plan or let the Coach generate a program for you." action={<Button icon={Plus} onClick={() => nav('/gym/plan/new')}>Create plan</Button>} />
          ) : (
            <div className="space-y-2.5">
              {plans.map((p) => {
                const next = nextPlanDay(p, workouts);
                return (
                  <Card key={p.id} className="!p-3.5">
                    <button className="w-full text-left" onClick={() => nav(`/gym/plan/${p.id}`)}>
                      <div className="flex items-center gap-2">
                        <p className="min-w-0 flex-1 truncate font-display text-lg font-bold">{p.name}</p>
                        <Badge tone="mute">{p.days.length} day{p.days.length === 1 ? '' : 's'}</Badge>
                        <Pencil size={15} className="text-faint" />
                      </div>
                      {p.description && <p className="text-xs text-mute">{p.description}</p>}
                    </button>
                    <div className="mt-2.5 space-y-1.5">
                      {p.days.map((d, i) => (
                        <div key={i} className={cx('flex items-center gap-3 rounded-2xl px-3 py-2.5', i === next ? 'bg-lime/10 ring-1 ring-lime/30' : 'bg-card-2')}>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2 text-sm font-semibold">
                              <span className="truncate">{d.name}</span>
                              {p.days.length > 1 && i === next && <Badge>Next</Badge>}
                            </p>
                            <p className="truncate text-xs text-faint">
                              {d.exercises.length ? d.exercises.map((e) => `${exerciseName(e.exerciseId)} ${e.sets}×${e.reps}${e.weight != null ? ` @${e.weight}kg` : ''}`).join(' · ') : 'No exercises'}
                            </p>
                          </div>
                          <Button size="sm" variant={i === next ? 'primary' : 'secondary'} icon={Play} disabled={!d.exercises.length} onClick={() => begin(p, i)} aria-label={`Start ${d.name}`}>Start</Button>
                        </div>
                      ))}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </Section>
      )}

      {tab === 'history' && (
        <Section>
          {workouts.length === 0 ? (
            <Empty icon={History} title="No workouts logged" text="Finished workouts appear here with volume, sets and personal records." />
          ) : (
            <div className="space-y-2">
              {workouts.map((w) => (
                <Card key={w.id} onClick={() => nav(`/gym/workout/${w.id}`)} className="flex items-center gap-3 !py-3">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-lime/12 text-lime"><Dumbbell size={19} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{w.name}</p>
                    <p className="text-xs text-mute">{relativeDay(w.date)} · {fmtDuration(w.durationSec)} · {workoutSetCount(w)} sets · {Math.round(workoutVolume(w)).toLocaleString()} kg</p>
                  </div>
                  <ChevronRight size={18} className="text-faint" />
                </Card>
              ))}
            </div>
          )}
        </Section>
      )}

      {tab === 'library' && (
        <Section>
          <ExerciseList onPick={(e) => nav(`/gym/exercise/${e.id}`)} />
        </Section>
      )}

      {tab === 'stats' && <GymStats workouts={workouts} />}
    </Page>
  );
}

function GymStats({ workouts }: { workouts: NonNullable<ReturnType<typeof useWorkouts>> }) {
  const nav = useNavigate();
  const { weekly, records, muscleSets, thisWeekVol } = useMemo(() => {
    const weeks = weekKeyRange(8);
    const weekly = weeks.map(({ start, label }) => {
      const end = addDays(start, 7);
      const ws = workouts.filter((w) => new Date(w.date) >= start && new Date(w.date) < end);
      return { week: label, volume: Math.round(ws.reduce((a, w) => a + workoutVolume(w), 0)) };
    });
    const records = [...computeRecords(workouts).values()].sort((a, b) => b.bestE1rmDate.localeCompare(a.bestE1rmDate));
    const muscleSets = setsPerMuscle(workouts, startOfWeek());
    return { weekly, records, muscleSets, thisWeekVol: weekly[weekly.length - 1]?.volume ?? 0 };
  }, [workouts]);
  const maxSets = Math.max(20, ...Object.values(muscleSets));

  return (
    <>
      <Section title="Weekly training volume">
        <Card>
          <Stat label="This week" value={thisWeekVol.toLocaleString()} unit="kg lifted" accent />
          {weekly.some((w) => w.volume > 0) ? (
            <div className="mt-3"><BarsChart data={weekly} x="week" y="volume" unit="kg" name="Volume" /></div>
          ) : <ChartEmpty>Log workouts to see weekly volume.</ChartEmpty>}
        </Card>
      </Section>

      <Section title="Sets per muscle · this week">
        <Card className="space-y-2.5">
          {MUSCLES.map((m) => (
            <div key={m} className="flex items-center gap-3">
              <span className="w-24 text-sm text-mute">{MUSCLE_LABEL[m]}</span>
              <Bar className="flex-1" value={muscleSets[m] ?? 0} max={maxSets} color={(muscleSets[m] ?? 0) >= 10 ? 'bg-lime' : 'bg-lime/50'} />
              <span className="tabular w-8 text-right text-sm font-semibold">{round(muscleSets[m] ?? 0)}</span>
            </div>
          ))}
          <p className="pt-1 text-[11px] text-faint">Secondary muscles count as ½ set. ~10–20 hard sets per muscle per week is a common hypertrophy range.</p>
        </Card>
      </Section>

      <Section title="Personal records">
        {records.length === 0 ? (
          <Empty icon={Trophy} title="No records yet" text="Your heaviest lifts and best estimated 1RMs will appear here." />
        ) : (
          <div className="space-y-2">
            {records.map((r) => (
              <Card key={r.exerciseId} onClick={() => nav(`/gym/exercise/${r.exerciseId}`)} className="flex items-center gap-3 !py-3">
                <Trophy size={18} className="text-amber" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{exerciseName(r.exerciseId)}</p>
                  <p className="text-xs text-mute">Best set {r.bestE1rmSet.weight} kg × {r.bestE1rmSet.reps} · {relativeDay(r.bestE1rmDate)}</p>
                </div>
                <div className="text-right">
                  <p className="tabular font-bold">{r.maxWeight} kg</p>
                  <p className="tabular text-[11px] text-faint">e1RM ~{round(r.bestE1rm)}</p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Lightbulb, Trash2, Trophy } from 'lucide-react';
import { db } from '../../db/db';
import { MUSCLE_LABEL } from '../../db/exerciseLibrary';
import { useWorkouts } from '../../hooks/useData';
import { exerciseLookup } from '../../lib/exercises';
import { computeRecords, doneSets, e1rm, round } from '../../lib/fitness';
import { fmtDate, relativeDay } from '../../lib/date';
import { overloadAdvice } from '../../coach/engine';
import { ChartEmpty, TrendChart } from '../../components/charts';
import { useFeedback, useSafeAction } from '../../components/feedback';
import { Badge, Button, Card, Empty, EstimateNote, LoadingPage, Page, PageHeader, Section, Stat } from '../../components/ui';

export default function ExerciseDetail() {
  const { id = '' } = useParams();
  const ex = exerciseLookup(id);
  const workouts = useWorkouts();
  const nav = useNavigate();
  const { confirm } = useFeedback();
  const run = useSafeAction();

  const { sessions, record, chart } = useMemo(() => {
    const ws = (workouts ?? []).filter((w) => w.exercises.some((e) => e.exerciseId === id && doneSets(e.sets).length));
    const sessions = ws.map((w) => ({ w, sets: doneSets(w.exercises.find((e) => e.exerciseId === id)!.sets) }));
    const chart = [...sessions].reverse().map(({ w, sets }) => ({
      date: fmtDate(w.date), e1rm: round(Math.max(...sets.map((s) => e1rm(s.weight, s.reps)))),
    }));
    return { sessions, record: computeRecords(ws).get(id), chart };
  }, [workouts, id]);

  if (!workouts) return <LoadingPage />;
  if (!ex) return <Page><PageHeader title="Exercise" back /><Empty icon={Trophy} title="Exercise not found" text="It may have been deleted." /></Page>;
  const advice = overloadAdvice(id, workouts);

  return (
    <Page>
      <PageHeader title={ex.name} subtitle={MUSCLE_LABEL[ex.muscle]} back />
      <div className="flex flex-wrap gap-1.5">
        <Badge>{MUSCLE_LABEL[ex.muscle]}</Badge>
        {ex.secondary.map((m) => <Badge key={m} tone="mute">{MUSCLE_LABEL[m]}</Badge>)}
        <Badge tone="sky">{ex.equipment}</Badge>
        <Badge tone="amber">{ex.compound ? 'Compound' : 'Isolation'}</Badge>
      </div>

      <Section title="How to perform">
        <Card>
          {ex.steps.length ? (
            <ol className="space-y-3">
              {ex.steps.map((s, i) => (
                <li key={i} className="flex gap-3 text-sm leading-relaxed">
                  <span className="tabular grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lime/15 text-xs font-bold text-lime">{i + 1}</span>
                  <span className="text-ink/90">{s}</span>
                </li>
              ))}
            </ol>
          ) : <p className="text-sm text-mute">No instructions added for this custom exercise.</p>}
          {ex.tips && <p className="mt-4 flex gap-2 rounded-2xl bg-card-2 p-3 text-sm text-mute"><Lightbulb size={16} className="mt-0.5 shrink-0 text-amber" />{ex.tips}</p>}
        </Card>
      </Section>

      <Section title="Next session (coach)">
        <Card>
          <p className="text-sm">{advice.message}</p>
          {advice.basis && <p className="mt-1 text-xs text-faint">{advice.basis}</p>}
          <EstimateNote>Suggestion based on double progression from your logged sets — adjust to how you feel.</EstimateNote>
        </Card>
      </Section>

      <Section title="Records">
        {record ? (
          <Card className="grid grid-cols-3 gap-3">
            <Stat label="Heaviest" value={record.maxWeight} unit="kg" accent />
            <Stat label="Best e1RM" value={`~${round(record.bestE1rm)}`} unit="kg" sub="estimate" />
            <Stat label="Sessions" value={record.sessions} />
          </Card>
        ) : <Card className="text-sm text-mute">No sets logged yet for this exercise.</Card>}
      </Section>

      <Section title="Estimated 1RM trend">
        <Card>
          {chart.length >= 2 ? <TrendChart data={chart} x="date" y="e1rm" unit="kg" name="e1RM" /> : <ChartEmpty>Log this exercise at least twice to see a trend.</ChartEmpty>}
          <EstimateNote>e1RM uses the Epley formula (weight × (1 + reps/30)). It is an estimate, not a tested max.</EstimateNote>
        </Card>
      </Section>

      {sessions.length > 0 && (
        <Section title="History">
          <div className="space-y-2">
            {sessions.slice(0, 20).map(({ w, sets }) => (
              <Card key={w.id} onClick={() => nav(`/gym/workout/${w.id}`)} className="!py-3">
                <div className="flex justify-between text-sm"><span className="font-semibold">{w.name}</span><span className="text-faint">{relativeDay(w.date)}</span></div>
                <p className="tabular mt-1 text-xs text-mute">{sets.map((s) => `${s.weight}×${s.reps}`).join('  ·  ')}</p>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {ex.custom && (
        <Button variant="danger" icon={Trash2} className="mt-6 w-full" onClick={async () => {
          if (!(await confirm({ title: 'Delete custom exercise?', text: 'Logged history stays, but it will show as "Unknown exercise".', confirm: 'Delete', danger: true }))) return;
          if (await run(() => db.exercises.delete(ex.id), 'Exercise deleted')) nav(-1);
        }}>Delete custom exercise</Button>
      )}
    </Page>
  );
}

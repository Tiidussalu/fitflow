import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, Save } from 'lucide-react';
import { saveProfile, useProfile } from '../db/kv';
import type { Experience, Goal, Profile as P } from '../db/types';
import { useLatestWeight } from '../hooks/useData';
import { suggestTargets } from '../lib/fitness';
import { useFeedback, useSafeAction } from '../components/feedback';
import { Button, Card, EstimateNote, Field, LoadingPage, NumInput, Page, PageHeader, Section, Segmented } from '../components/ui';

const GOALS: { value: Goal; label: string }[] = [
  { value: 'strength', label: 'Get stronger' }, { value: 'hypertrophy', label: 'Build muscle' }, { value: 'fat_loss', label: 'Lose fat' },
  { value: 'endurance', label: 'Endurance' }, { value: 'hybrid', label: 'Hybrid (strength + cardio)' }, { value: 'general', label: 'General fitness' },
];

export default function Profile() {
  const stored = useProfile();
  const weight = useLatestWeight();
  const [p, setP] = useState<P | null>(null);
  const run = useSafeAction();
  const { toast } = useFeedback();

  useEffect(() => { if (stored && !p) setP(structuredClone(stored)); }, [stored, p]);
  if (!p || weight === undefined) return <LoadingPage />;

  const dirty = JSON.stringify(p) !== JSON.stringify(stored);
  const sug = suggestTargets(p, weight ?? undefined);
  const initials = (p.name || 'FF').split(/\s+/).map((s) => s[0]).join('').slice(0, 2).toUpperCase();

  return (
    <Page>
      <PageHeader title="Profile" back action={<Button size="sm" icon={Save} disabled={!dirty} onClick={() => run(() => saveProfile(p), 'Profile saved')}>Save</Button>} />

      <Card className="flex items-center gap-4">
        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-lime font-display text-2xl font-bold text-bg">{initials}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xl font-bold">{p.name || 'Athlete'}</p>
          <p className="text-sm text-mute">{weight ? `${weight} kg` : 'No weight logged'}{p.heightCm ? ` · ${p.heightCm} cm` : ''}{p.birthYear ? ` · ${new Date().getFullYear() - p.birthYear} y` : ''}</p>
          <Link to="/progress" className="text-xs font-semibold text-lime">Log weight →</Link>
        </div>
      </Card>
      <p className="mt-2 px-1 text-xs text-faint">No account, no sign-up. Your profile is stored only on this device.</p>

      <Section title="About you">
        <Card className="space-y-3">
          <Field label="Name"><input className="field" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Optional" /></Field>
          <Field label="Sex (used for calorie estimates)">
            <Segmented value={p.sex} onChange={(v) => setP({ ...p, sex: v })} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'unspecified', label: 'Prefer not' }]} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Birth year"><NumInput value={p.birthYear} step="1" placeholder="e.g. 1995" onChange={(v) => setP({ ...p, birthYear: v && Math.round(v) })} /></Field>
            <Field label="Height (cm)"><NumInput value={p.heightCm} placeholder="e.g. 178" onChange={(v) => setP({ ...p, heightCm: v })} /></Field>
          </div>
        </Card>
      </Section>

      <Section title="Training">
        <Card className="space-y-3">
          <Field label="Main goal">
            <select className="field" value={p.goal} onChange={(e) => setP({ ...p, goal: e.target.value as Goal })}>
              {GOALS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
          </Field>
          <Field label="Experience">
            <Segmented<Experience> value={p.experience} onChange={(v) => setP({ ...p, experience: v })} options={[{ value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced' }]} />
          </Field>
          <Field label="Weekly session goal (strength + cardio)">
            <Segmented value={String(p.weeklyGoal)} onChange={(v) => setP({ ...p, weeklyGoal: Number(v) })} options={[2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: String(n) }))} />
          </Field>
        </Card>
      </Section>

      <Section title="Daily nutrition targets">
        <Card className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Calories (kcal)"><NumInput value={p.targets.calories} step="10" onChange={(v) => setP({ ...p, targets: { ...p.targets, calories: Math.round(v ?? 0) } })} /></Field>
            <Field label="Water (ml)"><NumInput value={p.targets.waterMl} step="250" onChange={(v) => setP({ ...p, targets: { ...p.targets, waterMl: Math.round(v ?? 0) } })} /></Field>
            <Field label="Protein (g)"><NumInput value={p.targets.protein} onChange={(v) => setP({ ...p, targets: { ...p.targets, protein: Math.round(v ?? 0) } })} /></Field>
            <Field label="Carbs (g)"><NumInput value={p.targets.carbs} onChange={(v) => setP({ ...p, targets: { ...p.targets, carbs: Math.round(v ?? 0) } })} /></Field>
            <Field label="Fat (g)"><NumInput value={p.targets.fat} onChange={(v) => setP({ ...p, targets: { ...p.targets, fat: Math.round(v ?? 0) } })} /></Field>
          </div>
          {sug ? (
            <div className="rounded-2xl bg-card-2 p-3">
              <p className="text-sm">Suggested from your data: <b className="tabular">{sug.calories} kcal</b> · P {sug.protein} g · C {sug.carbs} g · F {sug.fat} g · {sug.waterMl / 1000} L water</p>
              <Button size="sm" variant="secondary" icon={Calculator} className="mt-2" onClick={() => { setP({ ...p, targets: { calories: sug.calories, protein: sug.protein, carbs: sug.carbs, fat: sug.fat, waterMl: sug.waterMl } }); toast('Targets filled in — tap Save to keep them'); }}>Use suggestion</Button>
              <EstimateNote>Estimate: Mifflin-St Jeor BMR ({sug.bmr} kcal) × activity factor from your weekly goal, adjusted for your goal. Individual needs vary — adjust based on your weight trend over 2–3 weeks.</EstimateNote>
            </div>
          ) : (
            <p className="text-xs text-faint">Add sex, birth year, height and a logged body weight to get suggested targets.</p>
          )}
        </Card>
      </Section>

      {dirty && <Button icon={Save} className="mt-6 w-full" onClick={() => run(() => saveProfile(p), 'Profile saved')}>Save profile</Button>}
    </Page>
  );
}

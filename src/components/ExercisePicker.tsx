import { useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { db } from '../db/db';
import { MUSCLE_LABEL, MUSCLES } from '../db/exerciseLibrary';
import type { Equipment, Exercise, MuscleGroup } from '../db/types';
import { allExercises } from '../lib/exercises';
import { useSafeAction } from './feedback';
import { Button, Chip, Field, Sheet, cx } from './ui';

export function ExerciseList({ onPick, selected, compact }: { onPick: (e: Exercise) => void; selected?: Set<string>; compact?: boolean }) {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'all'>('all');
  const list = useMemo(() => {
    const s = q.toLowerCase().trim();
    return allExercises()
      .filter((e) => (muscle === 'all' || e.muscle === muscle) && (!s || e.name.toLowerCase().includes(s)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [q, muscle]);
  return (
    <div>
      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
        <input className="field pl-10" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" />
      </div>
      <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
        <Chip active={muscle === 'all'} onClick={() => setMuscle('all')}>All</Chip>
        {MUSCLES.map((m) => <Chip key={m} active={muscle === m} onClick={() => setMuscle(m)}>{MUSCLE_LABEL[m]}</Chip>)}
      </div>
      <div className={cx('mt-2 divide-y divide-line/60', compact && 'max-h-[50dvh] overflow-y-auto')}>
        {list.length === 0 && <p className="py-8 text-center text-sm text-faint">No exercises match “{q}”.</p>}
        {list.map((e) => {
          const on = selected?.has(e.id);
          return (
            <button key={e.id} onClick={() => onPick(e)} className="flex w-full items-center gap-3 py-3 text-left active:opacity-70">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-card-2 text-[11px] font-bold uppercase text-lime">
                {MUSCLE_LABEL[e.muscle].slice(0, 3)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{e.name}</span>
                <span className="block truncate text-xs capitalize text-mute">{MUSCLE_LABEL[e.muscle]} · {e.equipment}{e.custom ? ' · custom' : ''}</span>
              </span>
              {on && <Check size={18} className="text-lime" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CustomExerciseForm({ onCreated }: { onCreated: (e: Exercise) => void }) {
  const run = useSafeAction();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup>('chest');
  const [equipment, setEquipment] = useState<Equipment>('dumbbell');
  const [compound, setCompound] = useState(false);
  const [steps, setSteps] = useState('');
  const save = () => run(async () => {
    const ex: Exercise = {
      id: `custom-${Date.now().toString(36)}`, name: name.trim(), muscle, secondary: [], equipment, compound,
      steps: steps.split('\n').map((s) => s.trim()).filter(Boolean), tips: '', custom: true,
    };
    await db.exercises.add(ex);
    onCreated(ex);
  }, 'Exercise created');
  return (
    <div className="space-y-3">
      <Field label="Name"><input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Landmine Press" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Muscle group">
          <select className="field" value={muscle} onChange={(e) => setMuscle(e.target.value as MuscleGroup)}>
            {MUSCLES.map((m) => <option key={m} value={m}>{MUSCLE_LABEL[m]}</option>)}
          </select>
        </Field>
        <Field label="Equipment">
          <select className="field" value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>
            {(['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell'] as Equipment[]).map((q) => <option key={q} value={q}>{q}</option>)}
          </select>
        </Field>
      </div>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={compound} onChange={(e) => setCompound(e.target.checked)} className="h-5 w-5 accent-[#B5F36B]" /> Compound (multi-joint) movement</label>
      <Field label="Instructions (one step per line, optional)"><textarea className="field min-h-24" value={steps} onChange={(e) => setSteps(e.target.value)} /></Field>
      <Button className="w-full" disabled={!name.trim()} onClick={save}>Create exercise</Button>
    </div>
  );
}

export function ExercisePickerSheet({ open, onClose, onPick, selected }: {
  open: boolean; onClose: () => void; onPick: (e: Exercise) => void; selected?: Set<string>;
}) {
  const [creating, setCreating] = useState(false);
  return (
    <Sheet open={open} onClose={() => { setCreating(false); onClose(); }} title={creating ? 'New exercise' : 'Add exercise'}>
      {creating ? (
        <CustomExerciseForm onCreated={(e) => { setCreating(false); onPick(e); }} />
      ) : (
        <>
          <Button variant="secondary" size="sm" icon={Plus} className="mb-3 w-full" onClick={() => setCreating(true)}>Create custom exercise</Button>
          <ExerciseList onPick={onPick} selected={selected} />
        </>
      )}
    </Sheet>
  );
}

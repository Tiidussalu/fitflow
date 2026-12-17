import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Droplets, GlassWater, Plus, Search, Trash2, Undo2, Utensils } from 'lucide-react';
import { db } from '../db/db';
import { COMMON_FOODS } from '../db/foods';
import { useProfile } from '../db/kv';
import type { Food, Meal, MealType } from '../db/types';
import { addDays, dayKey, fmtDate, fromKey, relativeDay } from '../lib/date';
import { round } from '../lib/fitness';
import { BarsChart, ChartEmpty, Legend, MACRO_COLORS, MacroBars } from '../components/charts';
import { useFeedback, useSafeAction } from '../components/feedback';
import { Button, Card, EstimateNote, Field, IconButton, LoadingPage, NumInput, Page, PageHeader, Ring, Section, Segmented, Sheet, cx } from '../components/ui';

const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' }, { value: 'lunch', label: 'Lunch' }, { value: 'dinner', label: 'Dinner' }, { value: 'snack', label: 'Snacks' },
];

function defaultMealType(): MealType {
  const h = new Date().getHours();
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : 'dinner';
}

interface Draft { meal: Meal; base?: Food; saveFood: boolean }

export default function Nutrition() {
  const profile = useProfile();
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useState(dayKey());
  const meals = useLiveQuery(() => db.meals.where('date').equals(date).toArray(), [date]);
  const water = useLiveQuery(() => db.water.where('date').equals(date).sortBy('at'), [date]);
  const week = useLiveQuery(async () => {
    const from = dayKey(addDays(new Date(), -6));
    return db.meals.where('date').between(from, dayKey(), true, true).toArray();
  }, []);
  const customFoods = useLiveQuery(() => db.foods.orderBy('name').toArray(), []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [picking, setPicking] = useState<MealType | null>(null);
  const [q, setQ] = useState('');
  const run = useSafeAction();
  const { confirm } = useFeedback();

  useEffect(() => {
    if (params.get('new')) { setPicking(defaultMealType()); setParams({}, { replace: true }); }
  }, [params, setParams]);

  const chart = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const k = dayKey(addDays(new Date(), i - 6));
    const ms = (week ?? []).filter((m) => m.date === k);
    return {
      day: fmtDate(k, { weekday: 'short' }),
      kcal: Math.round(ms.reduce((a, m) => a + m.calories, 0)),
      protein: Math.round(ms.reduce((a, m) => a + m.protein, 0)),
      carbs: Math.round(ms.reduce((a, m) => a + m.carbs, 0)),
      fat: Math.round(ms.reduce((a, m) => a + m.fat, 0)),
    };
  }), [week]);

  if (!profile || !meals || !water || !customFoods) return <LoadingPage />;
  const t = profile.targets;
  const sum = meals.reduce((a, m) => ({ cal: a.cal + m.calories, p: a.p + m.protein, c: a.c + m.carbs, f: a.f + m.fat }), { cal: 0, p: 0, c: 0, f: 0 });
  const waterMl = water.reduce((a, w) => a + w.ml, 0);
  const isToday = date === dayKey();

  const addWater = (ml: number) => run(() => db.water.add({ date, ml, at: new Date().toISOString() }));
  const undoWater = () => { const last = water[water.length - 1]; if (last) void run(() => db.water.delete(last.id!)); };

  const startFromFood = (f: Food, type: MealType) => {
    setDraft({ base: f, saveFood: false, meal: { date, mealType: type, name: f.name, servings: 1, calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat } });
    setPicking(null); setQ('');
  };
  const startManual = (type: MealType) => {
    setDraft({ saveFood: false, meal: { date, mealType: type, name: q, servings: 1, calories: 0, protein: 0, carbs: 0, fat: 0 } });
    setPicking(null); setQ('');
  };
  const setServings = (s: number) => setDraft((d) => {
    if (!d) return d;
    if (!d.base) return { ...d, meal: { ...d.meal, servings: s } };
    const b = d.base;
    return { ...d, meal: { ...d.meal, servings: s, calories: Math.round(b.calories * s), protein: round(b.protein * s), carbs: round(b.carbs * s), fat: round(b.fat * s) } };
  });

  const saveMeal = async () => {
    if (!draft) return;
    const ok = await run(async () => {
      await db.meals.put(draft.meal);
      if (draft.saveFood && !draft.base) {
        const s = draft.meal.servings || 1;
        await db.foods.add({ name: draft.meal.name, serving: '1 serving', calories: Math.round(draft.meal.calories / s), protein: round(draft.meal.protein / s), carbs: round(draft.meal.carbs / s), fat: round(draft.meal.fat / s) });
      }
    }, draft.meal.id ? 'Meal updated' : 'Meal added');
    if (ok) setDraft(null);
  };

  const foods = [...customFoods.map((f) => ({ ...f, custom: true })), ...COMMON_FOODS.map((f) => ({ ...f, custom: false }))]
    .filter((f) => !q.trim() || f.name.toLowerCase().includes(q.toLowerCase().trim()));

  const macros = [
    { label: 'Protein', v: sum.p, max: t.protein, color: MACRO_COLORS.protein },
    { label: 'Carbs', v: sum.c, max: t.carbs, color: MACRO_COLORS.carbs },
    { label: 'Fat', v: sum.f, max: t.fat, color: MACRO_COLORS.fat },
  ];

  return (
    <Page>
      <PageHeader title="Nutrition" subtitle="Fuel" back action={<Button size="sm" icon={Plus} onClick={() => setPicking(defaultMealType())}>Food</Button>} />

      <div className="flex items-center justify-between rounded-2xl bg-card p-1">
        <IconButton icon={ChevronLeft} label="Previous day" onClick={() => setDate(dayKey(addDays(fromKey(date), -1)))} className="bg-transparent" />
        <p className="font-semibold">{relativeDay(date)} <span className="text-sm font-normal text-mute">· {fmtDate(date, { day: 'numeric', month: 'short' })}</span></p>
        <IconButton icon={ChevronRight} label="Next day" disabled={isToday} onClick={() => setDate(dayKey(addDays(fromKey(date), 1)))} className="bg-transparent" />
      </div>

      <Card className="mt-3">
        <div className="flex items-center gap-5">
          <Ring value={sum.cal} max={t.calories} size={128} stroke={11} color={sum.cal > t.calories * 1.05 ? 'var(--color-amber)' : 'var(--color-lime)'}>
            <div>
              <p className="tabular font-display text-3xl font-bold leading-none">{Math.round(Math.abs(t.calories - sum.cal))}</p>
              <p className="mt-1 text-[11px] text-mute">{sum.cal > t.calories ? 'kcal over' : 'kcal left'}</p>
            </div>
          </Ring>
          <div className="flex-1 space-y-3">
            {macros.map((m) => (
              <div key={m.label}>
                <div className="mb-1 flex justify-between text-xs"><span className="flex items-center gap-1.5 text-mute"><span className="h-2 w-2 rounded-sm" style={{ background: m.color }} />{m.label}</span><span className="tabular font-semibold">{Math.round(m.v)}<span className="text-faint"> / {m.max} g</span></span></div>
                <div className="h-2 overflow-hidden rounded-full bg-card-2"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, (m.v / Math.max(1, m.max)) * 100)}%`, background: m.color }} /></div>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-3 text-xs text-faint">{Math.round(sum.cal)} of {t.calories} kcal eaten · <Link to="/profile" className="text-lime">Edit targets</Link></p>
      </Card>

      <Section title="Water">
        <Card>
          <div className="flex items-center gap-4">
            <Ring value={waterMl} max={t.waterMl} size={76} stroke={8} color="var(--color-sky)"><Droplets size={20} className="text-sky" /></Ring>
            <div className="flex-1">
              <p className="tabular font-display text-2xl font-bold">{(waterMl / 1000).toFixed(2)} <span className="text-sm font-medium text-mute">/ {(t.waterMl / 1000).toFixed(1)} L</span></p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="secondary" icon={GlassWater} onClick={() => addWater(250)}>+250</Button>
                <Button size="sm" variant="secondary" onClick={() => addWater(500)}>+500</Button>
                <IconButton icon={Undo2} label="Undo last water" disabled={!water.length} onClick={undoWater} className="h-9 w-9" />
              </div>
            </div>
          </div>
        </Card>
      </Section>

      {MEAL_TYPES.map((mt) => {
        const list = meals.filter((m) => m.mealType === mt.value);
        const kcal = list.reduce((a, m) => a + m.calories, 0);
        return (
          <Section key={mt.value} title={mt.label} action={<span className="tabular text-sm text-mute">{Math.round(kcal)} kcal</span>}>
            <Card className="!p-0">
              {list.map((m) => (
                <button key={m.id} onClick={() => setDraft({ meal: { ...m }, saveFood: false })} className="flex w-full items-center gap-3 border-b border-line/50 px-4 py-3 text-left last:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{m.name}{m.servings !== 1 && <span className="text-mute"> × {m.servings}</span>}</p>
                    <p className="tabular text-xs text-mute">P {round(m.protein)} · C {round(m.carbs)} · F {round(m.fat)}</p>
                  </div>
                  <span className="tabular text-sm font-semibold">{Math.round(m.calories)}</span>
                </button>
              ))}
              <button onClick={() => setPicking(mt.value)} className="flex w-full items-center gap-2 px-4 py-3 text-sm font-semibold text-lime"><Plus size={16} /> Add to {mt.label.toLowerCase()}</button>
            </Card>
          </Section>
        );
      })}

      <Section title="Last 7 days · calories">
        <Card>
          {chart.some((d) => d.kcal > 0) ? <BarsChart data={chart} x="day" y="kcal" unit="kcal" name="Calories" /> : <ChartEmpty>No meals logged in the last 7 days.</ChartEmpty>}
        </Card>
      </Section>
      <Section title="Last 7 days · macros (g)">
        <Card>
          {chart.some((d) => d.kcal > 0) ? <><MacroBars data={chart} x="day" /><Legend items={[{ label: 'Protein', color: MACRO_COLORS.protein }, { label: 'Carbs', color: MACRO_COLORS.carbs }, { label: 'Fat', color: MACRO_COLORS.fat }]} /></> : <ChartEmpty>No data yet.</ChartEmpty>}
        </Card>
      </Section>

      {/* Food picker */}
      <Sheet open={!!picking} onClose={() => { setPicking(null); setQ(''); }} title="Add food">
        {picking && (
          <div className="space-y-3">
            <Segmented value={picking} onChange={setPicking} options={MEAL_TYPES} />
            <div className="relative">
              <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
              <input className="field pl-10" placeholder="Search foods" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search foods" />
            </div>
            <Button variant="secondary" icon={Utensils} className="w-full" onClick={() => startManual(picking)}>{q.trim() ? `Add “${q.trim()}” manually` : 'Enter food manually'}</Button>
            <div className="divide-y divide-line/60">
              {foods.map((f, i) => (
                <button key={`${f.name}-${i}`} onClick={() => startFromFood(f, picking)} className="flex w-full items-center gap-3 py-3 text-left">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{f.name} {f.custom && <span className="text-xs text-lime">· my food</span>}</p>
                    <p className="tabular text-xs text-mute">{f.serving} · P {f.protein} · C {f.carbs} · F {f.fat}</p>
                  </div>
                  <span className="tabular text-sm font-semibold">{f.calories}</span>
                </button>
              ))}
            </div>
            <EstimateNote>Built-in foods use typical reference values (approximate). Products vary — check labels.</EstimateNote>
          </div>
        )}
      </Sheet>

      {/* Meal editor */}
      <Sheet open={!!draft} onClose={() => setDraft(null)} title={draft?.meal.id ? 'Edit entry' : 'Add entry'}>
        {draft && (
          <div className="space-y-3">
            <Field label="Food / meal name"><input className="field" value={draft.meal.name} onChange={(e) => setDraft({ ...draft, meal: { ...draft.meal, name: e.target.value } })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Meal">
                <select className="field" value={draft.meal.mealType} onChange={(e) => setDraft({ ...draft, meal: { ...draft.meal, mealType: e.target.value as MealType } })}>
                  {MEAL_TYPES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </Field>
              <Field label={draft.base ? `Servings (${draft.base.serving})` : 'Servings'}><NumInput value={draft.meal.servings} onChange={(v) => setServings(v ?? 0)} /></Field>
            </div>
            <div className={cx('grid grid-cols-4 gap-2', draft.base && 'opacity-80')}>
              {(['calories', 'protein', 'carbs', 'fat'] as const).map((k) => (
                <Field key={k} label={k === 'calories' ? 'kcal' : `${k[0].toUpperCase()}${k.slice(1)} g`}>
                  <NumInput value={draft.meal[k]} onChange={(v) => setDraft({ ...draft, base: undefined, meal: { ...draft.meal, [k]: v ?? 0 } })} />
                </Field>
              ))}
            </div>
            {!draft.base && !draft.meal.id && (
              <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-[#B5F36B]" checked={draft.saveFood} onChange={(e) => setDraft({ ...draft, saveFood: e.target.checked })} /> Save to “My foods” for next time</label>
            )}
            <div className="flex gap-2">
              {draft.meal.id && <Button variant="danger" icon={Trash2} onClick={async () => {
                if (!(await confirm({ title: 'Delete entry?', confirm: 'Delete', danger: true }))) return;
                if (await run(() => db.meals.delete(draft.meal.id!), 'Entry deleted')) setDraft(null);
              }}>Delete</Button>}
              <Button className="flex-1" disabled={!draft.meal.name.trim()} onClick={saveMeal}>Save</Button>
            </div>
          </div>
        )}
      </Sheet>
    </Page>
  );
}

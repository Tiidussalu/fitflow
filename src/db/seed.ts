import { db, DATA_TABLES } from './db';
import { getKV, setKV, getProfile, saveProfile } from './kv';
import type {
  BodyMetric, CardioSession, Meal, Plan, RecoveryLog, ScheduledItem, WaterLog, Workout, WorkoutExercise,
} from './types';
import { addDays, dayKey, startOfDay } from '../lib/date';
import { estimateCardioCalories } from '../lib/fitness';

// Deterministic PRNG so demo data looks the same on every device
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const DAYS_PPL: { name: string; exercises: { exerciseId: string; sets: number; reps: number }[] }[] = [
  { name: 'Push Day', exercises: [
    { exerciseId: 'bench-press', sets: 4, reps: 6 }, { exerciseId: 'incline-db-press', sets: 3, reps: 10 },
    { exerciseId: 'ohp', sets: 3, reps: 8 }, { exerciseId: 'lateral-raise', sets: 3, reps: 15 },
    { exerciseId: 'triceps-pushdown', sets: 3, reps: 12 },
  ] },
  { name: 'Pull Day', exercises: [
    { exerciseId: 'deadlift', sets: 3, reps: 5 }, { exerciseId: 'pull-up', sets: 3, reps: 8 },
    { exerciseId: 'seated-cable-row', sets: 3, reps: 10 }, { exerciseId: 'face-pull', sets: 3, reps: 15 },
    { exerciseId: 'db-curl', sets: 3, reps: 12 },
  ] },
  { name: 'Leg Day', exercises: [
    { exerciseId: 'back-squat', sets: 4, reps: 6 }, { exerciseId: 'rdl', sets: 3, reps: 8 },
    { exerciseId: 'leg-press', sets: 3, reps: 12 }, { exerciseId: 'leg-curl', sets: 3, reps: 12 },
    { exerciseId: 'calf-raise', sets: 4, reps: 12 },
  ] },
];

// starting working weights (kg) for demo progression
const START: Record<string, number> = {
  'bench-press': 70, 'incline-db-press': 24, ohp: 42.5, 'lateral-raise': 8, 'triceps-pushdown': 25,
  deadlift: 120, 'pull-up': 0, 'seated-cable-row': 55, 'face-pull': 20, 'db-curl': 12,
  'back-squat': 95, rdl: 80, 'leg-press': 160, 'leg-curl': 40, 'calf-raise': 60,
};

export async function seedDemoData() {
  const r = rng(42);
  const today = startOfDay();
  const now = new Date().toISOString();

  // One 3-day split; each day's target kg is where the demo lifter currently is
  const weeksOfProgress = Math.floor(5 * 0.8);
  const plan: Plan = {
    name: 'Push / Pull / Legs', description: '3-day split · repeat the rotation', createdAt: now, demo: true,
    days: DAYS_PPL.map((d) => ({
      name: d.name,
      exercises: d.exercises.map((pe) => {
        const base = START[pe.exerciseId] ?? 20;
        const step = base >= 60 ? 2.5 : base >= 20 ? 1.25 : 1;
        return { ...pe, weight: base === 0 ? undefined : Math.round((base + step * (weeksOfProgress + 1)) / 1.25) * 1.25 };
      }),
    })),
  };
  const planId = (await db.plans.add(plan)) as number;

  const workouts: Workout[] = [];
  const cardio: CardioSession[] = [];
  const schedule: ScheduledItem[] = [];
  let rot = 0;
  const DAYS = 42;
  const bodyWeight = (i: number) => +(82.4 - i * 0.04 + (r() - 0.5) * 0.6).toFixed(1);

  for (let back = DAYS; back >= 1; back--) {
    const d = addDays(today, -back);
    const dow = d.getDay(); // 0 sun
    const weekIdx = Math.floor((DAYS - back) / 7);
    if ([1, 3, 5].includes(dow) || (dow === 6 && r() > 0.6)) {
      const planDay = rot % 3;
      const day = DAYS_PPL[planDay];
      rot++;
      const exercises: WorkoutExercise[] = day.exercises.map((pe) => {
        const base = START[pe.exerciseId] ?? 20;
        const step = base >= 60 ? 2.5 : base >= 20 ? 1.25 : 1;
        const w = base === 0 ? 0 : Math.round((base + step * Math.floor(weekIdx * 0.8)) / 1.25) * 1.25;
        return {
          exerciseId: pe.exerciseId,
          targetReps: pe.reps,
          sets: Array.from({ length: pe.sets }, (_, si) => ({
            weight: w,
            reps: Math.max(1, pe.reps + (base === 0 ? Math.floor(weekIdx / 2) : 0) - (si === pe.sets - 1 && r() > 0.6 ? 1 : 0) + (r() > 0.85 ? 1 : 0)),
            done: true,
          })),
        };
      });
      const start = new Date(d); start.setHours(18, Math.floor(r() * 50), 0, 0);
      workouts.push({ date: start.toISOString(), name: `${plan.name} · ${day.name}`, planId, planDay, durationSec: 3300 + Math.floor(r() * 1500), exercises, demo: true });
      schedule.push({ date: dayKey(d), kind: 'gym', title: day.name, planId, planDay, done: true, demo: true });
    }
    if (dow === 2 || dow === 4 || (dow === 0 && r() > 0.3)) {
      const type = dow === 2 ? 'running' : dow === 4 ? (r() > 0.5 ? 'cycling' : 'treadmill') : 'walking';
      const durationMin = type === 'running' ? 28 + Math.round(r() * 14) : type === 'walking' ? 45 + Math.round(r() * 30) : 35 + Math.round(r() * 15);
      const pace = type === 'running' ? 5.9 - weekIdx * 0.06 + (r() - 0.5) * 0.2 : type === 'treadmill' ? 6.2 : type === 'walking' ? 10.5 : 2.3;
      const distanceKm = +(durationMin / pace).toFixed(2);
      const avgHr = type === 'walking' ? 102 + Math.round(r() * 10) : 142 + Math.round(r() * 16);
      const intensity = type === 'walking' ? 'easy' : r() > 0.7 ? 'hard' : 'moderate';
      const start = new Date(d); start.setHours(7, Math.floor(r() * 40), 0, 0);
      const { kcal } = estimateCardioCalories({ type, intensity, durationMin, distanceKm, weightKg: bodyWeight(DAYS - back) });
      cardio.push({ date: start.toISOString(), type, durationMin, distanceKm, avgHr, maxHr: avgHr + 14, intensity, calories: kcal, demo: true });
      schedule.push({ date: dayKey(d), kind: 'cardio', title: type === 'running' ? 'Easy run' : type === 'walking' ? 'Long walk' : 'Zone 2 cardio', done: true, demo: true });
    }
  }
  // upcoming week
  for (let f = 0; f <= 7; f++) {
    const d = addDays(today, f);
    const dow = d.getDay();
    if ([1, 3, 5].includes(dow)) {
      schedule.push({ date: dayKey(d), kind: 'gym', title: DAYS_PPL[rot % 3].name, planId, planDay: rot % 3, done: false, demo: true });
      rot++;
    } else if (dow === 2 || dow === 4) {
      schedule.push({ date: dayKey(d), kind: 'cardio', title: dow === 2 ? 'Easy run 5 km' : 'Zone 2 bike 40 min', done: false, demo: true });
    } else if (dow === 0) {
      schedule.push({ date: dayKey(d), kind: 'rest', title: 'Rest & mobility', done: false, demo: true });
    }
  }

  const body: BodyMetric[] = [];
  for (let back = DAYS; back >= 0; back -= 3) {
    const i = DAYS - back;
    const m: BodyMetric = { date: dayKey(addDays(today, -back)), weight: bodyWeight(i), demo: true };
    if (back % 7 <= 2) {
      m.waist = +(86 - i * 0.05 + (r() - 0.5) * 0.4).toFixed(1);
      m.chest = +(102 + i * 0.02).toFixed(1);
      m.arm = +(36.5 + i * 0.01).toFixed(1);
      m.bodyFat = +(18.5 - i * 0.03).toFixed(1);
    }
    body.push(m);
  }

  const recovery: RecoveryLog[] = [];
  for (let back = 20; back >= 0; back--) {
    recovery.push({
      date: dayKey(addDays(today, -back)),
      sleepHours: +(6.4 + r() * 2).toFixed(1),
      sleepQuality: 2 + Math.floor(r() * 4),
      fatigue: 1 + Math.floor(r() * 3),
      soreness: 1 + Math.floor(r() * 3),
      sorenessAreas: r() > 0.6 ? ['quads', 'glutes'] : [],
      restingHr: 54 + Math.round(r() * 6),
      demo: true,
    });
  }

  const MEALS: Omit<Meal, 'date' | 'demo'>[][] = [
    [
      { mealType: 'breakfast', name: 'Oatmeal with banana & whey', servings: 1, calories: 520, protein: 36, carbs: 78, fat: 9 },
      { mealType: 'lunch', name: 'Chicken rice bowl', servings: 1, calories: 680, protein: 52, carbs: 82, fat: 14 },
      { mealType: 'snack', name: 'Greek yogurt & berries', servings: 1, calories: 210, protein: 20, carbs: 24, fat: 3 },
      { mealType: 'dinner', name: 'Salmon, potatoes & broccoli', servings: 1, calories: 720, protein: 44, carbs: 62, fat: 30 },
    ],
    [
      { mealType: 'breakfast', name: 'Scrambled eggs on toast', servings: 1, calories: 480, protein: 28, carbs: 36, fat: 24 },
      { mealType: 'lunch', name: 'Turkey wrap', servings: 1, calories: 560, protein: 40, carbs: 58, fat: 16 },
      { mealType: 'snack', name: 'Protein shake', servings: 1, calories: 160, protein: 30, carbs: 5, fat: 2 },
      { mealType: 'dinner', name: 'Beef pasta bolognese', servings: 1, calories: 820, protein: 48, carbs: 96, fat: 24 },
    ],
  ];
  const meals: Meal[] = [];
  const water: WaterLog[] = [];
  for (let back = 6; back >= 0; back--) {
    const date = dayKey(addDays(today, -back));
    const set = MEALS[back % 2];
    const list = back === 0 ? set.slice(0, 2) : set;
    list.forEach((m) => meals.push({ ...m, date, demo: true }));
    const glasses = back === 0 ? 4 : 7 + Math.floor(r() * 4);
    for (let g = 0; g < glasses; g++) {
      const at = addDays(today, -back); at.setHours(8 + g * 1.5, 0, 0, 0);
      water.push({ date, ml: 250, at: at.toISOString(), demo: true });
    }
  }

  await db.transaction('rw', [db.workouts, db.cardio, db.body, db.recovery, db.meals, db.water, db.schedule], async () => {
    await db.workouts.bulkAdd(workouts);
    await db.cardio.bulkAdd(cardio);
    await db.body.bulkAdd(body);
    await db.recovery.bulkAdd(recovery);
    await db.meals.bulkAdd(meals);
    await db.water.bulkAdd(water);
    await db.schedule.bulkAdd(schedule);
  });

  const p = await getProfile();
  await saveProfile({ ...p, goal: 'hybrid', experience: 'intermediate', weeklyGoal: 5 });
}

let seeding: Promise<void> | null = null;
/** First launch: seed demo data once (guarded against concurrent calls, e.g. React StrictMode). */
export function ensureSeeded() {
  seeding ??= doEnsureSeeded();
  return seeding;
}
async function doEnsureSeeded() {
  const seeded = await getKV<boolean>('_seeded');
  if (seeded) return;
  await setKV('_seeded', true);
  const existing = await db.workouts.count();
  if (existing === 0) await seedDemoData();
  await setKV('_demoLoaded', true);
}

export async function deleteDemoData() {
  const names = ['workouts', 'plans', 'cardio', 'body', 'recovery', 'meals', 'water', 'schedule'];
  await db.transaction('rw', [...names.map((n) => db.table(n)), db.kv], async () => {
    for (const n of names) {
      await db.table(n).filter((x: { demo?: boolean }) => x.demo === true).delete();
    }
    await db.kv.put({ key: '_demoLoaded', value: false });
  });
}

export async function resetAllData() {
  await db.transaction('rw', DATA_TABLES.map((t) => db.table(t)), async () => {
    for (const t of DATA_TABLES) await db.table(t).clear();
    await db.kv.put({ key: '_seeded', value: true });
  });
}

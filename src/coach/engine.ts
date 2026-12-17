/**
 * FITFLOW Coach — an offline, rule-based training assistant.
 * Every recommendation is derived from the user's locally stored logs plus
 * well-known training heuristics (double progression, ~48 h muscle recovery,
 * 10–20 weekly sets per muscle, 80/20 cardio intensity). Nothing is sent anywhere.
 * Outputs are estimates; we never fabricate measurements — when data is missing we say so.
 */
import type {
  CardioSession, CardioType, Exercise, Experience, Goal, Meal, MuscleGroup, Plan, Profile,
  RecoveryLog, ScheduledItem, Workout,
} from '../db/types';
import { MUSCLE_LABEL } from '../db/exerciseLibrary';
import { exerciseLookup, exerciseName, findExercise } from '../lib/exercises';
import { nextPlanDay, planDayLabel } from '../lib/plans';
import { addDays, dayKey, daysBetween, fmtDate, startOfDay, startOfWeek } from '../lib/date';
import {
  activeDayKeys, CARDIO_LABEL, computeRecords, doneSets, estimateRecovery, lastTrainedByMuscle,
  round, setsPerMuscle, type ExerciseRecord, type RecoveryEstimate,
} from '../lib/fitness';

export interface CoachData {
  workouts: Workout[];
  cardio: CardioSession[];
  recovery: RecoveryLog[];
  plans: Plan[];
  schedule: ScheduledItem[];
  mealsToday: Meal[];
  profile: Profile;
  latestWeight?: number;
}

// ---------------------------------------------------------------- overload

export interface OverloadAdvice {
  exerciseId: string;
  action: 'increase' | 'reps' | 'hold' | 'deload' | 'start';
  weight?: number;
  reps: number;
  sets: number;
  message: string;
  basis?: string;
}

function incrementFor(ex: Exercise | undefined, weight: number): number {
  if (!ex) return 2.5;
  if (ex.equipment === 'dumbbell' || ex.equipment === 'kettlebell') return weight < 10 ? 1 : 2;
  const lower = ['quads', 'hamstrings', 'glutes'].includes(ex.muscle) || ex.id === 'deadlift';
  if (ex.compound && lower && weight >= 60) return 5;
  if (ex.compound) return 2.5;
  return weight < 20 ? 1.25 : 2.5;
}
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export function overloadAdvice(exerciseId: string, workouts: Workout[], targetReps?: number, targetSets?: number): OverloadAdvice {
  const ex = exerciseLookup(exerciseId);
  const history = workouts
    .filter((w) => w.exercises.some((e) => e.exerciseId === exerciseId && doneSets(e.sets).length))
    .sort((a, b) => b.date.localeCompare(a.date));
  const reps = targetReps ?? 8;
  if (!history.length) {
    return {
      exerciseId, action: 'start', reps, sets: targetSets ?? 3,
      message: `No history yet. Pick a weight you can lift for ${reps} clean reps with 2–3 reps left in the tank. Log it and I'll progress it from there.`,
    };
  }
  const lastEx = history[0].exercises.find((e) => e.exerciseId === exerciseId)!;
  const sets = doneSets(lastEx.sets);
  const target = targetReps ?? lastEx.targetReps ?? Math.max(...sets.map((s) => s.reps));
  const top = Math.max(...sets.map((s) => s.weight));
  const working = sets.filter((s) => s.weight === top);
  const minReps = Math.min(...working.map((s) => s.reps));
  const basis = `Last session (${fmtDate(history[0].date)}): ${working.length}×${working.map((s) => s.reps).join('/')} @ ${top} kg`;
  const nSets = targetSets ?? working.length;

  if (top === 0) {
    // Bodyweight movement
    if (minReps >= Math.max(12, target + 4)) {
      return { exerciseId, action: 'increase', weight: 2.5, reps: Math.max(6, target), sets: nSets, basis,
        message: `You're hitting ${minReps}+ reps. Add load (≈2.5 kg vest/belt) or a harder variation and drop back to ~${Math.max(6, target)} reps.` };
    }
    return { exerciseId, action: 'reps', weight: 0, reps: minReps + 1, sets: nSets, basis,
      message: `Aim for ${minReps + 1} reps on every set before adding difficulty.` };
  }

  if (minReps >= target) {
    const inc = incrementFor(ex, top);
    return { exerciseId, action: 'increase', weight: roundTo(top + inc, inc >= 2.5 ? 1.25 : inc), reps: target, sets: nSets, basis,
      message: `All working sets reached ${target} reps → increase to ${roundTo(top + inc, inc >= 2.5 ? 1.25 : inc)} kg for ${nSets}×${target}.` };
  }

  // stalled? two consecutive sessions at same top weight with min reps well under target
  const prev = history[1]?.exercises.find((e) => e.exerciseId === exerciseId);
  if (prev) {
    const pSets = doneSets(prev.sets);
    const pTop = Math.max(...pSets.map((s) => s.weight));
    const pMin = Math.min(...pSets.filter((s) => s.weight === pTop).map((s) => s.reps));
    if (pTop === top && pMin < target - 1 && minReps < target - 1) {
      const w = roundTo(top * 0.9, 1.25);
      return { exerciseId, action: 'deload', weight: w, reps: target, sets: nSets, basis,
        message: `Two sessions short of ${target} reps at ${top} kg. Deload ~10% to ${w} kg and build back up — this usually breaks a plateau.` };
    }
  }
  return { exerciseId, action: 'hold', weight: top, reps: target, sets: nSets, basis,
    message: `Stay at ${top} kg and try to add 1 rep to your weakest set (target ${nSets}×${target}).` };
}

// ---------------------------------------------------------------- programs

export interface ProgramDay {
  title: string;
  kind: 'gym' | 'cardio' | 'rest';
  focus: string;
  exercises?: { exerciseId: string; sets: number; reps: number }[];
  cardio?: { type: CardioType; minutes: number; description: string };
}
export interface Program {
  name: string;
  summary: string;
  daysPerWeek: number;
  goal: Goal;
  experience: Experience;
  days: ProgramDay[];
  weekdays: number[]; // 1 = Mon … 7 = Sun, aligned with `days`
  notes: string[];
}

const T = {
  FULL_A: ['back-squat', 'bench-press', 'barbell-row', 'lateral-raise', 'plank'],
  FULL_B: ['deadlift', 'ohp', 'lat-pulldown', 'bulgarian-split-squat', 'hanging-leg-raise'],
  FULL_C: ['leg-press', 'incline-db-press', 'seated-cable-row', 'rdl', 'db-curl', 'triceps-pushdown'],
  UPPER_A: ['bench-press', 'barbell-row', 'ohp', 'lat-pulldown', 'db-curl', 'triceps-pushdown'],
  UPPER_B: ['incline-db-press', 'pull-up', 'db-shoulder-press', 'seated-cable-row', 'lateral-raise', 'hammer-curl', 'overhead-triceps'],
  LOWER_A: ['back-squat', 'rdl', 'leg-press', 'leg-curl', 'calf-raise', 'plank'],
  LOWER_B: ['deadlift', 'bulgarian-split-squat', 'hip-thrust', 'leg-extension', 'seated-calf-raise', 'cable-crunch'],
  PUSH: ['bench-press', 'incline-db-press', 'ohp', 'lateral-raise', 'chest-fly', 'triceps-pushdown'],
  PULL: ['deadlift', 'pull-up', 'barbell-row', 'face-pull', 'barbell-curl', 'hammer-curl'],
  LEGS: ['back-squat', 'rdl', 'leg-press', 'leg-curl', 'calf-raise', 'hanging-leg-raise'],
} as const;

const BEGINNER_SWAP: Record<string, string> = {
  'back-squat': 'goblet-squat', 'bench-press': 'db-bench-press', deadlift: 'rdl', 'pull-up': 'lat-pulldown',
  'barbell-row': 'db-row', ohp: 'db-shoulder-press', 'bulgarian-split-squat': 'lunge', 'hanging-leg-raise': 'plank',
};

function scheme(goal: Goal, exp: Experience, compound: boolean): { sets: number; reps: number } {
  const table: Record<Goal, [number, number, number, number]> = {
    // [compound sets, compound reps, accessory sets, accessory reps]
    strength: [5, 5, 3, 8], hypertrophy: [4, 8, 3, 12], fat_loss: [3, 10, 3, 15],
    endurance: [3, 12, 2, 15], hybrid: [4, 6, 3, 10], general: [3, 8, 3, 12],
  };
  const [cs, cr, as, ar] = table[goal];
  let sets = compound ? cs : as;
  if (exp === 'beginner') sets = Math.max(2, sets - 1);
  if (exp === 'advanced' && compound) sets += 0;
  return { sets, reps: compound ? cr : ar };
}

function gymDay(title: string, ids: readonly string[], goal: Goal, exp: Experience): ProgramDay {
  const exercises = ids.map((raw) => {
    const id = exp === 'beginner' ? BEGINNER_SWAP[raw] ?? raw : raw;
    const def = exerciseLookup(id);
    return { exerciseId: id, ...scheme(goal, exp, !!def?.compound) };
  });
  // dedupe after swaps
  const seen = new Set<string>();
  const uniq = exercises.filter((e) => (seen.has(e.exerciseId) ? false : (seen.add(e.exerciseId), true)));
  const muscles = [...new Set(uniq.map((e) => exerciseLookup(e.exerciseId)?.muscle).filter(Boolean))] as MuscleGroup[];
  return { title, kind: 'gym', focus: muscles.slice(0, 4).map((m) => MUSCLE_LABEL[m]).join(', '), exercises: uniq };
}

const CARDIO = {
  zone2: (min: number): ProgramDay => ({ title: 'Zone 2 Cardio', kind: 'cardio', focus: 'Aerobic base',
    cardio: { type: 'cycling', minutes: min, description: `${min} min easy (conversational pace, ~60–70% of max HR). Bike, run, elliptical or incline walk.` } }),
  intervals: (): ProgramDay => ({ title: 'Intervals', kind: 'cardio', focus: 'VO₂ / conditioning',
    cardio: { type: 'hiit', minutes: 35, description: '10 min warm-up, 6 × 3 min hard / 2 min easy, 5 min cool-down.' } }),
  tempo: (): ProgramDay => ({ title: 'Tempo Run', kind: 'cardio', focus: 'Threshold',
    cardio: { type: 'running', minutes: 40, description: '10 min easy, 20 min comfortably hard (you can speak in short phrases), 10 min easy.' } }),
  long: (min: number): ProgramDay => ({ title: 'Long Easy Session', kind: 'cardio', focus: 'Endurance',
    cardio: { type: 'running', minutes: min, description: `${min} min continuous at an easy effort. Walk breaks are fine.` } }),
};

const WEEKDAYS: Record<number, number[]> = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] };

export function generateProgram(goal: Goal, daysPerWeek: number, exp: Experience): Program {
  const d = Math.min(6, Math.max(2, Math.round(daysPerWeek)));
  const g = (t: string, ids: readonly string[]) => gymDay(t, ids, goal, exp);
  let days: ProgramDay[];
  let name: string;

  if (goal === 'hybrid') {
    name = 'Hybrid Strength + Engine';
    days = {
      2: [g('Full Body A', T.FULL_A), g('Full Body B', T.FULL_B)],
      3: [g('Full Body A', T.FULL_A), CARDIO.zone2(40), g('Full Body B', T.FULL_B)],
      4: [g('Upper', T.UPPER_A), CARDIO.zone2(40), g('Lower', T.LOWER_A), CARDIO.intervals()],
      5: [g('Upper', T.UPPER_A), CARDIO.zone2(45), g('Lower', T.LOWER_A), CARDIO.intervals(), g('Full Body', T.FULL_C)],
      6: [g('Push', T.PUSH), CARDIO.zone2(45), g('Pull', T.PULL), CARDIO.intervals(), g('Legs', T.LEGS), CARDIO.long(60)],
    }[d]!;
  } else if (goal === 'endurance') {
    name = 'Endurance Builder';
    days = {
      2: [CARDIO.zone2(40), g('Strength Support', T.FULL_A)],
      3: [CARDIO.zone2(40), g('Strength Support', T.FULL_A), CARDIO.long(60)],
      4: [CARDIO.zone2(40), g('Strength Support', T.FULL_A), CARDIO.tempo(), CARDIO.long(70)],
      5: [CARDIO.zone2(40), g('Strength Support', T.FULL_A), CARDIO.intervals(), CARDIO.zone2(45), CARDIO.long(75)],
      6: [CARDIO.zone2(40), g('Strength A', T.FULL_A), CARDIO.intervals(), CARDIO.zone2(45), g('Strength B', T.FULL_B), CARDIO.long(80)],
    }[d]!;
  } else if (goal === 'fat_loss') {
    name = 'Lean & Strong';
    days = {
      2: [g('Full Body A', T.FULL_A), g('Full Body B', T.FULL_B)],
      3: [g('Full Body A', T.FULL_A), g('Full Body B', T.FULL_B), CARDIO.intervals()],
      4: [g('Upper', T.UPPER_A), g('Lower', T.LOWER_A), CARDIO.zone2(40), g('Full Body', T.FULL_C)],
      5: [g('Upper', T.UPPER_A), g('Lower', T.LOWER_A), CARDIO.intervals(), g('Upper B', T.UPPER_B), CARDIO.zone2(45)],
      6: [g('Push', T.PUSH), g('Pull', T.PULL), g('Legs', T.LEGS), CARDIO.intervals(), g('Full Body', T.FULL_C), CARDIO.zone2(50)],
    }[d]!;
  } else {
    name = goal === 'strength' ? 'Strength Foundation' : goal === 'hypertrophy' ? 'Hypertrophy Split' : 'Balanced Fitness';
    days = {
      2: [g('Full Body A', T.FULL_A), g('Full Body B', T.FULL_B)],
      3: exp === 'beginner'
        ? [g('Full Body A', T.FULL_A), g('Full Body B', T.FULL_B), g('Full Body C', T.FULL_C)]
        : [g('Push', T.PUSH), g('Pull', T.PULL), g('Legs', T.LEGS)],
      4: [g('Upper A', T.UPPER_A), g('Lower A', T.LOWER_A), g('Upper B', T.UPPER_B), g('Lower B', T.LOWER_B)],
      5: [g('Push', T.PUSH), g('Pull', T.PULL), g('Legs', T.LEGS), g('Upper', T.UPPER_A), g('Lower', T.LOWER_B)],
      6: [g('Push A', T.PUSH), g('Pull A', T.PULL), g('Legs A', T.LEGS), g('Push B', T.UPPER_B), g('Pull B', T.UPPER_A), g('Legs B', T.LOWER_B)],
    }[d]!;
    if (goal === 'general' && d >= 4) days[days.length - 1] = CARDIO.zone2(40);
  }

  const notes = [
    'Weeks 1–3: use double progression — when every set hits the target reps, add weight next session.',
    'Week 4: lighter week (≈ −40% sets, same weights) to consolidate.',
    'Leave 1–3 reps in reserve on most sets; push compounds closer to failure only in the last set.',
  ];
  if (days.some((x) => x.kind === 'cardio')) notes.push('Keep ~80% of cardio easy (Zone 2) and ~20% hard. Separate hard cardio and heavy leg days by at least 24 h.');
  if (exp === 'beginner') notes.push('Beginner swaps applied (goblet squat, dumbbell presses, pulldowns) to build technique safely.');

  return {
    name, goal, experience: exp, daysPerWeek: d, days, weekdays: WEEKDAYS[d], notes,
    summary: `${d} days/week · ${days.filter((x) => x.kind === 'gym').length} strength · ${days.filter((x) => x.kind === 'cardio').length} cardio`,
  };
}

// ---------------------------------------------------------------- next workout

export interface NextWorkout {
  kind: 'gym' | 'cardio' | 'rest' | 'active-recovery';
  title: string;
  reasons: string[];
  planId?: number;
  planDay?: number;
  exercises?: (OverloadAdvice & { name: string })[];
  cardio?: { type: CardioType; minutes: number; description: string };
}

const WEEKLY_SET_TARGET = 10;

function consecutiveActiveDays(data: CoachData): number {
  const days = activeDayKeys(data.workouts, data.cardio);
  let d = addDays(startOfDay(), -1);
  let n = 0;
  while (days.has(dayKey(d))) { n++; d = addDays(d, -1); }
  return n;
}

export function recoveryFor(data: CoachData): RecoveryEstimate | null {
  return estimateRecovery(data.recovery, data.workouts, data.cardio);
}

export function suggestNextWorkout(data: CoachData): NextWorkout {
  const reasons: string[] = [];
  const rec = recoveryFor(data);
  const streak = consecutiveActiveDays(data);
  const todayKey = dayKey();
  const trainedToday = activeDayKeys(data.workouts, data.cardio).has(todayKey);
  const latestLog = [...data.recovery].sort((a, b) => b.date.localeCompare(a.date))[0];
  const soreAreas = latestLog && daysBetween(new Date(latestLog.date + 'T00:00'), new Date()) <= 1 ? latestLog.sorenessAreas : [];

  if (rec) reasons.push(`Recovery estimate ${rec.score}/100 (${rec.label}) from your log on ${fmtDate(rec.basedOn)}.`);
  else reasons.push('No recovery log for today or yesterday — log sleep & fatigue for better advice.');

  if (trainedToday) {
    return { kind: 'rest', title: "You've already trained today", reasons: [...reasons, 'Recovery is when adaptation happens. Hydrate, eat protein and sleep well tonight.'] };
  }
  if ((rec && rec.score < 40) || streak >= 6) {
    if (streak >= 6) reasons.push(`${streak} consecutive active days — a rest day is due.`);
    if (rec && rec.score < 40) reasons.push('Low readiness: training hard now raises fatigue more than fitness.');
    return { kind: 'rest', title: 'Rest day', reasons: [...reasons, 'Optional: 20–30 min easy walk and light mobility.'] };
  }
  if (rec && rec.score < 55) {
    reasons.push('Moderate readiness: keep intensity low today.');
    return {
      kind: 'active-recovery', title: 'Active recovery', reasons,
      cardio: { type: 'walking', minutes: 30, description: '30 min easy walk or Zone 2 bike + 10 min mobility. Heart rate should stay conversational.' },
    };
  }

  // Respect the user's own calendar first
  const scheduled = data.schedule.find((s) => s.date === todayKey && !s.done);
  if (scheduled) {
    reasons.push(`It's on your calendar for today.`);
    if (scheduled.kind === 'rest') return { kind: 'rest', title: scheduled.title, reasons };
    if (scheduled.kind === 'cardio') {
      return { kind: 'cardio', title: scheduled.title, reasons, cardio: { type: 'running', minutes: 40, description: scheduled.notes ?? scheduled.title } };
    }
    const plan = data.plans.find((p) => p.id === scheduled.planId);
    if (plan) return planToNext(plan, scheduled.planDay ?? nextPlanDay(plan, data.workouts), data, reasons);
  }

  // Cardio balance for hybrid/endurance/fat-loss goals
  const weekStart = startOfWeek();
  const cardioThisWeek = data.cardio.filter((c) => new Date(c.date) >= weekStart).length;
  const cardioTarget = { hybrid: 2, endurance: 3, fat_loss: 2, general: 1, strength: 0, hypertrophy: 1 }[data.profile.goal];
  const lastCardio = [...data.cardio].sort((a, b) => b.date.localeCompare(a.date))[0];
  const daysSinceCardio = lastCardio ? daysBetween(new Date(lastCardio.date), new Date()) : 99;

  // Score candidate gym days by muscle freshness and weekly volume deficit
  const last = lastTrainedByMuscle(data.workouts);
  const weekly = setsPerMuscle(data.workouts, addDays(new Date(), -7));
  // Every day of every plan is a candidate; the day that's next in a plan's rotation gets a small bonus
  const candidates: { title: string; plan?: Plan; day?: number; next?: boolean; ids: string[] }[] = data.plans.length
    ? data.plans.flatMap((p) => {
      const next = nextPlanDay(p, data.workouts);
      return p.days
        .map((d, i) => ({ title: planDayLabel(p, i), plan: p, day: i, next: p.days.length > 1 && i === next, ids: d.exercises.map((e) => e.exerciseId) }))
        .filter((c) => c.ids.length > 0);
    })
    : [
      { title: 'Push', ids: [...T.PUSH] }, { title: 'Pull', ids: [...T.PULL] }, { title: 'Legs', ids: [...T.LEGS] },
    ];
  const scored = candidates.map((c) => {
    const muscles = [...new Set(c.ids.map((id) => exerciseLookup(id)?.muscle).filter(Boolean))] as MuscleGroup[];
    let score = 0;
    const notes: string[] = [];
    for (const m of muscles) {
      const since = last[m] ? daysBetween(new Date(last[m]!), new Date()) : 7;
      score += Math.min(since, 7);
      if (since < 2) { score -= 8; notes.push(`${MUSCLE_LABEL[m]} trained ${since === 0 ? 'today' : 'yesterday'}`); }
      if (soreAreas.includes(m)) { score -= 6; notes.push(`${MUSCLE_LABEL[m]} reported sore`); }
      const deficit = WEEKLY_SET_TARGET - (weekly[m] ?? 0);
      if (deficit > 0) score += deficit * 0.4;
    }
    return { c, muscles, score: score / Math.max(1, muscles.length) + (c.next ? 1.5 : 0), notes };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (cardioThisWeek < cardioTarget && daysSinceCardio >= 2 && (!best || best.score < 3)) {
    reasons.push(`${cardioThisWeek}/${cardioTarget} cardio sessions this week for your ${goalLabel(data.profile.goal)} goal, and your strength muscles are still recovering.`);
    return { kind: 'cardio', title: 'Zone 2 cardio', reasons, cardio: CARDIO.zone2(40).cardio };
  }
  if (!best) return { kind: 'rest', title: 'Rest day', reasons };

  const lastByM = best.muscles.map((m) => (last[m] ? `${MUSCLE_LABEL[m]} ${daysBetween(new Date(last[m]!), new Date())} d ago` : `${MUSCLE_LABEL[m]} not trained recently`));
  reasons.push(`Freshest muscle groups: ${lastByM.slice(0, 4).join(', ')}.`);
  if (best.notes.length) reasons.push(`Watch out: ${best.notes.join('; ')}.`);
  if (best.c.next) reasons.push(`It's the next day in your “${best.c.plan!.name}” rotation.`);
  if (best.c.plan) return planToNext(best.c.plan, best.c.day ?? 0, data, reasons);
  return {
    kind: 'gym', title: `${best.c.title} day`, reasons,
    exercises: best.c.ids.map((id) => {
      const s = scheme(data.profile.goal, data.profile.experience, !!exerciseLookup(id)?.compound);
      return { ...overloadAdvice(id, data.workouts, s.reps, s.sets), name: exerciseName(id) };
    }),
  };
}

function planToNext(plan: Plan, dayIndex: number, data: CoachData, reasons: string[]): NextWorkout {
  const day = plan.days[dayIndex] ?? plan.days[0];
  return {
    kind: 'gym', title: planDayLabel(plan, dayIndex), planId: plan.id, planDay: dayIndex, reasons,
    exercises: (day?.exercises ?? []).map((pe) => {
      const adv = overloadAdvice(pe.exerciseId, data.workouts, pe.reps, pe.sets);
      // the plan's own target kg wins; the coach's advice is still shown as the hint
      return { ...adv, weight: pe.weight ?? adv.weight, reps: pe.reps, sets: pe.sets, name: exerciseName(pe.exerciseId) };
    }),
  };
}

export function goalLabel(g: Goal): string {
  return { strength: 'strength', hypertrophy: 'muscle-building', fat_loss: 'fat-loss', endurance: 'endurance', hybrid: 'hybrid', general: 'general fitness' }[g];
}

// ---------------------------------------------------------------- chat

export type Block =
  | { type: 'next'; next: NextWorkout }
  | { type: 'program'; program: Program }
  | { type: 'exercise'; exercise: Exercise; record?: ExerciseRecord; advice?: OverloadAdvice }
  | { type: 'overload'; items: (OverloadAdvice & { name: string })[] }
  | { type: 'recovery'; estimate: RecoveryEstimate | null; advice: string[] }
  | { type: 'list'; items: string[] };

export interface CoachReply { text: string; blocks: Block[] }

const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

function parseGoal(q: string): Goal | undefined {
  if (has(q, 'hybrid', 'strength and cardio', 'strength + cardio', 'both')) return 'hybrid';
  if (has(q, 'strength', 'stronger', 'powerlift')) return 'strength';
  if (has(q, 'muscle', 'hypertrophy', 'bulk', 'size')) return 'hypertrophy';
  if (has(q, 'fat', 'lose weight', 'cut', 'lean', 'weight loss')) return 'fat_loss';
  if (has(q, 'endurance', 'marathon', '5k', '10k', 'half', 'running plan')) return 'endurance';
  return undefined;
}

export function answer(question: string, data: CoachData): CoachReply {
  const q = question.toLowerCase().trim();
  const days = Number(q.match(/(\d)\s*(?:x|days?|times)/)?.[1]);

  // program / plan
  if (has(q, 'program', 'plan', 'routine', 'split', 'schedule me') || (has(q, 'hybrid') && !has(q, 'explain'))) {
    const goal = parseGoal(q) ?? data.profile.goal;
    const p = generateProgram(goal, days || data.profile.weeklyGoal, data.profile.experience);
    return {
      text: `Here's a ${p.daysPerWeek}-day ${goalLabel(goal)} program based on your profile (${data.profile.experience}). You can save it as workout plans and add it to your calendar.`,
      blocks: [{ type: 'program', program: p }],
    };
  }

  // recovery / rest
  if (has(q, 'rest', 'recover', 'tired', 'sore', 'day off', 'fatigue', 'sleep', 'readiness')) {
    const est = recoveryFor(data);
    const next = suggestNextWorkout(data);
    const advice: string[] = [];
    if (!est) advice.push('Log today\'s sleep, fatigue and soreness in Recovery to get a readiness estimate.');
    if (next.kind === 'rest') advice.push('Recommendation: take a rest day today.');
    else if (next.kind === 'active-recovery') advice.push('Recommendation: active recovery — easy walk or bike plus mobility.');
    else advice.push(`You look good to train. Suggested: ${next.title}.`);
    const streak = consecutiveActiveDays(data);
    advice.push(`Consecutive active days before today: ${streak}. Most people do well with 1–2 full rest days per week.`);
    const thisWeekSets = Object.values(setsPerMuscle(data.workouts, addDays(new Date(), -7))).reduce((a, b) => a + b, 0);
    advice.push(`Training volume over the last 7 days: ~${Math.round(thisWeekSets)} weighted sets (incl. secondary muscles at ½).`);
    return { text: 'Here is your recovery picture from your own logs:', blocks: [{ type: 'recovery', estimate: est, advice }] };
  }

  // overload
  if (has(q, 'overload', 'progress', 'increase', 'heavier', 'add weight', 'plateau', 'stall', 'stuck')) {
    const ex = findExercise(q.replace(/\b(progressive|overload|progression|progress|increase|heavier|add weight|plateau|plateaued|stalled|stuck|on|my|for|should|i|what|how|do|the|next|weight)\b/g, ' '));
    if (ex) {
      const a = overloadAdvice(ex.id, data.workouts);
      return { text: `Progressive overload for ${ex.name}:`, blocks: [{ type: 'overload', items: [{ ...a, name: ex.name }] }] };
    }
    const recent = new Map<string, Workout>();
    [...data.workouts].sort((a, b) => b.date.localeCompare(a.date)).forEach((w) => w.exercises.forEach((e) => { if (!recent.has(e.exerciseId)) recent.set(e.exerciseId, w); }));
    const ids = [...recent.keys()].filter((id) => exerciseLookup(id)?.compound).slice(0, 6);
    if (!ids.length) return { text: 'Log a few workouts first — I base overload advice on your actual sets and reps.', blocks: [] };
    return {
      text: 'Next-session targets for your main lifts (double progression):',
      blocks: [{ type: 'overload', items: ids.map((id) => ({ ...overloadAdvice(id, data.workouts), name: exerciseName(id) })) }],
    };
  }

  // explain exercise
  const explainIntent = has(q, 'explain', 'how to', 'how do', 'form', 'technique', 'what is', 'cues', 'perform');
  const ex = findExercise(q.replace(/\b(explain|how to|how do i|how do you|do a|form|technique|what is|what's|cues|perform|the|for|on|please|a|an|me|can you|correctly|properly)\b/g, ' '));
  if (explainIntent && ex) {
    const record = computeRecords(data.workouts).get(ex.id);
    return { text: `${ex.name} — how to do it:`, blocks: [{ type: 'exercise', exercise: ex, record, advice: overloadAdvice(ex.id, data.workouts) }] };
  }

  // cardio
  if (has(q, 'cardio', 'run', 'zone 2', 'zone2', 'interval', 'hiit', 'bike', 'cycling', 'conditioning')) {
    const weekStart = startOfWeek();
    const wk = data.cardio.filter((c) => new Date(c.date) >= weekStart);
    const mins = wk.reduce((a, c) => a + c.durationMin, 0);
    const hard = wk.filter((c) => c.intensity === 'hard').length;
    const items = [
      `This week: ${wk.length} sessions, ${Math.round(mins)} min total (${hard} hard).`,
      mins < 150 ? `General health guidelines suggest ≥150 min/week of moderate activity — you're ${Math.round(150 - mins)} min short.` : 'You have reached the common 150 min/week guideline. 💪',
      'Zone 2: 30–60 min at a pace where you can still hold a conversation. Builds your aerobic base with low fatigue.',
      'Intervals: e.g. 6 × 3 min hard / 2 min easy, once or twice a week max.',
      hard >= 2 ? 'You already have 2 hard sessions this week — keep the rest easy.' : 'Room for one hard session this week if recovery allows.',
    ];
    return { text: 'Cardio guidance based on your recent sessions:', blocks: [{ type: 'list', items }] };
  }

  // nutrition
  if (has(q, 'protein', 'eat', 'calorie', 'nutrition', 'macro', 'food', 'diet')) {
    const t = data.profile.targets;
    const sum = data.mealsToday.reduce((a, m) => ({ cal: a.cal + m.calories, p: a.p + m.protein }), { cal: 0, p: 0 });
    const items = [
      `Today so far: ${Math.round(sum.cal)} / ${t.calories} kcal and ${Math.round(sum.p)} / ${t.protein} g protein (from your meal diary).`,
      sum.p < t.protein ? `≈${Math.round(t.protein - sum.p)} g protein to go — e.g. 200 g chicken breast ≈ 60 g, 250 g Greek yogurt ≈ 25 g (typical label values).` : 'Protein target reached for today.',
      data.latestWeight ? `A common evidence-based protein range is 1.6–2.2 g/kg → ${Math.round(data.latestWeight * 1.6)}–${Math.round(data.latestWeight * 2.2)} g/day at your logged ${data.latestWeight} kg.` : 'Log your body weight in Progress so I can calculate a protein range for you.',
    ];
    return { text: 'Nutrition check (estimates):', blocks: [{ type: 'list', items }] };
  }

  // weekly summary
  if (has(q, 'week', 'summary', 'stats', 'how am i doing', 'report')) {
    const ws = startOfWeek();
    const w = data.workouts.filter((x) => new Date(x.date) >= ws);
    const c = data.cardio.filter((x) => new Date(x.date) >= ws);
    const vol = setsPerMuscle(data.workouts, addDays(new Date(), -7));
    const low = (Object.keys(MUSCLE_LABEL) as MuscleGroup[]).filter((m) => (vol[m] ?? 0) < 6);
    return {
      text: 'Your week so far:',
      blocks: [{ type: 'list', items: [
        `${w.length} strength session(s), ${c.length} cardio session(s) — weekly goal ${data.profile.weeklyGoal}.`,
        `Sets in the last 7 days: ${(Object.entries(vol) as [MuscleGroup, number][]).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${MUSCLE_LABEL[m]} ${round(n)}`).join(', ') || 'none'}.`,
        low.length ? `Under 6 sets (last 7 days): ${low.map((m) => MUSCLE_LABEL[m]).join(', ')}.` : 'Every muscle group got at least 6 sets. Nice balance.',
      ] }],
    };
  }

  // next workout
  if (has(q, 'next', 'today', 'what should', 'workout', 'train', 'suggest', 'gym')) {
    return { text: 'Based on your recent training and recovery, here is my suggestion:', blocks: [{ type: 'next', next: suggestNextWorkout(data) }] };
  }

  // bare exercise name
  if (ex) {
    const record = computeRecords(data.workouts).get(ex.id);
    return { text: `${ex.name}:`, blocks: [{ type: 'exercise', exercise: ex, record, advice: overloadAdvice(ex.id, data.workouts) }] };
  }

  return {
    text: "I'm an offline coach — I work from the data on this device. Try asking:",
    blocks: [{ type: 'list', items: [
      '“What should I train today?”',
      '“Do I need a rest day?”',
      '“Explain the Romanian deadlift”',
      '“Progressive overload for bench press”',
      '“Make me a 4 day hybrid program”',
      '“How much cardio did I do this week?”',
      '“Weekly summary”',
    ] }],
  };
}

export const CARDIO_NAME = (t: CardioType) => CARDIO_LABEL[t];

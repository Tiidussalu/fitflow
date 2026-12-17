import type {
  CardioSession, CardioType, MuscleGroup, Profile, RecoveryLog, SetEntry, Workout,
} from '../db/types';
import { exerciseLookup } from './exercises';
import { addDays, dayKey, daysBetween, startOfDay, startOfWeek } from './date';

export const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

/** Epley estimated one-rep max. Returns 0 for invalid sets. */
export function e1rm(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

export const doneSets = (sets: SetEntry[]) => sets.filter((s) => s.done && s.reps > 0);

export function workoutVolume(w: Workout): number {
  return w.exercises.reduce(
    (t, ex) => t + doneSets(ex.sets).reduce((a, s) => a + s.weight * s.reps, 0), 0);
}

export function workoutSetCount(w: Workout): number {
  return w.exercises.reduce((t, ex) => t + doneSets(ex.sets).length, 0);
}

export interface ExerciseRecord {
  exerciseId: string;
  maxWeight: number;
  maxWeightDate: string;
  bestE1rm: number;
  bestE1rmDate: string;
  bestE1rmSet: { weight: number; reps: number };
  maxReps: number;
  maxVolumeSession: number;
  sessions: number;
}

export function computeRecords(workouts: Workout[]): Map<string, ExerciseRecord> {
  const map = new Map<string, ExerciseRecord>();
  const sorted = [...workouts].sort((a, b) => a.date.localeCompare(b.date));
  for (const w of sorted) {
    for (const ex of w.exercises) {
      const sets = doneSets(ex.sets);
      if (!sets.length) continue;
      let r = map.get(ex.exerciseId);
      if (!r) {
        r = {
          exerciseId: ex.exerciseId, maxWeight: 0, maxWeightDate: w.date, bestE1rm: 0,
          bestE1rmDate: w.date, bestE1rmSet: { weight: 0, reps: 0 }, maxReps: 0, maxVolumeSession: 0, sessions: 0,
        };
        map.set(ex.exerciseId, r);
      }
      r.sessions++;
      let vol = 0;
      for (const s of sets) {
        vol += s.weight * s.reps;
        if (s.weight > r.maxWeight) { r.maxWeight = s.weight; r.maxWeightDate = w.date; }
        const est = e1rm(s.weight, s.reps);
        if (est > r.bestE1rm) { r.bestE1rm = est; r.bestE1rmDate = w.date; r.bestE1rmSet = { weight: s.weight, reps: s.reps }; }
        if (s.reps > r.maxReps) r.maxReps = s.reps;
      }
      if (vol > r.maxVolumeSession) r.maxVolumeSession = vol;
    }
  }
  return map;
}

/** Which PRs does `w` set compared to the history before it? */
export function newRecordsIn(w: Workout, history: Workout[]): { exerciseId: string; kind: 'weight' | 'e1rm'; value: number }[] {
  const prior = computeRecords(history.filter((h) => h.date < w.date && h.id !== w.id));
  const out: { exerciseId: string; kind: 'weight' | 'e1rm'; value: number }[] = [];
  for (const ex of w.exercises) {
    const sets = doneSets(ex.sets);
    if (!sets.length) continue;
    const p = prior.get(ex.exerciseId);
    if (!p) continue; // first time is a baseline, not a PR
    const maxW = Math.max(...sets.map((s) => s.weight));
    const maxE = Math.max(...sets.map((s) => e1rm(s.weight, s.reps)));
    if (maxW > p.maxWeight && maxW > 0) out.push({ exerciseId: ex.exerciseId, kind: 'weight', value: maxW });
    else if (maxE > p.bestE1rm + 0.01 && maxE > 0) out.push({ exerciseId: ex.exerciseId, kind: 'e1rm', value: round(maxE) });
  }
  return out;
}

/** Hard sets per muscle group in a date range (primary = 1, secondary = 0.5) */
export function setsPerMuscle(workouts: Workout[], from: Date, to: Date = new Date()): Record<MuscleGroup, number> {
  const res = {} as Record<MuscleGroup, number>;
  for (const w of workouts) {
    const d = new Date(w.date);
    if (d < from || d > to) continue;
    for (const ex of w.exercises) {
      const def = exerciseLookup(ex.exerciseId);
      if (!def) continue;
      const n = doneSets(ex.sets).length;
      res[def.muscle] = (res[def.muscle] ?? 0) + n;
      for (const m of def.secondary) res[m] = (res[m] ?? 0) + n * 0.5;
    }
  }
  return res;
}

/** Last date each muscle group was trained (primary or secondary) */
export function lastTrainedByMuscle(workouts: Workout[]): Partial<Record<MuscleGroup, string>> {
  const res: Partial<Record<MuscleGroup, string>> = {};
  for (const w of workouts) {
    for (const ex of w.exercises) {
      const def = exerciseLookup(ex.exerciseId);
      if (!def || !doneSets(ex.sets).length) continue;
      for (const m of [def.muscle, ...def.secondary]) {
        if (!res[m] || res[m]! < w.date) res[m] = w.date;
      }
    }
  }
  return res;
}

// ---------- Cardio ----------

export const CARDIO_LABEL: Record<CardioType, string> = {
  running: 'Running', walking: 'Walking', treadmill: 'Treadmill', cycling: 'Cycling',
  elliptical: 'Elliptical', stairmaster: 'Stairmaster', hiit: 'HIIT',
};
export const CARDIO_TYPES = Object.keys(CARDIO_LABEL) as CardioType[];
export const CARDIO_HAS_DISTANCE: Record<CardioType, boolean> = {
  running: true, walking: true, treadmill: true, cycling: true, elliptical: false, stairmaster: false, hiit: false,
};

/**
 * MET value (Compendium of Physical Activities, approximations).
 * Uses speed when distance is known, otherwise the chosen intensity.
 */
export function cardioMET(type: CardioType, intensity: 'easy' | 'moderate' | 'hard', speedKmh?: number, incline = 0): number {
  const byInt = (e: number, m: number, h: number) => (intensity === 'easy' ? e : intensity === 'moderate' ? m : h);
  switch (type) {
    case 'running':
    case 'treadmill': {
      if (speedKmh && speedKmh > 0) {
        if (speedKmh < 6.5) return 4.3 + incline * 0.3; // brisk walk on treadmill
        if (speedKmh < 8.5) return 8.3 + incline * 0.4;
        if (speedKmh < 10) return 9.8 + incline * 0.4;
        if (speedKmh < 11.5) return 10.5 + incline * 0.4;
        if (speedKmh < 13) return 11.5 + incline * 0.4;
        return 12.8 + incline * 0.4;
      }
      return byInt(7, 9.8, 11.5) + incline * 0.4;
    }
    case 'walking':
      if (speedKmh && speedKmh > 0) return speedKmh < 4 ? 2.8 : speedKmh < 5.5 ? 3.5 : speedKmh < 6.5 ? 4.3 : 5;
      return byInt(2.8, 3.5, 4.5);
    case 'cycling':
      if (speedKmh && speedKmh > 0) return speedKmh < 16 ? 4 : speedKmh < 19 ? 6.8 : speedKmh < 22.5 ? 8 : speedKmh < 25.5 ? 10 : 12;
      return byInt(4.5, 7, 10);
    case 'elliptical': return byInt(4.6, 5.5, 7.5);
    case 'stairmaster': return byInt(6.8, 8.8, 10);
    case 'hiit': return byInt(6, 8, 10.5);
  }
}

export function ageFromProfile(p?: Profile): number | undefined {
  return p?.birthYear ? new Date().getFullYear() - p.birthYear : undefined;
}

/**
 * Estimated kcal. Uses the Keytel et al. (2005) heart-rate equation when avg HR,
 * age, weight and sex are known; otherwise MET × kg × hours. Always an estimate.
 */
export function estimateCardioCalories(opts: {
  type: CardioType; intensity: 'easy' | 'moderate' | 'hard'; durationMin: number;
  distanceKm?: number; incline?: number; avgHr?: number; weightKg?: number; profile?: Profile;
}): { kcal: number; method: 'heart-rate' | 'MET' | 'MET (default 70 kg)' } {
  const { type, intensity, durationMin, distanceKm, incline, avgHr, profile } = opts;
  const age = ageFromProfile(profile);
  const w = opts.weightKg;
  if (durationMin <= 0) return { kcal: 0, method: 'MET' };
  if (avgHr && age && w && profile && profile.sex !== 'unspecified' && avgHr > 80) {
    const perMin = profile.sex === 'male'
      ? (-55.0969 + 0.6309 * avgHr + 0.1988 * w + 0.2017 * age) / 4.184
      : (-20.4022 + 0.4472 * avgHr - 0.1263 * w + 0.074 * age) / 4.184;
    if (perMin > 0) return { kcal: Math.round(perMin * durationMin), method: 'heart-rate' };
  }
  const speed = distanceKm && durationMin ? distanceKm / (durationMin / 60) : undefined;
  const met = cardioMET(type, intensity, speed, incline ?? 0);
  const kg = w ?? 70;
  return { kcal: Math.round(met * kg * (durationMin / 60)), method: w ? 'MET' : 'MET (default 70 kg)' };
}

export function paceMinPerKm(distanceKm?: number, durationMin?: number): number | undefined {
  if (!distanceKm || !durationMin || distanceKm <= 0) return undefined;
  return durationMin / distanceKm;
}
export function fmtPace(p?: number): string {
  if (!p || !isFinite(p)) return '—';
  const m = Math.floor(p);
  const s = Math.round((p - m) * 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, '0')}`;
}
export function speedKmh(distanceKm?: number, durationMin?: number): number | undefined {
  if (!distanceKm || !durationMin) return undefined;
  return distanceKm / (durationMin / 60);
}

// ---------- Recovery ----------

export interface RecoveryEstimate {
  score: number; // 0-100
  label: 'Ready' | 'Moderate' | 'Low';
  factors: { name: string; impact: number; detail: string }[];
  basedOn: string; // date key
}

/**
 * Rule-based recovery estimate from the user's own manual logs. Returns null when there is no log
 * from today or yesterday — we never invent a score without data.
 */
export function estimateRecovery(logs: RecoveryLog[], workouts: Workout[], cardio: CardioSession[]): RecoveryEstimate | null {
  if (!logs.length) return null;
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date));
  const latest = sorted[0];
  const age = daysBetween(new Date(latest.date + 'T00:00'), new Date());
  if (age > 1) return null;
  const factors: RecoveryEstimate['factors'] = [];
  let score = 70;

  const sleepDelta = Math.max(-3, Math.min(1.5, latest.sleepHours - 7.5));
  const sleepImpact = Math.round(sleepDelta * 8);
  factors.push({ name: 'Sleep duration', impact: sleepImpact, detail: `${latest.sleepHours} h logged` });
  const qImpact = (latest.sleepQuality - 3) * 4;
  factors.push({ name: 'Sleep quality', impact: qImpact, detail: `${latest.sleepQuality}/5` });
  const fImpact = -(latest.fatigue - 2) * 6;
  factors.push({ name: 'Fatigue', impact: fImpact, detail: `${latest.fatigue}/5` });
  const sImpact = -(latest.soreness - 2) * 5;
  factors.push({ name: 'Soreness', impact: sImpact, detail: `${latest.soreness}/5` });
  score += sleepImpact + qImpact + fImpact + sImpact;

  // Resting HR vs personal baseline (needs ≥ 4 earlier readings)
  const rhrHist = sorted.slice(1, 15).map((l) => l.restingHr).filter((x): x is number => !!x);
  if (latest.restingHr && rhrHist.length >= 4) {
    const base = rhrHist.reduce((a, b) => a + b, 0) / rhrHist.length;
    const diff = latest.restingHr - base;
    const impact = Math.round(Math.max(-15, Math.min(6, -diff * 2.5)));
    factors.push({ name: 'Resting HR vs baseline', impact, detail: `${latest.restingHr} bpm vs ${Math.round(base)} avg` });
    score += impact;
  }

  // Training load in the last 48h
  const since = addDays(new Date(), -2);
  const recentSets = workouts.filter((w) => new Date(w.date) >= since).reduce((t, w) => t + workoutSetCount(w), 0);
  const recentHard = cardio.filter((c) => new Date(c.date) >= since && c.intensity === 'hard').length;
  const loadImpact = -Math.min(15, Math.round(recentSets / 4) + recentHard * 4);
  if (loadImpact !== 0) {
    factors.push({ name: 'Training load (48 h)', impact: loadImpact, detail: `${recentSets} sets, ${recentHard} hard cardio` });
    score += loadImpact;
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, label: score >= 67 ? 'Ready' : score >= 40 ? 'Moderate' : 'Low', factors, basedOn: latest.date };
}

// ---------- Streaks ----------

export function activeDayKeys(workouts: Workout[], cardio: CardioSession[]): Set<string> {
  const s = new Set<string>();
  workouts.forEach((w) => s.add(dayKey(w.date)));
  cardio.forEach((c) => s.add(dayKey(c.date)));
  return s;
}

/** Consecutive active days ending today (or yesterday if today has no activity yet) */
export function dayStreak(days: Set<string>): number {
  let d = startOfDay();
  if (!days.has(dayKey(d))) d = addDays(d, -1);
  let n = 0;
  while (days.has(dayKey(d))) { n++; d = addDays(d, -1); }
  return n;
}

/** Consecutive weeks (Mon–Sun) hitting the weekly session goal; current week counts once met */
export function weekStreak(workouts: Workout[], cardio: CardioSession[], goal: number): number {
  const counts = new Map<string, number>();
  const add = (iso: string) => {
    const k = dayKey(startOfWeek(new Date(iso)));
    counts.set(k, (counts.get(k) ?? 0) + 1);
  };
  workouts.forEach((w) => add(w.date));
  cardio.forEach((c) => add(c.date));
  let wk = startOfWeek();
  let n = 0;
  if ((counts.get(dayKey(wk)) ?? 0) >= goal) n++;
  wk = addDays(wk, -7);
  while ((counts.get(dayKey(wk)) ?? 0) >= goal) { n++; wk = addDays(wk, -7); }
  return n;
}

// ---------- Nutrition ----------

/** Mifflin-St Jeor BMR × activity, adjusted for goal. Returns null when inputs are missing. */
export function suggestTargets(p: Profile, weightKg?: number) {
  const age = ageFromProfile(p);
  if (!weightKg || !p.heightCm || !age || p.sex === 'unspecified') return null;
  const bmr = 10 * weightKg + 6.25 * p.heightCm - 5 * age + (p.sex === 'male' ? 5 : -161);
  const activity = p.weeklyGoal >= 5 ? 1.725 : p.weeklyGoal >= 3 ? 1.55 : 1.375;
  let kcal = bmr * activity;
  if (p.goal === 'fat_loss') kcal -= 450;
  if (p.goal === 'hypertrophy') kcal += 250;
  kcal = Math.round(kcal / 10) * 10;
  const protein = Math.round(weightKg * (p.goal === 'fat_loss' ? 2.2 : 1.8));
  const fat = Math.round((kcal * 0.27) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const waterMl = Math.round((weightKg * 35) / 250) * 250;
  return { calories: kcal, protein, carbs, fat, waterMl, bmr: Math.round(bmr) };
}

export function weekKeyRange(weeksBack: number): { start: Date; label: string }[] {
  const out: { start: Date; label: string }[] = [];
  const cur = startOfWeek();
  for (let i = weeksBack - 1; i >= 0; i--) {
    const s = addDays(cur, -7 * i);
    out.push({ start: s, label: s.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) });
  }
  return out;
}

export function recoveryLabelColor(score: number): string {
  return score >= 67 ? 'var(--color-lime)' : score >= 40 ? 'var(--color-amber)' : 'var(--color-rose)';
}

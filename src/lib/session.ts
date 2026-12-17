import { db } from '../db/db';
import { delKV, getKV, setKV } from '../db/kv';
import type { ActiveSession, Plan, Workout } from '../db/types';
import { overloadAdvice } from '../coach/engine';
import { doneSets, newRecordsIn } from './fitness';
import { dayKey } from './date';
import { planDayLabel } from './plans';

export async function hasActiveSession() {
  return !!(await getKV<ActiveSession>('activeSession'));
}

/**
 * Start a workout, optionally from one day of a plan. Sets are prefilled with the plan's
 * target kg when given, otherwise with the coach's progressive-overload suggestion.
 */
export async function startSession(plan?: Plan, dayIndex = 0) {
  const workouts = plan ? await db.workouts.toArray() : [];
  const day = plan?.days[dayIndex];
  const session: ActiveSession = {
    startedAt: new Date().toISOString(),
    name: plan ? planDayLabel(plan, dayIndex) : 'Workout',
    planId: plan?.id,
    planDay: plan ? dayIndex : undefined,
    exercises: (day?.exercises ?? []).map((pe) => {
      const adv = overloadAdvice(pe.exerciseId, workouts, pe.reps, pe.sets);
      const weight = pe.weight ?? adv.weight ?? 0;
      return {
        exerciseId: pe.exerciseId,
        targetReps: pe.reps,
        sets: Array.from({ length: pe.sets }, () => ({ weight, reps: pe.reps, done: false })),
      };
    }),
  };
  await setKV('activeSession', session);
  return session;
}

export async function saveSessionDraft(s: ActiveSession) {
  await setKV('activeSession', s);
}

export async function discardSession() {
  await delKV('activeSession');
}

/** Persist the active session as a workout. Returns the new id and any PRs set. */
export async function finishSession(s: ActiveSession) {
  const exercises = s.exercises
    .map((e) => ({ ...e, sets: doneSets(e.sets) }))
    .filter((e) => e.sets.length > 0);
  const w: Workout = {
    date: s.startedAt,
    name: s.name.trim() || 'Workout',
    planId: s.planId,
    planDay: s.planDay,
    durationSec: Math.round((Date.now() - new Date(s.startedAt).getTime()) / 1000),
    exercises,
    notes: s.notes,
  };
  const history = await db.workouts.toArray();
  const prs = newRecordsIn(w, history);
  const id = await db.transaction('rw', [db.workouts, db.kv, db.schedule], async () => {
    const newId = (await db.workouts.add(w)) as number;
    await db.kv.delete('activeSession');
    const today = dayKey(s.startedAt);
    const sched = await db.schedule.where('date').equals(today).filter((x) => x.kind === 'gym' && !x.done).first();
    if (sched) await db.schedule.update(sched.id!, { done: true });
    return newId;
  });
  return { id, prs };
}

import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { getProfile } from '../db/kv';
import { dayKey } from '../lib/date';
import type { CoachData } from '../coach/engine';

export const useWorkouts = () => useLiveQuery(() => db.workouts.orderBy('date').reverse().toArray(), []);
export const useCardio = () => useLiveQuery(() => db.cardio.orderBy('date').reverse().toArray(), []);
export const usePlans = () => useLiveQuery(() => db.plans.toArray(), []);
export const useRecoveryLogs = () => useLiveQuery(() => db.recovery.orderBy('date').reverse().toArray(), []);
export const useBody = () => useLiveQuery(() => db.body.orderBy('date').toArray(), []);

export async function latestWeight(): Promise<number | undefined> {
  const rows = await db.body.orderBy('date').reverse().toArray();
  return rows.find((r) => r.weight)?.weight;
}
export const useLatestWeight = () => useLiveQuery(async () => (await latestWeight()) ?? null, []);

export function useCoachData(): CoachData | undefined {
  return useLiveQuery(async () => {
    const [workouts, cardio, recovery, plans, schedule, mealsToday, profile, lw] = await Promise.all([
      db.workouts.toArray(), db.cardio.toArray(), db.recovery.toArray(), db.plans.toArray(),
      db.schedule.toArray(), db.meals.where('date').equals(dayKey()).toArray(), getProfile(), latestWeight(),
    ]);
    return { workouts, cardio, recovery, plans, schedule, mealsToday, profile, latestWeight: lw };
  }, []);
}

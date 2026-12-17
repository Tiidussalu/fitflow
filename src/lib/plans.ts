import type { Plan, Workout } from '../db/types';

/** "Upper/Lower · Day 2 – Lower A" style label for a plan day */
export function planDayLabel(plan: Plan, dayIndex = 0): string {
  const day = plan.days[dayIndex];
  if (!day) return plan.name;
  return plan.days.length > 1 ? `${plan.name} · ${day.name}` : plan.name;
}

/** The day that follows the most recently completed day of this plan (rotates). */
export function nextPlanDay(plan: Plan, workouts: Workout[]): number {
  if (!plan.days.length) return 0;
  const last = workouts
    .filter((w) => w.planId === plan.id && w.planDay != null)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last || last.planDay == null) return 0;
  return (last.planDay + 1) % plan.days.length;
}

export function planExerciseCount(plan: Plan): number {
  return plan.days.reduce((a, d) => a + d.exercises.length, 0);
}

import { EXERCISE_LIBRARY, exerciseMap } from '../db/exerciseLibrary';
import type { Exercise } from '../db/types';

// Custom exercises live in IndexedDB; this cache is kept in sync by <ExerciseSync/> in App.
let customCache = new Map<string, Exercise>();

export function setCustomExercises(list: Exercise[]) {
  customCache = new Map(list.map((e) => [e.id, e]));
}

export function exerciseLookup(id: string): Exercise | undefined {
  return exerciseMap.get(id) ?? customCache.get(id);
}

export function exerciseName(id: string): string {
  return exerciseLookup(id)?.name ?? 'Unknown exercise';
}

export function allExercises(): Exercise[] {
  return [...EXERCISE_LIBRARY, ...customCache.values()];
}

/** Fuzzy search by name, used by the coach and the library */
export function findExercise(query: string): Exercise | undefined {
  const q = query.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim();
  if (!q) return undefined;
  const all = allExercises();
  const exact = all.find((e) => e.name.toLowerCase() === q);
  if (exact) return exact;
  const words = q.split(/\s+/).filter((w) => w.length > 2);
  let best: { e: Exercise; s: number } | undefined;
  for (const e of all) {
    const n = e.name.toLowerCase();
    let s = 0;
    for (const w of words) if (n.includes(w)) s += w.length;
    if (n.includes(q)) s += 20;
    // ties keep the earlier (more canonical) library entry, e.g. "squat" → Barbell Back Squat
    if (s > 0 && (!best || s > best.s)) best = { e, s };
  }
  return best?.e;
}

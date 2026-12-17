/** Converts a v1 single-day plan ({ exercises }) into the multi-day shape ({ days }). Mutates and returns it. */
export function normalizePlanInPlace(p: Record<string, unknown>) {
  if (!Array.isArray(p.days)) {
    const exercises = Array.isArray(p.exercises) ? p.exercises : [];
    p.days = [{ name: 'Day 1', exercises }];
  }
  delete p.exercises;
  return p;
}

export type MuscleGroup =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'core';

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'kettlebell';

export interface Exercise {
  id: string;
  name: string;
  muscle: MuscleGroup;
  secondary: MuscleGroup[];
  equipment: Equipment;
  compound: boolean;
  steps: string[];
  tips: string;
  custom?: boolean;
}

export interface SetEntry {
  weight: number; // kg
  reps: number;
  done: boolean;
}

export interface WorkoutExercise {
  exerciseId: string;
  sets: SetEntry[];
  targetReps?: number;
}

export interface Workout {
  id?: number;
  date: string; // ISO datetime (start)
  name: string;
  planId?: number;
  planDay?: number; // index into Plan.days
  durationSec: number;
  exercises: WorkoutExercise[];
  notes?: string;
  demo?: boolean;
}

export interface PlanExercise {
  exerciseId: string;
  sets: number;
  reps: number;
  weight?: number; // target kg (optional; empty = let the coach suggest)
}

export interface PlanDay {
  name: string;
  exercises: PlanExercise[];
}

/** A training plan/split made of one or more days, e.g. "Upper/Lower" with 4 days */
export interface Plan {
  id?: number;
  name: string;
  description?: string;
  days: PlanDay[];
  createdAt: string;
  demo?: boolean;
}

export type CardioType = 'running' | 'walking' | 'treadmill' | 'cycling' | 'elliptical' | 'stairmaster' | 'hiit';

export interface CardioSession {
  id?: number;
  date: string; // ISO datetime
  type: CardioType;
  durationMin: number;
  distanceKm?: number;
  avgHr?: number;
  maxHr?: number;
  incline?: number;
  intensity: 'easy' | 'moderate' | 'hard';
  calories: number; // estimated
  notes?: string;
  demo?: boolean;
}

export interface BodyMetric {
  id?: number;
  date: string; // yyyy-mm-dd
  weight?: number;
  bodyFat?: number;
  chest?: number;
  waist?: number;
  hips?: number;
  arm?: number;
  thigh?: number;
  demo?: boolean;
}

export interface ProgressPhoto {
  id?: number;
  date: string; // yyyy-mm-dd
  blob: Blob;
  note?: string;
}

export interface RecoveryLog {
  id?: number;
  date: string; // yyyy-mm-dd (unique)
  sleepHours: number;
  sleepQuality: number; // 1-5
  fatigue: number; // 1-5 (5 = exhausted)
  soreness: number; // 1-5 (5 = very sore)
  sorenessAreas: MuscleGroup[];
  restingHr?: number;
  notes?: string;
  demo?: boolean;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface Meal {
  id?: number;
  date: string; // yyyy-mm-dd
  mealType: MealType;
  name: string;
  servings: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  demo?: boolean;
}

export interface Food {
  id?: number;
  name: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface WaterLog {
  id?: number;
  date: string; // yyyy-mm-dd
  ml: number;
  at: string; // ISO
  demo?: boolean;
}

export type ScheduleKind = 'gym' | 'cardio' | 'rest' | 'other';

export interface ScheduledItem {
  id?: number;
  date: string; // yyyy-mm-dd
  kind: ScheduleKind;
  title: string;
  planId?: number;
  planDay?: number;
  done: boolean;
  notes?: string;
  demo?: boolean;
}

export interface Backup {
  id?: number;
  createdAt: string;
  reason: 'auto' | 'pre-import' | 'pre-reset' | 'manual';
  size: number;
  json: string;
}

export interface KV {
  key: string;
  value: unknown;
}

export type Goal = 'strength' | 'hypertrophy' | 'fat_loss' | 'endurance' | 'hybrid' | 'general';
export type Experience = 'beginner' | 'intermediate' | 'advanced';

export interface Profile {
  name: string;
  sex: 'male' | 'female' | 'unspecified';
  birthYear?: number;
  heightCm?: number;
  goal: Goal;
  experience: Experience;
  weeklyGoal: number; // sessions per week
  targets: { calories: number; protein: number; carbs: number; fat: number; waterMl: number };
}

export interface Settings {
  restSeconds: number;
  sound: boolean;
  autoBackup: boolean;
  keepBackups: number;
}

export interface ActiveSession {
  startedAt: string;
  name: string;
  planId?: number;
  planDay?: number;
  exercises: WorkoutExercise[];
  notes?: string;
}

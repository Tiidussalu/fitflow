import Dexie, { type EntityTable } from 'dexie';
import { normalizePlanInPlace } from './planMigrate';
import type {
  Backup, BodyMetric, CardioSession, Exercise, Food, KV, Meal, Plan,
  ProgressPhoto, RecoveryLog, ScheduledItem, WaterLog, Workout,
} from './types';

export class FitflowDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>;
  workouts!: EntityTable<Workout, 'id'>;
  plans!: EntityTable<Plan, 'id'>;
  cardio!: EntityTable<CardioSession, 'id'>;
  body!: EntityTable<BodyMetric, 'id'>;
  photos!: EntityTable<ProgressPhoto, 'id'>;
  recovery!: EntityTable<RecoveryLog, 'id'>;
  meals!: EntityTable<Meal, 'id'>;
  foods!: EntityTable<Food, 'id'>;
  water!: EntityTable<WaterLog, 'id'>;
  schedule!: EntityTable<ScheduledItem, 'id'>;
  backups!: EntityTable<Backup, 'id'>;
  kv!: EntityTable<KV, 'key'>;

  constructor() {
    super('fitflow');
    this.version(1).stores({
      exercises: 'id, muscle, name',
      workouts: '++id, date, planId',
      plans: '++id, name',
      cardio: '++id, date, type',
      body: '++id, date',
      photos: '++id, date',
      recovery: '++id, &date',
      meals: '++id, date',
      foods: '++id, name',
      water: '++id, date',
      schedule: '++id, date',
      backups: '++id, createdAt',
      kv: 'key',
    });
    // v2: plans become multi-day (plan → days → exercises with optional target kg)
    this.version(2).stores({}).upgrade((tx) =>
      tx.table('plans').toCollection().modify((p: Record<string, unknown>) => { normalizePlanInPlace(p); }),
    );
  }
}

export const db = new FitflowDB();

/** Tables included in export/import (order matters for restore) */
export const DATA_TABLES = [
  'exercises', 'workouts', 'plans', 'cardio', 'body', 'photos', 'recovery',
  'meals', 'foods', 'water', 'schedule', 'kv',
] as const;
export type DataTable = (typeof DATA_TABLES)[number];

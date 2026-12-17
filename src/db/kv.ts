import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import type { ActiveSession, Profile, Settings } from './types';

export const DEFAULT_PROFILE: Profile = {
  name: '',
  sex: 'unspecified',
  goal: 'general',
  experience: 'beginner',
  weeklyGoal: 4,
  targets: { calories: 2400, protein: 150, carbs: 260, fat: 75, waterMl: 2500 },
};

export const DEFAULT_SETTINGS: Settings = {
  restSeconds: 90,
  sound: true,
  autoBackup: true,
  keepBackups: 7,
};

export async function getKV<T>(key: string): Promise<T | undefined> {
  const row = await db.kv.get(key);
  return row?.value as T | undefined;
}
export async function setKV<T>(key: string, value: T) {
  await db.kv.put({ key, value });
}
export async function delKV(key: string) {
  await db.kv.delete(key);
}

export async function getProfile(): Promise<Profile> {
  const p = await getKV<Partial<Profile>>('profile');
  return { ...DEFAULT_PROFILE, ...p, targets: { ...DEFAULT_PROFILE.targets, ...p?.targets } };
}
export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await getKV<Partial<Settings>>('settings')) };
}

export function useProfile(): Profile | undefined {
  return useLiveQuery(getProfile, []);
}
export function useSettings(): Settings | undefined {
  return useLiveQuery(getSettings, []);
}
export function useActiveSession(): ActiveSession | null | undefined {
  return useLiveQuery(async () => (await getKV<ActiveSession>('activeSession')) ?? null, []);
}

export async function saveProfile(p: Profile) { await setKV('profile', p); }
export async function saveSettings(s: Settings) { await setKV('settings', s); }

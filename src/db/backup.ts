import { db, DATA_TABLES, type DataTable } from './db';
import { getSettings, getKV, setKV } from './kv';
import { normalizePlanInPlace } from './planMigrate';
import type { Backup } from './types';

export const EXPORT_FORMAT = 'fitflow-backup';
export const EXPORT_VERSION = 1;

interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  includesPhotos: boolean;
  tables: Partial<Record<DataTable, unknown[]>>;
}

type BlobMarker = { __blob: string };

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}
async function dataUrlToBlob(url: string): Promise<Blob> {
  const res = await fetch(url);
  return res.blob();
}

/** Serialise all user data. Photos are inlined as data URLs when includePhotos is true. */
export async function exportData(includePhotos = true): Promise<string> {
  const tables: ExportFile['tables'] = {};
  for (const t of DATA_TABLES) {
    if (t === 'photos' && !includePhotos) continue;
    const rows = await db.table(t).toArray();
    if (t === 'photos') {
      tables[t] = await Promise.all(
        rows.map(async (r: { blob: Blob }) => ({ ...r, blob: { __blob: await blobToDataUrl(r.blob) } as BlobMarker })),
      );
    } else if (t === 'kv') {
      tables[t] = rows.filter((r: { key: string }) => !r.key.startsWith('_'));
    } else {
      tables[t] = rows;
    }
  }
  const file: ExportFile = {
    format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: new Date().toISOString(), includesPhotos: includePhotos, tables,
  };
  return JSON.stringify(file);
}

export class ImportError extends Error {}

export function parseBackup(text: string): ExportFile {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new ImportError('This file is not valid JSON.'); }
  const f = data as ExportFile;
  if (!f || typeof f !== 'object' || f.format !== EXPORT_FORMAT) throw new ImportError('This is not a FITFLOW backup file.');
  if (typeof f.version !== 'number' || f.version > EXPORT_VERSION) throw new ImportError('This backup was made by a newer version of FITFLOW.');
  if (!f.tables || typeof f.tables !== 'object') throw new ImportError('The backup has no data.');
  for (const [k, v] of Object.entries(f.tables)) {
    if (!(DATA_TABLES as readonly string[]).includes(k)) throw new ImportError(`Unknown table "${k}" in backup.`);
    if (!Array.isArray(v)) throw new ImportError(`Table "${k}" is malformed.`);
  }
  return f;
}

/** Replace all local data with the backup contents. A safety snapshot is taken first. */
export async function importData(text: string, reason: Backup['reason'] = 'pre-import') {
  const f = parseBackup(text);
  await createBackup(reason);
  const photos = f.tables.photos
    ? await Promise.all((f.tables.photos as { blob: BlobMarker }[]).map(async (p) => ({ ...p, blob: await dataUrlToBlob(p.blob.__blob) })))
    : undefined;
  const tables = DATA_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    // internal flags (keys starting with "_") are device-local and survive imports
    const internal = (await db.kv.toArray()).filter((r) => r.key.startsWith('_'));
    for (const t of DATA_TABLES) {
      // Keep existing photos when restoring a backup that doesn't contain them (auto-backups)
      if (t === 'photos' && !f.includesPhotos) continue;
      await db.table(t).clear();
      let rows = t === 'photos' ? photos : f.tables[t];
      // backups made before multi-day plans existed are upgraded on the fly
      if (t === 'plans' && rows) rows = (rows as Record<string, unknown>[]).map((p) => normalizePlanInPlace({ ...p }));
      if (rows?.length) await db.table(t).bulkAdd(rows);
    }
    await db.kv.bulkPut(internal);
  });
}

export async function createBackup(reason: Backup['reason']) {
  const json = await exportData(false);
  await db.backups.add({ createdAt: new Date().toISOString(), reason, size: json.length, json });
  const { keepBackups } = await getSettings();
  const all = await db.backups.orderBy('createdAt').reverse().toArray();
  const extra = all.slice(Math.max(keepBackups, 2)).map((b) => b.id!).filter(Boolean);
  if (extra.length) await db.backups.bulkDelete(extra);
}

/** Called at startup and when the app goes to background: one automatic snapshot per 24 h. */
export async function maybeAutoBackup() {
  try {
    const s = await getSettings();
    if (!s.autoBackup) return;
    const last = await getKV<string>('_lastAutoBackup');
    if (last && Date.now() - new Date(last).getTime() < 24 * 3600 * 1000) return;
    await createBackup('auto');
    await setKV('_lastAutoBackup', new Date().toISOString());
  } catch (err) {
    console.warn('Auto backup failed', err);
  }
}

export async function restoreBackup(id: number) {
  const b = await db.backups.get(id);
  if (!b) throw new ImportError('Backup not found.');
  await importData(b.json, 'pre-import');
}

/** Save/share a JSON file. On iPhone this opens the share sheet (Save to Files / iCloud Drive / AirDrop). */
export async function downloadFile(content: string, filename: string) {
  const blob = new Blob([content], { type: 'application/json' });
  const file = new File([blob], filename, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)) {
    try {
      await nav.share({ files: [file], title: filename });
      return;
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

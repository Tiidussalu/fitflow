import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive, Database, Download, HardDrive, Info, RefreshCw, RotateCcw, Share, Smartphone, Sparkles, Trash2, Upload, Volume2,
} from 'lucide-react';
import { db } from '../db/db';
import { getKV, saveSettings, useSettings } from '../db/kv';
import { createBackup, downloadFile, exportData, importData, ImportError, requestPersistence, restoreBackup } from '../db/backup';
import { deleteDemoData, resetAllData, seedDemoData } from '../db/seed';
import { dayKey, fmtDate, fmtTime } from '../lib/date';
import { useFeedback, useSafeAction } from '../components/feedback';
import { Badge, Button, Card, Field, IconButton, LoadingPage, NumInput, Page, PageHeader, Section, Segmented, cx } from '../components/ui';

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cx('relative h-7 w-12 shrink-0 rounded-full transition', on ? 'bg-lime' : 'bg-card-2 border border-line')}>
      <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', on ? 'left-[22px]' : 'left-0.5')} />
    </button>
  );
}

const fmtBytes = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

export default function Settings() {
  const settings = useSettings();
  const backups = useLiveQuery(() => db.backups.orderBy('createdAt').reverse().toArray(), []);
  const demo = useLiveQuery(() => getKV<boolean>('_demoLoaded'), []);
  const foods = useLiveQuery(() => db.foods.toArray(), []);
  const [storage, setStorage] = useState<{ usage?: number; quota?: number; persisted?: boolean }>({});
  const [withPhotos, setWithPhotos] = useState(true);
  const [busy, setBusy] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const run = useSafeAction();
  const { confirm, toast } = useFeedback();
  const standalone = window.matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;

  const refreshStorage = async () => {
    try {
      const est = await navigator.storage?.estimate?.();
      const persisted = await navigator.storage?.persisted?.();
      setStorage({ usage: est?.usage, quota: est?.quota, persisted });
    } catch { /* unsupported */ }
  };
  useEffect(() => { void refreshStorage(); }, [backups]);

  if (!settings || !backups || !foods) return <LoadingPage />;
  const set = (patch: Partial<typeof settings>) => run(() => saveSettings({ ...settings, ...patch }));

  const doExport = async () => {
    setBusy('export');
    await run(async () => {
      const json = await exportData(withPhotos);
      await downloadFile(json, `fitflow-backup-${dayKey()}.json`);
    });
    setBusy('');
  };

  const doImport = async (file?: File) => {
    if (!file) return;
    if (fileRef.current) fileRef.current.value = '';
    const ok = await confirm({ title: 'Import backup?', text: 'This replaces ALL data on this device with the contents of the file. A safety snapshot of your current data is created first.', confirm: 'Import', danger: true });
    if (!ok) return;
    setBusy('import');
    try {
      await importData(await file.text());
      toast('Backup imported', 'success');
    } catch (err) {
      toast(err instanceof ImportError ? err.message : `Import failed: ${String(err)}`, 'error');
    }
    setBusy('');
  };

  return (
    <Page>
      <PageHeader title="Settings" back />

      {!standalone && (
        <Card className="border-lime/30">
          <p className="flex items-center gap-2 font-semibold"><Smartphone size={18} className="text-lime" /> Install on iPhone</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-mute">
            <li>Open this page in <b className="text-ink">Safari</b>.</li>
            <li>Tap the <Share size={13} className="inline" /> <b className="text-ink">Share</b> button.</li>
            <li>Choose <b className="text-ink">Add to Home Screen</b> → <b className="text-ink">Add</b>.</li>
          </ol>
          <p className="mt-2 text-xs text-faint">FITFLOW then opens full-screen and works offline.</p>
        </Card>
      )}

      <Section title="Workout">
        <Card className="space-y-4">
          <Field label="Default rest timer">
            <Segmented value={String(settings.restSeconds)} onChange={(v) => set({ restSeconds: Number(v) })} options={[60, 90, 120, 180, 240].map((s) => ({ value: String(s), label: s < 120 ? `${s}s` : `${s / 60}m` }))} />
          </Field>
          <div className="flex items-center gap-3">
            <Volume2 size={18} className="text-mute" />
            <div className="flex-1"><p className="font-medium">Timer sound</p><p className="text-xs text-faint">Beep when rest is over (respects the silent switch).</p></div>
            <Toggle on={settings.sound} onChange={(v) => set({ sound: v })} label="Timer sound" />
          </div>
        </Card>
      </Section>

      <Section title="Export & import">
        <Card className="space-y-3">
          <p className="text-sm text-mute">Your data lives only on this device. Export regularly and keep the file somewhere safe (Files / iCloud Drive).</p>
          <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-[#B5F36B]" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} /> Include progress photos (bigger file)</label>
          <div className="grid grid-cols-2 gap-2">
            <Button icon={Download} disabled={!!busy} onClick={doExport}>{busy === 'export' ? 'Exporting…' : 'Export JSON'}</Button>
            <Button variant="secondary" icon={Upload} disabled={!!busy} onClick={() => fileRef.current?.click()}>{busy === 'import' ? 'Importing…' : 'Import JSON'}</Button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => doImport(e.target.files?.[0])} />
        </Card>
      </Section>

      <Section title="Automatic backups">
        <Card className="space-y-3">
          <div className="flex items-center gap-3">
            <Archive size={18} className="text-mute" />
            <div className="flex-1"><p className="font-medium">Daily local snapshots</p><p className="text-xs text-faint">One snapshot per day (excluding photos), kept inside the app. Protects against accidental deletes and bad imports — not against losing the phone.</p></div>
            <Toggle on={settings.autoBackup} onChange={(v) => set({ autoBackup: v })} label="Automatic backups" />
          </div>
          <Field label="Snapshots to keep"><NumInput value={settings.keepBackups} step="1" onChange={(v) => set({ keepBackups: Math.min(30, Math.max(2, Math.round(v ?? 7))) })} /></Field>
          <Button variant="secondary" size="sm" icon={Archive} onClick={() => run(() => createBackup('manual'), 'Snapshot created')}>Create snapshot now</Button>
          {backups.length === 0 ? <p className="text-sm text-faint">No snapshots yet.</p> : (
            <div className="divide-y divide-line/60">
              {backups.map((b) => (
                <div key={b.id} className="flex items-center gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{fmtDate(b.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })} · {fmtTime(b.createdAt)}</p>
                    <p className="text-xs text-faint"><Badge tone="mute">{b.reason}</Badge> {fmtBytes(b.size)}</p>
                  </div>
                  <IconButton icon={RotateCcw} label="Restore snapshot" className="h-9 w-9" onClick={async () => {
                    if (!(await confirm({ title: 'Restore this snapshot?', text: 'Current data will be replaced (a safety snapshot is made first). Photos are kept.', confirm: 'Restore', danger: true }))) return;
                    await run(() => restoreBackup(b.id!), 'Snapshot restored');
                  }} />
                  <IconButton icon={Download} label="Download snapshot" className="h-9 w-9" onClick={() => run(() => downloadFile(b.json, `fitflow-snapshot-${b.createdAt.slice(0, 10)}.json`))} />
                  <IconButton icon={Trash2} label="Delete snapshot" className="h-9 w-9 text-rose" onClick={() => run(() => db.backups.delete(b.id!))} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </Section>

      <Section title="Storage">
        <Card className="space-y-2 text-sm">
          <p className="flex items-center gap-2"><HardDrive size={16} className="text-mute" /> Used: <b className="tabular">{storage.usage != null ? fmtBytes(storage.usage) : 'unknown'}</b>{storage.quota ? <span className="text-faint"> of ~{fmtBytes(storage.quota)}</span> : null}</p>
          <p className="flex items-center gap-2"><Database size={16} className="text-mute" /> Persistent storage: <b>{storage.persisted ? 'granted' : 'not granted'}</b></p>
          {!storage.persisted && <Button size="sm" variant="secondary" onClick={async () => { const ok = await requestPersistence(); toast(ok ? 'Persistent storage granted' : 'The browser declined — installing to the Home Screen helps', ok ? 'success' : 'info'); void refreshStorage(); }}>Request persistent storage</Button>}
          <p className="text-xs text-faint">Installed Home Screen apps on iOS keep their data. Uninstalling the app (removing it from the Home Screen) or clearing Safari website data deletes it — export first.</p>
        </Card>
      </Section>

      {foods.length > 0 && (
        <Section title="My foods">
          <Card className="divide-y divide-line/60 !py-1">
            {foods.map((f) => (
              <div key={f.id} className="flex items-center gap-2 py-2">
                <p className="min-w-0 flex-1 truncate text-sm">{f.name} <span className="text-faint">· {f.calories} kcal</span></p>
                <IconButton icon={Trash2} label={`Delete ${f.name}`} className="h-8 w-8 text-rose" onClick={() => run(() => db.foods.delete(f.id!))} />
              </div>
            ))}
          </Card>
        </Section>
      )}

      <Section title="Data">
        <Card className="space-y-2">
          {demo ? (
            <Button variant="secondary" icon={Sparkles} className="w-full" onClick={async () => {
              if (!(await confirm({ title: 'Delete demo data?', text: 'Removes the sample workouts, cardio, meals, recovery logs, measurements and plans. Anything you added yourself is kept.', confirm: 'Delete demo data', danger: true }))) return;
              await run(deleteDemoData, 'Demo data deleted');
            }}>Delete demo data</Button>
          ) : (
            <Button variant="secondary" icon={Sparkles} className="w-full" onClick={async () => {
              if (!(await confirm({ title: 'Load demo data?', text: 'Adds 6 weeks of sample data. You can delete it again later.', confirm: 'Load' }))) return;
              await run(async () => { await seedDemoData(); await db.kv.put({ key: '_demoLoaded', value: true }); }, 'Demo data loaded');
            }}>Load demo data</Button>
          )}
          <Button variant="danger" icon={Trash2} className="w-full" onClick={async () => {
            if (!(await confirm({ title: 'Erase everything?', text: 'Deletes ALL workouts, logs, photos, plans and settings on this device. A snapshot (without photos) is kept in Automatic backups.', confirm: 'Erase all', danger: true }))) return;
            await run(async () => { await createBackup('pre-reset'); await resetAllData(); }, 'All data erased');
          }}>Erase all data</Button>
        </Card>
      </Section>

      <Section title="About">
        <Card className="space-y-2 text-sm">
          <p className="flex items-center gap-2"><Info size={16} className="text-mute" /> FITFLOW v{__APP_VERSION__} · {standalone ? 'installed app' : 'browser'} · {navigator.onLine ? 'online' : 'offline'}</p>
          <p className="text-xs text-faint">100% free and private. No account, no server, no tracking. Built {__BUILD_DATE__}.</p>
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={async () => {
            try {
              const reg = await navigator.serviceWorker?.getRegistration();
              if (!reg) { toast('Service worker not active (dev mode or unsupported)', 'info'); return; }
              await reg.update();
              toast(reg.waiting || reg.installing ? 'Update found — follow the prompt to install' : 'You have the latest version', 'success');
            } catch { toast('Could not check for updates (offline?)', 'error'); }
          }}>Check for updates</Button>
        </Card>
      </Section>
    </Page>
  );
}

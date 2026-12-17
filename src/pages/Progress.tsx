import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, Columns2, Flame, ImagePlus, Plus, Ruler, Scale, Trash2, Trophy } from 'lucide-react';
import { db } from '../db/db';
import { useProfile } from '../db/kv';
import type { BodyMetric, ProgressPhoto } from '../db/types';
import { useBody, useCardio, useWorkouts } from '../hooks/useData';
import { addDays, dayKey, fmtDate, fmtMinutes, relativeDay, startOfMonth, startOfWeek } from '../lib/date';
import { exerciseName } from '../lib/exercises';
import {
  activeDayKeys, computeRecords, dayStreak, doneSets, e1rm, round, weekKeyRange, weekStreak, workoutVolume,
} from '../lib/fitness';
import { BarsChart, ChartEmpty, TrendChart } from '../components/charts';
import { useFeedback, useSafeAction } from '../components/feedback';
import {
  Button, Card, Chip, Empty, EstimateNote, Field, LoadingPage, NumInput, Page, PageHeader, Section, Segmented, Sheet, Stat, cx,
} from '../components/ui';

type Tab = 'body' | 'strength' | 'cardio' | 'stats' | 'photos';

export default function Progress() {
  const [tab, setTab] = useState<Tab>('body');
  return (
    <Page>
      <PageHeader title="Progress" subtitle="Analytics" back />
      <Segmented value={tab} onChange={setTab} options={[
        { value: 'body', label: 'Body' }, { value: 'strength', label: 'Strength' }, { value: 'cardio', label: 'Cardio' },
        { value: 'stats', label: 'Stats' }, { value: 'photos', label: 'Photos' },
      ]} />
      {tab === 'body' && <BodyTab />}
      {tab === 'strength' && <StrengthTab />}
      {tab === 'cardio' && <CardioTab />}
      {tab === 'stats' && <StatsTab />}
      {tab === 'photos' && <PhotosTab />}
    </Page>
  );
}

const MEASURES = [
  { key: 'waist', label: 'Waist', unit: 'cm' }, { key: 'chest', label: 'Chest', unit: 'cm' }, { key: 'hips', label: 'Hips', unit: 'cm' },
  { key: 'arm', label: 'Arm', unit: 'cm' }, { key: 'thigh', label: 'Thigh', unit: 'cm' }, { key: 'bodyFat', label: 'Body fat', unit: '%' },
] as const;
type MeasureKey = (typeof MEASURES)[number]['key'];

function BodyTab() {
  const body = useBody();
  const [draft, setDraft] = useState<BodyMetric | null>(null);
  const [measure, setMeasure] = useState<MeasureKey>('waist');
  const run = useSafeAction();
  const { confirm } = useFeedback();
  if (!body) return <LoadingPage />;

  const weights = body.filter((b) => b.weight);
  const latest = weights[weights.length - 1];
  const monthAgo = [...weights].reverse().find((b) => b.date <= dayKey(addDays(new Date(), -30)));
  const first = weights[0];
  const mSeries = body.filter((b) => b[measure] != null).map((b) => ({ date: fmtDate(b.date), v: b[measure] as number }));
  const mInfo = MEASURES.find((m) => m.key === measure)!;

  return (
    <>
      <Section>
        <Card>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Current" value={latest?.weight ?? '—'} unit={latest ? 'kg' : undefined} accent sub={latest ? relativeDay(latest.date) : 'no data'} />
            <Stat label="30 days" value={latest && monthAgo ? `${latest.weight! - monthAgo.weight! > 0 ? '+' : ''}${round(latest.weight! - monthAgo.weight!)}` : '—'} unit={latest && monthAgo ? 'kg' : undefined} />
            <Stat label="All time" value={latest && first && first !== latest ? `${latest.weight! - first.weight! > 0 ? '+' : ''}${round(latest.weight! - first.weight!)}` : '—'} unit={latest && first && first !== latest ? 'kg' : undefined} />
          </div>
          <div className="mt-3">
            {weights.length >= 2 ? <TrendChart data={weights.map((w) => ({ date: fmtDate(w.date), kg: w.weight }))} x="date" y="kg" unit="kg" name="Weight" domain={['dataMin - 1', 'dataMax + 1']} /> : <ChartEmpty>Log your weight at least twice to see a trend.</ChartEmpty>}
          </div>
          <Button icon={Plus} className="mt-3 w-full" onClick={() => setDraft({ date: dayKey(), weight: latest?.weight })}>Log weight & measurements</Button>
        </Card>
      </Section>

      <Section title="Measurements">
        <div className="no-scrollbar -mx-4 mb-2 flex gap-2 overflow-x-auto px-4">
          {MEASURES.map((m) => <Chip key={m.key} active={measure === m.key} onClick={() => setMeasure(m.key)}>{m.label}</Chip>)}
        </div>
        <Card>
          {mSeries.length >= 2 ? <TrendChart data={mSeries} x="date" y="v" unit={mInfo.unit} name={mInfo.label} domain={['dataMin - 1', 'dataMax + 1']} /> : <ChartEmpty>Log {mInfo.label.toLowerCase()} at least twice to see a trend.</ChartEmpty>}
        </Card>
      </Section>

      <Section title="Entries">
        {body.length === 0 ? <Empty icon={Scale} title="No entries yet" text="Track body weight and measurements over time." /> : (
          <div className="space-y-2">
            {[...body].reverse().slice(0, 30).map((b) => (
              <Card key={b.id} onClick={() => setDraft(b)} className="flex items-center gap-3 !py-3">
                <Ruler size={18} className="text-faint" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{b.weight ? `${b.weight} kg` : 'Measurements'}</p>
                  <p className="truncate text-xs text-mute">{MEASURES.filter((m) => b[m.key] != null).map((m) => `${m.label} ${b[m.key]}${m.unit}`).join(' · ') || '—'}</p>
                </div>
                <span className="text-xs text-faint">{fmtDate(b.date)}</span>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Sheet open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Edit entry' : 'New entry'}>
        {draft && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date"><input type="date" className="field" value={draft.date} max={dayKey()} onChange={(e) => setDraft({ ...draft, date: e.target.value || dayKey() })} /></Field>
              <Field label="Weight (kg)"><NumInput value={draft.weight} onChange={(v) => setDraft({ ...draft, weight: v })} /></Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {MEASURES.map((m) => (
                <Field key={m.key} label={`${m.label} (${m.unit})`}><NumInput value={draft[m.key]} placeholder="—" onChange={(v) => setDraft({ ...draft, [m.key]: v })} /></Field>
              ))}
            </div>
            <p className="text-xs text-faint">Leave anything you didn't measure empty — only entered values are saved.</p>
            <div className="flex gap-2">
              {draft.id && <Button variant="danger" icon={Trash2} onClick={async () => {
                if (!(await confirm({ title: 'Delete entry?', confirm: 'Delete', danger: true }))) return;
                if (await run(() => db.body.delete(draft.id!), 'Entry deleted')) setDraft(null);
              }}>Delete</Button>}
              <Button className="flex-1" disabled={draft.weight == null && MEASURES.every((m) => draft[m.key] == null)} onClick={async () => {
                if (await run(() => db.body.put(draft), 'Saved')) setDraft(null);
              }}>Save</Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

function StrengthTab() {
  const workouts = useWorkouts();
  const records = useMemo(() => [...computeRecords(workouts ?? []).values()].sort((a, b) => b.sessions - a.sessions), [workouts]);
  const [sel, setSel] = useState<string | null>(null);
  const exId = sel ?? records[0]?.exerciseId;
  const series = useMemo(() => {
    if (!workouts || !exId) return [];
    return [...workouts].reverse().flatMap((w) => {
      const ex = w.exercises.find((e) => e.exerciseId === exId);
      const sets = ex ? doneSets(ex.sets) : [];
      if (!sets.length) return [];
      return [{ date: fmtDate(w.date), e1rm: round(Math.max(...sets.map((s) => e1rm(s.weight, s.reps)))), top: Math.max(...sets.map((s) => s.weight)) }];
    });
  }, [workouts, exId]);
  if (!workouts) return <LoadingPage />;
  if (!records.length) return <Section><Empty icon={Trophy} title="No strength data" text="Complete workouts to see strength progress and records." /></Section>;
  const r = records.find((x) => x.exerciseId === exId)!;
  const firstE = series[0]?.e1rm ?? 0;
  const lastE = series[series.length - 1]?.e1rm ?? 0;

  return (
    <>
      <Section>
        <select className="field" value={exId} onChange={(e) => setSel(e.target.value)} aria-label="Exercise">
          {records.map((x) => <option key={x.exerciseId} value={x.exerciseId}>{exerciseName(x.exerciseId)}</option>)}
        </select>
        <Card className="mt-3">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Heaviest" value={r.maxWeight} unit="kg" accent />
            <Stat label="Best e1RM" value={`~${round(r.bestE1rm)}`} unit="kg" />
            <Stat label="Change" value={series.length >= 2 ? `${lastE - firstE >= 0 ? '+' : ''}${round(lastE - firstE)}` : '—'} unit={series.length >= 2 ? 'kg' : undefined} />
          </div>
          <div className="mt-3">
            {series.length >= 2 ? <TrendChart data={series} x="date" y="e1rm" unit="kg" name="e1RM" domain={['dataMin - 5', 'dataMax + 5']} /> : <ChartEmpty>Need at least two sessions.</ChartEmpty>}
          </div>
          <EstimateNote>e1RM = estimated one-rep max (Epley). Change compares first vs latest logged session.</EstimateNote>
        </Card>
      </Section>
      <Section title="All personal records">
        <Card className="divide-y divide-line/60 !py-1">
          {records.map((x) => (
            <button key={x.exerciseId} onClick={() => setSel(x.exerciseId)} className="flex w-full items-center gap-3 py-2.5 text-left">
              <Trophy size={16} className={x.exerciseId === exId ? 'text-lime' : 'text-amber'} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{exerciseName(x.exerciseId)}</span>
              <span className="tabular text-sm font-semibold">{x.maxWeight} kg</span>
              <span className="tabular w-20 text-right text-xs text-faint">~{round(x.bestE1rm)} e1RM</span>
            </button>
          ))}
        </Card>
      </Section>
    </>
  );
}

function CardioTab() {
  const cardio = useCardio();
  const data = useMemo(() => {
    if (!cardio) return null;
    const weeks = weekKeyRange(12).map(({ start, label }) => {
      const end = addDays(start, 7);
      const s = cardio.filter((c) => new Date(c.date) >= start && new Date(c.date) < end);
      return { week: label, min: Math.round(s.reduce((a, c) => a + c.durationMin, 0)), km: round(s.reduce((a, c) => a + (c.distanceKm ?? 0), 0)) };
    });
    const months = Array.from({ length: 6 }, (_, i) => {
      const s = new Date(new Date().getFullYear(), new Date().getMonth() - (5 - i), 1);
      const e = new Date(s.getFullYear(), s.getMonth() + 1, 1);
      const list = cardio.filter((c) => new Date(c.date) >= s && new Date(c.date) < e);
      return { month: s.toLocaleDateString(undefined, { month: 'short' }), km: round(list.reduce((a, c) => a + (c.distanceKm ?? 0), 0)), kcal: list.reduce((a, c) => a + c.calories, 0) };
    });
    const longest = [...cardio].sort((a, b) => (b.distanceKm ?? 0) - (a.distanceKm ?? 0))[0];
    return { weeks, months, longest, total: cardio.reduce((a, c) => a + c.durationMin, 0) };
  }, [cardio]);
  if (!data) return <LoadingPage />;
  if (!cardio!.length) return <Section><Empty icon={Flame} title="No cardio yet" text="Log cardio sessions to see your aerobic development." /></Section>;
  return (
    <>
      <Section title="Minutes per week">
        <Card><BarsChart data={data.weeks} x="week" y="min" unit="min" name="Minutes" /></Card>
      </Section>
      <Section title="Distance per month">
        <Card><BarsChart data={data.months} x="month" y="km" unit="km" name="Distance" fmt={(v) => String(round(v))} /></Card>
      </Section>
      <Section>
        <Card className="grid grid-cols-2 gap-3">
          <Stat label="Total cardio time" value={fmtMinutes(data.total)} accent />
          <Stat label="Longest distance" value={data.longest?.distanceKm ?? '—'} unit={data.longest?.distanceKm ? 'km' : undefined} sub={data.longest ? relativeDay(data.longest.date) : undefined} />
        </Card>
      </Section>
    </>
  );
}

function StatsTab() {
  const workouts = useWorkouts();
  const cardio = useCardio();
  const profile = useProfile();
  if (!workouts || !cardio || !profile) return <LoadingPage />;

  const period = (from: Date, to: Date) => {
    const w = workouts.filter((x) => new Date(x.date) >= from && new Date(x.date) < to);
    const c = cardio.filter((x) => new Date(x.date) >= from && new Date(x.date) < to);
    return {
      workouts: w.length, cardio: c.length,
      volume: Math.round(w.reduce((a, x) => a + workoutVolume(x), 0)),
      minutes: Math.round(w.reduce((a, x) => a + x.durationSec / 60, 0) + c.reduce((a, x) => a + x.durationMin, 0)),
      km: round(c.reduce((a, x) => a + (x.distanceKm ?? 0), 0)),
      kcal: c.reduce((a, x) => a + x.calories, 0),
    };
  };
  const wk = startOfWeek();
  const mo = startOfMonth();
  const thisW = period(wk, addDays(wk, 7));
  const lastW = period(addDays(wk, -7), wk);
  const thisM = period(mo, new Date(mo.getFullYear(), mo.getMonth() + 1, 1));
  const lastM = period(new Date(mo.getFullYear(), mo.getMonth() - 1, 1), mo);
  const days = activeDayKeys(workouts, cardio);
  const rows: { label: string; k: keyof typeof thisW; unit?: string }[] = [
    { label: 'Strength workouts', k: 'workouts' }, { label: 'Cardio sessions', k: 'cardio' }, { label: 'Active minutes', k: 'minutes', unit: 'min' },
    { label: 'Volume lifted', k: 'volume', unit: 'kg' }, { label: 'Distance', k: 'km', unit: 'km' }, { label: 'Cardio kcal (est.)', k: 'kcal' },
  ];
  const Table = ({ title, a, b, la, lb }: { title: string; a: typeof thisW; b: typeof thisW; la: string; lb: string }) => (
    <Section title={title}>
      <Card className="!py-2">
        <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 border-b border-line/60 py-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
          <span>Metric</span><span className="w-16 text-right">{lb}</span><span className="w-16 text-right">{la}</span><span className="w-12 text-right">Δ</span>
        </div>
        {rows.map((r) => {
          const d = (a[r.k] as number) - (b[r.k] as number);
          return (
            <div key={r.k} className="tabular grid grid-cols-[1fr_auto_auto_auto] gap-x-3 py-2 text-sm">
              <span className="text-mute">{r.label}</span>
              <span className="w-16 text-right text-faint">{(b[r.k] as number).toLocaleString()}</span>
              <span className="w-16 text-right font-semibold">{(a[r.k] as number).toLocaleString()}</span>
              <span className={cx('w-12 text-right text-xs font-semibold', d > 0 ? 'text-lime' : d < 0 ? 'text-rose' : 'text-faint')}>{d > 0 ? '▲' : d < 0 ? '▼' : '–'}</span>
            </div>
          );
        })}
      </Card>
    </Section>
  );

  return (
    <>
      <Section>
        <Card className="grid grid-cols-3 gap-3">
          <Stat label="Day streak" value={dayStreak(days)} accent sub="active days" />
          <Stat label="Week streak" value={weekStreak(workouts, cardio, profile.weeklyGoal)} sub={`≥${profile.weeklyGoal}/week`} />
          <Stat label="Active days" value={days.size} sub="all time" />
        </Card>
      </Section>
      <Table title="Weekly statistics" a={thisW} b={lastW} la="This wk" lb="Last wk" />
      <Table title="Monthly statistics" a={thisM} b={lastM} la="This mo" lb="Last mo" />
    </>
  );
}

async function compressImage(file: File, maxSide = 1280): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Could not read this image.'));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Compression failed'))), 'image/jpeg', 0.82));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function PhotoImg({ photo, className }: { photo: ProgressPhoto; className?: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(photo.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo.blob]);
  return url ? <img src={url} alt={`Progress photo ${photo.date}`} className={className} /> : <div className={cx('animate-pulse bg-card-2', className)} />;
}

function PhotosTab() {
  const photos = useLiveQuery(() => db.photos.orderBy('date').reverse().toArray(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<ProgressPhoto | null>(null);
  const [compare, setCompare] = useState<number[]>([]);
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = useSafeAction();
  const { confirm } = useFeedback();
  if (!photos) return <LoadingPage />;

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    await run(async () => {
      for (const f of Array.from(files)) {
        const blob = await compressImage(f);
        await db.photos.add({ date: dayKey(), blob });
      }
    }, files.length > 1 ? 'Photos saved' : 'Photo saved');
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const pair = compare.map((id) => photos.find((p) => p.id === id)).filter(Boolean) as ProgressPhoto[];

  return (
    <>
      <Section>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
        <div className="grid grid-cols-2 gap-2">
          <Button icon={busy ? Camera : ImagePlus} disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? 'Saving…' : 'Add photo'}</Button>
          <Button variant="secondary" icon={Columns2} disabled={photos.length < 2} onClick={() => { setComparing(!comparing); setCompare([]); }}>{comparing ? 'Cancel' : 'Compare'}</Button>
        </div>
        <p className="mt-2 text-xs text-faint">Photos stay on this device only (compressed to save space). {comparing && 'Select two photos to compare.'}</p>
      </Section>
      {pair.length === 2 && (
        <Card className="mt-3 grid grid-cols-2 gap-2 !p-2">
          {[...pair].sort((a, b) => a.date.localeCompare(b.date)).map((p) => (
            <div key={p.id}><PhotoImg photo={p} className="aspect-[3/4] w-full rounded-2xl object-cover" /><p className="mt-1 text-center text-xs text-mute">{fmtDate(p.date, { day: 'numeric', month: 'short', year: 'numeric' })}</p></div>
          ))}
        </Card>
      )}
      <Section>
        {photos.length === 0 ? <Empty icon={Camera} title="No progress photos" text="Photos are a great way to see changes the scale misses." /> : (
          <div className="grid grid-cols-3 gap-1.5">
            {photos.map((p) => {
              const sel = compare.includes(p.id!);
              return (
                <button key={p.id} className={cx('relative overflow-hidden rounded-xl', sel && 'ring-2 ring-lime')} onClick={() => {
                  if (comparing) setCompare((c) => (sel ? c.filter((x) => x !== p.id) : [...c, p.id!].slice(-2)));
                  else setView(p);
                }}>
                  <PhotoImg photo={p} className="aspect-[3/4] w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-left text-[10px] font-semibold">{fmtDate(p.date)}</span>
                </button>
              );
            })}
          </div>
        )}
      </Section>
      <Sheet open={!!view} onClose={() => setView(null)} title={view ? fmtDate(view.date, { day: 'numeric', month: 'long', year: 'numeric' }) : ''}>
        {view && (
          <div className="space-y-3">
            <PhotoImg photo={view} className="w-full rounded-2xl" />
            <Field label="Date"><input type="date" className="field" value={view.date} max={dayKey()} onChange={async (e) => { const date = e.target.value || view.date; setView({ ...view, date }); await db.photos.update(view.id!, { date }); }} /></Field>
            <Button variant="danger" icon={Trash2} className="w-full" onClick={async () => {
              if (!(await confirm({ title: 'Delete photo?', confirm: 'Delete', danger: true }))) return;
              if (await run(() => db.photos.delete(view.id!), 'Photo deleted')) setView(null);
            }}>Delete photo</Button>
          </div>
        )}
      </Sheet>
    </>
  );
}

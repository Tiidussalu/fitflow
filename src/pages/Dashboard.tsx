import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity, Apple, BedDouble, Bike, CalendarDays, ChevronRight, Droplets, Dumbbell, Flame, Moon, Plus, Settings as Cog, Sparkles, Trophy, User,
} from 'lucide-react';
import { db } from '../db/db';
import { getKV } from '../db/kv';
import { useCoachData } from '../hooks/useData';
import { addDays, dayKey, fmtMinutes, relativeDay, startOfWeek } from '../lib/date';
import { activeDayKeys, CARDIO_LABEL, dayStreak, recoveryLabelColor, weekStreak, workoutVolume } from '../lib/fitness';
import { suggestNextWorkout, recoveryFor } from '../coach/engine';
import { BarsChart } from '../components/charts';
import { Badge, Card, EstimateNote, IconButton, LoadingPage, Page, Ring, Section, Stat } from '../components/ui';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Dashboard() {
  const nav = useNavigate();
  const data = useCoachData();
  const today = dayKey();
  const waterToday = useLiveQuery(async () => (await db.water.where('date').equals(today).toArray()).reduce((a, w) => a + w.ml, 0), [today]);
  const demo = useLiveQuery(() => getKV<boolean>('_demoLoaded'), []);
  const upcoming = useLiveQuery(() => db.schedule.where('date').between(today, dayKey(addDays(new Date(), 14)), true, true).filter((s) => !s.done).limit(3).toArray(), [today]);

  const derived = useMemo(() => {
    if (!data) return null;
    const { workouts, cardio, profile } = data;
    const week0 = startOfWeek();
    const perDay = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(week0, i);
      const k = dayKey(d);
      const gym = workouts.filter((w) => dayKey(w.date) === k).reduce((a, w) => a + w.durationSec / 60, 0);
      const car = cardio.filter((c) => dayKey(c.date) === k).reduce((a, c) => a + c.durationMin, 0);
      return { day: d.toLocaleDateString(undefined, { weekday: 'narrow' }), minutes: Math.round(gym + car), key: k };
    });
    const sessionsThisWeek = workouts.filter((w) => new Date(w.date) >= week0).length + cardio.filter((c) => new Date(c.date) >= week0).length;
    const activeDays = activeDayKeys(workouts, cardio);
    const recent = [
      ...workouts.map((w) => ({ kind: 'gym' as const, date: w.date, title: w.name, sub: `${Math.round(w.durationSec / 60)} min · ${Math.round(workoutVolume(w)).toLocaleString()} kg volume`, to: `/gym/workout/${w.id}` })),
      ...cardio.map((c) => ({ kind: 'cardio' as const, date: c.date, title: CARDIO_LABEL[c.type], sub: `${fmtMinutes(c.durationMin)}${c.distanceKm ? ` · ${c.distanceKm} km` : ''} · ~${c.calories} kcal`, to: '/cardio' })),
    ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    const kcal = data.mealsToday.reduce((a, m) => a + m.calories, 0);
    const protein = data.mealsToday.reduce((a, m) => a + m.protein, 0);
    return {
      perDay, sessionsThisWeek, recent, kcal, protein,
      streak: dayStreak(activeDays), wStreak: weekStreak(workouts, cardio, profile.weeklyGoal),
      weekMinutes: perDay.reduce((a, d) => a + d.minutes, 0),
      rec: recoveryFor(data), next: suggestNextWorkout(data),
    };
  }, [data]);

  if (!data || !derived) return <LoadingPage />;
  const { profile } = data;
  const { rec, next } = derived;

  return (
    <Page>
      <header className="pt-safe flex items-center gap-3 pb-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-mute">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="truncate font-display text-[28px] font-bold tracking-tight">{greeting()}{profile.name ? `, ${profile.name}` : ''}</h1>
        </div>
        <IconButton icon={User} label="Profile" onClick={() => nav('/profile')} />
        <IconButton icon={Cog} label="Settings" onClick={() => nav('/settings')} />
      </header>

      {demo && (
        <Link to="/settings" className="mt-2 flex items-center gap-2 rounded-2xl border border-amber/30 bg-amber/10 px-3 py-2 text-xs text-amber">
          <Sparkles size={14} /> You're exploring demo data. Delete it anytime in Settings → Data.
          <ChevronRight size={14} className="ml-auto" />
        </Link>
      )}

      {/* Readiness + coach suggestion */}
      <Card className="relative mt-4 overflow-hidden" onClick={() => nav('/coach')}>
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-lime/10 blur-3xl" />
        <div className="flex items-center gap-4">
          <Ring value={rec?.score ?? 0} max={100} size={104} stroke={9} color={rec ? recoveryLabelColor(rec.score) : 'var(--color-line)'}>
            {rec ? (
              <div><p className="tabular font-display text-3xl font-bold leading-none">{rec.score}</p><p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-mute">Recovery</p></div>
            ) : (
              <div className="px-2"><Moon size={20} className="mx-auto text-faint" /><p className="mt-1 text-[10px] leading-tight text-faint">Log recovery</p></div>
            )}
          </Ring>
          <div className="min-w-0 flex-1">
            <Badge><Sparkles size={11} /> Coach suggests</Badge>
            <p className="mt-1.5 font-display text-xl font-bold leading-tight">{next.title}</p>
            <p className="mt-1 line-clamp-2 text-xs text-mute">{next.reasons[next.reasons.length - 1]}</p>
          </div>
          <ChevronRight className="text-faint" size={20} />
        </div>
        <EstimateNote>Readiness is an estimate from your own sleep, fatigue, soreness and resting-HR logs.</EstimateNote>
      </Card>

      {/* Quick actions */}
      <div className="mt-4 grid grid-cols-4 gap-2">
        {[
          { label: 'Workout', icon: Dumbbell, to: '/gym/session' },
          { label: 'Cardio', icon: Bike, to: '/cardio?new=1' },
          { label: 'Meal', icon: Apple, to: '/nutrition?new=1' },
          { label: 'Recovery', icon: BedDouble, to: '/recovery?new=1' },
        ].map(({ label, icon: Icon, to }) => (
          <button key={label} onClick={() => nav(to)} className="flex flex-col items-center gap-1.5 rounded-2xl border border-line/60 bg-card py-3 text-xs font-semibold text-mute transition active:scale-95">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime/12 text-lime"><Icon size={18} /></span>
            {label}
          </button>
        ))}
      </div>

      {/* Today */}
      <Section title="Today">
        <div className="grid grid-cols-3 gap-2">
          <Card className="flex flex-col items-center !p-3" onClick={() => nav('/nutrition')}>
            <Ring value={derived.kcal} max={profile.targets.calories} size={72} stroke={7}>
              <Flame size={18} className="text-lime" />
            </Ring>
            <p className="tabular mt-2 text-sm font-bold">{Math.round(derived.kcal)}</p>
            <p className="text-[11px] text-faint">/ {profile.targets.calories} kcal</p>
          </Card>
          <Card className="flex flex-col items-center !p-3" onClick={() => nav('/nutrition')}>
            <Ring value={waterToday ?? 0} max={profile.targets.waterMl} size={72} stroke={7} color="var(--color-sky)">
              <Droplets size={18} className="text-sky" />
            </Ring>
            <p className="tabular mt-2 text-sm font-bold">{((waterToday ?? 0) / 1000).toFixed(2)} L</p>
            <p className="text-[11px] text-faint">/ {(profile.targets.waterMl / 1000).toFixed(1)} L</p>
          </Card>
          <Card className="flex flex-col items-center !p-3" onClick={() => nav('/calendar')}>
            <Ring value={derived.sessionsThisWeek} max={profile.weeklyGoal} size={72} stroke={7} color="var(--color-amber)">
              <Activity size={18} className="text-amber" />
            </Ring>
            <p className="tabular mt-2 text-sm font-bold">{derived.sessionsThisWeek} / {profile.weeklyGoal}</p>
            <p className="text-[11px] text-faint">sessions this week</p>
          </Card>
        </div>
      </Section>

      {/* Week */}
      <Section title="This week" action={<Link to="/progress" className="text-sm font-medium text-lime">Analytics</Link>}>
        <Card>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Active time" value={fmtMinutes(derived.weekMinutes)} />
            <Stat label="Day streak" value={derived.streak} unit={derived.streak === 1 ? 'day' : 'days'} accent />
            <Stat label="Week streak" value={derived.wStreak} unit="wks" sub="goal met" />
          </div>
          <div className="mt-3">
            <BarsChart data={derived.perDay} x="day" y="minutes" unit="min" height={140} highlightLast={false} name="Active minutes" />
          </div>
        </Card>
      </Section>

      {/* Upcoming */}
      <Section title="Up next" action={<Link to="/calendar" className="text-sm font-medium text-lime">Calendar</Link>}>
        {upcoming === undefined ? null : upcoming.length === 0 ? (
          <Card onClick={() => nav('/calendar')} className="flex items-center gap-3">
            <CalendarDays className="text-faint" size={20} />
            <p className="flex-1 text-sm text-mute">Nothing scheduled. Plan your week in the calendar.</p>
            <Plus size={18} className="text-lime" />
          </Card>
        ) : (
          <div className="space-y-2">
            {upcoming.map((s) => (
              <Card key={s.id} onClick={() => nav(`/calendar?d=${s.date}`)} className="flex items-center gap-3 !py-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-card-2 text-lime">
                  {s.kind === 'gym' ? <Dumbbell size={18} /> : s.kind === 'cardio' ? <Bike size={18} /> : <Moon size={18} />}
                </span>
                <div className="flex-1"><p className="font-semibold">{s.title}</p><p className="text-xs text-mute">{relativeDay(s.date)}</p></div>
                <ChevronRight size={18} className="text-faint" />
              </Card>
            ))}
          </div>
        )}
      </Section>

      {/* Recent */}
      <Section title="Recent activity">
        {derived.recent.length === 0 ? (
          <Card className="text-center text-sm text-mute">No activity yet. Start your first workout! <Trophy className="mx-auto mt-2 text-lime" size={20} /></Card>
        ) : (
          <div className="space-y-2">
            {derived.recent.map((r, i) => (
              <Card key={i} onClick={() => nav(r.to)} className="flex items-center gap-3 !py-3">
                <span className={`grid h-10 w-10 place-items-center rounded-xl ${r.kind === 'gym' ? 'bg-lime/12 text-lime' : 'bg-sky/12 text-sky'}`}>
                  {r.kind === 'gym' ? <Dumbbell size={18} /> : <Bike size={18} />}
                </span>
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{r.title}</p><p className="truncate text-xs text-mute">{r.sub}</p></div>
                <span className="text-xs text-faint">{relativeDay(r.date)}</span>
              </Card>
            ))}
          </div>
        )}
      </Section>
    </Page>
  );
}

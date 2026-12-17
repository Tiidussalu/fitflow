import { lazy, useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/db';
import { ensureSeeded } from './db/seed';
import { maybeAutoBackup, requestPersistence } from './db/backup';
import { setCustomExercises } from './lib/exercises';
import { FeedbackProvider } from './components/feedback';
import { RestTimerProvider } from './components/RestTimer';
import { ErrorBoundary, Layout } from './components/Layout';
import { Button } from './components/ui';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Gym = lazy(() => import('./pages/gym/Gym'));
const Session = lazy(() => import('./pages/gym/Session'));
const ExerciseDetail = lazy(() => import('./pages/gym/ExerciseDetail'));
const PlanEditor = lazy(() => import('./pages/gym/PlanEditor'));
const WorkoutDetail = lazy(() => import('./pages/gym/WorkoutDetail'));
const Cardio = lazy(() => import('./pages/Cardio'));
const Coach = lazy(() => import('./pages/Coach'));
const Progress = lazy(() => import('./pages/Progress'));
const Recovery = lazy(() => import('./pages/Recovery'));
const Nutrition = lazy(() => import('./pages/Nutrition'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Profile = lazy(() => import('./pages/Profile'));
const Settings = lazy(() => import('./pages/Settings'));
const More = lazy(() => import('./pages/More'));

/** Keeps the synchronous custom-exercise cache in sync with IndexedDB */
function ExerciseSync({ onReady }: { onReady: () => void }) {
  const custom = useLiveQuery(() => db.exercises.toArray(), []);
  useEffect(() => {
    if (custom) { setCustomExercises(custom); onReady(); }
  }, [custom, onReady]);
  return null;
}

type BootState = 'loading' | 'ready' | 'error';

export default function App() {
  const [boot, setBoot] = useState<BootState>('loading');
  const [bootError, setBootError] = useState('');
  const [exReady, setExReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        await db.open();
        await ensureSeeded();
        setBoot('ready');
        void requestPersistence();
        void maybeAutoBackup();
      } catch (err) {
        console.error(err);
        setBootError(err instanceof Error ? err.message : String(err));
        setBoot('error');
      }
    })();
    const onHide = () => { if (document.visibilityState === 'hidden') void maybeAutoBackup(); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  if (boot === 'error') {
    return (
      <div className="pt-safe mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-xl font-bold">Can't open local storage</h1>
        <p className="mt-2 text-sm text-mute">
          FITFLOW stores everything on your device using IndexedDB. It may be blocked by Private Browsing or a full disk.
        </p>
        <pre className="mt-4 rounded-xl bg-card p-3 text-left text-xs text-faint">{bootError}</pre>
        <Button className="mt-6" onClick={() => location.reload()}>Try again</Button>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <FeedbackProvider>
        <RestTimerProvider>
          {boot === 'ready' && <ExerciseSync onReady={() => setExReady(true)} />}
          {boot === 'ready' && exReady ? (
            <HashRouter>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="gym" element={<Gym />} />
                  <Route path="gym/session" element={<Session />} />
                  <Route path="gym/exercise/:id" element={<ExerciseDetail />} />
                  <Route path="gym/plan/:id" element={<PlanEditor />} />
                  <Route path="gym/workout/:id" element={<WorkoutDetail />} />
                  <Route path="cardio" element={<Cardio />} />
                  <Route path="coach" element={<Coach />} />
                  <Route path="progress" element={<Progress />} />
                  <Route path="recovery" element={<Recovery />} />
                  <Route path="nutrition" element={<Nutrition />} />
                  <Route path="calendar" element={<CalendarPage />} />
                  <Route path="profile" element={<Profile />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="more" element={<More />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </HashRouter>
          ) : (
            <Splash />
          )}
        </RestTimerProvider>
      </FeedbackProvider>
    </ErrorBoundary>
  );
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <div className="flex flex-col items-center gap-4">
        <svg width="72" height="72" viewBox="0 0 64 64" className="animate-pulse" aria-hidden>
          <rect width="64" height="64" rx="15" fill="#161a18" />
          <polyline points="10.2,35.8 21.8,35.8 27.5,21.8 35.8,46.1 41.6,30.7 53.8,30.7" fill="none" stroke="#B5F36B" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p className="text-sm font-semibold tracking-[0.3em] text-mute">FITFLOW</p>
      </div>
    </div>
  );
}

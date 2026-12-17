import { Component, Suspense, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bike, Dumbbell, Home, LayoutGrid, Play, RefreshCw, Sparkles } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useActiveSession } from '../db/kv';
import { fmtDuration } from '../lib/date';
import { Button, cx, LoadingPage } from './ui';

const TABS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/gym', label: 'Gym', icon: Dumbbell },
  { to: '/cardio', label: 'Cardio', icon: Bike },
  { to: '/coach', label: 'Coach', icon: Sparkles },
  { to: '/more', label: 'More', icon: LayoutGrid },
];
const MORE_PATHS = ['/more', '/progress', '/recovery', '/nutrition', '/calendar', '/profile', '/settings'];

function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line/60 bg-bg/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-xl px-2">
        {TABS.map(({ to, label, icon: Icon, end }) => {
          const forceActive = to === '/more' && MORE_PATHS.some((p) => pathname.startsWith(p));
          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => cx(
                'flex h-[60px] flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition',
                isActive || forceActive ? 'text-lime' : 'text-faint',
              )}
            >
              {({ isActive }) => (
                <>
                  <span className={cx('grid h-7 w-12 place-items-center rounded-full transition', (isActive || forceActive) && 'bg-lime/12')}>
                    <Icon size={21} strokeWidth={isActive || forceActive ? 2.4 : 2} />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

function ActiveWorkoutPill() {
  const session = useActiveSession();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [, tick] = useState(0);
  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [session]);
  if (!session || pathname.startsWith('/gym/session')) return null;
  const elapsed = (Date.now() - new Date(session.startedAt).getTime()) / 1000;
  return (
    <button
      onClick={() => nav('/gym/session')}
      className="fixed inset-x-4 z-30 mx-auto flex max-w-md animate-pop items-center gap-3 rounded-2xl bg-lime px-4 py-2.5 text-bg shadow-[0_10px_40px_-10px_rgba(181,243,107,.7)]"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 72px)' }}
    >
      <Play size={18} fill="currentColor" />
      <span className="flex-1 truncate text-left text-sm font-bold">{session.name} in progress</span>
      <span className="tabular text-sm font-bold">{fmtDuration(elapsed)}</span>
    </button>
  );
}

function UpdatePrompt() {
  const { needRefresh: [needRefresh, setNeedRefresh], offlineReady: [offlineReady, setOfflineReady], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // check for updates every hour while the app is open
      if (reg) setInterval(() => { void reg.update(); }, 60 * 60 * 1000);
    },
  });
  useEffect(() => {
    if (offlineReady) { const t = setTimeout(() => setOfflineReady(false), 4000); return () => clearTimeout(t); }
  }, [offlineReady, setOfflineReady]);
  if (!needRefresh && !offlineReady) return null;
  return (
    <div className="fixed inset-x-4 z-[60] mx-auto max-w-md animate-pop rounded-2xl border border-line bg-card-2/95 p-3 shadow-2xl backdrop-blur-xl" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 76px)' }}>
      {needRefresh ? (
        <div className="flex items-center gap-3">
          <RefreshCw size={18} className="text-lime" />
          <p className="flex-1 text-sm font-medium">A new version of FITFLOW is available.</p>
          <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>Later</Button>
          <Button size="sm" onClick={() => updateServiceWorker(true)}>Update</Button>
        </div>
      ) : (
        <p className="text-sm font-medium">✓ FITFLOW is ready to work offline.</p>
      )}
    </div>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('FITFLOW crashed', error, info); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="pt-safe mx-auto max-w-md px-6 py-16 text-center">
        <p className="text-4xl">⚠️</p>
        <h1 className="mt-4 text-xl font-bold">Something went wrong</h1>
        <p className="mt-2 text-sm text-mute">Your data is safe on this device. Try going back or reloading the app.</p>
        <pre className="mt-4 max-h-32 overflow-auto rounded-xl bg-card p-3 text-left text-xs text-faint">{this.state.error.message}</pre>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="secondary" onClick={() => { this.setState({ error: null }); location.hash = '#/'; }}>Go home</Button>
          <Button onClick={() => location.reload()}>Reload</Button>
        </div>
      </div>
    );
  }
}

export function Layout() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <>
      <ErrorBoundary key={pathname}>
        <Suspense fallback={<LoadingPage />}>
          <Outlet />
        </Suspense>
      </ErrorBoundary>
      <ActiveWorkoutPill />
      <UpdatePrompt />
      <BottomNav />
    </>
  );
}

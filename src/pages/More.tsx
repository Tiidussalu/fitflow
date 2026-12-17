import { useNavigate } from 'react-router-dom';
import { BedDouble, CalendarDays, ChevronRight, LineChart, Settings, Smartphone, User, Utensils } from 'lucide-react';
import { Card, Page, PageHeader } from '../components/ui';

const ITEMS = [
  { to: '/progress', label: 'Progress', sub: 'Weight, measurements, photos, records, stats', icon: LineChart },
  { to: '/recovery', label: 'Recovery', sub: 'Sleep, fatigue, soreness, resting HR', icon: BedDouble },
  { to: '/nutrition', label: 'Nutrition', sub: 'Calories, macros, water, meal diary', icon: Utensils },
  { to: '/calendar', label: 'Calendar', sub: 'Plan and review your training', icon: CalendarDays },
  { to: '/profile', label: 'Profile', sub: 'Goals, body data and targets', icon: User },
  { to: '/settings', label: 'Settings', sub: 'Timer, backups, export & import', icon: Settings },
];

export default function More() {
  const nav = useNavigate();
  const standalone = typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone);
  return (
    <Page>
      <PageHeader title="More" />
      <div className="grid grid-cols-2 gap-2.5">
        {ITEMS.map(({ to, label, sub, icon: Icon }) => (
          <Card key={to} onClick={() => nav(to)} className="!p-4">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lime/12 text-lime"><Icon size={21} /></span>
            <p className="mt-3 font-display text-lg font-bold">{label}</p>
            <p className="mt-0.5 text-xs leading-snug text-mute">{sub}</p>
          </Card>
        ))}
      </div>
      {!standalone && (
        <Card className="mt-4 flex items-center gap-3" onClick={() => nav('/settings')}>
          <Smartphone className="text-lime" size={22} />
          <div className="flex-1">
            <p className="font-semibold">Install FITFLOW</p>
            <p className="text-xs text-mute">In Safari: Share → Add to Home Screen. Works offline, no App Store.</p>
          </div>
          <ChevronRight size={18} className="text-faint" />
        </Card>
      )}
    </Page>
  );
}

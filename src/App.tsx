import { Component, useEffect, useState, type ReactNode } from 'react';
import { Logo } from './components/Bits';
import { LangToggle } from './components/Explain';
import { APP_VERSION, checkForUpdate, startReminderLoop, type UpdateInfo } from './core/platform';
import { startAutoSync } from './core/autosync';
import { store, useAppState } from './core/store';
import { Coach } from './pages/Coach';
import { Home } from './pages/Home';
import { Learn } from './pages/Learn';
import { Onboarding } from './pages/Onboarding';
import { Progress } from './pages/Progress';
import { Riyaz } from './pages/Riyaz';
import { SettingsPage } from './pages/Settings';
import { Songs } from './pages/Songs';
import { Studio } from './pages/Studio';

const NAV = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'learn', label: 'Learn', icon: '✎' },
  { id: 'studio', label: 'Practice', icon: '●' },
  { id: 'riyaz', label: 'Riyaz', icon: '◎' },
  { id: 'songs', label: 'Songs', icon: '♪' },
  { id: 'progress', label: 'Progress', icon: '↗' },
  { id: 'coach', label: 'Coach', icon: '✦' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
] as const;

/** Tiny hash router: "#/learn/b02" -> ['learn', 'b02']. */
export function useRoute(): string[] {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
export const go = (path: string) => { window.location.hash = '#/' + path; };

class ErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: Error) { return { error: e.message || 'Unknown error' }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page"><div className="card">
        <h2>Something went wrong on this screen</h2>
        <p className="muted">Your saved progress is not affected. ({this.state.error})</p>
        <button className="btn primary" onClick={() => { this.setState({ error: null }); go('home'); }}>Back to Home</button>
      </div></div>
    );
  }
}

type NavApi = { canGoBack?: boolean; canGoForward?: boolean };
const navApi = () => (window as unknown as { navigation?: NavApi }).navigation;

/** Back / forward through the screens you visited (also wired to the Android back button), plus explanation-language toggles. */
function TopBar({ route }: { route: string[] }) {
  const n = navApi();
  // Without the Navigation API, assume back is possible once you have moved past the first screen.
  const canBack = n?.canGoBack ?? window.history.length > 1;
  const canFwd = n?.canGoForward ?? true;
  return (
    <div className="topbar" data-route={route.join('/')}>
      <button type="button" className="btn small ghost nav-arrow" onClick={() => window.history.back()} disabled={!canBack} aria-label="Back" data-testid="nav-back">← Back</button>
      <button type="button" className="btn small ghost nav-arrow" onClick={() => window.history.forward()} disabled={!canFwd} aria-label="Forward" data-testid="nav-forward">Forward →</button>
      <span className="grow" />
      <span className="small muted topbar-label">Explain in</span>
      <LangToggle />
    </div>
  );
}

export function App() {
  const s = useAppState();
  const route = useRoute();
  const page = route[0] ?? 'home';
  const [sessionStart] = useState(() => Date.now());
  const [restDismissedAt, setRestDismissedAt] = useState(0);
  const [, setTick] = useState(0);

  useEffect(() => { document.documentElement.dataset.theme = s.settings.theme; }, [s.settings.theme]);
  // Daily reminder (desktop / browser; Android schedules a real notification instead).
  const [reminderDue, setReminderDue] = useState(false);
  useEffect(() => startReminderLoop(() => {
    const st = store.get();
    return { time: st.settings.reminderTime, practisedToday: st.attempts.some((a) => new Date(a.ts).toDateString() === new Date().toDateString()) };
  }, () => setReminderDue(true)), []);
  // Encrypted sync between devices (only when a sync key is set on this device).
  useEffect(() => startAutoSync(), []);
  // Once-a-day update check (can be turned off in Settings).
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    if (!store.get().settings.checkUpdates) return;
    let last = 0;
    try { last = Number(localStorage.getItem('vocalis.updateCheckedAt')) || 0; } catch { /* ignore */ }
    if (Date.now() - last < 20 * 3600_000) return;
    void checkForUpdate().then((u) => { try { localStorage.setItem('vocalis.updateCheckedAt', String(Date.now())); } catch { /* ignore */ } setUpdate(u); });
  }, []);
  useEffect(() => { const id = window.setInterval(() => setTick((t) => t + 1), 30000); return () => window.clearInterval(id); }, []);

  if (!s.onboarded) return <ErrorBoundary><Onboarding /></ErrorBoundary>;

  // Rest reminder: based on real practice time in this sitting.
  const since = Math.max(sessionStart, restDismissedAt);
  const practisedMin = s.attempts.filter((a) => a.ts >= since).reduce((m, a) => m + a.practiceSec, 0) / 60;
  const elapsedMin = (Date.now() - since) / 60000;
  const showRest = s.settings.restReminderMin > 0 && practisedMin > 2 && elapsedMin >= s.settings.restReminderMin;

  return (
    <div className="shell">
      <nav className="nav" aria-label="Main">
        <div className="brand"><Logo /><span className="brand-name">Vocalis</span></div>
        {NAV.map((n) => (
          <a key={n.id} href={`#/${n.id}`} className={`nav-item ${page === n.id ? 'active' : ''}`} aria-current={page === n.id ? 'page' : undefined} data-testid={`nav-${n.id}`}>
            <span className="nav-icon" aria-hidden>{n.icon}</span><span className="nav-label">{n.label}</span>
          </a>
        ))}
      </nav>
      <main className="main">
        <TopBar route={route} />
        {showRest && (
          <div className="banner info rest" role="status">
            <span>You have been practising for about {Math.round(elapsedMin)} minutes. Take a few minutes of quiet and a sip of water — voices learn in short, rested sessions. Stop for the day if anything feels strained.</span>
            <button className="btn small" onClick={() => setRestDismissedAt(Date.now())}>OK</button>
          </div>
        )}
        {store.storageError && <div className="banner bad" role="alert">{store.storageError}</div>}
        {reminderDue && (
          <div className="banner info rest" role="status" data-testid="reminder-banner">
            <span>🎵 Time for today’s riyaz. Even ten focused minutes keeps your voice and ear growing.</span>
            <span className="row"><a className="btn small primary" href="#/riyaz" onClick={() => setReminderDue(false)}>Start</a><button className="btn small" onClick={() => setReminderDue(false)}>Later</button></span>
          </div>
        )}
        {update && (
          <div className="banner ok rest" role="status" data-testid="update-banner">
            <span>Vocalis {update.version} is available (you have {APP_VERSION}).</span>
            <span className="row"><a className="btn small primary" href={update.downloadUrl ?? update.pageUrl} target="_blank" rel="noopener noreferrer">{update.downloadUrl ? 'Download' : 'See what’s new'}</a><button className="btn small" onClick={() => setUpdate(null)}>Dismiss</button></span>
          </div>
        )}
        <ErrorBoundary key={page}>
          {page === 'home' && <Home />}
          {page === 'learn' && <Learn path={route.slice(1)} />}
          {page === 'studio' && <Studio />}
          {page === 'riyaz' && <Riyaz />}
          {page === 'songs' && <Songs path={route.slice(1)} />}
          {page === 'progress' && <Progress />}
          {page === 'coach' && <Coach />}
          {page === 'settings' && <SettingsPage />}
          {!NAV.some((n) => n.id === page) && <div className="page"><div className="card"><h2>Page not found</h2><a className="btn primary" href="#/home">Go Home</a></div></div>}
        </ErrorBoundary>
      </main>
    </div>
  );
}

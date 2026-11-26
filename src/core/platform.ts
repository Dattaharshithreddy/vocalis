/**
 * Platform helpers: Android (Capacitor), Windows desktop (Electron) and the browser behave differently for
 * saving files, reminders and updates. Everything degrades gracefully to the browser behaviour.
 */
import { Capacitor } from '@capacitor/core';

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
export const isNative = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };
export const isDesktop = () => typeof navigator !== 'undefined' && /Electron\//.test(navigator.userAgent);
export const platformName = () => (isNative() ? 'android' : isDesktop() ? 'desktop' : 'web');

// ───────────────────────────────────────────── Saving a file (export)
/** Save text to a file. On Android the system share sheet opens (save to Drive/Files, send to WhatsApp…). */
export async function saveTextFile(name: string, text: string, mime = 'application/json'): Promise<'shared' | 'downloaded'> {
  if (isNative()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const res = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [res.uri], dialogTitle: 'Save or send your Vocalis data' });
    return 'shared';
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

// ───────────────────────────────────────────── Daily reminder
const REMINDER_ID = 4101;
export const parseTime = (t: string) => { const m = /^(\d\d):(\d\d)$/.exec(t); return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null; };

/**
 * Turn the daily reminder on (time "HH:MM") or off (null). Android: a real scheduled notification that fires
 * even when the app is closed. Desktop / browser: a notification while Vocalis is open (see startReminderLoop).
 * Returns a message to show, or throws with a reason.
 */
export async function setDailyReminder(time: string | null): Promise<string> {
  if (isNative()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] }).catch(() => undefined);
    if (!time) return 'Daily reminder turned off.';
    const p = await LocalNotifications.requestPermissions();
    if (p.display !== 'granted') throw new Error('Notifications are blocked for Vocalis. Allow them in Android Settings → Apps → Vocalis → Notifications.');
    const { hour, minute } = parseTime(time)!;
    await LocalNotifications.schedule({ notifications: [{
      id: REMINDER_ID, title: 'Time for riyaz 🎵', body: 'A few focused minutes today keeps your voice and ear growing.',
      schedule: { on: { hour, minute }, allowWhileIdle: true },
    }] });
    return `You will be reminded every day at ${time}.`;
  }
  if (!time) return 'Daily reminder turned off.';
  if (typeof Notification === 'undefined') return `Reminder saved for ${time}. This browser cannot show notifications, so Vocalis will show a banner instead when it is open.`;
  const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  return perm === 'granted'
    ? `You will get a notification at ${time} on days you have not practised yet — while Vocalis is open${isDesktop() ? ' (it can stay minimised)' : ''}.`
    : `Reminder saved for ${time}. Notifications are blocked, so Vocalis will show a banner instead when it is open.`;
}

/** Desktop / browser: check once a minute whether it is reminder time and today has no practice yet. */
export function startReminderLoop(get: () => { time: string | null; practisedToday: boolean }, onDue: () => void): () => void {
  if (isNative()) return () => undefined;
  let lastDay = '';
  const check = () => {
    const { time, practisedToday } = get();
    const t = time && parseTime(time);
    if (!t || practisedToday) return;
    const now = new Date();
    const day = now.toDateString();
    if (day === lastDay) return;
    if (now.getHours() * 60 + now.getMinutes() >= t.hour * 60 + t.minute) {
      lastDay = day;
      onDue();
      try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('Time for riyaz 🎵', { body: 'A few focused minutes today keeps your voice and ear growing.' }); } catch { /* ignore */ }
    }
  };
  const id = window.setInterval(check, 60_000);
  check();
  return () => window.clearInterval(id);
}

// ───────────────────────────────────────────── Update check
export interface UpdateInfo { version: string; pageUrl: string; downloadUrl: string | null }
const cmp = (a: string, b: string) => {
  const pa = a.replace(/^v/, '').split('.').map(Number), pb = b.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
};
export const newerThan = (latest: string, current: string) => cmp(latest, current) > 0;

/** Asks GitHub (public API, no account) for the latest Vocalis release. Returns null if up to date or unreachable. */
export async function checkForUpdate(current = APP_VERSION): Promise<UpdateInfo | null> {
  try {
    const r = await fetch('https://api.github.com/repos/Dattaharshithreddy/vocalis/releases/latest', { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = (await r.json()) as { tag_name?: string; html_url?: string; assets?: { name: string; browser_download_url: string }[] };
    if (!j.tag_name || !newerThan(j.tag_name, current)) return null;
    const want = isNative() ? /\.apk$/i : isDesktop() ? /setup\.exe$/i : null;
    const asset = want ? j.assets?.find((a) => want.test(a.name)) : undefined;
    return { version: j.tag_name.replace(/^v/, ''), pageUrl: j.html_url ?? 'https://github.com/Dattaharshithreddy/vocalis/releases/latest', downloadUrl: asset?.browser_download_url ?? null };
  } catch { return null; }
}

// ───────────────────────────────────────────── API calls (same origin, or your hosted Vocalis server)
import { store } from './store';

/** Valid coach server address: https://… (or http://localhost for testing). Returns the normalised base or null. */
export function normaliseServer(input: string): string | null {
  const v = input.trim().replace(/\/+$/, '');
  if (!v) return null;
  try {
    const u = new URL(v);
    if (u.protocol === 'https:' || (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))) return u.origin + u.pathname.replace(/\/+$/, '');
  } catch { /* invalid */ }
  return null;
}

/** fetch() for Vocalis API paths ("/api/…"), sent to the configured coach server when there is one. */
export function api(path: string, init: RequestInit = {}): Promise<Response> {
  const st = store.get().settings;
  const base = st.coachServer ?? '';
  const headers = new Headers(init.headers);
  if (base && st.coachAccessCode) headers.set('X-Vocalis-Access', st.coachAccessCode);
  return fetch(base + path, { ...init, headers });
}

/** Applying a sync to the app state, and automatic sync (on start and a little after practice). */
import { store } from './store';
import { syncNow, type SyncOutcome } from './sync';

let running: Promise<SyncOutcome> | null = null;
export function applySync(): Promise<SyncOutcome> {
  if (running) return running;
  const key = store.get().settings.syncKey;
  if (!key) return Promise.resolve({ ok: false, message: 'No sync key on this device.' });
  running = syncNow(key, store.get()).then((r) => {
    if (r.ok && r.merged) {
      const { settings: _s, ...rest } = r.merged; void _s;
      store.set(rest);
      store.updateSettings({ lastSyncAt: Date.now() });
    }
    return r;
  }).catch((e) => ({ ok: false, message: (e as Error).message || 'Sync failed.' })).finally(() => { running = null; });
  return running;
}

/** Sync when the app opens, and 20 s after the number of takes changes. Returns a stop function. */
export function startAutoSync(): () => void {
  const enabled = () => !!store.get().settings.syncKey && store.get().settings.autoSync;
  if (enabled()) void applySync();
  let last = store.get().attempts.length, timer: number | undefined;
  const unsub = store.subscribe(() => {
    const n = store.get().attempts.length;
    if (n !== last && enabled()) { last = n; window.clearTimeout(timer); timer = window.setTimeout(() => void applySync(), 20_000); }
  });
  return () => { unsub(); window.clearTimeout(timer); };
}

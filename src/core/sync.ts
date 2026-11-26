/**
 * Sync between devices without an account: a private SYNC KEY, end-to-end encrypted.
 *  - The key never leaves your devices. From it we derive a storage id (SHA-256) and an AES-GCM key (PBKDF2).
 *  - The server (your hosted Vocalis server) only stores the encrypted blob under that id; it cannot read it.
 *  - Progress from both sides is MERGED (nothing is lost): takes, lessons, concepts, ear scores, songs and
 *    teacher phrases are combined; deletions travel as tombstones. Settings stay per device.
 */
import { api } from './platform';
import type { AppState } from './types';

const MAX_ATTEMPTS = 3000;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ───────────────────────────────────────────── Key handling
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
/** A new random key like "K7QX-M2PD-8RTW-ZB4N-HC6F-YJ9A" (30 random characters ≈ 150 bits). */
export function newSyncKey(): string {
  const r = crypto.getRandomValues(new Uint8Array(30));
  const chars = [...r].map((x) => ALPHABET[x % ALPHABET.length]).join('');
  return chars.match(/.{5}/g)!.join('-');
}
export const normaliseKey = (k: string) => k.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const validKey = (k: string) => normaliseKey(k).length >= 24 && [...normaliseKey(k)].every((c) => ALPHABET.includes(c));

async function derive(key: string) {
  const raw = enc.encode('vocalis-sync:' + normaliseKey(key));
  const idHash = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  const id = [...idHash].map((x) => x.toString(16).padStart(2, '0')).join('');
  const base = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
  const aes = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode('vocalis-sync-salt-v1'), iterations: 150_000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { id, aes };
}

export async function encryptState(key: string, state: unknown): Promise<{ id: string; iv: string; data: string }> {
  const { id, aes } = await derive(key);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, enc.encode(JSON.stringify(state))));
  return { id, iv: b64(iv), data: b64(ct) };
}
export async function decryptState(key: string, iv: string, data: string): Promise<unknown> {
  const { aes } = await derive(key);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, aes, unb64(data));
  return JSON.parse(dec.decode(pt));
}
export const syncId = async (key: string) => (await derive(key)).id;

// ───────────────────────────────────────────── Merge (pure, tested)
type Synced = Omit<AppState, 'settings'>;
const byId = <T extends { id: string }>(a: T[], b: T[], dead: Set<string>, prefer: 'a' | 'b' = 'a') => {
  const m = new Map<string, T>();
  for (const x of prefer === 'a' ? [...b, ...a] : [...a, ...b]) m.set(x.id, x); // later wins
  return [...m.values()].filter((x) => !dead.has(x.id));
};

/** Merge remote progress into local. Local settings are kept (they are per device). */
export function mergeStates(local: AppState, remote: Partial<Synced>): AppState {
  const dead = new Set([...(local.tombstones ?? []), ...(remote.tombstones ?? [])]);
  const attempts = byId(local.attempts, remote.attempts ?? [], dead).sort((x, y) => x.ts - y.ts).slice(-MAX_ATTEMPTS);
  const lessons = { ...(remote.lessons ?? {}) } as AppState['lessons'];
  for (const [id, l] of Object.entries(local.lessons)) {
    const r = lessons[id];
    if (!r) { lessons[id] = l; continue; }
    const passes: Record<string, number> = { ...r.passes };
    for (const [k, v] of Object.entries(l.passes)) passes[k] = Math.max(v, passes[k] ?? 0);
    const checks: Record<string, boolean> = { ...r.checks };
    for (const [k, v] of Object.entries(l.checks)) checks[k] = v || !!checks[k];
    const done = [l.completedAt, r.completedAt].filter((x): x is number => x != null);
    lessons[id] = { passes, checks, completedAt: done.length ? Math.min(...done) : null };
  }
  const concepts = { ...(remote.concepts ?? {}) };
  for (const [id, c] of Object.entries(local.concepts)) concepts[id] = concepts[id]?.done && !c.done ? concepts[id] : c.done ? { done: true, ts: Math.min(c.ts, concepts[id]?.ts ?? c.ts) } : concepts[id] ?? c;
  const ear = { ...(remote.ear ?? {}) };
  for (const [id, e] of Object.entries(local.ear)) { const r = ear[id]; ear[id] = r ? { best: Math.max(e.best, r.best), plays: Math.max(e.plays, r.plays), last: e.ts >= r.ts ? e.last : r.last, ts: Math.max(e.ts, r.ts) } : e; }
  // Skills are derived from takes; keep the side that has seen more takes of each skill.
  const skills = { ...local.skills };
  for (const k of Object.keys(skills) as (keyof AppState['skills'])[]) { const r = remote.skills?.[k]; if (r && r.attempts > skills[k].attempts) skills[k] = r; }
  // YouTube songs: union by id; sections inside also union by id.
  const ytMap = new Map(local.ytSongs.map((s) => [s.id, s]));
  for (const r of remote.ytSongs ?? []) {
    const l = ytMap.get(r.id);
    ytMap.set(r.id, l ? { ...r, ...l, sections: byId(l.sections, r.sections, dead) } : r);
  }
  const profile = { ...local.profile };
  if (!profile.range && remote.profile?.range) Object.assign(profile, { range: remote.profile.range, homeMidi: remote.profile.homeMidi, assessedAt: remote.profile.assessedAt });
  if (!profile.name && remote.profile?.name) profile.name = remote.profile.name;
  if (profile.tonicMidi == null && remote.profile?.tonicMidi != null) profile.tonicMidi = remote.profile.tonicMidi;
  return {
    ...local, profile, attempts, lessons, concepts, ear, skills,
    onboarded: local.onboarded || !!remote.onboarded,
    songs: byId(local.songs, remote.songs ?? [], dead),
    songKeys: { ...(remote.songKeys ?? {}), ...local.songKeys },
    chat: local.chat.length >= (remote.chat?.length ?? 0) ? local.chat : remote.chat!,
    ytSongs: [...ytMap.values()].filter((s) => !dead.has(s.id)),
    gamakaRefs: byId(local.gamakaRefs, remote.gamakaRefs ?? [], dead),
    tombstones: [...dead].slice(-2000),
  };
}

const forUpload = (s: AppState): Synced => { const { settings: _omit, ...rest } = s; void _omit; return rest; };

// ───────────────────────────────────────────── Talking to the server
export interface SyncOutcome { ok: boolean; message: string; merged?: AppState }

/** Pull, merge, push (with a version check so two devices syncing at once do not overwrite each other). */
export async function syncNow(key: string, local: AppState): Promise<SyncOutcome> {
  if (!validKey(key)) return { ok: false, message: 'That sync key is not valid.' };
  const id = await syncId(key);
  for (let attempt = 0; attempt < 3; attempt++) {
    const g = await api(`/api/sync/${id}`, { signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!g) return { ok: false, message: 'Could not reach the sync server. Check Settings → Coach server (sync uses the same server) and your connection.' };
    if (g.status === 401) return { ok: false, message: 'The server needs its access code (Settings → Coach server).' };
    if (g.status === 503) return { ok: false, message: 'Sync is not enabled on this server.' };
    let merged = local, version = 0;
    if (g.status === 200) {
      const body = (await g.json()) as { version: number; iv: string; data: string };
      version = body.version;
      try { merged = mergeStates(local, (await decryptState(key, body.iv, body.data)) as Partial<Synced>); }
      catch { return { ok: false, message: 'The data on the server could not be decrypted with this key. Check the key.' }; }
    } else if (g.status !== 404) return { ok: false, message: `Sync server error (${g.status}).` };
    const blob = await encryptState(key, forUpload(merged));
    const p = await api(`/api/sync/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baseVersion: version, iv: blob.iv, data: blob.data }), signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (!p) return { ok: false, message: 'Could not upload to the sync server.' };
    if (p.status === 409) continue; // someone else synced in between: pull again and merge
    if (!p.ok) return { ok: false, message: p.status === 413 ? 'Your data is too large to sync.' : `Sync upload failed (${p.status}).` };
    return { ok: true, message: `Synced ${merged.attempts.length} takes, ${Object.keys(merged.lessons).length} lessons and ${merged.ytSongs.length} songs.`, merged };
  }
  return { ok: false, message: 'Another device kept syncing at the same moment. Try again.' };
}

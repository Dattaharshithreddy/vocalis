/**
 * Local-first persistence. Everything lives in this browser's localStorage under one key;
 * no audio is ever stored. The storage backend is injectable so logic can be tested in Node.
 */
import { useSyncExternalStore } from 'react';
import { applyAttempt, initialSkills } from './engine';
import type { AppState, AttemptRecord, ChatMessage, Profile, Settings, Song, YtSection, YtSong } from './types';

const KEY = 'vocalis.v1';
const MAX_ATTEMPTS = 3000;

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export const emptyProfile = (): Profile => ({
  name: '', experience: null, knowledge: null, styles: [], languages: [], dailyMinutes: null, goals: '',
  range: null, homeMidi: null, tonicMidi: null, assessedAt: null,
});
export const defaultSettings = (): Settings => ({
  theme: 'dark', tuning: 'equal', headphones: false, shareHistoryWithCoach: false, restReminderMin: 20, difficultyOverride: {}, explainLangs: [], gamakaTolerant: false,
  tanpura: { first: 'pa', cycleSec: 3.6, volume: 0.5, fineCents: 0 }, reminderTime: null, checkUpdates: true, coachServer: null, coachAccessCode: null, latencyMs: null, syncKey: null, autoSync: true, lastSyncAt: null,
});
export const initialState = (): AppState => ({
  version: 1, onboarded: false, profile: emptyProfile(), settings: defaultSettings(), skills: initialSkills(),
  attempts: [], lessons: {}, songs: [], songKeys: {}, chat: [], concepts: {}, ear: {}, ytSongs: [], gamakaRefs: [], tombstones: [],
});

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
/** Keep only well-formed YouTube song records (imported files are untrusted). */
function cleanYtSongs(x: unknown): YtSong[] {
  if (!Array.isArray(x)) return [];
  return x.filter((s): s is YtSong => !!s && typeof s === 'object' && typeof s.id === 'string' && typeof s.videoId === 'string' && YT_ID.test(s.videoId) && Array.isArray(s.sections))
    .map((s) => ({
      ...s,
      title: String(s.title ?? '').slice(0, 200),
      sections: s.sections.filter((c) => c && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start).map((c) => ({
        ...c, label: String(c.label ?? '').slice(0, 80), lyrics: String(c.lyrics ?? '').slice(0, 1000), notes: String(c.notes ?? '').slice(0, 2000), reference: c.reference ?? null,
      })),
    }));
}

/** Validate and repair whatever was in storage (or an imported file) into a usable state. */
export function hydrate(raw: unknown): AppState {
  const base = initialState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AppState>;
  if (r.version !== 1) return base;
  const skills = { ...base.skills };
  for (const k of Object.keys(skills) as (keyof typeof skills)[]) if (r.skills?.[k]) skills[k] = { ...skills[k], ...r.skills[k] };
  return {
    version: 1,
    onboarded: !!r.onboarded,
    profile: { ...base.profile, ...(r.profile ?? {}) },
    settings: (() => {
      const st = { ...base.settings, ...(r.settings ?? {}) };
      st.tanpura = { ...base.settings.tanpura, ...(st.tanpura && typeof st.tanpura === 'object' ? st.tanpura : {}) };
      if (!['pa', 'ma', 'ni'].includes(st.tanpura.first)) st.tanpura.first = 'pa';
      if (st.coachServer != null && !/^https:\/\/[^\s/]+[^\s]*$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?[^\s]*$/.test(String(st.coachServer))) st.coachServer = null;
      if (st.latencyMs != null && !(Number.isFinite(st.latencyMs) && st.latencyMs >= 0 && st.latencyMs < 1000)) st.latencyMs = null;
      if (st.reminderTime != null && !/^\d\d:\d\d$/.test(String(st.reminderTime))) st.reminderTime = null;
      st.explainLangs = Array.isArray(st.explainLangs) ? [...new Set(st.explainLangs.filter((l) => l === 'te' || l === 'kn'))] : [];
      return st;
    })(),
    skills,
    attempts: Array.isArray(r.attempts) ? r.attempts.filter((a) => a && a.analysis && a.feedback).slice(-MAX_ATTEMPTS) : [],
    lessons: r.lessons && typeof r.lessons === 'object' ? r.lessons : {},
    songs: Array.isArray(r.songs) ? r.songs : [],
    songKeys: r.songKeys && typeof r.songKeys === 'object' ? r.songKeys : {},
    chat: Array.isArray(r.chat) ? r.chat.slice(-60) : [],
    concepts: r.concepts && typeof r.concepts === 'object' ? r.concepts : {},
    ear: r.ear && typeof r.ear === 'object' ? r.ear : {},
    ytSongs: cleanYtSongs(r.ytSongs),
    tombstones: Array.isArray(r.tombstones) ? r.tombstones.filter((x) => typeof x === 'string').slice(-2000) : [],
    gamakaRefs: Array.isArray(r.gamakaRefs) ? r.gamakaRefs.filter((g) => g && typeof g.id === 'string' && Array.isArray(g.cents) && g.cents.length <= 2000 && Number.isFinite(g.saMidi)).slice(-40).map((g) => ({ ...g, name: String(g.name ?? '').slice(0, 80), cents: g.cents.map((c) => (typeof c === 'number' ? c : NaN)) })) : [],
  };
}

export class Store {
  private state: AppState;
  private listeners = new Set<() => void>();
  storageError: string | null = null;

  constructor(private kv: KV | null) {
    let raw: unknown = null;
    try { const s = kv?.getItem(KEY); raw = s ? JSON.parse(s) : null; } catch { this.storageError = 'Saved data could not be read; starting fresh.'; }
    this.state = hydrate(raw);
  }

  get = (): AppState => this.state;
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };

  set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)): void {
    const p = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = { ...this.state, ...p };
    try { this.kv?.setItem(KEY, JSON.stringify(this.state)); this.storageError = null; }
    catch { this.storageError = 'Your browser refused to save progress (storage full or blocked). Progress will be lost when this tab closes.'; }
    this.listeners.forEach((l) => l());
  }

  updateProfile(p: Partial<Profile>) { this.set((s) => ({ profile: { ...s.profile, ...p } })); }
  updateSettings(p: Partial<Settings>) { this.set((s) => ({ settings: { ...s.settings, ...p } })); }

  /** Save an attempt, update skill mastery and lesson progress. Returns whether a level changed. */
  recordAttempt(a: AttemptRecord): 'up' | 'down' | null {
    const s = this.state;
    const { skills, change } = applyAttempt(s.skills, a);
    let lessons = s.lessons;
    const m = /^lesson:([^:]+):(.+)$/.exec(a.source);
    if (m && a.analysis.pass) {
      const cur = lessons[m[1]] ?? { passes: {}, checks: {}, completedAt: null };
      lessons = { ...lessons, [m[1]]: { ...cur, passes: { ...cur.passes, [m[2]]: (cur.passes[m[2]] ?? 0) + 1 } } };
    }
    let profile = s.profile;
    if (a.kind === 'range' && a.analysis.reliable && a.analysis.range) {
      const r = a.analysis.range;
      profile = { ...profile, range: { lowMidi: Math.round(r.lowMidi), highMidi: Math.round(r.highMidi), measuredAt: a.ts }, homeMidi: Math.round(r.medianMidi) };
    }
    this.set({ attempts: [...s.attempts, a].slice(-MAX_ATTEMPTS), skills, lessons, profile });
    return change;
  }

  setLessonCheck(lessonId: string, key: string, done: boolean) {
    this.set((s) => {
      const cur = s.lessons[lessonId] ?? { passes: {}, checks: {}, completedAt: null };
      return { lessons: { ...s.lessons, [lessonId]: { ...cur, checks: { ...cur.checks, [key]: done } } } };
    });
  }
  markLessonComplete(lessonId: string) {
    this.set((s) => {
      const cur = s.lessons[lessonId] ?? { passes: {}, checks: {}, completedAt: null };
      return cur.completedAt ? {} : { lessons: { ...s.lessons, [lessonId]: { ...cur, completedAt: Date.now() } } };
    });
  }
  completeConcept(id: string) { this.set((s) => (s.concepts[id]?.done ? {} : { concepts: { ...s.concepts, [id]: { done: true, ts: Date.now() } } })); }
  recordEar(game: string, score: number) {
    this.set((s) => {
      const cur = s.ear[game] ?? { best: 0, plays: 0, last: 0, ts: 0 };
      return { ear: { ...s.ear, [game]: { best: Math.max(cur.best, score), plays: cur.plays + 1, last: score, ts: Date.now() } } };
    });
  }
  // ---- YouTube songs ----------------------------------------------------------------------
  upsertYtSong(song: YtSong) { this.set((s) => ({ ytSongs: [song, ...s.ytSongs.filter((x) => x.id !== song.id)] })); }
  updateYtSong(id: string, patch: Partial<YtSong>) { this.set((s) => ({ ytSongs: s.ytSongs.map((x) => (x.id === id ? { ...x, ...patch } : x)) })); }
  removeYtSong(id: string) { this.set((s) => ({ ytSongs: s.ytSongs.filter((x) => x.id !== id), tombstones: [...s.tombstones, id] })); }
  upsertSection(songId: string, sec: YtSection) {
    this.set((s) => ({ ytSongs: s.ytSongs.map((x) => (x.id !== songId ? x : {
      ...x, sections: x.sections.some((c) => c.id === sec.id) ? x.sections.map((c) => (c.id === sec.id ? sec : c)) : [...x.sections, sec].sort((a, b) => a.start - b.start),
    })) }));
  }
  removeSection(songId: string, sectionId: string) {
    this.set((s) => ({ ytSongs: s.ytSongs.map((x) => (x.id !== songId ? x : { ...x, sections: x.sections.filter((c) => c.id !== sectionId) })), tombstones: [...s.tombstones, sectionId] }));
  }
  addSong(song: Song) { this.set((s) => ({ songs: [...s.songs.filter((x) => x.id !== song.id), song] })); }
  removeSong(id: string) { this.set((s) => ({ songs: s.songs.filter((x) => x.id !== id), tombstones: [...s.tombstones, id] })); }
  setSongKey(id: string, v: { shift: number; tempo: number }) { this.set((s) => ({ songKeys: { ...s.songKeys, [id]: v } })); }
  addChat(m: ChatMessage) { this.set((s) => ({ chat: [...s.chat, m].slice(-60) })); }
  exportJson(): string { return JSON.stringify(this.state, null, 2); }
  importJson(text: string) { this.set(hydrate(JSON.parse(text))); }
  reset() { try { this.kv?.removeItem(KEY); } catch { /* ignore */ } this.set(initialState()); }
}

function browserStorage(): KV | null {
  try { const t = '__vocalis_test'; localStorage.setItem(t, '1'); localStorage.removeItem(t); return localStorage; } catch { return null; }
}

export const store = new Store(typeof window !== 'undefined' ? browserStorage() : null);
export const useAppState = (): AppState => useSyncExternalStore(store.subscribe, store.get, store.get);
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

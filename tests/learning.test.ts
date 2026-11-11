import { describe, expect, it } from 'vitest';
import { analyze } from '../src/audio/analysis';
import { midiToHz } from '../src/audio/notes';
import { localCoach, SAFETY_MESSAGE } from '../src/core/coachLocal';
import { LESSONS, lessonProgress, nextLesson } from '../src/core/curriculum';
import { applyAttempt, initialSkills, recommend, todayPlan } from '../src/core/engine';
import { ex, generateExercise, resolveExercise, targetLabel } from '../src/core/exercises';
import { buildFeedback } from '../src/core/feedback';
import { BUILTIN_SONGS, parseMidi, parseSwaraLine, parseSwaraText, songSpec } from '../src/core/songs';
import { coachContext, dailyStats, personalBests, streak } from '../src/core/stats';
import { hydrate, initialState, Store, type KV } from '../src/core/store';
import type { AttemptRecord, ExerciseSpec, SkillId } from '../src/core/types';
import { capture, concat, profileWithHome, settings, silence, tone } from './helpers';

const profile = profileWithHome(57);
let seq = 0;

/** A real attempt record produced by the real pipeline from synthetic audio. */
function attempt(spec: ExerciseSpec, centsOff: number, opts: { ts?: number; source?: string; silent?: boolean } = {}): AttemptRecord {
  const exr = resolveExercise(spec, profile, settings);
  const sig = opts.silent ? silence(3)
    : exr.timed ? concat(silence(0.1), ...exr.targets.map((n) => tone(midiToHz(n.midi) * 2 ** (centsOff / 1200), n.dur)), silence(0.4))
    : concat(silence(0.5), tone(midiToHz(exr.targets[0].midi) * 2 ** (centsOff / 1200), (spec.holdSec ?? 2) + 0.5), silence(0.4));
  const analysis = analyze(exr, capture(sig));
  return {
    id: `t${seq++}`, ts: opts.ts ?? Date.now(), exerciseId: spec.id, title: spec.title, skill: spec.skill, kind: spec.kind, level: spec.level,
    source: opts.source ?? 'studio', targetLabel: targetLabel(exr), practiceSec: 10, analysis, feedback: buildFeedback(exr, analysis),
  };
}
const memoryKV = (): KV & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

describe('adaptive engine', () => {
  it('raises the level only after repeated strong takes', () => {
    let skills = initialSkills();
    const spec = generateExercise('pitch', 1);
    for (let i = 0; i < 4; i++) skills = applyAttempt(skills, attempt(spec, 3)).skills;
    expect(skills.pitch.level).toBe(1);
    const r = applyAttempt(skills, attempt(spec, 3));
    expect(r.change).toBe('up');
    expect(r.skills.pitch.level).toBe(2);
  });
  it('does not raise the level for takes that are merely completed', () => {
    let skills = initialSkills();
    const spec = generateExercise('pitch', 1);
    for (let i = 0; i < 10; i++) skills = applyAttempt(skills, attempt(spec, -60)).skills;
    expect(skills.pitch.level).toBe(1);
    expect(skills.pitch.mastery).toBeLessThan(30);
  });
  it('lowers the level after repeated poor takes', () => {
    let skills = initialSkills();
    skills.pitch.level = 3;
    const spec = generateExercise('pitch', 3);
    let change: string | null = null;
    for (let i = 0; i < 4; i++) { const r = applyAttempt(skills, attempt(spec, -150)); skills = r.skills; change = r.change ?? change; }
    expect(change).toBe('down');
    expect(skills.pitch.level).toBe(2);
  });
  it('ignores unreliable takes entirely', () => {
    const skills = initialSkills();
    const r = applyAttempt(skills, attempt(generateExercise('pitch', 1), 0, { silent: true }));
    expect(r.skills.pitch.attempts).toBe(0);
    expect(r.skills.pitch.mastery).toBe(0);
  });
  it('easy levels cannot produce full mastery', () => {
    let skills = initialSkills();
    for (let i = 0; i < 4; i++) skills = applyAttempt(skills, attempt(generateExercise('pitch', 1), 0)).skills;
    expect(skills.pitch.mastery).toBeLessThanOrEqual(60);
  });
  it('asks for a range check before anything else when the voice has not been measured', () => {
    const s = initialState();
    const recs = recommend(s);
    expect(recs).toHaveLength(1);
    expect(recs[0].spec.kind).toBe('range');
    expect(todayPlan(s)[0].spec.kind).toBe('range');
  });
  it('targets the skill recent takes point to', () => {
    const s = { ...initialState(), profile };
    const spec = generateExercise('pitch', 1);
    s.attempts = [attempt(spec, -80), attempt(spec, -75), attempt(spec, -90)];
    for (const a of s.attempts) s.skills = applyAttempt(s.skills, a).skills;
    const recs = recommend(s);
    expect(recs[0].spec.skill).toBe('pitch');
    expect(recs[0].reason).toMatch(/pitch matching/);
  });
  it('generates a resolvable exercise for every skill and level', () => {
    for (const skill of ['pitch', 'stability', 'transitions', 'rhythm', 'breath', 'melody'] as SkillId[]) {
      for (let level = 1; level <= 5; level++) {
        for (let v = 0; v < 3; v++) {
          const exr = resolveExercise(generateExercise(skill, level, v), profile, settings);
          expect(exr.targets.length).toBeGreaterThan(0);
          expect(exr.totalSec).toBeGreaterThan(0);
        }
      }
    }
  });
  it('never invents targets for an unmeasured voice', () => {
    const exr = resolveExercise(ex.match(0), initialState().profile, settings);
    expect(exr.baseMidi).toBeNull();
    expect(exr.targets).toHaveLength(0);
  });
});

describe('persistence and lesson progress', () => {
  it('progress survives a restart', () => {
    const kv = memoryKV();
    const a = new Store(kv);
    a.set({ onboarded: true, profile });
    a.recordAttempt(attempt(ex.match(0, 1, 'b02-home'), 2, { source: 'lesson:b02:b02-home' }));
    const b = new Store(kv); // "restart"
    expect(b.get().onboarded).toBe(true);
    expect(b.get().attempts).toHaveLength(1);
    expect(b.get().skills.pitch.attempts).toBe(1);
    expect(b.get().lessons.b02.passes['b02-home']).toBe(1);
  });
  it('a failed take does not count towards a lesson', () => {
    const s = new Store(memoryKV());
    s.set({ profile });
    s.recordAttempt(attempt(ex.match(0, 1, 'b02-home'), -120, { source: 'lesson:b02:b02-home' }));
    expect(s.get().lessons.b02).toBeUndefined();
  });
  it('lessons complete only when every exercise has its required passes and checks', () => {
    const s = new Store(memoryKV());
    s.set({ profile });
    const b02 = LESSONS.find((l) => l.id === 'b02')!;
    for (const item of b02.items) for (let i = 0; i < item.reps; i++) {
      expect(lessonProgress(s.get(), b02).complete).toBe(false);
      s.recordAttempt(attempt(item.spec, 0, { source: `lesson:b02:${item.key}` }));
    }
    expect(lessonProgress(s.get(), b02).complete).toBe(true);
    expect(nextLesson(s.get())!.id).toBe('b01');
  });
  it('the range check stores the measured span on the profile', () => {
    const s = new Store(memoryKV());
    const exr = resolveExercise(ex.range(), s.get().profile, settings);
    const analysis = analyze(exr, capture(concat(silence(0.5), tone(165, 1), tone((t) => 165 * 2 ** (t / 2.5), 2.5), silence(0.4))));
    s.recordAttempt({ id: 'r', ts: 1, exerciseId: 'range-check', title: 'r', skill: 'pitch', kind: 'range', level: 1, source: 'assessment', targetLabel: '', practiceSec: 5, analysis, feedback: buildFeedback(exr, analysis) });
    expect(s.get().profile.range).not.toBeNull();
    expect(s.get().profile.homeMidi).toBeGreaterThan(51);
    expect(s.get().skills.pitch.attempts).toBe(0);
  });
  it('repairs corrupt or foreign data instead of crashing', () => {
    expect(hydrate(null).onboarded).toBe(false);
    expect(hydrate({ version: 99 }).attempts).toEqual([]);
    expect(hydrate({ version: 1, attempts: 'nope', skills: { pitch: { mastery: 40 } } }).skills.pitch.mastery).toBe(40);
    const kv = memoryKV();
    kv.setItem('vocalis.v1', '{not json');
    const s = new Store(kv);
    expect(s.get().onboarded).toBe(false);
    expect(s.storageError).toBeTruthy();
  });
  it('export, reset and import round-trip', () => {
    const s = new Store(memoryKV());
    s.set({ onboarded: true, profile });
    s.recordAttempt(attempt(ex.match(0), 0));
    const dump = s.exportJson();
    s.reset();
    expect(s.get().attempts).toHaveLength(0);
    s.importJson(dump);
    expect(s.get().attempts).toHaveLength(1);
  });
  it('every lesson has real content and unique exercise keys', () => {
    expect(LESSONS.filter((l) => l.pathway === 'beginner')).toHaveLength(12);
    for (const l of LESSONS) {
      expect(l.explain.length).toBeGreaterThanOrEqual(2);
      expect(l.items.length).toBeGreaterThan(0);
      expect(new Set(l.items.map((i) => i.key)).size).toBe(l.items.length);
      for (const i of l.items) expect(resolveExercise(i.spec, profile, settings).totalSec).toBeGreaterThan(0);
    }
  });
});

describe('statistics', () => {
  const DAY = 86400000, now = new Date('2026-03-10T18:00:00').getTime();
  it('counts streaks over consecutive days', () => {
    const spec = ex.match(0);
    const xs = [0, 1, 2, 4].map((d) => attempt(spec, 0, { ts: now - d * DAY }));
    expect(streak(xs, now)).toEqual({ current: 3, best: 3 });
    expect(streak([attempt(spec, 0, { ts: now - 3 * DAY })], now).current).toBe(0);
  });
  it('keeps measurement quality separate from performance', () => {
    const xs = [attempt(ex.match(0), -30, { ts: now }), attempt(ex.match(0), 0, { ts: now, silent: true })];
    const today = dailyStats(xs, 3, now).at(-1)!;
    expect(today.takes).toBe(2);
    expect(today.pitchErr).toBeGreaterThan(20); // only the reliable take
    expect(today.clarity).toBeGreaterThan(0.8);
  });
  it('finds personal bests and builds an audio-free coach context', () => {
    const s = { ...initialState(), profile };
    s.attempts = [attempt(ex.sustain(3), 0), attempt(ex.match(0), -20)];
    expect(personalBests(s.attempts).longestHold).toBeGreaterThan(2.8);
    const ctx = coachContext(s);
    expect(ctx.recentTakes).toHaveLength(2);
    expect(JSON.stringify(ctx)).not.toMatch(/blob|audio\//i);
  });
});

describe('songs', () => {
  it('parses swara notation with octaves, sustains and rests', () => {
    expect(parseSwaraLine("S r G m | P d N S'").map((s) => s.semi)).toEqual([0, 1, 4, 5, 7, 8, 11, 12]);
    expect(parseSwaraLine('S - - , N.')).toEqual([{ semi: 0, beats: 3 }, { semi: null, beats: 1 }, { semi: -1, beats: 1 }]);
    expect(() => parseSwaraLine('S X G')).toThrow(/not a swara/);
    expect(() => parseSwaraText('   ')).toThrow();
    expect(parseSwaraText('S R G\nG R S')).toHaveLength(2);
  });
  it('built-in songs resolve to singable phrases from Sa or the home note', () => {
    for (const song of BUILTIN_SONGS) {
      expect(['original', 'public-domain', 'traditional']).toContain(song.origin);
      for (let i = -1; i < song.phrases.length; i++) {
        const exr = resolveExercise(songSpec(song, i, 0), profile, settings);
        expect(exr.targets.length).toBeGreaterThan(2);
      }
    }
  });
  it('transposes by key shift and slows with tempo', () => {
    const song = BUILTIN_SONGS[0];
    const a = resolveExercise(songSpec(song, 0, 0), profile, settings);
    const b = resolveExercise(songSpec(song, 0, 2), profile, settings, 0.5);
    expect(b.targets[0].midi - a.targets[0].midi).toBe(2);
    expect(b.totalSec).toBeCloseTo(a.totalSec * 2);
  });
  it('swara tuning changes target frequencies', () => {
    const spec = songSpec(BUILTIN_SONGS.find((s) => s.id === 'sarali-1')!, 0, 0);
    const eq = resolveExercise(spec, profile, { ...settings, tuning: 'equal' });
    const ji = resolveExercise(spec, profile, { ...settings, tuning: 'just' });
    expect(eq.targets[0].midi).toBe(ji.targets[0].midi); // Sa
    expect(Math.abs(eq.targets[2].midi - ji.targets[2].midi) * 100).toBeGreaterThan(10); // Ga3 differs by ~14 cents
    expect(eq.targets[0].label).toBe('S');
  });
  it('imports a minimal MIDI file', () => {
    const bytes = [
      0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, // header, 96 ticks per quarter
      0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 0, // track header, length patched below
      0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, // tempo 120
      0, 0x90, 60, 100, 96, 0x80, 60, 0, // C4 quarter
      0, 0x90, 62, 100, 96, 62, 0, // D4 (note-off by running status + velocity 0)
      0, 64, 100, 0x81, 0x40, 64, 0, // E4 half note (VLQ 192)
      0, 0xff, 0x2f, 0,
    ];
    bytes[21] = bytes.length - 22;
    const song = parseMidi(new Uint8Array(bytes).buffer, 'Test');
    expect(song.bpm).toBe(120);
    const steps = song.phrases.flatMap((p) => p.steps);
    expect(steps.map((s) => s.semi)).toEqual([0, 2, 4]);
    expect(steps.map((s) => s.beats)).toEqual([1, 1, 2]);
    expect(() => parseMidi(new Uint8Array(40).buffer, 'bad')).toThrow(/not a standard MIDI/);
  });
});

describe('built-in coach', () => {
  const s = { ...initialState(), profile };
  it('always answers health concerns with the safety message', () => {
    for (const q of ['My throat hurts when I sing high', 'I have been hoarse for three weeks', 'should I push through the pain?']) {
      const r = localCoach(q, s, true);
      expect(r.safety).toBe(true);
      expect(r.answer).toBe(SAFETY_MESSAGE);
    }
  });
  it('uses the learner’s own numbers when history is shared, and says so when it is not', () => {
    const withData = { ...s, attempts: [attempt(ex.match(0), -40), attempt(ex.match(0), -35), attempt(ex.match(0), -45)] };
    expect(localCoach('Why am I singing off-key?', withData, true).answer).toMatch(/\d+ cents flat/);
    expect(localCoach('Why am I singing off-key?', withData, false).answer).toMatch(/not shared/);
    expect(localCoach('Why am I singing off-key?', s, true).answer).toMatch(/do not have any measured takes/);
  });
  it('does not label a voice type', () => {
    expect(localCoach('Am I a tenor?', s, true).answer).toMatch(/not a voice type|will not label/);
  });
  it('recommends concrete exercises for "what should I practice today"', () => {
    expect(localCoach('What should I practice today?', s, true).answer).toMatch(/1\. /);
  });
});

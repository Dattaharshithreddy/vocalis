import { describe, expect, it } from 'vitest';
import { LESSONS, PATHWAYS, SRI_GANANATHA } from '../src/core/curriculum';
import { parseSwaraLine } from '../src/core/songs';
import { EAR_GAMES, ROUNDS, seeded } from '../src/core/ear';
import { resolveExercise } from '../src/core/exercises';
import { weekPlan, weakestSkill } from '../src/core/planner';
import { referenceNotes, sungReference } from '../src/core/songStudio';
import { initialState } from '../src/core/store';
import { Tanpura } from '../src/audio/tanpura';
import { newerThan } from '../src/core/platform';
import { profileWithHome, settings } from './helpers';

describe('Carnatic path', () => {
  const carnatic = LESSONS.filter((l) => l.pathway === 'carnatic');
  it('has ten lessons in the traditional order and appears as a pathway', () => {
    expect(carnatic.map((l) => l.id)).toEqual(['c01', 'c02', 'c03', 'c04', 'c05', 'c06', 'c07', 'c08', 'c09', 'c10']);
    expect(PATHWAYS.some((p) => p.id === 'carnatic')).toBe(true);
  });
  it('every exercise resolves from the singer’s Sa with only Mayamalavagowla swaras in the varisai lessons', () => {
    const MMG = new Set([0, 1, 4, 5, 7, 8, 11]);
    const profile = profileWithHome(57);
    for (const l of carnatic) for (const it of l.items) {
      const exr = resolveExercise(it.spec, profile, settings);
      expect(exr.targets.length).toBeGreaterThan(0);
      if (['c02', 'c03', 'c04', 'c05'].includes(l.id)) for (const s of it.spec.steps ?? []) if (s.semi != null) expect(MMG.has(((s.semi % 12) + 12) % 12)).toBe(true);
    }
  });
  it('Sarali 1 is the plain scale up and down', () => {
    const s1 = carnatic[1].items[0].spec.steps!.map((s) => s.semi);
    expect(s1).toEqual([0, 1, 4, 5, 7, 8, 11, 12, 12, 11, 8, 7, 5, 4, 1, 0]);
  });
  it('the Dhruva alankaram from Sa follows 1-2-3-4-3-2-1-2-3-2-1-2-3-4', () => {
    expect(carnatic[4].items[0].spec.steps!.map((s) => s.semi)).toEqual([0, 1, 4, 5, 4, 1, 0, 1, 4, 1, 0, 1, 4, 5]);
  });
});

describe('ear games', () => {
  it('raga and swara games produce valid questions', () => {
    for (const id of ['ragas', 'swaras-all']) {
      const g = EAR_GAMES.find((x) => x.id === id)!;
      const r = seeded(7);
      for (let i = 0; i < ROUNDS; i++) { const q = g.make(r, i); expect(q.answer).toBeGreaterThanOrEqual(0); expect(q.answer).toBeLessThan(q.options.length); }
    }
  });
});

describe('melody drafted from your own singing', () => {
  it('rounds held notes to semitones and beats, merges a split note, and keeps rests', () => {
    // At 60 bpm (1 s per beat): A3 for 1 s, A3 again after a tiny gap (same note), a 1-beat rest, C4 for 2 s.
    const ref = sungReference([
      { midi: 57.1, start: 0, dur: 0.5 }, { midi: 56.9, start: 0.55, dur: 0.45 },
      { midi: 60.2, start: 2.0, dur: 2.0 },
    ], 60)!;
    expect(ref.text).toBe('A3 , C4 -');
    expect(ref.provenance).toMatch(/your own singing/);
    expect(referenceNotes(ref, null).map((n) => n.label)).toEqual(['A3', 'C4']);
  });
  it('returns nothing when there is not enough to transcribe', () => {
    expect(sungReference([{ midi: 57, start: 0, dur: 1 }], 80)).toBeNull();
  });
});

describe('weekly planner', () => {
  it('builds a Monday–Sunday week with a warm-up every day except the light day, scaled to the goal', () => {
    const s = initialState();
    s.profile.dailyMinutes = 20;
    const w = weekPlan(s, new Date('2026-11-26T10:00:00'));
    expect(w).toHaveLength(7);
    expect(w[0].date).toBe('2026-11-23'); // Monday
    expect(w.find((d) => d.today)!.date).toBe('2026-11-26');
    for (const d of w.slice(0, 6)) {
      expect(d.blocks[0].title).toMatch(/Warm-up/);
      const total = d.blocks.reduce((a, b) => a + b.minutes, 0);
      expect(total).toBeGreaterThanOrEqual(17);
      expect(total).toBeLessThanOrEqual(21);
    }
    expect(w[6].rest).toBe(true);
  });
  it('targets the weakest practised skill', () => {
    const s = initialState();
    s.skills.pitch = { ...s.skills.pitch, attempts: 5, mastery: 70 };
    s.skills.rhythm = { ...s.skills.rhythm, attempts: 5, mastery: 30 };
    expect(weakestSkill(s)).toBe('rhythm');
  });
});

describe('tanpura and updates', () => {
  it('tunes the four strings Pa(low)–Sa–Sa–low Sa, with Ma or Ni as alternatives and fine tuning', () => {
    const t = new Tanpura({ saMidi: 50, first: 'pa', cycleSec: 4, volume: 0.5, fineCents: 0 });
    expect(t.strings()).toEqual([45, 50, 50, 38]);
    t.update({ first: 'ma', fineCents: 20 });
    expect(t.strings().map((x) => Math.round(x * 100) / 100)).toEqual([43.2, 50.2, 50.2, 38.2]);
  });
  it('compares versions numerically', () => {
    expect(newerThan('v1.10.0', '1.9.3')).toBe(true);
    expect(newerThan('v1.4.0', '1.4.0')).toBe(false);
    expect(newerThan('1.3.9', '1.4.0')).toBe(false);
  });
});

describe('geetham and Hindustani path', () => {
  it('Sri Gananatha uses only Malahari swaras (S R1 M1 P D1, and G3 only when descending) with the NIOS opening line', () => {
    const allowed = new Set([0, 1, 4, 5, 7, 8]);
    for (const line of Object.values(SRI_GANANATHA)) for (const s of parseSwaraLine(line)) if (s.semi != null) expect(allowed.has(((s.semi % 12) + 12) % 12)).toBe(true);
    expect(parseSwaraLine(SRI_GANANATHA.a).map((s) => s.semi)).toEqual([5, 7, 8, 12, 12, 13, 13, 12, 8, 7, 5, 7]);
    // Ga (4) appears only after a higher swara (descending), as in Malahari's avarohana.
    const b = parseSwaraLine(SRI_GANANATHA.b).map((s) => s.semi!);
    b.forEach((x, i) => { if (x === 4) expect(b[i - 1]).toBeGreaterThan(4); });
  });
  it('Hindustani path has four lessons whose exercises all resolve from Sa', () => {
    const h = LESSONS.filter((l) => l.pathway === 'hindustani');
    expect(h.map((l) => l.id)).toEqual(['h01', 'h02', 'h03', 'h04']);
    expect(PATHWAYS.some((p) => p.id === 'hindustani')).toBe(true);
    for (const l of h) for (const it of l.items) expect(resolveExercise(it.spec, profileWithHome(57), settings).targets.length).toBeGreaterThan(0);
  });
});
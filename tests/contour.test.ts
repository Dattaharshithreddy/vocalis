import { describe, expect, it } from 'vitest';
import { compareContours, CONTOUR_RATE, toContour, type Contour } from '../src/core/contour';
import { latencyFromOnsets } from '../src/audio/calibrate';
import { midiToHz } from '../src/audio/notes';
import type { Frame } from '../src/audio/track';

const SA = 50;
/** Build a contour directly: a function of time (s) -> cents above Sa. */
const make = (sec: number, f: (t: number) => number): Contour => ({ rate: CONTOUR_RATE, cents: Array.from({ length: Math.round(sec * CONTOUR_RATE) }, (_, i) => f(i / CONTOUR_RATE)) });
// Teacher: Sa held, then Ga (400c) with a kampita (±80c at 3 Hz), then Pa held.
const teacher = make(3, (t) => (t < 1 ? 0 : t < 2 ? 400 + 80 * Math.sin(2 * Math.PI * 3 * t) : 700));

describe('gamaka check (contour comparison)', () => {
  it('the same phrase sung a bit slower scores high with no issues', () => {
    const slower = make(3.6, (t) => { const u = t / 1.2; return u < 1 ? 0 : u < 2 ? 400 + 80 * Math.sin(2 * Math.PI * 3 * u) : 700; });
    const r = compareContours(teacher, slower)!;
    expect(r.score).toBeGreaterThan(70);
    expect(r.issues).toEqual([]);
  });
  it('a plain Ga where the teacher oscillates is reported as a missing gamaka', () => {
    const plain = make(3, (t) => (t < 1 ? 0 : t < 2 ? 400 : 700));
    const r = compareContours(teacher, plain)!;
    expect(r.issues.some((i) => /moves the pitch here/.test(i.text))).toBe(true);
  });
  it('a wrong note is reported as below/above the teacher and scores lower', () => {
    const wrong = make(3, (t) => (t < 1 ? 0 : t < 2 ? 400 + 80 * Math.sin(2 * Math.PI * 3 * t) : 500));
    const r = compareContours(teacher, wrong)!;
    const good = compareContours(teacher, teacher)!;
    expect(r.score).toBeLessThan(good.score - 10);
    expect(r.issues.some((i) => /below your teacher/.test(i.text))).toBe(true);
  });
  it('an octave-lower rendition is compared within the octave', () => {
    const low = make(3, (t) => teacher.cents[Math.min(teacher.cents.length - 1, Math.round(t * CONTOUR_RATE))] - 1200);
    const r = compareContours(teacher, low)!;
    expect(r.octaveShift).toBe(-1);
    expect(r.score).toBeGreaterThan(85);
  });
  it('builds a contour from a captured track, relative to Sa, trimming silence', () => {
    const frames: Frame[] = [];
    for (let i = 0; i < 200; i++) { const t = i / 100; const on = t > 0.5 && t < 1.5; frames.push({ t, hz: on ? midiToHz(SA + 7) : null, clarity: on ? 0.95 : 0, rms: 0.1, onsetRms: 0.1, peak: 0.2 }); }
    const c = toContour(frames, SA);
    expect(c.cents.length).toBeGreaterThan(20);
    expect(Math.abs(c.cents[5] - 700)).toBeLessThan(1);
  });
  it('returns null when there is too little to compare', () => {
    expect(compareContours(teacher, make(0.1, () => 0))).toBeNull();
  });
});

describe('audio delay calibration (pure part)', () => {
  it('takes the median delay of the clicks it heard', () => {
    const clicks = [0, 0.6, 1.2, 1.8, 2.4];
    const r = latencyFromOnsets(clicks, clicks.map((c, i) => c + 0.11 + (i % 2 ? 0.004 : -0.002)))!;
    expect(r.latencyMs).toBeGreaterThanOrEqual(108);
    expect(r.latencyMs).toBeLessThanOrEqual(114);
    expect(r.heard).toBe(5);
  });
  it('refuses to guess when most clicks were not heard', () => {
    expect(latencyFromOnsets([0, 0.6, 1.2, 1.8, 2.4], [0.12])).toBeNull();
  });
});

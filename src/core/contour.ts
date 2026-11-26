/**
 * Gamaka check: compare the SHAPE of a learner's phrase with a teacher's rendition of the same phrase.
 * Both are pitch contours in cents above Sa (numbers only, no audio). The two are aligned in time with dynamic
 * time warping, so singing a little faster or slower is fine; what is judged is the movement: oscillations
 * (kampita), slides (jaru) and where the voice rests. This judges similarity to YOUR teacher's version — it does
 * not contain rules for every raga.
 */
import { hzToMidi } from '../audio/notes';
import type { Frame } from '../audio/track';

export interface Contour { rate: number; cents: number[] } // evenly sampled; NaN = unvoiced
export const CONTOUR_RATE = 25; // samples per second

/** Resample a captured pitch track to an even contour in cents above Sa, trimming silence at both ends. */
export function toContour(frames: Frame[], saMidi: number, rate = CONTOUR_RATE): Contour {
  const voiced = frames.filter((f) => f.hz != null && f.clarity >= 0.8);
  if (voiced.length < 5) return { rate, cents: [] };
  const t0 = voiced[0].t, t1 = voiced[voiced.length - 1].t;
  const n = Math.max(1, Math.round((t1 - t0) * rate));
  const out: number[] = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const t = t0 + i / rate;
    while (j < frames.length - 1 && frames[j + 1].t <= t) j++;
    const near = frames.slice(Math.max(0, j - 1), j + 2).filter((f) => f.hz != null && f.clarity >= 0.8 && Math.abs(f.t - t) < 0.06);
    out.push(near.length ? (near.reduce((a, f) => a + hzToMidi(f.hz!), 0) / near.length - saMidi) * 100 : NaN);
  }
  return { rate, cents: out };
}

/**
 * Local oscillation size (±cents) around each sample, in a ~0.5 s window. Only back-and-forth movement counts:
 * the window must turn direction at least twice (by more than 15 cents each way), so a simple step or slide
 * from one swara to the next is not mistaken for a gamaka.
 */
export function wiggle(c: number[], rate = CONTOUR_RATE): number[] {
  const w = Math.max(3, Math.round(0.25 * rate));
  return c.map((_, i) => {
    const xs = c.slice(Math.max(0, i - w), i + w + 1).filter(Number.isFinite);
    if (xs.length < 5) return NaN;
    // Turning points with 15-cent hysteresis.
    let dir = 0, hi = xs[0], lo = xs[0];
    const ext: number[] = [];
    for (const x of xs.slice(1)) {
      if (dir === 0) {
        hi = Math.max(hi, x); lo = Math.min(lo, x);
        if (hi - x > 15) { ext.push(hi); dir = -1; lo = x; } else if (x - lo > 15) { ext.push(lo); dir = 1; hi = x; }
      } else if (dir === 1) {
        if (x > hi) hi = x; else if (hi - x > 15) { ext.push(hi); dir = -1; lo = x; }
      } else if (x < lo) lo = x; else if (x - lo > 15) { ext.push(lo); dir = 1; hi = x; }
    }
    if (ext.length < 3) return 0; // fewer than two reversals: a step or slide, not an oscillation
    const inner = ext.slice(1);
    return (Math.max(...inner) - Math.min(...inner)) / 2;
  });
}

export interface GamakaComparison {
  /** Average distance between the aligned contours, cents (after any octave shift). */
  meanCents: number;
  score: number; // 0..100
  octaveShift: number; // learner sang this many octaves away (scored within the octave)
  /** Places where the teacher's movement and the learner's clearly differ. */
  issues: { atSec: number; text: string }[];
  /** Aligned pairs for drawing (teacher, learner), downsampled. */
  path: [number, number][];
}

const voicedOnly = (c: number[]) => c.filter(Number.isFinite);
const lin = (x: number, best: number, worst: number) => 100 * Math.min(1, Math.max(0, 1 - (x - best) / (worst - best)));

export function compareContours(teacher: Contour, learner: Contour): GamakaComparison | null {
  const a = teacher.cents.filter(Number.isFinite), b0 = learner.cents.filter(Number.isFinite);
  if (a.length < 8 || b0.length < 8) return null;
  // Same phrase an octave away (e.g. teacher and student of different voices): compare within the octave.
  const medA = [...a].sort((x, y) => x - y)[a.length >> 1], medB = [...b0].sort((x, y) => x - y)[b0.length >> 1];
  const octaveShift = Math.round((medB - medA) / 1200);
  const b = b0.map((x) => x - 1200 * octaveShift);
  // DTW with a Sakoe-Chiba band.
  const n = a.length, m = b.length, band = Math.max(Math.abs(n - m) + 8, Math.round(Math.max(n, m) * 0.35));
  const INF = 1e12;
  const D: Float64Array[] = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF));
  D[0][0] = 0;
  for (let i = 1; i <= n; i++) {
    const jc = Math.round((i * m) / n);
    for (let j = Math.max(1, jc - band); j <= Math.min(m, jc + band); j++) {
      const cost = Math.min(300, Math.abs(a[i - 1] - b[j - 1]));
      D[i][j] = cost + Math.min(D[i - 1][j], D[i][j - 1], D[i - 1][j - 1]);
    }
  }
  if (!Number.isFinite(D[n][m]) || D[n][m] >= INF) return null;
  const path: [number, number][] = [];
  for (let i = n, j = m; i > 0 && j > 0;) {
    path.push([i - 1, j - 1]);
    const d = D[i - 1][j - 1], u = D[i - 1][j], l = D[i][j - 1];
    if (d <= u && d <= l) { i--; j--; } else if (u <= l) i--; else j--;
  }
  path.reverse();
  const dist = path.map(([i, j]) => Math.min(300, Math.abs(a[i] - b[j])));
  const meanCents = dist.reduce((s, x) => s + x, 0) / dist.length;
  // Movement comparison: oscillation size along the aligned path.
  const wa = wiggle(a, teacher.rate), wb = wiggle(b, learner.rate);
  const issues: { atSec: number; text: string }[] = [];
  let k = 0;
  // Compare each side's movement with the most movement the OTHER side shows nearby (±0.25 s), so small
  // misalignments at the edges of a gamaka are not reported as differences.
  const near = (w: number[], x: number, r: number) => Math.max(0, ...w.slice(Math.max(0, x - r), x + r + 1).filter(Number.isFinite));
  const rA = Math.round(0.25 * teacher.rate), rB = Math.round(0.25 * learner.rate);
  while (k < path.length) {
    const [i, j] = path[k];
    const ta = Math.min(wa[i] || 0, near(wa, i, 0)), tb = near(wb, j, rB);
    const tb0 = wb[j] || 0, ta0 = near(wa, i, rA);
    let kind: string | null = null;
    if (ta >= 35 && tb < ta * 0.45) kind = `Your teacher moves the pitch here (about ±${Math.round(ta)} cents); you held it flatter (±${Math.round(tb)}). Add the oscillation.`;
    else if (tb0 >= 35 && ta0 < tb0 * 0.45 && ta0 < 20) kind = `Your teacher holds this note steady; you moved it (±${Math.round(tb0)} cents). Keep it plain here.`;
    else if (dist[k] > 90) kind = `Here you were about ${Math.round(a[i] - b[j] > 0 ? a[i] - b[j] : b[j] - a[i])} cents ${b[j] < a[i] ? 'below' : 'above'} your teacher's line.`;
    if (kind) {
      issues.push({ atSec: i / teacher.rate, text: kind });
      // Skip ahead ~0.6 s so one problem is reported once.
      const until = i + Math.round(0.6 * teacher.rate);
      while (k < path.length && path[k][0] < until) k++;
      if (issues.length >= 6) break;
    } else k++;
  }
  const step = Math.max(1, Math.floor(path.length / 200));
  return {
    meanCents, score: Math.round(lin(meanCents, 15, 110)), octaveShift, issues,
    path: path.filter((_, x) => x % step === 0).map(([i, j]) => [a[i], b[j]]),
  };
}

export const contourSummary = (c: Contour) => {
  const v = voicedOnly(c.cents);
  return { seconds: c.cents.length / c.rate, voiced: v.length / Math.max(1, c.cents.length) };
};

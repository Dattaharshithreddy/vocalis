import { hzToMidi, midiToHz } from './notes';

/** One analysis frame captured from the microphone. */
export interface Frame {
  /** Seconds since capture start. */
  t: number;
  hz: number | null;
  clarity: number;
  /** RMS of the whole analysis window. */
  rms: number;
  /** RMS of the most recent ~10 ms, for sharper onset timing. */
  onsetRms: number;
  peak: number;
}

export const median = (xs: number[]): number => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
export const std = (xs: number[]): number => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) * (x - m), 0) / (xs.length - 1));
};
export const percentile = (xs: number[], p: number): number => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))));
  return s[i];
};

/** Estimate the background level from the quietest frames of a capture. */
export function estimateNoiseFloor(frames: Frame[]): number {
  if (frames.length < 5) return 0;
  return percentile(frames.map((f) => f.rms), 8);
}

export interface CleanOptions {
  minClarity?: number;
  noiseFloor?: number;
  /** Voiced runs shorter than this many frames are discarded as glitches. */
  minRun?: number;
}

/**
 * Post-process a raw pitch track:
 *  1. gate out frames that are too quiet or not periodic enough,
 *  2. repair isolated octave jumps (a classic pitch-detector failure) using neighbouring frames,
 *  3. drop very short voiced blips.
 * Returns a new array; unvoiced frames have hz = null.
 */
export function cleanTrack(frames: Frame[], opts: CleanOptions = {}): Frame[] {
  const minClarity = opts.minClarity ?? 0.75;
  const gate = Math.max(0.005, (opts.noiseFloor ?? 0) * 2);
  const minRun = opts.minRun ?? 3;
  const out: Frame[] = frames.map((f) =>
    f.hz != null && Number.isFinite(f.hz) && f.clarity >= minClarity && f.rms >= gate ? { ...f } : { ...f, hz: null },
  );

  // Octave-jump repair against the local median of nearby voiced frames.
  const midi = out.map((f) => (f.hz != null ? hzToMidi(f.hz) : NaN));
  const R = 7;
  for (let i = 0; i < out.length; i++) {
    if (Number.isNaN(midi[i])) continue;
    const near: number[] = [];
    for (let j = Math.max(0, i - R); j <= Math.min(out.length - 1, i + R); j++) {
      if (j !== i && !Number.isNaN(midi[j])) near.push(midi[j]);
    }
    if (near.length < 4) continue;
    const diff = midi[i] - median(near);
    if (Math.abs(diff - 12) < 1) out[i].hz = midiToHz(midi[i] - 12);
    else if (Math.abs(diff + 12) < 1) out[i].hz = midiToHz(midi[i] + 12);
  }

  // Remove tiny voiced runs.
  let i = 0;
  while (i < out.length) {
    if (out[i].hz == null) { i++; continue; }
    let j = i;
    while (j < out.length && out[j].hz != null) j++;
    if (j - i < minRun) for (let k = i; k < j; k++) out[k].hz = null;
    i = j;
  }
  return out;
}

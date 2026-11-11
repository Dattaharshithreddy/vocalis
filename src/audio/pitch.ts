/**
 * Monophonic pitch detection with the YIN algorithm
 * (de Cheveigné & Kawahara, 2002): difference function -> cumulative mean
 * normalised difference -> absolute threshold -> parabolic interpolation.
 *
 * Pure functions on sample buffers so they can be unit-tested with synthetic audio.
 * Loudness (RMS) is reported separately and never used as a pitch score.
 */
export interface PitchEstimate {
  /** Fundamental in Hz, or null when the frame is silent / aperiodic. */
  hz: number | null;
  /** 0..1, 1 = perfectly periodic (1 - CMNDF minimum). */
  clarity: number;
  rms: number;
}

export interface PitchOptions {
  minHz?: number;
  maxHz?: number;
  /** CMNDF threshold; lower = stricter. */
  threshold?: number;
  /** Frames quieter than this are treated as silence. */
  rmsFloor?: number;
}

export function rms(buf: Float32Array, from = 0): number {
  let s = 0;
  for (let i = from; i < buf.length; i++) s += buf[i] * buf[i];
  const n = buf.length - from;
  return n > 0 ? Math.sqrt(s / n) : 0;
}

export function peak(buf: Float32Array): number {
  let p = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > p) p = a;
  }
  return p;
}

let scratch = new Float32Array(0);

export function detectPitch(buf: Float32Array, sampleRate: number, opts: PitchOptions = {}): PitchEstimate {
  const minHz = opts.minHz ?? 60;
  const maxHz = opts.maxHz ?? 1200;
  const threshold = opts.threshold ?? 0.15;
  const level = rms(buf);
  if (!Number.isFinite(level) || level < (opts.rmsFloor ?? 0.003)) return { hz: null, clarity: 0, rms: level || 0 };

  const n = buf.length;
  const tauMax = Math.min(Math.floor(sampleRate / minHz), Math.floor(n / 2));
  const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
  if (tauMax <= tauMin + 2) return { hz: null, clarity: 0, rms: level };
  const w = n - tauMax; // integration window
  if (scratch.length < tauMax + 2) scratch = new Float32Array(tauMax + 2);
  const d = scratch;

  // Difference function + cumulative mean normalisation in one pass.
  // The search for the first dip under the threshold (walked down to its local minimum) happens
  // inside the same loop, so we can stop as soon as it is found instead of computing every lag.
  d[0] = 1;
  let running = 0;
  let tau = -1;
  for (let t = 1; t <= tauMax; t++) {
    let sum = 0;
    for (let j = 0; j < w; j++) {
      const diff = buf[j] - buf[j + t];
      sum += diff * diff;
    }
    running += sum;
    d[t] = running > 0 ? (sum * t) / running : 1;
    if (tau === -1) {
      if (t >= tauMin && d[t] < threshold) tau = t;
    } else if (d[t] < d[tau]) tau = t;
    else break; // d[tau + 1] is known and higher: tau is the local minimum
  }
  if (tau === -1) {
    // No confident dip: fall back to the global minimum, but only if it is reasonably periodic.
    let best = tauMin;
    for (let t = tauMin + 1; t <= tauMax; t++) if (d[t] < d[best]) best = t;
    if (d[best] > 0.35) return { hz: null, clarity: Math.max(0, 1 - d[best]), rms: level };
    tau = best;
  }
  // A minimum sitting on the search boundary is not a real period.
  if (tau <= tauMin || tau >= tauMax) return { hz: null, clarity: Math.max(0, 1 - d[tau]), rms: level };

  // Parabolic interpolation around the minimum for sub-sample precision.
  const s0 = d[tau - 1], s1 = d[tau], s2 = d[tau + 1];
  const denom = s0 - 2 * s1 + s2;
  const shift = denom !== 0 ? (s0 - s2) / (2 * denom) : 0;
  const period = tau + (Math.abs(shift) < 1 ? shift : 0);
  const hz = sampleRate / period;
  if (!Number.isFinite(hz) || hz < minHz || hz > maxHz) return { hz: null, clarity: 0, rms: level };
  return { hz, clarity: Math.min(1, Math.max(0, 1 - s1)), rms: level };
}

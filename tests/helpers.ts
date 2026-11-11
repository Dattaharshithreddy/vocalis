/** Synthetic audio for tests. Signals go through the real detector — nothing is mocked. */
import { detectPitch, peak, rms } from '../src/audio/pitch';
import type { Frame } from '../src/audio/track';
import { defaultSettings, emptyProfile } from '../src/core/store';
import type { Profile } from '../src/core/types';

export const SR = 48000;

/** Deterministic PRNG so noisy tests are repeatable. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** Tone whose frequency may vary over time; `harmonics` are amplitudes of partials 1..n. */
export function tone(freq: number | ((t: number) => number), seconds: number, opts: { amp?: number; harmonics?: number[]; sr?: number } = {}): Float32Array {
  const sr = opts.sr ?? SR, amp = opts.amp ?? 0.3, harm = opts.harmonics ?? [1, 0.5, 0.3, 0.15];
  const out = new Float32Array(Math.round(seconds * sr));
  const norm = harm.reduce((a, b) => a + Math.abs(b), 0);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const f = typeof freq === 'number' ? freq : freq(i / sr);
    phase += (2 * Math.PI * f) / sr;
    let v = 0;
    for (let k = 0; k < harm.length; k++) v += harm[k] * Math.sin((k + 1) * phase);
    out[i] = (amp * v) / norm;
  }
  return out;
}
export const silence = (seconds: number, sr = SR) => new Float32Array(Math.round(seconds * sr));
export function noise(seconds: number, amp: number, seed = 7, sr = SR): Float32Array {
  const r = rng(seed), out = new Float32Array(Math.round(seconds * sr));
  for (let i = 0; i < out.length; i++) out[i] = amp * (2 * r() - 1);
  return out;
}
export function concat(...parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
export function mix(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(Math.max(a.length, b.length));
  for (let i = 0; i < out.length; i++) out[i] = (a[i] ?? 0) + (b[i] ?? 0);
  return out;
}
/** Fade the edges of a burst so it behaves like a short sung syllable. */
export function burst(freq: number, seconds: number, amp = 0.4): Float32Array {
  const x = tone(freq, seconds, { amp });
  const edge = Math.round(0.008 * SR);
  for (let i = 0; i < edge; i++) { x[i] *= i / edge; x[x.length - 1 - i] *= i / edge; }
  return x;
}

/** Run the real detector over a signal the way the app does: ~60 frames/s, 2048-sample window. */
export function capture(signal: Float32Array, sr = SR, fps = 60, win = 2048): Frame[] {
  const frames: Frame[] = [];
  const hop = sr / fps;
  const tail = win - Math.round(sr * 0.012);
  for (let end = win; end <= signal.length; end += hop) {
    const e = Math.round(end);
    const buf = signal.subarray(e - win, e);
    const est = detectPitch(buf, sr);
    frames.push({ t: e / sr, hz: est.hz, clarity: est.clarity, rms: est.rms, onsetRms: rms(buf, tail), peak: peak(buf) });
  }
  return frames;
}

export const profileWithHome = (homeMidi = 57): Profile => ({ ...emptyProfile(), homeMidi, range: { lowMidi: homeMidi - 7, highMidi: homeMidi + 9, measuredAt: 1 } });
export const settings = defaultSettings();
export const cents = (hz: number, ref: number) => 1200 * Math.log2(hz / ref);

/**
 * Harder, more voice-like synthetic signals: vibrato, jitter/shimmer, breath noise, weak fundamentals,
 * quiet singing, background music and level changes. Everything goes through the real detector and
 * analysis. These are still synthetic — they bound the behaviour, they do not replace a real singer.
 */
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/audio/analysis';
import { detectPitch } from '../src/audio/pitch';
import { midiToHz } from '../src/audio/notes';
import { ex, resolveExercise, tonicNote } from '../src/core/exercises';
import { buildFeedback } from '../src/core/feedback';
import { capture, concat, mix, noise, profileWithHome, rng, settings, silence, SR, tone } from './helpers';

const profile = profileWithHome(57); // A3 = 220 Hz
const A3 = 220;
const match = resolveExercise(ex.match(0), profile, settings);
const sustain = resolveExercise(ex.sustain(3), profile, settings);

interface VoiceOpts {
  amp?: number;            // peak-ish level
  vibratoCents?: number;   // depth (± cents)
  vibratoHz?: number;      // rate
  jitterCents?: number;    // slow random pitch wander (± cents)
  shimmer?: number;        // random amplitude variation 0..1
  breath?: number;         // breath-noise level relative to amp
  harmonics?: number[];    // partial amplitudes; vowel-like by default
  seed?: number;
  attack?: number;         // seconds
}

/** A voice-like note: vowel-ish harmonics, vibrato, slow jitter, shimmer, breath noise, soft attack. */
function voice(hz: number, seconds: number, o: VoiceOpts = {}): Float32Array {
  const r = rng(o.seed ?? 11);
  const amp = o.amp ?? 0.3, vib = o.vibratoCents ?? 0, rate = o.vibratoHz ?? 5.5;
  const harm = o.harmonics ?? [1, 0.7, 0.55, 0.3, 0.22, 0.12, 0.08];
  const norm = harm.reduce((a, b) => a + b, 0);
  const n = Math.round(seconds * SR), out = new Float32Array(n);
  // Slow random walk for jitter (updated every 10 ms, smoothed).
  let jit = 0, jitTarget = 0, sh = 1, shTarget = 1, phase = 0;
  const attack = Math.round((o.attack ?? 0.06) * SR), release = Math.round(0.05 * SR);
  for (let i = 0; i < n; i++) {
    if (i % 480 === 0) {
      jitTarget = (o.jitterCents ?? 0) * (2 * r() - 1);
      shTarget = 1 - (o.shimmer ?? 0) * r();
    }
    jit += (jitTarget - jit) * 0.002;
    sh += (shTarget - sh) * 0.002;
    const t = i / SR;
    const cents = vib * Math.sin(2 * Math.PI * rate * t) + jit;
    phase += (2 * Math.PI * hz * Math.pow(2, cents / 1200)) / SR;
    let v = 0;
    for (let k = 0; k < harm.length; k++) v += harm[k] * Math.sin((k + 1) * phase);
    const env = Math.min(1, i / attack, (n - i) / release);
    out[i] = (amp * sh * env * v) / norm + (o.breath ? amp * o.breath * env * (2 * r() - 1) : 0);
  }
  return out;
}
const take = (...parts: Float32Array[]) => capture(concat(silence(0.5), ...parts, silence(0.4)));
const room = (sig: Float32Array, level = 0.002, seed = 3) => mix(sig, noise(sig.length / SR, level, seed));

describe('vibrato', () => {
  it('a classical-style vibrato (5.5 Hz, ±35 cents) is centred correctly and still passes note matching', () => {
    const a = analyze(match, take(room(voice(A3, 2.6, { vibratoCents: 35 }))));
    expect(a.reliable).toBe(true);
    expect(Math.abs(a.notes[0].medianCents)).toBeLessThan(8);
    expect(a.pass).toBe(true);
  });
  it('a wide vibrato (±60 cents) is still centred on the right note', () => {
    const a = analyze(match, take(voice(A3, 2.6, { vibratoCents: 60, vibratoHz: 6 })));
    expect(Math.abs(a.notes[0].medianCents)).toBeLessThan(12);
  });
  it('a regular vibrato is detected (rate and depth) and is not counted as wobble', () => {
    const straight = analyze(sustain, take(voice(A3, 3.3)));
    const vib = analyze(sustain, take(voice(A3, 3.3, { vibratoCents: 35 })));
    expect(straight.notes[0].vibrato ?? null).toBeNull();
    expect(vib.notes[0].vibrato).not.toBeNull();
    expect(vib.notes[0].vibrato!.rateHz).toBeGreaterThan(4.8);
    expect(vib.notes[0].vibrato!.rateHz).toBeLessThan(6.2);
    expect(vib.notes[0].vibrato!.depthCents).toBeGreaterThan(20);
    expect(vib.notes[0].vibrato!.depthCents).toBeLessThan(50);
    expect(vib.scores.stability!).toBeGreaterThan(straight.scores.stability! - 10);
    expect(vib.pass).toBe(true);
  });
  it('a slow irregular wobble is NOT mistaken for vibrato and still lowers steadiness', () => {
    const straight = analyze(sustain, take(voice(A3, 3.3)));
    const wobble = analyze(sustain, take(voice(A3, 3.3, { vibratoCents: 40, vibratoHz: 1.5 })));
    expect(wobble.notes[0].vibrato ?? null).toBeNull();
    expect(wobble.scores.stability!).toBeLessThan(straight.scores.stability! - 15);
  });
  it('vibrato centred off the note is still reported as off the note', () => {
    const a = analyze(match, take(voice(midiToHz(57.4), 2.6, { vibratoCents: 35 })));
    expect(a.notes[0].medianCents).toBeGreaterThan(30);
  });
});

describe('ornament-tolerant (gamaka) swara scoring', () => {
  // A held swara with a slow kampita-like oscillation (3 Hz, ±70 cents) around the correct position.
  const swaraHold = ex.swara('t-gamaka', 'Held Pa', [7], 4, 60, 3);
  const sing = () => take(silence(1.6), voice(midiToHz(tonicNote(profile)! + 7), 4.2, { vibratoCents: 70, vibratoHz: 3 }));
  it('off (default): the oscillation counts against tuning and steadiness', () => {
    const a = analyze(resolveExercise(swaraHold, profile, settings), sing());
    expect(a.notes[0].centreLine).toBe(false);
  });
  it('on: the swara is judged on the centre of the oscillation and scores clearly higher', () => {
    const plain = analyze(resolveExercise(swaraHold, profile, settings), sing());
    const tol = analyze(resolveExercise(swaraHold, profile, { ...settings, gamakaTolerant: true }), sing());
    expect(tol.notes[0].centreLine).toBe(true);
    expect(Math.abs(tol.notes[0].medianCents)).toBeLessThan(15);
    expect(tol.scores.overall).toBeGreaterThan(plain.scores.overall + 10);
  });
  it('on: a swara sung in the wrong place is still wrong', () => {
    const off = take(silence(1.6), voice(midiToHz(tonicNote(profile)! + 6), 4.2, { vibratoCents: 70, vibratoHz: 3 }));
    const a = analyze(resolveExercise(swaraHold, profile, { ...settings, gamakaTolerant: true }), off);
    expect(a.notes[0].medianCents).toBeLessThan(-70);
    expect(a.pass).toBe(false);
  });
});

describe('natural irregularities', () => {
  it('jitter, shimmer and a soft attack do not move the measured pitch', () => {
    const a = analyze(match, take(room(voice(midiToHz(57.2), 2.6, { jitterCents: 12, shimmer: 0.3, attack: 0.25 }))));
    expect(a.reliable).toBe(true);
    expect(a.notes[0].medianCents).toBeGreaterThan(12);
    expect(a.notes[0].medianCents).toBeLessThan(28);
  });
  it('a breathy voice (breath noise ~10 dB below the voice) is still measured within 10 cents', () => {
    const a = analyze(match, take(voice(A3, 2.6, { breath: 0.3 })));
    expect(a.reliable).toBe(true);
    expect(Math.abs(a.notes[0].medianCents)).toBeLessThan(10);
  });
});

describe('quiet singing', () => {
  it('a quiet note (about −36 dBFS) in a quiet room is measured accurately', () => {
    const a = analyze(match, take(room(voice(A3, 2.6, { amp: 0.016 }), 0.0008)));
    expect(a.reliable).toBe(true);
    expect(Math.abs(a.notes[0].medianCents)).toBeLessThan(8);
  });
  it('a note barely above the room noise is never reported with high confidence', () => {
    const a = analyze(match, take(room(voice(A3, 2.6, { amp: 0.006 }), 0.006, 9)));
    expect(a.quality.confidence).not.toBe('high');
  });
  it('a crescendo from very soft to loud keeps the same pitch score as a constant level', () => {
    const even = analyze(match, take(voice(A3, 2.6, { amp: 0.25 })));
    const cresc = voice(A3, 2.6, { amp: 0.6 });
    for (let i = 0; i < cresc.length; i++) cresc[i] *= 0.05 + 0.95 * (i / cresc.length);
    const c = analyze(match, take(cresc));
    expect(Math.abs((c.scores.pitch ?? 0) - (even.scores.pitch ?? 0))).toBeLessThan(5);
  });
});

describe('octave errors', () => {
  it('a low male voice (E2, 82 Hz) with a stronger 2nd and 3rd harmonic is not reported an octave up', () => {
    const buf = voice(82.41, 0.2, { harmonics: [0.35, 1, 0.9, 0.5, 0.3] });
    const est = detectPitch(buf.subarray(buf.length - 2048), SR);
    expect(Math.abs(1200 * Math.log2(est.hz! / 82.41))).toBeLessThan(15);
  });
  it('a high soprano note (A5, 880 Hz) is detected at the right octave', () => {
    const buf = voice(880, 0.2, { harmonics: [1, 0.4, 0.2] });
    const est = detectPitch(buf.subarray(buf.length - 2048), SR);
    expect(Math.abs(1200 * Math.log2(est.hz! / 880))).toBeLessThan(10);
  });
  it('a take with a weak fundamental (phone-microphone-like) is not reported an octave too high', () => {
    const a = analyze(match, take(voice(A3, 2.6, { harmonics: [0.25, 1, 0.8, 0.5, 0.3] })));
    expect(a.octaveShift ?? 0).toBe(0);
    expect(Math.abs(a.notes[0].medianCents)).toBeLessThan(10);
  });
});

describe('background music', () => {
  const chord = (seconds: number, level: number) =>
    mix(mix(tone(midiToHz(48), seconds, { amp: level }), tone(midiToHz(52), seconds, { amp: level })), tone(midiToHz(55), seconds, { amp: level }));

  it('soft accompaniment (each chord tone ~14 dB below the voice) does not move the measured pitch', () => {
    const a = analyze(match, take(mix(voice(A3, 2.6, { amp: 0.3 }), chord(2.6, 0.06))));
    expect(a.reliable).toBe(true);
    expect(Math.abs(a.notes[0].medianCents)).toBeLessThan(10);
  });
  it('accompaniment as loud as the voice is never turned into a confident pass on the wrong evidence', () => {
    // Music only (no voice) at a strong level, target A3: the chord does not contain A.
    const a = analyze(match, take(chord(2.6, 0.25)));
    expect(a.pass && a.quality.confidence === 'high').toBe(false);
  });
});

describe('honest feedback', () => {
  it('feedback never claims to have measured breath support, tone, resonance or tension', () => {
    const takes = [
      analyze(match, take(voice(A3, 2.6))),
      analyze(match, take(voice(midiToHz(56.4), 2.6, { vibratoCents: 30 }))),
      analyze(sustain, take(voice(A3, 1.4, { breath: 0.3 }))),
    ];
    for (const [i, a] of takes.entries()) {
      const fb = buildFeedback(i < 2 ? match : sustain, a);
      for (const p of fb.points.filter((x) => x.type === 'measured')) {
        expect(p.text).not.toMatch(/breath support|resonan|tone quality|tension|timbre/i);
      }
    }
  });
  it('an unreliable take is not scored and says why', () => {
    const a = analyze(match, take(noise(2.6, 0.15, 21)));
    expect(a.reliable).toBe(false);
    expect(a.scores.overall).toBe(0);
    expect(buildFeedback(match, a).headline).toMatch(/could not measure/i);
  });
});

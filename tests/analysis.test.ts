import { describe, expect, it } from 'vitest';
import { analyze } from '../src/audio/analysis';
import { midiToHz } from '../src/audio/notes';
import { ex, generateExercise, resolveExercise } from '../src/core/exercises';
import { buildFeedback } from '../src/core/feedback';
import { burst, capture, concat, mix, noise, profileWithHome, rng, settings, silence, tone } from './helpers';

const profile = profileWithHome(57); // home = A3 (220 Hz)
const A3 = 220;
const detune = (hz: number, c: number) => hz * Math.pow(2, c / 1200);
const take = (...parts: Float32Array[]) => capture(concat(silence(0.5), ...parts, silence(0.4)));

describe('single-note analysis', () => {
  const match = resolveExercise(ex.match(0), profile, settings);

  it('resolves the target from the measured home note', () => {
    expect(match.targets[0].label).toBe('A3');
    expect(match.timed).toBe(false);
  });
  it('an in-tune take passes with a small error', () => {
    const a = analyze(match, take(tone(A3, 2.5)));
    expect(a.reliable).toBe(true);
    expect(Math.abs(a.notes[0].medianCents)).toBeLessThan(6);
    expect(a.scores.overall).toBeGreaterThan(88);
    expect(a.pass).toBe(true);
  });
  it('measures a 40-cent flat take as about -40 cents and scores it lower', () => {
    const good = analyze(match, take(tone(A3, 2.5)));
    const flat = analyze(match, take(tone(detune(A3, -40), 2.5)));
    expect(flat.notes[0].medianCents).toBeGreaterThan(-46);
    expect(flat.notes[0].medianCents).toBeLessThan(-34);
    expect(flat.scores.overall).toBeLessThan(good.scores.overall);
    const fb = buildFeedback(match, flat);
    expect(fb.points.some((p) => p.type === 'measured' && /flat/.test(p.text) && /A3/.test(p.text))).toBe(true);
  });
  it('fails a take that is a whole tone off (G3 instead of A3) and says which note it was closer to', () => {
    const a = analyze(match, take(tone(midiToHz(55), 2.5)));
    expect(a.notes[0].medianCents).toBeLessThan(-190);
    expect(a.notes[0].medianCents).toBeGreaterThan(-210);
    expect(a.pass).toBe(false);
    expect(a.scores.overall).toBeLessThan(30);
    const fb = buildFeedback(match, a);
    expect(fb.points.some((p) => /closer to G3/.test(p.text))).toBe(true);
    expect(fb.focus).toBe('pitch');
  });
  it('recognises the right note sung an octave lower', () => {
    const a = analyze(match, take(tone(110, 2.5)));
    expect(a.octaveShift).toBe(-1);
    expect(Math.abs(a.notes[0].medianCents)).toBeLessThan(8);
    expect(a.pass).toBe(true);
  });
  it('loudness does not change the pitch score', () => {
    const quiet = analyze(match, take(tone(detune(A3, 20), 2.5, { amp: 0.05 })));
    const loud = analyze(match, take(tone(detune(A3, 20), 2.5, { amp: 0.8 })));
    expect(Math.abs((quiet.scores.pitch ?? 0) - (loud.scores.pitch ?? 0))).toBeLessThan(3);
  });
  it('reports a first-half / second-half correction', () => {
    const a = analyze(match, take(tone(detune(A3, -45), 1.3), tone(detune(A3, -5), 1.3)));
    expect(a.notes[0].firstHalfCents).toBeLessThan(-30);
    expect(Math.abs(a.notes[0].secondHalfCents)).toBeLessThan(15);
    expect(buildFeedback(match, a).points.some((p) => /moved closer/.test(p.text))).toBe(true);
  });
  it('silence is unreliable, never a pass, and explained', () => {
    const a = analyze(match, capture(silence(3)));
    expect(a.reliable).toBe(false);
    expect(a.pass).toBe(false);
    expect(a.scores.overall).toBe(0);
    expect(a.quality.notes.length).toBeGreaterThan(0);
    expect(buildFeedback(match, a).headline).toMatch(/could not measure/);
  });
  it('noise alone is unreliable', () => {
    const a = analyze(match, capture(noise(3, 0.2, 5)));
    expect(a.reliable).toBe(false);
    expect(a.pass).toBe(false);
  });
  it('a tone buried in loud noise is flagged rather than trusted blindly', () => {
    const sig = concat(noise(0.6, 0.12, 3), mix(tone(A3, 2.5, { amp: 0.12 }), noise(2.5, 0.12, 4)), noise(0.4, 0.12, 5));
    const a = analyze(match, capture(sig));
    expect(a.quality.confidence).not.toBe('high');
  });
  it('an empty capture does not throw', () => {
    const a = analyze(match, []);
    expect(a.reliable).toBe(false);
  });
});

describe('sustain analysis', () => {
  const sustain = resolveExercise(ex.sustain(3), profile, settings);
  it('a steady 3.2 s note meets the hold and stability goals', () => {
    const a = analyze(sustain, take(tone(A3, 3.2)));
    expect(a.summary.heldSec).toBeGreaterThan(2.9);
    expect(a.scores.duration).toBeGreaterThan(95);
    expect(a.scores.stability).toBeGreaterThan(90);
    expect(a.pass).toBe(true);
  });
  it('detects downward drift', () => {
    const a = analyze(sustain, take(tone((t) => detune(A3, -25 * t), 3.2)));
    expect(a.notes[0].driftCentsPerSec).toBeLessThan(-18);
    expect(a.notes[0].driftCentsPerSec).toBeGreaterThan(-32);
    expect(buildFeedback(sustain, a).points.some((p) => /slid downward/.test(p.text))).toBe(true);
  });
  it('a wobbly note scores lower on stability than a steady one', () => {
    const steady = analyze(sustain, take(tone(A3, 3.2)));
    const wobble = analyze(sustain, take(tone((t) => detune(A3, 45 * Math.sin(2 * Math.PI * 3 * t)), 3.2)));
    expect(wobble.notes[0].stabilityCents).toBeGreaterThan(25);
    expect(wobble.scores.stability!).toBeLessThan(steady.scores.stability! - 30);
  });
  it('a short hold is scored on duration', () => {
    const a = analyze(sustain, take(tone(A3, 1.2)));
    expect(a.scores.duration).toBeLessThan(50);
  });
});

describe('timed melody analysis', () => {
  const spec = generateExercise('transitions', 2, 0); // 0 2 4 2 0, two beats each at 66 bpm
  const exr = resolveExercise(spec, profile, settings);
  const sing = (offsetsCents: number[], delay = 0.1) =>
    capture(concat(silence(delay), ...exr.targets.map((n, i) => tone(detune(midiToHz(n.midi), offsetsCents[i] ?? 0), n.dur)), silence(0.5)));

  it('places the pattern inside the measured range', () => {
    expect(exr.timed).toBe(true);
    expect(exr.targets).toHaveLength(5);
    for (const n of exr.targets) { expect(n.midi).toBeGreaterThanOrEqual(50); expect(n.midi).toBeLessThanOrEqual(66); }
  });
  it('an accurate take passes and the constant delay is absorbed', () => {
    const a = analyze(exr, sing([0, 0, 0, 0, 0], 0.12));
    expect(a.pass).toBe(true);
    expect(a.scores.pitch).toBeGreaterThan(90);
    expect(a.scores.timing).toBeGreaterThan(80);
    expect(a.latencyMs).toBeGreaterThan(40);
    expect(a.latencyMs).toBeLessThan(220);
  });
  it('pinpoints the one flat note', () => {
    const a = analyze(exr, sing([0, 0, -70, 0, 0]));
    expect(a.notes[2].medianCents).toBeLessThan(-55);
    expect(Math.abs(a.notes[0].medianCents)).toBeLessThan(10);
    const fb = buildFeedback(exr, a);
    expect(fb.points.some((p) => /Furthest off/.test(p.text) && p.text.includes(exr.targets[2].label))).toBe(true);
  });
  it('singing one unchanging note fails the pattern', () => {
    const a = analyze(exr, capture(concat(silence(0.1), tone(midiToHz(exr.targets[0].midi), exr.totalSec), silence(0.5))));
    expect(a.pass).toBe(false);
  });
  it('reports notes that were not sung', () => {
    const parts = exr.targets.map((n, i) => (i >= 3 ? silence(n.dur) : tone(midiToHz(n.midi), n.dur)));
    const a = analyze(exr, capture(concat(silence(0.1), ...parts, silence(0.5))));
    expect(a.notes[3].frames).toBeLessThan(3);
    expect(a.notes[4].frames).toBeLessThan(3);
    expect(a.scores.pitch!).toBeLessThan(70);
  });
});

describe('rhythm analysis', () => {
  const exr = resolveExercise(generateExercise('rhythm', 2), profile, settings); // 8 beats at 72 bpm
  const clap = (jitter: (i: number) => number, delay = 0.09, skip: number[] = []) => {
    const total = Math.round((exr.totalSec + 1) * 48000);
    const sig = noise(total / 48000, 0.002, 9);
    exr.beatTimes.forEach((bt, i) => {
      if (skip.includes(i)) return;
      const b = burst(200, 0.12);
      sig.set(mixInto(sig.subarray(Math.round((bt + delay + jitter(i)) * 48000), Math.round((bt + delay + jitter(i)) * 48000) + b.length), b), Math.round((bt + delay + jitter(i)) * 48000));
    });
    return capture(sig);
  };
  const mixInto = (dst: Float32Array, src: Float32Array) => { const o = new Float32Array(dst.length); for (let i = 0; i < o.length; i++) o[i] = dst[i] + (src[i] ?? 0); return o; };

  it('even sounds with a constant delay score high — the delay is not penalised', () => {
    const a = analyze(exr, clap(() => 0, 0.14));
    expect(a.rhythm!.matched).toBe(8);
    expect(a.rhythm!.jitterMs).toBeLessThan(15);
    expect(a.rhythm!.meanOffsetMs).toBeGreaterThan(90);
    expect(a.pass).toBe(true);
  });
  it('uneven sounds score clearly lower', () => {
    const r = rng(42);
    const a = analyze(exr, clap(() => (r() - 0.5) * 0.3));
    expect(a.rhythm!.jitterMs).toBeGreaterThan(50);
    expect(a.scores.overall).toBeLessThan(60);
  });
  it('detects rushing', () => {
    const a = analyze(exr, clap((i) => -0.02 * i, 0.2));
    expect(a.rhythm!.trendMsPerBeat).toBeLessThan(-12);
    expect(buildFeedback(exr, a).points.some((p) => /rushing/.test(p.text))).toBe(true);
  });
  it('too few detected beats is unreliable', () => {
    const a = analyze(exr, clap(() => 0, 0.1, [1, 2, 3, 4, 5, 6]));
    expect(a.reliable).toBe(false);
    expect(a.pass).toBe(false);
  });
});

describe('range check and glide', () => {
  it('measures the span of a slide without assuming anything', () => {
    const exr = resolveExercise(ex.range(), profileWithHome(57), settings);
    const a = analyze(exr, take(tone(165, 1), tone((t) => 165 * Math.pow(2, t / 2.5), 2.5)));
    expect(a.range).toBeDefined();
    expect(a.range!.lowMidi).toBeGreaterThan(51.5); // E3 = 52
    expect(a.range!.lowMidi).toBeLessThan(53);
    expect(a.range!.highMidi).toBeGreaterThan(62);
    expect(a.range!.highMidi).toBeLessThan(64.2);
    expect(a.pass).toBe(true);
  });
  it('a glide that covers too little does not pass', () => {
    const exr = resolveExercise(ex.glide(5), profileWithHome(57), settings);
    const a = analyze(exr, take(tone((t) => 200 * Math.pow(2, t / 12 / 2), 2)));
    expect(a.pass).toBe(false);
  });
});

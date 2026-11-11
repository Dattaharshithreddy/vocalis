import { describe, expect, it } from 'vitest';
import { degreeToMidi, hzToMidi, midiToHz, noteName } from '../src/audio/notes';
import { detectPitch } from '../src/audio/pitch';
import { cleanTrack, type Frame } from '../src/audio/track';
import { cents, mix, noise, silence, tone } from './helpers';

const WIN = 2048;
const window = (sig: Float32Array) => sig.subarray(4096, 4096 + WIN);

describe('note maths', () => {
  it('converts between Hz, MIDI and names', () => {
    expect(hzToMidi(440)).toBeCloseTo(69);
    expect(midiToHz(57)).toBeCloseTo(220);
    expect(noteName(57)).toBe('A3');
    expect(noteName(60)).toBe('C4');
  });
  it('just-intonation Pa is a pure fifth (702 cents), equal-tempered Pa is 700', () => {
    expect((degreeToMidi(7, 60, 'just') - 60) * 100).toBeCloseTo(701.96, 1);
    expect((degreeToMidi(7, 60, 'equal') - 60) * 100).toBe(700);
    expect((degreeToMidi(12, 60, 'just') - 60) * 100).toBeCloseTo(1200, 5);
  });
});

describe('YIN pitch detection on synthetic tones', () => {
  const freqs = [82.41, 98, 110, 146.83, 196, 220, 261.63, 329.63, 440, 587.33, 783.99, 987.77];
  for (const sr of [44100, 48000]) {
    for (const f of freqs) {
      it(`pure sine ${f} Hz @ ${sr}`, () => {
        const est = detectPitch(window(tone(f, 0.3, { harmonics: [1], sr })), sr);
        expect(est.hz).not.toBeNull();
        expect(Math.abs(cents(est.hz!, f))).toBeLessThan(f > 700 ? 8 : 4);
        expect(est.clarity).toBeGreaterThan(0.9);
      });
    }
  }
  it('finds the fundamental of a voice-like harmonic tone', () => {
    for (const f of [110, 175, 233, 311, 466]) {
      const est = detectPitch(window(tone(f, 0.3, { harmonics: [1, 0.7, 0.5, 0.35, 0.25, 0.15, 0.1] })), 48000);
      expect(Math.abs(cents(est.hz!, f))).toBeLessThan(5);
    }
  });
  it('does not jump an octave up when the 2nd harmonic is stronger than the fundamental', () => {
    for (const f of [130.81, 220, 330]) {
      const est = detectPitch(window(tone(f, 0.3, { harmonics: [0.5, 1, 0.3] })), 48000);
      expect(Math.abs(cents(est.hz!, f))).toBeLessThan(10);
    }
  });
  it('does not drop an octave on a pure tone', () => {
    const est = detectPitch(window(tone(440, 0.3, { harmonics: [1] })), 48000);
    expect(Math.abs(cents(est.hz!, 440))).toBeLessThan(5);
  });
  it('returns no pitch for silence', () => {
    expect(detectPitch(window(silence(0.3)), 48000).hz).toBeNull();
  });
  it('returns no pitch (or very low clarity) for white noise', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const est = detectPitch(window(noise(0.3, 0.3, seed)), 48000);
      if (est.hz != null) expect(est.clarity).toBeLessThan(0.75); // cleanTrack gates these out
    }
  });
  it('still tracks a tone in moderate noise (about 14 dB SNR)', () => {
    const sig = mix(tone(220, 0.3, { amp: 0.3 }), noise(0.3, 0.05, 11));
    const est = detectPitch(window(sig), 48000);
    expect(est.hz).not.toBeNull();
    expect(Math.abs(cents(est.hz!, 220))).toBeLessThan(15);
  });
  it('pitch does not depend on loudness', () => {
    const quiet = detectPitch(window(tone(196, 0.3, { amp: 0.03 })), 48000);
    const loud = detectPitch(window(tone(196, 0.3, { amp: 0.9 })), 48000);
    expect(Math.abs(cents(quiet.hz!, loud.hz!))).toBeLessThan(1);
    expect(loud.rms).toBeGreaterThan(quiet.rms * 10);
  });
  it('survives invalid buffers', () => {
    const bad = new Float32Array(WIN).fill(NaN);
    expect(detectPitch(bad, 48000).hz).toBeNull();
    expect(detectPitch(new Float32Array(16), 48000).hz).toBeNull();
    const dc = new Float32Array(WIN).fill(0.5);
    expect(detectPitch(dc, 48000).hz).toBeNull();
  });
});

describe('track clean-up', () => {
  const mk = (hz: (number | null)[]): Frame[] => hz.map((h, i) => ({ t: i / 60, hz: h, clarity: 0.95, rms: 0.1, onsetRms: 0.1, peak: 0.2 }));
  it('repairs isolated octave errors in both directions', () => {
    const xs: (number | null)[] = Array(30).fill(220);
    xs[10] = 440; xs[20] = 110;
    const out = cleanTrack(mk(xs));
    expect(out[10].hz).toBeCloseTo(220);
    expect(out[20].hz).toBeCloseTo(220);
  });
  it('keeps a genuine octave leap that lasts', () => {
    const xs = [...Array(20).fill(220), ...Array(20).fill(440)];
    const out = cleanTrack(mk(xs));
    expect(out[35].hz).toBeCloseTo(440);
    expect(out[5].hz).toBeCloseTo(220);
  });
  it('drops short blips, low-clarity and quiet frames', () => {
    const xs: (number | null)[] = Array(30).fill(null);
    xs[5] = 300; xs[6] = 300;
    expect(cleanTrack(mk(xs)).every((f) => f.hz == null)).toBe(true);
    const lowClarity = mk(Array(20).fill(220)).map((f) => ({ ...f, clarity: 0.5 }));
    expect(cleanTrack(lowClarity).every((f) => f.hz == null)).toBe(true);
    const quiet = mk(Array(20).fill(220)).map((f) => ({ ...f, rms: 0.001 }));
    expect(cleanTrack(quiet).every((f) => f.hz == null)).toBe(true);
  });
});

/**
 * Note extraction with the real Basic Pitch model (CPU, in Node). Synthetic "songs": a voice-like melody alone,
 * and the same melody over a soft chord accompaniment. Slow-ish (the model runs on the CPU).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as tf from '@tensorflow/tfjs';
import { BP_RATE, detectNotes, extractMelody, guessBpm } from '../src/audio/transcribe';
import { draftReference } from '../src/core/songStudio';
import { midiToHz } from '../src/audio/notes';

function loadModel() {
  const json = JSON.parse(readFileSync('public/models/basic-pitch/model.json', 'utf8'));
  const bin = readFileSync('public/models/basic-pitch/group1-shard1of1.bin');
  const weightData = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
  return tf.loadGraphModel(tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData, format: json.format, generatedBy: json.generatedBy, convertedBy: json.convertedBy }));
}

/** Voice-like note: harmonics, gentle vibrato, soft attack/release. */
function render(notes: [number, number, number][], seconds: number, chord: number[] = []): Float32Array {
  const out = new Float32Array(Math.round(seconds * BP_RATE));
  for (const [midi, start, dur] of notes) {
    const hz = midiToHz(midi);
    let ph = 0;
    const s0 = Math.round(start * BP_RATE), n = Math.round(dur * BP_RATE);
    for (let i = 0; i < n && s0 + i < out.length; i++) {
      const t = i / BP_RATE;
      ph += (2 * Math.PI * hz * Math.pow(2, (12 * Math.sin(2 * Math.PI * 5.5 * t)) / 1200)) / BP_RATE;
      const env = Math.min(1, i / (0.04 * BP_RATE), (n - i) / (0.05 * BP_RATE));
      out[s0 + i] += 0.25 * env * (Math.sin(ph) + 0.6 * Math.sin(2 * ph) + 0.35 * Math.sin(3 * ph) + 0.2 * Math.sin(4 * ph)) / 2.15;
    }
  }
  for (const m of chord) { const hz = midiToHz(m); for (let i = 0; i < out.length; i++) out[i] += 0.035 * Math.sin((2 * Math.PI * hz * i) / BP_RATE); }
  return out;
}

// A3 C4 D4 E4 D4 C4 — 0.5 s each with small gaps (like "S G P D P G" style stepping).
const MELODY: [number, number, number][] = [[57, 0.2, 0.45], [60, 0.7, 0.45], [62, 1.2, 0.45], [64, 1.7, 0.45], [62, 2.2, 0.45], [60, 2.7, 0.7]];
const expected = MELODY.map((m) => m[0]);

describe('note extraction from audio (Basic Pitch)', () => {
  const model = loadModel();
  it('extracts a sung melody note for note', async () => {
    const notes = await detectNotes(render(MELODY, 3.8), undefined, model);
    const mel = extractMelody(notes);
    expect(mel.map((n) => n.midi)).toEqual(expected);
    expect(Math.abs(mel[0].start - 0.2)).toBeLessThan(0.12);
  }, 120_000);
  it('still finds the melody over a soft chord accompaniment', async () => {
    const notes = await detectNotes(render(MELODY, 3.8, [45, 52]), undefined, model);
    const mel = extractMelody(notes);
    expect(mel.map((n) => n.midi)).toEqual(expected);
  }, 120_000);
  it('turns the melody into an editable draft reference', async () => {
    const mel = extractMelody(await detectNotes(render(MELODY, 3.8), undefined, model));
    const bpm = guessBpm(mel);
    expect(bpm).toBeGreaterThanOrEqual(100);
    expect(bpm).toBeLessThanOrEqual(130);
    const ref = draftReference(mel, bpm, 'test draft')!;
    expect(ref.text.split(' ').filter((t) => /\d/.test(t))).toEqual(['A3', 'C4', 'D4', 'E4', 'D4', 'C4']);
  }, 120_000);
});

describe('octave check against the voice detector', () => {
  it('fixes an octave error on a lone voice, but leaves notes alone where accompaniment overlaps', async () => {
    const { refineOctaves } = await import('../src/audio/transcribe');
    const samples = render([[57, 0, 1]], 1.2); // a sung A3
    const wrong = [{ midi: 69, start: 0.05, dur: 0.9, amp: 0.8 }]; // model said A4
    expect((await refineOctaves(wrong, samples))[0].midi).toBe(57);
    const withAccomp = [{ startTimeSeconds: 0, durationSeconds: 1.2, pitchMidi: 45, amplitude: 0.5 }];
    expect((await refineOctaves(wrong, samples, withAccomp))[0].midi).toBe(69);
  });
});

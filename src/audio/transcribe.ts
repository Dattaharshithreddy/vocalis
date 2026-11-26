/**
 * Note extraction from recorded audio (a song file the learner has, or the song played aloud and captured by the
 * microphone). Uses Spotify's open-source Basic Pitch model (Apache-2.0) via TensorFlow.js, running entirely on
 * the device; nothing is uploaded. Basic Pitch finds all notes (polyphonic); `extractMelody` then picks the main
 * sung line. The result is always a DRAFT: dense accompaniment, chorus and fast gamakas cause mistakes.
 *
 * Vocalis never reads audio out of the YouTube player — only a file you provide or what the microphone hears.
 */
import type { NoteEventTime } from '@spotify/basic-pitch';

export const MODEL_URL = 'models/basic-pitch/model.json';
export const BP_RATE = 22050;

export interface MelodyNote { midi: number; start: number; dur: number; amp: number }

/** Decode any audio the browser understands (mp3, m4a, wav, ogg, webm…) to mono 22.05 kHz, optionally trimmed. */
export async function decodeToMono22k(data: ArrayBuffer, fromSec = 0, toSec?: number): Promise<Float32Array> {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const tmp = new AC();
  let buf: AudioBuffer;
  try { buf = await tmp.decodeAudioData(data.slice(0)); } finally { void tmp.close(); }
  const start = Math.max(0, Math.min(buf.duration, fromSec));
  const end = Math.max(start, Math.min(buf.duration, toSec ?? buf.duration));
  const len = Math.max(1, Math.ceil((end - start) * BP_RATE));
  const off = new OfflineAudioContext(1, len, BP_RATE);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination); // channels are mixed down to mono by the 1-channel destination
  src.start(0, start, end - start);
  const out = await off.startRendering();
  return out.getChannelData(0).slice();
}

/** Run Basic Pitch on mono 22.05 kHz audio and return all detected notes. */
export async function detectNotes(samples: Float32Array, onProgress?: (p: number) => void, modelOverride?: unknown): Promise<NoteEventTime[]> {
  const [{ BasicPitch, outputToNotesPoly, addPitchBendsToNoteEvents, noteFramesToTime }, tf] = await Promise.all([import('@spotify/basic-pitch'), import('@tensorflow/tfjs')]);
  const model = (modelOverride as Promise<never>) ?? tf.loadGraphModel(MODEL_URL);
  const bp = new BasicPitch(model as never);
  const frames: number[][] = [], onsets: number[][] = [], contours: number[][] = [];
  await bp.evaluateModel(samples, (f, o, c) => { frames.push(...f); onsets.push(...o); contours.push(...c); }, (p) => onProgress?.(p));
  // Thresholds from the Basic Pitch demo defaults; melodia trick on to favour a continuous main line.
  const notes = outputToNotesPoly(frames, onsets, 0.5, 0.3, 11, true, null, null, true);
  return noteFramesToTime(addPitchBendsToNoteEvents(contours, notes));
}

/**
 * Pick the main melody from polyphonic notes ("skyline by salience"): in each 20 ms slot, the strongest note in
 * the singing range wins, with a small preference for continuing the current note and for higher notes (melodies
 * usually sit above the accompaniment). Short fragments are dropped and neighbours on the same pitch merged.
 */
export function extractMelody(notes: NoteEventTime[], opts: { lowMidi?: number; highMidi?: number; minDur?: number } = {}): MelodyNote[] {
  const lo = opts.lowMidi ?? 45, hi = opts.highMidi ?? 84, minDur = opts.minDur ?? 0.12, slot = 0.02;
  const inRange = notes.filter((n) => n.pitchMidi >= lo && n.pitchMidi <= hi && n.durationSeconds >= 0.05);
  if (!inRange.length) return [];
  const clip = Math.max(...inRange.map((n) => n.startTimeSeconds + n.durationSeconds)) - Math.min(...inRange.map((n) => n.startTimeSeconds));
  // Drones and held pads (tanpura, strings) sound through most of the clip, often detected in several pieces:
  // a pitch that covers most of the clip in total is accompaniment, not melody.
  const cover = new Map<number, number>();
  for (const n of inRange) cover.set(n.pitchMidi, (cover.get(n.pitchMidi) ?? 0) + n.durationSeconds);
  const dronePitch = new Set([...cover].filter(([, s]) => s >= Math.max(2.5, 0.7 * clip)).map(([p]) => p));
  let cand = inRange.filter((n) => !dronePitch.has(n.pitchMidi) && n.durationSeconds < Math.max(3, 0.6 * clip));
  // If that leaves (almost) nothing, the long notes were the only thing sung: keep them.
  if (cand.length < 2) cand = inRange;
  if (!cand.length) return [];
  const end = Math.max(...cand.map((n) => n.startTimeSeconds + n.durationSeconds));
  const pick: (NoteEventTime | null)[] = [];
  let cur: NoteEventTime | null = null;
  for (let t = 0; t < end; t += slot) {
    let best: NoteEventTime | null = null, bestS = -Infinity;
    for (const n of cand) {
      if (t < n.startTimeSeconds || t >= n.startTimeSeconds + n.durationSeconds) continue;
      const s = n.amplitude + (n === cur ? 0.08 : 0) + (n.pitchMidi - lo) * 0.002;
      if (s > bestS) { bestS = s; best = n; }
    }
    pick.push(best); cur = best;
  }
  const segs: MelodyNote[] = [];
  pick.forEach((n, i) => {
    const t = i * slot;
    const last = segs[segs.length - 1];
    if (!n) return;
    if (last && last.midi === n.pitchMidi && t - (last.start + last.dur) <= slot * 1.5) { last.dur = t + slot - last.start; last.amp = Math.max(last.amp, n.amplitude); }
    else segs.push({ midi: n.pitchMidi, start: t, dur: slot, amp: n.amplitude });
  });
  const long = segs.filter((s) => s.dur >= minDur);
  // Bass and drone fragments sit far below the line: drop anything more than ~10 semitones under the
  // melody's centre (weighted by duration).
  const byPitch = [...long].sort((a, b) => a.midi - b.midi);
  const total = long.reduce((x, s) => x + s.dur, 0);
  let acc = 0, centre = byPitch[0]?.midi ?? 60;
  for (const s of byPitch) { acc += s.dur; if (acc >= total / 2) { centre = s.midi; break; } }
  const kept = long.filter((s) => s.midi >= centre - 10);
  // Merge same-pitch neighbours separated by a dropped fragment.
  const out: MelodyNote[] = [];
  for (const s of kept) {
    const p = out[out.length - 1];
    if (p && p.midi === s.midi && s.start - (p.start + p.dur) < 0.15) p.dur = s.start + s.dur - p.start;
    else out.push({ ...s });
  }
  return out;
}

/**
 * Octave check against Vocalis's own single-voice pitch detector (YIN). Note-detection models sometimes place a
 * sung note an octave too high or low; where YIN hears the same pitch class clearly in another octave, use YIN's.
 */
export async function refineOctaves(mel: MelodyNote[], samples: Float32Array, all: NoteEventTime[] = [], rate = BP_RATE): Promise<MelodyNote[]> {
  const { detectPitch } = await import('./pitch');
  const { hzToMidi } = await import('./notes');
  const win = 2048;
  // YIN follows one voice; with accompaniment sounding it can lock onto a bass or drone note. Only correct notes
  // where nothing else was detected at the same time.
  const overlapped = (n: MelodyNote) => all.some((o) => o.pitchMidi !== n.midi && o.startTimeSeconds < n.start + n.dur - 0.05 && o.startTimeSeconds + o.durationSeconds > n.start + 0.05);
  return mel.map((n) => {
    if (overlapped(n)) return n;
    const est: number[] = [];
    const a = Math.round((n.start + Math.min(0.08, n.dur * 0.2)) * rate), b = Math.round((n.start + n.dur) * rate) - win;
    for (let i = a; i <= b; i += 512) {
      const r = detectPitch(samples.subarray(i, i + win), rate);
      if (r.hz && r.clarity >= 0.85) est.push(hzToMidi(r.hz));
    }
    if (est.length < 3) return n;
    const med = est.sort((x, y) => x - y)[est.length >> 1];
    const diff = med - n.midi;
    const oct = Math.round(diff / 12);
    // Same note name (within ~70 cents of a whole number of octaves) but a different octave: trust YIN's octave.
    if (oct !== 0 && Math.abs(diff - 12 * oct) < 0.7) return { ...n, midi: n.midi + 12 * oct };
    return n;
  });
}

/** A sensible beat length for quantising the draft: the typical gap between note starts, as a tempo in bpm. */
export function guessBpm(m: MelodyNote[]): number {
  if (m.length < 3) return 80;
  const ioi = m.slice(1).map((n, i) => n.start - m[i].start).filter((x) => x > 0.15 && x < 1.5).sort((a, b) => a - b);
  if (!ioi.length) return 80;
  let bpm = 60 / ioi[ioi.length >> 1];
  while (bpm < 50) bpm *= 2;
  while (bpm > 140) bpm /= 2;
  return Math.round(bpm);
}

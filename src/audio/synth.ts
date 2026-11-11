/**
 * Reference audio: programmatically generated instrument tones and metronome clicks (Web Audio).
 * These are note references played by a synthesizer — NOT recordings of a human voice.
 */
import { midiToHz } from './notes';

let ctx: AudioContext | null = null;

/** One shared AudioContext for playback and microphone analysis. Call from a user gesture. */
export async function getAudioContext(): Promise<AudioContext> {
  if (!ctx || ctx.state === 'closed') {
    const AC: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) throw new Error('This browser does not support the Web Audio API.');
    ctx = new AC({ latencyHint: 'interactive' });
  }
  if (ctx.state === 'suspended') await ctx.resume();
  return ctx;
}

const live = new Set<AudioScheduledSourceNode>();

function track(node: AudioScheduledSourceNode) {
  live.add(node);
  node.onended = () => { live.delete(node); node.disconnect(); };
}

/** A soft, clear tone: triangle fundamental with a quiet octave partial, gentle attack and release. */
export function playTone(ac: AudioContext, midi: number, when: number, dur: number, gain = 0.22): void {
  const hz = midiToHz(midi);
  const env = ac.createGain();
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(6000, hz * 6);
  const attack = 0.03, release = Math.min(0.18, dur * 0.3);
  env.gain.setValueAtTime(0.0001, when);
  env.gain.exponentialRampToValueAtTime(gain, when + attack);
  env.gain.setValueAtTime(gain, Math.max(when + attack, when + dur - release));
  env.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  lp.connect(env).connect(ac.destination);
  for (const [mult, level, type] of [[1, 1, 'triangle'], [2, 0.18, 'sine']] as const) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.value = hz * mult;
    g.gain.value = level;
    osc.connect(g).connect(lp);
    osc.start(when);
    osc.stop(when + dur + 0.02);
    track(osc);
  }
}

/** A smooth slide between two pitches and back (siren demonstration). Returns the end time. */
export function playGlide(ac: AudioContext, fromMidi: number, toMidi: number, dur = 4): number {
  const when = ac.currentTime + 0.08;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(midiToHz(fromMidi), when);
  osc.frequency.exponentialRampToValueAtTime(midiToHz(toMidi), when + dur / 2);
  osc.frequency.exponentialRampToValueAtTime(midiToHz(fromMidi), when + dur);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.2, when + 0.05);
  g.gain.setValueAtTime(0.2, when + dur - 0.2);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(when);
  osc.stop(when + dur + 0.02);
  track(osc);
  return when + dur;
}

export function playClick(ac: AudioContext, when: number, accent = false): void {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = 'square';
  osc.frequency.value = accent ? 1600 : 1100;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(accent ? 0.25 : 0.16, when + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
  osc.connect(g).connect(ac.destination);
  osc.start(when);
  osc.stop(when + 0.06);
  track(osc);
}

export interface SeqNote { midi: number; start: number; dur: number }

/** Schedule a note sequence. Returns the context time at which it ends. */
export function playSequence(ac: AudioContext, notes: SeqNote[], opts: { at?: number; rate?: number; clicksAt?: number[] } = {}): number {
  const at = opts.at ?? ac.currentTime + 0.08;
  const rate = opts.rate ?? 1;
  let end = at;
  for (const n of notes) {
    const s = at + n.start / rate, d = n.dur / rate;
    playTone(ac, n.midi, s, Math.max(0.08, d * 0.95));
    end = Math.max(end, s + d);
  }
  (opts.clicksAt ?? []).forEach((t, i) => playClick(ac, at + t / rate, i === 0));
  return end;
}

export function stopAllAudio(): void {
  for (const n of live) { try { n.stop(); } catch { /* already stopped */ } }
  live.clear();
}

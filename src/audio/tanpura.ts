/**
 * Electronic tanpura (shruti drone), synthesised with Web Audio — no recordings.
 * Four strings plucked in the traditional order: first string (Pa, Ma or Ni, lower octave) – Sa – Sa – lower Sa.
 * Each pluck is a bright harmonic tone whose upper partials "bloom" a moment after the attack, a simple
 * imitation of the tanpura's jawari buzz. It is a practice drone, not a recording of a real instrument.
 */
import { midiToHz } from './notes';
import { getAudioContext } from './synth';

export type FirstString = 'pa' | 'ma' | 'ni';
export const FIRST_STRING: Record<FirstString, { semi: number; label: string }> = {
  pa: { semi: -5, label: 'Pa (most ragas)' },
  ma: { semi: -7, label: 'Ma (ragas without Pa, e.g. Hindolam)' },
  ni: { semi: -1, label: 'Ni (some ragas without Pa or Ma)' },
};

export interface TanpuraOptions {
  saMidi: number;
  first: FirstString;
  /** Seconds for one full cycle of four plucks. */
  cycleSec: number;
  /** 0..1 */
  volume: number;
  /** Fine tuning of Sa in cents (±50). */
  fineCents: number;
}

let wave: PeriodicWave | null = null;
let waveCtx: AudioContext | null = null;
function tanpuraWave(ac: AudioContext): PeriodicWave {
  if (wave && waveCtx === ac) return wave;
  // Rich spectrum with strong upper partials (jawari), slightly uneven like a real string.
  const n = 40;
  const re = new Float32Array(n), im = new Float32Array(n);
  for (let k = 1; k < n; k++) im[k] = (1 / Math.pow(k, 0.75)) * (k % 2 === 0 ? 0.85 : 1) * (k > 6 && k < 16 ? 1.25 : 1);
  wave = ac.createPeriodicWave(re, im, { disableNormalization: false });
  waveCtx = ac;
  return wave;
}

function pluck(ac: AudioContext, out: AudioNode, midi: number, when: number, dur: number, level: number) {
  const hz = midiToHz(midi);
  const osc = ac.createOscillator();
  osc.setPeriodicWave(tanpuraWave(ac));
  osc.frequency.setValueAtTime(hz, when);
  // Tiny pitch settle after the pluck.
  osc.frequency.setValueAtTime(hz * 1.002, when);
  osc.frequency.exponentialRampToValueAtTime(hz, when + 0.25);
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 2.5;
  // Jawari bloom: brightness opens after the attack, then slowly closes.
  lp.frequency.setValueAtTime(hz * 3, when);
  lp.frequency.exponentialRampToValueAtTime(Math.min(9000, hz * 14), when + 0.35);
  lp.frequency.exponentialRampToValueAtTime(hz * 4, when + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(level, when + 0.015);
  g.gain.exponentialRampToValueAtTime(level * 0.55, when + 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  osc.connect(lp).connect(g).connect(out);
  osc.start(when);
  osc.stop(when + dur + 0.05);
  osc.onended = () => { osc.disconnect(); lp.disconnect(); g.disconnect(); };
}

/** One running tanpura. Call start() from a user gesture. */
export class Tanpura {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | null = null;
  private next = 0;
  private step = 0;
  opts: TanpuraOptions;
  constructor(opts: TanpuraOptions) { this.opts = opts; }

  get running() { return this.timer != null; }

  async start() {
    if (this.running) return;
    this.ac = await getAudioContext();
    this.master = this.ac.createGain();
    this.master.gain.value = this.opts.volume * 0.5;
    this.master.connect(this.ac.destination);
    this.next = this.ac.currentTime + 0.1;
    this.step = 0;
    const tick = () => this.schedule();
    tick();
    this.timer = window.setInterval(tick, 100);
  }

  update(p: Partial<TanpuraOptions>) {
    this.opts = { ...this.opts, ...p };
    if (this.master && this.ac) this.master.gain.setTargetAtTime(this.opts.volume * 0.5, this.ac.currentTime, 0.05);
  }

  /** The four string pitches (MIDI, fractional for fine tuning). */
  strings(): number[] {
    const sa = this.opts.saMidi + this.opts.fineCents / 100;
    return [sa + FIRST_STRING[this.opts.first].semi, sa, sa, sa - 12];
  }

  private schedule() {
    const ac = this.ac, out = this.master;
    if (!ac || !out) return;
    const gap = this.opts.cycleSec / 4.6; // the 4th string is followed by a longer pause
    while (this.next < ac.currentTime + 0.4) {
      const s = this.strings()[this.step % 4];
      const ring = this.opts.cycleSec * 1.3;
      pluck(ac, out, s, this.next, ring, this.step % 4 === 3 ? 0.32 : 0.26);
      this.next += this.step % 4 === 3 ? gap * 1.6 : gap;
      this.step++;
    }
  }

  stop() {
    if (this.timer != null) window.clearInterval(this.timer);
    this.timer = null;
    if (this.master && this.ac) {
      const m = this.master;
      m.gain.setTargetAtTime(0.0001, this.ac.currentTime, 0.15);
      window.setTimeout(() => m.disconnect(), 900);
    }
    this.master = null;
  }
}

/** Adi tala (8 beats): laghu = clap + 3 finger counts, then two drutams = clap + wave. */
export const ADI_TALA: { action: 'clap' | 'finger' | 'wave'; label: string }[] = [
  { action: 'clap', label: 'Clap' }, { action: 'finger', label: 'Little finger' }, { action: 'finger', label: 'Ring finger' }, { action: 'finger', label: 'Middle finger' },
  { action: 'clap', label: 'Clap' }, { action: 'wave', label: 'Wave' }, { action: 'clap', label: 'Clap' }, { action: 'wave', label: 'Wave' },
];
export const RUPAKA_TALA: typeof ADI_TALA = [
  { action: 'clap', label: 'Clap' }, { action: 'wave', label: 'Wave' }, { action: 'clap', label: 'Clap' }, { action: 'finger', label: 'Little finger' }, { action: 'finger', label: 'Ring finger' }, { action: 'finger', label: 'Middle finger' },
];
export const TEENTAAL: typeof ADI_TALA = Array.from({ length: 16 }, (_, i) => ({
  action: i % 4 === 0 ? (i === 8 ? 'wave' : 'clap') : 'finger',
  label: i === 0 ? 'Sam (clap)' : i === 8 ? 'Khali (wave)' : i % 4 === 0 ? 'Clap' : `${(i % 4) + 1}`,
}));

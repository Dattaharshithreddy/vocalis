/** Plays the demonstrations used by concept lessons and ear training. Returns the end time. */
import type { DemoPlay } from '../core/concepts';
import { playClick, playGlide, playSequence, playTone } from './synth';

export function playDemo(ac: AudioContext, d: DemoPlay): number {
  const t0 = ac.currentTime + 0.08;
  const toSeq = (notes: [number | null, number][], bpm: number, at: number) => {
    const beat = 60 / bpm;
    let t = 0;
    const out: { midi: number; start: number; dur: number }[] = [];
    for (const [m, b] of notes) { if (m != null) out.push({ midi: m, start: t, dur: b * beat }); t += b * beat; }
    return out.length ? playSequence(ac, out, { at }) : at + t;
  };
  switch (d.type) {
    case 'seq': return toSeq(d.notes, d.bpm, t0);
    case 'chord': d.midi.forEach((m) => playTone(ac, m, t0, d.sec, 0.16)); return t0 + d.sec;
    case 'clicks': {
      const beat = 60 / d.bpm;
      let t = 0;
      d.beats.forEach((b, i) => { playClick(ac, t0 + t, i === 0); t += b * beat; });
      return t0 + t;
    }
    case 'glide': return playGlide(ac, d.from, d.to, d.sec);
    case 'loud': playTone(ac, d.midi, t0, 1.6, 0.035); playTone(ac, d.midi, t0 + 1.9, 1.6, 0.32); return t0 + 3.5;
    case 'drone': {
      playTone(ac, d.midi - 12, t0, d.sec, 0.09);
      playTone(ac, d.midi - 5, t0, d.sec, 0.05);
      return Math.max(t0 + d.sec, d.over ? toSeq(d.over, d.bpm ?? 70, t0 + 0.9) : 0);
    }
  }
}

/**
 * Ear-training games. Answered by tapping, so they need no microphone and score exactly.
 * Question generation is pure and seeded, so it can be unit-tested.
 */
import type { DemoPlay } from './concepts';

export interface EarQuestion { prompt: string; play: DemoPlay; options: string[]; answer: number; explain: string }
export interface EarGame {
  id: string; title: string; icon: string; stage: 'foundations' | 'beginner' | 'intermediate' | 'advanced';
  blurb: string; how: string; make: (rng: () => number, index: number) => EarQuestion;
}

export const ROUNDS = 10;
export const PASS_MARK = 8;
const pick = <T,>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
const between = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

export const INTERVAL_NAMES: Record<number, string> = {
  1: 'Minor 2nd', 2: 'Major 2nd', 3: 'Minor 3rd', 4: 'Major 3rd', 5: 'Perfect 4th', 7: 'Perfect 5th', 9: 'Major 6th', 12: 'Octave',
};
const two = (a: number, b: number): DemoPlay => ({ type: 'seq', bpm: 70, notes: [[a, 1.5], [null, 0.3], [b, 1.5]] });

export const EAR_GAMES: EarGame[] = [
  {
    id: 'higher-lower', title: 'Higher or lower?', icon: '↕', stage: 'foundations',
    blurb: 'Hear two notes. Was the second one higher or lower?',
    how: 'The gap starts large and gets smaller as you go, down to a single semitone.',
    make: (r, i) => {
      const gap = i < 3 ? between(r, 4, 7) : i < 7 ? between(r, 2, 3) : 1;
      const up = r() < 0.5;
      const a = between(r, 52, 66);
      return { prompt: 'Is the second note higher or lower than the first?', play: two(a, a + (up ? gap : -gap)), options: ['Higher', 'Lower'], answer: up ? 0 : 1,
        explain: `It went ${up ? 'up' : 'down'} by ${gap} semitone${gap > 1 ? 's' : ''}.` };
    },
  },
  {
    id: 'same-different', title: 'Same or different?', icon: '=', stage: 'foundations',
    blurb: 'Are the two notes exactly the same pitch? Trains the fine tuning you need to sing in tune.',
    how: 'Differences shrink from 80 cents to about 15 cents — less than a fifth of a semitone.',
    make: (r, i) => {
      const cents = Math.max(15, 80 - i * 7);
      const same = r() < 0.4;
      const a = between(r, 54, 66);
      const off = same ? 0 : (r() < 0.5 ? -1 : 1) * cents / 100;
      return { prompt: 'Are these two notes exactly the same pitch?', play: two(a, a + off), options: ['Same', 'Different'], answer: same ? 0 : 1,
        explain: same ? 'They were identical.' : `The second was ${Math.round(cents)} cents ${off > 0 ? 'higher' : 'lower'}.` };
    },
  },
  {
    id: 'step-leap', title: 'Step or leap?', icon: '⤴', stage: 'beginner',
    blurb: 'Did the melody move to a neighbouring note (step) or jump further (leap)?',
    how: 'Steps are 1–2 semitones; leaps are 3 or more.',
    make: (r) => {
      const step = r() < 0.5;
      const gap = step ? between(r, 1, 2) : between(r, 3, 7);
      const a = between(r, 55, 64);
      const up = r() < 0.5;
      return { prompt: 'Was that a step or a leap?', play: two(a, a + (up ? gap : -gap)), options: ['Step', 'Leap'], answer: step ? 0 : 1, explain: `${gap} semitone${gap > 1 ? 's' : ''} — a ${step ? 'step' : 'leap'}.` };
    },
  },
  {
    id: 'steady-beat', title: 'Steady or uneven beat?', icon: '♩', stage: 'beginner',
    blurb: 'Listen to eight clicks. Were they perfectly even?',
    how: 'Uneven patterns get subtler each round.',
    make: (r, i) => {
      const even = r() < 0.45;
      const beats = Array(8).fill(1) as number[];
      if (!even) {
        const k = between(r, 2, 5);
        const d = Math.max(0.12, 0.35 - i * 0.025);
        beats[k] += d; beats[k + 1] -= d;
      }
      return { prompt: 'Were the clicks perfectly even?', play: { type: 'clicks', beats, bpm: 100 }, options: ['Even', 'Uneven'], answer: even ? 0 : 1,
        explain: even ? 'All clicks were equally spaced.' : 'One click arrived late and the next one early.' };
    },
  },
  {
    id: 'intervals', title: 'Name the interval', icon: '⟷', stage: 'intermediate',
    blurb: 'Major 2nd, major 3rd, perfect 5th or octave?',
    how: 'Tip: Twinkle Twinkle starts with a 5th; Sa→Pa is a 5th; Sa→Sa\' is an octave.',
    make: (r) => {
      const set = [2, 4, 7, 12];
      const g = pick(r, set);
      const a = between(r, 52, 60);
      return { prompt: 'Which interval did you hear?', play: two(a, a + g), options: set.map((s) => INTERVAL_NAMES[s]), answer: set.indexOf(g), explain: `${INTERVAL_NAMES[g]} (${g} semitones).` };
    },
  },
  {
    id: 'swaras', title: 'Which swara?', icon: 'स', stage: 'intermediate',
    blurb: 'Hear Sa, then a second swara from Mohanam. Name it.',
    how: 'Sa Ri Ga Pa Dha. Pa feels stable and open; Dha is just above it.',
    make: (r) => {
      const sw: [string, number][] = [['Sa', 0], ['Ri', 2], ['Ga', 4], ['Pa', 7], ['Dha', 9]];
      const k = between(r, 1, 4);
      const sa = between(r, 52, 58);
      return { prompt: 'The first note is Sa. Which swara comes next?', play: { type: 'drone', midi: sa, sec: 4.2, bpm: 60, over: [[sa, 1.5], [null, 0.3], [sa + sw[k][1], 2]] },
        options: sw.slice(1).map((s) => s[0]), answer: k - 1, explain: `${sw[k][0]} is ${sw[k][1]} semitones above Sa.` };
    },
  },
  {
    id: 'ragas', title: 'Which raga?', icon: '◈', stage: 'advanced',
    blurb: 'Hear the arohana and avarohana from Sa. Is it Mohanam, Shankarabharanam, Kalyani or Hindolam?',
    how: 'Listen for what is missing or different: Mohanam has no Ma or Ni; Hindolam has no Ri or Pa; Kalyani’s Ma is higher than Shankarabharanam’s.',
    make: (r) => {
      const R: [string, number[]][] = [
        ['Mohanam', [0, 2, 4, 7, 9, 12]], ['Shankarabharanam', [0, 2, 4, 5, 7, 9, 11, 12]],
        ['Kalyani', [0, 2, 4, 6, 7, 9, 11, 12]], ['Hindolam', [0, 3, 5, 8, 10, 12]],
      ];
      const k = between(r, 0, R.length - 1);
      const sa = between(r, 50, 57);
      const up = R[k][1], down = [...up].reverse().slice(1);
      return { prompt: 'Which raga is this (arohana then avarohana from Sa)?', play: { type: 'drone', midi: sa, sec: (up.length + down.length) * 0.55 + 0.6, bpm: 110, over: [...up, ...down].map((s) => [sa + s, 1] as [number, number]) },
        options: R.map((x) => x[0]), answer: k, explain: `${R[k][0]}: ${up.map((s) => ['S', 'r', 'R', 'g', 'G', 'm', 'M', 'P', 'd', 'D', 'n', 'N'][s % 12]).join(' ')}'.` };
    },
  },
  {
    id: 'swaras-all', title: 'All seven swaras', icon: 'स', stage: 'advanced',
    blurb: 'Hear Sa, then any swara of Shankarabharanam (Ri to upper Sa). Name it.',
    how: 'Keep Sa ringing in your mind and sing up the scale silently to the new note.',
    make: (r) => {
      const sw: [string, number][] = [['Ri', 2], ['Ga', 4], ['Ma', 5], ['Pa', 7], ['Dha', 9], ['Ni', 11], ['Sa′', 12]];
      const k = between(r, 0, sw.length - 1);
      const sa = between(r, 50, 57);
      return { prompt: 'The first note is Sa. Which swara comes next?', play: { type: 'drone', midi: sa, sec: 4.2, bpm: 60, over: [[sa, 1.5], [null, 0.3], [sa + sw[k][1], 2]] },
        options: sw.map((s) => s[0]), answer: k, explain: `${sw[k][0]} is ${sw[k][1]} semitones above Sa.` };
    },
  },
  {
    id: 'intervals-all', title: 'All intervals', icon: '✦', stage: 'advanced',
    blurb: 'Every common interval from a minor 2nd to the octave, going up or down.',
    how: 'Eight choices. Sing the two notes quietly to yourself and count steps if unsure.',
    make: (r) => {
      const set = [1, 2, 3, 4, 5, 7, 9, 12];
      const g = pick(r, set);
      const up = r() < 0.6;
      const a = between(r, 55, 62);
      return { prompt: `Which interval? (it moves ${up ? 'up' : 'down'})`, play: two(a, a + (up ? g : -g)), options: set.map((s) => INTERVAL_NAMES[s]), answer: set.indexOf(g), explain: `${INTERVAL_NAMES[g]} (${g} semitones).` };
    },
  },
];

export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
export const makeRound = (game: EarGame, seed: number) => {
  const r = seeded(seed);
  return Array.from({ length: ROUNDS }, (_, i) => game.make(r, i));
};

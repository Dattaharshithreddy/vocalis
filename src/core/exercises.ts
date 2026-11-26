import { degreeToMidi, noteName, swaraLabel } from '../audio/notes';
import type { Exercise, ExerciseSpec, Profile, Settings, SkillId, Step, TargetNote } from './types';

const TOLERANCE_BY_LEVEL = [50, 50, 45, 40, 30, 25];
export const toleranceFor = (level: number) => TOLERANCE_BY_LEVEL[Math.min(5, Math.max(1, level))];

const seq = (semis: (number | null)[], beats: number | number[]): Step[] =>
  semis.map((semi, i) => ({ semi, beats: Array.isArray(beats) ? beats[i] : beats }));

// ---- Builders used by the curriculum, the adaptive engine and songs ------------------------------
export const ex = {
  range: (): ExerciseSpec => ({
    id: 'range-check', title: 'Find your comfortable notes', skill: 'pitch', kind: 'range', level: 1,
    instructions: 'Say “ahh” at your normal speaking pitch and hold it. Then slide gently a little lower, and gently a little higher — only as far as feels easy. No reaching, no pushing.',
    tip: 'This is not a test of how high or low you can go. Stop the moment a note feels effortful.',
  }),
  glide: (minSpan = 5, id = 'warm-glide'): ExerciseSpec => ({
    id, title: 'Gentle siren', skill: 'transitions', kind: 'glide', level: 1, minSpan,
    instructions: 'On a soft “oo” or a lip trill, slide slowly from a comfortable low note up to a comfortable higher note and back down, like a gentle siren.',
    tip: 'Keep it quiet and easy. Smoothness matters more than range.',
  }),
  match: (semi = 0, level = 1, id?: string): ExerciseSpec => ({
    id: id ?? `match-${semi}-L${level}`, title: semi === 0 ? 'Match your home note' : 'Match a note', skill: 'pitch', kind: 'pitch', level,
    steps: [{ semi, beats: 4 }], holdSec: 2,
    instructions: 'Listen to the reference note, hear it in your head, then sing it back on “ahh” for about two seconds.',
    tip: 'If you are unsure, hum quietly first and slide until your hum blends with the reference.',
  }),
  sustain: (holdSec: number, level = 1, skill: SkillId = 'stability', id?: string): ExerciseSpec => ({
    id: id ?? `${skill === 'breath' ? 'hold' : 'steady'}-${holdSec}s-L${level}`,
    title: skill === 'breath' ? `Hold a note for ${holdSec} seconds` : `Steady note, ${holdSec} seconds`,
    skill, kind: 'sustain', level, steps: [{ semi: 0, beats: 4 }], holdSec,
    instructions: skill === 'breath'
      ? `Take a relaxed, low breath and sing the note on “ahh” at a medium-soft volume for ${holdSec} seconds. Stop early if you run out of comfortable air.`
      : `Sing the note on “ahh” and keep the pitch line as flat and still as you can for ${holdSec} seconds.`,
    tip: 'Medium-soft volume is easiest to keep steady. Let the sound stay the same from start to finish.',
  }),
  pattern: (id: string, title: string, semis: (number | null)[], beats: number | number[], bpm: number, level = 1, skill: SkillId = 'transitions', extra: Partial<ExerciseSpec> = {}): ExerciseSpec => ({
    id, title, skill, kind: 'melody', level, steps: seq(semis, beats), bpm,
    instructions: 'Listen to the pattern first. After the four-click count-in, sing each note on “la” as the bar reaches it.',
    tip: 'Follow the moving line with your eyes; change notes exactly when it reaches the next bar.',
    ...extra,
  }),
  rhythm: (id: string, title: string, beats: number[], bpm: number, level = 1): ExerciseSpec => ({
    id, title, skill: 'rhythm', kind: 'rhythm', level, steps: seq(beats.map(() => 0), beats), bpm,
    instructions: 'After the four-click count-in, say a crisp “ta” exactly on each marker. Pitch does not matter here — only when each “ta” starts.',
    tip: 'Tap your foot or nod with the count-in and keep that motion going.',
  }),
  swara: (id: string, title: string, semis: (number | null)[], beats: number | number[], bpm: number, level = 1, extra: Partial<ExerciseSpec> = {}): ExerciseSpec => ({
    ...ex.pattern(id, title, semis, beats, bpm, level, 'melody', extra), anchor: 'tonic', swara: true,
    instructions: 'Listen first. After the count-in, sing the swara names (Sa, Ri, Ga…) as each bar arrives. Sa is your chosen tonic.',
  }),
};

// ---- Adaptive exercise generation: skill + level -> spec ----------------------------------------
const pick = <T,>(xs: T[], n: number): T => xs[((n % xs.length) + xs.length) % xs.length];

export function generateExercise(skill: SkillId, level: number, variant = 0): ExerciseSpec {
  const L = Math.min(5, Math.max(1, Math.round(level)));
  switch (skill) {
    case 'pitch': {
      const offs = [[0], [2, -2, 3], [4, -3, 5], [7, -5, -4], [7, -5, 5, 9]][L - 1];
      const semi = pick(offs, variant);
      return { ...ex.match(semi, L), tolerance: toleranceFor(L) };
    }
    case 'stability':
      return { ...ex.sustain([3, 5, 7, 9, 12][L - 1], L), tolerance: toleranceFor(L) };
    case 'breath':
      return { ...ex.sustain([4, 6, 8, 11, 14][L - 1], L, 'breath'), tolerance: 50 };
    case 'transitions': {
      const t = [
        [() => ex.pattern('step-up-back', 'One step up and back', [0, 2, 0], 2, 60, 1)],
        [() => ex.pattern('three-steps', 'Three steps up and down', [0, 2, 4, 2, 0], 2, 66, 2),
         () => ex.pattern('three-steps-down', 'Step down and return', [0, -1, -3, -1, 0], 2, 66, 2)],
        [() => ex.pattern('third-skip', 'Skip a third', [0, 4, 0, 4, 0], 2, 72, 3),
         () => ex.pattern('triad', 'Major triad', [0, 4, 7, 4, 0], 2, 72, 3)],
        [() => ex.pattern('arpeggio', 'Arpeggio to the octave', [0, 4, 7, 12, 7, 4, 0], 2, 88, 4),
         () => ex.pattern('fifth-leap', 'Leap of a fifth', [0, 7, 0, 7, 5, 4, 2, 0], 2, 88, 4)],
        [() => ex.pattern('full-scale', 'Major scale up and down', [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0], 1, 84, 5)],
      ][L - 1];
      return { ...pick(t, variant)(), tolerance: toleranceFor(L) };
    }
    case 'rhythm': {
      const r = [
        () => ex.rhythm('beat-4', 'Four steady beats', [1, 1, 1, 1], 60, 1),
        () => ex.rhythm('beat-8', 'Eight steady beats', [1, 1, 1, 1, 1, 1, 1, 1], 72, 2),
        () => ex.rhythm('long-short', 'Long and short', [2, 1, 1, 2, 1, 1], 80, 3),
        () => ex.rhythm('eighths', 'Quarter and eighth notes', [1, 0.5, 0.5, 1, 0.5, 0.5, 1, 1], 80, 4),
        () => ex.rhythm('syncopated', 'Off-beat pattern', [1.5, 0.5, 1, 1, 0.5, 0.5, 0.5, 1.5, 1], 92, 5),
      ][L - 1];
      return r();
    }
    case 'melody': {
      const m = [
        [() => ex.pattern('mel-steps-home', 'Three steps home', [0, 2, 4, 4, 2, 0], [1, 1, 2, 1, 1, 2], 72, 1, 'melody')],
        [() => ex.pattern('mel-hill', 'Little hill', [0, 4, 2, 5, 4, 2, 0], [1, 1, 1, 1, 2, 1, 1], 76, 2, 'melody')],
        [() => ex.pattern('mel-valley', 'Down the valley', [4, 2, 0, 2, 4, 7, 5, 4, 2, 0], [1, 1, 2, 1, 1, 2, 1, 1, 1, 3], 80, 3, 'melody')],
        [() => ex.pattern('mel-kite', 'Kite string', [0, 2, 4, 7, 9, 7, 4, 5, 2, 0], [1, 1, 1, 1, 2, 1, 1, 1, 1, 2], 88, 4, 'melody')],
        [() => ex.pattern('mel-lantern', 'Lantern song', [7, 9, 7, 4, 0, 2, 4, 5, 7, 12, 11, 9, 7], [1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 2], 96, 5, 'melody')],
      ][L - 1];
      return { ...pick(m, variant)(), tolerance: toleranceFor(L) };
    }
  }
}

// ---- Resolving a spec for one singer -------------------------------------------------------------
/** The note patterns are fitted around. Null until the singer has been measured. */
export function homeNote(profile: Profile): number | null {
  if (profile.homeMidi != null) return profile.homeMidi;
  if (profile.range) return Math.round((profile.range.lowMidi + profile.range.highMidi) / 2);
  return null;
}

/** A reasonable Sa: a few semitones above the lowest comfortable note (or the user's explicit choice). */
export function tonicNote(profile: Profile): number | null {
  if (profile.tonicMidi != null) return profile.tonicMidi;
  if (profile.range) return Math.round(profile.range.lowMidi + Math.max(1, (profile.range.highMidi - profile.range.lowMidi) * 0.2));
  return profile.homeMidi != null ? profile.homeMidi - 3 : null;
}

export function resolveExercise(spec: ExerciseSpec, profile: Profile, settings: Settings, tempo = 1): Exercise {
  const level = spec.level;
  const tolerance = spec.tolerance ?? toleranceFor(level);
  const tuning = spec.swara ? settings.tuning : 'equal';
  const bpm = (spec.bpm ?? 60) * tempo;
  const beatSec = 60 / bpm;
  const base: Exercise = { spec, targets: [], timed: false, totalSec: 8, beatSec, beatTimes: [], tolerance, baseMidi: null, tuning, ornamentTolerant: !!spec.swara && !!settings.gamakaTolerant, deviceLatencyMs: settings.latencyMs ?? null };
  if (spec.kind === 'range' || spec.kind === 'glide') return { ...base, totalSec: spec.kind === 'range' ? 9 : 10 };
  if (spec.kind === 'free') return { ...base, totalSec: Math.min(70, Math.max(3, spec.durationSec ?? 10)) };

  const steps = spec.steps ?? [{ semi: 0, beats: 4 }];
  const semis = steps.filter((s) => s.semi != null).map((s) => s.semi as number);
  const lo = Math.min(...semis), hi = Math.max(...semis);
  const home = homeNote(profile);
  let baseMidi: number | null = null;
  if (spec.kind === 'rhythm') baseMidi = home ?? 57; // pitch is irrelevant for rhythm; the note is only a visual marker
  else if (spec.anchor === 'absolute' && spec.absoluteMidi != null) baseMidi = spec.absoluteMidi;
  else if (spec.anchor === 'tonic') baseMidi = tonicNote(profile);
  else if (home != null) {
    // Start on the home note; the range clamp below moves wide patterns down (or up) only when needed.
    baseMidi = home;
    if (profile.range) {
      // Keep the whole pattern inside the measured comfortable range whenever it fits.
      const { lowMidi, highMidi } = profile.range;
      if (baseMidi + hi > highMidi) baseMidi -= Math.ceil(baseMidi + hi - highMidi);
      if (baseMidi + lo < lowMidi) baseMidi += Math.ceil(lowMidi - (baseMidi + lo));
    }
  }
  if (baseMidi == null) return base;
  baseMidi += spec.shift ?? 0;

  const label = (semi: number, midi: number) => (spec.swara ? swaraLabel(semi) : noteName(midi));
  if (spec.kind === 'pitch' || spec.kind === 'sustain') {
    const semi = steps[0].semi ?? 0;
    const midi = degreeToMidi(semi, baseMidi, tuning);
    const hold = spec.holdSec ?? 2;
    return { ...base, baseMidi, targets: [{ midi, start: 0, dur: hold, label: label(semi, midi) }], totalSec: hold + 7 };
  }
  const targets: TargetNote[] = [];
  const beatTimes: number[] = [];
  let t = 0;
  for (const s of steps) {
    const dur = s.beats * beatSec;
    if (s.semi != null) {
      const midi = degreeToMidi(s.semi, baseMidi, tuning);
      targets.push({ midi, start: t, dur, label: s.label ?? label(s.semi, midi) });
      beatTimes.push(t);
    }
    t += dur;
  }
  return { ...base, baseMidi, targets, beatTimes, timed: true, totalSec: t };
}

export function targetLabel(exr: Exercise): string {
  if (!exr.targets.length) return '—';
  if (exr.spec.kind === 'rhythm') return `${exr.beatTimes.length} beats at ${Math.round(60 / exr.beatSec)} bpm`;
  if (exr.targets.length === 1) return exr.targets[0].label;
  const labels = exr.targets.map((t) => t.label);
  return labels.length > 8 ? `${labels.slice(0, 8).join(' ')} …` : labels.join(' ');
}

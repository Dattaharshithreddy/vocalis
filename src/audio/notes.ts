/** Note / frequency maths. MIDI numbers may be fractional (used for just-intonation swaras). */
export const A4_HZ = 440;
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export const hzToMidi = (hz: number): number => 69 + 12 * Math.log2(hz / A4_HZ);
export const midiToHz = (midi: number): number => A4_HZ * Math.pow(2, (midi - 69) / 12);
export const centsBetween = (hz: number, targetHz: number): number => 1200 * Math.log2(hz / targetHz);

/** Name of the nearest equal-tempered note, e.g. 57 -> "A3". */
export function noteName(midi: number): string {
  const r = Math.round(midi);
  return NAMES[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1);
}
export function pitchClass(midi: number): string {
  const r = Math.round(midi);
  return NAMES[((r % 12) + 12) % 12];
}

// ---- Indian swaras -------------------------------------------------------
export type Tuning = 'equal' | 'just';

/** The 12 swarasthanas, one symbol each (lowercase = komal / lower variant, M = tivra / prati Ma). */
export const SWARA_SYMBOLS = ['S', 'r', 'R', 'g', 'G', 'm', 'M', 'P', 'd', 'D', 'n', 'N'] as const;
export const SWARA_NAMES = ['Sa', 'Ri₁', 'Ri₂', 'Ga₂', 'Ga₃', 'Ma₁', 'Ma₂', 'Pa', 'Dha₁', 'Dha₂', 'Ni₂', 'Ni₃'];
/** A common 5-limit just-intonation set relative to Sa. One reasonable choice, not the only one. */
export const JUST_RATIOS = [1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8];

/** Semitone offset from the base note (may be outside 0..11) -> fractional MIDI under the chosen tuning. */
export function degreeToMidi(semi: number, baseMidi: number, tuning: Tuning): number {
  if (tuning === 'equal') return baseMidi + semi;
  const oct = Math.floor(semi / 12);
  const deg = ((semi % 12) + 12) % 12;
  return baseMidi + 12 * oct + 12 * Math.log2(JUST_RATIOS[deg]);
}

export function swaraLabel(semi: number): string {
  const oct = Math.floor(semi / 12);
  const deg = ((semi % 12) + 12) % 12;
  return SWARA_SYMBOLS[deg] + (oct > 0 ? "'".repeat(oct) : oct < 0 ? '.'.repeat(-oct) : '');
}

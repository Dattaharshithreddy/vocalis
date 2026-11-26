/**
 * Song library and importers.
 * Built-in material is limited to original melodies written for Vocalis, public-domain tunes and
 * traditional teaching exercises. No commercial recordings or copyrighted lyrics are bundled.
 */
import { SWARA_SYMBOLS } from '../audio/notes';
import type { ExerciseSpec, Song, SongPhrase, Step } from './types';

/**
 * Swara notation: S r R g G m M P d D n N (lowercase = lower variant, M = higher Ma),
 * add ' for the upper octave and . for the lower octave, "-" extends the previous note by a beat,
 * "," is a one-beat rest, "|" is decoration. Each line is one phrase.
 */
export function parseSwaraLine(line: string): Step[] {
  const steps: Step[] = [];
  for (const tok of line.replace(/\|/g, ' ').trim().split(/\s+/).filter(Boolean)) {
    if (tok === '-') {
      if (!steps.length) throw new Error('A phrase cannot start with "-".');
      steps[steps.length - 1].beats += 1;
    } else if (tok === ',') steps.push({ semi: null, beats: 1 });
    else {
      const m = /^([SrRgGmMPdDnN])(['’]*)(\.*)$/.exec(tok);
      if (!m) throw new Error(`“${tok}” is not a swara. Use S r R g G m M P d D n N, with ' or . for octaves.`);
      const deg = SWARA_SYMBOLS.indexOf(m[1] as (typeof SWARA_SYMBOLS)[number]);
      steps.push({ semi: deg + 12 * m[2].length - 12 * m[3].length, beats: 1 });
    }
  }
  return steps;
}

export function parseSwaraText(text: string): SongPhrase[] {
  const phrases = text.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l, i) => ({ name: `Phrase ${i + 1}`, steps: parseSwaraLine(l) }));
  if (!phrases.length || phrases.every((p) => p.steps.every((s) => s.semi == null))) throw new Error('No swaras found.');
  return phrases;
}

const sw = (name: string, line: string, lyric?: string): SongPhrase => ({ name, steps: parseSwaraLine(line), lyric });
const ph = (name: string, semis: number[], beats: number | number[]): SongPhrase => ({
  name, steps: semis.map((semi, i) => ({ semi, beats: Array.isArray(beats) ? beats[i] : beats })),
});

export const BUILTIN_SONGS: Song[] = [
  {
    id: 'morning-steps', title: 'Morning Steps', origin: 'original', style: 'Simple folk-style tune', bpm: 80, swara: false,
    description: 'An original five-note melody written for Vocalis. A gentle first song with small steps and one easy leap.',
    phrases: [
      ph('Phrase 1', [0, 2, 4, 7, 4, 2], [1, 1, 1, 2, 1, 2]),
      ph('Phrase 2', [4, 7, 9, 7, 4, 2], [1, 1, 2, 1, 1, 2]),
      ph('Phrase 3', [9, 7, 4, 2, 4, 7], [1, 1, 1, 1, 2, 2]),
      ph('Phrase 4', [4, 2, 0, 2, 0], [1, 1, 2, 1, 3]),
    ],
  },
  {
    id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', origin: 'public-domain', style: 'Nursery tune (melody: “Ah! vous dirai-je, maman”, 18th century)', bpm: 88, swara: false,
    description: 'A public-domain melody everyone knows, which makes it easy to hear your own mistakes.',
    phrases: [
      ph('Line 1', [0, 0, 7, 7, 9, 9, 7], [1, 1, 1, 1, 1, 1, 2]),
      ph('Line 2', [5, 5, 4, 4, 2, 2, 0], [1, 1, 1, 1, 1, 1, 2]),
      ph('Line 3', [7, 7, 5, 5, 4, 4, 2], [1, 1, 1, 1, 1, 1, 2]),
      ph('Line 4', [7, 7, 5, 5, 4, 4, 2], [1, 1, 1, 1, 1, 1, 2]),
      ph('Line 5', [0, 0, 7, 7, 9, 9, 7], [1, 1, 1, 1, 1, 1, 2]),
      ph('Line 6', [5, 5, 4, 4, 2, 2, 0], [1, 1, 1, 1, 1, 1, 2]),
    ],
  },
  {
    id: 'ode-to-joy', title: 'Ode to Joy (theme)', origin: 'public-domain', style: 'Classical theme, Beethoven, 1824', bpm: 96, swara: false,
    description: 'A stepwise public-domain theme: good practice for even quarter notes and one dotted rhythm.',
    phrases: [
      ph('Phrase 1', [4, 4, 5, 7, 7, 5, 4, 2], 1),
      ph('Phrase 2', [0, 0, 2, 4, 4, 2, 2], [1, 1, 1, 1, 1.5, 0.5, 2]),
      ph('Phrase 3', [4, 4, 5, 7, 7, 5, 4, 2], 1),
      ph('Phrase 4', [0, 0, 2, 4, 2, 0, 0], [1, 1, 1, 1, 1.5, 0.5, 2]),
    ],
  },
  {
    id: 'sarali-1', title: 'Sarali Varisai 1', origin: 'traditional', style: 'Carnatic beginner exercise · Mayamalavagowla', bpm: 72, swara: true,
    description: 'The first traditional Carnatic exercise: the seven swaras ascending and descending from your Sa.',
    phrases: [sw('Arohana (up)', "S r G m | P d N S'"), sw('Avarohana (down)', "S' N d P | m G r S")],
  },
  {
    id: 'sarali-2', title: 'Sarali Varisai 2', origin: 'traditional', style: 'Carnatic beginner exercise · Mayamalavagowla', bpm: 72, swara: true,
    description: 'The second sarali varisai: a repeated two-note figure before each full run.',
    phrases: [sw('Line 1', 'S r S r | S r G m'), sw('Line 2', "S r G m | P d N S'"), sw('Line 3', "S' N S' N | S' N d P"), sw('Line 4', "S' N d P | m G r S")],
  },
  {
    id: 'janta-1', title: 'Janta Varisai 1', origin: 'traditional', style: 'Carnatic exercise · doubled swaras', bpm: 76, swara: true,
    description: 'Each swara sung twice. Give the second of each pair a gentle fresh pulse without leaving the pitch.',
    phrases: [sw('Line 1', 'S S r r | G G m m'), sw('Line 2', "P P d d | N N S' S'"), sw('Line 3', "S' S' N N | d d P P"), sw('Line 4', 'm m G G | r r S S')],
  },
  {
    id: 'sri-gananatha', title: 'Sri Gananatha (geetham)', origin: 'traditional', style: 'Pillari geetham · Purandara Dasa · Malahari, Rupaka tala', bpm: 66, swara: true,
    description: 'The first geetham Carnatic students learn. Swaras as printed in the NIOS Carnatic Music course (Module II). Sing the swaras, then the words on the same notes.',
    phrases: [
      sw('Sree Gananatha sindhuravarna', "m P d S' S' r' r' S' d P m P", 'Sree Gananatha sindhuravarna'),
      sw('Karunasagara karivadana', 'r m P d m P d P m G r S', 'Karunasagara karivadana'),
      sw('Lambodara lakumikara', 'S r m - G r S r G r S -', 'Lambodara lakumikara'),
      sw('Ambasuta amaravinuta', 'r m P d m P d P m G r S', 'Ambasuta amaravinuta'),
      sw('Lambodara lakumikara (again)', 'S r m - G r S r G r S -', 'Lambodara lakumikara'),
    ],
  },
  {
    id: 'alankar-1', title: 'Alankar in Bilawal', origin: 'traditional', style: 'Hindustani beginner pattern · Bilawal thaat', bpm: 80, swara: true,
    description: 'A classic three-note climbing pattern used in Hindustani training: S R G, R G m, G m P…',
    phrases: [sw('Climb 1', 'S R G , R G m ,'), sw('Climb 2', 'G m P , m P D ,'), sw('Climb 3', "P D N , D N S' ,"), sw('Descent', "S' N D , P m G , R S - ,")],
  },
  {
    id: 'vennela-paata', title: 'Vennela Paata (వెన్నెల పాట)', origin: 'original', style: 'Original Telugu-style melody · Mohanam', bpm: 84, swara: true,
    description: 'An original melody and original words written for Vocalis in Mohanam (S R G P D), a raga heard in many Telugu songs. Sing the swaras first, then the words if you like.',
    phrases: [
      sw('Pallavi 1', 'G G P - | D P G -', 'వెన్నెల వచ్చెనే'),
      sw('Pallavi 2', "R G P D | S' - D P", 'నింగిలో నవ్వెనే'),
      sw('Charanam 1', "D S' D P | G P G R", 'చల్లని గాలిలో పాట సాగెనే'),
      sw('Charanam 2', 'G R S R | G - R S', 'మనసే మురిసెనే'),
    ],
  },
];

export const ORIGIN_LABEL: Record<Song['origin'], string> = {
  original: 'Original for Vocalis', 'public-domain': 'Public domain', traditional: 'Traditional exercise', user: 'Imported by you',
};

export const songRange = (song: Song): { lo: number; hi: number } => {
  const semis = song.phrases.flatMap((p) => p.steps).filter((s) => s.semi != null).map((s) => s.semi as number);
  return { lo: Math.min(...semis), hi: Math.max(...semis) };
};

/** Build a practice spec for one phrase (index) or for the whole song (index = -1). */
export function songSpec(song: Song, index: number, shift: number): ExerciseSpec {
  const steps = index < 0 ? song.phrases.flatMap((p) => p.steps) : song.phrases[index].steps;
  return {
    id: `song:${song.id}:${index < 0 ? 'full' : index}`,
    title: index < 0 ? `${song.title} — full performance` : `${song.title} — ${song.phrases[index].name}`,
    skill: 'melody', kind: 'melody', level: 3, tolerance: 45, steps, bpm: song.bpm, shift,
    anchor: song.swara ? 'tonic' : 'home', swara: song.swara,
    instructions: index < 0
      ? 'Sing the whole song after the count-in, following the moving line through every phrase.'
      : `Listen to the phrase, then sing it after the count-in${song.swara ? ' using the swara names' : ' on “la”'}.`,
    tip: 'Use Slow until the phrase passes, then return to full tempo.',
  };
}

// ---- Minimal Standard MIDI File import (monophonic melody) -------------------------------------
export function parseMidi(data: ArrayBuffer, title: string): Song {
  const v = new DataView(data);
  const str = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (data.byteLength < 22 || str(0) !== 'MThd') throw new Error('This is not a standard MIDI file.');
  const ntrks = v.getUint16(10), division = v.getUint16(12);
  if (division & 0x8000) throw new Error('SMPTE-timed MIDI files are not supported.');
  let pos = 8 + v.getUint32(4);
  let bpm = 90;
  let best: { start: number; end: number; note: number }[] = [];
  for (let tr = 0; tr < ntrks && pos + 8 <= data.byteLength; tr++) {
    if (str(pos) !== 'MTrk') throw new Error('Corrupt MIDI track.');
    const end = pos + 8 + v.getUint32(pos + 4);
    let p = pos + 8, tick = 0, status = 0;
    const open = new Map<number, number>();
    const notes: { start: number; end: number; note: number }[] = [];
    const vlq = () => { let x = 0, b: number; do { b = v.getUint8(p++); x = (x << 7) | (b & 0x7f); } while (b & 0x80 && p < end); return x; };
    while (p < end) {
      tick += vlq();
      let b = v.getUint8(p);
      if (b & 0x80) { status = b; p++; } // otherwise running status
      const type = status & 0xf0, ch = status & 0x0f;
      if (status === 0xff) {
        const meta = v.getUint8(p++); const len = vlq();
        if (meta === 0x51 && len === 3 && tr === 0) bpm = Math.round(60000000 / ((v.getUint8(p) << 16) | (v.getUint8(p + 1) << 8) | v.getUint8(p + 2)));
        p += len;
      } else if (status === 0xf0 || status === 0xf7) { const len = vlq(); p += len; }
      else if (type === 0x90 || type === 0x80) {
        const note = v.getUint8(p++), vel = v.getUint8(p++);
        if (ch === 9) continue; // percussion
        if (type === 0x90 && vel > 0) open.set(note, tick);
        else if (open.has(note)) { notes.push({ start: open.get(note)!, end: tick, note }); open.delete(note); }
      } else if (type === 0xc0 || type === 0xd0) p += 1;
      else { b = 0; p += 2; }
    }
    if (notes.length > best.length) best = notes;
    pos = end;
  }
  if (best.length < 2) throw new Error('No melody notes were found in this MIDI file.');
  best.sort((a, b) => a.start - b.start || b.note - a.note);
  // Make it monophonic: keep the highest note of each onset, cut each note at the next onset.
  const mono = best.filter((n, i) => i === 0 || n.start !== best[i - 1].start);
  const q = (ticks: number) => Math.max(0.25, Math.round((ticks / division) * 4) / 4);
  const base = mono[0].note;
  const phrases: SongPhrase[] = [];
  let cur: Step[] = [];
  const flush = () => { if (cur.some((s) => s.semi != null)) phrases.push({ name: `Phrase ${phrases.length + 1}`, steps: cur }); cur = []; };
  mono.forEach((n, i) => {
    const next = mono[i + 1];
    const sounding = next ? Math.min(n.end, next.start) - n.start : n.end - n.start;
    cur.push({ semi: n.note - base, beats: q(Math.max(sounding, division / 4)) });
    const gapBeats = next ? (next.start - n.start - sounding) / division : 0;
    const beatsSoFar = cur.reduce((s, x) => s + x.beats, 0);
    if (gapBeats >= 1 || beatsSoFar >= 16 || cur.length >= 12) flush();
    else if (gapBeats >= 0.25) cur.push({ semi: null, beats: q(gapBeats * division) });
  });
  flush();
  return {
    id: 'user-' + Date.now().toString(36), title, origin: 'user', style: 'Imported MIDI melody', bpm: Math.min(160, Math.max(40, bpm)), swara: false,
    description: 'Imported from a MIDI file you provided. Only the melody notes and timing are used.', phrases: phrases.slice(0, 40),
  };
}

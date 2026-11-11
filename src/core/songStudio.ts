/**
 * Song Learning Studio logic: references, practice specs, recommendations and the
 * Telugu/English song teacher. Every coaching sentence is tagged with where it came from.
 */
import { degreeToMidi, noteName, swaraLabel } from '../audio/notes';
import { coachContext } from './stats';
import { parseMidi, parseSwaraText } from './songs';
import { parseNoteNames } from './youtube';
import type { AppState, AttemptRecord, ExerciseSpec, SectionReference, SkillId, Step, YtSection, YtSong } from './types';

// ───────────────────────────── References ─────────────────────────────
const dateStr = (ts: number) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function swaraReference(text: string, bpm: number, now = Date.now()): SectionReference {
  const steps = parseSwaraText(text).flatMap((p) => p.steps);
  return { source: 'swara', text: text.trim(), steps, bpm, provenance: `Swara notation you entered on ${dateStr(now)} (sung from your Sa)`, updatedAt: now };
}

export function notesReference(text: string, bpm: number, now = Date.now()): SectionReference {
  const ns = text.split(/\n+/).map((l) => l.trim()).filter(Boolean).flatMap((l) => parseNoteNames(l));
  const first = ns.find((n) => n.midi != null)!.midi!;
  const steps: Step[] = ns.map((n) => ({ semi: n.midi == null ? null : n.midi - first, beats: n.beats }));
  return { source: 'notes', text: text.trim(), steps, bpm, absoluteMidi: first, provenance: `Note names you entered on ${dateStr(now)}`, updatedAt: now };
}

export function midiReference(data: ArrayBuffer, fileName: string, now = Date.now()): SectionReference {
  const song = parseMidi(data, fileName);
  const steps = song.phrases.flatMap((p) => p.steps);
  // parseMidi gives semitones relative to the first note; recover the absolute pitch from the file.
  const first = firstMidiNote(data);
  const text = steps.filter((s) => s.semi != null).slice(0, 24).map((s) => noteName((first ?? 60) + (s.semi as number))).join(' ');
  return { source: 'midi', text: `${fileName}: ${text}${steps.length > 24 ? ' …' : ''}`, steps, bpm: song.bpm, absoluteMidi: first ?? 60, provenance: `MIDI file “${fileName}” you provided on ${dateStr(now)}`, updatedAt: now };
}

/** Pitch of the first note-on in a MIDI file (the melody track parser keeps only relative steps). */
function firstMidiNote(data: ArrayBuffer): number | null {
  const b = new Uint8Array(data);
  for (let i = 14; i + 2 < b.length; i++) if ((b[i] & 0xf0) === 0x90 && (b[i] & 0x0f) !== 9 && b[i + 2] > 0 && b[i + 1] < 128) return b[i + 1];
  return null;
}

export const referenceNotes = (ref: SectionReference, tonic: number | null, tuning: 'equal' | 'just' = 'equal'): { midi: number; beats: number; label: string }[] => {
  const base = ref.source === 'swara' ? tonic ?? 57 : ref.absoluteMidi ?? 60;
  return ref.steps.filter((s) => s.semi != null).map((s) => {
    const midi = ref.source === 'swara' ? degreeToMidi(s.semi as number, base, tuning) : base + (s.semi as number);
    return { midi, beats: s.beats, label: ref.source === 'swara' ? swaraLabel(s.semi as number) : noteName(midi) };
  });
};

// ───────────────────────────── Practice specs ─────────────────────────────
export interface PracticeOpts { singAlong: boolean; headphones: boolean; shift: number }

export function sectionSpec(song: YtSong, sec: YtSection, o: PracticeOpts): ExerciseSpec {
  const id = `yt:${song.id}:${sec.id}`;
  const bleedRisk = o.singAlong && !o.headphones;
  const ref = sec.reference;
  if (!ref || ref.source === 'none' || !ref.steps.some((s) => s.semi != null)) {
    return {
      id, title: `${song.title} — ${sec.label}`, skill: 'melody', kind: 'free', level: 3,
      durationSec: sec.end - sec.start + (o.singAlong ? 0.5 : 2), bleedRisk,
      instructions: o.singAlong
        ? 'Press Record: the video section plays and you sing along. Your voice is measured; the song’s audio is not.'
        : 'Listen to the section first. Then press Record and sing the line from memory.',
      tip: 'Without a reference melody, Vocalis measures your voice (notes held, steadiness, range) but cannot compare it with the song.',
    };
  }
  return {
    id, title: `${song.title} — ${sec.label}`, skill: 'melody', kind: 'melody', level: 3, tolerance: 45,
    steps: ref.steps, bpm: ref.bpm, shift: o.shift, bleedRisk,
    anchor: ref.source === 'swara' ? 'tonic' : 'absolute', absoluteMidi: ref.absoluteMidi, swara: ref.source === 'swara',
    referenceLabel: ref.provenance,
    instructions: 'After the count-in, sing the reference melody following the moving line. Your pitch and timing are compared note by note with the reference.',
    tip: 'Listen to the YouTube section for style and words, and to the reference for exact notes. Use Slow until it passes.',
  };
}

// ───────────────────────────── Progress & recommendations ─────────────────────────────
export const sectionAttempts = (s: AppState, songId: string, sectionId: string): AttemptRecord[] =>
  s.attempts.filter((a) => a.exerciseId === `yt:${songId}:${sectionId}`);

export interface Recommendation { text: string; href?: string; skill?: SkillId }
export function nextRecommendation(s: AppState, song: YtSong, sec: YtSection): Recommendation {
  const atts = sectionAttempts(s, song.id, sec.id);
  const last = atts[atts.length - 1];
  const idx = song.sections.findIndex((c) => c.id === sec.id);
  const nextSec = song.sections[idx + 1];
  if (!sec.reference) {
    if (!atts.length) return { text: 'Listen to the section two or three times, then record a take. To get note-by-note feedback, add the swaras or note names.' };
    return { text: 'Add the swaras or note names for this line (from a teacher, a songbook or your own ear) so Vocalis can compare your singing with the melody.' };
  }
  if (!last) return { text: 'Play the reference at Slow, then record your first take.' };
  if (!last.analysis.reliable) return { text: 'The last take could not be measured. Record again in a quieter place, closer to the microphone.' };
  const sc = last.analysis.scores;
  if (last.analysis.pass) {
    const passes = atts.filter((a) => a.analysis.pass).length;
    if (passes >= 2 && nextSec) return { text: `This line has passed ${passes} times. Move on to “${nextSec.label}”.` };
    if (passes >= 2) return { text: 'Every line you have saved is passing. Try singing two sections back to back, or add the next line of the song.' };
    return { text: 'Passed! Do it once more to make sure it is reliable, then move on.' };
  }
  if ((sc.pitch ?? 100) < 60) {
    const worst = [...last.analysis.notes].filter((n) => n.frames >= 3).sort((a, b) => Math.abs(b.medianCents) - Math.abs(a.medianCents))[0];
    return { text: `Pitch is the main issue${worst ? ` (furthest off: ${worst.label})` : ''}. Warm up with note matching, then practise this line at Slow.`, href: '#/studio', skill: 'pitch' };
  }
  if ((sc.timing ?? 100) < 60) return { text: 'Your notes are close; the timing needs work. Practise at Slow and change notes exactly as the line reaches each bar.', skill: 'rhythm' };
  return { text: 'Close to passing. Repeat at Slow, focusing on the notes marked furthest off.' };
}

// ───────────────────────────── Telugu transliteration ─────────────────────────────
const TE_VOWELS: Record<string, string> = { 'అ': 'a', 'ఆ': 'aa', 'ఇ': 'i', 'ఈ': 'ee', 'ఉ': 'u', 'ఊ': 'oo', 'ఋ': 'ru', 'ఎ': 'e', 'ఏ': 'ae', 'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'oo', 'ఔ': 'au' };
const TE_SIGNS: Record<string, string> = { 'ా': 'aa', 'ి': 'i', 'ీ': 'ee', 'ు': 'u', 'ూ': 'oo', 'ృ': 'ru', 'ె': 'e', 'ే': 'ae', 'ై': 'ai', 'ొ': 'o', 'ో': 'oo', 'ౌ': 'au' };
const TE_CONS: Record<string, string> = {
  'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'ఙ': 'ng', 'చ': 'ch', 'ఛ': 'chh', 'జ': 'j', 'ఝ': 'jh', 'ఞ': 'ny',
  'ట': 'T', 'ఠ': 'Th', 'డ': 'D', 'ఢ': 'Dh', 'ణ': 'N', 'త': 't', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n',
  'ప': 'p', 'ఫ': 'ph', 'బ': 'b', 'భ': 'bh', 'మ': 'm', 'య': 'y', 'ర': 'r', 'ఱ': 'R', 'ల': 'l', 'ళ': 'L', 'వ': 'v',
  'శ': 'sh', 'ష': 'Sh', 'స': 's', 'హ': 'h',
};
/** Simple Telugu → Latin transliteration (capitals mark retroflex sounds: T D N L). */
export function transliterateTelugu(text: string): string {
  let out = '';
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i], next = chars[i + 1];
    if (TE_CONS[c]) {
      out += TE_CONS[c];
      if (next === '్') { i++; continue; }        // virama: no inherent vowel
      if (next && TE_SIGNS[next]) { out += TE_SIGNS[next]; i++; continue; }
      out += 'a';
    } else if (TE_VOWELS[c]) out += TE_VOWELS[c];
    else if (c === 'ం') out += 'm';
    else if (c === 'ః') out += 'h';
    else if (c === 'ఁ') out += 'n';
    else out += c;
  }
  return out;
}
export const hasTelugu = (s: string) => /[ఀ-౿]/.test(s);

// ───────────────────────────── Song teacher ─────────────────────────────
export type Evidence = 'reference' | 'measured' | 'lyrics' | 'general' | 'estimate' | 'safety';
export interface TeacherBlock { kind: Evidence; text: string }
export interface TeacherReply { blocks: TeacherBlock[]; suggestSkill: SkillId | null }
export type Lang = 'en' | 'te';

export const EVIDENCE_LABEL: Record<Lang, Record<Evidence, string>> = {
  en: { reference: 'From your reference melody', measured: 'Measured from your voice', lyrics: 'From the words you entered', general: 'General teaching advice', estimate: 'Estimate — not verified', safety: 'Voice safety' },
  te: { reference: 'మీ రిఫరెన్స్ మెలోడీ నుండి', measured: 'మీ గొంతు కొలతల నుండి', lyrics: 'మీరు రాసిన పదాల నుండి', general: 'సాధారణ సంగీత సలహా', estimate: 'అంచనా — నిర్ధారించలేదు', safety: 'గొంతు భద్రత' },
};

export const SONG_QUESTIONS: { id: string; en: string; te: string }[] = [
  { id: 'line', en: 'Teach me this song line by line', te: 'ఈ పాటను వరుసగా నేర్పించండి' },
  { id: 'pallavi', en: 'How do I sing the pallavi?', te: 'పల్లవి ఎలా పాడాలి?' },
  { id: 'explain', en: 'Explain this phrase simply', te: 'ఈ పదబంధాన్ని సులభంగా వివరించండి' },
  { id: 'shape', en: 'Which notes rise and fall here?', te: 'ఇక్కడ ఏ స్వరాలు పైకి, కిందకి వెళ్తాయి?' },
  { id: 'high', en: 'How do I sing the high note without straining?', te: 'ఒత్తిడి లేకుండా హై నోట్ ఎలా పాడాలి?' },
  { id: 'rhythm', en: 'Explain the rhythm and where to breathe', te: 'లయ ఏమిటి, ఎక్కడ శ్వాస తీసుకోవాలి?' },
  { id: 'pronounce', en: 'Help me pronounce this phrase', te: 'ఈ పదాలు సరిగా ఉచ్చరించడానికి సహాయం చేయండి' },
  { id: 'easier', en: 'Suggest an easier exercise first', te: 'ముందుగా సులభమైన వ్యాయామం చెప్పండి' },
  { id: 'key', en: 'Can I sing this in a more comfortable key?', te: 'నాకు సౌకర్యంగా ఉండే శ్రుతిలో పాడవచ్చా?' },
];

const SAFETY_RE = /\b(pain|hurts?|sore|hoarse|strain(ed)?|bleed|lost my voice)\b|నొప్పి|గొంతు నొప్పి|బొంగురు/i;

export function classifySongQuestion(q: string): string {
  const t = q.toLowerCase();
  const exact = SONG_QUESTIONS.find((x) => x.en.toLowerCase() === t || x.te === q.trim());
  if (exact) return exact.id;
  if (SAFETY_RE.test(q)) return 'safety';
  if (/line by line|step by step|వరుస/.test(t)) return 'line';
  if (/pallavi|పల్లవి|chorus/.test(t)) return 'pallavi';
  if (/key|shruti|శ్రుతి|lower|comfortable|transpose/.test(t)) return 'key';
  if (/high note|top note|reach|హై|ఎత్తు/.test(t)) return 'high';
  if (/rise|fall|shape|go up|go down|పైకి|కిందకి/.test(t)) return 'shape';
  if (/rhythm|breath|breathe|tala|tempo|శ్వాస|లయ/.test(t)) return 'rhythm';
  if (/pronoun|pronunciation|word|diction|ఉచ్చార/.test(t)) return 'pronounce';
  if (/easier|simpler|exercise first|warm|సులభ/.test(t)) return 'easier';
  if (/explain|meaning|వివరించ/.test(t)) return 'explain';
  return 'general';
}

const T = (lang: Lang, en: string, te: string) => (lang === 'te' ? te : en);

/** Rule-based song teacher. Uses only the reference, the learner's measured takes, the words they typed and general advice. */
export function songTeacher(question: string, s: AppState, song: YtSong, sec: YtSection | null, lang: Lang): TeacherReply {
  const blocks: TeacherBlock[] = [];
  const add = (kind: Evidence, text: string) => blocks.push({ kind, text });
  const intent = classifySongQuestion(question);
  if (intent === 'safety') {
    add('safety', T(lang,
      'Please stop singing for now. Pain, strain or hoarseness means rest, not more practice. Sip water and rest your voice. If it lasts more than about two weeks, or the pain is sharp, see a doctor (ENT) or a qualified voice specialist. I cannot diagnose medical problems.',
      'దయచేసి ఇప్పుడు పాడటం ఆపండి. నొప్పి, ఒత్తిడి లేదా బొంగురు గొంతు అంటే విశ్రాంతి అవసరం. కొద్దిగా నీళ్లు తాగి గొంతుకు విశ్రాంతి ఇవ్వండి. రెండు వారాలకు మించి ఉంటే లేదా నొప్పి తీవ్రంగా ఉంటే ENT డాక్టర్‌ను లేదా అర్హత ఉన్న వాయిస్ నిపుణుడిని కలవండి. నేను వైద్య సమస్యలను నిర్ధారించలేను.'));
    return { blocks, suggestSkill: null };
  }
  const ref = sec?.reference ?? null;
  const tonic = s.profile.tonicMidi ?? s.profile.homeMidi ?? null;
  const notes = ref ? referenceNotes(ref, tonic, s.settings.tuning) : [];
  const atts = sec ? sectionAttempts(s, song.id, sec.id) : [];
  const last = [...atts].reverse().find((a) => a.analysis.reliable);
  const range = s.profile.range;
  const noRef = () => add('estimate', T(lang,
    'I do not have the melody for this line, so I will not guess its notes. Add the swaras (e.g. “S R G P”) or note names in the Reference melody box — from a teacher, a songbook, or by working them out by ear — or import a MIDI file you are allowed to use.',
    'ఈ లైన్ యొక్క స్వరాలు నా దగ్గర లేవు, కాబట్టి నేను ఊహించను. "రిఫరెన్స్ మెలోడీ" బాక్స్‌లో స్వరాలు (ఉదా. "S R G P") లేదా నోట్ పేర్లు నమోదు చేయండి — గురువు, పుస్తకం లేదా మీ చెవితో కనుగొని — లేదా మీకు అనుమతి ఉన్న MIDI ఫైల్‌ను దిగుమతి చేయండి.'));
  const measured = () => {
    if (!last) return;
    const a = last.analysis;
    if (a.kind === 'free' && a.range) add('measured', T(lang,
      `In your last take you sang between ${noteName(a.range.lowMidi)} and ${noteName(a.range.highMidi)}${a.summary.stabilityCents != null ? `, long notes steady within about ±${Math.round(a.summary.stabilityCents)} cents` : ''}.`,
      `మీ చివరి ప్రయత్నంలో మీరు ${noteName(a.range.lowMidi)} నుండి ${noteName(a.range.highMidi)} వరకు పాడారు${a.summary.stabilityCents != null ? `; దీర్ఘ స్వరాలు సుమారు ±${Math.round(a.summary.stabilityCents)} సెంట్లలో స్థిరంగా ఉన్నాయి` : ''}.`));
    if (a.kind === 'melody') {
      const off = a.notes.filter((n) => n.frames >= 3 && Math.abs(n.medianCents) > 45).map((n) => `${n.label} (${n.medianCents > 0 ? '+' : ''}${Math.round(n.medianCents)})`);
      add('measured', T(lang,
        `Your last take scored ${a.scores.overall}. ${off.length ? `Notes furthest off (cents): ${off.slice(0, 4).join(', ')}.` : 'Every note was within the band.'}`,
        `మీ చివరి ప్రయత్నం స్కోర్ ${a.scores.overall}. ${off.length ? `ఎక్కువ దూరంగా ఉన్న స్వరాలు (సెంట్లు): ${off.slice(0, 4).join(', ')}.` : 'అన్ని స్వరాలు సరిగ్గా ఉన్నాయి.'}`));
    }
  };

  switch (intent) {
    case 'line': {
      if (!song.sections.length) {
        add('general', T(lang, 'First split the song into lines: play the video, press “Set start” at the beginning of a line and “Set end” at its end, give it a label (e.g. Pallavi line 1), and save. Repeat for each line.',
          'ముందుగా పాటను లైన్లుగా విభజించండి: వీడియో ప్లే చేసి, లైన్ మొదట్లో "Set start", చివర్లో "Set end" నొక్కి, పేరు పెట్టి (ఉదా. పల్లవి లైన్ 1) సేవ్ చేయండి.'));
        break;
      }
      const lines = song.sections.map((c, i) => {
        const at = sectionAttempts(s, song.id, c.id);
        const passed = at.some((a) => a.analysis.pass);
        const status = !at.length ? T(lang, 'not practised', 'ఇంకా సాధన చేయలేదు') : c.reference ? (passed ? T(lang, 'passed', 'పాస్') : T(lang, `${at.length} takes, not passed yet`, `${at.length} ప్రయత్నాలు, ఇంకా పాస్ కాలేదు`)) : T(lang, `${at.length} takes (no reference)`, `${at.length} ప్రయత్నాలు (రిఫరెన్స్ లేదు)`);
        return `${i + 1}. ${c.label} — ${status}`;
      });
      add('lyrics', lines.join('\n'));
      const todo = song.sections.find((c) => !sectionAttempts(s, song.id, c.id).some((a) => a.analysis.pass));
      add('general', T(lang,
        `Method for each line: listen 3 times → hum it → sing it slowly → record → fix the worst note → move on. ${todo ? `Work on “${todo.label}” next.` : 'All lines have a passing take — now join two lines together.'}`,
        `ప్రతి లైన్‌కు పద్ధతి: 3 సార్లు వినండి → హమ్ చేయండి → నెమ్మదిగా పాడండి → రికార్డ్ చేయండి → తప్పు స్వరం సరిచేయండి → తదుపరి లైన్. ${todo ? `తర్వాత "${todo.label}" సాధన చేయండి.` : 'అన్ని లైన్లు పాస్ అయ్యాయి — ఇప్పుడు రెండు లైన్లు కలిపి పాడండి.'}`));
      break;
    }
    case 'pallavi': {
      const pal = song.sections.filter((c) => /pallavi|పల్లవి/i.test(c.label));
      add('general', T(lang,
        'The pallavi is the refrain — it returns after every charanam, so learn it first and best. Keep it steady and clear; it sets the song’s mood.',
        'పల్లవి పాటకు మూలం — ప్రతి చరణం తర్వాత మళ్లీ వస్తుంది, కాబట్టి దాన్ని ముందుగా బాగా నేర్చుకోండి. స్థిరంగా, స్పష్టంగా పాడండి.'));
      if (pal.length) add('lyrics', T(lang, `Your pallavi sections: ${pal.map((c) => c.label).join(', ')}.`, `మీ పల్లవి భాగాలు: ${pal.map((c) => c.label).join(', ')}.`));
      else add('general', T(lang, 'Label a section with “Pallavi” so I can track it.', 'ఒక భాగానికి "పల్లవి" అని పేరు పెట్టండి.'));
      break;
    }
    case 'shape': {
      if (!notes.length) { noRef(); break; }
      const moves: string[] = [];
      let biggest = { i: 0, d: 0 };
      for (let i = 1; i < notes.length; i++) {
        const d = Math.round(notes[i].midi - notes[i - 1].midi);
        moves.push(d > 0 ? '↑' : d < 0 ? '↓' : '→');
        if (Math.abs(d) > Math.abs(biggest.d)) biggest = { i, d };
      }
      const hi = notes.reduce((a, b) => (b.midi > a.midi ? b : a)), lo = notes.reduce((a, b) => (b.midi < a.midi ? b : a));
      add('reference', T(lang,
        `Melody: ${notes.map((n) => n.label).join(' ')}\nShape: ${moves.join(' ')}\nHighest: ${hi.label}, lowest: ${lo.label}. ${biggest.d ? `Biggest jump: ${notes[biggest.i - 1].label} → ${notes[biggest.i].label} (${Math.abs(biggest.d)} semitones ${biggest.d > 0 ? 'up' : 'down'}).` : ''}`,
        `మెలోడీ: ${notes.map((n) => n.label).join(' ')}\nఆకారం: ${moves.join(' ')}\nఅత్యధికం: ${hi.label}, అత్యల్పం: ${lo.label}. ${biggest.d ? `పెద్ద జంప్: ${notes[biggest.i - 1].label} → ${notes[biggest.i].label} (${Math.abs(biggest.d)} సెమిటోన్లు ${biggest.d > 0 ? 'పైకి' : 'కిందకి'}).` : ''}`));
      add('general', T(lang, 'Trace the shape with your hand while humming: up for ↑, down for ↓. Hear the big jump in your head before you sing it.', 'హమ్ చేస్తూ చేతితో ఆకారం గీయండి: ↑ కి పైకి, ↓ కి కిందకి. పెద్ద జంప్‌ను పాడే ముందు మనసులో వినండి.'));
      measured();
      break;
    }
    case 'high': {
      if (notes.length) {
        const hi = notes.reduce((a, b) => (b.midi > a.midi ? b : a));
        const hiAbs = noteName(hi.midi);
        add('reference', T(lang, `The highest note in your reference is ${hi.label}${ref?.source === 'swara' ? ` (${hiAbs} from your Sa)` : ''}.`, `మీ రిఫరెన్స్‌లో అత్యధిక స్వరం ${hi.label}${ref?.source === 'swara' ? ` (మీ సా నుండి ${hiAbs})` : ''}.`));
        if (range) {
          const over = Math.ceil(hi.midi - range.highMidi);
          add('measured', over > 0
            ? T(lang, `That is ${over} semitone${over > 1 ? 's' : ''} above the top of your measured comfortable range (${noteName(range.highMidi)}). Lower the key by ${over} with the Key − button rather than reaching.`, `ఇది మీ సౌకర్యవంతమైన పరిధి పైభాగం (${noteName(range.highMidi)}) కంటే ${over} సెమిటోన్లు ఎక్కువ. ఒత్తిడి చేయకుండా Key − బటన్‌తో ${over} తగ్గించండి.`)
            : T(lang, `That is inside your measured comfortable range (top ${noteName(range.highMidi)}).`, `ఇది మీ సౌకర్యవంతమైన పరిధిలోనే ఉంది (పై హద్దు ${noteName(range.highMidi)}).`));
        }
      } else noRef();
      add('general', T(lang,
        'For high notes: keep the volume moderate (do not push louder to go higher), keep your chin level, open the vowel slightly towards “ah”, and think of the note as continuing forward rather than reaching up. Practise the jump slowly on “oo” first. If it strains, stop and lower the key.',
        'హై నోట్స్ కోసం: శబ్దం మధ్యస్థంగా ఉంచండి (ఎత్తుకు వెళ్లడానికి గట్టిగా అరవకండి), గడ్డం సమంగా ఉంచండి, అచ్చును కొంచెం "ఆ" వైపు తెరవండి. ముందుగా "ఊ" తో నెమ్మదిగా సాధన చేయండి. ఒత్తిడి అనిపిస్తే ఆపి శ్రుతి తగ్గించండి.'));
      break;
    }
    case 'rhythm': {
      if (sec) add('lyrics', T(lang, `This section lasts ${(sec.end - sec.start).toFixed(1)} seconds in the video.`, `ఈ భాగం వీడియోలో ${(sec.end - sec.start).toFixed(1)} సెకన్లు ఉంటుంది.`));
      if (ref && notes.length) {
        const beat = 60 / ref.bpm;
        const total = ref.steps.reduce((a, b) => a + b.beats, 0);
        const rests = ref.steps.map((st, i) => (st.semi == null ? i : -1)).filter((i) => i >= 0);
        const longest = ref.steps.reduce((a, b, i) => (b.semi != null && b.beats > ref.steps[a].beats ? i : a), 0);
        add('reference', T(lang,
          `At ${ref.bpm} bpm the reference is ${total} beats (${(total * beat).toFixed(1)} s). ${rests.length ? `It has ${rests.length} rest${rests.length > 1 ? 's' : ''} — natural places to breathe.` : 'It has no rests, so take a full breath before it starts.'} The longest note is note ${longest + 1} (${ref.steps[longest].beats} beats) — keep air for it.`,
          `${ref.bpm} bpm వద్ద రిఫరెన్స్ ${total} బీట్లు (${(total * beat).toFixed(1)} సె). ${rests.length ? `ఇందులో ${rests.length} విరామాలు ఉన్నాయి — అక్కడ శ్వాస తీసుకోండి.` : 'విరామాలు లేవు, కాబట్టి మొదలు పెట్టే ముందు పూర్తిగా శ్వాస తీసుకోండి.'} పొడవైన స్వరం ${longest + 1}వది (${ref.steps[longest].beats} బీట్లు) — దానికి గాలి ఉంచుకోండి.`));
      } else noRef();
      add('general', T(lang,
        'Clap or tap the beat while the video plays. Breathe at the end of a phrase or at a comma in the words, never in the middle of a word. Most Telugu film songs use a steady 4- or 8-beat cycle (like Adi tala).',
        'వీడియో ప్లే అవుతున్నప్పుడు తాళం వేయండి. పదం మధ్యలో కాకుండా, వాక్యం చివర శ్వాస తీసుకోండి. చాలా తెలుగు సినిమా పాటలు 4 లేదా 8 బీట్ల చక్రంలో (ఆది తాళం లాగా) ఉంటాయి.'));
      measured();
      break;
    }
    case 'pronounce': {
      const words = sec?.lyrics.trim();
      if (!words) {
        add('estimate', T(lang, 'I do not have the words for this line. Type them in the “Words for this line” box (Telugu script or English letters) and ask again.', 'ఈ లైన్ పదాలు నా దగ్గర లేవు. "ఈ లైన్ పదాలు" బాక్స్‌లో రాసి మళ్లీ అడగండి.'));
      } else {
        add('lyrics', hasTelugu(words) ? `${words}\n${transliterateTelugu(words)}` : words);
        if (hasTelugu(words)) {
          const retro = [...words].filter((ch) => 'టఠడఢణళ'.includes(ch));
          const longV = [...words].filter((ch) => 'ాీూేోఆఈఊఏఓ'.includes(ch)).length;
          add('lyrics', T(lang,
            `${retro.length ? `Retroflex sounds here (${[...new Set(retro)].join(' ')}): curl the tongue tip back. ` : ''}${longV ? `${longV} long vowel${longV > 1 ? 's' : ''} (ā, ī, ū, ē, ō) — hold these for their full length; they carry the melody. ` : ''}Capital letters in the transliteration (T, D, N, L) mark retroflex sounds.`,
            `${retro.length ? `ఇక్కడ మూర్ధన్య శబ్దాలు (${[...new Set(retro)].join(' ')}): నాలుక కొనను వెనక్కి వంచండి. ` : ''}${longV ? `${longV} దీర్ఘ అచ్చులు — పూర్తి కాలం పాడండి. ` : ''}లిప్యంతరణలో పెద్ద అక్షరాలు (T, D, N, L) మూర్ధన్యాలను సూచిస్తాయి.`));
        }
      }
      add('general', T(lang, 'In singing, stretch the vowels and keep consonants short and crisp so the melody line is not broken. Speak the words slowly in rhythm first, then sing them.', 'పాడేటప్పుడు అచ్చులను పొడిగించి, హల్లులను చిన్నగా, స్పష్టంగా ఉచ్చరించండి. ముందుగా పదాలను లయలో నెమ్మదిగా చెప్పి, తర్వాత పాడండి.'));
      break;
    }
    case 'easier': {
      const lastFocus = last?.feedback.focus;
      const pick: SkillId = notes.length && notes.some((n, i) => i > 0 && Math.abs(n.midi - notes[i - 1].midi) >= 5) ? 'transitions' : lastFocus ?? 'pitch';
      if (notes.length) add('reference', T(lang, `Start with just the first three notes: ${notes.slice(0, 3).map((n) => n.label).join(' ')}. Sing them on “la”, slowly, until they pass, then add one note at a time.`, `మొదటి మూడు స్వరాలతో మొదలుపెట్టండి: ${notes.slice(0, 3).map((n) => n.label).join(' ')}. "లా" తో నెమ్మదిగా పాడి, తర్వాత ఒక్కో స్వరం జోడించండి.`));
      add('general', T(lang, `Warm up for 3 minutes (hum, gentle siren), then do the “${pick === 'transitions' ? 'note transitions' : pick === 'stability' ? 'steady note' : pick === 'rhythm' ? 'rhythm' : 'pitch matching'}” exercise in Practice Studio before returning to this line.`, `3 నిమిషాలు వార్మ్-అప్ (హమ్, సైరన్) చేసి, ఈ లైన్‌కు తిరిగి వచ్చే ముందు ప్రాక్టీస్ స్టూడియోలో "${pick}" వ్యాయామం చేయండి.`));
      measured();
      return { blocks, suggestSkill: pick };
    }
    case 'key': {
      if (!range) { add('estimate', T(lang, 'I have not measured your comfortable range yet. Run “Find your comfortable notes” in Practice Studio first.', 'మీ సౌకర్యవంతమైన పరిధిని ఇంకా కొలవలేదు. ముందుగా ప్రాక్టీస్ స్టూడియోలో "Find your comfortable notes" చేయండి.')); break; }
      if (!notes.length) {
        add('measured', T(lang, `Your measured comfortable range is ${noteName(range.lowMidi)}–${noteName(range.highMidi)}.`, `మీ సౌకర్యవంతమైన పరిధి ${noteName(range.lowMidi)}–${noteName(range.highMidi)}.`));
        noRef();
        add('general', T(lang, 'YouTube cannot change the key of the video. Once you add the melody, Vocalis can move the reference to fit your voice; for singing along to the recording itself, many karaoke tracks offer lower keys.', 'యూట్యూబ్ వీడియో శ్రుతి మార్చలేము. మెలోడీ జోడించిన తర్వాత Vocalis రిఫరెన్స్‌ను మీ గొంతుకు సరిపోయేలా మార్చగలదు.'));
        break;
      }
      const lo = Math.min(...notes.map((n) => n.midi)), hi = Math.max(...notes.map((n) => n.midi));
      // Fold into the singer's octave first (men and women often sing an octave apart).
      const centre = (range.lowMidi + range.highMidi) / 2, mid = (lo + hi) / 2;
      const oct = 12 * Math.round((centre - mid) / 12);
      const shift = Math.round(centre - (mid + oct));
      const fits = hi - lo <= range.highMidi - range.lowMidi;
      add('reference', T(lang, `The reference spans ${noteName(lo)}–${noteName(hi)} (${Math.round(hi - lo)} semitones).`, `రిఫరెన్స్ పరిధి ${noteName(lo)}–${noteName(hi)} (${Math.round(hi - lo)} సెమిటోన్లు).`));
      add('measured', T(lang,
        `Your comfortable range is ${noteName(range.lowMidi)}–${noteName(range.highMidi)}. ${oct ? `Sing it ${Math.abs(oct / 12)} octave ${oct < 0 ? 'lower' : 'higher'}${shift ? `, then ${shift > 0 ? 'raise' : 'lower'} the key by ${Math.abs(shift)}` : ''}.` : shift ? `Move the key ${shift > 0 ? 'up' : 'down'} ${Math.abs(shift)} semitone${Math.abs(shift) > 1 ? 's' : ''} (Key ${shift > 0 ? '+' : '−'}).` : 'The current key already sits in the middle of your range.'} ${fits ? '' : 'The melody is wider than your measured comfortable span, so some notes will be at its edges.'}`,
        `మీ పరిధి ${noteName(range.lowMidi)}–${noteName(range.highMidi)}. ${oct ? `ఒక ఆక్టేవ్ ${oct < 0 ? 'కిందకి' : 'పైకి'} పాడండి${shift ? `, తర్వాత శ్రుతిని ${Math.abs(shift)} ${shift > 0 ? 'పెంచండి' : 'తగ్గించండి'}` : ''}.` : shift ? `శ్రుతిని ${Math.abs(shift)} సెమిటోన్లు ${shift > 0 ? 'పెంచండి' : 'తగ్గించండి'}.` : 'ప్రస్తుత శ్రుతి మీ పరిధి మధ్యలో ఉంది.'}`));
      break;
    }
    case 'explain': {
      if (notes.length) add('reference', T(lang, `This phrase has ${notes.length} notes: ${notes.map((n) => n.label).join(' ')}.`, `ఈ పదబంధంలో ${notes.length} స్వరాలు: ${notes.map((n) => n.label).join(' ')}.`));
      else noRef();
      if (sec?.lyrics.trim()) add('lyrics', hasTelugu(sec.lyrics) ? `${sec.lyrics}\n${transliterateTelugu(sec.lyrics)}` : sec.lyrics);
      add('general', T(lang, 'A phrase is one musical sentence: find the most important word and lean on it slightly, let the end of the phrase relax, and breathe after it.', 'ఒక పదబంధం ఒక సంగీత వాక్యం: ముఖ్యమైన పదాన్ని కొంచెం ఒత్తి పాడండి, చివర్లో మృదువుగా ముగించి శ్వాస తీసుకోండి.'));
      add('estimate', T(lang, 'I cannot hear the YouTube recording, so I cannot describe the singer’s style, ornaments (gamakas) or exact timing in it.', 'నేను యూట్యూబ్ రికార్డింగ్‌ను వినలేను, కాబట్టి గాయకుడి శైలి, గమకాలు లేదా ఖచ్చితమైన సమయం గురించి చెప్పలేను.'));
      measured();
      break;
    }
    default: {
      add('general', T(lang, 'I can teach line by line, explain the pallavi, show where the melody rises and falls, help with high notes, rhythm and breathing, pronunciation, easier warm-up exercises, and choosing a key. Pick a question below or ask one.',
        'నేను లైన్ వారీగా నేర్పించగలను, పల్లవి, స్వరాల ఆకారం, హై నోట్స్, లయ, శ్వాస, ఉచ్చారణ, సులభమైన వ్యాయామాలు, శ్రుతి ఎంపికలో సహాయం చేయగలను. కింద ఒక ప్రశ్న ఎంచుకోండి.'));
      measured();
    }
  }
  return { blocks, suggestSkill: null };
}

/** Context sent to the AI coach for song questions: text and numbers only, never media. */
export function songCoachContext(s: AppState, song: YtSong, sec: YtSection | null, share: boolean) {
  const tonic = s.profile.tonicMidi ?? s.profile.homeMidi ?? null;
  return {
    song: { title: song.title, titleSource: song.titleFromYouTube ? 'YouTube oEmbed metadata' : 'typed by learner', youtubeVideoId: song.videoId, sections: song.sections.map((c) => ({ label: c.label, start: c.start, end: c.end, hasReference: !!c.reference })) },
    section: sec ? {
      label: sec.label, startSec: sec.start, endSec: sec.end,
      reference: sec.reference ? { source: sec.reference.source, provenance: sec.reference.provenance, notes: referenceNotes(sec.reference, tonic, s.settings.tuning).map((n) => n.label), bpm: sec.reference.bpm } : null,
      learnerLyrics: sec.lyrics || null,
      lastTakes: sectionAttempts(s, song.id, sec.id).slice(-3).map((a) => ({ score: a.kind === 'free' ? 'not scored (no reference)' : a.analysis.scores.overall, findings: a.feedback.points.filter((p) => p.type === 'measured').map((p) => p.text) })),
    } : null,
    learner: share ? coachContext(s) : null,
  };
}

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

/**
 * A first-draft reference transcribed from the learner's OWN take (never from the YouTube audio, which
 * Vocalis cannot hear). Held notes are rounded to the nearest semitone and to whole beats at `bpm`;
 * the result is ordinary editable note names, labelled as a transcription to check by ear.
 */
export function sungReference(segments: { midi: number; start: number; dur: number }[], bpm: number, now = Date.now()): SectionReference | null {
  return draftReference(segments, bpm, `Transcribed from your own singing on ${dateStr(now)} — a draft: check it by ear and correct any wrong notes`, now);
}

/** Shared by drafts from your singing and from recorded audio: round to semitones and beats, keep rests. */
export function draftReference(segments: { midi: number; start: number; dur: number }[], bpm: number, provenance: string, now = Date.now()): SectionReference | null {
  const beat = 60 / bpm;
  const segs = segments.filter((s) => s.dur >= 0.15).sort((a, b) => a.start - b.start);
  if (segs.length < 2) return null;
  // Merge neighbours that round to the same semitone with only a tiny gap (one long note split by a wobble).
  const merged: { midi: number; start: number; end: number }[] = [];
  for (const s of segs) {
    const m = Math.round(s.midi), last = merged[merged.length - 1];
    if (last && last.midi === m && s.start - last.end < 0.12) last.end = s.start + s.dur;
    else merged.push({ midi: m, start: s.start, end: s.start + s.dur });
  }
  const toks: string[] = [];
  merged.forEach((n, i) => {
    if (i > 0) {
      const gap = n.start - merged[i - 1].end;
      for (let k = 0; k < Math.round(gap / beat); k++) toks.push(',');
    }
    toks.push(noteName(Math.min(84, Math.max(36, n.midi))));
    for (let k = 1; k < Math.max(1, Math.round((n.end - n.start) / beat)); k++) toks.push('-');
  });
  const text = toks.join(' ');
  const ref = notesReference(text, bpm, now);
  return { ...ref, provenance };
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
export const hasKannada = (s: string) => /[ಀ-೿]/.test(s);
/** Kannada and Telugu letters sit at the same offsets in their Unicode blocks, so Kannada text can reuse the Telugu transliteration. */
export const kannadaToTeluguScript = (s: string) => [...s].map((c) => { const p = c.codePointAt(0)!; return p >= 0x0c80 && p <= 0x0cff ? String.fromCodePoint(p - 0x80) : c; }).join('');

// ───────────────────────────── Song teacher ─────────────────────────────
export type Evidence = 'reference' | 'measured' | 'lyrics' | 'general' | 'estimate' | 'safety';
export interface TeacherBlock { kind: Evidence; text: string }
export interface TeacherReply { blocks: TeacherBlock[]; suggestSkill: SkillId | null }
export type Lang = 'en' | 'te' | 'kn';

export const EVIDENCE_LABEL: Record<Lang, Record<Evidence, string>> = {
  en: { reference: 'From your reference melody', measured: 'Measured from your voice', lyrics: 'From the words you entered', general: 'General teaching advice', estimate: 'Estimate — not verified', safety: 'Voice safety' },
  te: { reference: 'మీ రిఫరెన్స్ మెలోడీ నుండి', measured: 'మీ గొంతు కొలతల నుండి', lyrics: 'మీరు రాసిన పదాల నుండి', general: 'సాధారణ సంగీత సలహా', estimate: 'అంచనా — నిర్ధారించలేదు', safety: 'గొంతు భద్రత' },
  kn: { reference: 'ನಿಮ್ಮ ರೆಫರೆನ್ಸ್ ಮಧುರದಿಂದ', measured: 'ನಿಮ್ಮ ಧ್ವನಿಯ ಅಳತೆಗಳಿಂದ', lyrics: 'ನೀವು ಬರೆದ ಪದಗಳಿಂದ', general: 'ಸಾಮಾನ್ಯ ಸಂಗೀತ ಸಲಹೆ', estimate: 'ಅಂದಾಜು — ಖಚಿತಪಡಿಸಿಲ್ಲ', safety: 'ಧ್ವನಿ ಸುರಕ್ಷತೆ' },
};

export const SONG_QUESTIONS: { id: string; en: string; te: string; kn: string }[] = [
  { id: 'line', en: 'Teach me this song line by line', te: 'ఈ పాటను వరుసగా నేర్పించండి', kn: 'ಈ ಹಾಡನ್ನು ಸಾಲು ಸಾಲಾಗಿ ಕಲಿಸಿ' },
  { id: 'pallavi', en: 'How do I sing the pallavi?', te: 'పల్లవి ఎలా పాడాలి?', kn: 'ಪಲ್ಲವಿಯನ್ನು ಹೇಗೆ ಹಾಡಬೇಕು?' },
  { id: 'explain', en: 'Explain this phrase simply', te: 'ఈ పదబంధాన్ని సులభంగా వివరించండి', kn: 'ಈ ಪದಗುಚ್ಛವನ್ನು ಸರಳವಾಗಿ ವಿವರಿಸಿ' },
  { id: 'shape', en: 'Which notes rise and fall here?', te: 'ఇక్కడ ఏ స్వరాలు పైకి, కిందకి వెళ్తాయి?', kn: 'ಇಲ್ಲಿ ಯಾವ ಸ್ವರಗಳು ಏರುತ್ತವೆ, ಇಳಿಯುತ್ತವೆ?' },
  { id: 'high', en: 'How do I sing the high note without straining?', te: 'ఒత్తిడి లేకుండా హై నోట్ ఎలా పాడాలి?', kn: 'ಒತ್ತಡವಿಲ್ಲದೆ ಎತ್ತರದ ಸ್ವರವನ್ನು ಹೇಗೆ ಹಾಡಬೇಕು?' },
  { id: 'rhythm', en: 'Explain the rhythm and where to breathe', te: 'లయ ఏమిటి, ఎక్కడ శ్వాస తీసుకోవాలి?', kn: 'ಲಯ ಏನು, ಎಲ್ಲಿ ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಬೇಕು?' },
  { id: 'pronounce', en: 'Help me pronounce this phrase', te: 'ఈ పదాలు సరిగా ఉచ్చరించడానికి సహాయం చేయండి', kn: 'ಈ ಪದಗಳನ್ನು ಸರಿಯಾಗಿ ಉಚ್ಚರಿಸಲು ಸಹಾಯ ಮಾಡಿ' },
  { id: 'easier', en: 'Suggest an easier exercise first', te: 'ముందుగా సులభమైన వ్యాయామం చెప్పండి', kn: 'ಮೊದಲು ಸುಲಭವಾದ ಅಭ್ಯಾಸ ಸೂಚಿಸಿ' },
  { id: 'key', en: 'Can I sing this in a more comfortable key?', te: 'నాకు సౌకర్యంగా ఉండే శ్రుతిలో పాడవచ్చా?', kn: 'ನನಗೆ ಆರಾಮದಾಯಕ ಶ್ರುತಿಯಲ್ಲಿ ಹಾಡಬಹುದೇ?' },
];

const SAFETY_RE = /\b(pain|hurts?|sore|hoarse|strain(ed)?|bleed|lost my voice)\b|నొప్పి|గొంతు నొప్పి|బొంగురు|ನೋವು|ಗಂಟಲು ನೋವು|ಒರಟು/i;

export function classifySongQuestion(q: string): string {
  const t = q.toLowerCase();
  const exact = SONG_QUESTIONS.find((x) => x.en.toLowerCase() === t || x.te === q.trim() || x.kn === q.trim());
  if (exact) return exact.id;
  if (SAFETY_RE.test(q)) return 'safety';
  if (/line by line|step by step|వరుస|ಸಾಲು/.test(t)) return 'line';
  if (/pallavi|పల్లవి|ಪಲ್ಲವಿ|chorus/.test(t)) return 'pallavi';
  if (/key|shruti|శ్రుతి|ಶ್ರುತಿ|lower|comfortable|transpose/.test(t)) return 'key';
  if (/high note|top note|reach|హై|ఎత్తు|ಎತ್ತರ/.test(t)) return 'high';
  if (/rise|fall|shape|go up|go down|పైకి|కిందకి|ಏರು|ಇಳಿ/.test(t)) return 'shape';
  if (/rhythm|breath|breathe|tala|tempo|శ్వాస|లయ|ಉಸಿರು|ಲಯ|ತಾಳ/.test(t)) return 'rhythm';
  if (/pronoun|pronunciation|word|diction|ఉచ్చార|ಉಚ್ಚಾರ/.test(t)) return 'pronounce';
  if (/easier|simpler|exercise first|warm|సులభ|ಸುಲಭ/.test(t)) return 'easier';
  if (/explain|meaning|వివరించ|ವಿವರಿಸ/.test(t)) return 'explain';
  return 'general';
}

const T = (lang: Lang, en: string, te: string, kn: string) => (lang === 'te' ? te : lang === 'kn' ? kn : en);
const hasIndic = (w: string) => hasTelugu(w) || hasKannada(w);
const translit = (w: string) => transliterateTelugu(hasKannada(w) ? kannadaToTeluguScript(w) : w);

/** Rule-based song teacher. Uses only the reference, the learner's measured takes, the words they typed and general advice. */
export function songTeacher(question: string, s: AppState, song: YtSong, sec: YtSection | null, lang: Lang): TeacherReply {
  const blocks: TeacherBlock[] = [];
  const add = (kind: Evidence, text: string) => blocks.push({ kind, text });
  const intent = classifySongQuestion(question);
  if (intent === 'safety') {
    add('safety', T(lang,
      'Please stop singing for now. Pain, strain or hoarseness means rest, not more practice. Sip water and rest your voice. If it lasts more than about two weeks, or the pain is sharp, see a doctor (ENT) or a qualified voice specialist. I cannot diagnose medical problems.',
      'దయచేసి ఇప్పుడు పాడటం ఆపండి. నొప్పి, ఒత్తిడి లేదా బొంగురు గొంతు అంటే విశ్రాంతి అవసరం. కొద్దిగా నీళ్లు తాగి గొంతుకు విశ్రాంతి ఇవ్వండి. రెండు వారాలకు మించి ఉంటే లేదా నొప్పి తీవ్రంగా ఉంటే ENT డాక్టర్‌ను లేదా అర్హత ఉన్న వాయిస్ నిపుణుడిని కలవండి. నేను వైద్య సమస్యలను నిర్ధారించలేను.',
      'ದಯವಿಟ್ಟು ಈಗ ಹಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಿ. ನೋವು, ಒತ್ತಡ ಅಥವಾ ಗಂಟಲು ಒರಟು ಎಂದರೆ ವಿಶ್ರಾಂತಿ ಬೇಕು, ಹೆಚ್ಚು ಅಭ್ಯಾಸವಲ್ಲ. ಸ್ವಲ್ಪ ನೀರು ಕುಡಿದು ಧ್ವನಿಗೆ ವಿಶ್ರಾಂತಿ ಕೊಡಿ. ಎರಡು ವಾರಕ್ಕಿಂತ ಹೆಚ್ಚು ಇದ್ದರೆ ಅಥವಾ ನೋವು ತೀವ್ರವಾಗಿದ್ದರೆ ENT ವೈದ್ಯರನ್ನು ಅಥವಾ ಅರ್ಹ ಧ್ವನಿ ತಜ್ಞರನ್ನು ಭೇಟಿ ಮಾಡಿ. ನಾನು ವೈದ್ಯಕೀಯ ಸಮಸ್ಯೆಗಳನ್ನು ಪತ್ತೆಹಚ್ಚಲಾರೆ.'));
    return { blocks, suggestSkill: null };
  }
  const ref = sec?.reference ?? null;
  const tonic = s.profile.tonicMidi ?? s.profile.homeMidi ?? null;
  const notes = ref ? referenceNotes(ref, tonic, s.settings.tuning) : [];
  const atts = sec ? sectionAttempts(s, song.id, sec.id) : [];
  const last = [...atts].reverse().find((a) => a.analysis.reliable);
  const range = s.profile.range;
  const noRef = () => add('estimate', T(lang,
    'I do not have the melody for this line, so I will not guess its notes. Add the swaras (e.g. “S R G P”) or note names in the Reference melody box — from a teacher, a songbook, or by working them out by ear — or import a MIDI file you are allowed to use. You can also sing the line yourself and let Vocalis draft a reference from your take.',
    'ఈ లైన్ యొక్క స్వరాలు నా దగ్గర లేవు, కాబట్టి నేను ఊహించను. "రిఫరెన్స్ మెలోడీ" బాక్స్‌లో స్వరాలు (ఉదా. "S R G P") లేదా నోట్ పేర్లు నమోదు చేయండి — గురువు, పుస్తకం లేదా మీ చెవితో కనుగొని — లేదా మీకు అనుమతి ఉన్న MIDI ఫైల్‌ను దిగుమతి చేయండి. మీరే లైన్ పాడితే, Vocalis మీ ప్రయత్నం నుండి రిఫరెన్స్ ముసాయిదా తయారు చేయగలదు.',
    'ಈ ಸಾಲಿನ ಸ್ವರಗಳು ನನ್ನ ಬಳಿ ಇಲ್ಲ, ಹಾಗಾಗಿ ನಾನು ಊಹಿಸುವುದಿಲ್ಲ. "ರೆಫರೆನ್ಸ್ ಮಧುರ" ಬಾಕ್ಸ್‌ನಲ್ಲಿ ಸ್ವರಗಳು (ಉದಾ. "S R G P") ಅಥವಾ ನೋಟ್ ಹೆಸರುಗಳನ್ನು ನಮೂದಿಸಿ — ಗುರು, ಪುಸ್ತಕ ಅಥವಾ ನಿಮ್ಮ ಕಿವಿಯಿಂದ ಕಂಡುಕೊಂಡು — ಅಥವಾ ನಿಮಗೆ ಅನುಮತಿ ಇರುವ MIDI ಫೈಲ್ ಆಮದು ಮಾಡಿ. ನೀವೇ ಸಾಲನ್ನು ಹಾಡಿದರೆ, Vocalis ನಿಮ್ಮ ಪ್ರಯತ್ನದಿಂದ ರೆಫರೆನ್ಸ್ ಕರಡು ತಯಾರಿಸಬಲ್ಲದು.'));
  const measured = () => {
    if (!last) return;
    const a = last.analysis;
    if (a.kind === 'free' && a.range) {
      const st = a.summary.stabilityCents != null ? Math.round(a.summary.stabilityCents) : null;
      add('measured', T(lang,
        `In your last take you sang between ${noteName(a.range.lowMidi)} and ${noteName(a.range.highMidi)}${st != null ? `, long notes steady within about ±${st} cents` : ''}.`,
        `మీ చివరి ప్రయత్నంలో మీరు ${noteName(a.range.lowMidi)} నుండి ${noteName(a.range.highMidi)} వరకు పాడారు${st != null ? `; దీర్ఘ స్వరాలు సుమారు ±${st} సెంట్లలో స్థిరంగా ఉన్నాయి` : ''}.`,
        `ನಿಮ್ಮ ಕೊನೆಯ ಪ್ರಯತ್ನದಲ್ಲಿ ನೀವು ${noteName(a.range.lowMidi)} ಇಂದ ${noteName(a.range.highMidi)} ವರೆಗೆ ಹಾಡಿದಿರಿ${st != null ? `; ದೀರ್ಘ ಸ್ವರಗಳು ಸುಮಾರು ±${st} ಸೆಂಟ್ಸ್ ಒಳಗೆ ಸ್ಥಿರವಾಗಿದ್ದವು` : ''}.`));
    }
    if (a.kind === 'melody') {
      const off = a.notes.filter((n) => n.frames >= 3 && Math.abs(n.medianCents) > 45).map((n) => `${n.label} (${n.medianCents > 0 ? '+' : ''}${Math.round(n.medianCents)})`);
      add('measured', T(lang,
        `Your last take scored ${a.scores.overall}. ${off.length ? `Notes furthest off (cents): ${off.slice(0, 4).join(', ')}.` : 'Every note was within the band.'}`,
        `మీ చివరి ప్రయత్నం స్కోర్ ${a.scores.overall}. ${off.length ? `ఎక్కువ దూరంగా ఉన్న స్వరాలు (సెంట్లు): ${off.slice(0, 4).join(', ')}.` : 'అన్ని స్వరాలు సరిగ్గా ఉన్నాయి.'}`,
        `ನಿಮ್ಮ ಕೊನೆಯ ಪ್ರಯತ್ನದ ಸ್ಕೋರ್ ${a.scores.overall}. ${off.length ? `ಹೆಚ್ಚು ದೂರವಿದ್ದ ಸ್ವರಗಳು (ಸೆಂಟ್ಸ್): ${off.slice(0, 4).join(', ')}.` : 'ಎಲ್ಲಾ ಸ್ವರಗಳು ಸರಿಯಾಗಿದ್ದವು.'}`));
    }
  };

  switch (intent) {
    case 'line': {
      if (!song.sections.length) {
        add('general', T(lang, 'First split the song into lines: play the video, press “Set start” at the beginning of a line and “Set end” at its end, give it a label (e.g. Pallavi line 1), and save. Repeat for each line.',
          'ముందుగా పాటను లైన్లుగా విభజించండి: వీడియో ప్లే చేసి, లైన్ మొదట్లో "Set start", చివర్లో "Set end" నొక్కి, పేరు పెట్టి (ఉదా. పల్లవి లైన్ 1) సేవ్ చేయండి.',
          'ಮೊದಲು ಹಾಡನ್ನು ಸಾಲುಗಳಾಗಿ ವಿಭಜಿಸಿ: ವೀಡಿಯೊ ಪ್ಲೇ ಮಾಡಿ, ಸಾಲಿನ ಆರಂಭದಲ್ಲಿ "Set start", ಕೊನೆಯಲ್ಲಿ "Set end" ಒತ್ತಿ, ಹೆಸರು ಕೊಟ್ಟು (ಉದಾ. ಪಲ್ಲವಿ ಸಾಲು 1) ಸೇವ್ ಮಾಡಿ. ಪ್ರತಿ ಸಾಲಿಗೂ ಹೀಗೆ ಮಾಡಿ.'));
        break;
      }
      const lines = song.sections.map((c, i) => {
        const at = sectionAttempts(s, song.id, c.id);
        const passed = at.some((a) => a.analysis.pass);
        const n = at.length;
        const status = !n ? T(lang, 'not practised', 'ఇంకా సాధన చేయలేదు', 'ಇನ್ನೂ ಅಭ್ಯಾಸ ಮಾಡಿಲ್ಲ')
          : c.reference ? (passed ? T(lang, 'passed', 'పాస్', 'ಪಾಸ್') : T(lang, `${n} takes, not passed yet`, `${n} ప్రయత్నాలు, ఇంకా పాస్ కాలేదు`, `${n} ಪ್ರಯತ್ನಗಳು, ಇನ್ನೂ ಪಾಸ್ ಆಗಿಲ್ಲ`))
          : T(lang, `${n} takes (no reference)`, `${n} ప్రయత్నాలు (రిఫరెన్స్ లేదు)`, `${n} ಪ್ರಯತ್ನಗಳು (ರೆಫರೆನ್ಸ್ ಇಲ್ಲ)`);
        return `${i + 1}. ${c.label} — ${status}`;
      });
      add('lyrics', lines.join('\n'));
      const todo = song.sections.find((c) => !sectionAttempts(s, song.id, c.id).some((a) => a.analysis.pass));
      add('general', T(lang,
        `Method for each line: listen 3 times → hum it → sing it slowly → record → fix the worst note → move on. ${todo ? `Work on “${todo.label}” next.` : 'All lines have a passing take — now join two lines together.'}`,
        `ప్రతి లైన్‌కు పద్ధతి: 3 సార్లు వినండి → హమ్ చేయండి → నెమ్మదిగా పాడండి → రికార్డ్ చేయండి → తప్పు స్వరం సరిచేయండి → తదుపరి లైన్. ${todo ? `తర్వాత "${todo.label}" సాధన చేయండి.` : 'అన్ని లైన్లు పాస్ అయ్యాయి — ఇప్పుడు రెండు లైన్లు కలిపి పాడండి.'}`,
        `ಪ್ರತಿ ಸಾಲಿಗೆ ವಿಧಾನ: 3 ಸಲ ಕೇಳಿ → ಹಮ್ ಮಾಡಿ → ನಿಧಾನವಾಗಿ ಹಾಡಿ → ರೆಕಾರ್ಡ್ ಮಾಡಿ → ತಪ್ಪು ಸ್ವರ ಸರಿಪಡಿಸಿ → ಮುಂದಿನ ಸಾಲು. ${todo ? `ಮುಂದೆ "${todo.label}" ಅಭ್ಯಾಸ ಮಾಡಿ.` : 'ಎಲ್ಲಾ ಸಾಲುಗಳು ಪಾಸ್ ಆಗಿವೆ — ಈಗ ಎರಡು ಸಾಲುಗಳನ್ನು ಸೇರಿಸಿ ಹಾಡಿ.'}`));
      break;
    }
    case 'pallavi': {
      const pal = song.sections.filter((c) => /pallavi|పల్లవి|ಪಲ್ಲವಿ/i.test(c.label));
      add('general', T(lang,
        'The pallavi is the refrain — it returns after every charanam, so learn it first and best. Keep it steady and clear; it sets the song’s mood.',
        'పల్లవి పాటకు మూలం — ప్రతి చరణం తర్వాత మళ్లీ వస్తుంది, కాబట్టి దాన్ని ముందుగా బాగా నేర్చుకోండి. స్థిరంగా, స్పష్టంగా పాడండి.',
        'ಪಲ್ಲವಿ ಹಾಡಿನ ಮೂಲ — ಪ್ರತಿ ಚರಣದ ನಂತರ ಮತ್ತೆ ಬರುತ್ತದೆ, ಹಾಗಾಗಿ ಅದನ್ನು ಮೊದಲು ಚೆನ್ನಾಗಿ ಕಲಿಯಿರಿ. ಸ್ಥಿರವಾಗಿ, ಸ್ಪಷ್ಟವಾಗಿ ಹಾಡಿ; ಅದು ಹಾಡಿನ ಭಾವವನ್ನು ನಿರ್ಧರಿಸುತ್ತದೆ.'));
      const names = pal.map((c) => c.label).join(', ');
      if (pal.length) add('lyrics', T(lang, `Your pallavi sections: ${names}.`, `మీ పల్లవి భాగాలు: ${names}.`, `ನಿಮ್ಮ ಪಲ್ಲವಿ ಭಾಗಗಳು: ${names}.`));
      else add('general', T(lang, 'Label a section with “Pallavi” so I can track it.', 'ఒక భాగానికి "పల్లవి" అని పేరు పెట్టండి.', 'ಒಂದು ಭಾಗಕ್ಕೆ "ಪಲ್ಲವಿ" ಎಂದು ಹೆಸರಿಡಿ, ಆಗ ನಾನು ಅದನ್ನು ಗಮನಿಸಬಲ್ಲೆ.'));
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
      const mel = notes.map((n) => n.label).join(' ');
      const jump = biggest.d ? `${notes[biggest.i - 1].label} → ${notes[biggest.i].label} (${Math.abs(biggest.d)}` : '';
      add('reference', T(lang,
        `Melody: ${mel}\nShape: ${moves.join(' ')}\nHighest: ${hi.label}, lowest: ${lo.label}. ${biggest.d ? `Biggest jump: ${jump} semitones ${biggest.d > 0 ? 'up' : 'down'}).` : ''}`,
        `మెలోడీ: ${mel}\nఆకారం: ${moves.join(' ')}\nఅత్యధికం: ${hi.label}, అత్యల్పం: ${lo.label}. ${biggest.d ? `పెద్ద జంప్: ${jump} సెమిటోన్లు ${biggest.d > 0 ? 'పైకి' : 'కిందకి'}).` : ''}`,
        `ಮಧುರ: ${mel}\nಆಕಾರ: ${moves.join(' ')}\nಅತಿ ಎತ್ತರ: ${hi.label}, ಅತಿ ತಗ್ಗು: ${lo.label}. ${biggest.d ? `ದೊಡ್ಡ ಜಿಗಿತ: ${jump} ಸೆಮಿಟೋನ್ ${biggest.d > 0 ? 'ಮೇಲೆ' : 'ಕೆಳಗೆ'}).` : ''}`));
      add('general', T(lang, 'Trace the shape with your hand while humming: up for ↑, down for ↓. Hear the big jump in your head before you sing it.', 'హమ్ చేస్తూ చేతితో ఆకారం గీయండి: ↑ కి పైకి, ↓ కి కిందకి. పెద్ద జంప్‌ను పాడే ముందు మనసులో వినండి.', 'ಹಮ್ ಮಾಡುತ್ತಾ ಕೈಯಿಂದ ಆಕಾರ ಬಿಡಿಸಿ: ↑ ಗೆ ಮೇಲೆ, ↓ ಗೆ ಕೆಳಗೆ. ದೊಡ್ಡ ಜಿಗಿತವನ್ನು ಹಾಡುವ ಮೊದಲು ಮನಸ್ಸಿನಲ್ಲಿ ಕೇಳಿ.'));
      measured();
      break;
    }
    case 'high': {
      if (notes.length) {
        const hi = notes.reduce((a, b) => (b.midi > a.midi ? b : a));
        const hiAbs = noteName(hi.midi);
        const sw = ref?.source === 'swara';
        add('reference', T(lang, `The highest note in your reference is ${hi.label}${sw ? ` (${hiAbs} from your Sa)` : ''}.`, `మీ రిఫరెన్స్‌లో అత్యధిక స్వరం ${hi.label}${sw ? ` (మీ సా నుండి ${hiAbs})` : ''}.`, `ನಿಮ್ಮ ರೆಫರೆನ್ಸ್‌ನ ಅತಿ ಎತ್ತರದ ಸ್ವರ ${hi.label}${sw ? ` (ನಿಮ್ಮ ಸ ದಿಂದ ${hiAbs})` : ''}.`));
        if (range) {
          const over = Math.ceil(hi.midi - range.highMidi);
          const top = noteName(range.highMidi);
          add('measured', over > 0
            ? T(lang, `That is ${over} semitone${over > 1 ? 's' : ''} above the top of your measured comfortable range (${top}). Lower the key by ${over} with the Key − button rather than reaching.`, `ఇది మీ సౌకర్యవంతమైన పరిధి పైభాగం (${top}) కంటే ${over} సెమిటోన్లు ఎక్కువ. ఒత్తిడి చేయకుండా Key − బటన్‌తో ${over} తగ్గించండి.`, `ಇದು ನಿಮ್ಮ ಆರಾಮದಾಯಕ ವ್ಯಾಪ್ತಿಯ ಮೇಲ್ಭಾಗ (${top}) ಕ್ಕಿಂತ ${over} ಸೆಮಿಟೋನ್ ಹೆಚ್ಚು. ಒತ್ತಡ ಹಾಕದೆ Key − ಬಟನ್‌ನಿಂದ ${over} ಇಳಿಸಿ.`)
            : T(lang, `That is inside your measured comfortable range (top ${top}).`, `ఇది మీ సౌకర్యవంతమైన పరిధిలోనే ఉంది (పై హద్దు ${top}).`, `ಇದು ನಿಮ್ಮ ಆರಾಮದಾಯಕ ವ್ಯಾಪ್ತಿಯೊಳಗೇ ಇದೆ (ಮೇಲಿನ ಮಿತಿ ${top}).`));
        }
      } else noRef();
      add('general', T(lang,
        'For high notes: keep the volume moderate (do not push louder to go higher), keep your chin level, open the vowel slightly towards “ah”, and think of the note as continuing forward rather than reaching up. Practise the jump slowly on “oo” first. If it strains, stop and lower the key.',
        'హై నోట్స్ కోసం: శబ్దం మధ్యస్థంగా ఉంచండి (ఎత్తుకు వెళ్లడానికి గట్టిగా అరవకండి), గడ్డం సమంగా ఉంచండి, అచ్చును కొంచెం "ఆ" వైపు తెరవండి. ముందుగా "ఊ" తో నెమ్మదిగా సాధన చేయండి. ఒత్తిడి అనిపిస్తే ఆపి శ్రుతి తగ్గించండి.',
        'ಎತ್ತರದ ಸ್ವರಗಳಿಗೆ: ಶಬ್ದವನ್ನು ಮಧ್ಯಮವಾಗಿಡಿ (ಎತ್ತರಕ್ಕೆ ಹೋಗಲು ಜೋರಾಗಿ ಕೂಗಬೇಡಿ), ಗಲ್ಲ ಸಮವಾಗಿಡಿ, ಸ್ವರಾಕ್ಷರವನ್ನು ಸ್ವಲ್ಪ "ಆ" ಕಡೆ ತೆರೆಯಿರಿ. ಮೊದಲು "ಊ" ದಲ್ಲಿ ನಿಧಾನವಾಗಿ ಅಭ್ಯಾಸ ಮಾಡಿ. ಒತ್ತಡ ಅನಿಸಿದರೆ ನಿಲ್ಲಿಸಿ ಶ್ರುತಿ ಇಳಿಸಿ.'));
      break;
    }
    case 'rhythm': {
      if (sec) { const d = (sec.end - sec.start).toFixed(1); add('lyrics', T(lang, `This section lasts ${d} seconds in the video.`, `ఈ భాగం వీడియోలో ${d} సెకన్లు ఉంటుంది.`, `ಈ ಭಾಗ ವೀಡಿಯೊದಲ್ಲಿ ${d} ಸೆಕೆಂಡ್ ಇದೆ.`)); }
      if (ref && notes.length) {
        const beat = 60 / ref.bpm;
        const total = ref.steps.reduce((a, b) => a + b.beats, 0);
        const rests = ref.steps.map((st, i) => (st.semi == null ? i : -1)).filter((i) => i >= 0);
        const longest = ref.steps.reduce((a, b, i) => (b.semi != null && b.beats > ref.steps[a].beats ? i : a), 0);
        const secs = (total * beat).toFixed(1), lb = ref.steps[longest].beats;
        add('reference', T(lang,
          `At ${ref.bpm} bpm the reference is ${total} beats (${secs} s). ${rests.length ? `It has ${rests.length} rest${rests.length > 1 ? 's' : ''} — natural places to breathe.` : 'It has no rests, so take a full breath before it starts.'} The longest note is note ${longest + 1} (${lb} beats) — keep air for it.`,
          `${ref.bpm} bpm వద్ద రిఫరెన్స్ ${total} బీట్లు (${secs} సె). ${rests.length ? `ఇందులో ${rests.length} విరామాలు ఉన్నాయి — అక్కడ శ్వాస తీసుకోండి.` : 'విరామాలు లేవు, కాబట్టి మొదలు పెట్టే ముందు పూర్తిగా శ్వాస తీసుకోండి.'} పొడవైన స్వరం ${longest + 1}వది (${lb} బీట్లు) — దానికి గాలి ఉంచుకోండి.`,
          `${ref.bpm} bpm ನಲ್ಲಿ ರೆಫರೆನ್ಸ್ ${total} ಬೀಟ್ (${secs} ಸೆ). ${rests.length ? `ಇದರಲ್ಲಿ ${rests.length} ವಿರಾಮಗಳಿವೆ — ಅಲ್ಲಿ ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಿ.` : 'ವಿರಾಮಗಳಿಲ್ಲ, ಹಾಗಾಗಿ ಆರಂಭಿಸುವ ಮೊದಲು ಪೂರ್ಣ ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಿ.'} ಅತಿ ಉದ್ದದ ಸ್ವರ ${longest + 1}ನೆಯದು (${lb} ಬೀಟ್) — ಅದಕ್ಕೆ ಗಾಳಿ ಉಳಿಸಿಕೊಳ್ಳಿ.`));
      } else noRef();
      add('general', T(lang,
        'Clap or tap the beat while the video plays. Breathe at the end of a phrase or at a comma in the words, never in the middle of a word. Most Telugu and Kannada film songs use a steady 4- or 8-beat cycle (like Adi tala).',
        'వీడియో ప్లే అవుతున్నప్పుడు తాళం వేయండి. పదం మధ్యలో కాకుండా, వాక్యం చివర శ్వాస తీసుకోండి. చాలా తెలుగు సినిమా పాటలు 4 లేదా 8 బీట్ల చక్రంలో (ఆది తాళం లాగా) ఉంటాయి.',
        'ವೀಡಿಯೊ ಪ್ಲೇ ಆಗುವಾಗ ತಾಳ ಹಾಕಿ. ಪದದ ಮಧ್ಯೆ ಅಲ್ಲ, ವಾಕ್ಯದ ಕೊನೆಯಲ್ಲಿ ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಿ. ಹೆಚ್ಚಿನ ಕನ್ನಡ ಚಲನಚಿತ್ರ ಹಾಡುಗಳು 4 ಅಥವಾ 8 ಬೀಟ್ ಚಕ್ರದಲ್ಲಿ (ಆದಿ ತಾಳದಂತೆ) ಇರುತ್ತವೆ.'));
      measured();
      break;
    }
    case 'pronounce': {
      const words = sec?.lyrics.trim();
      if (!words) {
        add('estimate', T(lang, 'I do not have the words for this line. Type them in the “Words for this line” box (Telugu or Kannada script, or English letters) and ask again.', 'ఈ లైన్ పదాలు నా దగ్గర లేవు. "ఈ లైన్ పదాలు" బాక్స్‌లో రాసి మళ్లీ అడగండి.', 'ಈ ಸಾಲಿನ ಪದಗಳು ನನ್ನ ಬಳಿ ಇಲ್ಲ. "ಈ ಸಾಲಿನ ಪದಗಳು" ಬಾಕ್ಸ್‌ನಲ್ಲಿ (ಕನ್ನಡ ಅಥವಾ ತೆಲುಗು ಲಿಪಿ, ಅಥವಾ ಇಂಗ್ಲಿಷ್ ಅಕ್ಷರಗಳಲ್ಲಿ) ಬರೆದು ಮತ್ತೆ ಕೇಳಿ.'));
      } else {
        add('lyrics', hasIndic(words) ? `${words}\n${translit(words)}` : words);
        if (hasIndic(words)) {
          const te = hasKannada(words) ? kannadaToTeluguScript(words) : words;
          const retroTe = [...te].filter((ch) => 'టఠడఢణళ'.includes(ch));
          const retro = hasKannada(words) ? [...new Set(retroTe)].map((c) => String.fromCodePoint(c.codePointAt(0)! + 0x80)) : [...new Set(retroTe)];
          const longV = [...te].filter((ch) => 'ాీూేోఆఈఊఏఓ'.includes(ch)).length;
          add('lyrics', T(lang,
            `${retro.length ? `Retroflex sounds here (${retro.join(' ')}): curl the tongue tip back. ` : ''}${longV ? `${longV} long vowel${longV > 1 ? 's' : ''} (ā, ī, ū, ē, ō) — hold these for their full length; they carry the melody. ` : ''}Capital letters in the transliteration (T, D, N, L) mark retroflex sounds.`,
            `${retro.length ? `ఇక్కడ మూర్ధన్య శబ్దాలు (${retro.join(' ')}): నాలుక కొనను వెనక్కి వంచండి. ` : ''}${longV ? `${longV} దీర్ఘ అచ్చులు — పూర్తి కాలం పాడండి. ` : ''}లిప్యంతరణలో పెద్ద అక్షరాలు (T, D, N, L) మూర్ధన్యాలను సూచిస్తాయి.`,
            `${retro.length ? `ಇಲ್ಲಿ ಮೂರ್ಧನ್ಯ ಶಬ್ದಗಳು (${retro.join(' ')}): ನಾಲಿಗೆಯ ತುದಿಯನ್ನು ಹಿಂದಕ್ಕೆ ಬಾಗಿಸಿ. ` : ''}${longV ? `${longV} ದೀರ್ಘ ಸ್ವರಾಕ್ಷರಗಳು — ಪೂರ್ಣ ಕಾಲ ಹಾಡಿ. ` : ''}ಲಿಪ್ಯಂತರದಲ್ಲಿ ದೊಡ್ಡ ಅಕ್ಷರಗಳು (T, D, N, L) ಮೂರ್ಧನ್ಯಗಳನ್ನು ಸೂಚಿಸುತ್ತವೆ.`));
        }
      }
      add('general', T(lang, 'In singing, stretch the vowels and keep consonants short and crisp so the melody line is not broken. Speak the words slowly in rhythm first, then sing them.', 'పాడేటప్పుడు అచ్చులను పొడిగించి, హల్లులను చిన్నగా, స్పష్టంగా ఉచ్చరించండి. ముందుగా పదాలను లయలో నెమ్మదిగా చెప్పి, తర్వాత పాడండి.', 'ಹಾಡುವಾಗ ಸ್ವರಾಕ್ಷರಗಳನ್ನು ಉದ್ದಗೊಳಿಸಿ, ವ್ಯಂಜನಗಳನ್ನು ಚಿಕ್ಕದಾಗಿ, ಸ್ಪಷ್ಟವಾಗಿ ಉಚ್ಚರಿಸಿ. ಮೊದಲು ಪದಗಳನ್ನು ಲಯದಲ್ಲಿ ನಿಧಾನವಾಗಿ ಹೇಳಿ, ನಂತರ ಹಾಡಿ.'));
      break;
    }
    case 'easier': {
      const lastFocus = last?.feedback.focus;
      const pick: SkillId = notes.length && notes.some((n, i) => i > 0 && Math.abs(n.midi - notes[i - 1].midi) >= 5) ? 'transitions' : lastFocus ?? 'pitch';
      const first3 = notes.slice(0, 3).map((n) => n.label).join(' ');
      if (notes.length) add('reference', T(lang, `Start with just the first three notes: ${first3}. Sing them on “la”, slowly, until they pass, then add one note at a time.`, `మొదటి మూడు స్వరాలతో మొదలుపెట్టండి: ${first3}. "లా" తో నెమ్మదిగా పాడి, తర్వాత ఒక్కో స్వరం జోడించండి.`, `ಮೊದಲ ಮೂರು ಸ್ವರಗಳಿಂದ ಆರಂಭಿಸಿ: ${first3}. "ಲಾ" ದಲ್ಲಿ ನಿಧಾನವಾಗಿ ಹಾಡಿ, ನಂತರ ಒಂದೊಂದೇ ಸ್ವರ ಸೇರಿಸಿ.`));
      const ex = pick === 'transitions' ? 'note transitions' : pick === 'stability' ? 'steady note' : pick === 'rhythm' ? 'rhythm' : 'pitch matching';
      add('general', T(lang, `Warm up for 3 minutes (hum, gentle siren — or the guided warm-up in the Riyaz room), then do the “${ex}” exercise in Practice Studio before returning to this line.`, `3 నిమిషాలు వార్మ్-అప్ (హమ్, సైరన్ — లేదా రియాజ్ గదిలో గైడెడ్ వార్మ్-అప్) చేసి, ఈ లైన్‌కు తిరిగి వచ్చే ముందు ప్రాక్టీస్ స్టూడియోలో "${ex}" వ్యాయామం చేయండి.`, `3 ನಿಮಿಷ ವಾರ್ಮ್-ಅಪ್ (ಹಮ್, ಸೈರನ್ — ಅಥವಾ ರಿಯಾಜ್ ಕೋಣೆಯ ಮಾರ್ಗದರ್ಶಿತ ವಾರ್ಮ್-ಅಪ್) ಮಾಡಿ, ಈ ಸಾಲಿಗೆ ಮರಳುವ ಮೊದಲು ಪ್ರಾಕ್ಟೀಸ್ ಸ್ಟುಡಿಯೊದಲ್ಲಿ "${ex}" ಅಭ್ಯಾಸ ಮಾಡಿ.`));
      measured();
      return { blocks, suggestSkill: pick };
    }
    case 'key': {
      if (!range) { add('estimate', T(lang, 'I have not measured your comfortable range yet. Run “Find your comfortable notes” in Practice Studio first.', 'మీ సౌకర్యవంతమైన పరిధిని ఇంకా కొలవలేదు. ముందుగా ప్రాక్టీస్ స్టూడియోలో "Find your comfortable notes" చేయండి.', 'ನಿಮ್ಮ ಆರಾಮದಾಯಕ ವ್ಯಾಪ್ತಿಯನ್ನು ಇನ್ನೂ ಅಳೆದಿಲ್ಲ. ಮೊದಲು ಪ್ರಾಕ್ಟೀಸ್ ಸ್ಟುಡಿಯೊದಲ್ಲಿ "Find your comfortable notes" ಮಾಡಿ.')); break; }
      const rr = `${noteName(range.lowMidi)}–${noteName(range.highMidi)}`;
      if (!notes.length) {
        add('measured', T(lang, `Your measured comfortable range is ${rr}.`, `మీ సౌకర్యవంతమైన పరిధి ${rr}.`, `ನಿಮ್ಮ ಅಳೆದ ಆರಾಮದಾಯಕ ವ್ಯಾಪ್ತಿ ${rr}.`));
        noRef();
        add('general', T(lang, 'YouTube cannot change the key of the video. Once you add the melody, Vocalis can move the reference to fit your voice; for singing along to the recording itself, many karaoke tracks offer lower keys.', 'యూట్యూబ్ వీడియో శ్రుతి మార్చలేము. మెలోడీ జోడించిన తర్వాత Vocalis రిఫరెన్స్‌ను మీ గొంతుకు సరిపోయేలా మార్చగలదు.', 'ಯೂಟ್ಯೂಬ್ ವೀಡಿಯೊದ ಶ್ರುತಿಯನ್ನು ಬದಲಿಸಲಾಗದು. ಮಧುರ ಸೇರಿಸಿದ ನಂತರ Vocalis ರೆಫರೆನ್ಸ್ ಅನ್ನು ನಿಮ್ಮ ಧ್ವನಿಗೆ ತಕ್ಕಂತೆ ಸರಿಸಬಲ್ಲದು; ರೆಕಾರ್ಡಿಂಗ್ ಜೊತೆ ಹಾಡಲು ಅನೇಕ ಕರಾಒಕೆ ಟ್ರ್ಯಾಕ್‌ಗಳಲ್ಲಿ ತಗ್ಗು ಶ್ರುತಿ ಇರುತ್ತದೆ.'));
        break;
      }
      const lo = Math.min(...notes.map((n) => n.midi)), hi = Math.max(...notes.map((n) => n.midi));
      // Fold into the singer's octave first (men and women often sing an octave apart).
      const centre = (range.lowMidi + range.highMidi) / 2, mid = (lo + hi) / 2;
      const oct = 12 * Math.round((centre - mid) / 12);
      const shift = Math.round(centre - (mid + oct));
      const fits = hi - lo <= range.highMidi - range.lowMidi;
      const span = `${noteName(lo)}–${noteName(hi)} (${Math.round(hi - lo)}`;
      add('reference', T(lang, `The reference spans ${span} semitones).`, `రిఫరెన్స్ పరిధి ${span} సెమిటోన్లు).`, `ರೆಫರೆನ್ಸ್ ವ್ಯಾಪ್ತಿ ${span} ಸೆಮಿಟೋನ್).`));
      const k = Math.abs(shift);
      add('measured', T(lang,
        `Your comfortable range is ${rr}. ${oct ? `Sing it ${Math.abs(oct / 12)} octave ${oct < 0 ? 'lower' : 'higher'}${shift ? `, then ${shift > 0 ? 'raise' : 'lower'} the key by ${k}` : ''}.` : shift ? `Move the key ${shift > 0 ? 'up' : 'down'} ${k} semitone${k > 1 ? 's' : ''} (Key ${shift > 0 ? '+' : '−'}).` : 'The current key already sits in the middle of your range.'} ${fits ? '' : 'The melody is wider than your measured comfortable span, so some notes will be at its edges.'}`,
        `మీ పరిధి ${rr}. ${oct ? `ఒక ఆక్టేవ్ ${oct < 0 ? 'కిందకి' : 'పైకి'} పాడండి${shift ? `, తర్వాత శ్రుతిని ${k} ${shift > 0 ? 'పెంచండి' : 'తగ్గించండి'}` : ''}.` : shift ? `శ్రుతిని ${k} సెమిటోన్లు ${shift > 0 ? 'పెంచండి' : 'తగ్గించండి'}.` : 'ప్రస్తుత శ్రుతి మీ పరిధి మధ్యలో ఉంది.'}`,
        `ನಿಮ್ಮ ವ್ಯಾಪ್ತಿ ${rr}. ${oct ? `ಒಂದು ಆಕ್ಟೇವ್ ${oct < 0 ? 'ಕೆಳಗೆ' : 'ಮೇಲೆ'} ಹಾಡಿ${shift ? `, ನಂತರ ಶ್ರುತಿಯನ್ನು ${k} ${shift > 0 ? 'ಏರಿಸಿ' : 'ಇಳಿಸಿ'}` : ''}.` : shift ? `ಶ್ರುತಿಯನ್ನು ${k} ಸೆಮಿಟೋನ್ ${shift > 0 ? 'ಏರಿಸಿ' : 'ಇಳಿಸಿ'}.` : 'ಈಗಿನ ಶ್ರುತಿ ನಿಮ್ಮ ವ್ಯಾಪ್ತಿಯ ಮಧ್ಯದಲ್ಲೇ ಇದೆ.'} ${fits ? '' : 'ಮಧುರ ನಿಮ್ಮ ಆರಾಮದಾಯಕ ವ್ಯಾಪ್ತಿಗಿಂತ ವಿಶಾಲವಾಗಿದೆ, ಕೆಲವು ಸ್ವರಗಳು ಅಂಚಿನಲ್ಲಿರುತ್ತವೆ.'}`));
      break;
    }
    case 'explain': {
      const mel = notes.map((n) => n.label).join(' ');
      if (notes.length) add('reference', T(lang, `This phrase has ${notes.length} notes: ${mel}.`, `ఈ పదబంధంలో ${notes.length} స్వరాలు: ${mel}.`, `ಈ ಪದಗುಚ್ಛದಲ್ಲಿ ${notes.length} ಸ್ವರಗಳು: ${mel}.`));
      else noRef();
      if (sec?.lyrics.trim()) add('lyrics', hasIndic(sec.lyrics) ? `${sec.lyrics}\n${translit(sec.lyrics)}` : sec.lyrics);
      add('general', T(lang, 'A phrase is one musical sentence: find the most important word and lean on it slightly, let the end of the phrase relax, and breathe after it.', 'ఒక పదబంధం ఒక సంగీత వాక్యం: ముఖ్యమైన పదాన్ని కొంచెం ఒత్తి పాడండి, చివర్లో మృదువుగా ముగించి శ్వాస తీసుకోండి.', 'ಪದಗುಚ್ಛ ಎಂದರೆ ಒಂದು ಸಂಗೀತ ವಾಕ್ಯ: ಮುಖ್ಯ ಪದಕ್ಕೆ ಸ್ವಲ್ಪ ಒತ್ತು ಕೊಡಿ, ಕೊನೆಯನ್ನು ಮೃದುವಾಗಿ ಮುಗಿಸಿ ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಿ.'));
      add('estimate', T(lang, 'I cannot hear the YouTube recording, so I cannot describe the singer’s style, ornaments (gamakas) or exact timing in it.', 'నేను యూట్యూబ్ రికార్డింగ్‌ను వినలేను, కాబట్టి గాయకుడి శైలి, గమకాలు లేదా ఖచ్చితమైన సమయం గురించి చెప్పలేను.', 'ನಾನು ಯೂಟ್ಯೂಬ್ ರೆಕಾರ್ಡಿಂಗ್ ಕೇಳಲಾರೆ, ಹಾಗಾಗಿ ಗಾಯಕರ ಶೈಲಿ, ಗಮಕಗಳು ಅಥವಾ ನಿಖರ ಸಮಯದ ಬಗ್ಗೆ ಹೇಳಲಾರೆ.'));
      measured();
      break;
    }
    default: {
      add('general', T(lang, 'I can teach line by line, explain the pallavi, show where the melody rises and falls, help with high notes, rhythm and breathing, pronunciation, easier warm-up exercises, and choosing a key. Pick a question below or ask one.',
        'నేను లైన్ వారీగా నేర్పించగలను, పల్లవి, స్వరాల ఆకారం, హై నోట్స్, లయ, శ్వాస, ఉచ్చారణ, సులభమైన వ్యాయామాలు, శ్రుతి ఎంపికలో సహాయం చేయగలను. కింద ఒక ప్రశ్న ఎంచుకోండి.',
        'ನಾನು ಸಾಲು ಸಾಲಾಗಿ ಕಲಿಸಬಲ್ಲೆ, ಪಲ್ಲವಿ, ಸ್ವರಗಳ ಏರಿಳಿತ, ಎತ್ತರದ ಸ್ವರಗಳು, ಲಯ, ಉಸಿರು, ಉಚ್ಚಾರ, ಸುಲಭ ಅಭ್ಯಾಸಗಳು, ಶ್ರುತಿ ಆಯ್ಕೆಯಲ್ಲಿ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ. ಕೆಳಗೆ ಒಂದು ಪ್ರಶ್ನೆ ಆರಿಸಿ ಅಥವಾ ಕೇಳಿ.'));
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
      // This section's recent results are practice history too, so they are only sent when sharing is allowed.
      lastTakes: !share ? [] : sectionAttempts(s, song.id, sec.id).slice(-3).map((a) => ({ score: a.kind === 'free' ? 'not scored (no reference)' : a.analysis.scores.overall, findings: a.feedback.points.filter((p) => p.type === 'measured').map((p) => p.text) })),
    } : null,
    learner: share ? coachContext(s) : null,
  };
}

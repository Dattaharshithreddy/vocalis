import type { Tuning } from '../audio/notes';

export type SkillId = 'pitch' | 'stability' | 'transitions' | 'rhythm' | 'breath' | 'melody';
export const SKILLS: { id: SkillId; name: string; what: string }[] = [
  { id: 'pitch', name: 'Pitch matching', what: 'Landing on the note you hear' },
  { id: 'stability', name: 'Pitch stability', what: 'Holding a note without wobbling or drifting' },
  { id: 'transitions', name: 'Note transitions', what: 'Moving cleanly between notes' },
  { id: 'rhythm', name: 'Rhythm & timing', what: 'Placing sounds evenly on the beat' },
  { id: 'breath', name: 'Sustain length', what: 'How long you can hold a steady note on one breath' },
  { id: 'melody', name: 'Melodies', what: 'Putting pitch and timing together in phrases' },
];

/** 'free' = singing with no reference melody: the voice is measured but never compared with a target. */
export type ExerciseKind = 'pitch' | 'sustain' | 'melody' | 'rhythm' | 'glide' | 'range' | 'free';

/** One step of a pattern, relative to the exercise's base note. semi = null is a rest. */
export interface Step { semi: number | null; beats: number; label?: string }

/** A serialisable exercise description, independent of the singer's range. */
export interface ExerciseSpec {
  id: string;
  title: string;
  skill: SkillId;
  kind: ExerciseKind;
  level: number;
  instructions: string;
  tip?: string;
  steps?: Step[];
  bpm?: number;
  /** Target hold time for sustain exercises, seconds. */
  holdSec?: number;
  /** In-tune window in cents (± around the target). */
  tolerance?: number;
  /** 'home' = fitted to the singer's comfortable range, 'tonic' = starts on their chosen Sa,
   *  'absolute' = steps are relative to `absoluteMidi` (note-name / MIDI references). */
  anchor?: 'home' | 'tonic' | 'absolute';
  absoluteMidi?: number;
  /** Free singing (no reference): how long to record, seconds. */
  durationSec?: number;
  /** The take was recorded while other audio (e.g. a YouTube video) played through speakers. */
  bleedRisk?: boolean;
  /** Where the target melody came from, shown with the results. */
  referenceLabel?: string;
  /** Extra transposition in semitones (song key changes). */
  shift?: number;
  /** Glide exercises: semitone span to cover. */
  minSpan?: number;
  /** Use swara labels and the swara tuning setting. */
  swara?: boolean;
}

export interface TargetNote { midi: number; start: number; dur: number; label: string }

/** A spec resolved to concrete pitches and times for one singer. */
export interface Exercise {
  spec: ExerciseSpec;
  targets: TargetNote[];
  /** Timed exercises follow a count-in and a fixed timeline. */
  timed: boolean;
  totalSec: number;
  beatSec: number;
  /** Expected onset times (rhythm exercises). */
  beatTimes: number[];
  tolerance: number;
  baseMidi: number | null;
  tuning: Tuning;
  /** Swara exercises with ornament-tolerant scoring on: oscillations around a swara are averaged before scoring. */
  ornamentTolerant?: boolean;
  /** Measured round-trip audio delay of this device (Settings → calibrate), if known. */
  deviceLatencyMs?: number | null;
}

export interface NoteResult {
  label: string;
  targetMidi: number;
  frames: number;
  voicedPct: number;
  medianCents: number;
  meanAbsCents: number;
  inTunePct: number;
  stabilityCents: number;
  driftCentsPerSec: number;
  firstHalfCents: number;
  secondHalfCents: number;
  onsetMs: number | null;
  heldSec: number;
  /** Regular pitch oscillation found on this note (4–8 Hz). Steadiness is then measured on its centre line. */
  vibrato?: { rateHz: number; depthCents: number } | null;
  /** True when oscillations were averaged out (vibrato, or ornament-tolerant swara scoring). */
  centreLine?: boolean;
}

export interface RhythmResult {
  expected: number;
  matched: number;
  extra: number;
  /** Offsets of matched onsets after removing the constant delay. */
  offsetsMs: number[];
  /** Constant delay (your reaction + device latency; cannot be separated). */
  meanOffsetMs: number;
  jitterMs: number;
  /** >0 = gradually later (dragging), <0 = gradually earlier (rushing). */
  trendMsPerBeat: number;
  /** With a calibrated device delay: how early (<0) or late (>0) you were, with the device's delay removed. */
  absoluteOffsetMs?: number | null;
}

export type Confidence = 'high' | 'medium' | 'low';
export interface Quality {
  voicedFrames: number;
  voicedRatio: number;
  meanClarity: number;
  noiseFloor: number;
  snrDb: number | null;
  clippedPct: number;
  frameMs: number;
  confidence: Confidence;
  notes: string[];
}

export interface Scores {
  pitch: number | null;
  stability: number | null;
  timing: number | null;
  duration: number | null;
  overall: number;
}

export interface Analysis {
  kind: ExerciseKind;
  reliable: boolean;
  quality: Quality;
  notes: NoteResult[];
  rhythm?: RhythmResult;
  range?: { lowMidi: number; highMidi: number; medianMidi: number; spanSemis: number };
  /** Free singing: the notes the singer actually held, in order (measured from the microphone only). */
  segments?: SungSegment[];
  /** Whole octaves the singer was away from the written target (0 = same octave). */
  octaveShift: number;
  latencyMs: number;
  scores: Scores;
  summary: { medianCents: number | null; meanAbsCents: number | null; inTunePct: number | null; stabilityCents: number | null; heldSec: number | null };
  pass: boolean;
}

export interface SungSegment { midi: number; start: number; dur: number; stabilityCents: number }

export interface FeedbackPoint { type: 'measured' | 'tip' | 'caution' | 'good'; text: string }
export interface Feedback { headline: string; points: FeedbackPoint[]; focus: SkillId | null }

/** What gets persisted for each attempt. No audio is stored. */
export interface AttemptRecord {
  id: string;
  ts: number;
  exerciseId: string;
  title: string;
  skill: SkillId;
  kind: ExerciseKind;
  level: number;
  source: string; // 'studio' | 'lesson:<id>' | 'song:<id>' | 'assessment'
  targetLabel: string;
  practiceSec: number;
  analysis: Analysis;
  feedback: Feedback;
}

export interface SkillState { mastery: number; level: number; attempts: number; recent: { score: number; level: number; ts: number }[] }

export interface Profile {
  name: string;
  experience: string | null;
  knowledge: string | null;
  styles: string[];
  languages: string[];
  dailyMinutes: number | null;
  goals: string;
  /** Measured only — never assumed. */
  range: { lowMidi: number; highMidi: number; measuredAt: number } | null;
  homeMidi: number | null;
  tonicMidi: number | null;
  assessedAt: number | null;
}

export interface Settings {
  theme: 'dark' | 'light';
  tuning: Tuning;
  headphones: boolean;
  shareHistoryWithCoach: boolean;
  restReminderMin: number;
  difficultyOverride: Partial<Record<SkillId, number>>;
  /** Extra explanation languages shown under the English text ('te' Telugu, 'kn' Kannada). */
  explainLangs: ('te' | 'kn')[];
  /** Score swara exercises on the centre of oscillations (gamaka-tolerant). Does not judge whether a gamaka is correct. */
  gamakaTolerant: boolean;
  tanpura: { first: 'pa' | 'ma' | 'ni'; cycleSec: number; volume: number; fineCents: number };
  /** Daily practice reminder, local time 'HH:MM', or null for off. */
  reminderTime: string | null;
  /** Once a day, ask GitHub whether a newer Vocalis release exists. */
  checkUpdates: boolean;
  /** Your own hosted Vocalis server for the AI coach (needed on Android), e.g. https://my-vocalis.onrender.com. Null = same origin. */
  coachServer: string | null;
  /** Access code for that server, if it requires one. Stored only on this device. */
  coachAccessCode: string | null;
  /** Measured audio delay of this device in ms (speaker → microphone), or null if not calibrated. */
  latencyMs: number | null;
  /** Private sync key (stays on this device; never sent to any server). */
  syncKey: string | null;
  /** Sync automatically when the app opens and after practice. */
  autoSync: boolean;
  lastSyncAt: number | null;
}

export interface SongPhrase { name: string; steps: Step[]; lyric?: string }
export interface Song {
  id: string;
  title: string;
  origin: 'original' | 'public-domain' | 'traditional' | 'user';
  style: string;
  description: string;
  bpm: number;
  swara: boolean;
  phrases: SongPhrase[];
}

export interface ChatMessage { role: 'user' | 'coach'; text: string; ts: number; source?: string }

export interface AppState {
  version: 1;
  onboarded: boolean;
  profile: Profile;
  settings: Settings;
  skills: Record<SkillId, SkillState>;
  attempts: AttemptRecord[];
  lessons: Record<string, { passes: Record<string, number>; checks: Record<string, boolean>; completedAt: number | null }>;
  songs: Song[];
  songKeys: Record<string, { shift: number; tempo: number }>;
  chat: ChatMessage[];
  /** Concept lessons read and checked. */
  concepts: Record<string, { done: boolean; ts: number }>;
  /** Ear-training results (best score out of 10). */
  ear: Record<string, { best: number; plays: number; last: number; ts: number }>;
  /** Songs learned from YouTube links. Only IDs, timestamps and the learner's own notation are stored — never media. */
  ytSongs: YtSong[];
  /** Teacher phrases for the gamaka check: pitch contours (cents above Sa, numbers only — never audio). */
  gamakaRefs: GamakaRef[];
  /** Ids of deleted songs/sections/phrases, so sync does not bring them back. */
  tombstones: string[];
}

export interface GamakaRef { id: string; name: string; saMidi: number; rate: number; cents: number[]; createdAt: number }

export type ReferenceSource = 'none' | 'swara' | 'notes' | 'midi';
export interface SectionReference {
  source: ReferenceSource;
  /** What the learner typed (swara or note names). For MIDI, a summary. */
  text: string;
  steps: Step[];
  bpm: number;
  /** For 'notes' and 'midi': absolute MIDI of the first sounding note. Swaras are relative to Sa. */
  absoluteMidi?: number;
  /** Seconds after the section start at which the reference's first note begins in the video (for sing-along sync). */
  videoOffsetSec?: number;
  /** Shown everywhere the reference is used, e.g. "Swara notation you entered on 12 Nov". */
  provenance: string;
  updatedAt: number;
}
export interface YtSection {
  id: string;
  label: string;
  start: number;
  end: number;
  reference: SectionReference | null;
  /** Words for this line, typed by the learner (optional). Never fetched or scraped. */
  lyrics: string;
  notes: string;
  createdAt: number;
}
export interface YtSong {
  id: string;
  videoId: string;
  title: string;
  author: string | null;
  /** True when the title came from YouTube's oEmbed metadata; false when typed by the learner. */
  titleFromYouTube: boolean;
  language: 'te' | 'kn' | 'en' | 'other';
  embeddable: 'unknown' | 'yes' | 'no';
  sections: YtSection[];
  addedAt: number;
  lastPracticedAt: number | null;
}

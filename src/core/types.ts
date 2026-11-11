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

export type ExerciseKind = 'pitch' | 'sustain' | 'melody' | 'rhythm' | 'glide' | 'range';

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
  /** 'home' = fitted to the singer's comfortable range, 'tonic' = starts on their chosen Sa. */
  anchor?: 'home' | 'tonic';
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
  /** Whole octaves the singer was away from the written target (0 = same octave). */
  octaveShift: number;
  latencyMs: number;
  scores: Scores;
  summary: { medianCents: number | null; meanAbsCents: number | null; inTunePct: number | null; stabilityCents: number | null; heldSec: number | null };
  pass: boolean;
}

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
}

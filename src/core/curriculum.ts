/**
 * The Vocalis curriculum. Every lesson has an objective, an explanation, a demonstration to listen to,
 * measured exercises with required passing repetitions, optional self-checks (clearly not measured),
 * completion criteria and a next step.
 */
import { ex, generateExercise } from './exercises';
import { parseSwaraLine } from './songs';
import type { AppState, ExerciseSpec } from './types';

export type Pathway = 'beginner' | 'intermediate' | 'advanced' | 'mastery' | 'carnatic' | 'hindustani';
export interface LessonItem { key: string; spec: ExerciseSpec; reps: number; note?: string }
export interface Lesson {
  id: string; pathway: Pathway; number: number; title: string; minutes: number;
  objective: string; explain: string[]; demo: string;
  items: LessonItem[];
  /** Things only the learner can judge. Shown as "self-check — not measured". */
  checks: { key: string; text: string }[];
  criteria: string; next: string;
}

const it = (spec: ExerciseSpec, reps: number, note?: string): LessonItem => ({ key: spec.id, spec, reps, note });
const g = generateExercise;

export const LESSONS: Lesson[] = [
  // ------------------------------------------------------------------ Beginner
  {
    id: 'b01', pathway: 'beginner', number: 1, title: 'Understanding pitch and notes', minutes: 6,
    objective: 'Know what “higher”, “lower”, “flat” and “sharp” mean, and find the notes that are comfortable for your voice.',
    explain: [
      'Pitch is how high or low a sound is. Physically it is the speed of vibration, measured in hertz (Hz): the A above middle C vibrates 440 times a second.',
      'Music names pitches with letters (A to G) plus an octave number, so A3 is one octave below A4 and vibrates exactly half as fast (220 Hz).',
      'The distance between neighbouring piano keys is a semitone, and each semitone is divided into 100 cents. When Vocalis says you are “20 cents flat” you are a fifth of a semitone below the target — close, but audibly under.',
      'Before any exercise, Vocalis needs to know which notes are easy for you. It never guesses: the first exercise simply listens to your relaxed speaking-pitch “ahh” and a small slide below and above it.',
    ],
    demo: 'Press Listen on each exercise to hear its reference tone. These are synthesizer tones that mark the pitch — they are not a human voice.',
    items: [it(ex.range(), 1, 'Sets the comfortable span every later exercise is placed in.'), it(ex.match(0, 1, 'b01-home'), 1)],
    checks: [{ key: 'hilo', text: 'I played two different reference notes and could tell which one was higher.' }],
    criteria: 'Range check recorded, and your home note matched once with a score of 70 or more.',
    next: 'Lesson 2 turns matching one note into a reliable habit.',
  },
  {
    id: 'b02', pathway: 'beginner', number: 2, title: 'Matching a single note', minutes: 8,
    objective: 'Sing back one reference note within 50 cents, repeatedly.',
    explain: [
      'Matching pitch is a loop between ear and voice: hear the note, imagine it, sing, compare, adjust. Most “off-key” singing is a skipped step in that loop — usually singing before the note is clearly imagined.',
      'Use this routine every time: listen to the whole reference; stay silent for one second and hear it in your head; sing softly on “ahh”; watch the line. If the line is under the band, glide up slowly until it sits inside.',
      'Gliding to find the note is not cheating. Over days, the glide gets shorter until you land on the note directly.',
    ],
    demo: 'Listen to the reference, then use the live line: the green band is the target, your voice is the moving trace.',
    items: [it(ex.match(0, 1, 'b02-home'), 3), it(ex.match(2, 1, 'b02-up2'), 2)],
    checks: [],
    criteria: 'Home note matched three times and a second note twice, each scoring 70 or more.',
    next: 'Lesson 3 trains your ear to hold a note in memory before you sing it.',
  },
  {
    id: 'b03', pathway: 'beginner', number: 3, title: 'Listening and reproducing notes', minutes: 8,
    objective: 'Reproduce notes above and below your home note from memory, without the reference sounding while you sing.',
    explain: [
      'Now the notes move. Each one is a few semitones away from your home note, in either direction.',
      'Do not sing along with the reference. Let it finish, count “one-two” silently while replaying it in your mind, and only then sing. That short silence is where pitch memory is built.',
      'If you miss, look at whether you were flat or sharp and by how much, play the reference again and correct in that direction. A measured miss followed by a correction teaches more than a lucky hit.',
    ],
    demo: 'Each exercise plays a single reference tone at a new pitch.',
    items: [it(ex.match(-2, 1, 'b03-down2'), 2), it(ex.match(3, 1, 'b03-up3'), 2), it(ex.match(5, 2, 'b03-up5'), 2)],
    checks: [{ key: 'silent', text: 'I waited and imagined each note before singing it.' }],
    criteria: 'Three different notes matched twice each.',
    next: 'Lesson 4 is about keeping a note still once you have found it.',
  },
  {
    id: 'b04', pathway: 'beginner', number: 4, title: 'Pitch stability', minutes: 8,
    objective: 'Hold a note for 5 seconds with less than about ±25 cents of wobble.',
    explain: [
      'Finding a note and keeping it are different skills. Stability is measured as how much your pitch spreads around its centre once the note has settled, and whether it slowly drifts up or down.',
      'Steady notes come from steady air and steady volume. Sing at a medium-soft level, and think of the sound travelling forward in a straight line rather than being pushed.',
      'Drifting downward near the end is very common. If Vocalis reports a downward slide, shorten the note, sing a little softer, and keep the last second as bright as the first.',
    ],
    demo: 'The reference is one long, level tone. Your goal is a flat line inside the band.',
    items: [it(ex.sustain(3, 1, 'stability', 'b04-3s'), 2), it(ex.sustain(5, 2, 'stability', 'b04-5s'), 2)],
    checks: [],
    criteria: 'Two steady 3-second notes and two steady 5-second notes.',
    next: 'Lesson 5 looks at the breath that powers a steady note.',
  },
  {
    id: 'b05', pathway: 'beginner', number: 5, title: 'Breath management', minutes: 8,
    objective: 'Breathe low and quietly, and release air evenly enough to sustain a note for 6 seconds.',
    explain: [
      'Singing uses a slower, more even out-breath than speaking. Stand or sit tall, let your shoulders stay down, and let the breath come in low so that your belly and lower ribs widen. A quiet breath is usually a relaxed one.',
      'Try it without sound first: breathe in for 3 counts, then hiss “sss” evenly for 8 counts. The hiss should be as loud at count 8 as at count 1.',
      'Vocalis cannot see or measure your breathing. What it can measure is the result: how long you hold a steady pitch on one breath. Treat that number as a rough proxy, not as a breathing score.',
    ],
    demo: 'Listen to the length of the reference, breathe in calmly, then sing.',
    items: [it(ex.sustain(4, 1, 'breath', 'b05-4s'), 2), it(ex.sustain(6, 2, 'breath', 'b05-6s'), 2)],
    checks: [
      { key: 'hiss', text: 'I did the silent in-3, hiss-8 exercise three times with an even hiss.' },
      { key: 'shoulders', text: 'My shoulders stayed relaxed and low while I breathed in.' },
    ],
    criteria: 'Two 4-second and two 6-second holds, plus the hiss exercise.',
    next: 'Lesson 6 builds a short warm-up you can use every day.',
  },
  {
    id: 'b06', pathway: 'beginner', number: 6, title: 'Gentle vocal warm-ups', minutes: 7,
    objective: 'Learn a 3-minute warm-up routine that you use before every practice.',
    explain: [
      'A warm-up is light, quiet, and gets the voice moving through easy pitches before anything demanding. Two minutes of gentle sound beats ten minutes of pushing.',
      'The routine: (1) hum “mmm” on your home note for a few seconds, lips closed and loose; (2) lip trills or a soft “oo” sliding slowly up and down like a siren; (3) the same siren a little wider, only as far as it stays easy.',
      'Singing should never hurt. If you feel pain, scratchiness or strain, stop, rest and drink some water. If hoarseness or discomfort lasts more than a couple of weeks, see a doctor or a qualified voice specialist — an app cannot assess that.',
    ],
    demo: 'There is no fixed target for the siren: the display simply shows the path your voice takes.',
    items: [it(ex.match(0, 1, 'b06-hum'), 1, 'Hum this one with closed lips instead of “ahh”.'), it(ex.glide(5, 'b06-siren'), 2), it(ex.glide(7, 'b06-siren-wide'), 1)],
    checks: [{ key: 'easy', text: 'Everything in this warm-up felt easy and free of strain.' }],
    criteria: 'One hummed match and three smooth sirens.',
    next: 'Lesson 7 connects notes together smoothly.',
  },
  {
    id: 'b07', pathway: 'beginner', number: 7, title: 'Smooth transitions between notes', minutes: 9,
    objective: 'Move between neighbouring notes in time and land each one inside the target band.',
    explain: [
      'Melodies are made of moves between notes. A clean move arrives on the new note on time and settles quickly, without overshooting or sagging.',
      'These patterns use a count-in of four clicks, then a moving line that shows exactly when to change notes. Sing “la” and keep the air flowing through the change — do not stop the sound between notes.',
      'After each take, Vocalis tells you which notes were furthest off and whether the higher ones tend to run flat. Fix the worst note first.',
    ],
    demo: 'Press Listen to hear the pattern at tempo; use Slow to hear it at 70% speed.',
    items: [it(g('transitions', 1), 2), it(g('transitions', 2, 0), 2), it(g('transitions', 2, 1), 1)],
    checks: [],
    criteria: 'Five passing takes across three stepwise patterns.',
    next: 'Lesson 8 isolates rhythm so that timing gets its own attention.',
  },
  {
    id: 'b08', pathway: 'beginner', number: 8, title: 'Rhythm and timing', minutes: 8,
    objective: 'Place eight sounds evenly on a steady beat, within about ±40 ms.',
    explain: [
      'Rhythm is when sounds start. The beat is the steady pulse you would tap your foot to; tempo is how fast it goes, in beats per minute (bpm).',
      'In these exercises pitch is ignored. You say a short “ta” on each marker and Vocalis measures the start of each sound. It reports evenness (how tightly your sounds follow a regular pulse) and whether you gradually rush or drag.',
      'Your device adds an unknown delay between the click you hear and the sound it records. Vocalis removes any constant offset before scoring, so only your evenness counts.',
    ],
    demo: 'Listen plays the clicks you should line up with. During recording the click is silent unless you enable “I am using headphones” in Settings — otherwise the microphone would hear the click instead of you.',
    items: [it(g('rhythm', 1), 2), it(g('rhythm', 2), 2)],
    checks: [{ key: 'tap', text: 'I kept a small physical pulse (tap or nod) going through the exercise.' }],
    criteria: 'Two takes of four beats and two takes of eight beats, each scoring 70 or more.',
    next: 'Lesson 9 covers the shape of the sound: vowels, hum and consonants.',
  },
  {
    id: 'b09', pathway: 'beginner', number: 9, title: 'Resonance and articulation', minutes: 9,
    objective: 'Keep pitch steady while changing vowels, and start consonants crisply on the beat.',
    explain: [
      'Resonance is how the sound is shaped after it leaves the vocal folds. A simple way to explore it: hum “mmm”, notice any buzzing around the lips and nose, then open to “mah” while trying to keep that same easy buzz.',
      'Articulation is the clarity of vowels and consonants. Sing “ah – eh – ee – oh – oo” on one note: the jaw stays loose, the tongue and lips do the work, and the pitch should not move as the vowel changes.',
      'Honest limit: Vocalis measures pitch and timing, not tone quality. The exercises below check that your pitch stays steady through vowel changes and that your consonants land on time. The feel of resonance is yours to observe.',
    ],
    demo: 'One sustained reference tone for the vowel chain; clicks for the consonant exercise.',
    items: [
      it(ex.sustain(5, 2, 'stability', 'b09-vowels'), 2, 'Sing “ah-eh-ee-oh-oo” slowly across the hold, keeping the line flat.'),
      it(ex.rhythm('b09-consonants', 'Crisp consonants', [1, 1, 1, 1, 1, 1, 1, 1], 76, 2), 2, 'Alternate “ta” and “pa”.'),
    ],
    checks: [
      { key: 'buzz', text: 'I hummed, opened to “mah”, and noticed where I felt vibration (self-observation).' },
      { key: 'jaw', text: 'My jaw stayed loose while the vowels changed.' },
    ],
    criteria: 'Two steady vowel chains and two crisp consonant takes.',
    next: 'Lesson 10 combines pitch and rhythm in short tunes.',
  },
  {
    id: 'b10', pathway: 'beginner', number: 10, title: 'Singing short melodies', minutes: 10,
    objective: 'Sing two short original melodies with correct pitches and timing.',
    explain: [
      'A melody is pitch and rhythm together. Learn it in the order ears learn best: listen to the whole thing twice, sing it slowly, then at tempo.',
      'If one note keeps missing, do not repeat the whole tune. Use Slow, and practise only the move into that note until it lands twice in a row.',
      'Timing is scored relative to your own average delay, so focus on changing notes when the line reaches each bar.',
    ],
    demo: 'Listen at full speed, then Slow. The note names are shown on the bars.',
    items: [it(g('melody', 1), 2), it(g('melody', 2), 2)],
    checks: [],
    criteria: 'Each melody passed twice.',
    next: 'Lesson 11 adds expression on top of accurate notes.',
  },
  {
    id: 'b11', pathway: 'beginner', number: 11, title: 'Expressive singing', minutes: 9,
    objective: 'Change volume and phrasing on purpose without losing pitch accuracy.',
    explain: [
      'Expression is deliberate variation: louder and softer, smooth or detached, where you breathe, which word you lean on. It only works when the notes underneath stay true.',
      'Take the melody you already know and sing it three ways: quietly as if not to wake someone; warmly and fuller; then starting soft and growing to the highest note before relaxing.',
      'Vocalis does not score expression — that is a musical judgment, and yours to make. It checks that your pitch stays accurate while you vary the delivery, which is the hard part.',
    ],
    demo: 'The reference plays the notes plainly. The shaping is up to you.',
    items: [it({ ...g('melody', 2), id: 'b11-soft', title: 'Little hill — sung softly' }, 1), it({ ...g('melody', 2), id: 'b11-grow', title: 'Little hill — grow to the top note' }, 1), it({ ...g('melody', 3), id: 'b11-valley' }, 1)],
    checks: [
      { key: 'three', text: 'I sang the phrase in three clearly different ways.' },
      { key: 'breath', text: 'I chose where to breathe before singing, instead of running out.' },
    ],
    criteria: 'Three passing takes while varying volume and phrasing.',
    next: 'Lesson 12 moves these skills into real songs.',
  },
  {
    id: 'b12', pathway: 'beginner', number: 12, title: 'Applying the skills to songs', minutes: 12,
    objective: 'Learn a complete short song phrase by phrase and perform it end to end.',
    explain: [
      'Songs are learned in pieces. In Songs mode each tune is split into phrases: listen, sing it slowly, record, look at which notes missed, repeat the weak phrase, then join the phrases.',
      'Pick a key that suits you. Vocalis places every song inside your measured comfortable range and lets you nudge it up or down a semitone at a time.',
      'The phrases below come from a well-known public-domain tune. When they pass, open Songs and perform the whole thing — or try a sarali varisai if you are learning Carnatic music.',
    ],
    demo: 'Listen to each phrase; Slow plays it at 70% speed.',
    items: [
      it(ex.pattern('b12-p1', 'Song phrase 1', [0, 0, 7, 7, 9, 9, 7], [1, 1, 1, 1, 1, 1, 2], 84, 2, 'melody'), 2),
      it(ex.pattern('b12-p2', 'Song phrase 2', [5, 5, 4, 4, 2, 2, 0], [1, 1, 1, 1, 1, 1, 2], 84, 2, 'melody'), 2),
    ],
    checks: [{ key: 'song', text: 'I performed one full song in Songs mode.' }],
    criteria: 'Both phrases passed twice and one full song performed.',
    next: 'You have finished the beginner pathway. Continue with the intermediate lessons, and keep using Practice Studio for daily adaptive work.',
  },
  // ------------------------------------------------------------------ Intermediate
  {
    id: 'i01', pathway: 'intermediate', number: 1, title: 'Intervals: thirds and fifths', minutes: 10,
    objective: 'Sing skips of a third and a fifth accurately, not just neighbouring steps.',
    explain: [
      'An interval is the distance between two notes. Steps are easy to feel; skips need a clear mental target because the voice cannot slide through the notes in between.',
      'A major third (4 semitones) is the first two notes of many bugle calls; a perfect fifth (7 semitones) is the wide, open leap. Hear the top note before you leave the bottom one.',
      'Tolerance tightens here to ±40 cents, so near misses that passed earlier now show up.',
    ],
    demo: 'Listen for the size of each skip before singing.',
    items: [it(g('transitions', 3, 0), 2), it(g('transitions', 3, 1), 2), it(g('transitions', 4, 1), 1)],
    checks: [], criteria: 'Five passing takes across thirds, the triad and the fifth.',
    next: 'Next: longer phrases and planning your breath.',
  },
  {
    id: 'i02', pathway: 'intermediate', number: 2, title: 'Longer phrases and breath planning', minutes: 10,
    objective: 'Sustain 8 seconds steadily and carry a ten-note phrase on planned breaths.',
    explain: [
      'Longer phrases are won before they start: a calm, low breath and a decision about where the next breath goes.',
      'Do not try to save air by singing weakly; an even, moderate flow lasts longer than a held-back one.',
      'If the end of the phrase sinks flat, shorten the phrase by one note, get it right, then add the note back.',
    ],
    demo: 'Listen to the full phrase and mark your breath point.',
    items: [it(ex.sustain(8, 3, 'breath', 'i02-8s'), 2), it(g('melody', 3), 2)],
    checks: [{ key: 'plan', text: 'I decided my breath points before each take.' }],
    criteria: 'Two 8-second holds and two passing takes of the phrase.',
    next: 'Next: rhythm with long and short notes.',
  },
  {
    id: 'i03', pathway: 'intermediate', number: 3, title: 'Rhythm with long and short notes', minutes: 9,
    objective: 'Keep an even pulse through mixed note lengths and eighth notes.',
    explain: [
      'When note lengths change, the pulse underneath must not. Count the beat silently (“1-and-2-and”) and place sounds on the counts.',
      'Long notes tempt you to come in early on the next sound; short notes tempt you to rush. Vocalis reports both as a drift in milliseconds per beat.',
    ],
    demo: 'Listen to the click pattern first; the markers show long and short gaps.',
    items: [it(g('rhythm', 3), 2), it(g('rhythm', 4), 2)],
    checks: [], criteria: 'Two passing takes of each pattern.',
    next: 'Next: swara foundations for Indian classical singing.',
  },
  {
    id: 'i04', pathway: 'intermediate', number: 4, title: 'Swara foundations', minutes: 12,
    objective: 'Sing the seven swaras from your own Sa, ascending and descending, in Mayamalavagowla and Mohanam.',
    explain: [
      'Indian classical music names notes relative to a tonic you choose: Sa. Ri, Ga, Ma, Pa, Dha and Ni are positions above it, so the same exercise works in any key. Set your Sa in Settings; Vocalis suggests one from your measured range.',
      'Carnatic students traditionally begin with sarali varisai in the raga Mayamalavagowla (S r G m P d N S). Mohanam (S R G P D S) is a five-note raga heard in countless Telugu songs.',
      'Swara positions are not always the same as piano tuning. In Settings you can switch swara exercises between equal temperament and a just-intonation tuning based on simple ratios from Sa. Gamakas (the oscillations that give ragas their character) are not evaluated; here you are training plain, steady swara positions.',
    ],
    demo: 'Listen to the scale from your Sa. Sing the swara names.',
    items: [
      it(ex.swara('i04-mmg-up', 'Mayamalavagowla — arohana', [0, 1, 4, 5, 7, 8, 11, 12], 2, 72, 3), 2),
      it(ex.swara('i04-mmg-down', 'Mayamalavagowla — avarohana', [12, 11, 8, 7, 5, 4, 1, 0], 2, 72, 3), 2),
      it(ex.swara('i04-mohanam', 'Mohanam — up and down', [0, 2, 4, 7, 9, 12, 9, 7, 4, 2, 0], 2, 76, 3), 1),
    ],
    checks: [], criteria: 'Five passing takes across the two ragas.',
    next: 'Continue with the varisai in Songs mode, then the advanced pathway.',
  },
  // ------------------------------------------------------------------ Advanced
  {
    id: 'a01', pathway: 'advanced', number: 1, title: 'Scale agility', minutes: 10,
    objective: 'Sing a full major scale and an octave arpeggio at tempo within ±30 cents.',
    explain: [
      'Agility is accuracy at speed. Each note now lasts less than a second, so there is no time to slide into it.',
      'Practise at Slow until the take passes, then at tempo. Speed built on inaccurate notes just makes the inaccuracy faster.',
    ],
    demo: 'Listen at tempo and at Slow.',
    items: [it(g('transitions', 4, 0), 2), it(g('transitions', 5), 2)],
    checks: [], criteria: 'Two passing takes each of the arpeggio and the scale.',
    next: 'Next: precision tuning.',
  },
  {
    id: 'a02', pathway: 'advanced', number: 2, title: 'Precision tuning', minutes: 10,
    objective: 'Match and hold notes within ±25 cents for 12 seconds.',
    explain: [
      'At ±25 cents the band is half as wide as where you started. This is where good amateur intonation lives.',
      'Listen for “beating”: when two close pitches sound together you hear a slow pulsing that disappears when they agree. With headphones on, enable the guide tone in Settings and tune until the beating stops.',
    ],
    demo: 'One reference tone; a narrow band.',
    items: [it(g('pitch', 5, 0), 2), it(g('pitch', 5, 1), 2), it(g('stability', 5), 1)],
    checks: [], criteria: 'Four precise matches and one 12-second steady note.',
    next: 'Next: advanced melody and syncopation.',
  },
  {
    id: 'a03', pathway: 'advanced', number: 3, title: 'Wide melodies and syncopation', minutes: 12,
    objective: 'Perform a thirteen-note melody spanning an octave, and an off-beat rhythm.',
    explain: [
      'Wide melodies combine everything: leaps, sustained tones, breath planning and timing.',
      'Syncopation places sounds between the beats. Keep the main pulse in your body and let the off-beat sounds fall in the gaps.',
    ],
    demo: 'Listen several times before the first take.',
    items: [it(g('melody', 4), 1), it(g('melody', 5), 2), it(g('rhythm', 5), 2)],
    checks: [], criteria: 'Five passing takes.',
    next: 'Move on to the Mastery pathway.',
  },
  // ------------------------------------------------------------------ Mastery
  {
    id: 'm01', pathway: 'mastery', number: 1, title: 'Dynamic control without losing pitch', minutes: 10,
    objective: 'Grow from soft to loud and back on one note while the pitch stays within ±25 cents.',
    explain: [
      'This classical exercise (messa di voce) is a test of complete control: start very softly, swell to a full sound, then fade back — all on one breath and one pitch.',
      'Most singers drift sharp as they get louder and flat as they get softer. Vocalis measures pitch steadiness through the whole note, so any drift shows up immediately.',
      'Keep it healthy: the loudest point should feel full, never shouted. If it strains, make the peak softer.',
    ],
    demo: 'The reference is a single steady tone. The swell is yours to create.',
    items: [
      it({ ...ex.sustain(8, 5, 'stability', 'm01-swell'), title: 'Swell on one note (8 s)', instructions: 'Soft → loud → soft over eight seconds on “ah”, keeping the pitch line perfectly flat.', tolerance: 25 }, 3),
    ],
    checks: [{ key: 'healthy', text: 'The loudest point felt full and free, never forced.' }],
    criteria: 'Three passing 8-second swells at ±25 cents.',
    next: 'Next: agility at full tempo.',
  },
  {
    id: 'm02', pathway: 'mastery', number: 2, title: 'Agility at speed', minutes: 10,
    objective: 'Sing a fast two-octave-style run cleanly with every note inside ±25 cents.',
    explain: [
      'Agility is the ability to move quickly and precisely. In Carnatic music it underpins brighas; in Western singing, runs and coloratura.',
      'Speed comes from accuracy, not effort. Practise slowly until the take passes, then increase tempo. Keep the sound light.',
    ],
    demo: 'Listen at Slow first, then at full tempo.',
    items: [
      it(ex.pattern('m02-run', 'Fast scale run', [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0], 0.5, 96, 5, 'transitions', { tolerance: 25 }), 2),
      it(ex.pattern('m02-arp', 'Arpeggio with turn', [0, 4, 7, 12, 14, 12, 7, 4, 0], [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 2], 96, 5, 'transitions', { tolerance: 25 }), 2),
    ],
    checks: [], criteria: 'Two passing takes of each run.',
    next: 'Next: precise swaras in just intonation.',
  },
  {
    id: 'm03', pathway: 'mastery', number: 3, title: 'Precision swaras', minutes: 12,
    objective: 'Sing the Mayamalavagowla and Mohanam scales within ±25 cents of their positions.',
    explain: [
      'Switch the swara tuning in Settings to just intonation for this lesson. Positions such as Ga₃ sit about 14 cents lower than on a keyboard; a trained ear hears that as sweeter against the drone.',
      'This lesson checks plain swara positions only. Gamakas — the oscillations that give ragas their life — are beyond what Vocalis measures; learn them with a teacher.',
    ],
    demo: 'Listen to each scale from your Sa.',
    items: [
      it(ex.swara('m03-mmg', 'Mayamalavagowla, up and down', [0, 1, 4, 5, 7, 8, 11, 12, 11, 8, 7, 5, 4, 1, 0], 1, 84, 5, { tolerance: 25 }), 2),
      it(ex.swara('m03-mohanam', 'Mohanam, two octaves of phrases', [0, 2, 4, 7, 9, 12, 9, 7, 4, 2, 0], 1, 88, 5, { tolerance: 25 }), 2),
    ],
    checks: [{ key: 'just', text: 'I tried both equal and just tuning and listened for the difference.' }],
    criteria: 'Two passing takes of each scale.',
    next: 'Final lesson: performance consistency.',
  },
  {
    id: 'm04', pathway: 'mastery', number: 4, title: 'Performance consistency', minutes: 15,
    objective: 'Perform a full song and a long melody at ±25 cents, three times each, without a failed take in between.',
    explain: [
      'Mastery is not one great take — it is doing it every time. Professionals are judged by their worst performance, not their best.',
      'Perform each piece three times in a row. If one fails, start the count again. Watch whether your scores stay consistent; consistency is the mark of mastery.',
      'From here, keep a daily routine in Practice Studio, learn real repertoire in Songs, and work with a human teacher on tone, style and expression.',
    ],
    demo: 'Listen once, then perform.',
    items: [
      it({ ...g('melody', 5), id: 'm04-lantern', tolerance: 25 }, 3),
      it({ ...ex.pattern('m04-twinkle', 'Full song: Twinkle (all lines)', [0, 0, 7, 7, 9, 9, 7, 5, 5, 4, 4, 2, 2, 0], [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 2], 96, 5, 'melody'), tolerance: 25 }, 3),
      it({ ...g('breath', 5), id: 'm04-hold' }, 1),
    ],
    checks: [{ key: 'teacher', text: 'I have a plan for ongoing growth (daily practice, repertoire, and ideally a teacher).' }],
    criteria: 'Three passing performances of each piece and one 14-second hold.',
    next: 'You have completed the Vocalis curriculum. Keep your skills above 80% mastery — that is the final stage of the journey.',
  },
];

// ------------------------------------------------------------------ Carnatic path (abhyasa gana)
// Traditional order: sarali varisai → janta varisai → alankaram → ragas. Patterns follow common
// published teaching versions in Mayamalavagowla; schools differ in details, so check with your teacher.
const swl = (id: string, title: string, line: string, bpm: number, level: number, extra: Partial<ExerciseSpec> = {}): ExerciseSpec => {
  const steps = parseSwaraLine(line);
  return { ...ex.swara(id, title, steps.map((s) => s.semi), steps.map((s) => s.beats), bpm, level, extra), referenceLabel: `Swaras: ${line}` };
};
const MMG = (l: string) => l; // lines below are written with Mayamalavagowla swaras (S r G m P d N)
const SARALI: [string, string][] = [
  ['Sarali 1', "S r G m P d N S' | S' N d P m G r S"],
  ['Sarali 2', "S r S r S r G m | S r G m P d N S' | S' N S' N S' N d P | S' N d P m G r S"],
  ['Sarali 3', "S r G S r S r G | S r G m P d N S' | S' N d S' N S' N d | S' N d P m G r S"],
  ['Sarali 4', "S r G m S r G m | S r G m P d N S' | S' N d P S' N d P | S' N d P m G r S"],
  ['Sarali 5', "S r G m P - S r | S r G m P d N S' | S' N d P m - S' N | S' N d P m G r S"],
  ['Sarali 6', "S r G m P d S r | S r G m P d N S' | S' N d P m G S' N | S' N d P m G r S"],
  ['Sarali 7', "S r G m P d N - | S r G m P d N S' | S' N d P m G r - | S' N d P m G r S"],
  ['Sarali 8', "S r G m P m G r | S r G m P d N S' | S' N d P m P d N | S' N d P m G r S"],
  ['Sarali 9', "S r G m P m d P | S r G m P d N S' | S' N d P m P G m | S' N d P m G r S"],
];
/** Dhruva-tala alankaram: from each swara, 1-2-3-4-3-2-1-2-3-2-1-2-3-4 (scale steps), rising to upper Sa and back. */
const MMG_SCALE = [0, 1, 4, 5, 7, 8, 11];
const deg = (i: number) => MMG_SCALE[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7);
const DHRUVA = [0, 1, 2, 3, 2, 1, 0, 1, 2, 1, 0, 1, 2, 3];
const dhruvaUp = (start: number) => DHRUVA.map((d) => deg(start + d));
const dhruvaDown = (start: number) => DHRUVA.map((d) => deg(start - d));
const RAGAS: { id: string; name: string; aro: number[]; ava: number[]; note: string }[] = [
  { id: 'mohanam', name: 'Mohanam', aro: [0, 2, 4, 7, 9, 12], ava: [12, 9, 7, 4, 2, 0], note: 'five swaras (S R₂ G₃ P D₂); Bhupali in Hindustani' },
  { id: 'shankarabharanam', name: 'Shankarabharanam', aro: [0, 2, 4, 5, 7, 9, 11, 12], ava: [12, 11, 9, 7, 5, 4, 2, 0], note: 'the major scale (S R₂ G₃ M₁ P D₂ N₃); Bilawal in Hindustani' },
  { id: 'kalyani', name: 'Kalyani', aro: [0, 2, 4, 6, 7, 9, 11, 12], ava: [12, 11, 9, 7, 6, 4, 2, 0], note: 'Shankarabharanam with the higher Ma (M₂); Yaman in Hindustani' },
  { id: 'hindolam', name: 'Hindolam', aro: [0, 3, 5, 8, 10, 12], ava: [12, 10, 8, 5, 3, 0], note: 'five swaras without Ri and Pa (S G₂ M₁ D₁ N₂); Malkauns in Hindustani' },
  { id: 'hamsadhwani', name: 'Hamsadhwani', aro: [0, 2, 4, 7, 11, 12], ava: [12, 11, 7, 4, 2, 0], note: 'five swaras (S R₂ G₃ P N₃), bright and joyful' },
  { id: 'kharaharapriya', name: 'Kharaharapriya', aro: [0, 2, 3, 5, 7, 9, 10, 12], ava: [12, 10, 9, 7, 5, 3, 2, 0], note: 'S R₂ G₂ M₁ P D₂ N₂; close to Kafi in Hindustani' },
  { id: 'abhogi', name: 'Abhogi', aro: [0, 2, 3, 5, 9, 12], ava: [12, 9, 5, 3, 2, 0], note: 'five swaras (S R₂ G₂ M₁ D₂)' },
];
const RAGAS2: typeof RAGAS = [
  { id: 'todi', name: 'Hanumatodi', aro: [0, 1, 3, 5, 7, 8, 10, 12], ava: [12, 10, 8, 7, 5, 3, 1, 0], note: 'S R₁ G₂ M₁ P D₁ N₂ — gamaka-heavy; plain positions only here' },
  { id: 'kambhoji', name: 'Kambhoji', aro: [0, 2, 4, 5, 7, 9, 12], ava: [12, 10, 9, 7, 5, 4, 2, 0], note: 'ascends S R₂ G₃ M₁ P D₂ S, descends with N₂' },
  { id: 'bilahari', name: 'Bilahari', aro: [0, 2, 4, 7, 9, 12], ava: [12, 11, 9, 7, 5, 4, 2, 0], note: 'ascends like Mohanam, descends like Shankarabharanam' },
  { id: 'madhyamavati', name: 'Madhyamavati', aro: [0, 2, 5, 7, 10, 12], ava: [12, 10, 7, 5, 2, 0], note: 'S R₂ M₁ P N₂' },
  { id: 'shivaranjani', name: 'Shivaranjani', aro: [0, 2, 3, 7, 9, 12], ava: [12, 9, 7, 3, 2, 0], note: 'S R₂ G₂ P D₂' },
  { id: 'shuddhadhanyasi', name: 'Shuddha Dhanyasi', aro: [0, 3, 5, 7, 10, 12], ava: [12, 10, 7, 5, 3, 0], note: 'S G₂ M₁ P N₂' },
];
const HRAGAS: typeof RAGAS = [
  { id: 'yaman', name: 'Yaman', aro: [-1, 2, 4, 6, 9, 11, 12], ava: [12, 11, 9, 7, 6, 4, 2, 0], note: 'Kalyan thaat, tivra Ma: N R G M̂ D N S / S N D P M̂ G R S' },
  { id: 'bhupali', name: 'Bhupali', aro: [0, 2, 4, 7, 9, 12], ava: [12, 9, 7, 4, 2, 0], note: 'S R G P D (Mohanam in Carnatic)' },
  { id: 'bhairav', name: 'Bhairav', aro: [0, 1, 4, 5, 7, 8, 11, 12], ava: [12, 11, 8, 7, 5, 4, 1, 0], note: 'Bhairav thaat: komal Re and Dha (S r G m P d N)' },
  { id: 'kafi', name: 'Kafi', aro: [0, 2, 3, 5, 7, 9, 10, 12], ava: [12, 10, 9, 7, 5, 3, 2, 0], note: 'Kafi thaat: komal Ga and Ni (S R g m P D n)' },
  { id: 'durga', name: 'Durga', aro: [0, 2, 5, 7, 9, 12], ava: [12, 9, 7, 5, 2, 0], note: 'Bilawal thaat, pentatonic S R m P D' },
  { id: 'malkauns', name: 'Malkauns', aro: [0, 3, 5, 8, 10, 12], ava: [12, 10, 8, 5, 3, 0], note: 'Bhairavi thaat, pentatonic S g m d n (Hindolam in Carnatic)' },
];
export const RAGA_LIST = [...RAGAS, ...RAGAS2];
export const HINDUSTANI_RAGAS = HRAGAS;
const raga = (r: (typeof RAGAS)[number], level: number, bpm = 72) => ex.swara(`raga-${r.id}`, `${r.name} — arohana & avarohana`, [...r.aro, ...r.ava.slice(1)], [...r.aro.map(() => 1), ...r.ava.slice(1).map((_, i, a) => (i === a.length - 1 ? 2 : 1))], bpm, level, { referenceLabel: `${r.name}: ${r.note}` });

LESSONS.push(
  {
    id: 'c01', pathway: 'carnatic', number: 1, title: 'Shruti: finding and holding Sa', minutes: 8,
    objective: 'Set your Sa, sing it into the tanpura until it blends, and hold Sa and Pa steadily.',
    explain: [
      'Everything in Indian music is sung relative to Sa, the tonic you choose. Pick a Sa that sits comfortably low in your voice (Vocalis suggests one from your measured range; change it in the Riyaz room or Settings).',
      'Start the tanpura in the Riyaz room. Hum, then sing “Sa” and listen: when you are exactly on it the voice melts into the drone; when you are slightly off you hear a slow beating. Tiny, patient adjustments are the whole skill.',
      'Then do the same for Pa, the perfect fifth above Sa, and for the lower Sa.',
    ],
    demo: 'Open the Riyaz room, start the tanpura, and sing along before recording here.',
    items: [
      it({ ...ex.sustain(5, 2, 'stability', 'c01-sa'), anchor: 'tonic', swara: true, title: 'Hold Sa (5 s)' }, 3),
      it({ ...ex.sustain(5, 2, 'stability', 'c01-pa'), anchor: 'tonic', swara: true, steps: [{ semi: 7, beats: 4 }], title: 'Hold Pa (5 s)' }, 2),
      it({ ...ex.sustain(4, 2, 'stability', 'c01-lowsa'), anchor: 'tonic', swara: true, steps: [{ semi: -12, beats: 4 }], title: 'Hold lower Sa (4 s)' }, 1),
    ],
    checks: [{ key: 'drone', text: 'I sang Sa with the tanpura and heard the beating disappear when I was in tune.' }],
    criteria: 'Sa held steadily three times, Pa twice and lower Sa once.',
    next: 'Next: Sarali varisai 1–4.',
  },
  {
    id: 'c02', pathway: 'carnatic', number: 2, title: 'Sarali varisai 1–4', minutes: 14,
    objective: 'Sing the first four sarali varisai in Mayamalavagowla at a slow, even speed.',
    explain: [
      'Sarali varisai are the first exercises of Carnatic training. They are set in the raga Mayamalavagowla (S r G m P d N) and Adi tala (8 beats).',
      'Sing them in three speeds once you are secure: first speed (one swara per beat), second speed (two per beat), third speed (four per beat). Start slow — clean swaras matter more than speed.',
      'Keep the tala going with your hand (clap, three finger counts, clap-wave, clap-wave). The Riyaz room has a tala keeper.',
      'Versions differ slightly between teachers; if your teacher sings a variation, follow your teacher.',
    ],
    demo: 'Listen to each varisai before singing it.',
    items: SARALI.slice(0, 4).map(([t, l], i) => it(swl(`c02-s${i + 1}`, t, MMG(l), 70, 2), 2)),
    checks: [{ key: 'tala', text: 'I kept Adi tala with my hand while singing.' }],
    criteria: 'Each of the four varisai passed twice.',
    next: 'Next: Sarali varisai 5–9.',
  },
  {
    id: 'c03', pathway: 'carnatic', number: 3, title: 'Sarali varisai 5–9', minutes: 15,
    objective: 'Sing sarali varisai 5–9 with held swaras (“-”) and turns placed exactly on the beat.',
    explain: [
      'These varisai add held swaras and turning figures. A “-” means hold the previous swara for one more beat without re-attacking it.',
      'When a figure turns back on itself (for example P m G r), make each swara distinct — do not slide through them.',
    ],
    demo: 'Listen first, then sing at the slow tempo until it passes.',
    items: SARALI.slice(4).map(([t, l], i) => it(swl(`c03-s${i + 5}`, t, MMG(l), 72, 3), 2)),
    checks: [], criteria: 'Each varisai passed twice.',
    next: 'Next: Janta varisai.',
  },
  {
    id: 'c04', pathway: 'carnatic', number: 4, title: 'Janta varisai', minutes: 12,
    objective: 'Sing doubled swaras (janta) with a clear, gentle re-articulation of each second swara.',
    explain: [
      'In janta varisai every swara is sung twice. The second of each pair gets a light fresh pulse — like a tiny push of breath — without changing pitch and without a break.',
      'This builds control and prepares you for the stress patterns used in kritis.',
    ],
    demo: 'Listen for the double articulation.',
    items: [
      it(swl('c04-j1-up', 'Janta 1 — ascending', "S S r r G G m m P P d d N N S' S'", 72, 3), 2),
      it(swl('c04-j1-down', 'Janta 1 — descending', "S' S' N N d d P P m m G G r r S S", 72, 3), 2),
      it(swl('c04-j2', 'Janta 2 — first line', 'S S r r G G r r S S r r G G m m', 72, 3), 1),
    ],
    checks: [{ key: 'pulse', text: 'Each second swara had a gentle fresh pulse without a gap.' }],
    criteria: 'Five passing takes.',
    next: 'Next: Alankaram.',
  },
  {
    id: 'c05', pathway: 'carnatic', number: 5, title: 'Alankaram (Dhruva tala pattern)', minutes: 14,
    objective: 'Sing the first alankaram pattern rising from Sa and from Ri, and its descent from upper Sa.',
    explain: [
      'Alankarams are patterned exercises set in the seven suladi talas. The first, in Dhruva tala (14 beats), uses the figure 1-2-3-4-3-2-1-2-3-2-1-2-3-4 starting on each swara in turn.',
      'Learn the shape once and it repeats from every swara: S R G M G R S R G R S R G M, then R G M P M G R G M G R G M P, and so on up to upper Sa, then the mirror coming down.',
    ],
    demo: 'Listen to the shape from Sa first.',
    items: [
      it(ex.swara('c05-from-sa', 'Alankaram 1 — from Sa', dhruvaUp(0), 1, 80, 3), 2),
      it(ex.swara('c05-from-ri', 'Alankaram 1 — from Ri', dhruvaUp(1), 1, 80, 3), 1),
      it(ex.swara('c05-down', 'Alankaram 1 — descending from upper Sa', dhruvaDown(7), 1, 80, 3), 2),
    ],
    checks: [], criteria: 'Five passing takes.',
    next: 'Next: your first ragas.',
  },
  {
    id: 'c06', pathway: 'carnatic', number: 6, title: 'First ragas: Mohanam, Shankarabharanam, Kalyani', minutes: 15,
    objective: 'Sing the arohana and avarohana of three ragas accurately from your Sa.',
    explain: [
      'A raga is more than a scale — it has characteristic phrases, emphasised swaras and gamakas — but every raga begins with knowing its arohana (ascent) and avarohana (descent).',
      'Mohanam has five swaras and is heard in countless Telugu and Kannada film songs. Shankarabharanam is the major scale. Kalyani is Shankarabharanam with the higher Ma (Ma₂), which gives it its bright, yearning colour.',
      'Turn on “ornament-tolerant swara scoring” in Settings if your teacher has started you on gamakas; it scores the centre of oscillations (it does not judge whether a gamaka is right for the raga).',
    ],
    demo: 'Listen to each raga from your Sa with the tanpura running.',
    items: RAGAS.filter((r) => ['mohanam', 'shankarabharanam', 'kalyani'].includes(r.id)).map((r) => it(raga(r, 3), 2)),
    checks: [{ key: 'mama', text: 'I can hear the difference between Ma₁ (Shankarabharanam) and Ma₂ (Kalyani).' }],
    criteria: 'Each raga passed twice.',
    next: 'Next: more ragas.',
  },
  {
    id: 'c07', pathway: 'carnatic', number: 7, title: 'More ragas: Hindolam, Hamsadhwani, Kharaharapriya, Abhogi', minutes: 16,
    objective: 'Sing four more ragas, including ones that leave out Pa or use the lower Ga and Ni.',
    explain: [
      'Hindolam leaves out Ri and Pa (S G₂ M₁ D₁ N₂) — use the tanpura with Ma as its first string. Hamsadhwani (S R₂ G₃ P N₃) is bright and joyful. Kharaharapriya uses the lower Ga and Ni (G₂, N₂). Abhogi is a five-swara raga built from Kharaharapriya.',
      'Pay attention to swaras that differ from the ragas you already know: those are where the colour of a raga lives, and where singers most often slip back into a familiar scale.',
    ],
    demo: 'Listen to each raga before singing it.',
    items: RAGAS.filter((r) => ['hindolam', 'hamsadhwani', 'kharaharapriya', 'abhogi'].includes(r.id)).map((r) => it(raga(r, 4, 76), 1)),
    checks: [{ key: 'colour', text: 'I could hear what makes each raga sound different.' }],
    criteria: 'Each raga passed once.',
    next: 'Continue with a teacher on geethams, varnams and gamakas; use the Song Studio for film songs in these ragas.',
  },
);

// Sri Gananatha (Purandara Dasa), raga Malahari (S R1 M1 P D1 S / S D1 P M1 G3 R1 S), Rupaka tala.
// Swaras as printed in NIOS Carnatic Music (243), Module II "Pillari Gita and Sanchari Gita", 4.1 (dots above = upper octave).
export const SRI_GANANATHA = {
  a: "m P d S' S' r' r' S' d P m P",  // Sree Gananatha sindhuravarna / siddha charana… / sakala vidyadi…
  b: 'r m P d m P d P m G r S',       // Karunasagara karivadana / siddhi vinayaka… / sarvottama…
  c: 'S r m - G r S r G r S -',       // Lambodara lakumikara (refrain)
};
const MALAHARI = 'Malahari: S R₁ M₁ P D₁ S / S D₁ P M₁ G₃ R₁ S';

LESSONS.push(
  {
    id: 'c08', pathway: 'carnatic', number: 8, title: 'First geetham: Sri Gananatha (Malahari)', minutes: 18,
    objective: 'Sing the pillari geetham Sri Gananatha line by line in first speed, then in second speed.',
    explain: [
      'Geethams are the first real compositions a Carnatic student learns, after the varisais. Pillari geethams (in praise of Ganesha), composed by Purandara Dasa, are set in the raga Malahari, which uses only Ri₁, Ma₁, Pa, Dha₁ going up and adds Ga₃ coming down.',
      'Sing the swaras first. When they pass, sing the words (sahitya) on the same notes: “Sree Gananatha sindhuravarna / Karunasagara karivadana / Lambodara lakumikara / Ambasuta amaravinuta / Lambodara lakumikara”. The second and third sections (“Siddha charana ganasevita…”, “Sakala vidyadi poojita…”) reuse the same two lines, each followed by “Lambodara”.',
      'Rupaka tala here has 6 counts per cycle; each line below is two cycles. A “-” means hold the swara one more count. Then sing the whole geetham at double speed (second kalam) — the swaras must stay just as clean.',
      'Notation source: NIOS Carnatic Music course, Module II (Pillari Gita). Teachers sometimes vary small details; follow your teacher where they differ.',
    ],
    demo: 'Listen to each line from your Sa with the tanpura (Riyaz room) running.',
    items: [
      it(swl('c08-a', 'Line 1 — “Sree Gananatha sindhuravarna”', SRI_GANANATHA.a, 66, 3, { referenceLabel: `${MALAHARI} · ${SRI_GANANATHA.a}` }), 2),
      it(swl('c08-b', 'Line 2 — “Karunasagara karivadana”', SRI_GANANATHA.b, 66, 3, { referenceLabel: `${MALAHARI} · ${SRI_GANANATHA.b}` }), 2),
      it(swl('c08-c', 'Refrain — “Lambodara lakumikara”', SRI_GANANATHA.c, 66, 3, { referenceLabel: `${MALAHARI} · ${SRI_GANANATHA.c}` }), 2),
      it(swl('c08-full2', 'Whole first section in second speed', `${SRI_GANANATHA.a} ${SRI_GANANATHA.b} ${SRI_GANANATHA.c} ${SRI_GANANATHA.b} ${SRI_GANANATHA.c}`, 120, 4, { referenceLabel: `${MALAHARI} · second speed` }), 1),
    ],
    checks: [{ key: 'sahitya', text: 'I sang the words (sahitya) on the same swaras, keeping Rupaka tala with my hand.' }],
    criteria: 'Each line passed twice and the whole section once in second speed.',
    next: 'Next: how varnams are built and how to practise yours.',
  },
  {
    id: 'c09', pathway: 'carnatic', number: 9, title: 'Varnams: structure and practice method', minutes: 15,
    objective: 'Understand the parts of a varnam and set up your teacher’s varnam for measured practice, section by section.',
    explain: [
      'A varnam is the bridge between exercises and concert pieces. A tana varnam has two halves: the purvanga (pallavi, anupallavi, muktayi swaram) and the uttaranga (charanam, then several chittaswarams that return to the charanam line). It is sung in two speeds and teaches the raga’s characteristic phrases and gamakas.',
      'Popular first varnams include Ninnukori (Mohanam), Evvari bodhana (Abhogi) and Sami ninne (Shankarabharanam). Vocalis does not bundle varnam notation, because published versions differ between schools and gamakas matter: use your teacher’s notation.',
      'Method: Songs → Your swara notation → paste one section per line (e.g. the pallavi’s swaras), set the tempo, and practise each line until it passes. Then record your teacher singing the line in the Gamaka check (Riyaz room) and compare your shape with theirs.',
      'Warm up first, keep the tanpura on, and keep the tala with your hand: varnams are long, and the second speed exposes any unsteady swara.',
    ],
    demo: 'Use the Mohanam and Abhogi scales below to prepare for Ninnukori and Evvari bodhana.',
    items: [
      it(ex.swara('c09-mohanam-2', 'Mohanam in second speed (Ninnukori preparation)', [0, 2, 4, 7, 9, 12, 14, 12, 9, 7, 4, 2, 0], 0.5, 84, 4), 2),
      it(ex.swara('c09-abhogi-2', 'Abhogi in second speed (Evvari bodhana preparation)', [0, 2, 3, 5, 9, 12, 9, 5, 3, 2, 0], 0.5, 84, 4), 2),
    ],
    checks: [{ key: 'entered', text: 'I entered my teacher’s varnam notation (at least the pallavi) in Songs and practised it line by line.' }],
    criteria: 'Both preparation scales passed twice, and your own varnam entered.',
    next: 'Continue with your teacher through the varnam; use the Gamaka check to compare your phrases with theirs.',
  },
  {
    id: 'c10', pathway: 'carnatic', number: 10, title: 'More ragas: Todi, Kambhoji, Bilahari, Madhyamavati, Shivaranjani, Shuddha Dhanyasi', minutes: 18,
    objective: 'Sing six more ragas, including ones whose ascent and descent differ.',
    explain: [
      'Hanumatodi uses the lowest variants (Ri₁ Ga₂ Dha₁ Ni₂) and lives on gamakas — sing the plain positions here and learn its phrases from a teacher.',
      'Kambhoji and Bilahari are vakra/asymmetric: they ascend with five swaras and descend with seven. Madhyamavati (S R₂ M₁ P N₂) and Shivaranjani (S R₂ G₂ P D₂) are five-swara ragas heard in many film songs. Shuddha Dhanyasi (S G₂ M₁ P N₂) is the Carnatic cousin of Hindustani Dhani.',
    ],
    demo: 'Listen to each raga with the tanpura.',
    items: RAGAS2.map((r) => it(raga(r, 4, 76), 1)),
    checks: [], criteria: 'Each raga passed once.',
    next: 'Keep learning ragas with your teacher; the ear game “Which raga?” helps you recognise them.',
  },
);

// ------------------------------------------------------------------ Hindustani path
const sargam = (id: string, title: string, semis: (number | null)[], beats: number | number[], bpm: number, level: number, note: string) =>
  ex.swara(id, title, semis, beats, bpm, level, { referenceLabel: note, instructions: 'Listen first. After the count-in, sing the sargam (Sa Re Ga Ma Pa Dha Ni) as each bar arrives. Sa is your chosen tonic.' });
const BILAWAL = [0, 2, 4, 5, 7, 9, 11];
const bil = (i: number) => BILAWAL[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7);
const palta = (shape: number[], upTo = 5) => Array.from({ length: upTo }, (_, s) => shape.map((d) => bil(s + d))).flat();

LESSONS.push(
  {
    id: 'h01', pathway: 'hindustani', number: 1, title: 'Sa, sargam and the tanpura', minutes: 10,
    objective: 'Hold Sa and Pa with the tanpura and sing the Bilawal sargam up and down.',
    explain: [
      'Hindustani music names notes as sargam: Sa Re Ga Ma Pa Dha Ni. Komal (flat) Re, Ga, Dha, Ni and tivra (sharp) Ma give the other five positions. Like Carnatic music, everything is relative to your Sa.',
      'Riyaz traditionally begins with long, steady Sa against the tanpura (kharaj ka riyaz on the lower Sa for deeper voices). Then the Bilawal scale — all shuddha (natural) notes, the same as the major scale.',
    ],
    demo: 'Start the tanpura in the Riyaz room first.',
    items: [
      it({ ...ex.sustain(6, 2, 'stability', 'h01-sa'), anchor: 'tonic', swara: true, title: 'Long Sa (6 s)' }, 2),
      it(sargam('h01-bilawal', 'Bilawal sargam — aroh and avroh', [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0], 1, 70, 2, 'Bilawal thaat: S R G M P D N'), 2),
    ],
    checks: [{ key: 'kharaj', text: 'I sang a few minutes of slow, quiet Sa with the tanpura.' }],
    criteria: 'Sa held twice and the sargam passed twice.',
    next: 'Next: alankars (paltas).',
  },
  {
    id: 'h02', pathway: 'hindustani', number: 2, title: 'Alankars (paltas) in Bilawal', minutes: 14,
    objective: 'Sing three classic paltas cleanly: S R G, S R G M, and S G R S.',
    explain: [
      'Alankars or paltas are patterns repeated from each note of the scale. They build accuracy, agility and memory for intervals. Sing each first slowly (vilambit), then at medium speed (madhya).',
      'Pattern 1: S R G, R G M, G M P… Pattern 2: S R G M, R G M P… Pattern 3 (a turn): S G R S, R M G R, G P M G…',
    ],
    demo: 'Listen to each pattern once before singing.',
    items: [
      it(sargam('h02-p1', 'Palta: S R G, R G M, …', palta([0, 1, 2]), 1, 84, 3, 'Bilawal palta 1-2-3'), 2),
      it(sargam('h02-p2', 'Palta: S R G M, R G M P, …', palta([0, 1, 2, 3]), 1, 88, 3, 'Bilawal palta 1-2-3-4'), 2),
      it(sargam('h02-p3', 'Palta: S G R S, R M G R, …', palta([0, 2, 1, 0]), 1, 84, 3, 'Bilawal palta 1-3-2-1'), 2),
    ],
    checks: [], criteria: 'Each palta passed twice.',
    next: 'Next: thaats and your first ragas.',
  },
  {
    id: 'h03', pathway: 'hindustani', number: 3, title: 'Thaats and first ragas: Yaman, Bhupali, Bhairav', minutes: 16,
    objective: 'Sing the aroh and avroh of Yaman, Bhupali and Bhairav accurately.',
    explain: [
      'Bhatkhande grouped ragas into ten thaats (parent scales): Bilawal, Kalyan, Khamaj, Kafi, Asavari, Bhairavi, Bhairav, Marwa, Poorvi and Todi. A raga is more than its thaat: it has a characteristic movement (chalan), important notes (vadi, samvadi) and a time of day.',
      'Yaman (Kalyan thaat) uses tivra Ma and is often begun from lower Ni: N R G M̂ D N S. Bhupali is the five-note raga S R G P D (Mohanam in Carnatic). Bhairav (morning) uses komal Re and komal Dha: S r G m P d N.',
    ],
    demo: 'Listen to each raga with the tanpura.',
    items: HRAGAS.slice(0, 3).map((r) => it(sargam(`h03-${r.id}`, `${r.name} — aroh & avroh`, [...r.aro, ...r.ava.slice(1)], 1, 72, 3, `${r.name}: ${r.note}`), 2)),
    checks: [{ key: 'time', text: 'I know the traditional time of day for each of these ragas (Yaman: evening, Bhupali: evening, Bhairav: early morning).' }],
    criteria: 'Each raga passed twice.',
    next: 'Next: Kafi, Durga and Malkauns.',
  },
  {
    id: 'h04', pathway: 'hindustani', number: 4, title: 'More ragas: Kafi, Durga, Malkauns', minutes: 14,
    objective: 'Sing Kafi, Durga and Malkauns, including the komal notes that define them.',
    explain: [
      'Kafi uses komal Ga and komal Ni (S R g m P D n) and is the home of many folk and semi-classical songs. Durga is pentatonic without Ga and Ni (S R m P D). Malkauns is pentatonic with komal Ga, Dha and Ni (S g m d n) — the Hindustani counterpart of Hindolam.',
      'Listen for the notes that set each raga apart: Kafi’s soft Ga and Ni, Durga’s missing Ga, and Malkauns’ dark, Pa-less sound. Sing slowly, let each note settle against the tanpura, and only then speed up.',
    ],
    demo: 'Listen to each raga with the tanpura (Ma as the first string for Malkauns).',
    items: HRAGAS.slice(3).map((r) => it(sargam(`h04-${r.id}`, `${r.name} — aroh & avroh`, [...r.aro, ...r.ava.slice(1)], 1, 72, 4, `${r.name}: ${r.note}`), 2)),
    checks: [], criteria: 'Each raga passed twice.',
    next: 'Continue with a guru on bandishes, alaap and taan; use the Song Studio for film and semi-classical songs.',
  },
);

export const PATHWAYS: { id: Pathway; name: string; blurb: string }[] = [
  { id: 'beginner', name: 'Beginner', blurb: 'From finding your first note to singing a complete song.' },
  { id: 'intermediate', name: 'Intermediate', blurb: 'Intervals, longer phrases, subdivided rhythm and swaras.' },
  { id: 'advanced', name: 'Advanced', blurb: 'Agility, precision tuning and wide, syncopated melodies.' },
  { id: 'mastery', name: 'Mastery', blurb: 'Dynamic control, agility at speed, precise swaras and consistent performance.' },
  { id: 'carnatic', name: 'Carnatic path', blurb: 'Shruti with the tanpura, sarali and janta varisai, alankaram, the geetham Sri Gananatha, varnam method, and thirteen ragas — the traditional abhyasa order.' },
  { id: 'hindustani', name: 'Hindustani path', blurb: 'Sa and sargam with the tanpura, alankars (paltas), thaats, and six ragas: Yaman, Bhupali, Bhairav, Kafi, Durga, Malkauns.' },
];

export interface LessonProgress { done: number; total: number; complete: boolean; started: boolean }
export function lessonProgress(s: AppState, l: Lesson): LessonProgress {
  const rec = s.lessons[l.id];
  let done = 0, total = 0;
  for (const i of l.items) { total += i.reps; done += Math.min(i.reps, rec?.passes[i.key] ?? 0); }
  for (const c of l.checks) { total += 1; if (rec?.checks[c.key]) done += 1; }
  return { done, total, complete: done >= total, started: done > 0 };
}

export function nextLesson(s: AppState): Lesson | null {
  return LESSONS.find((l) => !lessonProgress(s, l).complete) ?? null;
}

/**
 * Concept lessons: singing and music explained from absolute zero.
 * Each concept has short sections, demonstrations you can play, key terms, and a quick check.
 * The demos are synthesizer tones (instrument sounds), not a human voice.
 */

export type ConceptGroup = 'foundations' | 'voice' | 'musician' | 'mastery';

export type DemoPlay =
  | { type: 'seq'; notes: [number | null, number][]; bpm: number }
  | { type: 'chord'; midi: number[]; sec: number }
  | { type: 'clicks'; beats: number[]; bpm: number }
  | { type: 'glide'; from: number; to: number; sec: number }
  | { type: 'loud'; midi: number }
  | { type: 'drone'; midi: number; sec: number; over?: [number | null, number][]; bpm?: number };

export interface Demo { label: string; play: DemoPlay }
export interface Section { heading: string; body: string[]; demos?: Demo[]; steps?: string[] }
export interface Question { q: string; options: string[]; answer: number; why: string }
export interface Concept {
  id: string; group: ConceptGroup; number: number; title: string; icon: string; minutes: number;
  hook: string; sections: Section[]; terms: [string, string][]; check: Question[];
  practice?: { label: string; href: string };
}

export const GROUPS: { id: ConceptGroup; name: string; blurb: string }[] = [
  { id: 'foundations', name: 'Music from zero', blurb: 'Sound, pitch, notes, scales and rhythm — no prior knowledge needed.' },
  { id: 'voice', name: 'Your voice', blurb: 'How the voice works, breathing, posture, vowels and registers.' },
  { id: 'musician', name: 'Becoming a musician', blurb: 'Keys, harmony, ear training and Indian music essentials.' },
  { id: 'mastery', name: 'The road to mastery', blurb: 'How skill is built, how to practise, and what mastery really means.' },
];

const seq = (midi: number[], beats: number | number[], bpm = 90): DemoPlay => ({
  type: 'seq', bpm, notes: midi.map((m, i) => [m, Array.isArray(beats) ? beats[i] : beats]),
});

export const CONCEPTS: Concept[] = [
  // ───────────────────────────────────────────── Music from zero
  {
    id: 'c-sound', group: 'foundations', number: 1, title: 'What is sound?', icon: '〰', minutes: 3,
    hook: 'Before any singing: what actually happens when you make a sound.',
    sections: [
      { heading: 'Sound is vibration', body: [
        'Every sound you hear is something vibrating — a guitar string, a drum skin, or two tiny folds of tissue in your throat called your vocal folds. The vibration pushes the air back and forth, those pressure waves travel to your ears, and your brain turns them into sound.',
        'When you sing, your breath makes your vocal folds vibrate. That is the whole engine of singing: air in, folds vibrate, sound comes out.',
      ] },
      { heading: 'Two things you can change: how fast and how strong', body: [
        'How fast something vibrates decides its pitch — how high or low it sounds. Fast vibration sounds high, slow vibration sounds low. We count vibrations per second in hertz (Hz). The A just below middle of a piano vibrates 220 times a second: 220 Hz.',
        'How strongly it vibrates decides its loudness. Loudness and pitch are completely separate. A note can be loud and low, or soft and high. Many beginners push louder when they try to sing higher — they are different controls.',
      ], demos: [
        { label: 'Low (110 Hz) then high (440 Hz)', play: seq([45, 69], 2, 60) },
        { label: 'Same pitch: soft, then loud', play: { type: 'loud', midi: 57 } },
      ] },
    ],
    terms: [['Vibration', 'Back-and-forth movement that creates sound'], ['Pitch', 'How high or low a sound is'], ['Hertz (Hz)', 'Vibrations per second'], ['Loudness', 'How strong the sound is — separate from pitch']],
    check: [
      { q: 'You play the same note twice, the second time louder. What changed?', options: ['The pitch went up', 'The loudness changed, the pitch stayed the same', 'Both changed'], answer: 1, why: 'Loudness and pitch are separate. Louder does not mean higher.' },
      { q: 'A sound vibrating 440 times per second is…', options: ['Higher than one at 220 Hz', 'Lower than one at 220 Hz', 'The same pitch'], answer: 0, why: 'More vibrations per second means a higher pitch.' },
    ],
  },
  {
    id: 'c-pitch', group: 'foundations', number: 2, title: 'Pitch: high and low', icon: '↕', minutes: 4,
    hook: 'Learn to hear whether one note is higher or lower than another.',
    sections: [
      { heading: 'Hearing direction', body: [
        'The most important skill in singing is not a beautiful voice — it is hearing pitch. Specifically, hearing whether a sound is higher or lower than another one, and by roughly how much.',
        'Some people believe they are “tone deaf”. True tone deafness is rare. Most people who sing off-key can hear the difference between notes; they simply have not practised connecting what they hear to what their voice does. That connection is trainable.',
      ], demos: [
        { label: 'Big jump: low then high', play: seq([52, 64], 2, 60) },
        { label: 'Small step: lower then higher', play: seq([60, 62], 2, 60) },
        { label: 'Tiny step: can you hear it?', play: seq([60, 61], 2, 60) },
      ] },
      { heading: 'Matching pitch', body: [
        'Matching pitch means singing the same note you hear. When your voice is exactly on the note, the two sounds blend into one. When it is slightly off you may hear a gentle “wobble” or roughness between them.',
        'Matching is a loop: listen, imagine the note in your head, sing, compare, adjust. Vocalis helps by drawing your voice as a line next to the target, so you can see which way to move.',
      ], steps: ['Listen to the note.', 'Stay silent for a second and “hear” it in your head.', 'Hum it softly.', 'Slide slowly up or down until it blends.', 'Open to “ahh” without changing the pitch.'] },
    ],
    terms: [['Higher / lower', 'Direction of pitch'], ['Matching pitch', 'Singing the same note you hear'], ['Off-key', 'Singing noticeably away from the intended note']],
    check: [
      { q: 'Most people who sing off-key…', options: ['Are tone deaf and cannot improve', 'Can hear pitch differences but have not trained the ear–voice connection', 'Need a louder voice'], answer: 1, why: 'True tone deafness is rare; the ear–voice link is a trainable skill.' },
      { q: 'When your voice exactly matches a note, the two sounds…', options: ['Blend into one', 'Become louder', 'Sound rough and wobbly'], answer: 0, why: 'A roughness or slow “beating” is the sign of being slightly off.' },
    ],
    practice: { label: 'Try the ear game: Higher or lower', href: '#/learn/ear/higher-lower' },
  },
  {
    id: 'c-notes', group: 'foundations', number: 3, title: 'Notes and the musical alphabet', icon: '♪', minutes: 5,
    hook: 'The seven letters, the black keys, and what “A3” means.',
    sections: [
      { heading: 'Seven letter names', body: [
        'Western music names notes with just seven letters: C D E F G A B. After B the pattern starts again at C, one step higher. On a piano these are the white keys.',
        'Between most white keys is a black key. A black key is named from its neighbours: the one just above C is C♯ (“C sharp”); the same key can also be called D♭ (“D flat”). Sharp means a little higher, flat means a little lower.',
      ], demos: [{ label: 'C D E F G A B C', play: seq([60, 62, 64, 65, 67, 69, 71, 72], 1, 100) }, { label: 'All 12 notes, white and black keys', play: seq([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72], 1, 130) }] },
      { heading: 'Twelve notes, then it repeats', body: [
        'Counting white and black keys there are 12 different notes before the pattern repeats. Every melody you have ever heard in Western-style music uses some of these 12.',
        'Vocalis shows notes like A3 or C4. The letter is the note; the number tells you which repeat of the pattern (the octave). C4 is “middle C”, in the middle of a piano. A3 is the A below it.',
      ] },
    ],
    terms: [['Note', 'A named pitch, like C or A'], ['Sharp ♯', 'One step higher'], ['Flat ♭', 'One step lower'], ['C4', 'Middle C; the number is the octave']],
    check: [
      { q: 'How many different notes are there before the pattern repeats?', options: ['7', '8', '12'], answer: 2, why: '7 white keys + 5 black keys = 12.' },
      { q: 'What does the “3” in A3 tell you?', options: ['How loud the note is', 'Which octave the note is in', 'How long to hold it'], answer: 1, why: 'The number is the octave. A3 is lower than A4.' },
    ],
  },
  {
    id: 'c-octave', group: 'foundations', number: 4, title: 'Octaves', icon: '⇅', minutes: 3,
    hook: 'Why a man and a woman can sing “the same note” at different heights.',
    sections: [
      { heading: 'Same name, double the speed', body: [
        'An octave is the distance from one note to the next note with the same name — for example A3 to A4. The higher one vibrates exactly twice as fast (220 Hz → 440 Hz). Because the vibrations line up so neatly, the two sound like the same note at different heights.',
        'This is why men and women often sing the same song an octave apart and it still sounds like unison. When Vocalis notices you sang the right note in a different octave, it tells you so and still scores your tuning.',
      ], demos: [{ label: 'A3 then A4 (an octave)', play: seq([57, 69], 2, 60) }, { label: 'Both together — they blend', play: { type: 'chord', midi: [57, 69], sec: 2.5 } }] },
    ],
    terms: [['Octave', 'Same note name, double (or half) the frequency'], ['Unison', 'Everyone singing the same pitch']],
    check: [
      { q: 'If A3 is 220 Hz, A4 is…', options: ['330 Hz', '440 Hz', '230 Hz'], answer: 1, why: 'One octave up doubles the frequency.' },
    ],
  },
  {
    id: 'c-cents', group: 'foundations', number: 5, title: 'Semitones, tones and cents', icon: '¢', minutes: 4,
    hook: 'How small pitch differences are measured — and what Vocalis means by “20 cents flat”.',
    sections: [
      { heading: 'Steps of different sizes', body: [
        'The smallest step on a piano, from one key to the very next (white or black), is a semitone (half step). Two semitones make a tone (whole step), like C to D.',
        'To measure even smaller differences, each semitone is divided into 100 cents. Singing “20 cents flat” means you are a fifth of a semitone below the target: close, but a trained ear hears it.',
      ], demos: [
        { label: 'Semitone: C to C♯', play: seq([60, 61], 2, 60) },
        { label: 'Tone: C to D', play: seq([60, 62], 2, 60) },
        { label: 'In tune, then 30 cents flat', play: seq([60, 59.7], 2, 50) },
      ] },
      { heading: 'How close is close enough?', body: [
        'Beginners in Vocalis count as “in tune” within ±50 cents (a quarter tone either side). As you level up, the band narrows to ±25 cents, where good amateur singers live. Professionals often hold within about ±10–15 cents on sustained notes.',
        'Sharp means above the target; flat means below. Beginners most often sing flat, especially on high notes or at the end of a long note.',
      ] },
    ],
    terms: [['Semitone', 'Smallest piano step (100 cents)'], ['Tone', 'Two semitones'], ['Cent', '1/100 of a semitone'], ['Flat / sharp', 'Below / above the target pitch']],
    check: [
      { q: 'You sang 50 cents sharp. You were…', options: ['A whole tone high', 'Half a semitone high', 'Exactly in tune'], answer: 1, why: '100 cents = 1 semitone, so 50 cents is half of one.' },
      { q: 'How many semitones make a tone?', options: ['2', '12', '100'], answer: 0, why: 'A tone (whole step) is two semitones.' },
    ],
  },
  {
    id: 'c-scales', group: 'foundations', number: 6, title: 'Scales: do-re-mi', icon: '⟋', minutes: 5,
    hook: 'The ladder of notes most melodies are built from.',
    sections: [
      { heading: 'A ladder with a pattern', body: [
        'A scale is a set of notes in order, like the rungs of a ladder. The major scale — do re mi fa so la ti do — is the one most people know. It sounds bright and settled.',
        'Its secret is the pattern of step sizes: tone, tone, semitone, tone, tone, tone, semitone. Start that pattern on any note and you get a major scale in a new key.',
      ], demos: [{ label: 'Major scale up and down', play: seq([60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60], 1, 110) }, { label: 'Minor scale (sounds darker)', play: seq([57, 59, 60, 62, 64, 65, 67, 69], 1, 110) }] },
      { heading: 'The home note', body: [
        'Every scale has a home note (the tonic, or “do”). Melodies feel finished when they return to it. Sing the major scale and stop on “ti” — you will feel the pull back to “do”. That pull is how your ear knows where it is in a song.',
      ] },
    ],
    terms: [['Scale', 'Notes in order, with a fixed pattern of steps'], ['Major', 'Bright scale: T T S T T T S'], ['Minor', 'Darker-sounding scale'], ['Tonic / “do”', 'The home note of a scale']],
    check: [
      { q: 'What makes a major scale a major scale?', options: ['Its starting note', 'Its pattern of tones and semitones', 'How fast it is sung'], answer: 1, why: 'The step pattern defines it; the starting note only sets the key.' },
    ],
    practice: { label: 'Practise: three steps up and down', href: '#/studio' },
  },
  {
    id: 'c-intervals', group: 'foundations', number: 7, title: 'Intervals: steps and leaps', icon: '⤴', minutes: 5,
    hook: 'The distance between two notes, and how to recognise common ones by ear.',
    sections: [
      { heading: 'Naming distances', body: [
        'An interval is the distance between two notes. Moving to the next note of the scale is a step (a 2nd). Skipping one note is a 3rd. Other common ones: the 5th (wide and open) and the octave (8th).',
        'Melodies are made of steps and leaps. Steps are easy to sing because the voice slides naturally. Leaps need you to hear the target note in your head before you jump — this is called audiation.',
      ], demos: [
        { label: 'Major 2nd (step)', play: seq([60, 62], 2, 70) },
        { label: 'Major 3rd', play: seq([60, 64], 2, 70) },
        { label: 'Perfect 5th', play: seq([60, 67], 2, 70) },
        { label: 'Octave', play: seq([60, 72], 2, 70) },
      ] },
      { heading: 'Song reminders', body: [
        'Musicians remember intervals with the opening of a familiar tune. Twinkle Twinkle Little Star begins with a repeated note then a leap of a 5th (“twinkle, TWINkle”). Many Indian students hear Sa→Pa the same way: Pa is the 5th above Sa.',
      ] },
    ],
    terms: [['Interval', 'Distance between two notes'], ['Step', 'Neighbouring scale notes'], ['Leap', 'Any jump bigger than a step'], ['Audiation', 'Hearing a note in your head before singing it']],
    check: [
      { q: 'Sa to Pa, or C to G, is a…', options: ['3rd', '5th', 'Octave'], answer: 1, why: 'Count C-D-E-F-G: five letter names, a 5th.' },
      { q: 'Why are leaps harder than steps?', options: ['They need more air', 'You must hear the target before jumping', 'They are always louder'], answer: 1, why: 'Without sliding through the notes in between, you rely on hearing the target in advance.' },
    ],
    practice: { label: 'Try the ear game: Name the interval', href: '#/learn/ear/intervals' },
  },
  {
    id: 'c-rhythm', group: 'foundations', number: 8, title: 'Beat, tempo and rhythm', icon: '♩', minutes: 5,
    hook: 'The pulse under every song, and how note lengths work.',
    sections: [
      { heading: 'The beat', body: [
        'The beat is the steady pulse you tap your foot to. Tempo is how fast the beat goes, measured in beats per minute (bpm). 60 bpm is one beat per second — a slow walk. 120 bpm is twice as fast.',
      ], demos: [{ label: '60 bpm', play: { type: 'clicks', beats: [1, 1, 1, 1, 1, 1, 1, 1], bpm: 60 } }, { label: '120 bpm', play: { type: 'clicks', beats: [1, 1, 1, 1, 1, 1, 1, 1], bpm: 120 } }] },
      { heading: 'Rhythm is the pattern of lengths', body: [
        'Rhythm is how long and short sounds are placed on top of the beat. A note can last one beat, two beats (longer), or half a beat (shorter). Western music groups beats into bars of 3 or 4; Indian music groups them into talas such as Adi tala, a cycle of 8 beats.',
        'Good rhythm is not about speed. It is about evenness: each beat equally spaced, and knowing exactly when each note starts.',
      ], demos: [{ label: 'Long-short-short pattern', play: { type: 'clicks', beats: [2, 1, 1, 2, 1, 1], bpm: 90 } }, { label: 'Melody with long and short notes', play: seq([60, 60, 67, 67, 69, 69, 67], [1, 1, 1, 1, 1, 1, 2], 100) }] },
    ],
    terms: [['Beat', 'The steady pulse'], ['Tempo (bpm)', 'Speed of the beat'], ['Rhythm', 'Pattern of long and short sounds'], ['Tala', 'Rhythmic cycle in Indian music']],
    check: [
      { q: 'At 60 bpm, how long is one beat?', options: ['Half a second', 'One second', 'Two seconds'], answer: 1, why: '60 beats in 60 seconds.' },
      { q: 'Good rhythm mostly means…', options: ['Singing fast', 'Even spacing and precise starts', 'Singing loudly on each beat'], answer: 1, why: 'Evenness and placement, not speed.' },
    ],
    practice: { label: 'Try the ear game: Steady or uneven beat', href: '#/learn/ear/steady-beat' },
  },

  // ───────────────────────────────────────────── Your voice
  {
    id: 'c-instrument', group: 'voice', number: 9, title: 'Your voice is an instrument', icon: '◎', minutes: 4,
    hook: 'Power, vibrator and resonator: the three parts of every voice.',
    sections: [
      { heading: 'Three parts', body: [
        'Power: your breath. The lungs, supported by the muscles of your ribs and belly, provide a steady stream of air.',
        'Vibrator: your vocal folds, two small bands of tissue in the larynx (voice box, behind your Adam’s apple). Air makes them vibrate hundreds of times a second. Tighter and thinner folds vibrate faster and make higher notes.',
        'Resonator: your throat, mouth and nose shape and amplify the sound, the way the body of a guitar amplifies its strings. Changing the shape of your mouth changes the vowel and the colour of the tone.',
      ] },
      { heading: 'Why it matters', body: [
        'Most singing problems trace back to one of these three: unsteady air, a squeezed vibrator (pushing), or a cramped resonator (tight jaw or tongue). Good technique is mostly about letting each part work freely rather than forcing it.',
        'Vocalis measures the result — pitch and timing. It cannot see inside your throat, so it never claims to diagnose tension or vocal health.',
      ] },
    ],
    terms: [['Vocal folds', 'The vibrating tissue that makes your voice'], ['Larynx', 'The voice box'], ['Resonance', 'How the sound is shaped and amplified']],
    check: [{ q: 'Which part shapes vowels and tone colour?', options: ['The lungs', 'The vocal folds', 'The mouth and throat (resonator)'], answer: 2, why: 'The resonator shapes the sound after the folds create it.' }],
  },
  {
    id: 'c-breath', group: 'voice', number: 10, title: 'Posture and breathing', icon: '☁', minutes: 6,
    hook: 'A relaxed body and a low, quiet breath make everything else easier.',
    sections: [
      { heading: 'Posture', body: ['Stand or sit tall as if a thread gently lifts the top of your head. Feet hip-width apart, knees soft, shoulders relaxed and down, chin level (not lifted to reach high notes).'],
        steps: ['Roll your shoulders up, back and let them drop.', 'Let your arms hang loosely.', 'Unlock your knees.', 'Look straight ahead; keep your neck long.'] },
      { heading: 'Breathing for singing', body: [
        'Singers breathe low: the belly and lower ribs widen as you breathe in, while the shoulders stay still. A quiet breath is usually a relaxed one; a gasping noise often means the throat is tight.',
        'Breathing out is where singing happens. The goal is an even, steady flow — not pushing, not holding back. “Support” describes this gentle, controlled release.',
      ], steps: ['Place a hand on your belly.', 'Breathe in through your nose for 3 counts; feel the hand move out.', 'Hiss “sssss” evenly for 8 counts.', 'Repeat 4 times, trying to make the hiss equally strong at the end.', 'Gradually extend the hiss to 12, then 16 counts.'] },
    ],
    terms: [['Low breath', 'Breathing into the belly and lower ribs'], ['Support', 'Controlled, even release of air'], ['Phrase', 'A musical sentence sung on one breath']],
    check: [{ q: 'While breathing in for singing, your shoulders should…', options: ['Rise high', 'Stay relaxed and still', 'Roll forward'], answer: 1, why: 'Lifting shoulders makes the breath shallow and adds tension.' }],
    practice: { label: 'Practise: hold a steady note', href: '#/learn/b05' },
  },
  {
    id: 'c-vowels', group: 'voice', number: 11, title: 'Vowels, consonants and resonance', icon: 'a', minutes: 5,
    hook: 'Vowels carry the tone; consonants carry the words.',
    sections: [
      { heading: 'Singing is mostly vowels', body: [
        'When you sing a long note, almost all the time is spent on the vowel: “a” in “day”, “ee” in “see”. Consonants are short and come at the edges. Singers lengthen vowels and keep consonants quick and crisp.',
        'The five basic singing vowels are ah, eh, ee, oh, oo. Changing between them should change only the shape of your mouth and tongue — not the pitch. That is a great exercise in itself.',
      ] },
      { heading: 'Resonance', body: [
        'Hum on “mmm” with lips lightly closed. Many people feel a buzz around the lips and nose. Then open to “mah” and try to keep that easy buzz. That forward, buzzy sensation is what teachers often call good resonance — it helps the voice carry without pushing.',
        'For Telugu and other Indian languages, keep the many long vowels pure and open, and let consonants (including retroflex sounds like ట and డ) be clear but quick so the melody line is not broken.',
      ] },
    ],
    terms: [['Vowel', 'Open sound that carries the tone'], ['Consonant', 'Short sound that shapes words'], ['Resonance', 'Shaping and amplifying the tone']],
    check: [{ q: 'On a long sung note, most of the time is spent on…', options: ['The consonant', 'The vowel', 'The breath before it'], answer: 1, why: 'Vowels carry the sustained tone.' }],
    practice: { label: 'Lesson: resonance and articulation', href: '#/learn/b09' },
  },
  {
    id: 'c-registers', group: 'voice', number: 12, title: 'Registers: chest, head and mix', icon: '⇵', minutes: 5,
    hook: 'Why your voice changes feel as it goes higher — and why cracks happen.',
    sections: [
      { heading: 'Different “gears”', body: [
        'As you sing from low to high, your voice changes how it works. Low notes often feel like they buzz in your chest (chest voice). High notes can feel lighter and more in your head (head voice). The blend between them is often called mix.',
        'The point where the voice switches gear is a break or passaggio. A sudden jump or crack there is normal for beginners and is not a sign of damage.',
      ], demos: [{ label: 'A slow siren from low to high', play: { type: 'glide', from: 50, to: 67, sec: 5 } }] },
      { heading: 'Smoothing the break', body: [
        'Slide slowly through the break on a soft “oo” or a lip trill. Sing more quietly near the break rather than louder. Over weeks, the gears blend and the crack fades.',
        'These sensations differ from person to person. Vocalis cannot detect which register you are in — it only measures pitch — so use these terms as a guide to what you feel.',
      ] },
    ],
    terms: [['Chest voice', 'Lower, speech-like register'], ['Head voice', 'Higher, lighter register'], ['Mix', 'A blend of both'], ['Passaggio / break', 'Where the voice changes register']],
    check: [{ q: 'A voice crack between registers in a beginner usually means…', options: ['Vocal damage', 'A normal register change that smooths with practice', 'You are tone deaf'], answer: 1, why: 'Breaks are normal. Pain or lasting hoarseness is different — then stop and see a professional.' }],
    practice: { label: 'Warm-up: gentle siren', href: '#/learn/b06' },
  },
  {
    id: 'c-expression', group: 'voice', number: 13, title: 'Dynamics and expression', icon: '◐', minutes: 4,
    hook: 'Soft, loud, growing and fading — the colours that make singing moving.',
    sections: [
      { heading: 'Dynamics', body: [
        'Dynamics are changes in loudness. Musicians use Italian words: piano (p) means soft, forte (f) means loud, crescendo means getting louder, decrescendo means getting softer.',
        'The hard part is changing loudness without changing pitch. Many singers go sharp when they get louder and flat when they get softer. Vocalis can check exactly that.',
      ], demos: [{ label: 'One note: soft → loud', play: { type: 'loud', midi: 60 } }] },
      { heading: 'Phrasing', body: [
        'A phrase is a musical sentence. Expressive singers shape each phrase: they know which word is most important, they lean into it, and they relax at the end. They also choose where to breathe so a phrase is not cut in the middle of a word.',
      ] },
    ],
    terms: [['Piano (p)', 'Soft'], ['Forte (f)', 'Loud'], ['Crescendo', 'Gradually louder'], ['Phrasing', 'Shaping a musical sentence']],
    check: [{ q: 'A common mistake when singing louder is…', options: ['Going sharp', 'Singing slower', 'Losing the vowel'], answer: 0, why: 'Extra push tends to raise the pitch; keep the pitch steady while volume changes.' }],
    practice: { label: 'Lesson: expressive singing', href: '#/learn/b11' },
  },

  // ───────────────────────────────────────────── Becoming a musician
  {
    id: 'c-keys', group: 'musician', number: 14, title: 'Keys and choosing your key', icon: '⚿', minutes: 4,
    hook: 'Any song can be moved up or down to fit your voice.',
    sections: [
      { heading: 'What a key is', body: [
        'A key tells you which note is “home” for a song. A song in C major uses the C major scale and feels finished on C. The same tune can be moved — transposed — so it starts higher or lower. The melody keeps its shape; only the height changes.',
      ], demos: [{ label: 'A tune in one key…', play: seq([60, 64, 67, 64, 60], 1, 100) }, { label: '…and three semitones higher', play: seq([63, 67, 70, 67, 63], 1, 100) }] },
      { heading: 'Pick the key for your voice', body: [
        'Original recordings are in the key that suited the original singer. If a song feels too high or too low for you, change the key rather than straining. In Songs mode, use the Key − / + buttons; Vocalis warns you when a key goes outside your measured comfortable range.',
        'In Indian music the same idea is choosing your Sa (shruti). A singer chooses a Sa that suits their voice, and every song is sung relative to it.',
      ] },
    ],
    terms: [['Key', 'The home note and scale of a song'], ['Transpose', 'Move a melody higher or lower'], ['Shruti / Sa', 'The singer’s chosen tonic in Indian music']],
    check: [{ q: 'A song is too high for you. Best fix?', options: ['Push harder on the high notes', 'Transpose it to a lower key', 'Sing it louder'], answer: 1, why: 'Choosing a suitable key is what professionals do.' }],
    practice: { label: 'Open Songs and change the key', href: '#/songs' },
  },
  {
    id: 'c-harmony', group: 'musician', number: 15, title: 'Harmony and singing in tune with others', icon: '≋', minutes: 4,
    hook: 'Chords, drones, and why tuning becomes obvious when notes sound together.',
    sections: [
      { heading: 'Notes together', body: [
        'Harmony is two or more notes at once. Three notes stacked in 3rds make a chord: C–E–G is C major. When notes are well tuned they lock together smoothly; when one is off you hear a beating or roughness.',
      ], demos: [{ label: 'C major chord', play: { type: 'chord', midi: [60, 64, 67], sec: 2.5 } }, { label: 'Same chord, top note 40 cents flat', play: { type: 'chord', midi: [60, 64, 66.6], sec: 2.5 } }] },
      { heading: 'Drones', body: [
        'A drone is a note held underneath the music — the tanpura in Indian music holds Sa and Pa throughout. Singing against a drone is one of the best ways to train tuning, because you can hear every small deviation as roughness against it.',
      ], demos: [{ label: 'Sa–Pa drone with a melody', play: { type: 'drone', midi: 57, sec: 7, bpm: 70, over: [[57, 1], [59, 1], [61, 1], [64, 2], [61, 1], [59, 1], [57, 2]] } }] },
    ],
    terms: [['Harmony', 'Notes sounding together'], ['Chord', 'Three or more notes together'], ['Drone', 'A steady background note'], ['Tanpura', 'The drone instrument of Indian music']],
    check: [{ q: 'Why is a drone useful for practice?', options: ['It keeps time', 'Small tuning errors are easier to hear against it', 'It is louder than the voice'], answer: 1, why: 'Out-of-tune notes beat against a steady drone.' }],
  },
  {
    id: 'c-indian', group: 'musician', number: 16, title: 'Indian music: swaras, raga and tala', icon: 'ॐ', minutes: 7,
    hook: 'Sa Ri Ga Ma Pa Dha Ni — the foundations of Carnatic, Hindustani and Telugu film music.',
    sections: [
      { heading: 'Swaras', body: [
        'Indian music names notes relative to your Sa rather than by fixed letters: Sa, Ri (Re), Ga, Ma, Pa, Dha, Ni. Sa and Pa are fixed. The others have variants — for example Ri can be lower (Ri₁) or higher (Ri₂). Together there are 12 positions (swarasthanas), just like the 12 Western notes.',
      ], demos: [{ label: 'Sa Ri Ga Ma Pa Dha Ni Sa (Shankarabharanam / Bilawal)', play: seq([57, 59, 61, 62, 64, 66, 68, 69], 1, 90) }, { label: 'Mayamalavagowla (the first Carnatic scale)', play: seq([57, 58, 61, 62, 64, 65, 68, 69], 1, 90) }] },
      { heading: 'Raga', body: [
        'A raga is more than a scale: it is a set of swaras plus rules about how to move between them, which notes to emphasise, and the ornaments (gamakas) that give it character. Mohanam (Sa Ri Ga Pa Dha) has only five notes and is heard in many Telugu songs.',
        'Gamakas are expressive oscillations and slides between swaras. Vocalis trains plain, steady swara positions first; gamakas are not scored. A human teacher is invaluable for them.',
      ], demos: [{ label: 'Mohanam up and down', play: seq([57, 59, 61, 64, 66, 69, 66, 64, 61, 59, 57], 1, 100) }] },
      { heading: 'Tala and shruti', body: [
        'Tala is the rhythmic cycle. Adi tala has 8 beats, counted with claps and finger counts: clap-1-2-3, clap-wave, clap-wave. Shruti means your chosen pitch for Sa (and also the fine pitch positions within the octave).',
        'Indian tuning does not always match piano tuning exactly. Vocalis lets you choose equal temperament or just intonation for swara exercises in Settings.',
      ], demos: [{ label: 'Adi tala: 8 beats', play: { type: 'clicks', beats: [1, 1, 1, 1, 1, 1, 1, 1], bpm: 80 } }] },
    ],
    terms: [['Swara', 'A note relative to Sa'], ['Raga', 'Melodic framework with rules and character'], ['Gamaka', 'Ornamental slide or oscillation'], ['Tala', 'Rhythmic cycle'], ['Shruti', 'Chosen pitch of Sa; also microtonal positions']],
    check: [
      { q: 'Which two swaras are fixed (no variants)?', options: ['Ri and Ga', 'Sa and Pa', 'Ma and Ni'], answer: 1, why: 'Sa and Pa are achala (immovable) swaras.' },
      { q: 'How many beats in Adi tala?', options: ['6', '8', '16'], answer: 1, why: 'Adi tala is an 8-beat cycle.' },
    ],
    practice: { label: 'Practise Sarali Varisai', href: '#/songs/sarali-1' },
  },
  {
    id: 'c-ear', group: 'musician', number: 17, title: 'Ear training and audiation', icon: '◉', minutes: 4,
    hook: 'Great singers hear the note before they sing it.',
    sections: [
      { heading: 'The inner ear', body: [
        'Audiation is hearing music in your head when no sound is present. Before a skilled singer sings a note, they have already “heard” it internally. Weak audiation is the most common hidden cause of singing out of tune.',
        'You can train it: listen to a note, wait silently for two seconds while replaying it in your mind, then sing. Gradually lengthen the silence.',
      ] },
      { heading: 'Ear training games', body: [
        'Short daily ear games build the skill fast: telling higher from lower, hearing whether two notes are exactly the same, and naming intervals. Five minutes a day is more effective than an hour once a week.',
      ] },
    ],
    terms: [['Audiation', 'Hearing music internally'], ['Relative pitch', 'Recognising notes by their distance from others']],
    check: [{ q: 'What is the best order?', options: ['Sing, then listen', 'Listen, imagine it silently, then sing', 'Sing louder until it sounds right'], answer: 1, why: 'Imagining the note first builds the ear–voice connection.' }],
    practice: { label: 'Open ear training', href: '#/learn/ear' },
  },

  // ───────────────────────────────────────────── The road to mastery
  {
    id: 'c-practice', group: 'mastery', number: 18, title: 'How practice really works', icon: '⟳', minutes: 5,
    hook: 'Deliberate practice: why 15 focused minutes beats an hour of singing along.',
    sections: [
      { heading: 'Deliberate practice', body: [
        'Skills improve fastest when practice is focused on a specific weakness, slightly beyond your current level, with immediate feedback, and repeated. Singing whole songs for fun is valuable, but it is not where most improvement comes from.',
        'Vocalis is built around this: it measures each take, tells you the biggest problem, and picks the next exercise from your weakest skill. Difficulty only increases after you prove it with repeated strong takes.',
      ] },
      { heading: 'Spacing and rest', body: [
        'Short daily sessions beat occasional long ones; your brain and voice consolidate between sessions. Voices also tire: warm up gently, take breaks, drink water, and stop if anything hurts. Pain or hoarseness lasting more than about two weeks needs a doctor or a qualified voice specialist.',
      ], steps: ['2 min: warm-up (hum, siren)', '5 min: your weakest skill', '3 min: ear training', '5 min: a song phrase', 'Stop while it still feels good.'] },
    ],
    terms: [['Deliberate practice', 'Focused, feedback-driven practice on weaknesses'], ['Consolidation', 'Learning that settles between sessions']],
    check: [{ q: 'Which session will improve you most?', options: ['One hour of singing along once a week', '15 focused minutes on weak spots every day', 'Only singing full songs'], answer: 1, why: 'Frequent, focused practice with feedback wins.' }],
  },
  {
    id: 'c-songs', group: 'mastery', number: 19, title: 'Learning a song like a professional', icon: '❡', minutes: 4,
    hook: 'The step-by-step method singers use to learn new songs accurately.',
    sections: [
      { heading: 'The method', body: ['Professionals do not learn a song by singing it start to finish over and over. They break it down.'],
        steps: ['Listen to the whole song several times without singing.', 'Choose your key.', 'Split it into phrases.', 'Learn each phrase slowly, on “la” first, then with words.', 'Fix the hardest phrase first; it gets the most repetitions.', 'Join phrases two at a time.', 'Perform the whole song, then review what went wrong.'] },
      { heading: 'In Vocalis', body: ['Songs mode follows exactly this: phrase list, slow tempo, key choice, measured feedback on each phrase, then a full performance. You can add your own songs in swara notation or import a MIDI melody.'] },
    ],
    terms: [['Phrase', 'A musical sentence'], ['Chunking', 'Learning in small pieces, then joining them']],
    check: [{ q: 'Which phrase should get the most practice?', options: ['The first one', 'The hardest one', 'The last one'], answer: 1, why: 'Spend repetitions where the errors are.' }],
    practice: { label: 'Open Songs', href: '#/songs' },
  },
  {
    id: 'c-mastery', group: 'mastery', number: 20, title: 'What mastery means', icon: '★', minutes: 4,
    hook: 'An honest picture of the journey from beginner to master.',
    sections: [
      { heading: 'Mastery is control', body: [
        'A master singer has control: accurate pitch at any speed and dynamic, steady sustained tones, clean leaps, secure rhythm, expressive phrasing, healthy technique across their whole range, and deep musicianship — knowing the music, not just the notes.',
        'It takes years, not weeks. Most people reach confident, in-tune singing of everyday songs within a few months of regular practice. Advanced artistry continues to grow for a lifetime.',
      ] },
      { heading: 'What Vocalis can and cannot do', body: [
        'Vocalis can take you from your first note to precise, measurable control of pitch, steadiness, rhythm and melody, and it shows you objectively whether you are improving.',
        'It cannot judge tone quality, style, emotion, or vocal health, and it cannot teach gamakas or stage performance in depth. For advanced levels, combine it with a qualified human teacher — use Vocalis for daily measured practice between lessons.',
      ] },
    ],
    terms: [['Mastery', 'Reliable control in every musical situation'], ['Musicianship', 'Understanding of music beyond singing the notes']],
    check: [{ q: 'At advanced levels, the best combination is…', options: ['App only', 'A human teacher plus daily measured practice', 'Singing along with recordings'], answer: 1, why: 'A teacher covers artistry and health; measured practice keeps daily work honest.' }],
  },
];

export const conceptsIn = (g: ConceptGroup) => CONCEPTS.filter((c) => c.group === g);

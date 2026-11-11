# Vocalis — a personal singing teacher that measures what you sing

Vocalis listens through your microphone, measures pitch, steadiness and timing in the browser,
tells you specifically what happened, and chooses the next exercise from the evidence.

**Loop:** listen → analyze → diagnose → demonstrate → practise → reassess → improve.

## Android app

Download the APK from the [latest release](../../releases/latest), open it on your phone and allow
installing from this source when Android asks. Grant the microphone permission when you first press Record.
The phone app works offline; its coach is the built-in one (the Claude-powered coach needs the web server).

Build it yourself (needs JDK 17 and the Android SDK):

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Learning from zero to mastery

The **Learn** tab is a five-stage journey — Foundations, Beginner, Intermediate, Advanced, Mastery.
Each stage mixes:

- **Understand** — 20 concept lessons starting from "what is sound?": pitch, notes, octaves, cents,
  scales, intervals, rhythm, how the voice works, breathing, vowels, registers, dynamics, keys,
  harmony, swaras/raga/tala, ear training, how practice works, learning songs and what mastery means.
  Each has playable demonstrations, key words and a quick check.
- **Ear training** — 7 tap-to-answer games (higher/lower, same/different down to 15 cents,
  step/leap, steady beat, intervals, swaras over a drone, all intervals). Pass with 8/10.
- **Sing** — 23 measured lessons across Beginner, Intermediate, Advanced and Mastery.
- **Master** — the last stage also requires every measured skill at 80%+ mastery.

## Run it

Requires Node 20+ (built and tested on Node 22).

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. Microphone access only works on `localhost` or HTTPS.

`npm run dev` starts two processes: the web app (Vite, port 5173) and the coach API (port 8787).
The app works fully without an API key; the AI Coach then uses its built-in rule-based coach.

### Optional: Claude-powered coach

```bash
cp .env.example .env      # then set ANTHROPIC_API_KEY
```

On startup the server asks the Anthropic Models API which models your key can use and picks the
strongest from its preference list (override with `VOCALIS_MODEL`). The key never reaches the browser.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Web app + API with reload |
| `npm test` | Unit and integration tests (Vitest) — synthetic audio through the real detector |
| `npm run test:e2e` | Browser tests (Playwright, uses installed Edge; `PW_CHANNEL=chrome` for Chrome) with a fake microphone |
| `npm run typecheck` | TypeScript, strict |
| `npm run build` | Typecheck + production bundle into `dist/` |
| `npm start` | API server; also serves `dist/` (production) |

## What is implemented

**Practice Studio (core)**
- Microphone capture with voice-call processing disabled, permission/device error handling.
- YIN pitch detection ~60×/s, octave-error repair, silence/noise gating.
- Live target-vs-actual pitch display, note name, Hz and cents, count-in, playhead.
- Reference tones, scales/patterns at normal and slow speed, siren demo, metronome clicks (Web Audio synth — labelled as not a human voice).
- Record and replay each take (kept in memory only).
- Scoring of pitch accuracy, steadiness, drift, hold length, note arrival timing and rhythm evenness.
- Feedback sentences generated from the measured numbers; retry is compared with the previous take.
- Takes that are too quiet/noisy are marked unreliable, explained, and excluded from progress.

**Teaching system**
- Onboarding questionnaire (all skippable) and a 5-step measured baseline; range is never assumed.
- 19 lessons with real content: 12 beginner, 4 intermediate, 3 advanced. Lessons complete only on passing takes.
- Six tracked skills with mastery and levels 1–5; level rises after 4 of the last 5 takes at that level score 80+, falls after 3 of 4 score under 45; manual override available.
- Daily plan and "why this exercise" reasons; rest reminders; vocal-health guidance.

**Songs**
- Phrase-by-phrase practice, full performance, key shift (±7 semitones) with range-fit warning, tempo 60/80/100%.
- Built in: two original melodies (one Telugu-style in Mohanam with original words), two public-domain tunes, three Carnatic varisai, one Hindustani alankar.
- Swara notation entry (`S r R g G m M P d D n N`, octaves, holds, rests) and MIDI melody import.
- Configurable Sa and swara tuning: equal temperament or 5-limit just intonation.

**Progress**
- Practice minutes, streaks, pitch/in-tune/rhythm trends, mastery, personal bests, improving skills, range observations, recommendations.
- Measurement quality charted separately from performance.

**AI Coach**
- Built-in structured coach that answers from stored measurements; fixed safety response for pain/hoarseness.
- Optional Claude coach behind a provider abstraction, structured output, input validation, rate limit, graceful fallback.
- Practice history is shared with the coach only if you switch it on.

**Privacy**
- Audio never leaves the browser and is never stored. Scores live in this browser's local storage.
- Export, import and delete-all in Settings.

## Test and build results (last run on this machine)

- `npm test`: 110 tests passed — pure sines 82–988 Hz at 44.1/48 kHz, harmonic and weak-fundamental tones (octave traps), silence, noise, noisy tones, invalid buffers, flat/sharp/wrong-note/octave-off takes, drift, wobble, timed melodies, rhythm (even, uneven, rushing, missing beats), range check, adaptive rules, lesson completion, persistence across restart, corrupt data, swara and MIDI parsing, coach safety, concept-lesson integrity, ear-training question generation, journey progression.
- `npm run test:e2e`: 9 tests passed in Microsoft Edge with a fake microphone playing a 220 Hz voice-like tone — onboarding and range check, reload persistence, live note detection, accurate take passes, wrong note fails, retry comparison, replay, permission denied, no device, unsupported browser, lessons, songs, coach, theme, phone layout, concept lesson + quiz + ear game + journey advancing.
- `npm run typecheck` and `npm run build`: clean.

## Known limitations

- **Not yet tried with a human voice on real hardware by the author of this build.** All audio tests use synthetic tones (in unit tests and through the browser's fake microphone). Real voices have vibrato, breathiness and consonants; expect thresholds to need tuning.
- The live Claude coach path has not been exercised against the real API (no key was available). It typechecks and falls back cleanly when unconfigured.
- Only Edge (Chromium) was automated. Firefox and Safari are untested; Safari may ignore the request to disable echo cancellation.
- Timing is scored relative to your own average delay, because device latency cannot be separated from reaction time without calibration.
- Vibrato lowers the steadiness score. Gamakas are not modelled.
- Reference sounds are synthesizer tones; there are no human vocal demonstrations.
- Tone quality, breath support, resonance, tension and vocal health are not measured, and the app says so.
- Analysis runs on the main thread via `requestAnimationFrame`; a backgrounded tab aborts the take.
- Data is per browser and per device. No accounts or sync.
- No import of audio recordings as song references (only MIDI and swara text).

## Roadmap (in priority order)

1. Validate and tune thresholds with real singers and several microphones/phones.
2. Latency calibration (clap test) so absolute timing can be scored.
3. Move analysis to an AudioWorklet for background-safe, lower-jitter capture.
4. Vibrato-aware steadiness; pYIN/Viterbi smoothing for breathy voices.
5. Licensed or self-recorded human vocal demonstrations.
6. Reference melody extraction from user-provided audio.
7. Tala-based rhythm exercises and raga-specific phrase practice; gamaka visualisation.
8. Optional accounts and server sync (the `Store` already takes an injectable backend).
9. Firefox/Safari/Android/iOS test matrix; PWA install.

## Deployment

```bash
npm ci
npm run build
ANTHROPIC_API_KEY=... PORT=8787 npm start
```

One Node process serves both the app and `/api`. Put it behind HTTPS (required for the microphone) —
for example Caddy or nginx as a reverse proxy, or any Node host (Render, Fly.io, Railway).
Without the coach API, `dist/` is a static site and can be hosted on any static host; the app falls
back to the built-in coach.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for design decisions.

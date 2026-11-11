# Vocalis architecture

## Principle

Measurement is deterministic and local. The language model only explains and plans, from numbers
the measurement layer produced. Nothing in the UI shows a pitch, score or trend that was not computed
from a recorded take.

```
Browser                                                          Node server
┌──────────────────────────────────────────────────────────┐    ┌───────────────────────┐
│ mic → MicSession → AnalyserNode frames → YIN (pitch.ts)   │    │ /api/health           │
│                         │                                 │    │ /api/coach            │
│                         ▼                                 │    │   validate (zod)      │
│   Frame[] ──► analysis.ts ──► Analysis ──► feedback.ts    │    │   rate limit          │
│                                   │            │          │    │   LLMProvider         │
│                                   ▼            ▼          │    │     └ AnthropicProvider│
│                    engine.ts (mastery, levels, next)      │    │ static dist/ (prod)   │
│                                   │                       │    └───────────────────────┘
│                                   ▼                       │               ▲
│                     store.ts → localStorage               │   text + numeric summary only
│  UI: ExerciseRunner, PitchCanvas, pages ──────────────────┼───────────────┘ (opt-in)
└──────────────────────────────────────────────────────────┘
```

## Folder map

| Path | Responsibility |
|---|---|
| `src/audio/pitch.ts` | YIN detector (pure function on a sample buffer) |
| `src/audio/track.ts` | Frame type, statistics, octave-jump repair, gating |
| `src/audio/analysis.ts` | Frames + exercise → measurements, reliability, scores |
| `src/audio/notes.ts` | Hz/MIDI/cents, note names, swaras, tuning systems |
| `src/audio/synth.ts` | Reference tones, glide, clicks (Web Audio) |
| `src/audio/mic.ts` | getUserMedia, error classification, recording |
| `src/core/exercises.ts` | Exercise specs, per-skill/level generator, fitting to the singer's range |
| `src/core/feedback.ts` | Measurements → beginner-language feedback |
| `src/core/engine.ts` | Mastery, level changes, recommendations, daily plan |
| `src/core/curriculum.ts` | Lessons and completion rules |
| `src/core/songs.ts` | Song library, swara parser, MIDI import |
| `src/core/stats.ts` | Progress statistics and the coach context summary |
| `src/core/coachLocal.ts` | Built-in rule-based coach and safety response |
| `src/core/store.ts` | Persistence with an injectable key-value backend |
| `src/components/` | ExerciseRunner (the practice loop), PitchCanvas, ResultCard |
| `src/pages/` | Home, Learn, Studio, Songs, Progress, Coach, Settings, Onboarding |
| `server/` | API server and LLM provider abstraction |
| `tests/`, `e2e/` | Vitest and Playwright suites |

## Key decisions and trade-offs

**Pitch detection: YIN, in the browser.** YIN is accurate for monophonic voice, cheap enough to run
60 times a second in JavaScript, and has a natural confidence value (1 − CMNDF minimum). The search
stops at the first sub-threshold dip, which avoids most octave-down errors; a neighbour-median pass
repairs isolated octave jumps, and analysis folds whole-octave offsets so someone singing the right
note an octave away is told so rather than failed. pYIN would be smoother on breathy voices but needs
an HMM pass and more CPU; it is on the roadmap. Browser-side processing means zero upload latency and
no audio leaving the device.

**AnalyserNode + requestAnimationFrame, not AudioWorklet.** Simpler, no extra module loading, and
enough for ~16 ms resolution. The cost: frames stop when the tab is hidden (the take is aborted with
a message) and timing resolution is limited by frame rate (reported in `quality.frameMs`).

**Voice-call processing off.** Echo cancellation, noise suppression and auto gain distort sung pitch.
Consequence: with speakers, reference audio would leak into the microphone, so references play before
the take and stop during it. A "headphones" setting enables guide tones/clicks while recording.

**Reliability before scoring.** Each take gets a confidence level from voiced-frame count,
signal-to-noise, clarity, clipping and frame rate. Low confidence ⇒ no score, no mastery change, and
the reason is shown.

**Scoring** (also shown in the app under "How this was measured"):
- Pitch per note = 60% share of frames within tolerance + 40% closeness of the median (5 c → 100, 100 c → 0).
- Steadiness = standard deviation of cents after the first 150 ms (8 c → 100, 60 c → 0).
- Melody timing = arrival of each note vs. the grid after removing the best constant delay (60 ms → 100, 300 ms → 0).
- Rhythm = spread of onset offsets after removing the median delay (20 ms → 100, 120 ms → 0), scaled by beats matched.
- Tolerance by level: ±50, 50, 45, 40, 30, 25 cents. Pass mark 70.
- Loudness never enters a pitch score.

**Latency honesty.** Output-to-input latency is unknown per device, so a constant delay is estimated
and removed, and reported as "not scored". Only relative timing is judged.

**Range is measured, never assumed.** Until a range check has been recorded, pitch exercises have no
targets and the UI inserts the range check first. Exercises start on the measured home note and are
shifted to stay inside the measured span.

**Adaptive engine.** Mastery is an exponential average of score × level ceiling (60/70/80/90/100%), so
easy material cannot fill the bar. Level changes need repeated evidence at the current level.
Recommendations prefer what recent takes pointed to, then skills with no data, then the weakest.

**Indian music.** Songs and swara exercises are stored as semitone degrees from Sa; Sa is configurable
(suggested from the measured range). Targets are fractional MIDI so tuning can be equal-tempered or
5-limit just intonation. Gamakas are out of scope and stated as such.

**Persistence: localStorage instead of MongoDB.** For a single learner this removes all setup, keeps
data on the device, and works offline. `Store` takes a `KV` interface, so a server-backed
implementation can be added without touching callers. Trade-off: no cross-device sync.

**Server: plain `node:http`.** Two routes and static files do not justify a framework. It validates
input with zod, caps body size, rate-limits per address, sets a CSP and blocks path traversal.

**LLM integration.** `LLMProvider { status(), coach() }`. The Anthropic implementation lists models
via the Models API and uses the strongest available from a preference list (or `VOCALIS_MODEL`),
requests structured output (`answer`, `suggestedSkill`, `safety`), and steps down one model on a
refusal or model-level error. Health concerns are answered by fixed local text and never sent to the
model. If the provider is missing or fails, the built-in coach answers and says so.

## Song Learning Studio (YouTube)

```
Songs → Learn any song ──paste link──► parseYouTubeUrl ──► YtSong {videoId, title, sections[]} (localStorage)
                                                         │
SongStudio ── useYouTube (official IFrame API, youtube-nocookie host, no autoplay, playsinline)
   │            └─ 100 ms poll → loopAction(time, section) → seekTo / pauseVideo   (section repeat)
   │            └─ onError codes → explainPlayerError (2/5/100/101/150/152/153)
   ├─ oEmbed (official, CORS-enabled, no key) → title/author; 401 ⇒ embedding disabled
   ├─ /api/youtube/search (server, YouTube Data API v3, key server-side, optional)
   ├─ Practice: sectionSpec(song, section)
   │     no reference  → kind 'free'   → analyze(): segments, range, steadiness — never scored, never moves mastery
   │     reference     → kind 'melody' → existing timed comparison (per-note cents, timing), provenance shown
   ├─ Reference editor: swaras (relative to Sa) · note names (absolute) · MIDI file — always typed/provided by the learner
   └─ Teacher: songTeacher() rule-based, EN/Telugu, every block tagged
                reference | measured | lyrics | general | estimate | safety
               or /api/coach with songCoachContext() + stricter system rules when Claude is configured
```

**The key constraint.** The embedded video plays inside YouTube's cross-origin iframe. Its audio is not
available to Web Audio, and Vocalis does not attempt to download, capture or extract it. Therefore:

- *Mode A (YouTube-guided)* measures only the learner's microphone: notes held (segmented from the
  pitch track), range, steadiness of long notes, time voiced. Feedback states explicitly that no
  comparison with the song is possible. These takes are never scored and never change mastery.
- *Mode B (reference comparison)* is enabled only when the learner supplies a melody (swaras, note
  names or an authorised MIDI file). The existing melody analysis then gives per-note deviation and
  timing. The reference's provenance travels with the exercise and is shown with every result.

**Audio bleed.** In "sing along" mode the video plays while the microphone records. Through speakers,
the microphone also hears the recording, and the two cannot be separated. Takes recorded that way
without the headphones setting are labelled and their confidence capped at "medium"; the default mode
is "Listen, then sing", which pauses the video during the take.

**Section repeat** uses polling (the IFrame API has no time-update event): every 100 ms the current
time is compared with the section by the pure function `loopAction`, which is unit-tested, including a
simulated playback clock.

**Testing split.** `e2e/youtube.spec.ts` replaces the IFrame API with a deterministic fake
(`e2e/fixtures/fake-youtube-api.js`) that records play/pause/seek/rate calls and can raise error
codes — this tests Vocalis's behaviour, not YouTube's. `e2e-real/` loads the real API and a real
embeddable video over the network (`npm run test:e2e:real`).

## Security review notes

- API key only in server environment; never bundled (the client only calls `/api/*`).
- No audio, names or free-text profile fields beyond the stated goal are sent to the provider; context is sent only with consent.
- User/context text is wrapped in tags and the system prompt treats it as data.
- Server logs error categories only — never messages, context or credentials.
- Imported JSON is passed through `hydrate()`; imported MIDI is size-capped and bounds-checked.
- React escapes all rendered text; no `dangerouslySetInnerHTML`.

## Testing approach

- **Unit/integration (Vitest):** synthetic signals are pushed through the real detector and analysis
  with the same windowing as the app. Attempt records in learning tests are produced by that pipeline,
  not hand-written.
- **End-to-end (Playwright):** Chromium's fake media device plays a generated WAV into `getUserMedia`,
  so capture → detection → scoring → storage run unmodified in a real browser. Error paths are
  exercised by replacing `getUserMedia`.

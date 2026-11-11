# Vocalis — a personal singing teacher that measures what you sing

Vocalis listens through your microphone, measures pitch, steadiness and timing in the browser,
tells you specifically what happened, and chooses the next exercise from the evidence. It now also
teaches songs from YouTube links — especially Telugu film songs — one line at a time.

**Loop:** listen → analyze → diagnose → demonstrate → practise → reassess → improve.

## Quick start

Requires Node 20+ (built and tested on Node 22).

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. Microphone access only works on `localhost` or HTTPS.
`npm run dev` starts the web app (Vite, port 5173) and the API (port 8787). Everything works without
any API keys; keys only add the Claude-powered coach and YouTube search.

### Optional keys (`cp .env.example .env`)

| Variable | Adds | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude-powered coach (general and song questions) | The server lists the models your key can use and picks the strongest from its preference list; override with `VOCALIS_MODEL`. Key stays on the server. |
| `YOUTUBE_API_KEY` | "Search YouTube" by song name | Official YouTube Data API v3. 100 quota units per search; default free quota 10,000 units/day (≈100 searches). Pasting a link never needs a key. |

## Android app

Download the APK from the [latest release](../../releases/latest), open it on your phone, allow
installing from that source, and allow the microphone when you first press Record. The phone app works
offline for everything except YouTube (which needs internet); its coach is the built-in one.

```bash
npm run build && npx cap sync android && cd android && ./gradlew assembleDebug
```

## Learn your first Telugu song

1. **Songs → Learn a song from YouTube.** Type the song name, paste the link (watch, youtu.be or
   Shorts), choose Telugu, press *Open in studio*.
2. If YouTube says the owner does not allow embedding (common for official movie-song uploads), try
   another upload of the same song (a lyrical or audio-only upload often allows it), or keep going
   with the video playing on YouTube elsewhere — every other step still works.
3. Play the video. At the start of the first pallavi line press **Set start = now**, at its end
   **Set end = now**, label it "Pallavi line 1", **Save section**. Use −/+ to trim by half a second.
4. **Play section** with *Repeat* on. Listen 3–4 times; use Speed 0.75× if it is fast.
5. **Practise → Listen, then sing → Record.** Sing the line from memory. You get measured feedback on
   your voice (notes you held, range, steadiness) — clearly marked as *not compared with the song*.
6. For real note-by-note scoring, open **Reference melody** and enter the swaras (e.g. `G G P - | D P G -`)
   or note names from a teacher, a songbook or your own ear, or import a MIDI file you may use.
   Set your Sa in Settings first. Then record again: every note is compared, with its source shown.
7. **Words & notes:** type the Telugu words for the line; a transliteration appears (capital T D N L =
   retroflex). Add notes to yourself, such as where to breathe.
8. **Teacher (తెలుగు / English):** ask "Which notes rise and fall here?", "Where should I breathe?",
   "Can I sing this in a more comfortable key?"… Every answer is tagged: *from your reference*,
   *measured from your voice*, *from your words*, *general advice*, or *estimate — not verified*.
9. Follow **Next step**, then add the next line. Your sections, references, words and scores are saved
   on this device; come back any time from Songs → Your YouTube songs.

## Feature status — one combined specification

✅ = implemented and verified by automated tests. ⚠️ = implemented but not verified in that setting.

### Foundation (original master specification)

| Area | Status |
|---|---|
| Onboarding questionnaire (skippable) + 5-step measured baseline; range never assumed | ✅ |
| Microphone permission, denial, missing device, unsupported browser handling | ✅ |
| YIN pitch detection, octave-error repair, silence/noise gating, loudness independent of pitch | ✅ (synthetic tones 82–988 Hz, noise, silence, invalid buffers) |
| Live target-vs-actual display, note, Hz, cents; record + replay; retry comparison | ✅ (browser fake microphone) |
| Scoring: pitch, steadiness, drift, hold length, note timing, rhythm evenness; unreliable takes not scored | ✅ |
| Five-stage journey from zero to mastery: 20 concept lessons with demos and checks, 7 ear-training games, 23 measured singing lessons (Beginner → Mastery) | ✅ |
| Adaptive engine: mastery per skill, evidence-based level changes, manual override, daily plan | ✅ |
| Songs: phrase practice, key/tempo, original + public-domain + Carnatic/Hindustani material, swara entry, MIDI import, configurable Sa and tuning | ✅ |
| Progress dashboard; measurement quality separated from performance | ✅ |
| Built-in coach + safety response; Claude provider abstraction with structured output and fallback | ✅ built-in · ⚠️ Claude path never called (no API key available here) |
| Vocal health: warm-ups, rest reminders, stop-and-see-a-professional guidance | ✅ |
| Privacy: no audio stored or uploaded; export/import/delete | ✅ |
| Human vocal demonstrations | ❌ not implemented (synth references only, labelled as such) |

### Extension (YouTube Song Learning Studio)

| Area | Status |
|---|---|
| URL validation/normalisation: watch, m./music., youtu.be, Shorts, embed, nocookie, live, `t=` start; rejects channels, playlists, other sites, bad IDs | ✅ (32 URL cases) |
| Official IFrame Player API, privacy-enhanced host, no autoplay, inline on phones, responsive 16:9 | ✅ mocked · ✅ real video in Edge and Chrome |
| Title/author via official oEmbed; embedding-disabled detected (401) | ✅ mocked · ✅ real (title) |
| Play/pause, ±5 s, speed, current time; set start/end from the player; typed times; validation | ✅ |
| Section repeat (seek at end) and stop-at-end | ✅ mocked (exact seek calls) · ✅ real video |
| Player errors 2/5/100/101/150/152/153 + script-load failure explained, with "Open on YouTube" | ✅ mocked |
| Mode A: YouTube-guided practice — your voice measured (notes held, range, steadiness), never scored, never changes mastery, clearly labelled | ✅ |
| Listen-then-sing (video paused while recording) and sing-along (video starts with the take) | ✅ mocked |
| Audio-bleed warning and confidence cap when singing along through speakers | ✅ |
| Mode B: reference comparison from swaras, note names or MIDI; provenance shown; per-note cents and timing; key shift of the reference | ✅ |
| Saved songs, sections, references, words, notes and take history; survive reload; malformed imports dropped | ✅ |
| Telugu/English teacher: 9 guided questions + free questions, evidence-tagged answers, Telugu transliteration, safety routing | ✅ built-in · ⚠️ Claude path never called |
| YouTube Data API search (server-side key, embeddable-only results) | ⚠️ implemented; not exercised (no key available here) |
| YouTube inside the Android app's WebView | ⚠️ not verified on a device; YouTube may refuse embeds in WebViews (error 152/153), which the app explains |

## Test and build results (last run on this machine)

- `npm run typecheck`, `npm run build`: clean.
- `npm test`: **159 passed** across 5 files — pitch detection, analysis and scoring, learning engine,
  journey/concepts/ear training, and the YouTube studio (URL parsing, timestamps, section repeat,
  player errors, references, free-singing analysis, bleed labelling, persistence, teacher).
- `npm run test:e2e`: **38 passed** — 19 tests each in Microsoft Edge and Google Chrome, with a fake
  microphone and, for the 10 studio tests, a mocked YouTube IFrame API.
- `npm run test:e2e:real`: **1 passed** in Edge and in Chrome — real YouTube player, real oEmbed title,
  real playback clock and section repeat on a public embeddable video.

## Known limitations

- **No real human voice or real phone has been tested.** Audio tests use synthetic tones (unit tests and
  the browser's fake microphone). Expect thresholds to need tuning for vibrato and breathy voices.
- **Vocalis cannot hear YouTube.** The video's audio is inside YouTube's iframe; exact comparison needs
  a reference melody you provide. Vocalis never extracts or stores YouTube media.
- Many official Telugu movie-song uploads disable embedding; those can only be played on YouTube.
- The reference melody's timing is its own (bpm-based); it is not synchronised to the video's timeline.
- Gamakas are not modelled or scored; swara references are plain positions.
- Firefox and Safari are not automated (the fake-microphone flags are Chromium-only).
- Timing is scored relative to your own average delay (device latency cannot be separated).
- Analysis runs on the main thread; a backgrounded tab aborts the take.
- Data is per browser/device; no accounts or sync.

## Roadmap (in priority order)

1. Validate with real singers, microphones and phones; tune thresholds.
2. Verify YouTube embedding inside the Android WebView; if refused, open sections in the YouTube app with deep links.
3. Optional offset to align a reference melody with the video section for sing-along comparison.
4. Latency calibration so absolute timing can be scored.
5. AudioWorklet capture; vibrato-aware steadiness; pYIN smoothing.
6. Licensed human vocal demonstrations; gamaka visualisation; tala exercises.
7. Optional accounts and sync (the `Store` already takes an injectable backend).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Web app + API with reload |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | Browser tests in Edge and Chrome (`PW_CHANNEL=msedge` for one) |
| `npm run test:e2e:real` | Real-network YouTube check |
| `npm run build` / `npm start` | Production build / serve app + API |

## Deployment

```bash
npm ci && npm run build
ANTHROPIC_API_KEY=... YOUTUBE_API_KEY=... PORT=8787 npm start
```

One Node process serves the app and `/api` with a CSP that allows only the official YouTube player.
Put it behind HTTPS (required for the microphone). Without keys, `dist/` also works as a static site.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for design decisions.

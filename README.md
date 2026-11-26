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

### Optional keys

Copy `.env.example` to `.env` in the project folder and fill in what you have. The server reads it at
start-up; real environment variables win. Never put keys in `src/` — the browser bundle only ever calls
`/api/*`. Check what the server found at `http://localhost:8787/api/health` (it reports availability and
the chosen model, never the key).

| Variable | Adds | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude-powered coach (general and song questions) | The server lists the models your key can use and picks the strongest from its preference list; override with `VOCALIS_MODEL`. Key stays on the server. |
| `YOUTUBE_API_KEY` | "Search YouTube" by song name | Official YouTube Data API v3. 100 quota units per search; default free quota 10,000 units/day (≈100 searches). Pasting a link never needs a key. |

## Android app

### Install on your phone

1. On the phone, open the [latest release](../../releases/latest) and download `Vocalis-v1.6.0.apk`. (If you have v1.1.0 or later, it updates in place — same key, data kept.)
2. **If you installed v1.0.0 before, uninstall it first.** v1.0.0 was signed with a development key and
   v1.1.0 and later with the release key; Android refuses to update across different keys ("App not installed").
   Uninstalling deletes the app's saved progress — use *Settings → Export* in v1.0.0 first if you want it.
3. Open the downloaded file and allow "Install unknown apps" for your browser or file manager when asked.
4. Open Vocalis and allow the microphone when you first press Record.

Package `com.vocalis.singing`, version 1.6.0 (code 8), Android 5.1+ (API 22), permissions: microphone,
internet (YouTube, update check, your own coach server), audio settings, notifications (only if you turn on the
daily reminder). The phone app works offline for everything except YouTube; its AI coach needs your own hosted
server (see *Hosting the coach*), otherwise the built-in coach answers. No API key is ever on the phone.

Check the download (Windows PowerShell: `Get-FileHash Vocalis-v1.6.0.apk`; macOS/Linux: `shasum -a 256`):
`aaa63ea16ffb689bd1c2a7058faaaad3f867817f5b35feb3173a63b01ee04ac2`.
Signing certificate SHA-256: `e11a5bc81b757e97dbd538d7ee5e7f9967097af1d6d54e451aa44db447e1d08e`.

### Build it yourself

```bash
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug      # debug build, signed with your local debug key
cd android && ./gradlew assembleRelease    # release build (signed only if a key is configured)
```

Release signing reads `~/.vocalis-signing/keystore.properties` (or the file named by
`VOCALIS_KEYSTORE_PROPS`) with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. The key is never
in the repository. Without that file the release APK is built unsigned.

### New in 1.6.0 — get the notes of any song from audio

In the Song Studio (Reference melody → *Get the notes from audio*), Vocalis can now write down a line's melody for you:

- **From a song file you have** (MP3, M4A, WAV…): it analyses exactly the section you marked (or times you choose).
- **By listening through the microphone** while the YouTube section plays aloud.

It runs Spotify's open-source **Basic Pitch** model (Apache-2.0) on the device (nothing is uploaded), picks the main sung line
from everything it hears (ignoring held drones and low bass), checks octaves against Vocalis's own voice detector where
the voice is alone, and turns the result into editable note names already synced to where the line starts. It is always
a **draft**: one clear voice over light accompaniment works well; chorus, dense orchestration and fast gamakas cause
mistakes, so listen and correct by ear. Vocalis still never reads audio out of the YouTube player.

### New in 1.5.0

- **First geetham: Sri Gananatha (Malahari)** — lesson and built-in song, swaras as printed in the NIOS Carnatic Music
  course (Module II), line by line and in second speed; words shown with each line.
- **Varnams**: a lesson on varnam structure and a step-by-step method to practise *your teacher's* varnam notation
  (Vocalis does not bundle varnam notation, because versions differ between schools).
- **Gamaka check** (Riyaz room): record your teacher singing a phrase, then sing it yourself. Vocalis aligns the two
  pitch lines in time and compares their *shape* — missing or extra oscillations, slides, wrong resting notes — with a
  chart. Only pitch numbers are stored, never audio. It judges closeness to your teacher's rendition, not universal raga rules.
- **Reference ↔ video sync** (Song Studio): tap when the first note starts, fit the tempo to the line, and sing along
  with the video while being scored note by note against the reference.
- **Audio-delay calibration** (Settings): measures your device's speaker→microphone delay, so rhythm exercises can
  score whether *you* were early or late.
- **More ragas**: Hanumatodi, Kambhoji, Bilahari, Madhyamavati, Shivaranjani, Shuddha Dhanyasi (Carnatic path, 13 ragas
  in total), and a new **Hindustani path**: Sa and sargam, alankars (paltas), thaats, and Yaman, Bhupali, Bhairav, Kafi,
  Durga, Malkauns.
- **Sync between devices** without an account: a private sync key, end-to-end encrypted on the device; the server stores
  only an unreadable blob. Progress from both devices is merged (nothing lost); settings stay per device. Needs your hosted
  server with `VOCALIS_SYNC_DIR`.

### New in 1.4.0 — a complete daily-practice teacher

- **Riyaz room** (new tab): electronic **tanpura** (Sa from your profile, Pa / Ma / Ni first string, speed, fine tuning),
  **live swara tuner** (which swara you are singing relative to Sa, ± cents), **tala keeper** (Adi, Rupaka, Teentaal with
  clap / finger / wave), and a **guided 4-minute warm-up** (posture, breathing, lip trills / straw, humming, vowels, sirens).
- **Carnatic path** (Learn → Carnatic path): shruti with the tanpura, **sarali varisai 1–9**, **janta varisai**, the first
  **alankaram**, and **seven ragas** — Mohanam, Shankarabharanam, Kalyani, Hindolam, Hamsadhwani, Kharaharapriya, Abhogi.
  Two new ear games: *Which raga?* and *All seven swaras*.
- **Fair vibrato scoring**: regular vibrato (4–8 Hz) is detected and reported (rate, depth); tuning and steadiness are
  measured on its centre. **Ornament-tolerant swara scoring** (Settings) averages gamaka-like oscillations; it does not
  judge whether a gamaka is right for the raga.
- **Melody from your singing**: in the Song Studio, after a take without a reference, Vocalis can draft the line's
  notes from *your* voice (never from the YouTube audio) — editable, and labelled as a draft to check by ear.
- **Best take vs this take**: scores and note-by-note distance from each target side by side, plus the best take's
  recording while the app is open.
- **Weekly plan** on Home (a focus per day, warm-up first, weakest skill revisited, one light day) and a **daily
  reminder** (Android: real notification even when closed; desktop/browser: while Vocalis is open).
- **Export works on Android** (system share sheet: save to Files/Drive or send).
- **Kannada** in the song teacher (with Kannada lyric transliteration) and on the onboarding screens, alongside Telugu.
- **Update check** (once a day, can be turned off) with a direct download link for your platform.
- **Your own hosted coach server** for the phone app (Settings → Coach server), protected by an access code.

### New in 1.2.0

- **Back / Forward** buttons on every screen; the phone's Back button now returns to the previous screen (before, it closed the app).
- **Telugu and Kannada explanations** (top bar తెలుగు / ಕನ್ನಡ, or *Settings → Explanation languages*): turn on either, both or neither. Shown under every concept section, every lesson objective, the Song Studio steps, and result headlines and tips. Written with AI help and not yet reviewed by a native-speaking music teacher; numbers in measured feedback stay in English.
- **Song Studio steps 1–8 are tappable**, with a hint line saying what to do next.

## Desktop app (Windows)

Download from the [latest release](../../releases/latest):

- `Vocalis-1.6.0-setup.exe` — installer (Start-menu entry, uninstaller). SHA-256 `08eb08fa0dd2aefe12933d2903e48f4e793130d381c9307fd48a8526e2413a1c`
- `Vocalis-1.6.0-portable.exe` — runs without installing. SHA-256 `600ec61377ba402a92d804ada0732ee33d39587683a535709778a8b9842f5501`

The files are not code-signed, so Windows SmartScreen shows "Windows protected your PC" — choose **More info → Run anyway**.

Unlike the phone app, the desktop app runs the Vocalis server inside the app (reachable only from this computer, port 47831),
so the **AI coach and YouTube search work on desktop** once you add your own keys: menu **Vocalis → Open API key file (.env)**,
add `ANTHROPIC_API_KEY=…` and/or `YOUTUBE_API_KEY=…`, save, restart Vocalis. Keys stay in that file and are never sent to the page.
Microphone is allowed only for Vocalis's own page; camera, location and other permissions are refused.
Back / Forward: the buttons at the top, or Alt+← / Alt+→.

Build it yourself: `npm run desktop` (run from source) or `npm run desktop:build` (creates `release-desktop/`).
Desktop smoke test (launches the real app with a throwaway profile, plays a real YouTube video): `node e2e-desktop/desktop.mjs`
(add `VOCALIS_EXE=release-desktop/win-unpacked/Vocalis.exe` to test the packaged app).
## Hosting the coach (for the AI coach on your phone)

The Android app has no server inside it. To use the Claude-powered coach on the phone, run your own Vocalis server:

1. **Render (simplest):** fork this repository, then in Render choose *New → Blueprint* and pick your fork; it reads
   `render.yaml`. Paste your `ANTHROPIC_API_KEY` when asked. Render generates `VOCALIS_ACCESS_CODE`.
   **Docker anywhere:** `docker build -t vocalis .` then
   `docker run -p 8787:8787 -e ANTHROPIC_API_KEY=… -e VOCALIS_ACCESS_CODE=… -e VOCALIS_ALLOW_ORIGINS=https://localhost vocalis`
   behind HTTPS.
2. In the app: **Settings → Coach server**, enter the server's `https://` address and the access code, **Save and test**.

Server settings: `VOCALIS_ACCESS_CODE` (required header for the coach and search, so strangers cannot spend your API
budget), `VOCALIS_SYNC_DIR` (folder for encrypted sync blobs; enables device sync — on Render's free plan it is wiped on restart, and devices simply re-upload on their next sync), `VOCALIS_ALLOW_ORIGINS` (comma-separated origins allowed to call the API from another site — `https://localhost`
is the Android app). Requests carry your question and, only if you allow it, practice numbers — never audio.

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

## Test and build results (last run on this machine, 2026-11-26, version 1.6.0)

- `npm run typecheck`, `npm run build`: clean.
- `npm test`: **223 passed** across 12 files. New in 1.6.0: the real Basic Pitch model (CPU, in Node) extracts a
  voice-like melody note for note, alone and over a held chord accompaniment, turns it into a draft of the right note
  names, and the octave check fixes a lone voice's octave error but leaves notes with accompaniment alone.
- Browser tests (Edge): the audio-file path (real model in the browser: a WAV of A3 C4 D4 E4 D4 C4 over a drone becomes
  that draft and is saved as the reference) and the microphone path pass — also against the production server with its
  security policy. The rest of the suite passed in 1.5.0 (25 of 25).
- Desktop smoke test on the packaged `Vocalis.exe`; Android release APK signed with the same key as 1.1.0.

**Not verified:** extraction on real film-song recordings and through real speakers, a real Android phone, a real voice,
the gamaka check with a teacher, delay calibration on real speakers, sync through a deployed server, the AI coach with a real key.
## Testing with your own voice

Use a quiet room, a phone or laptop microphone 20–30 cm away, and no headphones unless the step says so.

| # | Do this | Expect |
|---|---|---|
| 1 | Onboarding range check: slide from your lowest comfortable note to your highest | A range that matches what you feel; nothing assumed before you sang |
| 2 | Practice → match a note: sing it as steadily as you can | "In tune" within roughly ±20 cents; the live line sits on the target |
| 3 | Same note, deliberately a little flat, then sharp | The result says flat/sharp, by about the amount you moved |
| 4 | Same note very softly, then loudly | Pitch score about the same; loudness is not counted as pitch |
| 5 | Sing the right note an octave lower | Recognised as the right note an octave away, not as wrong |
| 6 | Hold a long note with natural vibrato, then straight | Pitch correct both times; the vibrato take says *vibrato detected (rate, depth)* and its steadiness is not penalised |
| 10 | Riyaz room: start the tanpura (with headphones), open the tuner, sing Sa and Pa | Tuner shows Sa / Pa near 0 cents when it sounds in tune to you |
| 11 | Song studio, a line with no reference: sing it, then *Use as reference* | A draft of the notes you sang; correct any wrong notes by ear |
| 7 | Press Record and stay silent; then talk instead of singing | "Could not measure" / unreliable; no score |
| 8 | Play music from a speaker and sing over it | Expect lower confidence; results with music are not trustworthy |
| 9 | Song studio: one section, Listen-then-sing, then add swaras and repeat | First take labelled *not compared*; second take scored note by note |

If a result looks wrong, Settings → Export saves the measured numbers (never audio) so they can be checked.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Microphone blocked" in the browser | Allow the microphone in the address-bar site settings; use `localhost` or HTTPS |
| "Microphone blocked" on Android | Android Settings → Apps → Vocalis → Permissions → Microphone → Allow |
| "App not installed" when updating from v1.0.0 | Uninstall v1.0.0 first (different signing key) |
| YouTube: "The owner does not allow playback in other apps" (101/150) | Try another upload of the song, or play it in YouTube and use the studio for the rest |
| YouTube error 152/153 inside the Android app | YouTube refused the in-app player; use *Open on YouTube*. Please report it — this is unverified on devices |
| Coach says "Built-in coach (AI unavailable …)" | No `ANTHROPIC_API_KEY`, key rejected, or rate-limited; the message says which. The built-in coach still answers |
| "YouTube search is not configured" | Set `YOUTUBE_API_KEY`, or paste a link (always works) |
| Every take says "could not measure" | Wrong input device, mic too far, or a noisy room; check the OS input level |

## Known limitations

- **No real human voice or real phone has been tested.** Audio tests use synthetic tones (unit tests and
  the browser's fake microphone). Expect thresholds to need tuning for vibrato and breathy voices.
- **Vocalis cannot hear YouTube.** The video's audio is inside YouTube's iframe; exact comparison needs
  a reference melody you provide. Vocalis never extracts or stores YouTube media.
- Many official Telugu movie-song uploads disable embedding; those can only be played on YouTube.
- The reference melody's timing is its own (bpm-based); it is not synchronised to the video's timeline.
- Gamakas are judged only against a teacher's recorded rendition (Gamaka check); there are no built-in per-raga gamaka rules, and ornament-tolerant scoring in exercises only averages oscillations.
- Only one geetham (Sri Gananatha) is bundled, from a published source; varnams must be entered from your teacher's notation.
- Sing-along sync depends on how quickly YouTube starts playing (typically within 0.1–0.3 s); the scorer absorbs a constant delay but not a drifting one.
- Sync needs your own hosted server; there are no accounts, password resets or key recovery — keep the sync key safe.
- The tanpura is synthesised (an approximation of jawari), not a recording of a real instrument.
- Melody drafts (from your own voice, an audio file or the microphone) can contain wrong notes and octave errors, especially with chorus, dense orchestration or fast gamakas; they are labelled as drafts. The note-extraction model adds about 0.9 MB and loads only when used (≈280 KB compressed code).
- Reminders on desktop and in the browser appear only while Vocalis is open; Android reminders are real notifications.
- Telugu and Kannada texts were written with AI help and still need review by a native-speaking music teacher.
- The Windows build is not code-signed (a certificate must be purchased), so SmartScreen warns on first run.
- Firefox and Safari are not automated (the fake-microphone flags are Chromium-only).
- Timing is scored relative to your own average delay (device latency cannot be separated).
- Analysis runs on the main thread; a backgrounded tab aborts the take.
- Data is per browser/device; no accounts or sync.

## Roadmap (in priority order)

1. Validate with real singers, microphones and phones; tune thresholds.
2. Verify YouTube embedding inside the Android WebView; if refused, open sections in the YouTube app with deep links.
3. More geethams and a varnam from verified published notation, reviewed by a teacher.
4. Teacher-shared phrase libraries for the Gamaka check.
5. AudioWorklet capture; pYIN smoothing.
6. Licensed human vocal demonstrations; gamaka visualisation and teacher-recorded gamaka references.
7. Code-signing certificate for Windows; geethams and varnams with a teacher's review.
8. Optional sign-in with key recovery for sync.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Web app + API with reload |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | Browser tests in Edge and Chrome (`PW_CHANNEL=msedge` for one) |
| `npm run test:e2e:real` | Real-network YouTube check (`REAL_TARGET=prod` to use the production server) |
| `npm run build` / `npm start` | Production build / serve app + API |

## Deployment

```bash
npm ci && npm run build
ANTHROPIC_API_KEY=... YOUTUBE_API_KEY=... PORT=8787 npm start
```

One Node process serves the app and `/api` with a CSP that allows only the official YouTube player.
Put it behind HTTPS (required for the microphone). Without keys, `dist/` also works as a static site.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for design decisions.

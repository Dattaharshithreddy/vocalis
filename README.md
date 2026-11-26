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

1. On the phone, open the [latest release](../../releases/latest) and download `Vocalis-v1.2.0.apk`. (If you have v1.1.x, it updates in place — same key, data kept.)
2. **If you installed v1.0.0 before, uninstall it first.** v1.0.0 was signed with a development key and
   v1.1.0 and later with the release key; Android refuses to update across different keys ("App not installed").
   Uninstalling deletes the app's saved progress — use *Settings → Export* in v1.0.0 first if you want it.
3. Open the downloaded file and allow "Install unknown apps" for your browser or file manager when asked.
4. Open Vocalis and allow the microphone when you first press Record.

Package `com.vocalis.singing`, version 1.2.0 (code 5), Android 5.1+ (API 22), permissions: microphone,
internet (YouTube only), audio settings. The phone app works offline for everything except YouTube; its
coach is the built-in one (no server is bundled, so no API key is ever on the phone).

Check the download (Windows PowerShell: `Get-FileHash Vocalis-v1.2.0.apk`; macOS/Linux: `shasum -a 256`):
`767e1c8c6dc2cfd3ecd7ecaa20fc4d1caff196510ca7ad7fe6c625d89adef213`.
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

### New in 1.2.0

- **Back / Forward** buttons on every screen; the phone's Back button now returns to the previous screen (before, it closed the app).
- **Telugu and Kannada explanations** (top bar తెలుగు / ಕನ್ನಡ, or *Settings → Explanation languages*): turn on either, both or neither. Shown under every concept section, every lesson objective, the Song Studio steps, and result headlines and tips. Written with AI help and not yet reviewed by a native-speaking music teacher; numbers in measured feedback stay in English.
- **Song Studio steps 1–8 are tappable**, with a hint line saying what to do next.

## Desktop app (Windows)

Download from the [latest release](../../releases/latest):

- `Vocalis-1.3.0-setup.exe` — installer (Start-menu entry, uninstaller). SHA-256 `9df61f3b45d1d888f4abe29777a60c615d2b6b25e1a29903396b1904da5fc16b`
- `Vocalis-1.3.0-portable.exe` — runs without installing. SHA-256 `766d7680c5109bac8f3943b83757c0a6f6ba5f1f092d537e19cdb5bf17f5a318`

The files are not code-signed, so Windows SmartScreen shows "Windows protected your PC" — choose **More info → Run anyway**.

Unlike the phone app, the desktop app runs the Vocalis server inside the app (reachable only from this computer, port 47831),
so the **AI coach and YouTube search work on desktop** once you add your own keys: menu **Vocalis → Open API key file (.env)**,
add `ANTHROPIC_API_KEY=…` and/or `YOUTUBE_API_KEY=…`, save, restart Vocalis. Keys stay in that file and are never sent to the page.
Microphone is allowed only for Vocalis's own page; camera, location and other permissions are refused.
Back / Forward: the buttons at the top, or Alt+← / Alt+→.

Build it yourself: `npm run desktop` (run from source) or `npm run desktop:build` (creates `release-desktop/`).
Desktop smoke test (launches the real app with a throwaway profile, plays a real YouTube video): `node e2e-desktop/desktop.mjs`
(add `VOCALIS_EXE=release-desktop/win-unpacked/Vocalis.exe` to test the packaged app).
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

## Test and build results (last run on this machine, 2026-11-11)

- `npm run typecheck`, `npm run build`: clean.
- `npm test`: **174 passed** across 6 files — pitch detection, analysis and scoring, learning engine,
  journey/concepts/ear training, the YouTube studio, and voice-like signals (vibrato, jitter/shimmer,
  breathy and quiet singing, crescendo, octave traps from E2 to A5, background music, honest feedback).
- `npm run test:e2e`: **37 of 38 passed** in the last full run (19 tests each in Edge and Chrome, fake
  microphone, mocked YouTube IFrame API for the studio tests). The one failure ("zero-to-master" in Chrome)
  is timing-sensitive under parallel load: it passed 4 of 4 times when run on its own, and it had passed
  in the previous full run.
- `npm run test:e2e:real`: **passed** in Edge and Chrome against the dev server, and in Edge and Chrome
  against the production server (`REAL_TARGET=prod`, real CSP and referrer headers) — real YouTube player,
  real oEmbed title, real playback clock and section repeat on one public embeddable video.
- Android: `assembleRelease` built and `apksigner verify` passed (v1 + v2 signatures, not debuggable,
  contains the current web bundle).

**Not verified:** a real Android phone or emulator (none was available), YouTube inside the Android
WebView, a real human voice, the Claude coach with a real key, YouTube search with a real key.

## Testing with your own voice

Use a quiet room, a phone or laptop microphone 20–30 cm away, and no headphones unless the step says so.

| # | Do this | Expect |
|---|---|---|
| 1 | Onboarding range check: slide from your lowest comfortable note to your highest | A range that matches what you feel; nothing assumed before you sang |
| 2 | Practice → match a note: sing it as steadily as you can | "In tune" within roughly ±20 cents; the live line sits on the target |
| 3 | Same note, deliberately a little flat, then sharp | The result says flat/sharp, by about the amount you moved |
| 4 | Same note very softly, then loudly | Pitch score about the same; loudness is not counted as pitch |
| 5 | Sing the right note an octave lower | Recognised as the right note an octave away, not as wrong |
| 6 | Hold a long note with natural vibrato, then straight | Pitch correct both times; steadiness lower with vibrato (known limitation) |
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

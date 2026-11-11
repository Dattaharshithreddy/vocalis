/**
 * YouTube song-learning core: URL parsing, timestamps, section looping and player error meanings.
 * Pure functions only, so they can be unit-tested without a browser.
 *
 * Vocalis never downloads, extracts or stores YouTube audio or video. The video plays inside the
 * official embedded player; its audio is NOT available to the pitch detector.
 */

export type ParsedUrl = { ok: true; videoId: string; startSec: number | null; kind: 'watch' | 'short' | 'youtu.be' | 'embed' | 'live' | 'id' } | { ok: false; error: string };

const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be', 'www.youtu.be']);

/** "90", "1:30", "01:02:03", "1m30s", "1h2m3s", "90s" -> seconds, or null. */
export function parseTimestamp(input: string | null | undefined): number | null {
  if (input == null) return null;
  const s = String(input).trim().toLowerCase();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(s)) {
    const parts = s.split(':').map(Number);
    if (parts.slice(1).some((p) => p >= 60)) return null;
    return parts.reduce((acc, p) => acc * 60 + p, 0);
  }
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(s);
  if (m && (m[1] || m[2] || m[3])) return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return null;
}

/** 83.4 -> "1:23.4"; 3723 -> "1:02:03". */
export function formatTime(sec: number, tenths = true): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const t = tenths ? Math.round(sec * 10) / 10 : Math.floor(sec);
  const whole = Math.floor(t), frac = Math.round((t - whole) * 10);
  const h = Math.floor(whole / 3600), m = Math.floor((whole % 3600) / 60), s = whole % 60;
  const secStr = String(s).padStart(2, '0') + (tenths && frac ? `.${frac}` : '');
  return h ? `${h}:${String(m).padStart(2, '0')}:${secStr}` : `${m}:${secStr}`;
}

export function parseYouTubeUrl(raw: string): ParsedUrl {
  const input = (raw ?? '').trim();
  if (!input) return { ok: false, error: 'Paste a YouTube link first.' };
  if (ID_RE.test(input)) return { ok: true, videoId: input, startSec: null, kind: 'id' };
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(input) && !/^https?:\/\//i.test(input)) return { ok: false, error: 'Only YouTube web links (https://…) are supported.' };
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`); }
  catch { return { ok: false, error: 'That does not look like a web link.' }; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, error: 'Only YouTube web links are supported.' };
  const host = url.hostname.toLowerCase();
  if (!HOSTS.has(host)) return { ok: false, error: 'This is not a YouTube link. Paste a link from youtube.com or youtu.be.' };
  const start = parseTimestamp(url.searchParams.get('t') ?? url.searchParams.get('start') ?? (url.hash.startsWith('#t=') ? url.hash.slice(3) : null));
  const seg = url.pathname.split('/').filter(Boolean);
  let id: string | null = null;
  let kind: Extract<ParsedUrl, { ok: true }>['kind'] = 'watch';
  if (host.endsWith('youtu.be')) { id = seg[0] ?? null; kind = 'youtu.be'; }
  else if (seg[0] === 'watch') id = url.searchParams.get('v');
  else if (seg[0] === 'shorts') { id = seg[1] ?? null; kind = 'short'; }
  else if (seg[0] === 'embed' || seg[0] === 'v' || seg[0] === 'e') { id = seg[1] ?? null; kind = 'embed'; }
  else if (seg[0] === 'live') { id = seg[1] ?? null; kind = 'live'; }
  else if (seg[0] === 'playlist' || url.searchParams.has('list')) {
    id = url.searchParams.get('v');
    if (!id) return { ok: false, error: 'This is a playlist link. Open one song from the playlist and copy that video’s link.' };
  } else if (seg[0] === 'channel' || seg[0] === 'c' || seg[0] === 'user' || seg[0]?.startsWith('@')) {
    return { ok: false, error: 'This is a channel link. Copy the link of a single song video instead.' };
  }
  if (!id) return { ok: false, error: 'I could not find a video in that link. Copy the link from the Share button on the video.' };
  if (!ID_RE.test(id)) return { ok: false, error: 'The video ID in that link is not valid. Copy the link again from the Share button.' };
  return { ok: true, videoId: id, startSec: start, kind };
}

export const watchUrl = (videoId: string, t?: number) => `https://www.youtube.com/watch?v=${videoId}${t ? `&t=${Math.floor(t)}s` : ''}`;
export const thumbUrl = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

// ---- Sections ---------------------------------------------------------------------------------
export interface Section { start: number; end: number }
export const MIN_SECTION = 1;
export const MAX_SECTION = 60;

export function validateSection(start: number | null, end: number | null, duration?: number | null): string | null {
  if (start == null || end == null || !Number.isFinite(start) || !Number.isFinite(end)) return 'Set both a start and an end time.';
  if (start < 0) return 'The start time cannot be negative.';
  if (end <= start) return 'The end must be after the start.';
  if (end - start < MIN_SECTION) return `A section must be at least ${MIN_SECTION} second long.`;
  if (end - start > MAX_SECTION) return `Keep sections to ${MAX_SECTION} seconds or less — one line or phrase is easiest to learn.`;
  if (duration && duration > 0 && start >= duration) return 'The start is after the end of the video.';
  return null;
}

/**
 * Decide what the player should do on each tick while a section is active.
 * - 'seek' to the section start when playback runs past the end (and looping is on) or starts before it,
 * - 'pause' at the end when not looping,
 * - otherwise 'none'.
 * A small tolerance avoids fighting with the player's own coarse time reporting.
 */
export function loopAction(time: number, sec: Section, opts: { loop: boolean; playing: boolean; tolerance?: number }): 'seek' | 'pause' | 'none' {
  if (!opts.playing) return 'none';
  const tol = opts.tolerance ?? 0.35;
  if (time >= sec.end) return opts.loop ? 'seek' : 'pause';
  if (time < sec.start - tol) return 'seek';
  return 'none';
}

// ---- Player errors (YouTube IFrame API onError codes) -----------------------------------------
export interface PlayerProblem { title: string; detail: string; canOpenOnYouTube: boolean }
export function explainPlayerError(code: number): PlayerProblem {
  switch (code) {
    case 2: return { title: 'Invalid video link', detail: 'YouTube rejected this video ID. Copy the link again from the Share button.', canOpenOnYouTube: false };
    case 5: return { title: 'This video cannot play in the embedded player', detail: 'YouTube’s player reported an HTML5 playback problem on this device. Try again, or open it on YouTube.', canOpenOnYouTube: true };
    case 100: return { title: 'Video not available', detail: 'The video was not found. It may be private or deleted.', canOpenOnYouTube: false };
    case 101: case 150: return {
      title: 'The owner does not allow this video to play inside other apps',
      detail: 'Many official movie-song uploads disable embedding. You can still learn it here: play it on YouTube in another tab or on another device, and use Vocalis to set your sections by time, enter the swaras or notes, and record your practice. Or search for another upload of the same song that allows embedding.',
      canOpenOnYouTube: true,
    };
    case 152: case 153: return { title: 'YouTube refused to load the player here', detail: 'YouTube needs to know which site is embedding the video and did not accept this app’s address. Open the song on YouTube, or try the web version of Vocalis.', canOpenOnYouTube: true };
    default: return { title: 'The video could not be played', detail: `YouTube reported error ${code}. It may be age-restricted, region-restricted or unavailable.`, canOpenOnYouTube: true };
  }
}

// ---- Note-name references ---------------------------------------------------------------------
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "C4", "F#3", "Bb4", "c#5" -> MIDI. */
export function noteToMidi(tok: string): number | null {
  const m = /^([A-Ga-g])([#♯b♭]?)(-?\d)$/.exec(tok.trim());
  if (!m) return null;
  const acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + LETTER[m[1].toUpperCase()] + acc;
}

export interface NoteStep { midi: number | null; beats: number }
/** Note names separated by spaces; "-" holds the previous note a beat longer, "," is a rest, "|" is ignored. One phrase. */
export function parseNoteNames(text: string): NoteStep[] {
  const out: NoteStep[] = [];
  for (const tok of text.replace(/\|/g, ' ').split(/\s+/).filter(Boolean)) {
    if (tok === '-') { if (!out.length) throw new Error('A melody cannot start with "-".'); out[out.length - 1].beats += 1; continue; }
    if (tok === ',') { out.push({ midi: null, beats: 1 }); continue; }
    const midi = noteToMidi(tok);
    if (midi == null) throw new Error(`“${tok}” is not a note name. Use letters with an octave number, like C4, F#3 or Bb4.`);
    if (midi < 36 || midi > 84) throw new Error(`“${tok}” is outside the singing range Vocalis supports (C2–C6).`);
    out.push({ midi, beats: 1 });
  }
  if (!out.some((s) => s.midi != null)) throw new Error('Enter at least one note, for example: E4 E4 G4 A4 G4 -');
  return out;
}

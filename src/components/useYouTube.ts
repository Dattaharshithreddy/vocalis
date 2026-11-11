/**
 * Thin wrapper around the official YouTube IFrame Player API.
 * - Loads https://www.youtube.com/iframe_api once, on demand.
 * - Uses the privacy-enhanced youtube-nocookie.com host, no autoplay, inline playback on phones.
 * - Exposes play/pause/seek/rate and keeps a selected section looping with `loopAction`.
 * The video's audio stays inside YouTube's cross-origin iframe: Vocalis cannot and does not read it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { loopAction, watchUrl, type Section } from '../core/youtube';

interface YTPlayer {
  playVideo(): void; pauseVideo(): void; seekTo(s: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number; getDuration(): number; getPlayerState(): number;
  setPlaybackRate(r: number): void; getAvailablePlaybackRates?(): number[]; destroy(): void;
}
interface YTNamespace { Player: new (el: HTMLElement, opts: unknown) => YTPlayer; PlayerState: Record<string, number> }
declare global { interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void } }

let apiPromise: Promise<YTNamespace> | null = null;
export function loadYouTubeApi(timeoutMs = 15000): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    const timer = window.setTimeout(() => { apiPromise = null; reject(new Error('The YouTube player could not be loaded. Check your internet connection (or whether YouTube is blocked on this network) and try again.')); }, timeoutMs);
    window.onYouTubeIframeAPIReady = () => { window.clearTimeout(timer); prev?.(); resolve(window.YT!); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => { window.clearTimeout(timer); apiPromise = null; s.remove(); reject(new Error('The YouTube player could not be loaded. Check your internet connection and try again.')); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

export const PS = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };

export interface YouTubeState {
  status: 'loading' | 'ready' | 'error';
  loadError: string | null;
  errorCode: number | null;
  playerState: number;
  time: number;
  duration: number;
  loops: number;
  rate: number;
  rates: number[];
}

export function useYouTube(container: React.RefObject<HTMLDivElement>, videoId: string) {
  const player = useRef<YTPlayer | null>(null);
  const section = useRef<{ sec: Section; loop: boolean } | null>(null);
  const [st, setSt] = useState<YouTubeState>({ status: 'loading', loadError: null, errorCode: null, playerState: PS.UNSTARTED, time: 0, duration: 0, loops: 0, rate: 1, rates: [1] });
  const patch = (p: Partial<YouTubeState>) => setSt((s) => ({ ...s, ...p }));

  useEffect(() => {
    let dead = false;
    const host = container.current;
    if (!host) return;
    setSt((s) => ({ ...s, status: 'loading', loadError: null, errorCode: null, time: 0, duration: 0, loops: 0 }));
    const mount = document.createElement('div');
    host.replaceChildren(mount);
    loadYouTubeApi().then((YT) => {
      if (dead) return;
      player.current = new YT.Player(mount, {
        videoId, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, autoplay: 0, enablejsapi: 1, origin: window.location.origin },
        events: {
          onReady: () => {
            if (dead) return;
            const p = player.current!;
            patch({ status: 'ready', duration: p.getDuration() || 0, rates: p.getAvailablePlaybackRates?.() ?? [1] });
          },
          onStateChange: (e: { data: number }) => { if (!dead) patch({ playerState: e.data, duration: player.current?.getDuration() || 0 }); },
          onError: (e: { data: number }) => { if (!dead) patch({ status: 'error', errorCode: e.data }); },
        },
      });
    }).catch((err: Error) => { if (!dead) patch({ status: 'error', loadError: err.message }); });
    return () => {
      dead = true;
      try { player.current?.destroy(); } catch { /* already gone */ }
      player.current = null;
      host.replaceChildren();
    };
  }, [container, videoId]);

  // Poll time and enforce the section loop. The API has no time-update event, so polling is the supported way.
  useEffect(() => {
    if (st.status !== 'ready') return;
    const id = window.setInterval(() => {
      const p = player.current;
      if (!p) return;
      let t = 0, state = PS.UNSTARTED;
      try { t = p.getCurrentTime() || 0; state = p.getPlayerState(); } catch { return; }
      const sel = section.current;
      if (sel) {
        const act = loopAction(t, sel.sec, { loop: sel.loop, playing: state === PS.PLAYING });
        if (act === 'seek') {
          const wrapped = t >= sel.sec.end;
          p.seekTo(sel.sec.start, true);
          t = sel.sec.start;
          if (wrapped) setSt((s) => ({ ...s, loops: s.loops + 1 }));
        } else if (act === 'pause') { p.pauseVideo(); section.current = null; }
      }
      setSt((s) => (Math.abs(s.time - t) < 0.05 && s.playerState === state ? s : { ...s, time: t, playerState: state }));
    }, 100);
    return () => window.clearInterval(id);
  }, [st.status]);

  const ctl = {
    play: useCallback(() => { section.current = null; player.current?.playVideo(); }, []),
    pause: useCallback(() => { player.current?.pauseVideo(); }, []),
    seek: useCallback((s: number) => { player.current?.seekTo(Math.max(0, s), true); setSt((x) => ({ ...x, time: Math.max(0, s) })); }, []),
    /** Play just the section; loop it if asked. */
    playSection: useCallback((sec: Section, loop: boolean) => {
      const p = player.current;
      if (!p) return;
      section.current = { sec, loop };
      setSt((s) => ({ ...s, loops: 0 }));
      p.seekTo(sec.start, true);
      p.playVideo();
    }, []),
    stopSection: useCallback(() => { section.current = null; player.current?.pauseVideo(); }, []),
    setRate: useCallback((r: number) => { player.current?.setPlaybackRate(r); setSt((s) => ({ ...s, rate: r })); }, []),
    currentTime: useCallback(() => { try { return player.current?.getCurrentTime() ?? 0; } catch { return 0; } }, []),
  };
  return { state: st, ctl, watchUrl: watchUrl(videoId) };
}

// ---- Metadata (official oEmbed endpoint; no API key, no scraping) --------------------------
export type OEmbed = { ok: true; title: string; author: string | null } | { ok: false; reason: 'not-embeddable' | 'not-found' | 'network' };
export async function fetchOEmbed(videoId: string): Promise<OEmbed> {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl(videoId))}&format=json`);
    if (res.status === 401 || res.status === 403) return { ok: false, reason: 'not-embeddable' };
    if (res.status === 404 || res.status === 400) return { ok: false, reason: 'not-found' };
    if (!res.ok) return { ok: false, reason: 'network' };
    const j = await res.json();
    return { ok: true, title: String(j.title ?? '').slice(0, 200), author: j.author_name ? String(j.author_name).slice(0, 120) : null };
  } catch { return { ok: false, reason: 'network' }; }
}

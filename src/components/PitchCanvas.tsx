import { useEffect, useRef, type MutableRefObject } from 'react';
import { hzToMidi, noteName } from '../audio/notes';
import type { Frame } from '../audio/track';
import type { Exercise } from '../core/types';

interface Props {
  exr: Exercise;
  frames: MutableRefObject<Frame[]>;
  /** Current take time in seconds (negative during count-in), or null when idle. */
  now: MutableRefObject<number | null>;
  active: boolean;
  /** Bump to force a redraw of a finished take. */
  version: number;
  /** Octaves to shift the trace by after analysis (singer in a different octave). */
  octaveShift?: number;
}

const css = (el: Element, name: string) => getComputedStyle(el).getPropertyValue(name).trim();

/** Target-versus-actual pitch display. Time runs left to right, pitch bottom to top. */
export function PitchCanvas({ exr, frames, now, active, version, octaveShift = 0 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;

    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const C = {
        grid: css(canvas, '--line'), text: css(canvas, '--muted'), target: css(canvas, '--accent'),
        good: css(canvas, '--good'), warn: css(canvas, '--warn'), bad: css(canvas, '--bad'), ink: css(canvas, '--text'),
      };
      ctx.clearRect(0, 0, w, h);
      const fs = frames.current;
      const targets = exr.targets;
      const isRhythm = exr.spec.kind === 'rhythm';
      const padL = 40, padR = 8, padT = 10, padB = 18;
      const plotW = w - padL - padR, plotH = h - padT - padB;
      const tMax = exr.timed ? exr.totalSec + 0.6 : exr.totalSec;
      const X = (t: number) => padL + (Math.max(0, t) / tMax) * plotW;

      if (isRhythm) {
        // Loudness envelope against beat markers.
        ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(padL, padT + plotH); ctx.lineTo(w - padR, padT + plotH); ctx.stroke();
        exr.beatTimes.forEach((bt, i) => {
          ctx.strokeStyle = C.target; ctx.globalAlpha = 0.8; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(X(bt), padT); ctx.lineTo(X(bt), padT + plotH); ctx.stroke();
          ctx.globalAlpha = 1; ctx.fillStyle = C.text; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
          ctx.fillText(String(i + 1), X(bt), h - 4);
        });
        const peakEnv = Math.max(0.05, ...fs.map((f) => f.onsetRms));
        ctx.fillStyle = C.good; ctx.globalAlpha = 0.55;
        ctx.beginPath(); ctx.moveTo(padL, padT + plotH);
        for (const f of fs) if (f.t >= 0) ctx.lineTo(X(f.t), padT + plotH - (f.onsetRms / peakEnv) * plotH * 0.9);
        const lastT = fs.length ? fs[fs.length - 1].t : 0;
        ctx.lineTo(X(lastT), padT + plotH); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      } else {
        // Vertical range: around the targets, or around what has been sung when there is no target.
        let lo: number, hi: number;
        if (targets.length) {
          lo = Math.min(...targets.map((t) => t.midi)) - 4; hi = Math.max(...targets.map((t) => t.midi)) + 4;
        } else {
          const sung = fs.filter((f) => f.hz != null && f.clarity >= 0.8).map((f) => hzToMidi(f.hz!));
          lo = sung.length ? Math.min(...sung) - 4 : 45; hi = sung.length ? Math.max(...sung) + 4 : 69;
          if (hi - lo < 14) { const mid = (hi + lo) / 2; lo = mid - 7; hi = mid + 7; }
        }
        const Y = (m: number) => padT + (1 - (m - lo) / (hi - lo)) * plotH;
        ctx.font = '11px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        const every = hi - lo > 16 ? 2 : 1;
        for (let m = Math.ceil(lo); m <= Math.floor(hi); m++) {
          ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.globalAlpha = 0.6;
          ctx.beginPath(); ctx.moveTo(padL, Y(m)); ctx.lineTo(w - padR, Y(m)); ctx.stroke(); ctx.globalAlpha = 1;
          if (m % every === 0) { ctx.fillStyle = C.text; ctx.fillText(noteName(m), padL - 6, Y(m)); }
        }
        const tolSemi = exr.tolerance / 100;
        ctx.textAlign = 'center';
        for (const n of targets) {
          const x0 = exr.timed ? X(n.start) : padL, x1 = exr.timed ? X(n.start + n.dur) : w - padR;
          ctx.fillStyle = C.target; ctx.globalAlpha = 0.22;
          ctx.fillRect(x0 + 1, Y(n.midi + tolSemi), x1 - x0 - 2, Y(n.midi - tolSemi) - Y(n.midi + tolSemi));
          ctx.globalAlpha = 0.9; ctx.fillRect(x0 + 1, Y(n.midi) - 1, x1 - x0 - 2, 2);
          ctx.globalAlpha = 1;
          if (exr.timed && x1 - x0 > 18) { ctx.fillStyle = C.ink; ctx.fillText(n.label, (x0 + x1) / 2, Y(n.midi + tolSemi) - 8); }
        }
        // The sung trace, coloured by distance from the target at that moment.
        const targetAt = (t: number) => (exr.timed ? targets.find((n) => t >= n.start && t < n.start + n.dur) : targets[0]);
        ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.shadowBlur = 10;
        let prev: { x: number; y: number; t: number } | null = null;
        for (const f of fs) {
          if (f.t < 0 || f.hz == null || f.clarity < 0.8) { prev = null; continue; }
          let m = hzToMidi(f.hz) - 12 * octaveShift;
          const tgt = targetAt(f.t);
          let color = C.ink;
          if (tgt) {
            if (active && Math.abs(m - tgt.midi) > 6.5) m -= 12 * Math.round((m - tgt.midi) / 12); // live octave fold
            const dev = Math.abs(m - tgt.midi) * 100;
            color = dev <= exr.tolerance ? C.good : dev <= exr.tolerance * 2 ? C.warn : C.bad;
          }
          const p = { x: X(f.t), y: Math.min(padT + plotH, Math.max(padT, Y(m))), t: f.t };
          ctx.shadowColor = color;
          if (prev && f.t - prev.t < 0.12) { ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke(); }
          else { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, p.y, 1.5, 0, 7); ctx.fill(); }
          prev = p;
        }
      }
      ctx.shadowBlur = 0;
      const t = now.current;
      if (active && t != null && t >= 0) {
        ctx.strokeStyle = C.ink; ctx.globalAlpha = 0.5; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(X(t), padT); ctx.lineTo(X(t), padT + plotH); ctx.stroke(); ctx.globalAlpha = 1;
      }
      if (active) raf = requestAnimationFrame(draw);
    };
    draw();
    const ro = new ResizeObserver(() => { if (!active) draw(); });
    ro.observe(canvas);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [exr, frames, now, active, version, octaveShift]);

  return <canvas ref={ref} className="pitch-canvas" role="img" aria-label="Pitch display: target notes as bands, your sung pitch as a line" />;
}

/** Small shared presentational pieces: logo, demo player button, progress ring, journey map. */
import { useEffect, useRef, useState } from 'react';
import { playDemo } from '../audio/demo';
import { getAudioContext, stopAllAudio } from '../audio/synth';
import type { DemoPlay } from '../core/concepts';
import type { Stage } from '../core/journey';

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="logo-svg">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a78bfa" /><stop offset="0.55" stopColor="#ec4899" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#lg)" />
      <path d="M8 21c2.5 0 2.5-7 5-7s2.5 13 5 13 2.5-17 5-17 2.5 15 5 15 2.5-6 4-6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Play a demonstration; one demo at a time across the page. */
export function DemoButton({ label, play, small }: { label: string; play: DemoPlay; small?: boolean }) {
  const [on, setOn] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const go = async () => {
    try {
      const ac = await getAudioContext();
      stopAllAudio();
      window.dispatchEvent(new Event('vocalis-demo'));
      const end = playDemo(ac, play);
      setOn(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setOn(false), Math.max(300, (end - ac.currentTime) * 1000));
    } catch { /* audio unavailable — button simply does nothing */ }
  };
  useEffect(() => {
    const off = () => setOn(false);
    window.addEventListener('vocalis-demo', off);
    return () => window.removeEventListener('vocalis-demo', off);
  }, []);
  return (
    <button className={`demo-btn ${on ? 'on' : ''} ${small ? 'small' : ''}`} onClick={() => void go()} aria-label={`Play: ${label}`}>
      <span className="demo-icon" aria-hidden>{on ? <span className="eq"><i /><i /><i /></span> : '▶'}</span>
      <span>{label}</span>
    </button>
  );
}

export function Ring({ pct, size = 54, stroke = 6, children }: { pct: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <span className="mini-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} className="mr-bg" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} className="mr-fg" strokeWidth={stroke} strokeDasharray={`${Math.max(0.001, pct) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <span className="mr-label">{children}</span>
    </span>
  );
}

export function JourneyMap({ stages, compact }: { stages: Stage[]; compact?: boolean }) {
  const current = stages.findIndex((s) => !s.complete);
  return (
    <ol className={`journey ${compact ? 'compact' : ''}`} aria-label="Your journey from beginner to master">
      {stages.map((st, i) => {
        const state = st.complete ? 'done' : i === current ? 'current' : i < current ? 'done' : 'later';
        return (
          <li key={st.id} className={`jstage ${state}`}>
            <Ring pct={st.done / Math.max(1, st.total)} size={compact ? 46 : 58}>{st.complete ? '✓' : i + 1}</Ring>
            <div className="jtext">
              <strong>{st.name}</strong>
              {!compact && <span className="small muted">{st.tagline}</span>}
              <span className="small muted">{st.done}/{st.total}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const KIND: Record<string, string> = { concept: 'Understand', ear: 'Ear game', lesson: 'Sing', skill: 'Master' };
export const kindLabel = (k: string) => KIND[k] ?? k;

import type { AttemptRecord, Exercise } from '../core/types';
import { Explain } from './Explain';

const TAG: Record<string, string> = { measured: 'Measured', tip: 'Tip', caution: 'Heads-up', good: 'Good' };
const fmt = (x: number | null | undefined, digits = 0) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(digits));
const signed = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : `${x > 0 ? '+' : ''}${Math.round(x)}`);

export function ScoreRing({ score, pass, muted }: { score: number; pass: boolean; muted?: boolean }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg className={`ring ${muted ? 'muted' : pass ? 'pass' : 'miss'}`} viewBox="0 0 80 80" width="88" height="88" aria-label={muted ? 'Not scored' : `Score ${score} out of 100`}>
      <circle cx="40" cy="40" r={r} className="ring-bg" />
      {!muted && <circle cx="40" cy="40" r={r} className="ring-fg" strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 40 40)" />}
      <text x="40" y="45" textAnchor="middle" className="ring-text">{muted ? '—' : score}</text>
    </svg>
  );
}

export function ResultCard({ rec, exr, audioUrl, levelChange }: { rec: AttemptRecord; exr: Exercise; audioUrl: string | null; levelChange: 'up' | 'down' | null }) {
  const a = rec.analysis;
  const scored = a.reliable && a.kind !== 'range' && a.kind !== 'free';
  return (
    <section className="result" aria-live="polite" data-testid="result">
      <div className="result-head">
        <ScoreRing score={a.scores.overall} pass={a.pass} muted={!scored} />
        <div>
          <h3 data-testid="result-headline">{rec.feedback.headline}</h3>
          <Explain text={rec.feedback.headline} />
          <p className="muted small">
            {scored ? (a.pass ? 'Passed (70 or more)' : 'Not yet passing (needs 70)') : a.kind === 'free' && a.reliable ? 'Not scored — no reference melody to compare with' : a.reliable ? 'Recorded' : 'Not scored'}
            {' · '}Measurement confidence: <strong className={`conf-${a.quality.confidence}`}>{a.quality.confidence}</strong>
          </p>
          {scored && (
            <div className="chips">
              {a.scores.pitch != null && <span className="chip">Pitch {Math.round(a.scores.pitch)}</span>}
              {a.scores.stability != null && <span className="chip">Steadiness {Math.round(a.scores.stability)}</span>}
              {a.scores.timing != null && <span className="chip">Timing {Math.round(a.scores.timing)}</span>}
              {a.scores.duration != null && <span className="chip">Length {Math.round(a.scores.duration)}</span>}
            </div>
          )}
        </div>
      </div>

      {levelChange && (
        <p className={`banner ${levelChange === 'up' ? 'ok' : 'info'}`}>
          {levelChange === 'up'
            ? 'Four of your last five takes at this level scored 80 or more, so the next exercises for this skill step up one level.'
            : 'The last few takes were a struggle, so this skill steps back one level to rebuild. That is normal.'}
        </p>
      )}

      <ul className="points">
        {rec.feedback.points.map((p, i) => (
          <li key={i} className={`point ${p.type}`}><span className="tag">{TAG[p.type]}</span><span>{p.text}<Explain text={p.text} /></span></li>
        ))}
      </ul>
      <Explain k="results.how" />

      {a.notes.length > 1 && (
        <div className="table-wrap">
          <table className="notes-table">
            <thead><tr><th>Note</th><th>Off by (cents)</th><th>In tune</th><th>Wobble (±cents)</th><th>Arrival (ms)</th></tr></thead>
            <tbody>
              {a.notes.map((n, i) => {
                const off = n.frames >= 3 ? Math.abs(n.medianCents) : Infinity;
                return (
                  <tr key={i} className={off <= exr.tolerance ? 'ok' : off <= exr.tolerance * 2 ? 'near' : 'off'}>
                    <td>{n.label}</td>
                    <td>{n.frames >= 3 ? signed(n.medianCents) : 'not detected'}</td>
                    <td>{fmt(n.inTunePct)}%</td>
                    <td>{n.frames >= 3 ? fmt(n.stabilityCents) : '—'}</td>
                    <td>{signed(n.onsetMs)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {audioUrl
        ? <div className="playback"><span className="small muted">Your take</span><audio controls src={audioUrl} data-testid="playback" /></div>
        : <p className="small muted">Playback is not available for this take (your browser did not provide a recording).</p>}

      <details className="how">
        <summary>How this was measured</summary>
        <p className="small">
          Your browser estimated your pitch about 60 times a second with the YIN algorithm; nothing was sent anywhere.
          {a.kind === 'rhythm'
            ? ' Timing is scored on how evenly your sound starts follow the beat after removing any constant delay (which includes your device’s audio latency).'
            : ` A frame counts as in tune when it is within ±${exr.tolerance} cents of the target. Pitch score = 60% share of in-tune frames + 40% closeness of your median pitch. Steadiness is the spread of pitch once a note has settled.`}
          {' '}Voiced frames: {a.quality.voicedFrames} · clarity {fmt(a.quality.meanClarity, 2)} · signal-to-noise {a.quality.snrDb == null ? 'n/a' : `${fmt(a.quality.snrDb)} dB`}
          {a.latencyMs ? ` · constant delay removed: ${fmt(a.latencyMs)} ms` : ''}.
          Loudness is never part of a pitch score. These numbers describe pitch and timing only — not tone, breath support or vocal health.
        </p>
      </details>
    </section>
  );
}

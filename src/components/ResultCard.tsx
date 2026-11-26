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

export function ResultCard({ rec, exr, audioUrl, levelChange, best = null, bestAudio = null }: { rec: AttemptRecord; exr: Exercise; audioUrl: string | null; levelChange: 'up' | 'down' | null; best?: AttemptRecord | null; bestAudio?: string | null }) {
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

      {scored && best && <CompareBest rec={rec} best={best} audioUrl={audioUrl} bestAudio={bestAudio} />}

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

/** Your best earlier take of this exercise next to this one: scores, and note by note how far off each was. */
function CompareBest({ rec, best, audioUrl, bestAudio }: { rec: AttemptRecord; best: AttemptRecord; audioUrl: string | null; bestAudio: string | null }) {
  const a = rec.analysis, b = best.analysis;
  const rows: [string, number | null, number | null][] = [
    ['Overall', b.scores.overall, a.scores.overall], ['Pitch', b.scores.pitch, a.scores.pitch],
    ['Steadiness', b.scores.stability, a.scores.stability], ['Timing', b.scores.timing, a.scores.timing], ['Length', b.scores.duration, a.scores.duration],
  ];
  const sameNotes = a.notes.length > 1 && a.notes.length === b.notes.length;
  const bar = (c: number) => Math.min(100, Math.abs(c));
  const beat = a.scores.overall > b.scores.overall;
  return (
    <details className="compare" open data-testid="compare-best">
      <summary>{beat ? 'New personal best for this exercise' : 'Your best take vs this one'} <span className="small muted">(best: {new Date(best.ts).toLocaleDateString()})</span></summary>
      <table className="notes-table compact">
        <thead><tr><th></th><th>Best</th><th>This take</th></tr></thead>
        <tbody>{rows.filter(([, x, y]) => x != null && y != null).map(([n, x, y]) => (
          <tr key={n}><td>{n}</td><td>{Math.round(x!)}</td><td className={y! >= x! ? 'ok-text' : 'warn-text'}>{Math.round(y!)}</td></tr>))}</tbody>
      </table>
      {sameNotes && (
        <div className="cmp-notes" aria-label="Distance from each target note, best vs this take">
          {a.notes.map((n, i) => {
            const bn = b.notes[i];
            const bc = bn.frames >= 3 ? bn.medianCents : NaN, tc = n.frames >= 3 ? n.medianCents : NaN;
            return (
              <div key={i} className="cmp-row">
                <span className="cmp-label">{n.label}</span>
                <span className="cmp-bars">
                  <span className="cmp-bar best" style={{ width: Number.isFinite(bc) ? bar(bc) + '%' : '0' }} title={Number.isFinite(bc) ? Math.round(bc) + ' cents' : 'not detected'} />
                  <span className="cmp-bar now" style={{ width: Number.isFinite(tc) ? bar(tc) + '%' : '0' }} title={Number.isFinite(tc) ? Math.round(tc) + ' cents' : 'not detected'} />
                </span>
                <span className="small muted cmp-val">{Number.isFinite(bc) ? signed(bc) : '—'} → {Number.isFinite(tc) ? signed(tc) : '—'}</span>
              </div>
            );
          })}
          <p className="small muted">Bars show how far each note was from its target (shorter is better; full width = 100 cents). Grey = best take, colour = this take.</p>
        </div>
      )}
      {(bestAudio || audioUrl) && (
        <div className="row wrap">
          {bestAudio && <span className="playback"><span className="small muted">Best take</span><audio controls src={bestAudio} /></span>}
          {!bestAudio && <span className="small muted">The best take’s recording is not available (recordings are kept only for this session).</span>}
        </div>
      )}
    </details>
  );
}
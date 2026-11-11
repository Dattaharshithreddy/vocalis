import { LESSONS, lessonProgress } from '../core/curriculum';
import { recommend } from '../core/engine';
import { dailyStats, personalBests, rangeObservations, skillTrends, streak, totalMinutes, type DayStat } from '../core/stats';
import { useAppState } from '../core/store';
import { SKILLS } from '../core/types';

/** Minimal SVG line chart. Gaps are left where a day has no data — nothing is interpolated. */
function LineChart({ data, pick, unit, lowerIsBetter, label }: { data: DayStat[]; pick: (d: DayStat) => number | null; unit: string; lowerIsBetter?: boolean; label: string }) {
  const vals = data.map(pick);
  const present = vals.filter((v): v is number => v != null);
  if (present.length === 0) return <p className="small muted empty">No measurements in this period yet.</p>;
  const W = 320, H = 110, padL = 30, padB = 18, padT = 8;
  const max = Math.max(...present) * 1.1 || 1, min = Math.min(0, ...present);
  const x = (i: number) => padL + (i / Math.max(1, data.length - 1)) * (W - padL - 6);
  const y = (v: number) => padT + (1 - (v - min) / (max - min || 1)) * (H - padT - padB);
  let path = '', pen = false;
  vals.forEach((v, i) => { if (v == null) { pen = false; return; } path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `; pen = true; });
  const first = present[0], last = present[present.length - 1];
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${present.length} days with data, latest ${Math.round(last)} ${unit}`}>
        <line x1={padL} y1={y(min)} x2={W - 6} y2={y(min)} className="axis" />
        <text x={padL - 4} y={y(max / 1.1) + 4} textAnchor="end" className="axis-text">{Math.round(max / 1.1)}</text>
        <text x={padL - 4} y={y(min) + 4} textAnchor="end" className="axis-text">{Math.round(min)}</text>
        <path d={path} className="line" fill="none" />
        {vals.map((v, i) => v != null && <circle key={i} cx={x(i)} cy={y(v)} r="3" className="dot-pt"><title>{`${data[i].label}: ${v.toFixed(1)} ${unit}`}</title></circle>)}
        <text x={padL} y={H - 4} className="axis-text">{data[0].label}</text>
        <text x={W - 6} y={H - 4} textAnchor="end" className="axis-text">{data[data.length - 1].label}</text>
      </svg>
      <figcaption className="small muted">
        Latest {last.toFixed(0)} {unit}
        {present.length > 1 && ` · ${Math.abs(last - first) < 1 ? 'unchanged' : (last < first) === !!lowerIsBetter ? 'better' : 'worse'} than the first day shown (${first.toFixed(0)})`}
        {lowerIsBetter ? ' · lower is better' : ''}
      </figcaption>
    </figure>
  );
}

export function Progress() {
  const s = useAppState();
  const days = dailyStats(s.attempts, 14);
  const st = streak(s.attempts);
  const pb = personalBests(s.attempts);
  const range = rangeObservations(s);
  const trends = skillTrends(s.attempts);
  const lessonsDone = LESSONS.filter((l) => lessonProgress(s, l).complete).length;
  const unreliable = s.attempts.filter((a) => !a.analysis.reliable).length;
  const maxMin = Math.max(1, ...days.map((d) => d.minutes));
  const improving = trends.filter((t) => t.delta != null && t.delta >= 3).sort((a, b) => b.delta! - a.delta!);
  const recs = recommend(s, 3);

  if (!s.attempts.length) {
    return (
      <div className="page">
        <header className="page-head"><h1>Progress</h1></header>
        <div className="card empty-state"><h2>Nothing measured yet</h2><p className="muted">Progress here is built only from takes you actually record. Sing your first exercise and it will show up.</p><a className="btn primary" href="#/studio">Start Practice</a></div>
      </div>
    );
  }
  return (
    <div className="page">
      <header className="page-head"><h1>Progress</h1><p className="muted">Everything on this page is computed from your recorded takes. Unreliable takes are excluded from performance numbers.</p></header>

      <div className="grid four">
        <div className="card stat"><span className="stat-num">{st.current}</span><span className="stat-label">day streak</span><span className="small muted">best {st.best}</span></div>
        <div className="card stat"><span className="stat-num">{Math.round(totalMinutes(s.attempts))}</span><span className="stat-label">minutes practised</span></div>
        <div className="card stat"><span className="stat-num">{s.attempts.length}</span><span className="stat-label">exercises completed</span><span className="small muted">{unreliable} not scored (noise / too quiet)</span></div>
        <div className="card stat"><span className="stat-num">{lessonsDone}<small>/{LESSONS.length}</small></span><span className="stat-label">lessons completed</span></div>
      </div>

      <section className="card">
        <h2>Daily practice time</h2>
        <div className="mini-bars tall" role="img" aria-label="Minutes practised per day over the last 14 days">
          {days.map((d) => (
            <div key={d.day} className="mini-bar-col" title={`${d.label}: ${d.minutes.toFixed(1)} min, ${d.takes} takes`}>
              <span className="small muted">{d.minutes >= 0.5 ? Math.round(d.minutes) : ''}</span>
              <div className="mini-bar" style={{ height: `${Math.max(2, (d.minutes / maxMin) * 100)}%`, opacity: d.minutes ? 1 : 0.25 }} />
              <span className="small muted">{d.label.split(' ')[0]}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid two">
        <section className="card"><h2>Pitch accuracy</h2><p className="small muted">Average distance from the target note, per day.</p>
          <LineChart data={days} pick={(d) => d.pitchErr} unit="cents" lowerIsBetter label="Average pitch error" /></section>
        <section className="card"><h2>Time in tune</h2><p className="small muted">Share of each take inside the tolerance band.</p>
          <LineChart data={days} pick={(d) => d.inTune} unit="%" label="Share of take in tune" /></section>
        <section className="card"><h2>Rhythm evenness</h2><p className="small muted">Spread of your sound starts around an even pulse.</p>
          <LineChart data={days} pick={(d) => d.rhythmJitter} unit="ms" lowerIsBetter label="Rhythm spread" /></section>
        <section className="card"><h2>Measurement quality <span className="pill">not performance</span></h2>
          <p className="small muted">How clean the recorded signal was (pitch clarity, 100% = perfectly periodic). A change here usually means your room, distance or microphone changed — not your singing. Compare scores only between days of similar quality.</p>
          <LineChart data={days} pick={(d) => (d.clarity != null ? d.clarity * 100 : null)} unit="%" label="Signal clarity" /></section>
      </div>

      <section className="card">
        <h2>Skill mastery</h2>
        <p className="small muted">Mastery moves only on reliable takes, and easy levels cannot fill the bar: a perfect level-1 take is worth 60%.</p>
        <div className="mastery">
          {SKILLS.map((k) => {
            const sk = s.skills[k.id], t = trends.find((x) => x.skill === k.id)!;
            return (
              <div key={k.id} className="mastery-row">
                <div className="row between"><strong>{k.name}</strong><span className="small muted">Level {sk.level} · {sk.attempts} takes{t.delta != null ? ` · ${t.delta >= 0 ? '+' : ''}${Math.round(t.delta)} vs earlier` : ''}</span></div>
                <div className="bar big"><div className="bar-fill" style={{ width: `${sk.mastery}%` }} /></div>
                <span className="small muted">{sk.attempts ? `${Math.round(sk.mastery)}% — ${k.what.toLowerCase()}` : 'No measurements yet'}</span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid two">
        <section className="card">
          <h2>Weaknesses that are improving</h2>
          {improving.length ? (
            <ul className="list">{improving.map((t) => <li key={t.skill}><span>{t.name}</span><span className="score ok">{Math.round(t.before!)} → {Math.round(t.after!)}</span></li>)}</ul>
          ) : <p className="small muted">Not enough takes yet to compare a recent set with an earlier one (needs more than 8 reliable takes in a skill), or no skill has moved by 3 points.</p>}
          <h3>Personal bests</h3>
          <ul className="list">
            <li><span>Longest steady hold</span><span>{pb.longestHold != null ? `${pb.longestHold.toFixed(1)} s` : '—'}</span></li>
            <li><span>Best melody in tune</span><span>{pb.bestInTune != null ? `${Math.round(pb.bestInTune)}%` : '—'}</span></li>
            <li><span>Tightest rhythm</span><span>{pb.tightestRhythm != null ? `±${Math.round(pb.tightestRhythm)} ms` : '—'}</span></li>
            <li><span>Highest score</span><span>{pb.bestScore ?? '—'}</span></li>
          </ul>
        </section>
        <section className="card">
          <h2>Vocal range observations</h2>
          <ul className="list">
            <li><span>Comfortable span (range check)</span><span>{range.measured ?? 'not measured'}</span></li>
            <li><span>Notes sung in tune in practice</span><span>{range.sungInTune ?? '—'}</span></li>
          </ul>
          <p className="small muted">{range.note}</p>
          <h3>Recommended next</h3>
          <ol className="plan">{recs.map((r, i) => <li key={i}><strong>{r.spec.title}</strong><span className="small muted"> — {r.reason}</span></li>)}</ol>
          <a className="btn primary" href="#/studio">Open Practice Studio</a>
        </section>
      </div>

      <section className="card">
        <h2>Recent takes</h2>
        <div className="table-wrap"><table className="notes-table">
          <thead><tr><th>When</th><th>Exercise</th><th>Target</th><th>Score</th><th>Off by</th><th>Confidence</th></tr></thead>
          <tbody>
            {s.attempts.slice(-15).reverse().map((a) => (
              <tr key={a.id}>
                <td className="nowrap">{new Date(a.ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                <td>{a.title}</td><td>{a.targetLabel}</td>
                <td>{a.analysis.reliable && a.kind !== 'range' ? a.analysis.scores.overall : '—'}</td>
                <td>{a.analysis.summary.medianCents != null && Number.isFinite(a.analysis.summary.medianCents) ? `${Math.round(a.analysis.summary.medianCents)} c` : a.analysis.rhythm ? `±${Math.round(a.analysis.rhythm.jitterMs)} ms` : '—'}</td>
                <td className={`conf-${a.analysis.quality.confidence}`}>{a.analysis.quality.confidence}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </div>
  );
}

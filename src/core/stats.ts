/** Progress statistics derived purely from stored attempt records. */
import { noteName } from '../audio/notes';
import { SKILLS, type AppState, type AttemptRecord, type SkillId } from './types';

const DAY = 86400000;
export const dayKey = (ts: number) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fin = (x: number | null | undefined): x is number => x != null && Number.isFinite(x);

export interface DayStat { day: string; label: string; minutes: number; takes: number; pitchErr: number | null; inTune: number | null; rhythmJitter: number | null; clarity: number | null; snr: number | null }

export function dailyStats(attempts: AttemptRecord[], days = 14, now = Date.now()): DayStat[] {
  const out: DayStat[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const ts = now - i * DAY, key = dayKey(ts);
    const of = attempts.filter((a) => dayKey(a.ts) === key);
    const rel = of.filter((a) => a.analysis.reliable);
    out.push({
      day: key, label: new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
      minutes: of.reduce((s, a) => s + a.practiceSec, 0) / 60, takes: of.length,
      pitchErr: avg(rel.map((a) => a.analysis.summary.meanAbsCents).filter(fin)),
      inTune: avg(rel.map((a) => a.analysis.summary.inTunePct).filter(fin)),
      rhythmJitter: avg(rel.map((a) => a.analysis.rhythm?.jitterMs).filter(fin)),
      // Measurement quality is tracked separately from performance.
      clarity: avg(of.map((a) => a.analysis.quality.meanClarity).filter((x) => fin(x) && x > 0)),
      snr: avg(of.map((a) => a.analysis.quality.snrDb).filter(fin)),
    });
  }
  return out;
}

export function streak(attempts: AttemptRecord[], now = Date.now()): { current: number; best: number } {
  const days = new Set(attempts.map((a) => dayKey(a.ts)));
  let current = 0;
  // A streak stays alive until the end of today.
  let t = days.has(dayKey(now)) ? now : now - DAY;
  while (days.has(dayKey(t))) { current++; t -= DAY; }
  const sorted = [...days].sort();
  let best = 0, run = 0, prev = 0;
  for (const d of sorted) {
    const ts = new Date(d + 'T12:00:00').getTime();
    run = prev && Math.round((ts - prev) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = ts;
  }
  return { current, best: Math.max(best, current) };
}

export interface PersonalBests { longestHold: number | null; bestInTune: number | null; tightestRhythm: number | null; bestScore: number | null }
export function personalBests(attempts: AttemptRecord[]): PersonalBests {
  const rel = attempts.filter((a) => a.analysis.reliable);
  const max = (xs: number[]) => (xs.length ? Math.max(...xs) : null);
  const min = (xs: number[]) => (xs.length ? Math.min(...xs) : null);
  return {
    longestHold: max(rel.filter((a) => a.kind === 'sustain').map((a) => a.analysis.summary.heldSec).filter(fin)),
    bestInTune: max(rel.filter((a) => a.kind === 'melody').map((a) => a.analysis.summary.inTunePct).filter(fin)),
    tightestRhythm: min(rel.map((a) => (a.analysis.rhythm && a.analysis.rhythm.matched >= 4 ? a.analysis.rhythm.jitterMs : null)).filter(fin)),
    bestScore: max(rel.filter((a) => a.kind !== 'range' && a.kind !== 'glide').map((a) => a.analysis.scores.overall)),
  };
}

/** Notes the learner has actually sung in tune, versus the comfortable span measured in the range check. */
export function rangeObservations(s: AppState): { measured: string | null; sungInTune: string | null; note: string } {
  const inTune: number[] = [];
  for (const a of s.attempts) {
    if (!a.analysis.reliable) continue;
    for (const n of a.analysis.notes) if (n.frames >= 10 && fin(n.medianCents) && Math.abs(n.medianCents) <= 50) inTune.push(n.targetMidi + 12 * a.analysis.octaveShift);
  }
  const r = s.profile.range;
  return {
    measured: r ? `${noteName(r.lowMidi)} – ${noteName(r.highMidi)}` : null,
    sungInTune: inTune.length ? `${noteName(Math.min(...inTune))} – ${noteName(Math.max(...inTune))}` : null,
    note: 'These are observations of notes used in practice, not a measurement of your natural range. Hitting an isolated high or low note once does not mean your range has changed.',
  };
}

export interface SkillTrend { skill: SkillId; name: string; before: number | null; after: number | null; delta: number | null; takes: number }
/** Compare each skill's latest takes with the ones before them. */
export function skillTrends(attempts: AttemptRecord[], window = 8): SkillTrend[] {
  return SKILLS.map((k) => {
    const xs = attempts.filter((a) => a.skill === k.id && a.analysis.reliable && a.kind !== 'range' && a.kind !== 'glide').map((a) => a.analysis.scores.overall);
    const after = avg(xs.slice(-window)), before = xs.length > window ? avg(xs.slice(-2 * window, -window)) : null;
    return { skill: k.id, name: k.name, before, after, delta: before != null && after != null ? after - before : null, takes: xs.length };
  });
}

export const totalMinutes = (attempts: AttemptRecord[]) => attempts.reduce((s, a) => s + a.practiceSec, 0) / 60;

/** Compact, audio-free summary sent to the AI coach when the learner has consented. */
export function coachContext(s: AppState) {
  const rel = s.attempts.filter((a) => a.analysis.reliable);
  const st = streak(s.attempts);
  return {
    profile: {
      experience: s.profile.experience, knowledge: s.profile.knowledge, styles: s.profile.styles, languages: s.profile.languages,
      dailyMinutes: s.profile.dailyMinutes, goals: s.profile.goals.slice(0, 300),
      comfortableRange: s.profile.range ? `${noteName(s.profile.range.lowMidi)}-${noteName(s.profile.range.highMidi)}` : 'not measured',
    },
    totals: { takes: s.attempts.length, minutes: Math.round(totalMinutes(s.attempts)), streakDays: st.current, unreliableTakes: s.attempts.length - rel.length },
    skills: SKILLS.map((k) => ({ skill: k.name, masteryPct: Math.round(s.skills[k.id].mastery), level: s.skills[k.id].level, takes: s.skills[k.id].attempts })),
    trends: skillTrends(s.attempts).filter((t) => t.takes > 0).map((t) => ({ skill: t.name, recentAvgScore: t.after && Math.round(t.after), previousAvgScore: t.before && Math.round(t.before) })),
    recentTakes: s.attempts.slice(-8).map((a) => ({
      when: new Date(a.ts).toISOString().slice(0, 16), exercise: a.title, target: a.targetLabel, score: a.analysis.scores.overall, reliable: a.analysis.reliable,
      medianCents: a.analysis.summary.medianCents && Math.round(a.analysis.summary.medianCents),
      wobbleCents: a.analysis.summary.stabilityCents && Math.round(a.analysis.summary.stabilityCents),
      rhythmJitterMs: a.analysis.rhythm ? Math.round(a.analysis.rhythm.jitterMs) : undefined,
      findings: a.feedback.points.filter((p) => p.type === 'measured').map((p) => p.text).slice(0, 3),
    })),
  };
}
export type CoachContext = ReturnType<typeof coachContext>;

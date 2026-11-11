/**
 * Adaptive lesson engine: per-skill mastery, evidence-based level changes and next-exercise selection.
 * Difficulty only rises on demonstrated results (4 of the last 5 takes at the current level scoring 80+),
 * never just because something was completed.
 */
import { ex, generateExercise, homeNote } from './exercises';
import { SKILLS, type AppState, type AttemptRecord, type ExerciseSpec, type SkillId, type SkillState } from './types';

export const MAX_LEVEL = 5;
const LEVEL_CEILING = [0, 60, 70, 80, 90, 100]; // mastery a perfect take at each level is worth

export const initialSkills = (): Record<SkillId, SkillState> =>
  Object.fromEntries(SKILLS.map((s) => [s.id, { mastery: 0, level: 1, attempts: 0, recent: [] }])) as unknown as Record<SkillId, SkillState>;

export interface SkillUpdate { skills: Record<SkillId, SkillState>; change: 'up' | 'down' | null }

export function applyAttempt(skills: Record<SkillId, SkillState>, a: AttemptRecord): SkillUpdate {
  // Unreliable takes and unscored kinds (range check, warm-up glide) never move mastery.
  // Free singing has no target, so it says nothing about accuracy and never moves mastery.
  if (!a.analysis.reliable || a.kind === 'range' || a.kind === 'glide' || a.kind === 'free') return { skills, change: null };
  const cur = skills[a.skill];
  const score = a.analysis.scores.overall;
  const lvl = Math.min(MAX_LEVEL, Math.max(1, a.level));
  const worth = (score * LEVEL_CEILING[lvl]) / 100;
  const next: SkillState = {
    ...cur,
    attempts: cur.attempts + 1,
    mastery: Math.round((cur.mastery + 0.3 * (worth - cur.mastery)) * 10) / 10,
    recent: [...cur.recent, { score, level: lvl, ts: a.ts }].slice(-12),
  };
  let change: SkillUpdate['change'] = null;
  const atLevel = next.recent.filter((r) => r.level === next.level);
  const last5 = atLevel.slice(-5), last4 = atLevel.slice(-4);
  if (next.level < MAX_LEVEL && last5.length === 5 && last5.filter((r) => r.score >= 80).length >= 4) {
    next.level += 1; change = 'up';
  } else if (next.level > 1 && last4.length === 4 && last4.filter((r) => r.score < 45).length >= 3) {
    next.level -= 1; change = 'down';
  }
  return { skills: { ...skills, [a.skill]: next }, change };
}

export const effectiveLevel = (s: AppState, skill: SkillId): number => s.settings.difficultyOverride[skill] ?? s.skills[skill].level;

export function unlocked(s: AppState, skill: SkillId): boolean {
  if (skill === 'transitions') return s.skills.pitch.mastery >= 30;
  if (skill === 'melody') return s.skills.transitions.mastery >= 30;
  return true;
}

export interface Recommendation { spec: ExerciseSpec; reason: string }

const specFor = (s: AppState, skill: SkillId): ExerciseSpec => generateExercise(skill, effectiveLevel(s, skill), s.skills[skill].attempts);

/** Ordered list of what to practise next, each with the evidence behind it. */
export function recommend(s: AppState, count = 3): Recommendation[] {
  if (homeNote(s.profile) == null) {
    return [{ spec: ex.range(), reason: 'I have not measured your comfortable notes yet, so this comes first — nothing is assumed about your voice.' }];
  }
  const out: Recommendation[] = [];
  const seen = new Set<SkillId>();
  const push = (skill: SkillId, reason: string) => {
    if (seen.has(skill) || !unlocked(s, skill) || out.length >= count) return;
    seen.add(skill);
    out.push({ spec: specFor(s, skill), reason });
  };
  const reliable = s.attempts.filter((a) => a.analysis.reliable && a.kind !== 'range' && a.kind !== 'glide');

  // 1. Remediate what the most recent takes actually showed.
  const focusCounts = new Map<SkillId, number>();
  reliable.slice(-4).forEach((a) => { if (a.feedback.focus) focusCounts.set(a.feedback.focus, (focusCounts.get(a.feedback.focus) ?? 0) + 1); });
  const topFocus = [...focusCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topFocus && topFocus[1] >= 2) {
    const name = SKILLS.find((k) => k.id === topFocus[0])!.name.toLowerCase();
    push(topFocus[0], `${topFocus[1]} of your last ${Math.min(4, reliable.length)} takes pointed to ${name}.`);
  }
  // 2. Skills with no evidence yet, then weakest mastery relative to level.
  for (const k of SKILLS) if (s.skills[k.id].attempts === 0) push(k.id, `No measurements yet for ${k.name.toLowerCase()}.`);
  [...SKILLS].sort((a, b) => s.skills[a.id].mastery - s.skills[b.id].mastery).forEach((k) => {
    const st = s.skills[k.id];
    const last = st.recent.slice(-3);
    const avg = last.length ? Math.round(last.reduce((x, r) => x + r.score, 0) / last.length) : 0;
    push(k.id, `Lowest mastery right now (${Math.round(st.mastery)}%), recent average score ${avg}. Level ${effectiveLevel(s, k.id)}.`);
  });
  return out;
}

/** Today's session: a gentle warm-up plus as many focused blocks as the learner's daily time allows. */
export function todayPlan(s: AppState): Recommendation[] {
  const minutes = s.profile.dailyMinutes ?? 10;
  const blocks = Math.max(2, Math.min(5, Math.round(minutes / 4)));
  const recs = recommend(s, blocks);
  if (homeNote(s.profile) == null) return recs;
  return [{ spec: ex.glide(), reason: 'Gentle warm-up before anything else.' }, ...recs];
}

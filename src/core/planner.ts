/**
 * Weekly practice planner. A balanced week in the spirit of deliberate practice: short daily sessions,
 * always a warm-up, one focus per day, the weakest skill revisited, and one lighter day.
 * Minutes scale with the learner's daily goal.
 */
import { SKILLS, type AppState, type SkillId } from './types';

export interface PlanBlock { title: string; minutes: number; href: string }
export interface PlanDay { date: string; weekday: string; focus: string; blocks: PlanBlock[]; practisedMin: number; today: boolean; rest: boolean }

const FOCUS: { focus: string; build: (m: number, weakest: SkillId) => PlanBlock[] }[] = [
  { focus: 'Pitch & ear', build: (m) => [{ title: 'Pitch matching (Practice)', minutes: Math.round(m * 0.6), href: '#/studio' }, { title: 'Ear game', minutes: m - Math.round(m * 0.6), href: '#/learn' }] },
  { focus: 'Steadiness & breath', build: (m) => [{ title: 'Steady notes with the tanpura', minutes: Math.round(m * 0.5), href: '#/riyaz' }, { title: 'Breath / long-note exercises', minutes: m - Math.round(m * 0.5), href: '#/studio' }] },
  { focus: 'Next lesson', build: (m) => [{ title: 'Continue your current lesson', minutes: m, href: '#/learn' }] },
  { focus: 'Rhythm & tala', build: (m) => [{ title: 'Tala keeper: clap Adi tala, then sing a varisai', minutes: Math.round(m * 0.4), href: '#/riyaz' }, { title: 'Rhythm exercise', minutes: m - Math.round(m * 0.4), href: '#/studio' }] },
  { focus: 'Songs', build: (m) => [{ title: 'Learn one line of a song', minutes: m, href: '#/songs' }] },
  { focus: 'Weakest skill', build: (m, w) => [{ title: `Targeted work: ${SKILLS.find((k) => k.id === w)!.name}`, minutes: m, href: '#/studio' }] },
  { focus: 'Light day', build: (m) => [{ title: 'Listen actively to a song you love; hum along with the tanpura', minutes: Math.max(5, Math.round(m * 0.6)), href: '#/riyaz' }] },
];

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The weakest measured skill (least mastery among practised skills; unpractised pitch first). */
export function weakestSkill(s: AppState): SkillId {
  const tried = SKILLS.filter((k) => s.skills[k.id].attempts > 0);
  if (!tried.length) return 'pitch';
  return tried.reduce((a, b) => (s.skills[b.id].mastery < s.skills[a.id].mastery ? b : a)).id;
}

export function weekPlan(s: AppState, now = new Date()): PlanDay[] {
  const goal = s.profile.dailyMinutes ?? 10;
  const weakest = weakestSkill(s);
  // Monday-start week containing today.
  const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const perDay = new Map<string, number>();
  for (const a of s.attempts) { const k = key(new Date(a.ts)); perDay.set(k, (perDay.get(k) ?? 0) + a.practiceSec / 60); }
  return FOCUS.map((f, i) => {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const warm = Math.min(4, Math.max(2, Math.round(goal * 0.2)));
    const rest = i === 6;
    const blocks = [...(rest ? [] : [{ title: 'Warm-up (Riyaz room)', minutes: warm, href: '#/riyaz' }]), ...f.build(goal - (rest ? 0 : warm), weakest)];
    return {
      date: key(d), weekday: d.toLocaleDateString(undefined, { weekday: 'short' }), focus: f.focus, blocks,
      practisedMin: Math.round(perDay.get(key(d)) ?? 0), today: key(d) === key(now), rest,
    };
  });
}

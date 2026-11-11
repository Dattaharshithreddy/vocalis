/** The zero-to-master journey: five stages built from concepts, ear games, lessons and measured skill. */
import { CONCEPTS, type ConceptGroup } from './concepts';
import { LESSONS, lessonProgress, type Pathway } from './curriculum';
import { EAR_GAMES, PASS_MARK } from './ear';
import { SKILLS, type AppState } from './types';

export interface JourneyItem { kind: 'concept' | 'ear' | 'lesson' | 'skill'; id: string; title: string; href: string; done: boolean }
export interface Stage { id: string; name: string; icon: string; tagline: string; items: JourneyItem[]; done: number; total: number; complete: boolean }

const STAGES: { id: string; name: string; icon: string; tagline: string; concepts?: ConceptGroup; lessons?: Pathway; ear?: string }[] = [
  { id: 'foundations', name: 'Foundations', icon: '◌', tagline: 'Understand sound, pitch, notes and rhythm', concepts: 'foundations', ear: 'foundations' },
  { id: 'beginner', name: 'Beginner', icon: '◔', tagline: 'Find your voice and match notes reliably', concepts: 'voice', lessons: 'beginner', ear: 'beginner' },
  { id: 'intermediate', name: 'Intermediate', icon: '◑', tagline: 'Intervals, phrases, swaras and keys', concepts: 'musician', lessons: 'intermediate', ear: 'intermediate' },
  { id: 'advanced', name: 'Advanced', icon: '◕', tagline: 'Agility, precision and wide melodies', lessons: 'advanced', ear: 'advanced' },
  { id: 'mastery', name: 'Mastery', icon: '●', tagline: 'Consistent control in every skill', concepts: 'mastery', lessons: 'mastery' },
];

export const MASTER_SKILL = 80;

export function journey(s: AppState): Stage[] {
  return STAGES.map((st) => {
    const items: JourneyItem[] = [];
    if (st.concepts) for (const c of CONCEPTS.filter((c) => c.group === st.concepts)) items.push({ kind: 'concept', id: c.id, title: c.title, href: `#/learn/concept/${c.id}`, done: !!s.concepts[c.id]?.done });
    if (st.ear) for (const g of EAR_GAMES.filter((g) => g.stage === st.ear)) items.push({ kind: 'ear', id: g.id, title: g.title, href: `#/learn/ear/${g.id}`, done: (s.ear[g.id]?.best ?? 0) >= PASS_MARK });
    if (st.lessons) for (const l of LESSONS.filter((l) => l.pathway === st.lessons)) items.push({ kind: 'lesson', id: l.id, title: l.title, href: `#/learn/${l.id}`, done: lessonProgress(s, l).complete });
    if (st.id === 'mastery') for (const k of SKILLS) items.push({ kind: 'skill', id: k.id, title: `${k.name} mastery ${MASTER_SKILL}%+`, href: '#/studio', done: s.skills[k.id].mastery >= MASTER_SKILL });
    const done = items.filter((i) => i.done).length;
    return { id: st.id, name: st.name, icon: st.icon, tagline: st.tagline, items, done, total: items.length, complete: done === items.length };
  });
}

/** The single next thing to do on the journey, in order. */
export function nextStep(s: AppState): { stage: Stage; item: JourneyItem } | null {
  for (const st of journey(s)) {
    const item = st.items.find((i) => !i.done);
    if (item) return { stage: st, item };
  }
  return null;
}

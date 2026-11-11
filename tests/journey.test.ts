import { describe, expect, it } from 'vitest';
import { CONCEPTS } from '../src/core/concepts';
import { LESSONS } from '../src/core/curriculum';
import { EAR_GAMES, PASS_MARK, ROUNDS, makeRound } from '../src/core/ear';
import { generateExercise, resolveExercise } from '../src/core/exercises';
import { journey, nextStep } from '../src/core/journey';
import { hydrate, initialState, Store, type KV } from '../src/core/store';
import { profileWithHome, settings } from './helpers';

const memoryKV = (): KV => { const d = new Map<string, string>(); return { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => void d.set(k, v), removeItem: (k) => void d.delete(k) }; };
const routeExists = (href: string) => {
  const p = href.replace(/^#\//, '').split('/');
  if (p[0] === 'learn' && p[1] === 'concept') return CONCEPTS.some((c) => c.id === p[2]);
  if (p[0] === 'learn' && p[1] === 'ear') return p[2] == null || EAR_GAMES.some((g) => g.id === p[2]);
  if (p[0] === 'learn' && p[1]) return LESSONS.some((l) => l.id === p[1]);
  return ['learn', 'studio', 'songs', 'progress', 'coach', 'settings', 'home'].includes(p[0]);
};

describe('concept lessons (zero to master)', () => {
  it('has 20 concepts with unique ids, real content and valid quiz answers', () => {
    expect(CONCEPTS).toHaveLength(20);
    expect(new Set(CONCEPTS.map((c) => c.id)).size).toBe(20);
    for (const c of CONCEPTS) {
      expect(c.sections.length).toBeGreaterThan(0);
      expect(c.sections.flatMap((s) => s.body).join(' ').length).toBeGreaterThan(250);
      expect(c.terms.length).toBeGreaterThan(0);
      expect(c.check.length).toBeGreaterThan(0);
      for (const q of c.check) { expect(q.answer).toBeGreaterThanOrEqual(0); expect(q.answer).toBeLessThan(q.options.length); }
      if (c.practice) expect(routeExists(c.practice.href), c.practice.href).toBe(true);
    }
  });
  it('the first concepts assume no prior knowledge (start with sound and pitch)', () => {
    expect(CONCEPTS[0].title).toMatch(/sound/i);
    expect(CONCEPTS[1].title).toMatch(/pitch/i);
  });
});

describe('ear training', () => {
  for (const g of EAR_GAMES) {
    it(`${g.id}: produces ${ROUNDS} valid, deterministic questions`, () => {
      const a = makeRound(g, 123), b = makeRound(g, 123);
      expect(a).toHaveLength(ROUNDS);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      for (const q of a) { expect(q.answer).toBeGreaterThanOrEqual(0); expect(q.answer).toBeLessThan(q.options.length); }
    });
  }
  it('higher-lower answers match the notes actually played', () => {
    for (const q of makeRound(EAR_GAMES.find((g) => g.id === 'higher-lower')!, 9)) {
      const notes = q.play.type === 'seq' ? q.play.notes.filter((n) => n[0] != null).map((n) => n[0] as number) : [];
      expect(q.answer).toBe(notes[1] > notes[0] ? 0 : 1);
    }
  });
  it('same-different shrinks the difference as the round goes on', () => {
    const qs = makeRound(EAR_GAMES.find((g) => g.id === 'same-different')!, 4);
    const diffs = qs.map((q) => (q.play.type === 'seq' ? Math.abs((q.play.notes[2][0] as number) - (q.play.notes[0][0] as number)) : 0)).filter((d) => d > 0);
    expect(Math.min(...diffs)).toBeLessThan(Math.max(...diffs));
  });
  it('records best scores', () => {
    const s = new Store(memoryKV());
    s.recordEar('higher-lower', 6); s.recordEar('higher-lower', 9); s.recordEar('higher-lower', 4);
    expect(s.get().ear['higher-lower']).toMatchObject({ best: 9, plays: 3, last: 4 });
  });
});

describe('journey', () => {
  it('starts at Foundations with the first concept', () => {
    const n = nextStep(initialState())!;
    expect(n.stage.name).toBe('Foundations');
    expect(n.item.id).toBe(CONCEPTS[0].id);
  });
  it('advances as concepts and ear games are completed', () => {
    const s = new Store(memoryKV());
    for (const c of CONCEPTS.filter((c) => c.group === 'foundations')) s.completeConcept(c.id);
    for (const g of EAR_GAMES.filter((g) => g.stage === 'foundations')) s.recordEar(g.id, PASS_MARK);
    const st = journey(s.get());
    expect(st[0].complete).toBe(true);
    expect(nextStep(s.get())!.stage.name).toBe('Beginner');
  });
  it('a failed ear round does not complete it', () => {
    const s = new Store(memoryKV());
    s.recordEar('higher-lower', PASS_MARK - 1);
    expect(journey(s.get())[0].items.find((i) => i.id === 'higher-lower')!.done).toBe(false);
  });
  it('mastery requires measured skill, not just completed lessons', () => {
    const st = journey(initialState()).at(-1)!;
    expect(st.items.filter((i) => i.kind === 'skill')).toHaveLength(6);
  });
  it('every journey link points to a real route', () => {
    for (const st of journey(initialState())) for (const i of st.items) expect(routeExists(i.href), i.href).toBe(true);
  });
  it('old saved data without the new fields still loads', () => {
    const h = hydrate({ version: 1, onboarded: true });
    expect(h.concepts).toEqual({});
    expect(h.ear).toEqual({});
  });
  it('mastery lessons resolve for a measured singer', () => {
    for (const l of LESSONS.filter((l) => l.pathway === 'mastery')) for (const i of l.items) expect(resolveExercise(i.spec, profileWithHome(57), settings).targets.length).toBeGreaterThan(0);
    expect(generateExercise('melody', 5).level).toBe(5);
  });
});

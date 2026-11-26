import { describe, expect, it } from 'vitest';
import { CONCEPTS } from '../src/core/concepts';
import { LESSONS } from '../src/core/curriculum';
import { hydrate } from '../src/core/store';
import { explainFor, FEEDBACK_TX, TX } from '../src/i18n/explain';
import { readFileSync } from 'node:fs';

const TELUGU = /[ఀ-౿]/, KANNADA = /[ಀ-೿]/;

describe('Telugu / Kannada explanations', () => {
  it('every concept (hook and each section) and every lesson has both languages', () => {
    const keys = [...CONCEPTS.flatMap((c) => [c.id, ...c.sections.map((_, i) => `${c.id}.s${i}`)]), ...LESSONS.map((l) => l.id)];
    const missing = keys.filter((k) => !TX[k]);
    expect(missing).toEqual([]);
  });
  it('no key points at content that does not exist (stale keys)', () => {
    const valid = new Set([...CONCEPTS.flatMap((c) => [c.id, ...c.sections.map((_, i) => `${c.id}.s${i}`)]), ...LESSONS.map((l) => l.id)]);
    const stale = Object.keys(TX).filter((k) => !/^(studio|results|riyaz|warmup|onboard)\./.test(k) && !valid.has(k));
    expect(stale).toEqual([]);
  });
  it('each entry is really written in its script', () => {
    for (const [k, t] of [...Object.entries(TX), ...Object.entries(FEEDBACK_TX)]) {
      expect(TELUGU.test(t.te), `te ${k}`).toBe(true);
      expect(KANNADA.test(t.kn), `kn ${k}`).toBe(true);
    }
  });
  it('every translated feedback string still exists word-for-word in feedback.ts', () => {
    const src = readFileSync('src/core/feedback.ts', 'utf8');
    const gone = Object.keys(FEEDBACK_TX).filter((en) => !src.includes(en));
    expect(gone).toEqual([]);
  });
  it('shows only the languages that are turned on, in that order', () => {
    expect(explainFor([], 'c-sound')).toEqual([]);
    expect(explainFor(['kn'], 'c-sound').map((x) => x.lang)).toEqual(['kn']);
    expect(explainFor(['te', 'kn'], undefined, 'On pitch and steady').map((x) => x.lang)).toEqual(['te', 'kn']);
    expect(explainFor(['te'], 'no-such-key')).toEqual([]);
  });
  it('the setting defaults to off and bad stored values are cleaned', () => {
    expect(hydrate({ version: 1, settings: {} }).settings.explainLangs).toEqual([]);
    expect(hydrate({ version: 1, settings: { explainLangs: ['te', 'xx', 'te', 'kn'] } }).settings.explainLangs).toEqual(['te', 'kn']);
    expect(hydrate({ version: 1, settings: { explainLangs: 'te' } }).settings.explainLangs).toEqual([]);
  });
});

describe('every Explain key used in the UI exists', () => {
  it('no screen asks for a missing explanation', async () => {
    const { readdirSync } = await import('node:fs');
    const files = readdirSync('src/pages').map((f) => 'src/pages/' + f).concat(readdirSync('src/components').map((f) => 'src/components/' + f));
    const missing: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/<Explain k="([^"]+)"/g)) if (!TX[m[1]]) missing.push(f + ': ' + m[1]);
    }
    // Keys built from a step number: onboarding has 5 baseline checks, the warm-up has 6 steps.
    for (let i = 0; i < 5; i++) if (!TX[`onboard.check${i}`]) missing.push(`onboard.check${i}`);
    for (let i = 0; i < 6; i++) if (!TX[`warmup.${i}`]) missing.push(`warmup.${i}`);
    expect(missing).toEqual([]);
  });
});
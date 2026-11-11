import { useState } from 'react';
import { ExerciseRunner } from '../components/ExerciseRunner';
import { effectiveLevel, MAX_LEVEL, todayPlan, unlocked, type Recommendation } from '../core/engine';
import { ex, generateExercise } from '../core/exercises';
import { store, useAppState } from '../core/store';
import { SKILLS, type ExerciseSpec, type SkillId } from '../core/types';

export function Studio() {
  const s = useAppState();
  // The plan is frozen while you work through it (so a finished take is not swapped away under you)
  // and rebuilt from the latest results each time you reach its end.
  const buildPlan = (): Recommendation[] => {
    const st = store.get();
    const today = new Date().toDateString();
    const warmedUp = st.attempts.some((a) => a.kind === 'glide' && new Date(a.ts).toDateString() === today);
    const p = todayPlan(st);
    return warmedUp && p.length > 1 ? p.filter((r) => r.spec.kind !== 'glide') : p;
  };
  const [plan, setPlan] = useState<Recommendation[]>(buildPlan);
  const [manual, setManual] = useState<ExerciseSpec | null>(null);
  const [planIndex, setPlanIndex] = useState(0);
  const [lastPass, setLastPass] = useState<boolean | null>(null);
  const current = manual ?? plan[Math.min(planIndex, plan.length - 1)]?.spec ?? ex.range();
  const reason = manual ? 'You chose this exercise.' : plan[Math.min(planIndex, plan.length - 1)]?.reason;

  const choose = (skill: SkillId) => { setManual(generateExercise(skill, effectiveLevel(s, skill), s.skills[skill].attempts)); setLastPass(null); };
  const setLevel = (skill: SkillId, level: number | null) => {
    const o = { ...s.settings.difficultyOverride };
    if (level == null) delete o[skill]; else o[skill] = level;
    store.updateSettings({ difficultyOverride: o });
    setManual(generateExercise(skill, level ?? s.skills[skill].level, s.skills[skill].attempts));
  };
  const next = () => {
    setManual(null); setLastPass(null);
    if (planIndex + 1 >= plan.length) { setPlan(buildPlan()); setPlanIndex(0); } else setPlanIndex(planIndex + 1);
  };
  const skill = current.skill;
  const override = s.settings.difficultyOverride[skill];
  const adjustable = current.kind !== 'range' && current.kind !== 'glide';

  return (
    <div className="page">
      <header className="page-head">
        <h1>Practice Studio</h1>
        <p className="muted">Listen, sing, see what was measured, try again.</p>
      </header>
      <div className="studio">
        <section className="card studio-main">
          {reason && <p className="why"><span className="tag">Why this</span> {reason}</p>}
          <ExerciseRunner spec={current} source="studio" onResult={(r) => setLastPass(r.analysis.pass)} />
          <div className="row between wrap">
            {adjustable ? (
              <div className="row level-ctl" aria-label="Difficulty">
                <span className="small muted">Difficulty</span>
                <button className="btn small" onClick={() => setLevel(skill, Math.max(1, current.level - 1))} disabled={current.level <= 1} aria-label="Easier">−</button>
                <span className="pill">Level {current.level}{override != null ? ' (manual)' : ' (auto)'}</span>
                <button className="btn small" onClick={() => setLevel(skill, Math.min(MAX_LEVEL, current.level + 1))} disabled={current.level >= MAX_LEVEL} aria-label="Harder">+</button>
                {override != null && <button className="btn ghost small" onClick={() => setLevel(skill, null)}>Back to auto</button>}
              </div>
            ) : <span />}
            <button className={`btn ${lastPass ? 'primary' : ''}`} onClick={next} data-testid="next-exercise">Next exercise →</button>
          </div>
        </section>

        <aside className="studio-side">
          <section className="card">
            <p className="eyebrow">Today’s plan</p>
            <ol className="plan clickable">
              {plan.map((r, i) => (
                <li key={r.spec.id + i} className={!manual && i === Math.min(planIndex, plan.length - 1) ? 'current' : ''}>
                  <button onClick={() => { setManual(null); setPlanIndex(i); setLastPass(null); }}><strong>{r.spec.title}</strong><span className="small muted">{r.reason}</span></button>
                </li>
              ))}
            </ol>
          </section>
          <section className="card">
            <p className="eyebrow">Choose a skill</p>
            <div className="skill-list">
              {SKILLS.map((k) => {
                const open = unlocked(s, k.id);
                return (
                  <button key={k.id} className={`skill-btn ${manual?.skill === k.id ? 'on' : ''}`} onClick={() => choose(k.id)} title={k.what}>
                    <span>{k.name}{!open && <em className="small muted"> · recommended later</em>}</span>
                    <span className="small muted">L{effectiveLevel(s, k.id)} · {Math.round(s.skills[k.id].mastery)}%</span>
                  </button>
                );
              })}
              <button className="skill-btn" onClick={() => { setManual(ex.glide()); setLastPass(null); }}><span>Warm-up: gentle siren</span><span className="small muted">not scored</span></button>
              <button className="skill-btn" onClick={() => { setManual(ex.range()); setLastPass(null); }}><span>Re-measure comfortable notes</span><span className="small muted">updates range</span></button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

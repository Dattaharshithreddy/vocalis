import { useEffect, useMemo, useState } from 'react';
import { DemoButton, JourneyMap, kindLabel } from '../components/Bits';
import { ExerciseRunner } from '../components/ExerciseRunner';
import { Explain } from '../components/Explain';
import { CONCEPTS, GROUPS, type Concept } from '../core/concepts';
import { LESSONS, PATHWAYS, lessonProgress, type Lesson, type Pathway } from '../core/curriculum';
import { EAR_GAMES, PASS_MARK, ROUNDS, makeRound, type EarGame } from '../core/ear';
import { journey, nextStep } from '../core/journey';
import { getAudioContext, stopAllAudio } from '../audio/synth';
import { playDemo } from '../audio/demo';
import { store, useAppState } from '../core/store';

export function Learn({ path }: { path: string[] }) {
  if (path[0] === 'concept') {
    const c = CONCEPTS.find((x) => x.id === path[1]);
    return c ? <ConceptView key={c.id} concept={c} /> : <Overview />;
  }
  if (path[0] === 'ear') {
    const g = EAR_GAMES.find((x) => x.id === path[1]);
    return g ? <EarGameView key={g.id} game={g} /> : <Overview tab="ear" />;
  }
  const lesson = LESSONS.find((l) => l.id === path[0]);
  return lesson ? <LessonView key={lesson.id} lesson={lesson} /> : <Overview />;
}

type Tab = 'basics' | 'ear' | Pathway;
const TABS: { id: Tab; name: string }[] = [
  { id: 'basics', name: 'Understand' }, { id: 'ear', name: 'Ear training' },
  ...PATHWAYS.map((p) => ({ id: p.id as Tab, name: p.name })),
];

function Overview({ tab: initial }: { tab?: Tab }) {
  const s = useAppState();
  const stages = journey(s);
  const next = nextStep(s);
  const remembered = (() => { try { return sessionStorage.getItem('vocalis.learnTab') as Tab | null; } catch { return null; } })();
  const [tab, setTabState] = useState<Tab>(initial ?? remembered ?? 'basics');
  const setTab = (t: Tab) => { setTabState(t); try { sessionStorage.setItem('vocalis.learnTab', t); } catch { /* ignore */ } };
  const conceptsDone = CONCEPTS.filter((c) => s.concepts[c.id]?.done).length;

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">From your first note to mastery</p>
        <h1>Learn</h1>
        <p className="muted">Five stages. Each one mixes understanding, ear games and singing — and you move on by showing it, not by clicking through.</p>
      </header>

      <section className="card glow">
        <JourneyMap stages={stages} />
        {next && (
          <a className="next-step" href={next.item.href} data-testid="journey-next">
            <span className="tag">{kindLabel(next.item.kind)}</span>
            <span className="grow"><span className="small muted">Next on your journey · {next.stage.name}</span><strong>{next.item.title}</strong></span>
            <span className="arrow">→</span>
          </a>
        )}
      </section>

      <div className="tabs" role="tablist">
        {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)} data-testid={`tab-${t.id}`}>{t.name}</button>)}
      </div>

      {tab === 'basics' && (
        <>
          <p className="muted">{conceptsDone} of {CONCEPTS.length} concepts learned. Start at 1 if you are new to music — no knowledge is assumed.</p>
          {GROUPS.map((g) => (
            <section key={g.id} className="group">
              <h2>{g.name}</h2>
              <p className="small muted">{g.blurb}</p>
              <div className="concept-grid">
                {CONCEPTS.filter((c) => c.group === g.id).map((c) => {
                  const done = !!s.concepts[c.id]?.done;
                  return (
                    <a key={c.id} href={`#/learn/concept/${c.id}`} className={`card concept-card ${done ? 'done' : ''}`} data-testid={`concept-${c.id}`}>
                      <span className="concept-icon" aria-hidden>{c.icon}</span>
                      <span className="grow">
                        <span className="small muted">{c.number} · {c.minutes} min {done && '· ✓ learned'}</span>
                        <strong>{c.title}</strong>
                        <span className="small muted">{c.hook}</span>
                      </span>
                    </a>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}

      {tab === 'ear' && (
        <>
          <p className="muted">Quick tap-to-answer games that train your ear. No microphone needed. Score {PASS_MARK}/{ROUNDS} to pass.</p>
          <div className="concept-grid">
            {EAR_GAMES.map((g) => {
              const r = s.ear[g.id];
              return (
                <a key={g.id} href={`#/learn/ear/${g.id}`} className={`card concept-card ${r && r.best >= PASS_MARK ? 'done' : ''}`} data-testid={`ear-${g.id}`}>
                  <span className="concept-icon" aria-hidden>{g.icon}</span>
                  <span className="grow">
                    <span className="small muted">{g.stage} · {r ? `best ${r.best}/${ROUNDS}` : 'not played yet'}</span>
                    <strong>{g.title}</strong>
                    <span className="small muted">{g.blurb}</span>
                  </span>
                </a>
              );
            })}
          </div>
        </>
      )}

      {tab !== 'basics' && tab !== 'ear' && (
        <>
          <p className="muted">{PATHWAYS.find((p) => p.id === tab)!.blurb} Lessons complete only when your takes pass.</p>
          <div className="lesson-list">
            {LESSONS.filter((l) => l.pathway === tab).map((l) => {
              const lp = lessonProgress(s, l);
              return (
                <a key={l.id} href={`#/learn/${l.id}`} className={`card lesson-card ${lp.complete ? 'done' : ''}`} data-testid={`lesson-${l.id}`}>
                  <span className="lesson-num">{lp.complete ? '✓' : l.number}</span>
                  <div className="grow">
                    <h3>{l.title} {next?.item.id === l.id && <span className="pill accent">Up next</span>}</h3>
                    <p className="small muted">{l.objective}</p>
                    <div className="bar"><div className="bar-fill" style={{ width: `${(lp.done / lp.total) * 100}%` }} /></div>
                  </div>
                  <span className="small muted nowrap">{lp.done}/{lp.total} · {l.minutes} min</span>
                </a>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────── Concept lesson
function ConceptView({ concept: c }: { concept: Concept }) {
  const s = useAppState();
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const allRight = c.check.every((q, i) => answers[i] === q.answer);
  const done = !!s.concepts[c.id]?.done;
  useEffect(() => { if (allRight) store.completeConcept(c.id); }, [allRight, c.id]);
  useEffect(() => () => stopAllAudio(), []);
  const idx = CONCEPTS.indexOf(c);
  const prev = CONCEPTS[idx - 1], next = CONCEPTS[idx + 1];
  const group = GROUPS.find((g) => g.id === c.group)!;

  return (
    <div className="page concept-page">
      <a className="link" href="#/learn">← Learn</a>
      <header className="concept-hero">
        <span className="concept-icon big" aria-hidden>{c.icon}</span>
        <div>
          <p className="eyebrow">{group.name} · concept {c.number} of {CONCEPTS.length} · {c.minutes} min</p>
          <h1>{c.title}</h1>
          <p className="lead">{c.hook}</p>
          <Explain k={c.id} />
        </div>
      </header>

      {c.sections.map((sec, i) => (
        <section key={i} className="card prose">
          <h2><span className="sec-num">{i + 1}</span>{sec.heading}</h2>
          {sec.body.map((p, j) => <p key={j}>{p}</p>)}
          <Explain k={`${c.id}.s${i}`} />
          {sec.steps && <ol className="steps">{sec.steps.map((st, j) => <li key={j}>{st}</li>)}</ol>}
          {sec.demos && (
            <div className="demos">
              <span className="small muted">Listen</span>
              <div className="demo-row">{sec.demos.map((d, j) => <DemoButton key={j} label={d.label} play={d.play} />)}</div>
            </div>
          )}
        </section>
      ))}

      <section className="card">
        <h2>Key words</h2>
        <dl className="terms">{c.terms.map(([t, m]) => <div key={t}><dt>{t}</dt><dd>{m}</dd></div>)}</dl>
      </section>

      <section className={`card quiz ${done ? 'complete' : ''}`}>
        <h2>Quick check {done && <span className="pill ok-pill">✓ Learned</span>}</h2>
        {c.check.map((q, i) => {
          const a = answers[i];
          return (
            <div key={i} className="question">
              <p><strong>{q.q}</strong></p>
              <div className="options">
                {q.options.map((o, k) => {
                  const chosen = a === k;
                  const cls = a == null ? '' : k === q.answer && chosen ? 'right' : chosen ? 'wrong' : '';
                  return <button key={k} className={`option ${cls}`} onClick={() => setAnswers({ ...answers, [i]: k })} data-testid={`q${i}-o${k}`}>{o}</button>;
                })}
              </div>
              {a != null && <p className={`small ${a === q.answer ? 'ok-text' : 'warn-text'}`}>{a === q.answer ? '✓ Correct. ' : 'Not quite — try another answer. '}{a === q.answer && q.why}</p>}
            </div>
          );
        })}
        {allRight && <p className="banner ok">Concept learned. It now counts towards your journey.</p>}
        {c.practice && <a className="btn primary" href={c.practice.href}>{c.practice.label} →</a>}
      </section>

      <nav className="row between wrap">
        {prev ? <a className="btn ghost" href={`#/learn/concept/${prev.id}`}>← {prev.title}</a> : <span />}
        {next ? <a className="btn" href={`#/learn/concept/${next.id}`} data-testid="concept-next">{next.title} →</a> : <a className="btn" href="#/learn">Back to Learn</a>}
      </nav>
    </div>
  );
}

// ─────────────────────────────────────────────────────────── Ear game
function EarGameView({ game }: { game: EarGame }) {
  const s = useAppState();
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const questions = useMemo(() => makeRound(game, seed), [game, seed]);
  const [i, setI] = useState(-1); // -1 = intro
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [saved, setSaved] = useState(false);
  const best = s.ear[game.id]?.best ?? 0;
  useEffect(() => () => stopAllAudio(), []);

  const play = async (idx: number) => {
    try { const ac = await getAudioContext(); stopAllAudio(); playDemo(ac, questions[idx].play); } catch { /* no audio */ }
  };
  const start = () => { setSeed(Date.now() % 100000); setI(0); setScore(0); setPicked(null); setSaved(false); };
  useEffect(() => { if (i >= 0 && i < ROUNDS) void play(i); }, [i, questions]); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = (k: number) => { if (picked != null) return; setPicked(k); if (k === questions[i].answer) setScore((x) => x + 1); };
  const nextQ = () => { setPicked(null); setI(i + 1); };
  useEffect(() => { if (i === ROUNDS && !saved) { store.recordEar(game.id, score); setSaved(true); } }, [i, saved, score, game.id]);

  const q = i >= 0 && i < ROUNDS ? questions[i] : null;
  return (
    <div className="page">
      <a className="link" href="#/learn/ear">← Ear training</a>
      <header className="concept-hero">
        <span className="concept-icon big" aria-hidden>{game.icon}</span>
        <div><p className="eyebrow">Ear training · {game.stage}</p><h1>{game.title}</h1><p className="lead">{game.blurb}</p></div>
      </header>
      <section className="card ear-card" data-testid="ear-game">
        {i === -1 && (
          <>
            <p>{game.how}</p>
            <p className="muted small">{ROUNDS} questions · pass with {PASS_MARK} · your best: {best}/{ROUNDS}. Use headphones or a quiet room.</p>
            <button className="btn primary big" onClick={start} data-testid="ear-start">Start</button>
          </>
        )}
        {q && (
          <>
            <div className="row between"><span className="pill">Question {i + 1} of {ROUNDS}</span><span className="small muted">Score {score}</span></div>
            <div className="dots">{Array.from({ length: ROUNDS }, (_, k) => <span key={k} className={`d ${k < i ? 'past' : k === i ? 'now' : ''}`} />)}</div>
            <h2 className="ear-q">{q.prompt}</h2>
            <button className="btn" onClick={() => void play(i)}>↻ Play again</button>
            <div className="options big">
              {q.options.map((o, k) => {
                const cls = picked == null ? '' : k === q.answer ? 'right' : picked === k ? 'wrong' : '';
                return <button key={k} className={`option ${cls}`} onClick={() => answer(k)} disabled={picked != null} data-testid={`ear-opt-${k}`}>{o}</button>;
              })}
            </div>
            {picked != null && (
              <div className="row between wrap">
                <p className={picked === q.answer ? 'ok-text' : 'warn-text'}>{picked === q.answer ? '✓ Correct!' : '✗ Not this time.'} {q.explain}</p>
                <button className="btn primary" onClick={nextQ} data-testid="ear-next">{i + 1 < ROUNDS ? 'Next →' : 'See result'}</button>
              </div>
            )}
          </>
        )}
        {i === ROUNDS && (
          <div className="center">
            <p className="big-score">{score}<small>/{ROUNDS}</small></p>
            <h2>{score >= PASS_MARK ? 'Passed — great ears!' : score >= 6 ? 'Close! One more round?' : 'Keep training — this skill grows fast with daily rounds.'}</h2>
            <p className="muted">Best so far: {Math.max(best, score)}/{ROUNDS}</p>
            <div className="row center-row"><button className="btn primary" onClick={start} data-testid="ear-again">Play again</button><a className="btn" href="#/learn">Back to journey</a></div>
          </div>
        )}
      </section>
    </div>
  );
}

// ─────────────────────────────────────────────────────────── Singing lesson
function LessonView({ lesson }: { lesson: Lesson }) {
  const s = useAppState();
  const lp = lessonProgress(s, lesson);
  const rec = s.lessons[lesson.id];
  const firstOpen = lesson.items.findIndex((i) => (rec?.passes[i.key] ?? 0) < i.reps);
  const [open, setOpen] = useState(firstOpen < 0 ? 0 : firstOpen);
  useEffect(() => { if (lp.complete) store.markLessonComplete(lesson.id); }, [lp.complete, lesson.id]);
  const idx = LESSONS.indexOf(lesson);
  const next = LESSONS[idx + 1];

  return (
    <div className="page">
      <a className="link" href="#/learn">← Learn</a>
      <header className="page-head">
        <p className="eyebrow">{lesson.pathway} · lesson {lesson.number}</p>
        <h1>{lesson.title}</h1>
        <p className="objective"><strong>Objective:</strong> {lesson.objective}</p>
        <Explain k={lesson.id} />
        <div className="bar"><div className="bar-fill" style={{ width: `${(lp.done / lp.total) * 100}%` }} /></div>
        <p className="small muted">{lp.done} of {lp.total} steps complete</p>
      </header>

      <section className="card prose">
        <h2>Understand</h2>
        {lesson.explain.map((p, i) => <p key={i}>{p}</p>)}
        <h3>Demonstration</h3>
        <p>{lesson.demo}</p>
      </section>

      <section className="card">
        <h2>Practise</h2>
        <p className="small muted">Each exercise needs the shown number of passing takes (score 70 or more, measured reliably).</p>
        <div className="accordion">
          {lesson.items.map((item, i) => {
            const passes = Math.min(item.reps, rec?.passes[item.key] ?? 0);
            const done = passes >= item.reps;
            return (
              <div key={item.key} className={`acc-item ${open === i ? 'open' : ''}`}>
                <button className="acc-head" onClick={() => setOpen(i)} aria-expanded={open === i}>
                  <span className={`check ${done ? 'on' : ''}`}>{done ? '✓' : i + 1}</span>
                  <span className="grow">{item.spec.title}</span>
                  <span className="small muted">{passes}/{item.reps} passed</span>
                </button>
                {open === i && (
                  <div className="acc-body">
                    <ExerciseRunner spec={item.spec} source={`lesson:${lesson.id}:${item.key}`} note={item.note} />
                    {done && i < lesson.items.length - 1 && <div className="row end"><button className="btn primary" onClick={() => setOpen(i + 1)}>Next exercise →</button></div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {lesson.checks.length > 0 && (
        <section className="card">
          <h2>Self-checks <span className="pill">not measured</span></h2>
          <p className="small muted">Only you can judge these. Vocalis cannot see or hear them, so they are your honest observation.</p>
          {lesson.checks.map((c) => (
            <label key={c.key} className="checkline">
              <input type="checkbox" checked={!!rec?.checks[c.key]} onChange={(e) => store.setLessonCheck(lesson.id, c.key, e.target.checked)} />
              <span>{c.text}</span>
            </label>
          ))}
        </section>
      )}

      <section className={`card ${lp.complete ? 'complete' : ''}`}>
        <h2>{lp.complete ? '✓ Lesson complete' : 'To complete this lesson'}</h2>
        <p>{lesson.criteria}</p>
        <p className="muted"><strong>Next step:</strong> {lesson.next}</p>
        <div className="row wrap">
          {next && <a className={`btn ${lp.complete ? 'primary' : ''}`} href={`#/learn/${next.id}`}>{lp.complete ? `Next: ${next.title}` : 'Skip ahead'}</a>}
          <a className="btn ghost" href="#/studio">Practice Studio</a>
        </div>
      </section>
    </div>
  );
}

import { useState } from 'react';
import { noteName } from '../audio/notes';
import { Logo } from '../components/Bits';
import { Explain, LangToggle } from '../components/Explain';
import { ExerciseRunner } from '../components/ExerciseRunner';
import { ex, generateExercise } from '../core/exercises';
import { store, useAppState } from '../core/store';
import type { AttemptRecord, ExerciseSpec } from '../core/types';

const EXPERIENCE = ['Complete beginner', 'I sing casually (bathroom, car, karaoke)', 'Some lessons or choir', 'Experienced singer'];
const KNOWLEDGE = ['None', 'I know note names or swaras', 'I can read notation or play an instrument'];
const STYLES = ['Telugu film songs', 'Carnatic', 'Hindustani', 'Devotional / bhajans', 'Bollywood', 'Pop', 'Rock', 'Folk', 'Western classical'];
const LANGS = ['Telugu', 'Hindi', 'English', 'Tamil', 'Kannada', 'Malayalam', 'Sanskrit'];
const MINUTES = [5, 10, 15, 20, 30];

export function Chips({ options, value, onToggle, single }: { options: string[]; value: string[]; onToggle: (v: string) => void; single?: boolean }) {
  return (
    <div className="chips" role={single ? 'radiogroup' : 'group'}>
      {options.map((o) => (
        <button key={o} type="button" className={`chip selectable ${value.includes(o) ? 'on' : ''}`} aria-pressed={value.includes(o)} onClick={() => onToggle(o)}>{o}</button>
      ))}
    </div>
  );
}

const ASSESS: { spec: ExerciseSpec; why: string }[] = [
  { spec: ex.range(), why: 'Finds the notes that are easy for you, so no exercise is ever placed too high or too low.' },
  { spec: generateExercise('pitch', 1), why: 'Checks how closely you can match a note in the middle of your comfortable span.' },
  { spec: generateExercise('stability', 1), why: 'Checks how steadily you hold a note for three seconds.' },
  { spec: generateExercise('breath', 1), why: 'Checks how long you comfortably sustain a note on one breath.' },
  { spec: generateExercise('rhythm', 1), why: 'Checks how evenly you place four sounds on a beat.' },
];

export function Onboarding() {
  const s = useAppState();
  const p = s.profile;
  const [step, setStep] = useState(0);
  const [ai, setAi] = useState(0);
  const [results, setResults] = useState<Record<number, AttemptRecord>>({});
  const toggle = (key: 'styles' | 'languages', v: string) =>
    store.updateProfile({ [key]: p[key].includes(v) ? p[key].filter((x) => x !== v) : [...p[key], v] });
  const finish = () => { store.updateProfile({ assessedAt: Object.keys(results).length ? Date.now() : null }); store.set({ onboarded: true }); window.location.hash = '#/home'; };

  return (
    <div className="onboard">
      <header className="onboard-head">
        <div className="brand"><Logo /><span className="brand-name">Vocalis</span></div>
        <div className="row"><span className="small muted">Explain in</span><LangToggle /></div>
        <div className="steps" aria-label={`Step ${step + 1} of 4`}>{[0, 1, 2, 3].map((i) => <span key={i} className={`step-dot ${i <= step ? 'on' : ''}`} />)}</div>
      </header>

      {step === 0 && (
        <div className="card narrow">
          <p className="eyebrow">Zero to master</p>
          <h1>A singing teacher that actually listens</h1>
          <p>Never sung before? Perfect. Vocalis starts from “what is a note?” and takes you step by step through five stages — Foundations, Beginner, Intermediate, Advanced and Mastery — explaining every concept, training your ear, and measuring your singing through the microphone.</p>
          <ul className="plain">
            <li><strong>Private by design.</strong> Audio is analysed inside this browser and is never uploaded or saved.</li>
            <li><strong>Nothing is assumed.</strong> Your range and starting level come from a short guided check, not from guesses.</li>
            <li><strong>Honest feedback.</strong> If a take was too noisy to measure, Vocalis says so instead of inventing a score.</li>
          </ul>
          <Explain k="onboard.welcome" />
          <label className="field"><span>What should I call you? <em className="muted">(optional)</em></span>
            <input value={p.name} maxLength={40} onChange={(e) => store.updateProfile({ name: e.target.value })} placeholder="Your name" data-testid="name" />
          </label>
          <div className="row end"><button className="btn primary" onClick={() => setStep(1)} data-testid="ob-next">Get started</button></div>
        </div>
      )}

      {step === 1 && (
        <div className="card narrow">
          <h2>About you</h2>
          <p className="muted">Every question is optional and can be changed later in Settings.</p>
          <Explain k="onboard.about" />
          <div className="field"><span>Singing experience</span><Chips single options={EXPERIENCE} value={p.experience ? [p.experience] : []} onToggle={(v) => store.updateProfile({ experience: p.experience === v ? null : v })} /></div>
          <div className="field"><span>Musical knowledge</span><Chips single options={KNOWLEDGE} value={p.knowledge ? [p.knowledge] : []} onToggle={(v) => store.updateProfile({ knowledge: p.knowledge === v ? null : v })} /></div>
          <div className="field"><span>Styles you want to sing</span><Chips options={STYLES} value={p.styles} onToggle={(v) => toggle('styles', v)} /></div>
          <div className="field"><span>Languages</span><Chips options={LANGS} value={p.languages} onToggle={(v) => toggle('languages', v)} /></div>
          <div className="field"><span>Daily practice time</span><Chips single options={MINUTES.map((m) => `${m} min`)} value={p.dailyMinutes ? [`${p.dailyMinutes} min`] : []} onToggle={(v) => { const m = parseInt(v, 10); store.updateProfile({ dailyMinutes: p.dailyMinutes === m ? null : m }); }} /></div>
          <label className="field"><span>Your goal</span>
            <textarea rows={2} maxLength={300} value={p.goals} onChange={(e) => store.updateProfile({ goals: e.target.value })} placeholder="e.g. Sing my favourite Telugu songs in tune at family gatherings" />
          </label>
          <div className="row between"><button className="btn ghost" onClick={() => setStep(0)}>Back</button>
            <div className="row"><button className="btn ghost" onClick={() => setStep(2)}>Skip</button><button className="btn primary" onClick={() => setStep(2)} data-testid="ob-next">Continue</button></div></div>
        </div>
      )}

      {step === 2 && (
        <div className="card narrow">
          <h2>Before you sing</h2>
          <ul className="plain">
            <li><strong>Microphone.</strong> When you press Record, your browser will ask for microphone access. Choose Allow. A quiet room and a phone or laptop held 20–30 cm away work well.</li>
            <li><strong>Speakers and headphones.</strong> Reference notes play first, then stop while you sing, so the microphone hears only you. With headphones you can turn on guide audio in Settings.</li>
            <li><strong>Comfort first.</strong> Sing at a relaxed volume. Nothing here should hurt or feel strained. If you feel pain or hoarseness, stop and rest; if it persists, see a doctor or a qualified voice specialist.</li>
            <li><strong>What the scores mean.</strong> Vocalis measures pitch and timing. It cannot judge tone, breath support or vocal health, and it will not pretend to.</li>
          </ul>
          <Explain k="onboard.before" />
          <p>Next is a short baseline check: five easy exercises, about two minutes. You can skip any of them — skipped skills simply start with no data.</p>
          <div className="row between"><button className="btn ghost" onClick={() => setStep(1)}>Back</button>
            <div className="row"><button className="btn ghost" onClick={finish} data-testid="skip-assessment">Skip the check for now</button><button className="btn primary" onClick={() => setStep(3)} data-testid="ob-next">Start the baseline check</button></div></div>
        </div>
      )}

      {step === 3 && ai < ASSESS.length && (
        <div className="card wide">
          <div className="row between"><h2>Baseline check {ai + 1} of {ASSESS.length}</h2><button className="btn ghost small" onClick={() => setAi(ai + 1)} data-testid="skip-step">Skip this one</button></div>
          <p className="muted">{ASSESS[ai].why}</p>
          <Explain k={`onboard.check${ai}`} />
          <ExerciseRunner key={ASSESS[ai].spec.id} spec={ASSESS[ai].spec} source="assessment" onResult={(rec) => setResults((r) => ({ ...r, [ai]: rec }))} />
          <div className="row end">
            <button className="btn primary" disabled={!results[ai]} onClick={() => setAi(ai + 1)} data-testid="assess-next">{results[ai] && !results[ai].analysis.reliable ? 'Continue anyway' : 'Next'}</button>
          </div>
        </div>
      )}

      {step === 3 && ai >= ASSESS.length && (
        <div className="card narrow">
          <h2>Your starting point</h2>
          <Explain k="onboard.done" />
          <p className="muted">Only what was actually measured is listed. Everything else starts blank until you sing it.</p>
          <ul className="plain">
            <li><strong>Comfortable notes:</strong> {s.profile.range ? `${noteName(s.profile.range.lowMidi)} to ${noteName(s.profile.range.highMidi)} (home note ${noteName(s.profile.homeMidi ?? 0)})` : 'not measured yet — Vocalis will ask before your first pitch exercise'}</li>
            {ASSESS.slice(1).map((a, i) => {
              const r = results[i + 1];
              return <li key={a.spec.id}><strong>{a.spec.title}:</strong> {!r ? 'skipped' : !r.analysis.reliable ? 'could not be measured reliably' : `score ${r.analysis.scores.overall} — ${r.feedback.headline.toLowerCase()}`}</li>;
            })}
          </ul>
          <div className="row end"><button className="btn primary" onClick={finish} data-testid="finish-onboarding">Go to my plan</button></div>
        </div>
      )}
    </div>
  );
}

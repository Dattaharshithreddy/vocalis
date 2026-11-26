import { useRef, useState } from 'react';
import { noteName } from '../audio/notes';
import { MAX_LEVEL } from '../core/engine';
import { tonicNote } from '../core/exercises';
import { store, useAppState } from '../core/store';
import { SKILLS, type SkillId } from '../core/types';
import { Chips } from './Onboarding';
import { toggleExplainLang } from '../components/Explain';
import { EXPLAIN_LANGS } from '../i18n/explain';

const STYLES = ['Telugu film songs', 'Carnatic', 'Hindustani', 'Devotional / bhajans', 'Bollywood', 'Pop', 'Rock', 'Folk', 'Western classical'];
const LANGS = ['Telugu', 'Hindi', 'English', 'Tamil', 'Kannada', 'Malayalam', 'Sanskrit'];

export function SettingsPage() {
  const s = useAppState();
  const p = s.profile, set = s.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const tonic = tonicNote(p);
  const toggle = (key: 'styles' | 'languages', v: string) => store.updateProfile({ [key]: p[key].includes(v) ? p[key].filter((x) => x !== v) : [...p[key], v] });

  const exportData = () => {
    const url = URL.createObjectURL(new Blob([store.exportJson()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `vocalis-progress-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importData = async (f: File | undefined) => {
    if (!f) return;
    try { store.importJson(await f.text()); setMsg('Progress imported.'); } catch { setMsg('That file could not be read as a Vocalis export.'); }
  };
  const setOverride = (skill: SkillId, v: string) => {
    const o = { ...set.difficultyOverride };
    if (v === 'auto') delete o[skill]; else o[skill] = Number(v);
    store.updateSettings({ difficultyOverride: o });
  };

  return (
    <div className="page">
      <header className="page-head"><h1>Settings</h1></header>

      <section className="card">
        <h2>Appearance & audio</h2>
        <div className="field"><span>Theme</span>
          <div className="chips"><button className={`chip selectable ${set.theme === 'dark' ? 'on' : ''}`} onClick={() => store.updateSettings({ theme: 'dark' })}>Dark</button><button className={`chip selectable ${set.theme === 'light' ? 'on' : ''}`} onClick={() => store.updateSettings({ theme: 'light' })} data-testid="theme-light">Light</button></div></div>
        <label className="checkline"><input type="checkbox" checked={set.headphones} onChange={(e) => store.updateSettings({ headphones: e.target.checked })} />
          <span><strong>I am using headphones.</strong> Plays a quiet guide tone or metronome click while you record. Leave off with speakers, or the microphone will hear the guide instead of you.</span></label>
        <label className="field inline"><span>Rest reminder after</span>
          <select value={set.restReminderMin} onChange={(e) => store.updateSettings({ restReminderMin: Number(e.target.value) })}>
            {[10, 15, 20, 30, 45].map((m) => <option key={m} value={m}>{m} minutes</option>)}<option value={0}>Never</option>
          </select></label>
      </section>

      <section className="card" data-testid="explain-settings">
        <h2>Explanation languages</h2>
        <p className="small muted">English is always shown. Turn on Telugu and/or Kannada to see a short explanation under lessons, concepts, studio steps and feedback. You can also switch them from the top bar on any screen.</p>
        {EXPLAIN_LANGS.map((l) => (
          <label key={l.id} className="checkline"><input type="checkbox" checked={set.explainLangs.includes(l.id)} onChange={() => toggleExplainLang(l.id)} data-testid={`set-lang-${l.id}`} />
            <span><strong>{l.native}</strong> ({l.name})</span></label>
        ))}
        <p className="small muted">These explanations were written for Vocalis with AI help and have not yet been checked by a native-speaking music teacher. Numbers in measured feedback stay in English.</p>
      </section>

      <section className="card">
        <h2>Indian music</h2>
        <div className="field"><span>Your Sa (tonic) for swara exercises</span>
          <div className="row level-ctl">
            <button className="btn small" disabled={tonic == null} onClick={() => store.updateProfile({ tonicMidi: (tonic ?? 57) - 1 })} aria-label="Lower Sa">−</button>
            <span className="pill">{tonic != null ? `${noteName(tonic)}${p.tonicMidi == null ? ' (suggested from your range)' : ''}` : 'Measure your comfortable notes first'}</span>
            <button className="btn small" disabled={tonic == null} onClick={() => store.updateProfile({ tonicMidi: (tonic ?? 57) + 1 })} aria-label="Raise Sa">+</button>
            {p.tonicMidi != null && <button className="btn ghost small" onClick={() => store.updateProfile({ tonicMidi: null })}>Use suggestion</button>}
          </div></div>
        <div className="field"><span>Swara tuning</span>
          <div className="chips">
            <button className={`chip selectable ${set.tuning === 'equal' ? 'on' : ''}`} onClick={() => store.updateSettings({ tuning: 'equal' })}>Equal temperament (keyboard / harmonium)</button>
            <button className={`chip selectable ${set.tuning === 'just' ? 'on' : ''}`} onClick={() => store.updateSettings({ tuning: 'just' })} data-testid="tuning-just">Just intonation (ratios from Sa)</button>
          </div>
          <p className="small muted">Just intonation places swaras at simple ratios from Sa (for example Pa = 3:2, Ga₃ = 5:4), which differ from keyboard tuning by up to about 18 cents. It is one common set of ratios; traditions and ragas vary, and gamakas are not modelled. Western exercises always use equal temperament.</p></div>
      </section>

      <section className="card">
        <h2>About you</h2>
        <label className="field"><span>Name</span><input value={p.name} maxLength={40} onChange={(e) => store.updateProfile({ name: e.target.value })} /></label>
        <label className="field inline"><span>Daily practice goal</span>
          <select value={p.dailyMinutes ?? 10} onChange={(e) => store.updateProfile({ dailyMinutes: Number(e.target.value) })}>{[5, 10, 15, 20, 30, 45].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
        <div className="field"><span>Styles</span><Chips options={STYLES} value={p.styles} onToggle={(v) => toggle('styles', v)} /></div>
        <div className="field"><span>Languages</span><Chips options={LANGS} value={p.languages} onToggle={(v) => toggle('languages', v)} /></div>
        <label className="field"><span>Goal</span><textarea rows={2} maxLength={300} value={p.goals} onChange={(e) => store.updateProfile({ goals: e.target.value })} /></label>
        <p className="small muted">Comfortable notes: {p.range ? `${noteName(p.range.lowMidi)} – ${noteName(p.range.highMidi)}, measured ${new Date(p.range.measuredAt).toLocaleDateString()}` : 'not measured yet'}. Re-measure any time from Practice Studio → “Re-measure comfortable notes”.</p>
      </section>

      <section className="card">
        <h2>Difficulty</h2>
        <p className="small muted">On Auto, a skill moves up after 4 of your last 5 takes at its level score 80+, and down after 3 of 4 score under 45. You can pin a level instead.</p>
        {SKILLS.map((k) => (
          <label key={k.id} className="field inline"><span>{k.name}</span>
            <select value={set.difficultyOverride[k.id] ?? 'auto'} onChange={(e) => setOverride(k.id, e.target.value)}>
              <option value="auto">Auto (currently level {s.skills[k.id].level})</option>
              {Array.from({ length: MAX_LEVEL }, (_, i) => <option key={i + 1} value={i + 1}>Level {i + 1}</option>)}
            </select></label>
        ))}
      </section>

      <section className="card">
        <h2>Privacy & data</h2>
        <ul className="plain small">
          <li>Audio is analysed in this browser and discarded. Recordings are kept only in memory for playback until your next take.</li>
          <li>Scores and settings are stored in this browser’s local storage on this device only. There is no account.</li>
          <li>The AI coach receives text you type, and a numeric summary of your practice only if you allow it below.</li>
        </ul>
        <label className="checkline"><input type="checkbox" checked={set.shareHistoryWithCoach} onChange={(e) => store.updateSettings({ shareHistoryWithCoach: e.target.checked })} />
          <span><strong>Let the coach use my practice history.</strong></span></label>
        <div className="row wrap">
          <button className="btn" onClick={exportData}>Export my data</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import data</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void importData(e.target.files?.[0])} />
          <button className="btn danger" data-testid="delete-all" onClick={() => { if (window.confirm('Delete all Vocalis data on this device? This cannot be undone.')) { store.reset(); window.location.hash = '#/'; } }}>Delete all my data</button>
        </div>
        {msg && <p className="banner info" role="status">{msg}</p>}
      </section>

      <section className="card">
        <h2>Vocal health</h2>
        <p className="small">Warm up gently, keep sessions short, drink water, and rest when your voice feels tired. Never sing through pain, strain or hoarseness. If discomfort or voice changes persist for more than about two weeks, see a doctor (ENT) or a qualified voice specialist. Vocalis measures pitch and timing only and cannot assess your vocal health.</p>
      </section>
    </div>
  );
}

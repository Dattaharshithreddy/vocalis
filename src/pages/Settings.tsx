import { useRef, useState } from 'react';
import { noteName } from '../audio/notes';
import { MAX_LEVEL } from '../core/engine';
import { tonicNote } from '../core/exercises';
import { store, useAppState } from '../core/store';
import { SKILLS, type SkillId } from '../core/types';
import { Chips } from './Onboarding';
import { calibrateLatency } from '../audio/calibrate';
import { applySync } from '../core/autosync';
import { newSyncKey, normaliseKey, validKey } from '../core/sync';
import { toggleExplainLang } from '../components/Explain';
import { EXPLAIN_LANGS } from '../i18n/explain';
import { api, APP_VERSION, checkForUpdate, normaliseServer, platformName, saveTextFile, setDailyReminder } from '../core/platform';

const STYLES = ['Telugu film songs', 'Carnatic', 'Hindustani', 'Devotional / bhajans', 'Bollywood', 'Pop', 'Rock', 'Folk', 'Western classical'];
const LANGS = ['Telugu', 'Hindi', 'English', 'Tamil', 'Kannada', 'Malayalam', 'Sanskrit'];

export function SettingsPage() {
  const s = useAppState();
  const p = s.profile, set = s.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const tonic = tonicNote(p);
  const toggle = (key: 'styles' | 'languages', v: string) => store.updateProfile({ [key]: p[key].includes(v) ? p[key].filter((x) => x !== v) : [...p[key], v] });

  const exportData = async () => {
    try {
      const how = await saveTextFile(`vocalis-progress-${new Date().toISOString().slice(0, 10)}.json`, store.exportJson());
      setMsg(how === 'shared' ? 'Choose where to save or send your data file.' : 'Your data file was downloaded.');
    } catch (e) { setMsg('Could not export: ' + ((e as Error).message || 'unknown error')); }
  };
  const [remMsg, setRemMsg] = useState<string | null>(null);
  const setReminder = async (time: string | null) => {
    store.updateSettings({ reminderTime: time });
    try { setRemMsg(await setDailyReminder(time)); } catch (e) { setRemMsg((e as Error).message); }
  };
  const [upd, setUpd] = useState<string | null>(null);
  const checkNow = async () => {
    setUpd('Checking…');
    const u = await checkForUpdate();
    setUpd(u ? `Vocalis ${u.version} is available.` : `You have the latest version (${APP_VERSION}), or GitHub could not be reached.`);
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

      <section className="card" data-testid="reminder-settings">
        <h2>Daily practice reminder</h2>
        <label className="checkline"><input type="checkbox" checked={set.reminderTime != null} onChange={(e) => void setReminder(e.target.checked ? set.reminderTime ?? '19:00' : null)} data-testid="reminder-on" />
          <span><strong>Remind me to practise every day</strong></span></label>
        {set.reminderTime != null && (
          <label className="field inline"><span>At</span><input type="time" value={set.reminderTime} onChange={(e) => e.target.value && void setReminder(e.target.value)} data-testid="reminder-time" /></label>
        )}
        <p className="small muted">{platformName() === 'android' ? 'Android shows the reminder even when Vocalis is closed.' : 'On this device the reminder appears while Vocalis is open (minimised is fine), and only on days you have not practised yet.'}</p>
        {remMsg && <p className="banner info small" role="status">{remMsg}</p>}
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
          <label className="checkline"><input type="checkbox" checked={set.gamakaTolerant} onChange={(e) => store.updateSettings({ gamakaTolerant: e.target.checked })} data-testid="gamaka-tolerant" />
            <span><strong>Ornament-tolerant swara scoring (gamakas).</strong> In swara exercises, oscillations around a swara are averaged and the centre is scored. Use it once your teacher has started you on gamakas. Vocalis does not judge whether a gamaka is correct for the raga.</span></label>
          <p className="small muted">Regular vibrato (4–8 Hz) is always detected automatically and measured on its centre, in every exercise.</p>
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
          <button className="btn" onClick={() => void exportData()} data-testid="export-data">Export my data</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import data</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void importData(e.target.files?.[0])} />
          <button className="btn danger" data-testid="delete-all" onClick={() => { if (window.confirm('Delete all Vocalis data on this device? This cannot be undone.')) { store.reset(); window.location.hash = '#/'; } }}>Delete all my data</button>
        </div>
        {msg && <p className="banner info" role="status">{msg}</p>}
      </section>

      <SyncCard />

      <LatencyCard />

      <CoachServerCard />

      <section className="card">
        <h2>Updates</h2>
        <p className="small">You have Vocalis <strong>{APP_VERSION}</strong> ({platformName()}).</p>
        <label className="checkline"><input type="checkbox" checked={set.checkUpdates} onChange={(e) => store.updateSettings({ checkUpdates: e.target.checked })} />
          <span>Check once a day for a newer version. This asks GitHub’s public release list; nothing about you or your practice is sent.</span></label>
        <button className="btn small" onClick={() => void checkNow()}>Check now</button>
        {upd && <p className="small" role="status">{upd}</p>}
      </section>

      <section className="card">
        <h2>Vocal health</h2>
        <p className="small">Warm up gently, keep sessions short, drink water, and rest when your voice feels tired. Never sing through pain, strain or hoarseness. If discomfort or voice changes persist for more than about two weeks, see a doctor (ENT) or a qualified voice specialist. Vocalis measures pitch and timing only and cannot assess your vocal health.</p>
      </section>
    </div>
  );
}

function CoachServerCard() {
  const set = useAppState().settings;
  const [addr, setAddr] = useState(set.coachServer ?? '');
  const [code, setCode] = useState(set.coachAccessCode ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const save = async () => {
    const base = addr.trim() ? normaliseServer(addr) : null;
    if (addr.trim() && !base) { setMsg('Enter a full https:// address, for example https://my-vocalis.onrender.com'); return; }
    store.updateSettings({ coachServer: base, coachAccessCode: code.trim() || null });
    if (!base) { setMsg('Using the built-in server of this app' + (platformName() === 'android' ? ' — on Android there is none, so the built-in rule-based coach is used.' : '.')); return; }
    setMsg('Checking the server…');
    try {
      const r = await api('/api/health', { signal: AbortSignal.timeout(10000) });
      const b = await r.json() as { ai?: { available: boolean; model: string | null; detail: string } };
      setMsg(b.ai?.available ? `Connected. AI coach ready (${b.ai.model}).` : `Connected, but the AI coach is off on that server: ${b.ai?.detail ?? 'unknown reason'}`);
    } catch { setMsg('Could not reach that server. Check the address, your internet connection, and that the server allows this app (VOCALIS_ALLOW_ORIGINS).'); }
  };
  return (
    <section className="card" data-testid="coach-server">
      <h2>Coach server (optional)</h2>
      <p className="small muted">{platformName() === 'android'
        ? 'The phone app has no server inside it, so the AI coach needs your own hosted Vocalis server (see “Hosting the coach” in the README). Without one, the built-in coach answers.'
        : 'Leave empty to use this app’s own server. Fill in only to use a Vocalis server you host elsewhere.'}</p>
      <label className="field"><span>Server address</span><input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="https://my-vocalis.onrender.com" inputMode="url" data-testid="coach-server-addr" /></label>
      <label className="field"><span>Access code (if your server uses one)</span><input value={code} onChange={(e) => setCode(e.target.value)} type="password" autoComplete="off" data-testid="coach-server-code" /></label>
      <button className="btn small" onClick={() => void save()} data-testid="coach-server-save">Save and test</button>
      {msg && <p className="small" role="status">{msg}</p>}
      <p className="small muted">What is sent: your question, and practice numbers only if “Let the coach use my practice history” is on. Never audio.</p>
    </section>
  );
}
function LatencyCard() {
  const lat = useAppState().settings.latencyMs;
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setMsg(null); setPct(0);
    try {
      const r = await calibrateLatency(setPct);
      if (!r) setMsg('I could not hear enough of the clicks. Turn the speaker volume up, take off headphones, keep the room quiet, and try again.');
      else if (r.spreadMs > 60) setMsg(`The clicks arrived unevenly (±${r.spreadMs} ms), so I did not save this. Close other apps, keep the room quiet and try again.`);
      else { store.updateSettings({ latencyMs: r.latencyMs }); setMsg(`Measured ${r.latencyMs} ms (heard ${r.heard} of ${r.of} clicks). Rhythm exercises now score whether you are early or late.`); }
    } catch (e) { setMsg((e as Error).message || 'The microphone could not be started.'); }
    setBusy(false);
  };
  return (
    <section className="card" data-testid="latency-card">
      <h2>Audio delay (timing calibration)</h2>
      <p className="small muted">Every phone and computer adds a delay between playing a sound and the microphone hearing it. Measure it once so rhythm exercises can tell whether <em>you</em> were early or late. Use the speaker (no headphones), in a quiet room; 10 clicks will play.</p>
      <p className="small">Current: <strong>{lat == null ? 'not measured' : `{lat} ms`.replace('{lat}', String(lat))}</strong></p>
      <div className="row wrap">
        <button className="btn small" disabled={busy} onClick={() => void run()} data-testid="latency-run">{busy ? `Listening… ${Math.round(pct * 100)}%` : lat == null ? 'Measure delay' : 'Measure again'}</button>
        {lat != null && <button className="btn ghost small" onClick={() => { store.updateSettings({ latencyMs: null }); setMsg('Delay cleared.'); }}>Clear</button>}
      </div>
      {msg && <p className="small" role="status" data-testid="latency-msg">{msg}</p>}
    </section>
  );
}
function SyncCard() {
  const set = useAppState().settings;
  const [entry, setEntry] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async () => { setBusy(true); setMsg('Syncing…'); setMsg((await applySync()).message); setBusy(false); };
  const useKey = (k: string) => {
    if (!validKey(k)) { setMsg('That does not look like a Vocalis sync key (30 letters and digits, dashes optional).'); return; }
    const pretty = normaliseKey(k).match(/.{1,5}/g)!.join('-');
    store.updateSettings({ syncKey: pretty }); setEntry(''); void run();
  };
  return (
    <section className="card" data-testid="sync-card-settings">
      <h2>Sync between devices</h2>
      <p className="small muted">Keep the same progress on your phone and computer. No account or password: a private <strong>sync key</strong> encrypts your progress on this device before it is uploaded, so the server stores only data it cannot read. Use the same key on each device. Sync uses your hosted Vocalis server (Settings → Coach server) with <code>VOCALIS_SYNC_DIR</code> set. Settings stay per device. Never share the key — anyone with it can read your progress.</p>
      {!set.syncKey ? (
        <div className="row wrap">
          <button className="btn small primary" onClick={() => useKey(newSyncKey())} data-testid="sync-new">Create a sync key</button>
          <input value={entry} onChange={(e) => setEntry(e.target.value)} placeholder="or paste the key from your other device" autoComplete="off" data-testid="sync-entry" />
          <button className="btn small" onClick={() => useKey(entry)} disabled={!entry.trim()} data-testid="sync-use">Use this key</button>
        </div>
      ) : (
        <>
          <p className="small">Your key: <code data-testid="sync-key">{show ? set.syncKey : set.syncKey.replace(/[A-Z0-9]/g, '•')}</code>{' '}
            <button className="btn ghost small" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
            <button className="btn ghost small" onClick={() => void navigator.clipboard?.writeText(set.syncKey!).then(() => setMsg('Key copied. Paste it on your other device.'), () => setMsg('Copy failed — use Show and write it down.'))}>Copy</button></p>
          <div className="row wrap">
            <button className="btn small primary" disabled={busy} onClick={() => void run()} data-testid="sync-now">{busy ? 'Syncing…' : 'Sync now'}</button>
            <label className="checkline inline"><input type="checkbox" checked={set.autoSync} onChange={(e) => store.updateSettings({ autoSync: e.target.checked })} /><span>Sync automatically</span></label>
            <button className="btn ghost small" onClick={() => { if (window.confirm('Stop syncing on this device? Your progress stays here; the key is removed from this device only.')) { store.updateSettings({ syncKey: null, lastSyncAt: null }); setMsg('This device no longer syncs.'); } }}>Stop syncing here</button>
          </div>
          <p className="small muted">{set.lastSyncAt ? `Last synced ${new Date(set.lastSyncAt).toLocaleString()}`  : 'Not synced yet.'}</p>
        </>
      )}
      {msg && <p className="small" role="status" data-testid="sync-msg">{msg}</p>}
    </section>
  );
}
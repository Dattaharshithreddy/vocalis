/**
 * Riyaz room: the daily-practice tools a teacher would have on the table —
 * tanpura drone, live swara tuner, tala keeper and a guided warm-up.
 */
import { useEffect, useRef, useState } from 'react';
import { MicError, MicSession } from '../audio/mic';
import { midiToHz, noteName, SWARA_NAMES } from '../audio/notes';
import { getAudioContext, playClick } from '../audio/synth';
import { ADI_TALA, FIRST_STRING, RUPAKA_TALA, Tanpura, TEENTAAL, type FirstString } from '../audio/tanpura';
import { hzToMidi } from '../audio/notes';
import { Explain } from '../components/Explain';
import { tonicNote } from '../core/exercises';
import { newId, store, useAppState } from '../core/store';
import { compareContours, toContour, type GamakaComparison } from '../core/contour';
import type { Frame } from '../audio/track';

export function Riyaz() {
  return (
    <div className="page">
      <header className="page-head">
        <h1>Riyaz room</h1>
        <p className="muted">Your daily practice tools: tanpura, live swara tuner, tala keeper and a guided warm-up.</p>
        <Explain k="riyaz.intro" />
      </header>
      <div className="grid two riyaz-grid">
        <TanpuraCard />
        <TunerCard />
        <TalaCard />
        <WarmupCard />
      </div>
      <GamakaCard />
    </div>
  );
}

// ───────────────────────────────────────────────────────── Tanpura
let shared: Tanpura | null = null; // one drone for the whole app, so it keeps playing while you move to Tuner etc.

function TanpuraCard() {
  const s = useAppState();
  const sa = tonicNote(s.profile) ?? 57;
  const t = s.settings.tanpura;
  const [on, setOn] = useState(!!shared?.running);
  const opts = { saMidi: sa, first: t.first, cycleSec: t.cycleSec, volume: t.volume, fineCents: t.fineCents };
  useEffect(() => { shared?.update(opts); }); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<typeof t>) => store.updateSettings({ tanpura: { ...t, ...p } });
  const toggle = async () => {
    if (shared?.running) { shared.stop(); setOn(false); return; }
    shared = new Tanpura(opts);
    await shared.start();
    setOn(true);
  };
  return (
    <section className="card" data-testid="tanpura">
      <p className="eyebrow">Tanpura · shruti drone</p>
      <div className="row wrap">
        <button className={`btn ${on ? '' : 'primary'}`} onClick={() => void toggle()} data-testid="tanpura-toggle">{on ? '■ Stop tanpura' : '▶ Start tanpura'}</button>
        <span className="pill">Sa = {noteName(sa)} ({Math.round(midiToHz(sa + t.fineCents / 100))} Hz)</span>
      </div>
      <div className="field"><span>Your Sa</span>
        <div className="row level-ctl">
          <button className="btn small" onClick={() => store.updateProfile({ tonicMidi: sa - 1 })} aria-label="Lower Sa">−</button>
          <span className="pill">{noteName(sa)}</span>
          <button className="btn small" onClick={() => store.updateProfile({ tonicMidi: sa + 1 })} aria-label="Raise Sa">+</button>
          <label className="row small">Fine <input type="range" min={-50} max={50} value={t.fineCents} onChange={(e) => set({ fineCents: Number(e.target.value) })} aria-label="Fine tune in cents" /> {t.fineCents > 0 ? '+' : ''}{t.fineCents}¢</label>
        </div></div>
      <div className="field"><span>First string</span>
        <div className="chips">{(Object.keys(FIRST_STRING) as FirstString[]).map((k) => (
          <button key={k} className={`chip selectable ${t.first === k ? 'on' : ''}`} onClick={() => set({ first: k })}>{FIRST_STRING[k].label}</button>))}</div></div>
      <div className="row wrap">
        <label className="row small">Speed <input type="range" min={2.4} max={6} step={0.2} value={t.cycleSec} onChange={(e) => set({ cycleSec: Number(e.target.value) })} aria-label="Cycle length" /> {t.cycleSec.toFixed(1)} s / cycle</label>
        <label className="row small">Volume <input type="range" min={0.05} max={1} step={0.05} value={t.volume} onChange={(e) => set({ volume: Number(e.target.value) })} aria-label="Volume" /></label>
      </div>
      <p className="small muted">Sing “Sa” and let it melt into the drone; any beating or roughness means you are slightly off. With speakers, the microphone also hears the tanpura — use headphones when you record or use the tuner.</p>
      <Explain k="riyaz.tanpura" />
    </section>
  );
}

// ───────────────────────────────────────────────────────── Live swara tuner
function TunerCard() {
  const s = useAppState();
  const sa = tonicNote(s.profile) ?? 57;
  const fine = s.settings.tanpura.fineCents / 100;
  const [run, setRun] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [read, setRead] = useState<{ midi: number; clarity: number } | null>(null);
  const mic = useRef<MicSession | null>(null);
  const raf = useRef(0);
  const hist = useRef<number[]>([]);

  useEffect(() => () => { cancelAnimationFrame(raf.current); mic.current?.close(); }, []);

  const start = async () => {
    setErr(null);
    try {
      mic.current = await MicSession.open();
      setRun(true);
      const t0 = performance.now();
      const loop = () => {
        const f = mic.current!.readFrame((performance.now() - t0) / 1000);
        if (f.hz && f.clarity > 0.85) {
          hist.current = [...hist.current.slice(-4), hzToMidi(f.hz)];
          const m = [...hist.current].sort((a, b) => a - b)[hist.current.length >> 1];
          setRead({ midi: m, clarity: f.clarity });
        } else setRead(null);
        raf.current = requestAnimationFrame(loop);
      };
      loop();
    } catch (e) { setErr(e instanceof MicError ? e.message : 'Could not start the microphone.'); }
  };
  const stop = () => { cancelAnimationFrame(raf.current); mic.current?.close(); mic.current = null; setRun(false); setRead(null); };

  const rel = read ? read.midi - (sa + fine) : null;
  const deg = rel == null ? null : Math.round(rel);
  const cents = rel == null || deg == null ? 0 : Math.round((rel - deg) * 100);
  const name = deg == null ? '—' : SWARA_NAMES[((deg % 12) + 12) % 12] + (deg >= 12 ? '′' : deg < 0 ? '.' : '');
  const ok = Math.abs(cents) <= 15;
  return (
    <section className="card" data-testid="tuner">
      <p className="eyebrow">Live swara tuner</p>
      <div className="tuner">
        <div className={`tuner-name ${read ? (ok ? 'ok-text' : 'warn-text') : 'muted'}`} data-testid="tuner-swara">{name}</div>
        <div className="tuner-meter" aria-hidden><div className="tuner-zone" /><div className="tuner-needle" style={{ left: `${50 + Math.max(-50, Math.min(50, cents))}%`, opacity: read ? 1 : 0.2 }} /></div>
        <div className="small muted">{read ? `${cents > 0 ? '+' : ''}${cents} cents · ${noteName(read.midi)}` : run ? 'Sing a steady “aa”…' : 'Shows which swara you are singing, relative to your Sa.'}</div>
      </div>
      <div className="row wrap">
        {!run ? <button className="btn primary" onClick={() => void start()} data-testid="tuner-start">🎤 Start tuner</button> : <button className="btn" onClick={stop}>Stop</button>}
      </div>
      {err && <p className="banner bad small" role="alert">{err}</p>}
      <p className="small muted">Green = within ±15 cents of a swara (equal temperament from your Sa). Live and approximate; Practice exercises give the measured scores.</p>
    </section>
  );
}

// ───────────────────────────────────────────────────────── Tala keeper
const TALAS = { adi: { name: 'Adi tala (8)', beats: ADI_TALA }, rupaka: { name: 'Rupaka tala (6)', beats: RUPAKA_TALA }, teentaal: { name: 'Teentaal (16)', beats: TEENTAAL } } as const;
type TalaId = keyof typeof TALAS;

function TalaCard() {
  const [tala, setTala] = useState<TalaId>('adi');
  const [bpm, setBpm] = useState(60);
  const [beat, setBeat] = useState(-1);
  const [sound, setSound] = useState(true);
  const timer = useRef<number | null>(null);
  const stop = () => { if (timer.current) window.clearInterval(timer.current); timer.current = null; setBeat(-1); };
  useEffect(() => stop, []);
  const start = async () => {
    stop();
    const ac = await getAudioContext();
    let i = 0;
    const tick = () => {
      const b = TALAS[tala].beats[i % TALAS[tala].beats.length];
      setBeat(i % TALAS[tala].beats.length);
      if (sound) playClick(ac, ac.currentTime + 0.01, b.action === 'clap' && i % TALAS[tala].beats.length === 0);
      i++;
    };
    tick();
    timer.current = window.setInterval(tick, 60000 / bpm);
  };
  const beats = TALAS[tala].beats;
  return (
    <section className="card" data-testid="tala">
      <p className="eyebrow">Tala keeper</p>
      <div className="chips">{(Object.keys(TALAS) as TalaId[]).map((k) => <button key={k} className={`chip selectable ${tala === k ? 'on' : ''}`} onClick={() => { stop(); setTala(k); }}>{TALAS[k].name}</button>)}</div>
      <div className="tala-row" aria-label="Beats">
        {beats.map((b, i) => <span key={i} className={`tala-beat ${b.action} ${i === beat ? 'now' : ''}`} title={b.label}>{b.action === 'clap' ? '👏' : b.action === 'wave' ? '👋' : '☝'}<small>{i + 1}</small></span>)}
      </div>
      <p className="small" data-testid="tala-now">{beat >= 0 ? `${beat + 1}: ${beats[beat].label}` : 'Press start and clap along.'}</p>
      <div className="row wrap">
        {timer.current ? <button className="btn" onClick={stop}>■ Stop</button> : <button className="btn primary" onClick={() => void start()} data-testid="tala-start">▶ Start</button>}
        <label className="row small">Tempo <input type="range" min={40} max={140} value={bpm} onChange={(e) => { setBpm(Number(e.target.value)); stop(); }} aria-label="Tempo" /> {bpm} bpm</label>
        <label className="checkline inline"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /><span>Click</span></label>
      </div>
      <Explain k="riyaz.tala" />
    </section>
  );
}

// ───────────────────────────────────────────────────────── Guided warm-up
const WARMUP: { title: string; sec: number; how: string }[] = [
  { title: 'Posture', sec: 30, how: 'Stand or sit tall, feet hip-width apart, knees soft, shoulders down, jaw loose. Roll the shoulders gently a few times.' },
  { title: 'Low, quiet breath', sec: 45, how: 'Breathe in through the nose for 4 counts, letting belly and lower ribs widen (shoulders still). Breathe out on a long, even “sss” for 8 counts. Repeat.' },
  { title: 'Lip trills or straw', sec: 60, how: 'Lip trill (“brrr”) or hum through a drinking straw, sliding gently up and down like a siren. Keep it soft and easy. These semi-occluded exercises are widely used to ease the voice into singing.' },
  { title: 'Humming on 5 notes', sec: 45, how: 'With lips closed, hum Sa Ri Ga Ma Pa Ma Ga Ri Sa (or do-re-mi-fa-so-fa-mi-re-do) slowly with the tanpura. Feel the buzz around lips and nose.' },
  { title: 'Vowel slides', sec: 45, how: 'On one comfortable note sing “ee – eh – aa – oh – oo” smoothly without changing pitch. Keep the jaw relaxed.' },
  { title: 'Gentle sirens', sec: 30, how: 'On “oo”, slide from low to high and back, quietly. Never push at the top; stop where it stays easy.' },
];

function WarmupCard() {
  const [i, setI] = useState(-1);
  const [left, setLeft] = useState(0);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); }, []);
  const go = (k: number) => {
    if (timer.current) window.clearInterval(timer.current);
    if (k >= WARMUP.length) { setI(WARMUP.length); timer.current = null; return; }
    setI(k); setLeft(WARMUP[k].sec);
    timer.current = window.setInterval(() => setLeft((x) => { if (x <= 1) { go(k + 1); return 0; } return x - 1; }), 1000);
  };
  const total = WARMUP.reduce((a, w) => a + w.sec, 0);
  return (
    <section className="card" data-testid="warmup">
      <p className="eyebrow">Guided warm-up · about {Math.round(total / 60)} minutes</p>
      {i < 0 && <><p>A gentle routine to do before every practice. Start the tanpura first if you like.</p><button className="btn primary" onClick={() => go(0)} data-testid="warmup-start">▶ Start warm-up</button></>}
      {i >= 0 && i < WARMUP.length && (
        <div>
          <p className="small muted">Step {i + 1} of {WARMUP.length}</p>
          <h3>{WARMUP[i].title} <span className="pill">{left}s</span></h3>
          <p>{WARMUP[i].how}</p>
          <Explain k={`warmup.${i}`} />
          <div className="bar"><div className="bar-fill" style={{ width: `${100 * (1 - left / WARMUP[i].sec)}%` }} /></div>
          <div className="row"><button className="btn small" onClick={() => go(i + 1)}>Next →</button><button className="btn ghost small" onClick={() => { if (timer.current) window.clearInterval(timer.current); setI(-1); }}>Stop</button></div>
        </div>
      )}
      {i >= WARMUP.length && <><p className="ok-text">Warm-up done. Your voice is ready — go to Practice or Songs.</p><button className="btn" onClick={() => setI(-1)}>Again</button></>}
      <p className="small muted">Stop if anything hurts or feels strained.</p>
    </section>
  );
}

// ───────────────────────────────────────────────────────── Gamaka check (compare with your teacher)
/** Record up to maxSec seconds from the microphone (pitch frames only; no audio is kept). */
function useFrameRecorder(maxSec = 15) {
  const [rec, setRec] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const stopRef = useRef<() => void>(() => undefined);
  const start = async (done: (frames: Frame[]) => void) => {
    setErr(null);
    let mic: MicSession;
    try { mic = await MicSession.open(); } catch (e) { setErr(e instanceof MicError ? e.message : 'Could not start the microphone.'); return; }
    const frames: Frame[] = [];
    const t0 = performance.now();
    let raf = 0, stopped = false;
    const stop = () => { if (stopped) return; stopped = true; cancelAnimationFrame(raf); mic.close(); setRec(false); done(frames); };
    stopRef.current = stop;
    setRec(true);
    const loop = () => { const t = (performance.now() - t0) / 1000; frames.push(mic.readFrame(t)); if (t >= maxSec) stop(); else raf = requestAnimationFrame(loop); };
    loop();
  };
  return { rec, err, start, stop: () => stopRef.current() };
}

function GamakaCard() {
  const s = useAppState();
  const sa = tonicNote(s.profile) ?? 57;
  const refs = s.gamakaRefs;
  const [selId, setSelId] = useState<string | null>(refs[refs.length - 1]?.id ?? null);
  const sel = refs.find((r) => r.id === selId) ?? null;
  const [name, setName] = useState('');
  const [result, setResult] = useState<GamakaComparison | null | 'none'>(null);
  const teacherRec = useFrameRecorder(15);
  const learnerRec = useFrameRecorder(20);
  const saveTeacher = (frames: Frame[]) => {
    const c = toContour(frames, sa);
    if (c.cents.filter(Number.isFinite).length < 10) { setResult('none'); return; }
    const g = { id: newId(), name: name.trim() || `Phrase ${refs.length + 1}`, saMidi: sa, rate: c.rate, cents: c.cents, createdAt: Date.now() };
    store.set({ gamakaRefs: [...store.get().gamakaRefs, g].slice(-40) });
    setSelId(g.id); setName(''); setResult(null);
  };
  const compare = (frames: Frame[]) => {
    if (!sel) return;
    const c = toContour(frames, sel.saMidi);
    setResult(compareContours({ rate: sel.rate, cents: sel.cents }, c) ?? 'none');
  };
  return (
    <section className="card" data-testid="gamaka-card">
      <p className="eyebrow">Gamaka check · compare with your teacher</p>
      <p className="small muted">Ask your teacher (or play their recording) to sing one short phrase into the microphone — for example a Kalyani or Todi phrase with its gamakas. Then sing it yourself. Vocalis compares the <em>shape</em> of the two pitch lines (oscillations, slides, resting notes), even if you sing a little faster or slower. Only pitch numbers are saved, never audio. This judges how close you are to your teacher’s rendition; it does not contain rules for every raga.</p>
      <div className="grid two">
        <div>
          <p className="small"><strong>1. Teacher’s phrase</strong> (Sa = {noteName(sa)})</p>
          <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kalyani: N D P M G" maxLength={80} data-testid="gamaka-name" /></label>
          {!teacherRec.rec
            ? <button className="btn small" onClick={() => void teacherRec.start(saveTeacher)} disabled={learnerRec.rec} data-testid="gamaka-rec-teacher">🎤 Record teacher’s phrase</button>
            : <button className="btn small primary" onClick={teacherRec.stop}>■ Stop</button>}
          {refs.length > 0 && (
            <label className="field"><span>Phrase to practise</span>
              <select value={selId ?? ''} onChange={(e) => { setSelId(e.target.value); setResult(null); }} data-testid="gamaka-select">
                {refs.map((r) => <option key={r.id} value={r.id}>{r.name} ({(r.cents.length / r.rate).toFixed(1)} s)</option>)}
              </select></label>
          )}
          {sel && <button className="btn ghost small" onClick={() => { store.set({ gamakaRefs: refs.filter((r) => r.id !== sel.id), tombstones: [...s.tombstones, sel.id] }); setSelId(null); setResult(null); }}>Delete phrase</button>}
        </div>
        <div>
          <p className="small"><strong>2. Your try</strong></p>
          {!learnerRec.rec
            ? <button className="btn small primary" onClick={() => void learnerRec.start(compare)} disabled={!sel || teacherRec.rec} data-testid="gamaka-rec-me">🎤 Sing it</button>
            : <button className="btn small primary" onClick={learnerRec.stop}>■ Stop and compare</button>}
          {result === 'none' && <p className="small warn-text">Not enough clear singing was heard. Sing a little louder and closer to the microphone.</p>}
          {result && result !== 'none' && (
            <div data-testid="gamaka-result">
              <p><strong>Shape match: {result.score}/100</strong> <span className="small muted">(average distance {Math.round(result.meanCents)} cents{result.octaveShift ? `, compared ${Math.abs(result.octaveShift)} octave ${result.octaveShift < 0 ? 'lower' : 'higher'}` : ''})</span></p>
              <ContourChart pairs={result.path} />
              {result.issues.length ? <ul className="plain small">{result.issues.map((i, k) => <li key={k}>At {i.atSec.toFixed(1)} s: {i.text}</li>)}</ul> : <p className="small ok-text">No clear differences in movement — the shape follows your teacher’s.</p>}
            </div>
          )}
        </div>
      </div>
      {(teacherRec.err || learnerRec.err) && <p className="banner bad small" role="alert">{teacherRec.err ?? learnerRec.err}</p>}
      <Explain k="riyaz.gamaka" />
    </section>
  );
}

function ContourChart({ pairs }: { pairs: [number, number][] }) {
  if (!pairs.length) return null;
  const all = pairs.flat().filter(Number.isFinite);
  const lo = Math.min(...all) - 50, hi = Math.max(...all) + 50, W = 320, H = 120;
  const y = (c: number) => H - ((c - lo) / (hi - lo)) * H;
  const line = (k: 0 | 1) => pairs.map((p, i) => `${(i / Math.max(1, pairs.length - 1)) * W},${y(p[k])}`).join(' ');
  return (
    <svg className="contour-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Your pitch line compared with your teacher's, aligned in time">
      <polyline points={line(0)} className="ct-teacher" />
      <polyline points={line(1)} className="ct-you" />
    </svg>
  );
}
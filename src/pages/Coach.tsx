import { api } from '../core/platform';
import { Capacitor } from '@capacitor/core';
import { useEffect, useRef, useState } from 'react';
import { localCoach, mentionsHealthConcern, type CoachReply } from '../core/coachLocal';
import { coachContext } from '../core/stats';
import { store, useAppState } from '../core/store';
import { SKILLS } from '../core/types';

const QUICK = ['What should I practice today?', 'Why am I singing off-key?', 'Explain my last take', 'How can I match a note?', 'Why does my voice crack?', 'How should I warm up?', 'How do I sing more smoothly?', 'How are scores calculated?'];

const isNative = Capacitor.isNativePlatform();

interface AiStatus { available: boolean; model: string | null; detail: string }

/** Ask the server-side AI provider; resolves null when it is not configured or fails, so the caller can fall back. */
async function askAi(question: string, history: { role: 'user' | 'coach'; text: string }[], context: unknown): Promise<CoachReply | { error: string }> {
  try {
    const res = await api('/api/coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, history, context }) });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || typeof body.answer !== 'string') return { error: body?.error ?? `The AI coach is unavailable (${res.status}).` };
    const skill = SKILLS.some((k) => k.id === body.suggestedSkill) ? body.suggestedSkill : null;
    return { answer: body.answer.slice(0, 4000), suggestedSkill: skill, safety: !!body.safety, source: String(body.source ?? 'AI coach') };
  } catch {
    return { error: 'The coaching server could not be reached.' };
  }
}

export function Coach() {
  const s = useAppState();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState<AiStatus | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const share = s.settings.shareHistoryWithCoach;

  useEffect(() => {
    let alive = true;
    api('/api/health').then((r) => r.json()).then((b) => { if (alive) setAi(b.ai ?? { available: false, model: null, detail: 'offline' }); })
      .catch(() => { if (alive) setAi({ available: false, model: null, detail: 'The coaching server is not running.' }); });
    return () => { alive = false; };
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [s.chat.length, busy]);

  const send = async (text: string) => {
    const q = text.trim().slice(0, 2000);
    if (!q || busy) return;
    setInput('');
    const history = store.get().chat.slice(-8).map((m) => ({ role: m.role, text: m.text }));
    store.addChat({ role: 'user', text: q, ts: Date.now() });
    setBusy(true);
    let reply: CoachReply;
    const state = store.get();
    if (mentionsHealthConcern(q)) {
      // Health concerns always get the fixed safety guidance, never a generated answer.
      reply = localCoach(q, state, share);
    } else if (ai?.available) {
      const r = await askAi(q, history, share ? coachContext(state) : null);
      if ('error' in r) { const local = localCoach(q, state, share); reply = { ...local, source: `Built-in coach (AI unavailable: ${r.error})` }; }
      else reply = r;
    } else reply = localCoach(q, state, share);
    store.addChat({ role: 'coach', text: reply.answer, ts: Date.now(), source: reply.source + (reply.suggestedSkill ? ` · suggests: ${SKILLS.find((k) => k.id === reply.suggestedSkill)!.name}` : '') });
    setBusy(false);
  };

  return (
    <div className="page coach-page">
      <header className="page-head">
        <h1>AI Coach</h1>
        <p className="muted">
          {ai == null ? 'Checking the coaching server…'
            : ai.available ? `Connected to ${ai.model}. It reasons over a text summary of your measurements — it never hears audio.`
            : isNative
              ? 'Using the built-in coach, which answers from rules and your stored measurements on this phone. (The Claude-powered coach needs the Vocalis server and is available in the web version.)'
              : `Using the built-in coach, which answers from rules and your stored measurements. (${ai.detail})`}
        </p>
      </header>

      <div className={`banner ${share ? 'ok' : 'info'} consent`}>
        <label className="checkline">
          <input type="checkbox" checked={share} onChange={(e) => store.updateSettings({ shareHistoryWithCoach: e.target.checked })} data-testid="share-history" />
          <span><strong>Let the coach use my practice history.</strong> {ai?.available
            ? 'When on, a summary of your scores and recent takes (numbers and text only, no audio, no name) is sent to the AI provider with each question.'
            : 'When on, the built-in coach reads your stored results on this device. Nothing leaves your browser.'}</span>
        </label>
      </div>

      <section className="card chat">
        <div className="chat-log" aria-live="polite">
          {s.chat.length === 0 && <p className="muted empty">Ask anything about your singing practice. Try one of the questions below.</p>}
          {s.chat.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              <div className="bubble">{m.text.split('\n').map((line, j) => <p key={j}>{line}</p>)}</div>
              {m.source && <span className="small muted">{m.source}</span>}
            </div>
          ))}
          {busy && <div className="msg coach"><div className="bubble muted">Thinking…</div></div>}
          <div ref={endRef} />
        </div>
        <div className="chips quick">{QUICK.map((q) => <button key={q} className="chip selectable" disabled={busy} onClick={() => void send(q)}>{q}</button>)}</div>
        <form className="chat-form" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000} placeholder="Ask your coach…" aria-label="Message to your coach" data-testid="coach-input" />
          <button className="btn primary" disabled={busy || !input.trim()} data-testid="coach-send">Send</button>
        </form>
        {s.chat.length > 0 && <button className="btn ghost small" onClick={() => store.set({ chat: [] })}>Clear conversation</button>}
      </section>
      <p className="small muted">The coach explains and plans; all measuring is done by deterministic audio analysis in your browser. It cannot assess vocal health. If singing hurts or your voice stays hoarse, stop and see a doctor or a qualified voice specialist.</p>
    </div>
  );
}

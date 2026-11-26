/**
 * Song Learning Studio: learn a song from a YouTube link, one section at a time.
 * URL → embedded video → choose a phrase → listen → practise → analyse → coaching → retry → next phrase.
 */
import { api } from '../core/platform';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getAudioContext, playSequence, stopAllAudio } from '../audio/synth';
import { ExerciseRunner } from '../components/ExerciseRunner';
import { Explain } from '../components/Explain';
import { fetchOEmbed, PS, useYouTube } from '../components/useYouTube';
import {
  EVIDENCE_LABEL, hasTelugu, midiReference, nextRecommendation, notesReference, referenceNotes, sectionAttempts, sectionSpec,
  SONG_QUESTIONS, draftReference, songCoachContext, songTeacher, sungReference, swaraReference, transliterateTelugu, type Lang, type TeacherBlock,
} from '../core/songStudio';
import { newId, store, useAppState } from '../core/store';
import type { ReferenceSource, YtSection, YtSong } from '../core/types';
import { explainPlayerError, formatTime, parseTimestamp, validateSection, watchUrl } from '../core/youtube';

export function SongStudio({ songId }: { songId: string }) {
  const s = useAppState();
  const song = s.ytSongs.find((x) => x.id === songId);
  if (!song) {
    return <div className="page"><div className="card empty-state"><h2>Song not found</h2><p className="muted">It may have been deleted.</p><a className="btn primary" href="#/songs">Back to Songs</a></div></div>;
  }
  return <Studio key={song.id} song={song} />;
}

const FLOW = ['Song', 'Video', 'Phrase', 'Listen', 'Practise', 'Analyse', 'Coaching', 'Next phrase'];

function Studio({ song }: { song: YtSong }) {
  const s = useAppState();
  const frame = useRef<HTMLDivElement>(null);
  const yt = useYouTube(frame, song.videoId);
  const ps = yt.state;
  const [selId, setSelId] = useState<string | null>(song.sections[0]?.id ?? null);
  const sel = song.sections.find((c) => c.id === selId) ?? null;
  const [tab, setTab] = useState<'practice' | 'reference' | 'words' | 'coach'>('practice');
  const [listened, setListened] = useState(false);

  // Fill in metadata from YouTube's oEmbed endpoint the first time a song is opened.
  useEffect(() => {
    if (song.titleFromYouTube || song.embeddable !== 'unknown') return;
    let alive = true;
    void fetchOEmbed(song.videoId).then((m) => {
      if (!alive) return;
      if (m.ok) store.updateYtSong(song.id, { title: song.title && song.title !== song.videoId ? song.title : m.title, author: m.author, titleFromYouTube: !song.title || song.title === song.videoId, embeddable: 'yes' });
      else if (m.reason === 'not-embeddable') store.updateYtSong(song.id, { embeddable: 'no' });
    });
    return () => { alive = false; };
  }, [song.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (ps.status === 'ready' && song.embeddable === 'unknown') store.updateYtSong(song.id, { embeddable: 'yes' }); }, [ps.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ps.errorCode === 101 || ps.errorCode === 150) store.updateYtSong(song.id, { embeddable: 'no' }); }, [ps.errorCode, song.id]);
  useEffect(() => () => { stopAllAudio(); }, []);

  const attempts = sel ? sectionAttempts(s, song.id, sel.id) : [];
  const stepIdx = !sel ? 2 : !listened && !attempts.length ? 3 : !attempts.length ? 4 : 6;
  const problem = ps.status === 'error' ? (ps.errorCode != null ? explainPlayerError(ps.errorCode) : { title: 'The YouTube player did not load', detail: ps.loadError ?? '', canOpenOnYouTube: true }) : null;

  // The step chips are shortcuts: each one scrolls to (and if needed opens) the part of the page for that step.
  const topRef = useRef<HTMLElement>(null), editorRef = useRef<HTMLDivElement>(null), workRef = useRef<HTMLElement>(null);
  const [stepMsg, setStepMsg] = useState<string | null>(null);
  const show = (r: React.RefObject<HTMLElement | null>) => requestAnimationFrame(() => r.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const goStep = (i: number) => {
    setStepMsg(null);
    if (i <= 1) return show(i === 0 ? topRef : (frame as React.RefObject<HTMLElement | null>));
    if (i === 7) { setSelId(null); setStepMsg('Mark the next line: set its start and end, then “Save section”.'); return show(editorRef); }
    if (!sel) { setStepMsg(`Step ${i + 1} opens after you save a phrase. Do step 3 first: play the video, tap “Set start = now” and “Set end = now”, then “Save section”.`); return show(editorRef); }
    if (i === 2 || i === 3) return show(editorRef);
    setTab(i === 6 ? 'coach' : 'practice');
    show(workRef);
  };
  const HINT = [
    '', '',
    'Step 3: play the video. When a line starts, tap “Set start = now”; when it ends, tap “Set end = now”. Then tap “Save section”.',
    'Step 4: tap “▶ Play section” to hear the line (it repeats), then tap step 5.',
    'Step 5: in Practise below, tap Record and sing the line.',
    '', 'Your result is in Practise below. Ask the Teacher (step 7), sing again, or move to the next phrase (step 8).',
  ];

  return (
    <div className="page">
      <a className="link" href="#/songs">← Songs</a>
      <header className="song-head" ref={topRef}>
        <div className="grow">
          <p className="eyebrow">Song Learning Studio</p>
          <EditableTitle song={song} />
          <p className="small muted">
            {song.author ? `${song.author} · ` : ''}{song.titleFromYouTube ? 'Title from YouTube' : 'Title typed by you'} ·{' '}
            <a className="link" href={watchUrl(song.videoId)} target="_blank" rel="noopener noreferrer">Watch on YouTube ↗</a>
          </p>
        </div>
        <button className="btn ghost small" onClick={() => { if (window.confirm(`Remove “${song.title}” and its sections from Vocalis? Your recorded scores stay in Progress.`)) { store.removeYtSong(song.id); window.location.hash = '#/songs'; } }}>Remove song</button>
      </header>

      <ol className="flow" aria-label="Learning steps">
        {FLOW.map((f, i) => (
          <li key={f} className={i < stepIdx ? 'done' : i === stepIdx ? 'now' : ''}>
            <button type="button" onClick={() => goStep(i)} aria-current={i === stepIdx ? 'step' : undefined} data-testid={`flow-${i + 1}`}>{f}</button>
          </li>
        ))}
      </ol>
      <p className="small muted flow-hint" role="status" data-testid="flow-hint">{stepMsg ?? HINT[stepIdx]}</p>
      <Explain k={stepMsg?.startsWith('Step') ? 'studio.needPhrase' : stepMsg ? 'studio.step3' : ({ 2: 'studio.step3', 3: 'studio.step4', 4: 'studio.step5', 6: 'studio.step7' } as Record<number, string>)[stepIdx]} />
      <Explain k="studio.how" />

      <div className="studio song-studio">
        <section className="card studio-main">
          <div className="yt-wrap">
            <div className="yt-frame" ref={frame} data-testid="yt-frame" />
            {ps.status === 'loading' && <div className="yt-overlay"><span className="spinner" /> Loading the YouTube player…</div>}
            {problem && (
              <div className="yt-overlay error" role="alert" data-testid="yt-error">
                <strong>{problem.title}</strong>
                <span className="small">{problem.detail}</span>
                {problem.canOpenOnYouTube && <a className="btn small" href={watchUrl(song.videoId)} target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>}
              </div>
            )}
          </div>
          <PlayerBar yt={yt} />
          {problem && <p className="small muted">You can still use this song: play it elsewhere, type the section times below, add the melody as swaras or notes, and practise.</p>}
          <div ref={editorRef} className="scroll-target" />
          <SectionEditor song={song} sel={sel} onSelect={setSelId} yt={yt} onListened={() => setListened(true)} />
        </section>

        <aside className="studio-side">
          <section className="card">
            <p className="eyebrow">Sections</p>
            {!song.sections.length && <p className="small muted">No sections yet. Play the video, mark the start and end of one line, and save it.</p>}
            <ul className="section-list">
              {song.sections.map((c) => {
                const at = sectionAttempts(s, song.id, c.id);
                const best = at.filter((a) => a.analysis.reliable && a.kind === 'melody').reduce((m, a) => Math.max(m, a.analysis.scores.overall), -1);
                return (
                  <li key={c.id}>
                    <button className={`section-item ${c.id === selId ? 'on' : ''}`} onClick={() => setSelId(c.id)} data-testid={`section-${c.label}`}>
                      <strong>{c.label}</strong>
                      <span className="small muted">{formatTime(c.start)}–{formatTime(c.end)} · {c.reference ? `ref: ${c.reference.source}` : 'no reference'}</span>
                      <span className="small muted">{at.length ? `${at.length} take${at.length > 1 ? 's' : ''}${best >= 0 ? ` · best ${best}` : ''}` : 'not practised'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>

      {sel && (
        <section className="card scroll-target" ref={workRef}>
          <div className="tabs inline" role="tablist">
            {([['practice', 'Practise'], ['reference', 'Reference melody'], ['words', 'Words & notes'], ['coach', 'Teacher (తెలుగు / English)']] as const).map(([id, name]) => (
              <button key={id} role="tab" aria-selected={tab === id} className={`tab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)} data-testid={`stab-${id}`}>{name}</button>
            ))}
          </div>
          {tab === 'practice' && <PracticePanel song={song} sec={sel} yt={yt} />}
          {tab === 'reference' && <ReferenceEditor key={sel.id} song={song} sec={sel} yt={yt} />}
          {tab === 'words' && <WordsPanel key={sel.id} song={song} sec={sel} />}
          {tab === 'coach' && <TeacherPanel song={song} sec={sel} />}
        </section>
      )}
      <p className="small muted">Videos play in YouTube’s official embedded player and remain subject to YouTube’s terms. Vocalis does not download, record or store any YouTube audio or video, and cannot hear it.</p>
    </div>
  );
}

function EditableTitle({ song }: { song: YtSong }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(song.title);
  if (!edit) return <h1 className="song-title">{song.title} <button className="btn ghost small" onClick={() => { setV(song.title); setEdit(true); }} aria-label="Rename song">✎</button></h1>;
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (v.trim()) store.updateYtSong(song.id, { title: v.trim().slice(0, 200), titleFromYouTube: false }); setEdit(false); }}>
      <input value={v} onChange={(e) => setV(e.target.value)} maxLength={200} aria-label="Song title" autoFocus />
      <button className="btn small primary">Save</button>
    </form>
  );
}

type YT = ReturnType<typeof useYouTube>;

function PlayerBar({ yt }: { yt: YT }) {
  const { state: ps, ctl } = yt;
  const ready = ps.status === 'ready';
  const playing = ps.playerState === PS.PLAYING || ps.playerState === PS.BUFFERING;
  return (
    <div className="player-bar">
      <button className="btn small" disabled={!ready} onClick={() => (playing ? ctl.pause() : ctl.play())} data-testid="yt-playpause">{playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" disabled={!ready} onClick={() => ctl.seek(ctl.currentTime() - 5)} aria-label="Back 5 seconds">−5s</button>
      <button className="btn small" disabled={!ready} onClick={() => ctl.seek(ctl.currentTime() + 5)} aria-label="Forward 5 seconds">+5s</button>
      <span className="time" data-testid="yt-time">{formatTime(ps.time)}{ps.duration ? ` / ${formatTime(ps.duration, false)}` : ''}</span>
      <label className="row small">Speed
        <select value={ps.rate} disabled={!ready} onChange={(e) => ctl.setRate(Number(e.target.value))} data-testid="yt-rate">
          {(ps.rates.length > 1 ? ps.rates : [1]).filter((r) => r >= 0.5 && r <= 1.25).map((r) => <option key={r} value={r}>{r}×</option>)}
        </select>
      </label>
    </div>
  );
}

function SectionEditor({ song, sel, onSelect, yt, onListened }: { song: YtSong; sel: YtSection | null; onSelect: (id: string) => void; yt: YT; onListened: () => void }) {
  const { state: ps, ctl } = yt;
  const ready = ps.status === 'ready';
  const [label, setLabel] = useState(sel?.label ?? '');
  const [start, setStart] = useState(sel ? formatTime(sel.start) : '');
  const [end, setEnd] = useState(sel ? formatTime(sel.end) : '');
  const [loop, setLoop] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setLabel(sel?.label ?? ''); setStart(sel ? formatTime(sel.start) : ''); setEnd(sel ? formatTime(sel.end) : ''); setMsg(null); }, [sel?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const st = parseTimestamp(start), en = parseTimestamp(end);
  const err = validateSection(st, en, ps.duration || null);
  const nudge = (which: 'start' | 'end', d: number) => {
    const cur = parseTimestamp(which === 'start' ? start : end) ?? 0;
    const v = formatTime(Math.max(0, cur + d));
    which === 'start' ? setStart(v) : setEnd(v);
  };
  const save = (asNew: boolean) => {
    if (err) { setMsg(err); return; }
    const base: YtSection = sel && !asNew ? sel : { id: newId(), label: '', start: 0, end: 0, reference: null, lyrics: '', notes: '', createdAt: Date.now() };
    const sec: YtSection = { ...base, label: label.trim().slice(0, 80) || `Line ${song.sections.length + (asNew || !sel ? 1 : 0)}`, start: st!, end: en! };
    store.upsertSection(song.id, sec);
    onSelect(sec.id);
    setMsg(asNew || !sel ? 'Section saved.' : 'Section updated.');
  };
  const looping = ps.playerState === PS.PLAYING;

  return (
    <div className="section-editor" data-testid="section-editor">
      <h3>{sel ? `Section: ${sel.label}` : 'Choose a phrase'}</h3>
      <div className="sec-grid">
        <label className="field"><span>Label</span><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Pallavi line 1" maxLength={80} data-testid="sec-label" /></label>
        <div className="field"><span>Start</span>
          <div className="row">
            <input value={start} onChange={(e) => setStart(e.target.value)} placeholder="0:42" inputMode="decimal" aria-label="Section start" data-testid="sec-start" />
            <button className="btn small" onClick={() => nudge('start', -0.5)} aria-label="Start 0.5 s earlier">−</button>
            <button className="btn small" onClick={() => nudge('start', 0.5)} aria-label="Start 0.5 s later">+</button>
          </div>
          <button className="btn small" disabled={!ready} onClick={() => setStart(formatTime(ctl.currentTime()))} data-testid="set-start">Set start = now</button>
        </div>
        <div className="field"><span>End</span>
          <div className="row">
            <input value={end} onChange={(e) => setEnd(e.target.value)} placeholder="0:50" inputMode="decimal" aria-label="Section end" data-testid="sec-end" />
            <button className="btn small" onClick={() => nudge('end', -0.5)} aria-label="End 0.5 s earlier">−</button>
            <button className="btn small" onClick={() => nudge('end', 0.5)} aria-label="End 0.5 s later">+</button>
          </div>
          <button className="btn small" disabled={!ready} onClick={() => setEnd(formatTime(ctl.currentTime()))} data-testid="set-end">Set end = now</button>
        </div>
      </div>
      {(start || end) && err && <p className="small warn-text" data-testid="sec-error">{err}</p>}
      <div className="row wrap">
        <button className="btn primary" disabled={!ready || !!err} onClick={() => { ctl.playSection({ start: st!, end: en! }, loop); onListened(); }} data-testid="play-section">▶ Play section</button>
        <label className="checkline inline"><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} data-testid="loop" /><span>Repeat</span></label>
        {looping && loop && <span className="pill" data-testid="loop-count">Repeats: {ps.loops}</span>}
        <button className="btn" onClick={() => save(false)} data-testid="save-section">{sel ? 'Update section' : 'Save section'}</button>
        {sel && <button className="btn ghost" onClick={() => save(true)} data-testid="save-new-section">Save as new</button>}
        {sel && <button className="btn ghost small" onClick={() => { if (window.confirm(`Delete section “${sel.label}”?`)) { store.removeSection(song.id, sel.id); } }}>Delete</button>}
      </div>
      {msg && <p className="small ok-text" role="status">{msg}</p>}
    </div>
  );
}

function PracticePanel({ song, sec, yt }: { song: YtSong; sec: YtSection; yt: YT }) {
  const s = useAppState();
  const [singAlong, setSingAlong] = useState(false);
  const [shift, setShift] = useState(0);
  const hasRef = !!sec.reference;
  const along = singAlong;
  const spec = useMemo(() => sectionSpec(song, sec, { singAlong: along, headphones: s.settings.headphones, shift }), [song, sec, along, s.settings.headphones, shift]);
  const attempts = sectionAttempts(s, song.id, sec.id);
  const rec = nextRecommendation(s, song, sec);
  const ready = yt.state.status === 'ready';
  const [draft, setDraft] = useState<ReturnType<typeof sungReference>>(null);

  return (
    <div className="practice-panel">
      <div className={`banner ${hasRef ? 'ok' : 'info'}`} data-testid="mode-banner">
        {hasRef
          ? <><strong>Reference comparison is on.</strong> Your singing is compared note by note with: {sec.reference!.provenance}.</>
          : <><strong>YouTube-guided practice.</strong> There is no reference melody for this section, so Vocalis measures your voice but does not compare it with the song. Add swaras, note names or a MIDI file in “Reference melody” to enable comparison.</>}
      </div>
      {hasRef && <SyncCard song={song} sec={sec} yt={yt} />}
      {(
        <div className="row wrap">
          <label className="checkline inline"><input type="radio" name="mode" checked={!singAlong} onChange={() => setSingAlong(false)} data-testid="mode-listen" /><span>Listen, then sing (no bleed)</span></label>
          <label className="checkline inline"><input type="radio" name="mode" checked={singAlong} onChange={() => setSingAlong(true)} disabled={!ready} data-testid="mode-along" /><span>{hasRef ? 'Sing along with the video (reference synced)' : 'Sing along with the video'}</span></label>
        </div>
      )}
      {along && !s.settings.headphones && <p className="banner bad small" data-testid="bleed-warning">Without headphones the microphone will also hear the video, and some measurements may be of the recording rather than you. Turn on “I am using headphones” in Settings, or use “Listen, then sing”.</p>}
      {hasRef && (
        <div className="row level-ctl">
          <span className="small muted">Key</span>
          <button className="btn small" onClick={() => setShift(shift - 1)} disabled={shift <= -7} aria-label="Lower the key">−</button>
          <span className="pill">{shift ? `${shift > 0 ? '+' : ''}${shift} semitones` : 'Original key'}</span>
          <button className="btn small" onClick={() => setShift(shift + 1)} disabled={shift >= 7} aria-label="Raise the key">+</button>
          <span className="small muted">Changes the reference only — YouTube cannot change the video’s key.</span>
        </div>
      )}
      <ExerciseRunner
        spec={spec}
        source={`song-yt:${song.id}`}
        onListen={ready ? () => yt.ctl.playSection(sec, false) : undefined}
        listenLabel="Play section"
        onRecordStart={(lead) => {
          if (along && ready) {
            // Start the video early by the count-in so the reference's first note lines up with the singer's first note.
            const off = hasRef ? sec.reference!.videoOffsetSec ?? 0 : 0;
            yt.ctl.playSection({ ...sec, start: Math.max(0, sec.start + off - lead) }, false);
          } else yt.ctl.pause();
        }}
        onRecordEnd={() => { if (along) yt.ctl.stopSection(); }}
        onResult={(r) => { store.updateYtSong(song.id, { lastPracticedAt: Date.now() }); setDraft(r.analysis.kind === 'free' && r.analysis.reliable && !spec.bleedRisk ? sungReference(r.analysis.segments ?? [], 80) : null); }}
      />
      {draft && !hasRef && (
        <div className="banner info" data-testid="sung-draft">
          <strong>Make a reference from what you just sang?</strong> Vocalis can turn your own take into a first-draft melody
          ({draft.text.split(' ').filter((t) => /\d/.test(t)).length} notes: <span className="mono">{draft.text.length > 80 ? draft.text.slice(0, 80) + ' …' : draft.text}</span>).
          It is transcribed from <em>your</em> voice, not from the song, so check it by ear and correct it in “Reference melody”.
          <div className="row"><button className="btn small primary" onClick={() => { store.upsertSection(song.id, { ...sec, reference: draft }); setDraft(null); }} data-testid="use-sung-draft">Use as reference</button>
            <button className="btn small ghost" onClick={() => setDraft(null)}>No thanks</button></div>
        </div>
      )}
      <div className="grid two">
        <div>
          <p className="eyebrow">Next step</p>
          <p data-testid="next-rec">{rec.text}</p>
          {rec.href && <a className="btn small" href={rec.href}>Open Practice Studio</a>}
        </div>
        <div>
          <p className="eyebrow">Takes for this section</p>
          {attempts.length ? (
            <ul className="list compact" data-testid="section-history">
              {attempts.slice(-8).reverse().map((a) => (
                <li key={a.id}><span>{new Date(a.ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  <span>{!a.analysis.reliable ? 'not measurable' : a.kind === 'free' ? 'measured (no reference)' : <span className={`score ${a.analysis.pass ? 'ok' : ''}`}>{a.analysis.scores.overall}</span>}</span></li>
              ))}
            </ul>
          ) : <p className="small muted">No takes yet.</p>}
        </div>
      </div>
    </div>
  );
}

function ReferenceEditor({ song, sec, yt }: { song: YtSong; sec: YtSection; yt: YT }) {
  const s = useAppState();
  const ref = sec.reference;
  const [source, setSource] = useState<ReferenceSource>(ref?.source ?? 'swara');
  const [text, setText] = useState(ref && ref.source !== 'midi' ? ref.text : '');
  const [bpm, setBpm] = useState(ref?.bpm ?? 80);
  const [ok, setOk] = useState(!!ref);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const tonic = s.profile.tonicMidi ?? s.profile.homeMidi ?? null;
  const save = (r: YtSection['reference']) => { store.upsertSection(song.id, { ...sec, reference: r }); setDone(r ? 'Reference saved. Note-by-note comparison is now on for this section.' : 'Reference removed.'); setError(null); };
  const build = () => {
    try { save(source === 'swara' ? swaraReference(text, bpm) : notesReference(text, bpm)); }
    catch (e) { setError((e as Error).message); setDone(null); }
  };
  const preview = async () => {
    if (!ref) return;
    const ac = await getAudioContext();
    stopAllAudio();
    const beat = 60 / ref.bpm;
    let t = 0;
    const notes = referenceNotes(ref, tonic, s.settings.tuning);
    const seq = ref.steps.flatMap((st) => { const out = st.semi == null ? [] : [{ midi: notes.shift()!.midi, start: t, dur: st.beats * beat }]; t += st.beats * beat; return out; });
    playSequence(ac, seq);
  };
  return (
    <div className="ref-editor" data-testid="reference-editor">
      <p className="small">A reference melody is the exact tune Vocalis compares you with. It can come from you, a teacher, a songbook, a MIDI file you are allowed to use — or be <strong>extracted from audio</strong> below (a song file you have, or the song played aloud to the microphone). Vocalis never reads audio out of the YouTube player.</p>
      <NotesFromAudio song={song} sec={sec} yt={yt} />
      {ref && (
        <div className="banner ok" data-testid="current-reference">
          <strong>Current reference:</strong> {ref.provenance}<br />
          <span className="small mono">{referenceNotes(ref, tonic, s.settings.tuning).map((n) => n.label).join(' ')}</span> <span className="small muted">· {ref.bpm} bpm</span>
          <div className="row wrap"><button className="btn small" onClick={() => void preview()}>▶ Preview (synth)</button><button className="btn ghost small" onClick={() => save(null)} data-testid="remove-reference">Remove reference</button></div>
        </div>
      )}
      <div className="chips">
        {([['swara', 'Swaras (S R G M P D N)'], ['notes', 'Note names (C4 D4 E4)'], ['midi', 'MIDI file']] as const).map(([id, name]) => (
          <button key={id} className={`chip selectable ${source === id ? 'on' : ''}`} onClick={() => { setSource(id); setError(null); }} data-testid={`ref-src-${id}`}>{name}</button>
        ))}
      </div>
      {source !== 'midi' ? (
        <>
          <label className="field"><span>{source === 'swara' ? 'Swaras for this section' : 'Note names for this section'}</span>
            <textarea rows={3} value={text} onChange={(e) => { setText(e.target.value); setError(null); }} spellCheck={false} data-testid="ref-text"
              placeholder={source === 'swara' ? "G G P - | D P G -\nR G P D | S' - D P" : 'E4 E4 G4 - | A4 G4 E4 -'} />
          </label>
          <p className="small muted">{source === 'swara'
            ? "S r R g G m M P d D n N (lowercase = lower variant, M = higher Ma). ' = upper octave, . = lower octave, - = hold a beat, , = rest. Sung from your Sa (Settings)."
            : 'Letters with octave numbers (C4 = middle C), # or b for sharps/flats. - holds a beat, , is a rest.'}</p>
          <label className="field inline"><span>Tempo</span><input type="number" min={30} max={200} value={bpm} onChange={(e) => setBpm(Math.min(200, Math.max(30, Number(e.target.value) || 80)))} /> <span className="small muted">bpm (beats per minute)</span></label>
        </>
      ) : (
        <label className="field"><span>MIDI file with the melody</span>
          <input type="file" accept=".mid,.midi,audio/midi" disabled={!ok} data-testid="ref-midi" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try { if (f.size > 2_000_000) throw new Error('That file is too large for a melody (limit 2 MB).'); save(midiReference(await f.arrayBuffer(), f.name)); }
            catch (er) { setError((er as Error).message); }
          }} />
        </label>
      )}
      <label className="checkline"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} data-testid="ref-rights" /><span>I wrote this melody down myself or have permission to use it (e.g. from my teacher or a licensed source).</span></label>
      {error && <p className="banner bad" role="alert" data-testid="ref-error">{error}</p>}
      {done && <p className="banner ok" role="status">{done}</p>}
      {source !== 'midi' && <button className="btn primary" disabled={!ok || !text.trim()} onClick={build} data-testid="save-reference">Save reference</button>}
    </div>
  );
}

function WordsPanel({ song, sec }: { song: YtSong; sec: YtSection }) {
  const [lyrics, setLyrics] = useState(sec.lyrics);
  const [notes, setNotes] = useState(sec.notes);
  const [saved, setSaved] = useState(false);
  return (
    <div>
      <label className="field"><span>Words for this line <em className="muted">(optional — type them yourself; Vocalis does not fetch lyrics)</em></span>
        <textarea rows={2} value={lyrics} maxLength={1000} onChange={(e) => { setLyrics(e.target.value); setSaved(false); }} placeholder="Telugu script or English letters" data-testid="lyrics" />
      </label>
      {hasTelugu(lyrics) && <p className="small"><span className="tag">Transliteration</span> <span data-testid="translit">{transliterateTelugu(lyrics)}</span> <span className="muted">(capital T D N L = retroflex)</span></p>}
      <label className="field"><span>My notes</span>
        <textarea rows={3} value={notes} maxLength={2000} onChange={(e) => { setNotes(e.target.value); setSaved(false); }} placeholder="e.g. breathe after the 2nd word; the high note is on ‘paata’" data-testid="learner-notes" />
      </label>
      <button className="btn primary" onClick={() => { store.upsertSection(song.id, { ...sec, lyrics: lyrics.trim(), notes: notes.trim() }); setSaved(true); }} data-testid="save-words">Save</button>
      {saved && <span className="small ok-text"> Saved.</span>}
    </div>
  );
}

interface Turn { role: 'user' | 'coach'; text?: string; blocks?: TeacherBlock[]; source: string }
function TeacherPanel({ song, sec }: { song: YtSong; sec: YtSection }) {
  useAppState(); // re-render when sections, references or takes change
  const [lang, setLang] = useState<Lang>(song.language === 'te' ? 'te' : song.language === 'kn' ? 'kn' : 'en');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState(false);
  useEffect(() => {
    let alive = true;
    api('/api/health').then((r) => r.json()).then((b) => { if (alive) setAi(!!b?.ai?.available); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const ask = async (q: string) => {
    const question = q.trim().slice(0, 2000);
    if (!question || busy) return;
    setInput('');
    setTurns((t) => [...t, { role: 'user', text: question, source: '' }]);
    const local = songTeacher(question, store.get(), song, sec, lang);
    if (!ai || local.blocks.some((b) => b.kind === 'safety')) {
      setTurns((t) => [...t, { role: 'coach', blocks: local.blocks, source: lang === 'te' ? 'అంతర్గత గురువు' : lang === 'kn' ? 'ಅಂತರ್ಗತ ಗುರು' : 'Built-in teacher' }]);
      return;
    }
    setBusy(true);
    try {
      const res = await api('/api/coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, language: lang, history: [], context: songCoachContext(store.get(), song, sec, store.get().settings.shareHistoryWithCoach) }) });
      const b = await res.json().catch(() => null);
      if (!res.ok || typeof b?.answer !== 'string') throw new Error(b?.error ?? 'unavailable');
      setTurns((t) => [...t, { role: 'coach', text: b.answer.slice(0, 4000), source: `${b.source ?? 'AI coach'} · sources tagged in [brackets]` }]);
    } catch {
      setTurns((t) => [...t, { role: 'coach', blocks: local.blocks, source: 'Built-in teacher (AI coach unavailable)' }]);
    } finally { setBusy(false); }
  };
  return (
    <div className="teacher" data-testid="teacher">
      <div className="row between wrap">
        <p className="small muted">{ai ? 'Answers come from the AI coach, which only sees your saved sections, references, words and measured takes — never the video.' : 'Answers come from the built-in teacher, using only your reference melody, your measured takes, the words you typed and general advice.'}</p>
        <div className="chips">
          <button className={`chip selectable ${lang === 'en' ? 'on' : ''}`} onClick={() => setLang('en')} data-testid="lang-en">English</button>
          <button className={`chip selectable ${lang === 'te' ? 'on' : ''}`} onClick={() => setLang('te')} data-testid="lang-te">తెలుగు</button>
            <button className={`chip selectable ${lang === 'kn' ? 'on' : ''}`} onClick={() => setLang('kn')} data-testid="lang-kn">ಕನ್ನಡ</button>
        </div>
      </div>
      <div className="chips quick">{SONG_QUESTIONS.map((q) => <button key={q.id} className="chip selectable" disabled={busy} onClick={() => void ask(q[lang])} data-testid={`sq-${q.id}`}>{q[lang]}</button>)}</div>
      <div className="chat-log" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className={`msg ${t.role}`}>
            {t.text && <div className="bubble">{t.text.split('\n').map((l, j) => <p key={j}>{l}</p>)}</div>}
            {t.blocks && (
              <div className="bubble evidence">
                {t.blocks.map((b, j) => (
                  <div key={j} className={`ev ev-${b.kind}`} data-testid={`ev-${b.kind}`}>
                    <span className="tag">{EVIDENCE_LABEL[lang][b.kind]}</span>
                    {b.text.split('\n').map((l, k) => <p key={k}>{l}</p>)}
                  </div>
                ))}
              </div>
            )}
            {t.source && <span className="small muted">{t.source}</span>}
          </div>
        ))}
        {busy && <div className="msg coach"><div className="bubble muted">…</div></div>}
      </div>
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); void ask(input); }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000} placeholder={lang === 'te' ? 'మీ ప్రశ్న అడగండి…' : lang === 'kn' ? 'ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಕೇಳಿ…' : 'Ask about this line…'} aria-label="Question for the song teacher" data-testid="teacher-input" />
        <button className="btn primary" disabled={busy || !input.trim()}>{lang === 'te' ? 'అడగండి' : lang === 'kn' ? 'ಕೇಳಿ' : 'Ask'}</button>
      </form>
    </div>
  );
}

/** Line the reference melody up with the video: where its first note starts, and a tempo that fills the section. */
function SyncCard({ song, sec, yt }: { song: YtSong; sec: YtSection; yt: YT }) {
  const ref = sec.reference!;
  const off = ref.videoOffsetSec ?? 0;
  const ready = yt.state.status === 'ready';
  const beats = ref.steps.reduce((a, s) => a + s.beats, 0);
  const span = sec.end - sec.start - off;
  const fitBpm = span > 0.5 ? Math.round((beats * 60) / span) : null;
  const save = (p: Partial<typeof ref>) => store.upsertSection(song.id, { ...sec, reference: { ...ref, ...p } });
  const playing = yt.state.playerState === PS.PLAYING;
  return (
    <details className="sync-card" data-testid="sync-card">
      <summary>Sync the reference with the video <span className="small muted">(first note at +{off.toFixed(2)} s · {ref.bpm} bpm)</span></summary>
      <p className="small muted">For “Sing along”, Vocalis starts the video so the reference’s first note lines up with the singer’s. Set where the first note starts in this section, then fit the tempo so the reference lasts as long as the line.</p>
      <div className="row wrap">
        <button className="btn small" disabled={!ready} onClick={() => yt.ctl.playSection(sec, false)} data-testid="sync-play">▶ Play section</button>
        <button className="btn small primary" disabled={!ready || !playing} onClick={() => save({ videoOffsetSec: Math.max(0, Math.round((yt.ctl.currentTime() - sec.start) * 100) / 100) })} data-testid="sync-tap">Tap when the first note starts</button>
        <label className="row small">Offset <input type="number" step={0.05} min={0} max={Math.max(0, sec.end - sec.start)} value={off} onChange={(e) => save({ videoOffsetSec: Math.max(0, Number(e.target.value) || 0) })} style={{ width: '5.5em' }} aria-label="Offset in seconds" data-testid="sync-offset" /> s</label>
        <button className="btn small" disabled={!fitBpm || fitBpm < 30 || fitBpm > 240} onClick={() => fitBpm && save({ bpm: fitBpm })} data-testid="sync-fit">Fit tempo to section{fitBpm ? ` (${fitBpm} bpm)` : ''}</button>
      </div>
      <p className="small muted">The reference is {beats} beats; at {ref.bpm} bpm it lasts {(beats * 60 / ref.bpm).toFixed(1)} s, and the section after the offset is {span.toFixed(1)} s. Use headphones for sing-along takes so the microphone hears only you.</p>
    </details>
  );
}
/**
 * Extract the line's notes from audio: a song file the learner has, or the section played aloud and captured by the
 * microphone. Runs Basic Pitch on the device; the result is an editable draft, never presented as certain.
 */
function NotesFromAudio({ song, sec, yt }: { song: YtSong; sec: YtSection; yt: YT }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ ref: NonNullable<ReturnType<typeof draftReference>>; count: number; firstAt: number } | null>(null);
  const [sameRec, setSameRec] = useState(true);
  const [from, setFrom] = useState(formatTime(sec.start));
  const [to, setTo] = useState(formatTime(sec.end));
  const fileRef = useRef<HTMLInputElement>(null);
  const ready = yt.state.status === 'ready';

  const run = async (label: string, get: () => Promise<Float32Array>) => {
    setErr(null); setDraft(null); setBusy(label); setPct(0);
    try {
      const samples = await get();
      setBusy('Finding the notes…');
      const { detectNotes, extractMelody, guessBpm, refineOctaves } = await import('../audio/transcribe');
      const all = await detectNotes(samples, setPct);
      const mel = await refineOctaves(extractMelody(all), samples, all);
      if (mel.length < 2) { setErr('I could not find a clear melody in that audio. Try a part where the singing is louder than the instruments, or hum the line yourself (Practise tab).'); return; }
      const bpm = guessBpm(mel);
      const ref = draftReference(mel, bpm, `Extracted from ${label.includes('microphone') ? 'the song played aloud (microphone)' : 'your audio file'} on ${new Date().toLocaleDateString()} — a draft: check it by ear and correct wrong notes`);
      if (!ref) { setErr('Not enough notes were found to make a draft.'); return; }
      setDraft({ ref: { ...ref, videoOffsetSec: Math.max(0, Math.round(mel[0].start * 100) / 100) }, count: mel.length, firstAt: mel[0].start });
    } catch (e) {
      setErr((e as Error).message?.includes('decode') ? 'That file could not be read as audio. Try an MP3, M4A or WAV file.' : `Note extraction failed: ${(e as Error).message || 'unknown error'}`);
    } finally { setBusy(null); }
  };

  const fromFile = (f: File | undefined) => {
    if (!f) return;
    const a = sameRec ? sec.start : parseTimestamp(from) ?? 0;
    const b = sameRec ? sec.end : parseTimestamp(to) ?? undefined;
    void run('Reading the audio file…', async () => { const { decodeToMono22k } = await import('../audio/transcribe'); return decodeToMono22k(await f.arrayBuffer(), a, b); });
  };

  const fromMic = () => void run('Listening through the microphone…', async () => {
    const { MicSession } = await import('../audio/mic');
    const { decodeToMono22k } = await import('../audio/transcribe');
    const mic = await MicSession.open();
    try {
      mic.startRecording();
      yt.ctl.playSection(sec, false);
      await new Promise((r) => setTimeout(r, (sec.end - sec.start) * 1000 + 700));
      yt.ctl.pause();
      const blob = await mic.stopRecording();
      if (!blob) throw new Error('This device did not provide a recording.');
      return decodeToMono22k(await blob.arrayBuffer());
    } finally { mic.close(); }
  });

  return (
    <details className="sync-card" data-testid="notes-from-audio">
      <summary>Get the notes from audio (draft)</summary>
      <p className="small muted">Vocalis listens for the main sung line and writes it as note names you can edit. It works best when one voice is clearly louder than the instruments; chorus, heavy orchestration and fast gamakas cause mistakes. Everything runs on this device.</p>
      <Explain k="studio.fromAudio" />
      <div className="grid two">
        <div>
          <p className="small"><strong>From a song file you have</strong> (MP3, M4A, WAV…)</p>
          <label className="checkline inline"><input type="checkbox" checked={sameRec} onChange={(e) => setSameRec(e.target.checked)} /><span>Same recording as the video (use this section’s times)</span></label>
          {!sameRec && <div className="row"><label className="row small">From <input value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: '5em' }} /></label><label className="row small">to <input value={to} onChange={(e) => setTo(e.target.value)} style={{ width: '5em' }} /></label></div>}
          <button className="btn small" disabled={!!busy} onClick={() => fileRef.current?.click()} data-testid="nfa-file">Choose audio file…</button>
          <input ref={fileRef} type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.webm" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ''; }} data-testid="nfa-input" />
        </div>
        <div>
          <p className="small"><strong>Play it aloud and let the microphone listen</strong></p>
          <p className="small muted">Turn the speaker up, no headphones, quiet room. The section plays once.</p>
          <button className="btn small" disabled={!!busy || !ready} onClick={fromMic} data-testid="nfa-mic">🎤 Listen to this section</button>
        </div>
      </div>
      {busy && <p className="small" role="status">{busy} {pct > 0 && pct < 1 ? `(${Math.round(pct * 100)}%)` : ''}</p>}
      {err && <p className="small warn-text" role="alert">{err}</p>}
      {draft && (
        <div className="banner info" data-testid="nfa-draft">
          <strong>Draft: {draft.count} notes</strong> at {draft.ref.bpm} bpm, first note {draft.firstAt.toFixed(2)} s into the section.<br />
          <span className="mono">{draft.ref.text.length > 140 ? draft.ref.text.slice(0, 140) + ' …' : draft.ref.text}</span>
          <div className="row"><button className="btn small primary" onClick={() => { store.upsertSection(song.id, { ...sec, reference: draft.ref }); setDraft(null); }} data-testid="nfa-use">Use as reference</button>
            <button className="btn small ghost" onClick={() => setDraft(null)}>Discard</button></div>
          <p className="small muted">After saving, listen to it (▶ Listen) next to the video and fix wrong notes in the box below. It is already synced to where the first note starts.</p>
        </div>
      )}
    </details>
  );
}
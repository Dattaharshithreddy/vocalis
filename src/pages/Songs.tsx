import { useMemo, useState } from 'react';
import { noteName } from '../audio/notes';
import { ExerciseRunner } from '../components/ExerciseRunner';
import { resolveExercise } from '../core/exercises';
import { BUILTIN_SONGS, ORIGIN_LABEL, parseMidi, parseSwaraText, songSpec } from '../core/songs';
import { store, useAppState } from '../core/store';
import type { Song } from '../core/types';

export function Songs({ songId }: { songId?: string }) {
  const s = useAppState();
  const all = [...BUILTIN_SONGS, ...s.songs];
  const song = all.find((x) => x.id === songId);
  return song ? <SongView song={song} /> : <SongList songs={all} />;
}

function SongList({ songs }: { songs: Song[] }) {
  const s = useAppState();
  const best = (song: Song) => {
    const xs = s.attempts.filter((a) => a.source === `song:${song.id}` && a.exerciseId.endsWith(':full') && a.analysis.reliable).map((a) => a.analysis.scores.overall);
    return xs.length ? Math.max(...xs) : null;
  };
  return (
    <div className="page">
      <header className="page-head"><h1>Songs</h1><p className="muted">Learn a song phrase by phrase, in a key that fits your voice.</p></header>
      <div className="song-grid">
        {songs.map((song) => (
          <a key={song.id} className="card song-card" href={`#/songs/${song.id}`} data-testid={`song-${song.id}`}>
            <div className="row between"><span className={`pill ${song.origin}`}>{ORIGIN_LABEL[song.origin]}</span>{best(song) != null && <span className="score ok">best {best(song)}</span>}</div>
            <h3>{song.title}</h3>
            <p className="small muted">{song.style}</p>
            <p className="small">{song.description}</p>
            <span className="small muted">{song.phrases.length} phrases · {song.bpm} bpm{song.swara ? ' · swara notation' : ''}</span>
          </a>
        ))}
      </div>
      <ImportSong />
      <p className="small muted">Built-in songs are original melodies written for Vocalis, public-domain tunes, or traditional teaching exercises. No commercial recordings or copyrighted lyrics are included.</p>
    </div>
  );
}

function ImportSong() {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [bpm, setBpm] = useState(76);
  const [ok, setOk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addSwara = () => {
    try {
      const phrases = parseSwaraText(text);
      const song: Song = { id: 'user-' + Date.now().toString(36), title: title.trim() || 'My song', origin: 'user', style: 'Your swara notation', description: 'Entered by you.', bpm, swara: true, phrases };
      store.addSong(song); window.location.hash = `#/songs/${song.id}`;
    } catch (e) { setError((e as Error).message); }
  };
  const addMidi = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('That file is too large for a melody (limit 2 MB).');
      const song = parseMidi(await file.arrayBuffer(), title.trim() || file.name.replace(/\.midi?$/i, ''));
      store.addSong(song); window.location.hash = `#/songs/${song.id}`;
    } catch (e) { setError((e as Error).message); }
  };
  return (
    <section className="card">
      <h2>Add your own song</h2>
      <p className="small muted">Type a melody in swara notation, or import a MIDI file containing a single melody line. Everything stays in this browser.</p>
      <label className="field"><span>Title</span><input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Song title" /></label>
      <label className="field"><span>Swara notation — one phrase per line</span>
        <textarea rows={4} value={text} onChange={(e) => { setText(e.target.value); setError(null); }} placeholder={"S R G P | D P G -\nG R S R | G - R S"} spellCheck={false} data-testid="swara-input" />
      </label>
      <p className="small muted">Symbols: S r R g G m M P d D n N (lowercase = lower variant, M = higher Ma). Add ' for the upper octave, . for the lower, “-” to hold a note, “,” for a rest.</p>
      <label className="field inline"><span>Tempo</span><input type="number" min={40} max={160} value={bpm} onChange={(e) => setBpm(Math.min(160, Math.max(40, Number(e.target.value) || 76)))} /> <span className="small muted">bpm</span></label>
      <label className="checkline"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} data-testid="rights" /><span>This is my own melody, public-domain material, or something I am authorised to use.</span></label>
      {error && <p className="banner bad" role="alert">{error}</p>}
      <div className="row wrap">
        <button className="btn primary" disabled={!ok || !text.trim()} onClick={addSwara} data-testid="add-swara">Add swara song</button>
        <label className={`btn ${ok ? '' : 'disabled'}`}>Import MIDI file<input type="file" accept=".mid,.midi,audio/midi" hidden disabled={!ok} onChange={(e) => void addMidi(e.target.files?.[0])} /></label>
      </div>
    </section>
  );
}

function SongView({ song }: { song: Song }) {
  const s = useAppState();
  const key = s.songKeys[song.id] ?? { shift: 0, tempo: 1 };
  const [sel, setSel] = useState(0); // -1 = full performance
  const spec = useMemo(() => songSpec(song, sel, key.shift), [song, sel, key.shift]);
  const fullExr = useMemo(() => resolveExercise(songSpec(song, -1, key.shift), s.profile, s.settings), [song, key.shift, s.profile, s.settings]);
  const lo = fullExr.targets.length ? Math.min(...fullExr.targets.map((t) => t.midi)) : null;
  const hi = fullExr.targets.length ? Math.max(...fullExr.targets.map((t) => t.midi)) : null;
  const r = s.profile.range;
  const fits = lo != null && hi != null && r ? lo >= r.lowMidi - 0.5 && hi <= r.highMidi + 0.5 : null;
  const bestFor = (i: number) => {
    const id = `song:${song.id}:${i < 0 ? 'full' : i}`;
    const xs = s.attempts.filter((a) => a.exerciseId === id && a.analysis.reliable).map((a) => a.analysis.scores.overall);
    return xs.length ? Math.max(...xs) : null;
  };
  const allPassed = song.phrases.every((_, i) => (bestFor(i) ?? 0) >= 70);
  const setKey = (v: Partial<typeof key>) => store.setSongKey(song.id, { ...key, ...v });

  return (
    <div className="page">
      <a className="link" href="#/songs">← All songs</a>
      <header className="page-head">
        <span className={`pill ${song.origin}`}>{ORIGIN_LABEL[song.origin]}</span>
        <h1>{song.title}</h1>
        <p className="muted">{song.style} · {song.description}</p>
      </header>

      <section className="card">
        <div className="row wrap between">
          <div className="row level-ctl">
            <span className="small muted">Key</span>
            <button className="btn small" onClick={() => setKey({ shift: key.shift - 1 })} disabled={key.shift <= -7} aria-label="Lower the key by a semitone">−</button>
            <span className="pill">{fullExr.baseMidi != null ? `${song.swara ? 'Sa' : 'Starts around'} ${noteName(song.swara ? fullExr.baseMidi : fullExr.targets[0].midi)}` : 'not set'}{key.shift ? ` (${key.shift > 0 ? '+' : ''}${key.shift})` : ''}</span>
            <button className="btn small" onClick={() => setKey({ shift: key.shift + 1 })} disabled={key.shift >= 7} aria-label="Raise the key by a semitone">+</button>
          </div>
          <div className="row level-ctl">
            <span className="small muted">Tempo</span>
            {[0.6, 0.8, 1].map((t) => <button key={t} className={`btn small ${key.tempo === t ? 'primary' : ''}`} onClick={() => setKey({ tempo: t })}>{Math.round(t * 100)}%</button>)}
          </div>
        </div>
        {lo != null && hi != null && (
          <p className={`small ${fits === false ? 'warn-text' : 'muted'}`}>
            This key uses {noteName(lo)} to {noteName(hi)}.{' '}
            {fits == null ? '' : fits ? `That sits inside your measured comfortable span (${noteName(r!.lowMidi)}–${noteName(r!.highMidi)}).`
              : `Part of that is outside your measured comfortable span (${noteName(r!.lowMidi)}–${noteName(r!.highMidi)}). Try a different key rather than straining.`}
          </p>
        )}
      </section>

      <div className="studio">
        <section className="card studio-main">
          <ExerciseRunner spec={spec} source={`song:${song.id}`} tempo={key.tempo} note={sel >= 0 && song.phrases[sel].lyric ? `Suggested words (original, optional): ${song.phrases[sel].lyric}` : undefined} />
          {sel >= 0 && sel < song.phrases.length - 1 && <div className="row end"><button className="btn" onClick={() => setSel(sel + 1)}>Next phrase →</button></div>}
        </section>
        <aside className="studio-side">
          <section className="card">
            <p className="eyebrow">Phrases</p>
            <ol className="plan clickable">
              {song.phrases.map((p, i) => (
                <li key={i} className={sel === i ? 'current' : ''}>
                  <button onClick={() => setSel(i)} data-testid={`phrase-${i}`}><strong>{p.name}</strong><span className="small muted">{bestFor(i) != null ? `best ${bestFor(i)}${(bestFor(i) ?? 0) >= 70 ? ' ✓' : ''}` : 'not tried yet'}</span></button>
                </li>
              ))}
              <li className={sel === -1 ? 'current' : ''}>
                <button onClick={() => setSel(-1)} data-testid="phrase-full"><strong>Full performance</strong><span className="small muted">{bestFor(-1) != null ? `best ${bestFor(-1)}` : allPassed ? 'ready when you are' : 'best after each phrase passes'}</span></button>
              </li>
            </ol>
            {song.origin === 'user' && <button className="btn ghost small" onClick={() => { if (window.confirm(`Remove “${song.title}”?`)) { store.removeSong(song.id); window.location.hash = '#/songs'; } }}>Remove this song</button>}
          </section>
        </aside>
      </div>
    </div>
  );
}

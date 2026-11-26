/**
 * The core loop for one exercise: LISTEN -> (count-in) -> RECORD with live pitch -> ANALYZE -> FEEDBACK -> RETRY.
 * Used by the Practice Studio, lessons, songs and the onboarding assessment.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyze } from '../audio/analysis';
import { MicError, MicSession } from '../audio/mic';
import { hzToMidi, midiToHz, noteName } from '../audio/notes';
import { getAudioContext, playClick, playGlide, playSequence, playTone, stopAllAudio } from '../audio/synth';
import type { Frame } from '../audio/track';
import { ex, homeNote, resolveExercise, targetLabel } from '../core/exercises';
import { buildFeedback } from '../core/feedback';
import { newId, store, useAppState } from '../core/store';
import type { AttemptRecord, ExerciseSpec } from '../core/types';
import { PitchCanvas } from './PitchCanvas';
import { ResultCard } from './ResultCard';

/** Best reliable earlier take of the same exercise and target (before the current one is saved). */
function bestTake(id: string, label: string): AttemptRecord | null {
  let best: AttemptRecord | null = null;
  for (const a of store.get().attempts) if (a.exerciseId === id && a.targetLabel === label && a.analysis.reliable && a.kind !== 'free' && (!best || a.analysis.scores.overall >= best.analysis.scores.overall)) best = a;
  return best;
}
/** Recording of this session's best take per exercise (kept in memory only, like all recordings). */
const SESSION_BEST = new Map<string, { score: number; url: string; attemptId: string }>();

type Phase = 'idle' | 'starting' | 'countin' | 'recording' | 'analyzing' | 'result';
interface Live { note: string; hz: number; cents: number | null }

interface Props {
  spec: ExerciseSpec;
  source: string;
  tempo?: number;
  note?: string;
  onResult?: (rec: AttemptRecord) => void;
  /** Replace the synth "Listen" for exercises with no synth reference (e.g. play a YouTube section). */
  onListen?: () => void;
  listenLabel?: string;
  /** Called when the microphone actually starts capturing, and when the take ends or is cancelled. */
  /** Called when recording starts; leadSec = seconds until the exercise timeline's t = 0 (the count-in). */
  onRecordStart?: (leadSec: number) => void;
  onRecordEnd?: () => void;
}

export function ExerciseRunner({ spec, source, tempo = 1, note, onResult, onListen, listenLabel, onRecordStart, onRecordEnd }: Props) {
  const state = useAppState();
  const exr = useMemo(() => resolveExercise(spec, state.profile, state.settings, tempo), [spec, state.profile, state.settings, tempo]);
  const needsRange = exr.baseMidi == null && spec.kind !== 'range' && spec.kind !== 'glide' && spec.kind !== 'free';
  const endHook = useRef(onRecordEnd);
  endHook.current = onRecordEnd;

  const [phase, setPhase] = useState<Phase>('idle');
  const [micError, setMicError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [countBeat, setCountBeat] = useState(0);
  const [result, setResult] = useState<{ rec: AttemptRecord; audioUrl: string | null; change: 'up' | 'down' | null; best: AttemptRecord | null; bestAudio: string | null } | null>(null);
  const [version, setVersion] = useState(0);
  const [playing, setPlaying] = useState(false);

  const mic = useRef<MicSession | null>(null);
  const frames = useRef<Frame[]>([]);
  const now = useRef<number | null>(null);
  const raf = useRef(0);
  const playTimer = useRef(0);
  const urlRef = useRef<string | null>(null);
  const cancelled = useRef(false);

  const stopLoop = () => { cancelAnimationFrame(raf.current); raf.current = 0; };
  const releaseUrl = () => { if (urlRef.current) { URL.revokeObjectURL(urlRef.current); urlRef.current = null; } };

  // Release every audio resource when the exercise goes away.
  useEffect(() => {
    cancelled.current = false; // effects run twice in React's development StrictMode
    return () => {
      cancelled.current = true;
      stopLoop(); stopAllAudio(); window.clearTimeout(playTimer.current);
      mic.current?.close(); mic.current = null; releaseUrl();
    };
  }, []);

  // A different exercise: clear the previous take.
  useEffect(() => {
    stopLoop(); stopAllAudio();
    frames.current = []; now.current = null;
    setPhase('idle'); setResult(null); setLive(null); setNotice(null); releaseUrl(); setVersion((v) => v + 1);
  }, [spec.id, tempo]);

  const listen = useCallback(async (rate = 1) => {
    if (onListen && (spec.kind === 'free' || rate === -1)) { onListen(); return; }
    try {
      const ac = await getAudioContext();
      stopAllAudio();
      let end = ac.currentTime;
      if (spec.kind === 'rhythm') end = playSequence(ac, [], { rate, clicksAt: exr.beatTimes }) + exr.totalSec / rate;
      else if (spec.kind === 'glide') { const h = homeNote(state.profile) ?? 57; end = playGlide(ac, h - 2, h + (spec.minSpan ?? 5) - 2); }
      else if (exr.targets.length === 1) { playTone(ac, exr.targets[0].midi, ac.currentTime + 0.08, Math.max(2, exr.targets[0].dur)); end = ac.currentTime + Math.max(2, exr.targets[0].dur); }
      else end = playSequence(ac, exr.targets, { rate });
      setPlaying(true);
      window.clearTimeout(playTimer.current);
      playTimer.current = window.setTimeout(() => setPlaying(false), Math.max(200, (end - ac.currentTime) * 1000));
    } catch (e) {
      setNotice((e as Error).message || 'Audio playback is not available in this browser.');
    }
  }, [exr, spec, state.profile, onListen]);

  const finish = useCallback(async (startedAt: number) => {
    stopLoop(); stopAllAudio();
    endHook.current?.();
    setPhase('analyzing');
    const blob = (await mic.current?.stopRecording()) ?? null;
    if (cancelled.current) return;
    try {
      const analysis = analyze(exr, frames.current);
      const prev = [...store.get().attempts].reverse().find((a) => a.exerciseId === spec.id && a.targetLabel === targetLabel(exr)) ?? null;
      const best = bestTake(spec.id, targetLabel(exr));
      const rec: AttemptRecord = {
        id: newId(), ts: Date.now(), exerciseId: spec.id, title: spec.title, skill: spec.skill, kind: spec.kind, level: spec.level, source,
        targetLabel: targetLabel(exr), practiceSec: Math.round((performance.now() - startedAt) / 1000) + 5,
        analysis, feedback: buildFeedback(exr, analysis, prev),
      };
      const change = store.recordAttempt(rec);
      releaseUrl();
      urlRef.current = blob && blob.size > 0 ? URL.createObjectURL(blob) : null;
      const key = spec.id + '|' + targetLabel(exr);
      const sb = SESSION_BEST.get(key);
      const bestAudio = sb && best && sb.attemptId === best.id ? sb.url : null;
      if (blob && blob.size > 0 && analysis.reliable && (!sb || analysis.scores.overall > sb.score)) {
        if (sb) URL.revokeObjectURL(sb.url);
        SESSION_BEST.set(key, { score: analysis.scores.overall, url: URL.createObjectURL(blob), attemptId: rec.id });
      }
      setResult({ rec, audioUrl: urlRef.current, change, best, bestAudio });
      setPhase('result'); setVersion((v) => v + 1);
      onResult?.(rec);
    } catch (e) {
      console.error('[vocalis] analysis failed:', (e as Error).message);
      setNotice('Something went wrong while analysing that take. Nothing was saved — please try again.');
      setPhase('idle');
    }
  }, [exr, spec, source, onResult]);

  const record = useCallback(async () => {
    if (phase !== 'idle' && phase !== 'result') return;
    setMicError(null); setNotice(null); setResult(null); setLive(null);
    setPhase('starting');
    stopAllAudio(); setPlaying(false);
    try {
      if (!mic.current || !mic.current.isLive) { mic.current?.close(); mic.current = await MicSession.open(); }
    } catch (e) {
      setMicError(e instanceof MicError ? e.message : 'The microphone could not be started.');
      setPhase('idle');
      return;
    }
    if (cancelled.current) { mic.current?.close(); return; }
    const ac = await getAudioContext();
    const session = mic.current;
    frames.current = [];
    const startedAt = performance.now();
    const beat = exr.beatSec;
    const countIn = exr.timed ? 4 * beat : 0;
    const t0 = ac.currentTime + 0.12 + countIn;
    if (exr.timed) {
      for (let i = 0; i < 4; i++) playClick(ac, t0 - countIn + i * beat, i === 0);
      // Starting pitch during the count-in so the first note is not a guess.
      if (spec.kind === 'melody') playTone(ac, exr.targets[0].midi, t0 - countIn, beat * 1.6, 0.14);
      if (state.settings.headphones) {
        if (spec.kind === 'rhythm') exr.beatTimes.forEach((bt, i) => playClick(ac, t0 + bt, i === 0));
        else exr.targets.forEach((n) => playTone(ac, n.midi, t0 + n.start, n.dur * 0.95, 0.07));
      }
      setPhase('countin');
    } else {
      if (state.settings.headphones && exr.targets.length === 1) playTone(ac, exr.targets[0].midi, t0, exr.totalSec, 0.05);
      setPhase('recording');
    }
    const endAt = exr.timed ? exr.totalSec + 0.6 : exr.totalSec;
    let recStarted = false, lastT = -Infinity, voicedSec = 0, lastVoiced = -Infinity, tick = 0, lastCount = -1;

    const loop = () => {
      const t = ac.currentTime - t0;
      now.current = t;
      if (!session.isLive) { setMicError('The microphone stopped unexpectedly. Check that it is still connected, then try again.'); stopLoop(); setPhase('idle'); return; }
      if (lastT > 0 && t - lastT > 1) { // tab was hidden or the device stalled: the take has a hole in it
        stopLoop(); stopAllAudio(); void session.stopRecording();
        setNotice('Recording was interrupted (the tab went into the background or the device paused). Please try again.');
        setPhase('idle'); return;
      }
      if (t < 0) {
        const c = Math.min(3, Math.floor((t + countIn) / beat));
        if (c !== lastCount) { lastCount = c; setCountBeat(c + 1); }
      }
      if (t >= -0.2) {
        if (!recStarted) { recStarted = true; session.startRecording(); onRecordStart?.(Math.max(0, -t)); if (exr.timed) setPhase('recording'); }
        const f = session.readFrame(t);
        frames.current.push(f);
        const voiced = f.hz != null && f.clarity >= 0.8;
        if (voiced && t >= 0) { voicedSec += lastT > 0 ? Math.min(0.1, t - lastT) : 0; lastVoiced = t; }
        if (++tick % 5 === 0) {
          if (voiced) {
            const tgt = exr.timed ? exr.targets.find((n) => t >= n.start && t < n.start + n.dur) : exr.targets[0];
            const m = hzToMidi(f.hz!);
            let cents: number | null = null;
            if (tgt && spec.kind !== 'rhythm') { const d = m - tgt.midi; cents = (d - 12 * Math.round(d / 12)) * 100; }
            setLive({ note: noteName(m), hz: f.hz!, cents });
          } else setLive(null);
        }
        lastT = t;
        // Free-timed takes end on their own once the singer has stopped.
        const quietFor = t - lastVoiced;
        // Free singing follows the song section's length instead: phrases have natural pauses.
        const done = t >= endAt || (!exr.timed && spec.kind !== 'free' && voicedSec >= (spec.kind === 'range' ? 2.5 : 0.6) && quietFor > (spec.kind === 'range' || spec.kind === 'glide' ? 1.6 : 1.0));
        if (done) { void finish(startedAt); return; }
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
  }, [phase, exr, spec, state.settings.headphones, finish, onRecordStart]);

  const stop = useCallback(() => {
    if (phase === 'recording') void finish(performance.now() - (now.current ?? 0) * 1000);
    else if (phase === 'countin' || phase === 'starting') { stopLoop(); stopAllAudio(); void mic.current?.stopRecording(); endHook.current?.(); setPhase('idle'); }
  }, [phase, finish]);

  if (needsRange) {
    return (
      <div className="runner">
        <p className="banner info">
          Before this exercise I need to hear which notes are comfortable for you — I never assume a range. It takes about ten seconds.
        </p>
        <ExerciseRunner spec={ex.range()} source="assessment" />
      </div>
    );
  }

  const busy = phase === 'starting' || phase === 'countin' || phase === 'recording' || phase === 'analyzing';
  const canListen = spec.kind !== 'range' && (spec.kind !== 'free' || !!onListen);
  const target = exr.targets[0];
  const tLabel = spec.kind === 'free' ? 'No reference melody — your voice is measured, not compared'
    : spec.kind === 'range' ? 'No target — just your easy notes'
    : spec.kind === 'glide' ? `Slide across about ${spec.minSpan ?? 5} semitones`
    : spec.kind === 'rhythm' ? targetLabel(exr)
    : exr.targets.length === 1 ? `${target.label} · ${midiToHz(target.midi).toFixed(1)} Hz` : targetLabel(exr);

  return (
    <div className="runner" data-testid="runner" data-phase={phase}>
      <div className="runner-head">
        <div>
          <h3>{spec.title}</h3>
          <p className="target" data-testid="target-label">Target: <strong>{tLabel}</strong>{exr.timed && <span className="muted"> · {Math.round(60 / exr.beatSec)} bpm</span>}{spec.kind !== 'rhythm' && exr.targets.length > 0 && <span className="muted"> · in tune within ±{exr.tolerance} cents</span>}</p>
        </div>
        {spec.kind !== 'free' && <span className="pill">Level {spec.level}</span>}
      </div>
      {spec.referenceLabel && <p className="ref-source" data-testid="reference-source"><span className="tag">Reference</span> {spec.referenceLabel}</p>}
      <p className="instructions">{spec.instructions}</p>
      {note && <p className="small muted">{note}</p>}

      <div className="stage">
        <PitchCanvas exr={exr} frames={frames} now={now} active={phase === 'recording' || phase === 'countin'} version={version} octaveShift={result?.rec.analysis.octaveShift ?? 0} />
        {phase === 'countin' && <div className="countin" aria-live="assertive">{countBeat}</div>}
        <div className="readout" aria-live="off" data-testid="readout">
          {phase === 'recording' && live ? (
            <>
              <span className="readout-note" data-testid="live-note">{live.note}</span>
              <span className="readout-hz">{live.hz.toFixed(1)} Hz</span>
              {live.cents != null && (
                <span className={`readout-cents ${Math.abs(live.cents) <= exr.tolerance ? 'ok' : 'off'}`}>
                  {live.cents > 0 ? '+' : ''}{Math.round(live.cents)} cents {Math.abs(live.cents) <= exr.tolerance ? '' : live.cents < 0 ? '↑ go higher' : '↓ go lower'}
                </span>
              )}
            </>
          ) : phase === 'recording' ? <span className="muted">Listening… {spec.kind === 'rhythm' ? 'say “ta” on each marker' : 'sing when you are ready'}</span>
            : phase === 'countin' ? <span className="muted">Count-in…</span>
            : phase === 'analyzing' ? <span className="muted">Analysing your take…</span>
            : phase === 'starting' ? <span className="muted">Starting the microphone…</span>
            : <span className="muted">{result ? 'Your take is shown above.' : 'Your voice will appear here as a line.'}</span>}
        </div>
      </div>

      <div className="controls">
        {canListen && (
          <button className="btn" onClick={() => void listen(1)} disabled={busy} data-testid="listen">
            {playing ? '♪ Playing…' : spec.kind === 'free' ? `▶ ${listenLabel ?? 'Listen'}` : spec.referenceLabel ? '▶ Reference melody' : '▶ Listen'}
          </button>
        )}
        {onListen && spec.kind !== 'free' && <button className="btn" onClick={() => void listen(-1)} disabled={busy} data-testid="listen-video">▶ {listenLabel ?? 'Original'}</button>}
        {canListen && exr.timed && <button className="btn" onClick={() => void listen(0.7)} disabled={busy}>▶ Slow</button>}
        {phase === 'recording' || phase === 'countin'
          ? <button className="btn record recording" onClick={stop} data-testid="stop" aria-label="Stop recording"><span className="dot" /> Stop</button>
          : <button className="btn record" onClick={() => void record()} disabled={busy} data-testid="record" aria-label={result ? 'Record another take' : 'Start recording'}>
              <span className="dot" /> {result ? 'Try again' : 'Record'}
            </button>}
      </div>
      {canListen && spec.kind !== 'free' && <p className="small muted center">Reference sounds are synthesizer tones marking the pitch — not a human voice.{state.settings.headphones ? ' Guide audio plays while you record (headphones mode).' : ''}</p>}
      {spec.tip && phase !== 'result' && <p className="tip"><strong>Tip:</strong> {spec.tip}</p>}

      {micError && <div className="banner bad" role="alert" data-testid="mic-error"><strong>Microphone problem.</strong> {micError}</div>}
      {notice && <div className="banner info" role="status">{notice}</div>}
      {store.storageError && <div className="banner bad" role="alert">{store.storageError}</div>}
      {phase === 'result' && result && <ResultCard rec={result.rec} exr={exr} audioUrl={result.audioUrl} levelChange={result.change} best={result.best} bestAudio={result.bestAudio} />}
    </div>
  );
}

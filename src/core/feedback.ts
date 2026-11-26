/**
 * Rule-based coaching feedback. Every sentence tagged "measured" is built from numbers in the
 * Analysis object; tips are general practice advice and are labelled as such in the UI.
 * Nothing here claims to detect tension, breath support, resonance or vocal health.
 */
import { noteName } from '../audio/notes';
import type { Analysis, AttemptRecord, Exercise, Feedback, FeedbackPoint, NoteResult, SkillId } from './types';

const n0 = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : String(Math.round(x)));
const dir = (c: number) => (c < 0 ? 'flat (below)' : 'sharp (above)');

function describeOffset(c: number, n: NoteResult): string {
  const a = Math.abs(c);
  if (a <= 10) return `centred on ${n.label} (${c >= 0 ? '+' : ''}${n0(c)} cents)`;
  if (a <= 25) return `slightly ${dir(c)} of ${n.label}, by ${n0(a)} cents`;
  if (a <= 70) return `${dir(c)} of ${n.label} by ${n0(a)} cents — roughly ${a < 40 ? 'a third' : 'half'} of a semitone`;
  const sungName = noteName(n.targetMidi + c / 100);
  return `${n0(a)} cents ${c < 0 ? 'below' : 'above'} ${n.label} — closer to ${sungName} than to the target`;
}

export function buildFeedback(exr: Exercise, a: Analysis, prev?: AttemptRecord | null): Feedback {
  const pts: FeedbackPoint[] = [];
  const add = (type: FeedbackPoint['type'], text: string) => pts.push({ type, text });
  let headline = '';
  let focus: SkillId | null = null;
  const kind = a.kind;

  if (!a.reliable) {
    a.quality.notes.forEach((t) => add('caution', t));
    add('tip', kind === 'rhythm'
      ? 'Make each “ta” short and clear, a little louder than the room, and try again.'
      : 'Find a quieter spot or move closer to the microphone, sing a clear “ahh” at a comfortable volume, and try again.');
    return { headline: 'I could not measure that take reliably', points: pts, focus: null };
  }
  a.quality.notes.forEach((t) => add('caution', t));

  if (kind === 'free') {
    headline = 'Your voice in this section';
    add('caution', 'There is no reference melody for this section, so I cannot tell whether these were the song’s notes or how in tune you were. Add the swaras or note names (or an authorised MIDI file) to get a real comparison.');
    if (a.range && a.segments) {
      const segs = a.segments;
      const names = segs.filter((s) => s.dur >= 0.25).map((s) => noteName(s.midi));
      const distinct = [...new Set(names)];
      add('measured', `You sang between about ${noteName(a.range.lowMidi)} and ${noteName(a.range.highMidi)} (${Math.round(a.range.spanSemis)} semitones), holding ${names.length} clear note${names.length === 1 ? '' : 's'}${distinct.length ? `: ${names.slice(0, 16).join(' ')}${names.length > 16 ? ' …' : ''}` : ''}.`);
      add('measured', `Your voice was sounding for about ${Math.round(100 * a.quality.voicedRatio)}% of the recording. Longest held note: ${(a.summary.heldSec ?? 0).toFixed(1)} s.`);
      const st = a.summary.stabilityCents;
      if (st != null && Number.isFinite(st)) {
        if (st > 25) { add('measured', `On your longer notes, pitch wavered by about ±${n0(st)} cents.`); focus = 'stability'; add('tip', 'Steadier long notes come from even air and medium-soft volume. Try the Steady note exercise in Practice Studio, then come back to this line.'); }
        else add('good', `Your longer notes were steady (about ±${n0(st)} cents).`);
      }
      if (a.range.spanSemis >= 10) add('tip', 'This line covers a wide range. If the top feels strained, lower the key or practise the high part slowly first.');
    }
    return { headline, points: pts, focus };
  }

  if (kind === 'range' && a.range) {
    headline = 'Comfortable notes recorded';
    add('measured', `Your voice moved between about ${noteName(a.range.lowMidi)} and ${noteName(a.range.highMidi)}, centred near ${noteName(a.range.medianMidi)}.`);
    add('tip', 'Exercises will be placed inside this span. This is a snapshot of what felt easy today, not a verdict on your voice type or full range.');
  } else if (kind === 'glide' && a.range) {
    const span = a.range.spanSemis;
    headline = a.pass ? 'Smooth glide covered' : 'Glide a little further';
    add('measured', `Your slide covered about ${n0(span)} semitones (${noteName(a.range.lowMidi)} to ${noteName(a.range.highMidi)}); the goal was ${exr.spec.minSpan ?? 5}.`);
    if (!a.pass) add('tip', 'Start a touch lower and let the pitch rise slowly, like a question, staying quiet and relaxed.');
  } else if (kind === 'rhythm' && a.rhythm) {
    const r = a.rhythm;
    headline = a.scores.overall >= 85 ? 'Solid, even timing' : a.pass ? 'Mostly even timing' : 'Timing needs evening out';
    add('measured', `I detected ${r.matched} of ${r.expected} beats. Your sounds landed within about ±${n0(r.jitterMs)} ms of an even pulse.`);
    if (r.extra > 0) add('measured', `There ${r.extra === 1 ? 'was 1 extra sound' : `were ${r.extra} extra sounds`} between beats.`);
    if (Math.abs(r.trendMsPerBeat) >= 8) {
      add('measured', r.trendMsPerBeat < 0
        ? `You gradually got earlier — rushing by about ${n0(-r.trendMsPerBeat)} ms per beat.`
        : `You gradually got later — dragging by about ${n0(r.trendMsPerBeat)} ms per beat.`);
      add('tip', r.trendMsPerBeat < 0 ? 'Feel the space between beats; breathe out slowly and wait for each one.' : 'Keep a small body movement (a nod or tap) going so the pulse carries you forward.');
    }
    if (r.absoluteOffsetMs != null) {
      const ab = r.absoluteOffsetMs;
      add(Math.abs(ab) <= 50 ? 'good' : 'measured', `With your device’s measured delay (${n0(exr.deviceLatencyMs)} ms) removed, you were on average ${Math.abs(ab) <= 15 ? 'right on the beat' : `${n0(Math.abs(ab))} ms ${ab < 0 ? 'early (ahead of the beat)' : 'late (behind the beat)'}`}.`);
    } else add('caution', `You were a constant ${n0(r.meanOffsetMs)} ms from the grid. That includes your device’s audio delay, which I cannot separate out, so it is not scored. Calibrate the delay in Settings to get this scored.`);
    if (!a.pass) { focus = 'rhythm'; add('tip', 'Try again while tapping your hand on your leg with each “ta”. Even spacing is the goal.'); }
  } else if (a.notes.length === 1) {
    const n = a.notes[0];
    const med = n.medianCents;
    headline = Math.abs(med) <= 15 && (a.scores.stability ?? 0) >= 70 ? 'On pitch and steady'
      : Math.abs(med) <= 25 ? 'Close to the note' : med < 0 ? 'Below the target note' : 'Above the target note';
    if (a.octaveShift !== 0) {
      add('measured', `You sang ${n.label.replace(/\d+$/, '')} ${Math.abs(a.octaveShift)} octave${Math.abs(a.octaveShift) > 1 ? 's' : ''} ${a.octaveShift < 0 ? 'lower' : 'higher'} than the reference. That is the same note name, so I scored your tuning within that octave.`);
    }
    add('measured', `Your target was ${n.label}. Overall you were ${describeOffset(med, n)}, and ${n0(n.inTunePct)}% of the take was within ±${exr.tolerance} cents.`);
    if (Number.isFinite(n.firstHalfCents) && Math.abs(n.firstHalfCents - n.secondHalfCents) >= 15) {
      const better = Math.abs(n.secondHalfCents) < Math.abs(n.firstHalfCents);
      add('measured', `In the first half you were ${n0(Math.abs(n.firstHalfCents))} cents ${n.firstHalfCents < 0 ? 'flat' : 'sharp'}; in the second half ${n0(Math.abs(n.secondHalfCents))} cents ${n.secondHalfCents < 0 ? 'flat' : 'sharp'} — you ${better ? 'moved closer to the note as you went' : 'started closer and then moved away'}.`);
    }
    if (n.vibrato) add('measured', `I heard a regular vibrato on this note (about ${n.vibrato.rateHz.toFixed(1)} Hz, ±${n0(n.vibrato.depthCents)} cents). Tuning and steadiness were measured on its centre, so the vibrato itself is not counted as wobble.`);
    else if (n.centreLine) add('measured', 'Ornament-tolerant scoring was on: oscillations around the swara were averaged before scoring. Vocalis does not judge whether a gamaka is correct for the raga.');
    if (n.stabilityCents > 25) add('measured', `Once settled, your pitch wavered by about ±${n0(n.stabilityCents)} cents.`);
    else if (Number.isFinite(n.stabilityCents)) add('good', `Your pitch held steady within about ±${n0(n.stabilityCents)} cents.`);
    if (Math.abs(n.driftCentsPerSec) >= 8) add('measured', `The note slid ${n.driftCentsPerSec < 0 ? 'downward' : 'upward'} at about ${n0(Math.abs(n.driftCentsPerSec))} cents per second.`);
    if (kind === 'sustain') {
      add('measured', `Longest steady stretch: ${n.heldSec.toFixed(1)} s of the ${exr.spec.holdSec ?? 4} s goal.`);
      if ((a.scores.duration ?? 0) < 80) add('tip', 'Take an unhurried breath first and use a softer volume so the air lasts. Stop if it feels like squeezing.');
    }
    if (Math.abs(med) > 25) {
      focus = 'pitch';
      add('tip', med < 0
        ? 'Listen to the reference again, hum it gently, then sing while imagining the note a little higher than feels natural.'
        : 'Listen again and start softly; let the note settle downward into the reference rather than pushing up to it.');
    } else if ((a.scores.stability ?? 100) < 60) {
      focus = 'stability';
      add('tip', n.driftCentsPerSec <= -8
        ? 'Notes often sink as the breath runs low. Try a shorter hold at a softer volume and keep the ending as bright as the beginning.'
        : 'Try a softer, even volume and watch the line: aim to draw it as flat as you can.');
    }
  } else if (a.notes.length > 1) {
    const missed = a.notes.filter((n) => n.frames < 3);
    const sung = a.notes.filter((n) => n.frames >= 3);
    const off = sung.filter((n) => Math.abs(n.medianCents) > exr.tolerance).sort((x, y) => Math.abs(y.medianCents) - Math.abs(x.medianCents));
    const good = sung.length - off.length;
    headline = a.scores.overall >= 85 ? 'Accurate and in time' : a.pass ? 'Good — a few notes to polish' : 'Let’s tighten this pattern';
    if (a.octaveShift !== 0) add('measured', `You sang the pattern ${Math.abs(a.octaveShift)} octave${Math.abs(a.octaveShift) > 1 ? 's' : ''} ${a.octaveShift < 0 ? 'lower' : 'higher'} than written; tuning is scored within that octave.`);
    add('measured', `${good} of ${a.notes.length} notes were within ±${exr.tolerance} cents. Average distance from the targets: ${n0(a.summary.meanAbsCents)} cents.`);
    const vib = a.notes.filter((n) => n.vibrato);
    if (vib.length) add('measured', `Vibrato was detected on ${vib.length} note${vib.length > 1 ? 's' : ''}; those were measured on the centre of the vibrato.`);
    else if (a.notes.some((n) => n.centreLine)) add('measured', 'Ornament-tolerant scoring was on: oscillations around each swara were averaged before scoring. Vocalis does not judge whether a gamaka is correct for the raga.');
    if (off.length) add('measured', `Furthest off: ${off.slice(0, 3).map((n) => `${n.label} (${n0(Math.abs(n.medianCents))} cents ${n.medianCents < 0 ? 'flat' : 'sharp'})`).join(', ')}.`);
    if (missed.length) add('measured', `No steady pitch was detected on ${missed.length === 1 ? 'one note' : `${missed.length} notes`} (${missed.slice(0, 4).map((n) => n.label).join(', ')}).`);
    // Do higher notes run flat / lower notes run sharp?
    const top = Math.max(...a.notes.map((n) => n.targetMidi)), bottom = Math.min(...a.notes.map((n) => n.targetMidi));
    const high = sung.filter((n) => n.targetMidi >= top - 1 && top - bottom >= 3), low = sung.filter((n) => n.targetMidi <= bottom + 1 && top - bottom >= 3);
    const avg = (xs: NoteResult[]) => xs.reduce((s, n) => s + n.medianCents, 0) / (xs.length || 1);
    if (high.length && avg(high) <= -20 && avg(low) > -10) {
      add('measured', `The highest notes ran flat (about ${n0(-avg(high))} cents) while the lower ones were closer.`);
      add('tip', 'Before each upward step, hear the higher note in your head first. Think of stepping up onto it rather than reaching.');
    }
    const timed = a.notes.filter((n) => n.onsetMs != null);
    if (timed.length >= 2) {
      const late = timed.reduce((s, n) => s + Math.abs(n.onsetMs!), 0) / timed.length;
      if (late > 120) add('measured', `Note changes were about ${n0(late)} ms away from the grid on average (measured relative to your own overall delay).`);
      else add('good', `Note changes stayed within about ${n0(late)} ms of the grid.`);
      if (exr.deviceLatencyMs != null) {
        const ab = a.latencyMs - exr.deviceLatencyMs;
        if (Math.abs(ab) >= 60) add('measured', `Overall you entered about ${n0(Math.abs(ab))} ms ${ab > 0 ? 'late' : 'early'} (your device’s measured delay removed).`);
      }
    }
    if ((a.scores.pitch ?? 100) < 65) { focus = sung.length < a.notes.length * 0.7 ? 'pitch' : 'transitions'; add('tip', 'Play the slow version, sing just the first two notes until they lock in, then add one note at a time.'); }
    else if ((a.scores.timing ?? 100) < 60) { focus = 'rhythm'; add('tip', 'Your notes are close; now watch the moving line and change notes exactly as it touches each bar.'); }
  }

  if (prev && prev.analysis.reliable && a.reliable) {
    const d = a.scores.overall - prev.analysis.scores.overall;
    const pe = prev.analysis.summary.meanAbsCents, ce = a.summary.meanAbsCents;
    let t = `Compared with your previous try: score ${prev.analysis.scores.overall} → ${a.scores.overall} (${d >= 0 ? '+' : ''}${d})`;
    if (pe != null && ce != null && Number.isFinite(pe) && Number.isFinite(ce)) t += `, average pitch error ${n0(pe)} → ${n0(ce)} cents`;
    if (prev.analysis.rhythm && a.rhythm) t += `, evenness ±${n0(prev.analysis.rhythm.jitterMs)} → ±${n0(a.rhythm.jitterMs)} ms`;
    add(d > 2 ? 'good' : 'measured', t + '.');
  }
  return { headline: headline || 'Take recorded', points: pts, focus };
}

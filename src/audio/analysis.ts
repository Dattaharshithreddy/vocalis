/**
 * Turns a captured pitch track into measurements and scores.
 * Deterministic and independent of the browser, the UI and any LLM.
 *
 * Scoring (documented in docs/ARCHITECTURE.md and shown in the app):
 *  - pitch:     per note 60% "share of frames within tolerance" + 40% closeness of the median (5c = 100, 100c = 0)
 *  - stability: standard deviation of pitch within a note (8c = 100, 60c = 0). With regular vibrato (4-8 Hz)
 *               or ornament-tolerant swara scoring, measured on the centre line of the oscillation.
 *  - timing:    melody = note arrival vs. the grid (60 ms = 100, 300 ms = 0); rhythm = evenness (20 ms = 100, 120 ms = 0)
 *  - duration:  steady hold time vs. the target hold time
 */
import type { Analysis, Exercise, NoteResult, Quality, RhythmResult, Scores, SungSegment } from '../core/types';
import { hzToMidi } from './notes';
import { cleanTrack, estimateNoiseFloor, mean, median, percentile, std, type Frame } from './track';

export const PASS_SCORE = 70;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lin = (x: number, best: number, worst: number) => 100 * clamp01(1 - (x - best) / (worst - best));

interface CentFrame { t: number; cents: number }

/** Centred moving average over a time window (seconds). */
export function centreLine(F: CentFrame[], win: number): CentFrame[] {
  const out: CentFrame[] = [];
  let lo = 0, hi = 0, sum = 0;
  for (let i = 0; i < F.length; i++) {
    while (hi < F.length && F[hi].t <= F[i].t + win / 2) sum += F[hi++].cents;
    while (F[lo].t < F[i].t - win / 2) sum -= F[lo++].cents;
    out.push({ t: F[i].t, cents: sum / (hi - lo) });
  }
  return out;
}

/**
 * Regular vibrato: the pitch oscillates around a centre at 4–8 Hz with a depth of roughly ±15–150 cents
 * and evenly spaced crossings. Returns null for wobble, drift or noise.
 */
export function detectVibrato(F: CentFrame[]): { rateHz: number; depthCents: number } | null {
  if (F.length < 24) return null;
  const dur = F[F.length - 1].t - F[0].t;
  if (dur < 0.6) return null;
  const c = centreLine(F, 0.2);
  const res = F.map((f, i) => f.cents - c[i].cents);
  const ups: number[] = [];
  for (let i = 1; i < res.length; i++) if (res[i - 1] < 0 && res[i] >= 0) ups.push(F[i].t);
  if (ups.length < 3) return null;
  const periods = ups.slice(1).map((t, i) => t - ups[i]);
  const p = median(periods);
  const rateHz = 1 / p;
  const cv = std(periods) / mean(periods);
  const depthCents = Math.SQRT2 * std(res);
  if (rateHz < 4 || rateHz > 8.5 || cv > 0.35 || depthCents < 12 || depthCents > 150) return null;
  return { rateHz, depthCents };
}

function noteMetrics(F0: CentFrame[], tolerance: number, ornamentTolerant = false): Omit<NoteResult, 'label' | 'targetMidi' | 'voicedPct' | 'onsetMs' | 'heldSec'> {
  if (F0.length < 3) {
    return { frames: F0.length, medianCents: NaN, meanAbsCents: NaN, inTunePct: 0, stabilityCents: NaN, driftCentsPerSec: 0, firstHalfCents: NaN, secondHalfCents: NaN };
  }
  // Skip the attack when judging steadiness: voices normally scoop into a note.
  const settled0 = F0.length >= 10 ? F0.filter((f) => f.t >= F0[0].t + 0.15) : F0;
  const vibrato = detectVibrato(settled0);
  // With regular vibrato (or ornament-tolerant swara scoring) the ear hears the centre of the oscillation,
  // so tuning and steadiness are measured on the centre line rather than on every wiggle.
  const useCentre = !!vibrato || (ornamentTolerant && F0.length >= 12);
  const F = useCentre ? centreLine(F0, vibrato ? 1 / vibrato.rateHz : 0.35) : F0;
  const cents = F.map((f) => f.cents);
  const t0 = F[0].t;
  const settled = F.length >= 10 ? F.filter((f) => f.t >= t0 + 0.15) : F;
  const sc = settled.map((f) => f.cents);
  let drift = 0;
  const span = settled.length ? settled[settled.length - 1].t - settled[0].t : 0;
  if (span >= 0.8) {
    const mt = mean(settled.map((f) => f.t)), mc = mean(sc);
    let num = 0, den = 0;
    for (const f of settled) { num += (f.t - mt) * (f.cents - mc); den += (f.t - mt) * (f.t - mt); }
    drift = den > 0 ? num / den : 0;
  }
  const half = F.length >> 1;
  return {
    frames: F.length,
    medianCents: median(cents),
    meanAbsCents: mean(cents.map(Math.abs)),
    inTunePct: (100 * cents.filter((c) => Math.abs(c) <= tolerance).length) / cents.length,
    stabilityCents: std(sc),
    driftCentsPerSec: drift,
    firstHalfCents: median(cents.slice(0, half)),
    secondHalfCents: median(cents.slice(half)),
    vibrato, centreLine: useCentre,
  };
}

function longestRun(voiced: Frame[], maxGap = 0.15): Frame[] {
  let best: Frame[] = [], cur: Frame[] = [];
  for (const f of voiced) {
    if (cur.length && f.t - cur[cur.length - 1].t > maxGap) { if (runLen(cur) > runLen(best)) best = cur; cur = []; }
    cur.push(f);
  }
  return runLen(cur) > runLen(best) ? cur : best;
}
const runLen = (r: Frame[]) => (r.length > 1 ? r[r.length - 1].t - r[0].t : 0);

function assessQuality(raw: Frame[], frames: Frame[], noiseFloor: number, needsPitch: boolean): Quality {
  const voiced = frames.filter((f) => f.hz != null);
  const dts: number[] = [];
  for (let i = 1; i < raw.length; i++) dts.push((raw[i].t - raw[i - 1].t) * 1000);
  const frameMs = dts.length ? median(dts) : 0;
  const meanClarity = voiced.length ? mean(voiced.map((f) => f.clarity)) : 0;
  const voiceRms = voiced.length ? median(voiced.map((f) => f.rms)) : 0;
  const snrDb = voiced.length && noiseFloor > 1e-4 ? 20 * Math.log10(voiceRms / noiseFloor) : null;
  const loud = raw.filter((f) => f.rms > 0.02);
  const clippedPct = loud.length ? (100 * loud.filter((f) => f.peak >= 0.985).length) / loud.length : 0;
  const notes: string[] = [];
  let level = 0; // 0 high, 1 medium, 2 low
  if (needsPitch && voiced.length < 12) {
    level = 2;
    notes.push(raw.some((f) => f.rms > 0.02)
      ? 'I heard sound but could not find a steady sung pitch in it, so I am not scoring this take.'
      : 'I could barely hear anything. Check that the right microphone is selected and sing a little closer to it.');
  }
  if (snrDb != null && snrDb < 6) { level = 2; notes.push('Background noise was almost as loud as your voice, so these numbers are not trustworthy.'); }
  else if (snrDb != null && snrDb < 12) { level = Math.max(level, 1); notes.push('There was noticeable background noise; treat small differences in the numbers with caution.'); }
  if (voiced.length >= 12 && meanClarity < 0.85) { level = Math.max(level, 1); notes.push('The signal was breathy or noisy, which makes pitch estimates less certain.'); }
  if (clippedPct > 5) { level = Math.max(level, 1); notes.push('The microphone input was distorting (too loud or too close). Move back a little.'); }
  if (frameMs > 45) { level = Math.max(level, 1); notes.push('This device analysed audio slowly during the take, so timing measurements are coarser than usual.'); }
  return {
    voicedFrames: voiced.length,
    voicedRatio: frames.length ? voiced.length / frames.length : 0,
    meanClarity, noiseFloor, snrDb, clippedPct, frameMs,
    confidence: level === 0 ? 'high' : level === 1 ? 'medium' : 'low',
    notes,
  };
}

/** Energy-rise onset detection on the short-window RMS envelope. */
export function detectOnsets(raw: Frame[], noiseFloor: number): number[] {
  if (raw.length < 4) return [];
  const env = raw.map((f) => f.onsetRms);
  const thr = Math.max(noiseFloor * 3, 0.25 * percentile(env, 95), 0.01);
  const onsets: number[] = [];
  let armed = true;
  for (let i = 0; i < raw.length; i++) {
    if (armed && env[i] >= thr && (!onsets.length || raw[i].t - onsets[onsets.length - 1] >= 0.12)) {
      onsets.push(raw[i].t);
      armed = false;
    } else if (!armed && env[i] < thr * 0.6) armed = true;
  }
  return onsets;
}

function analyzeRhythm(raw: Frame[], beatTimes: number[], noiseFloor: number): RhythmResult {
  const onsets = detectOnsets(raw, noiseFloor);
  let minGap = Infinity;
  for (let i = 1; i < beatTimes.length; i++) minGap = Math.min(minGap, beatTimes[i] - beatTimes[i - 1]);
  if (!Number.isFinite(minGap)) minGap = 1;
  // Constant delay first (reaction + device latency), then match each beat to its nearest onset.
  const rough = onsets.map((o) => {
    let b = beatTimes[0];
    for (const bt of beatTimes) if (Math.abs(o - bt) < Math.abs(o - b)) b = bt;
    return o - b;
  }).filter((d) => Math.abs(d) < 0.6 * minGap);
  const delay = rough.length ? median(rough) : 0;
  const used = new Set<number>();
  const offs: { beat: number; ms: number }[] = [];
  beatTimes.forEach((bt, bi) => {
    let best = -1;
    onsets.forEach((o, oi) => {
      if (used.has(oi)) return;
      const d = Math.abs(o - delay - bt);
      if (d <= 0.45 * minGap && (best < 0 || d < Math.abs(onsets[best] - delay - bt))) best = oi;
    });
    if (best >= 0) { used.add(best); offs.push({ beat: bi, ms: (onsets[best] - delay - bt) * 1000 }); }
  });
  const ms = offs.map((o) => o.ms);
  let trend = 0;
  if (offs.length >= 4) {
    const mb = mean(offs.map((o) => o.beat)), mm = mean(ms);
    let num = 0, den = 0;
    for (const o of offs) { num += (o.beat - mb) * (o.ms - mm); den += (o.beat - mb) * (o.beat - mb); }
    trend = den > 0 ? num / den : 0;
  }
  return {
    expected: beatTimes.length, matched: offs.length, extra: onsets.length - offs.length,
    offsetsMs: ms.map((x) => Math.round(x)), meanOffsetMs: delay * 1000, jitterMs: std(ms), trendMsPerBeat: trend,
  };
}

/**
 * Split a cleaned pitch track into the notes the singer held: runs of voiced frames that stay
 * within about ±60 cents of their running median, at least 150 ms long.
 */
export function segmentNotes(frames: Frame[]): SungSegment[] {
  const out: SungSegment[] = [];
  let run: { t: number; m: number }[] = [];
  const flush = () => {
    if (run.length >= 3) {
      const dur = run[run.length - 1].t - run[0].t;
      if (dur >= 0.15) {
        const mid = median(run.map((r) => r.m));
        const settled = run.length >= 10 ? run.slice(Math.min(6, Math.floor(run.length / 4))) : run;
        out.push({ midi: mid, start: run[0].t, dur, stabilityCents: std(settled.map((r) => (r.m - mid) * 100)) });
      }
    }
    run = [];
  };
  for (const f of frames) {
    if (f.hz == null) { if (run.length && f.t - run[run.length - 1].t > 0.12) flush(); continue; }
    const m = hzToMidi(f.hz);
    if (run.length && Math.abs(m - median(run.slice(-8).map((r) => r.m))) > 0.6) flush();
    run.push({ t: f.t, m });
  }
  flush();
  return out;
}

export function analyze(ex: Exercise, raw: Frame[]): Analysis {
  const kind = ex.spec.kind;
  const rawFloor = estimateNoiseFloor(raw);
  const pitchedRms = raw.filter((f) => f.hz != null).map((f) => f.rms);
  // If the singer never stopped, the quietest frames are still voice: don't mistake that for noise.
  const noiseFloor = pitchedRms.length && rawFloor > 0.25 * median(pitchedRms) ? 0 : rawFloor;
  const frames = cleanTrack(raw, { noiseFloor });
  const voiced = frames.filter((f) => f.hz != null);
  const quality = assessQuality(raw, frames, noiseFloor, kind !== 'rhythm');
  if (ex.spec.bleedRisk) {
    // The microphone may have picked up the song playing through the speakers; we cannot separate the two.
    quality.notes.push('The video was playing through your speakers while you recorded, so some of what I measured may be the recording rather than your voice. Use headphones for sing-along takes, or use “Listen, then sing”.');
    if (quality.confidence === 'high') quality.confidence = 'medium';
  }
  const tol = ex.tolerance;
  const scores: Scores = { pitch: null, stability: null, timing: null, duration: null, overall: 0 };
  const result: Analysis = {
    kind, reliable: quality.confidence !== 'low', quality, notes: [], octaveShift: 0, latencyMs: 0, scores,
    summary: { medianCents: null, meanAbsCents: null, inTunePct: null, stabilityCents: null, heldSec: null }, pass: false,
  };

  if (kind === 'rhythm') {
    const r = analyzeRhythm(raw, ex.beatTimes, noiseFloor);
    result.rhythm = r;
    result.latencyMs = r.meanOffsetMs;
    if (r.matched < Math.max(2, Math.ceil(r.expected / 2))) {
      result.reliable = false;
      quality.confidence = 'low';
      quality.notes.push(`I only detected ${r.matched} of ${r.expected} clear sound starts. Use a crisp "ta" for each beat.`);
    }
    const jitterScore = r.matched >= 2 ? lin(r.jitterMs, 20, 120) : 0;
    scores.timing = Math.max(0, jitterScore * (r.matched / r.expected) - Math.min(20, 5 * Math.max(0, r.extra)));
    if (ex.deviceLatencyMs != null && r.matched >= 2) {
      // Device delay known: what is left of the constant offset is the singer's own early/late placement.
      r.absoluteOffsetMs = r.meanOffsetMs - ex.deviceLatencyMs;
      scores.timing = Math.max(0, scores.timing - Math.min(30, Math.max(0, (Math.abs(r.absoluteOffsetMs) - 50) / 5)));
    }
    scores.overall = scores.timing;
  } else if (kind === 'free') {
    // No reference melody: describe the voice only. Nothing is compared with a target and nothing is scored.
    if (voiced.length >= 12) {
      const m = voiced.map((f) => hzToMidi(f.hz!));
      const low = percentile(m, 5), high = percentile(m, 95);
      result.range = { lowMidi: low, highMidi: high, medianMidi: median(m), spanSemis: high - low };
      const segs = segmentNotes(frames);
      result.segments = segs;
      const steady = segs.filter((s) => s.dur >= 0.4);
      result.summary = {
        medianCents: null, meanAbsCents: null, inTunePct: null,
        stabilityCents: steady.length ? mean(steady.map((s) => s.stabilityCents)) : null,
        heldSec: segs.length ? Math.max(...segs.map((s) => s.dur)) : 0,
      };
    }
  } else if (kind === 'glide' || kind === 'range') {
    if (voiced.length >= 12) {
      const m = voiced.map((f) => hzToMidi(f.hz!));
      const low = percentile(m, 5), high = percentile(m, 95);
      result.range = { lowMidi: low, highMidi: high, medianMidi: median(m), spanSemis: high - low };
      scores.overall = kind === 'glide' ? 100 * clamp01((high - low) / (ex.spec.minSpan ?? 5)) : 100;
    }
  } else if (!ex.timed) {
    // Single free-timed target (match / sustain).
    const target = ex.targets[0];
    if (voiced.length >= 3) {
      const rawDiff = voiced.map((f) => hzToMidi(f.hz!) - target.midi);
      result.octaveShift = Math.round(median(rawDiff) / 12);
      const toCents = (f: Frame) => ({ t: f.t, cents: (hzToMidi(f.hz!) - target.midi - 12 * result.octaveShift) * 100 });
      const all = voiced.map(toCents);
      const run = longestRun(voiced);
      const orn = !!ex.ornamentTolerant;
      const m = noteMetrics(all, tol, orn);
      const steady = noteMetrics(run.map(toCents), tol, orn);
      const heldSec = runLen(run);
      result.notes = [{
        label: target.label, targetMidi: target.midi, ...m,
        stabilityCents: steady.stabilityCents, driftCentsPerSec: steady.driftCentsPerSec, vibrato: steady.vibrato, centreLine: steady.centreLine,
        voicedPct: 100 * quality.voicedRatio, onsetMs: null, heldSec,
      }];
    }
  } else {
    // Timed melody: find the constant delay that best lines the take up with the grid, then score each note.
    const midiOf = (f: Frame) => hzToMidi(f.hz!);
    const targetAt = (t: number) => ex.targets.find((n) => t >= n.start && t < n.start + n.dur);
    const diffs: number[] = [];
    for (const f of voiced) { const n = targetAt(f.t - 0.1); if (n) diffs.push(midiOf(f) - n.midi); }
    result.octaveShift = diffs.length ? Math.round(median(diffs) / 12) : 0;
    const shift = 12 * result.octaveShift;
    let bestLat = 0, bestHits = -1;
    for (let lat = 0; lat <= 0.3001; lat += 0.02) {
      let hits = 0;
      for (const f of voiced) {
        const n = targetAt(f.t - lat);
        if (n && Math.abs(midiOf(f) - n.midi - shift) * 100 <= tol) hits++;
      }
      if (hits > bestHits) { bestHits = hits; bestLat = lat; }
    }
    result.latencyMs = bestLat * 1000;
    result.notes = ex.targets.map((n) => {
      const s = n.start + bestLat, e = s + n.dur;
      const skip = Math.min(0.15, 0.2 * n.dur);
      const inWin = frames.filter((f) => f.t >= s + skip && f.t < e);
      const F = inWin.filter((f) => f.hz != null).map((f) => ({ t: f.t, cents: (midiOf(f) - n.midi - shift) * 100 }));
      const arrive = voiced.find((f) => f.t >= s - 0.25 * n.dur && f.t < s + 0.6 * n.dur && Math.abs(midiOf(f) - n.midi - shift) <= 1);
      return {
        label: n.label, targetMidi: n.midi, ...noteMetrics(F, tol, !!ex.ornamentTolerant),
        voicedPct: inWin.length ? (100 * F.length) / inWin.length : 0,
        onsetMs: arrive ? (arrive.t - s) * 1000 : null,
        heldSec: F.length > 1 ? F[F.length - 1].t - F[0].t : 0,
      };
    });
  }

  if (result.notes.length) {
    const sung = result.notes.filter((n) => n.frames >= 3);
    const perNotePitch = result.notes.map((n) => (n.frames >= 3 ? 0.6 * n.inTunePct + 0.4 * lin(Math.abs(n.medianCents), 5, 100) : 0));
    scores.pitch = mean(perNotePitch);
    scores.stability = sung.length ? mean(sung.map((n) => lin(n.stabilityCents, 8, 60))) : 0;
    if (sung.length) {
      result.summary = {
        medianCents: median(sung.map((n) => n.medianCents)),
        meanAbsCents: mean(sung.map((n) => n.meanAbsCents)),
        inTunePct: mean(result.notes.map((n) => n.inTunePct)),
        stabilityCents: mean(sung.map((n) => n.stabilityCents)),
        heldSec: Math.max(...sung.map((n) => n.heldSec)),
      };
    }
    if (kind === 'melody') {
      scores.timing = mean(result.notes.map((n) => (n.onsetMs == null ? 0 : lin(Math.abs(n.onsetMs), 60, 300))));
      scores.overall = 0.6 * scores.pitch + 0.15 * scores.stability + 0.25 * scores.timing;
    } else if (kind === 'sustain') {
      const held = result.summary.heldSec ?? 0;
      scores.duration = 100 * clamp01(held / (ex.spec.holdSec ?? 4));
      scores.overall = ex.spec.skill === 'breath'
        ? 0.55 * scores.duration + 0.3 * scores.stability + 0.15 * scores.pitch
        : 0.3 * scores.pitch + 0.45 * scores.stability + 0.25 * scores.duration;
    } else {
      scores.overall = 0.75 * scores.pitch + 0.25 * scores.stability;
    }
  }
  if (!result.reliable && kind !== 'rhythm') scores.overall = 0;
  scores.overall = Math.round(scores.overall);
  result.pass = result.reliable && scores.overall >= PASS_SCORE;
  return result;
}

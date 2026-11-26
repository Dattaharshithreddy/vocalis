/**
 * Device audio-delay calibration. Plays a series of clicks through the speaker and listens for them with the
 * microphone, on the same audio clock the exercises use. The median delay is the device's round-trip latency
 * (output + input). Needs speakers (not headphones) and a quiet room.
 */
import { detectOnsets } from './analysis';
import { MicSession } from './mic';
import { getAudioContext, playClick } from './synth';
import { estimateNoiseFloor, type Frame } from './track';

export interface CalibrationResult { latencyMs: number; spreadMs: number; heard: number; of: number }

/** Pure part (unit-tested): match each scheduled click to the first onset after it (within maxMs). */
export function latencyFromOnsets(clicks: number[], onsets: number[], maxMs = 500): CalibrationResult | null {
  const d: number[] = [];
  for (const c of clicks) {
    const o = onsets.find((x) => x >= c - 0.005 && x - c <= maxMs / 1000);
    if (o != null) d.push((o - c) * 1000);
  }
  if (d.length < Math.ceil(clicks.length * 0.6)) return null;
  const s = [...d].sort((a, b) => a - b);
  const med = s[s.length >> 1];
  const q1 = s[Math.floor(s.length * 0.25)], q3 = s[Math.floor(s.length * 0.75)];
  return { latencyMs: Math.round(med), spreadMs: Math.round(q3 - q1), heard: d.length, of: clicks.length };
}

export async function calibrateLatency(onProgress?: (p: number) => void): Promise<CalibrationResult | null> {
  const ac = await getAudioContext();
  const mic = await MicSession.open();
  try {
    const n = 10, gap = 0.6;
    const t0 = ac.currentTime + 0.6;
    const clicks = Array.from({ length: n }, (_, i) => i * gap);
    clicks.forEach((c) => playClick(ac, t0 + c, true));
    const frames: Frame[] = [];
    const end = t0 + n * gap + 0.6;
    await new Promise<void>((done) => {
      const loop = () => {
        frames.push(mic.readFrame(ac.currentTime - t0));
        onProgress?.(Math.min(1, (ac.currentTime - t0) / (n * gap)));
        if (ac.currentTime < end) requestAnimationFrame(loop); else done();
      };
      loop();
    });
    const onsets = detectOnsets(frames, estimateNoiseFloor(frames));
    return latencyFromOnsets(clicks, onsets);
  } finally { mic.close(); }
}

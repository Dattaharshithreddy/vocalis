// Writes e2e/fixtures/melody.wav: a voice-like melody A3 C4 D4 E4 D4 C4 over a soft accompaniment (22.05 kHz mono).
import { writeFileSync } from 'node:fs';
const SR = 22050, sec = 3.8, out = new Float32Array(Math.round(sec * SR));
const hzOf = (m) => 440 * Math.pow(2, (m - 69) / 12);
for (const [midi, start, dur] of [[57, 0.2, 0.45], [60, 0.7, 0.45], [62, 1.2, 0.45], [64, 1.7, 0.45], [62, 2.2, 0.45], [60, 2.7, 0.7]]) {
  let ph = 0; const s0 = Math.round(start * SR), n = Math.round(dur * SR), hz = hzOf(midi);
  for (let i = 0; i < n; i++) { const t = i / SR; ph += (2 * Math.PI * hz * Math.pow(2, (12 * Math.sin(2 * Math.PI * 5.5 * t)) / 1200)) / SR; const env = Math.min(1, i / (0.04 * SR), (n - i) / (0.05 * SR)); out[s0 + i] += 0.25 * env * (Math.sin(ph) + 0.6 * Math.sin(2 * ph) + 0.35 * Math.sin(3 * ph) + 0.2 * Math.sin(4 * ph)) / 2.15; }
}
for (const m of [45, 52]) { const hz = hzOf(m); for (let i = 0; i < out.length; i++) out[i] += 0.035 * Math.sin((2 * Math.PI * hz * i) / SR); }
const b = Buffer.alloc(44 + out.length * 2);
b.write('RIFF', 0); b.writeUInt32LE(36 + out.length * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(out.length * 2, 40);
out.forEach((v, i) => b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
writeFileSync('e2e/fixtures/melody.wav', b);
console.log('wrote', b.length);

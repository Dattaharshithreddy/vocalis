/**
 * Microphone capture: getUserMedia -> AnalyserNode (time-domain frames for YIN) + MediaRecorder (playback).
 * Audio never leaves the browser.
 */
import { detectPitch, peak, rms } from './pitch';
import { getAudioContext } from './synth';
import type { Frame } from './track';

export type MicErrorKind = 'denied' | 'notfound' | 'insecure' | 'unsupported' | 'busy' | 'failed';
export class MicError extends Error {
  constructor(public kind: MicErrorKind, message: string) { super(message); }
}

export const MIC_HELP: Record<MicErrorKind, string> = {
  denied: 'Microphone access was blocked. Click the microphone or lock icon in your browser’s address bar, allow the microphone for this site, then try again.',
  notfound: 'No microphone was found. Plug one in (or enable the built-in one) and try again.',
  insecure: 'Browsers only allow microphone access on https:// pages or on localhost. Open Vocalis from http://localhost or over HTTPS.',
  unsupported: 'This browser does not support microphone capture. Try a current version of Chrome, Edge, Firefox or Safari.',
  busy: 'The microphone is in use by another application, or could not be started. Close other apps using it and try again.',
  failed: 'Something went wrong while starting the microphone. Please try again.',
};

function classify(e: unknown): MicError {
  const name = (e as { name?: string })?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return new MicError('denied', MIC_HELP.denied);
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return new MicError('notfound', MIC_HELP.notfound);
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return new MicError('busy', MIC_HELP.busy);
  return new MicError('failed', MIC_HELP.failed);
}

export class MicSession {
  private buf: Float32Array<ArrayBuffer>;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private closed = false;

  private constructor(private ac: AudioContext, private stream: MediaStream, private source: MediaStreamAudioSourceNode, private analyser: AnalyserNode) {
    this.buf = new Float32Array(analyser.fftSize);
  }

  static async open(): Promise<MicSession> {
    if (!window.isSecureContext) throw new MicError('insecure', MIC_HELP.insecure);
    if (!navigator.mediaDevices?.getUserMedia) throw new MicError('unsupported', MIC_HELP.unsupported);
    let stream: MediaStream;
    try {
      // Voice-call processing (echo cancel, noise suppression, auto gain) distorts sung pitch, so turn it off.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
    } catch (e) {
      throw classify(e);
    }
    try {
      const ac = await getAudioContext();
      const source = ac.createMediaStreamSource(stream);
      const analyser = ac.createAnalyser();
      // ~43 ms at 48 kHz: long enough for two periods of the lowest sung notes.
      analyser.fftSize = ac.sampleRate > 60000 ? 4096 : 2048;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);
      return new MicSession(ac, stream, source, analyser);
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      throw new MicError('failed', (e as Error)?.message || MIC_HELP.failed);
    }
  }

  get isLive(): boolean {
    return !this.closed && this.stream.getAudioTracks().some((t) => t.readyState === 'live');
  }

  /** Analyse the most recent window. `t` is supplied by the caller's clock. */
  readFrame(t: number): Frame {
    this.analyser.getFloatTimeDomainData(this.buf);
    const est = detectPitch(this.buf, this.ac.sampleRate);
    const tail = Math.max(0, this.buf.length - Math.round(this.ac.sampleRate * 0.012));
    return { t, hz: est.hz, clarity: est.clarity, rms: est.rms, onsetRms: rms(this.buf, tail), peak: peak(this.buf) };
  }

  startRecording(): void {
    this.chunks = [];
    if (typeof MediaRecorder === 'undefined') return; // playback simply unavailable
    try {
      this.recorder = new MediaRecorder(this.stream);
      this.recorder.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
      this.recorder.start();
    } catch {
      this.recorder = null;
    }
  }

  stopRecording(): Promise<Blob | null> {
    const rec = this.recorder;
    this.recorder = null;
    if (!rec || rec.state === 'inactive') return Promise.resolve(null);
    return new Promise((resolve) => {
      rec.onstop = () => resolve(this.chunks.length ? new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' }) : null);
      try { rec.stop(); } catch { resolve(null); }
    });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try { if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop(); } catch { /* ignore */ }
    this.source.disconnect();
    this.stream.getTracks().forEach((t) => t.stop());
  }
}

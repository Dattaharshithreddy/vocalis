import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/index';
import type { LLMProvider } from '../server/providers';
import { initialState, store } from '../src/core/store';
import { decryptState, encryptState, mergeStates, newSyncKey, syncNow, validKey } from '../src/core/sync';
import type { AppState, AttemptRecord } from '../src/core/types';

const take = (id: string, ts: number, score = 80): AttemptRecord => ({
  id, ts, exerciseId: 'match-0-L1', title: 'Match', skill: 'pitch', kind: 'pitch', level: 1, source: 'studio', targetLabel: 'A3', practiceSec: 10,
  analysis: { kind: 'pitch', reliable: true, quality: { voicedFrames: 50, voicedRatio: 0.9, meanClarity: 0.95, noiseFloor: 0, snrDb: 30, clippedPct: 0, frameMs: 16, confidence: 'high', notes: [] }, notes: [], octaveShift: 0, latencyMs: 0, scores: { pitch: score, stability: score, timing: null, duration: null, overall: score }, summary: { medianCents: 0, meanAbsCents: 5, inTunePct: 90, stabilityCents: 5, heldSec: 2 }, pass: score >= 70 },
  feedback: { headline: 'ok', points: [], focus: null },
});
const device = (name: string): AppState => { const s = initialState(); s.onboarded = true; s.profile.name = name; return s; };

describe('sync key and encryption', () => {
  it('creates valid keys and round-trips data; a wrong key cannot decrypt', async () => {
    const k = newSyncKey();
    expect(validKey(k)).toBe(true);
    expect(validKey('hello')).toBe(false);
    const blob = await encryptState(k, { hello: 'Lambodara' });
    expect(blob.data).not.toContain('Lambodara');
    expect(await decryptState(k, blob.iv, blob.data)).toEqual({ hello: 'Lambodara' });
    await expect(decryptState(newSyncKey(), blob.iv, blob.data)).rejects.toBeTruthy();
  });
});

describe('merging progress from two devices', () => {
  it('keeps every take, the best lesson progress, and local settings; deletions stay deleted', () => {
    const phone = device('Phone'), desk = device('Desk');
    phone.attempts = [take('a', 1), take('b', 3)];
    desk.attempts = [take('b', 3), take('c', 2)];
    phone.lessons = { b02: { passes: { x: 2 }, checks: {}, completedAt: null } };
    desk.lessons = { b02: { passes: { x: 1, y: 3 }, checks: { k: true }, completedAt: 50 } };
    phone.settings.latencyMs = 120; desk.settings.latencyMs = 40;
    desk.songs = [{ id: 'user-1', title: 'Old', origin: 'user', style: '', description: '', bpm: 80, swara: true, phrases: [] }];
    phone.tombstones = ['user-1'];
    const m = mergeStates(phone, desk);
    expect(m.attempts.map((a) => a.id)).toEqual(['a', 'c', 'b']);
    expect(m.lessons.b02).toEqual({ passes: { x: 2, y: 3 }, checks: { k: true }, completedAt: 50 });
    expect(m.settings.latencyMs).toBe(120);
    expect(m.songs).toEqual([]);
    expect(m.profile.name).toBe('Phone');
  });
});

describe('end-to-end sync through the server (encrypted at rest)', () => {
  let dir = '', base = '';
  const provider = { name: 'fake', status: async () => ({ ok: false, model: null, detail: 'off' }), coach: async () => ({}) } as unknown as LLMProvider;
  const server = createApp(provider);
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'vocalis-sync-'));
    process.env.VOCALIS_SYNC_DIR = dir;
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    store.updateSettings({ coachServer: base, coachAccessCode: null });
  });
  afterAll(async () => { delete process.env.VOCALIS_SYNC_DIR; await new Promise<void>((r) => server.close(() => r())); rmSync(dir, { recursive: true, force: true }); });

  it('phone uploads, desktop pulls and merges, and the server file holds no readable progress', async () => {
    const key = newSyncKey();
    const phone = device('Phone');
    phone.attempts = [take('phone-take-marker-7781', 10, 91)];
    phone.ytSongs = [{ id: 'yt1', videoId: 'dQw4w9WgXcQ', title: 'Secret Song Title', author: null, titleFromYouTube: false, language: 'te', embeddable: 'yes', sections: [], addedAt: 1, lastPracticedAt: null }];
    const r1 = await syncNow(key, phone);
    expect(r1.ok).toBe(true);
    const desk = device('Desk');
    desk.attempts = [take('d1', 5, 70)];
    const r2 = await syncNow(key, desk);
    expect(r2.ok).toBe(true);
    expect(r2.merged!.attempts.map((a) => a.id).sort()).toEqual(['d1', 'phone-take-marker-7781']);
    expect(r2.merged!.ytSongs[0].title).toBe('Secret Song Title');
    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    const onDisk = readFileSync(join(dir, files[0]), 'utf8');
    expect(onDisk).not.toContain('Secret Song Title');
    expect(onDisk).not.toContain('phone-take-marker');
    // Phone syncs again and now has the desktop's take too.
    const r3 = await syncNow(key, phone);
    expect(r3.merged!.attempts.map((a) => a.id).sort()).toEqual(['d1', 'phone-take-marker-7781']);
  });
  it('a stale upload is refused (409) instead of overwriting another device', async () => {
    const id = 'a'.repeat(64);
    const put = (v: number) => fetch(`${base}/api/sync/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baseVersion: v, iv: 'AAAA', data: 'AAAA' }) });
    expect((await put(0)).status).toBe(200);
    expect((await put(0)).status).toBe(409);
    expect((await put(1)).status).toBe(200);
  });
  it('a different key sees nothing and cannot read the other blob', async () => {
    const r = await syncNow(newSyncKey(), device('Stranger'));
    expect(r.ok).toBe(true);
    expect(r.merged!.attempts).toEqual([]);
  });
});

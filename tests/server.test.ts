/** API server: hosted-coach security (origin allow-list, access code), validation and error mapping. Uses a fake provider — no network. */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/index';
import type { LLMProvider } from '../server/providers';

let calls = 0;
const provider = {
  name: 'fake',
  status: async () => ({ ok: true, model: 'fake-model', detail: 'ready' }),
  coach: async () => { calls++; return { reply: 'ok', points: [] }; },
} as unknown as LLMProvider;

const server = createApp(provider);
let base = '';
beforeAll(async () => { await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r())); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => new Promise<void>((r) => server.close(() => r())));
afterEach(() => { delete process.env.VOCALIS_ACCESS_CODE; delete process.env.VOCALIS_ALLOW_ORIGINS; });

const coach = (headers: Record<string, string> = {}) => fetch(`${base}/api/coach`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ question: 'How do I hold Sa?' }) });

describe('hosted coach security', () => {
  it('without an access code configured, the coach answers (local/desktop use)', async () => {
    const r = await coach();
    expect(r.status).toBe(200);
  });
  it('with VOCALIS_ACCESS_CODE set, requests without the right code are refused and never reach the provider', async () => {
    process.env.VOCALIS_ACCESS_CODE = 'tanpura-42';
    const before = calls;
    expect((await coach()).status).toBe(401);
    expect((await coach({ 'X-Vocalis-Access': 'wrong' })).status).toBe(401);
    expect(calls).toBe(before);
    expect((await coach({ 'X-Vocalis-Access': 'tanpura-42' })).status).toBe(200);
    const h = await (await fetch(`${base}/api/health`)).json();
    expect(h.accessCodeRequired).toBe(true);
  });
  it('cross-origin calls are only allowed for listed origins (e.g. the Android app at https://localhost)', async () => {
    process.env.VOCALIS_ALLOW_ORIGINS = 'https://localhost';
    const ok = await fetch(`${base}/api/coach`, { method: 'OPTIONS', headers: { Origin: 'https://localhost', 'Access-Control-Request-Method': 'POST' } });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://localhost');
    expect(ok.headers.get('access-control-allow-headers')).toMatch(/X-Vocalis-Access/i);
    const evil = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example' } });
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
  });
  it('accepts Kannada as an answer language and rejects unknown ones', async () => {
    const kn = await fetch(`${base}/api/coach`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: 'ಸ ಹೇಗೆ ಹಿಡಿಯುವುದು?', language: 'kn' }) });
    expect(kn.status).toBe(200);
    const bad = await fetch(`${base}/api/coach`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: 'x', language: 'xx' }) });
    expect(bad.status).toBe(400);
  });
});

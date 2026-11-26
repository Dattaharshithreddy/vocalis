/**
 * Vocalis API server. Two jobs:
 *  - keep the AI provider key off the client and proxy coaching requests (text summaries only, never audio);
 *  - serve the built web app in production.
 * Plain node:http to keep the dependency surface small.
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { z } from 'zod/v4';
import { createProvider, describeError, type LLMProvider } from './providers';

// Minimal .env loader (no dependency): KEY=value lines, existing env wins.
// The desktop app points VOCALIS_ENV_FILE at a .env in the user's app-data folder.
const ENV_FILE = process.env.VOCALIS_ENV_FILE || '.env';
if (existsSync(ENV_FILE)) {
  for (const line of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = Number(process.env.PORT) || 8787;
/** Bind address. Unset = all interfaces (as before); the desktop app uses 127.0.0.1 so nothing else on the network can reach it. */
const HOST = process.env.HOST || undefined;
const DIST = resolve(process.env.VOCALIS_DIST || 'dist');
const MAX_BODY = 64 * 1024;

const CoachRequest = z.object({
  question: z.string().trim().min(1).max(2000),
  history: z.array(z.object({ role: z.enum(['user', 'coach']), text: z.string().max(4000) })).max(12).default([]),
  context: z.unknown().nullable().default(null),
  language: z.enum(['en', 'te', 'kn']).default('en'),
});

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

// Simple per-address rate limit so a stray loop cannot burn through an API budget.
const hits = new Map<string, number[]>();
function rateLimited(ip: string, limit = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const xs = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  xs.push(now);
  hits.set(ip, xs);
  return xs.length > limit;
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage, max = MAX_BODY): Promise<string> {
  return new Promise((ok, fail) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > max) { fail(new Error('too-large')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', fail);
  });
}

/**
 * Hosted coach (for the Android app): browsers on other origins may call the API only if their origin is listed in
 * VOCALIS_ALLOW_ORIGINS (comma-separated, e.g. "https://localhost" for the Android app). If VOCALIS_ACCESS_CODE is set,
 * the coach and search endpoints also require it in the X-Vocalis-Access header, so strangers cannot spend your API budget.
 */
function allowedOrigins(): string[] { return (process.env.VOCALIS_ALLOW_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean); }
function accessOk(req: IncomingMessage): boolean {
  const code = process.env.VOCALIS_ACCESS_CODE;
  if (!code) return true;
  const got = String(req.headers['x-vocalis-access'] ?? '');
  const a = Buffer.from(got), b = Buffer.from(code);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createApp(provider: LLMProvider) {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const origin = req.headers.origin;
    if (origin && url.pathname.startsWith('/api/') && allowedOrigins().includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Vocalis-Access');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
      res.setHeader('Access-Control-Max-Age', '600');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    }
    try {
      // ── Encrypted sync storage. The server never sees the key or the content: only an opaque blob per id.
      const sm = /^\/api\/sync\/([0-9a-f]{64})$/.exec(url.pathname);
      if (sm) {
        const dir = process.env.VOCALIS_SYNC_DIR;
        if (!dir) return json(res, 503, { error: 'Sync is not enabled on this server (set VOCALIS_SYNC_DIR).' });
        if (!accessOk(req)) return json(res, 401, { error: 'This Vocalis server needs an access code. Enter it in Settings → Coach server.' });
        if (rateLimited('sync:' + (req.socket.remoteAddress ?? 'unknown'), 30)) return json(res, 429, { error: 'Too many sync requests. Wait a minute.' });
        mkdirSync(dir, { recursive: true });
        const file = join(resolve(dir), sm[1] + '.json');
        const current = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { version: number; iv: string; data: string; updatedAt: number }) : null;
        if (req.method === 'GET') return current ? json(res, 200, current) : json(res, 404, { error: 'Nothing stored for this key yet.' });
        if (req.method === 'PUT') {
          if (!(req.headers['content-type'] ?? '').includes('application/json')) return json(res, 415, { error: 'Send JSON.' });
          let body: { baseVersion?: unknown; iv?: unknown; data?: unknown };
          try { body = JSON.parse(await readBody(req, 4 * 1024 * 1024)); } catch (e) { return json(res, (e as Error).message === 'too-large' ? 413 : 400, { error: 'Invalid body.' }); }
          if (typeof body.iv !== 'string' || typeof body.data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(body.iv + body.data)) return json(res, 400, { error: 'Invalid body.' });
          if (body.baseVersion !== (current?.version ?? 0)) return json(res, 409, { error: 'Changed on another device; pull and merge first.', version: current?.version ?? 0 });
          const next = { version: (current?.version ?? 0) + 1, iv: body.iv, data: body.data, updatedAt: Date.now() };
          writeFileSync(file + '.tmp', JSON.stringify(next));
          renameSync(file + '.tmp', file);
          return json(res, 200, { version: next.version });
        }
        return json(res, 405, { error: 'Method not allowed.' });
      }
      if ((url.pathname === '/api/coach' || url.pathname === '/api/youtube/search') && !accessOk(req)) {
        return json(res, 401, { error: 'This Vocalis server needs an access code. Enter it in Settings → Coach server.' });
      }
      if (url.pathname === '/api/health' && req.method === 'GET') {
        const st = await provider.status();
        return json(res, 200, { ok: true, ai: { available: st.ok, provider: provider.name, model: st.model, detail: st.detail }, youtubeSearch: { available: !!process.env.YOUTUBE_API_KEY }, accessCodeRequired: !!process.env.VOCALIS_ACCESS_CODE, sync: { available: !!process.env.VOCALIS_SYNC_DIR } });
      }
      if (url.pathname === '/api/youtube/search' && req.method === 'GET') {
        const key = process.env.YOUTUBE_API_KEY;
        if (!key) return json(res, 503, { error: 'YouTube search is not configured on this server (set YOUTUBE_API_KEY). You can still paste a YouTube link.' });
        if (rateLimited('yt:' + (req.socket.remoteAddress ?? 'unknown'), 15)) return json(res, 429, { error: 'Too many searches. Wait a minute and try again.' });
        const q = (url.searchParams.get('q') ?? '').trim().slice(0, 120);
        if (q.length < 2) return json(res, 400, { error: 'Type a song name to search.' });
        try {
          // Official YouTube Data API v3. Each search costs 100 quota units (default daily quota: 10,000).
          const api = new URL('https://www.googleapis.com/youtube/v3/search');
          api.search = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '8', q, key }).toString();
          const r = await fetch(api, { signal: AbortSignal.timeout(10_000) });
          if (r.status === 403) return json(res, 503, { error: 'YouTube search quota is used up or the API key is not allowed. Paste a link instead.' });
          if (!r.ok) return json(res, 502, { error: `YouTube search failed (${r.status}).` });
          const data = (await r.json()) as { items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }[] };
          const items = (data.items ?? []).filter((i) => i.id?.videoId).map((i) => ({ videoId: i.id!.videoId!, title: i.snippet?.title ?? '', channel: i.snippet?.channelTitle ?? '' }));
          return json(res, 200, { items });
        } catch (e) {
          console.error('[youtube] search error:', e instanceof Error ? e.name : 'unknown');
          return json(res, 502, { error: 'Could not reach YouTube search.' });
        }
      }
      if (url.pathname === '/api/coach' && req.method === 'POST') {
        if (rateLimited(req.socket.remoteAddress ?? 'unknown')) return json(res, 429, { error: 'Too many requests. Wait a minute and try again.' });
        if (!(req.headers['content-type'] ?? '').includes('application/json')) return json(res, 415, { error: 'Send JSON.' });
        let parsed;
        try { parsed = CoachRequest.safeParse(JSON.parse(await readBody(req))); }
        catch (e) { return json(res, (e as Error).message === 'too-large' ? 413 : 400, { error: 'Invalid request body.' }); }
        if (!parsed.success) return json(res, 400, { error: 'Invalid request.' });
        if (JSON.stringify(parsed.data.context ?? null).length > 40_000) return json(res, 413, { error: 'Context too large.' });
        const st = await provider.status();
        if (!st.ok) return json(res, 503, { error: st.detail });
        try {
          const reply = await provider.coach({ ...parsed.data, context: parsed.data.context ?? null });
          return json(res, 200, { ...reply, source: `AI coach · ${st.model}` });
        } catch (e) {
          // Log the category only: never the learner's message, context or credentials.
          console.error('[coach] provider error:', describeError(e));
          return json(res, 502, { error: describeError(e) });
        }
      }
      if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'Not found.' });

      // Static files (production). Resolve inside DIST only.
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed.' });
      if (!existsSync(DIST)) {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Vocalis API is running. For the web app run `npm run dev` (development) or `npm run build` first (production).');
      }
      let file = normalize(join(DIST, decodeURIComponent(url.pathname)));
      if (!file.startsWith(DIST)) return json(res, 403, { error: 'Forbidden.' });
      if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
      res.writeHead(200, {
        'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin', // YouTube's player needs the embedding origin; paths are never sent
        'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
        // The official YouTube player is allowed (script + iframe); nothing else from outside.
        'Content-Security-Policy': "default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; img-src 'self' data: https://i.ytimg.com; connect-src 'self' https://www.youtube.com https://api.github.com; frame-ancestors 'none'",
        'Cache-Control': file.includes(`${join(DIST, 'assets')}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).pipe(res);
    } catch (e) {
      console.error('[server] unexpected error:', e instanceof Error ? e.message : 'unknown');
      if (!res.headersSent) json(res, 500, { error: 'Server error.' });
    }
  });
}

if (process.env.VITEST === undefined) {
  const provider = createProvider(process.env);
  createApp(provider).listen(PORT, HOST, () => {
    console.log(`[vocalis] server on http://${HOST ?? 'localhost'}:${PORT}`);
    provider.status().then((s) => console.log(s.ok ? `[vocalis] AI coach ready (model: ${s.model})` : `[vocalis] AI coach offline — built-in coach will be used (${s.detail})`));
  });
}

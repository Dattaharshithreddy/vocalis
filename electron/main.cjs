/**
 * Vocalis desktop (Windows/macOS/Linux) — Electron shell around the same web app.
 *
 * Unlike the Android app, the desktop app runs the Vocalis server inside the app, bound to 127.0.0.1 only,
 * so the AI coach and YouTube search work once you put your own keys in the app's .env file
 * (menu: Vocalis → Open API key file). Keys stay in that file on this computer and are never sent to the page.
 */
const { app, BrowserWindow, Menu, dialog, session, shell } = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

// Fixed port: the saved progress (localStorage) belongs to the page's origin, so it must not change between launches.
const PORT = 47831;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const ENV_TEMPLATE = [
  '# Vocalis desktop — optional keys. Remove the # and paste a key after = , save, then restart Vocalis.',
  '# These never leave this computer except in requests to the provider itself.',
  '# ANTHROPIC_API_KEY=',
  '# YOUTUBE_API_KEY=',
  '',
].join('\r\n');

// Tests run against a throwaway profile so they never touch your real progress.
if (process.env.VOCALIS_USER_DATA) app.setPath('userData', process.env.VOCALIS_USER_DATA);
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
const envFile = () => path.join(app.getPath('userData'), '.env');

function portInUse() {
  return new Promise((ok) => {
    const req = http.get(`${ORIGIN}/api/health`, { timeout: 800 }, (res) => { res.resume(); ok(true); });
    req.on('error', () => ok(false));
    req.on('timeout', () => { req.destroy(); ok(false); });
  });
}

async function waitForServer(ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await portInUse()) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

function startServer() {
  if (!fs.existsSync(envFile())) {
    fs.mkdirSync(path.dirname(envFile()), { recursive: true });
    fs.writeFileSync(envFile(), ENV_TEMPLATE);
  }
  process.env.PORT = String(PORT);
  process.env.HOST = '127.0.0.1';
  process.env.VOCALIS_DIST = path.join(__dirname, '..', 'dist');
  process.env.VOCALIS_ENV_FILE = envFile();
  require('./server.cjs'); // bundled from server/index.ts by `npm run desktop:build`
}

function createWindow() {
  win = new BrowserWindow({
    width: 1240, height: 860, minWidth: 380, minHeight: 560,
    title: 'Vocalis', backgroundColor: '#0f0b1e', autoHideMenuBar: false,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  // Links that leave the app (e.g. "Watch on YouTube") open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(ORIGIN)) { e.preventDefault(); if (/^https:\/\//.test(url)) void shell.openExternal(url); }
  });
  void win.loadURL(`${ORIGIN}/`);
}

function buildMenu() {
  const nav = (dir) => () => { const h = win?.webContents.navigationHistory; if (dir < 0 ? h?.canGoBack() : h?.canGoForward()) dir < 0 ? h.goBack() : h.goForward(); };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Vocalis', submenu: [
      { label: 'Open API key file (.env)', click: () => void shell.openPath(envFile()) },
      { label: 'Open data folder', click: () => void shell.openPath(app.getPath('userData')) },
      { type: 'separator' },
      { role: 'quit' },
    ] },
    { label: 'Go', submenu: [
      { label: 'Back', accelerator: 'Alt+Left', click: nav(-1) },
      { label: 'Forward', accelerator: 'Alt+Right', click: nav(1) },
      { label: 'Home', accelerator: 'Alt+Home', click: () => void win?.loadURL(`${ORIGIN}/#/home`) },
    ] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { label: 'Help', submenu: [{ label: 'Vocalis on GitHub', click: () => void shell.openExternal('https://github.com/Dattaharshithreddy/vocalis') }] },
  ]));
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(async () => {
  // Microphone (audio only) and practice-reminder notifications, only for Vocalis's own page. Nothing else.
  const ours = (url) => typeof url === 'string' && url.startsWith(ORIGIN);
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
    const audioOnly = permission === 'media' && (details.mediaTypes ?? []).every((t) => t === 'audio');
    cb((audioOnly || permission === 'notifications') && ours(details.requestingUrl ?? wc.getURL()));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => (permission === 'media' || permission === 'notifications') && ours(origin + '/'));

  if (await portInUse()) {
    dialog.showErrorBox('Vocalis', `Port ${PORT} is already in use (is Vocalis already running in another window?). Close it and try again.`);
    app.quit();
    return;
  }
  try { startServer(); } catch (e) {
    dialog.showErrorBox('Vocalis could not start', String(e && e.message ? e.message : e));
    app.quit();
    return;
  }
  if (!(await waitForServer())) {
    dialog.showErrorBox('Vocalis could not start', 'The built-in server did not respond.');
    app.quit();
    return;
  }
  buildMenu();
  createWindow();
});

app.on('window-all-closed', () => app.quit());

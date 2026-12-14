const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = __dirname;
const modsDirectory = () => path.join(app.getPath('appData'), 'SNIPZ', 'mods');
const GAME_EXE_NAME = 'Frankfurt Life Game.exe';
let server;

async function verifyGameIntegrity() {
  const gamePath = app.isPackaged
    ? path.join(process.resourcesPath, 'game', GAME_EXE_NAME)
    : path.join(root, 'release-game', 'win-unpacked', GAME_EXE_NAME);
  const manifestPath = path.join(app.getAppPath(), 'integrity.json');
  let manifest;
  try {
    manifest = JSON.parse(await fs.promises.readFile(manifestPath, 'utf8'));
  } catch {
    return { ok: false, reason: 'SNIPZ Shield: Integritätsmanifest fehlt oder ist ungültig.' };
  }
  if (!manifest || manifest.algorithm !== 'sha256' || typeof manifest.gameSha256 !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(manifest.gameSha256)) {
    return { ok: false, reason: 'SNIPZ Shield: Integritätsmanifest ist fehlerhaft.' };
  }
  let actual;
  try {
    const bytes = await fs.promises.readFile(gamePath);
    actual = crypto.createHash('sha256').update(bytes).digest('hex');
  } catch {
    return { ok: false, reason: 'SNIPZ Shield: Spieldatei fehlt oder kann nicht gelesen werden.' };
  }
  const expectedBuffer = Buffer.from(manifest.gameSha256.toLowerCase(), 'hex');
  const actualBuffer = Buffer.from(actual, 'hex');
  if (!crypto.timingSafeEqual(expectedBuffer, actualBuffer)) {
    return { ok: false, reason: 'SNIPZ Shield: Spieldatei wurde verändert. Spielstart blockiert.' };
  }
  return { ok: true, reason: 'SNIPZ Shield aktiv · Spieldatei unverändert.' };
}

function startLocalServer() {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
      catch { res.writeHead(400).end('Bad request'); return; }
      const relative = pathname === '/' ? 'launcher.html' : pathname.slice(1);
      const file = path.resolve(root, relative);
      if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(err.code === 'ENOENT' ? 404 : 500).end('Not found'); return; }
        res.writeHead(200, {
          'Content-Type': path.extname(file).toLowerCase() === '.html' ? 'text/html; charset=utf-8' : 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
        });
        res.end(data);
      });
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port));
  });
}

function isTrustedLauncher(event) {
  return event.senderFrame && event.senderFrame.url.startsWith('http://127.0.0.1:');
}

ipcMain.handle('snipz:import-mod', async (event) => {
  if (!isTrustedLauncher(event)) throw new Error('Untrusted IPC sender');
  const picked = await dialog.showOpenDialog({
    title: 'SNIPZ Fahrzeug-Mod importieren',
    buttonLabel: 'Mod importieren',
    properties: ['openFile'],
    filters: [{ name: 'SNIPZ Mod JSON', extensions: ['json'] }]
  });
  if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
  const stat = await fs.promises.stat(picked.filePaths[0]);
  if (stat.size > 1048576) throw new Error('Mod-Datei ist zu groß (maximal 1 MB).');
  const mod = JSON.parse(await fs.promises.readFile(picked.filePaths[0], 'utf8'));
  const allowed = new Set(['supra','bmw','silvia','rx7','mustang','350z','e46','gt86','rx8','lancer','challenger','m4','e30','e36','e92','g80','m5']);
  if (!mod || mod.format !== 'snipz-vehicle-mod' || mod.version !== 1) throw new Error('Unbekanntes Mod-Format.');
  if (typeof mod.name !== 'string' || !mod.name.trim() || mod.name.length > 48) throw new Error('Ungültiger Mod-Name.');
  if (!allowed.has(mod.baseCar)) throw new Error('Ungültige Fahrzeug-Basis.');
  if (typeof mod.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(mod.color)) throw new Error('Ungültige Lackfarbe.');
  const id = String(mod.id || mod.name).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (!id) throw new Error('Ungültige Mod-ID.');
  const safe = { format: 'snipz-vehicle-mod', version: 1, id, name: mod.name.trim(), baseCar: mod.baseCar, color: mod.color.toLowerCase() };
  await fs.promises.mkdir(modsDirectory(), { recursive: true });
  await fs.promises.writeFile(path.join(modsDirectory(), id + '.json'), JSON.stringify(safe, null, 2), 'utf8');
  return { imported: true, name: safe.name };
});

ipcMain.handle('snipz:list-mods', async (event) => {
  if (!isTrustedLauncher(event)) throw new Error('Untrusted IPC sender');
  try {
    const names = await fs.promises.readdir(modsDirectory());
    const mods = [];
    for (const name of names.filter(n => n.endsWith('.json')).slice(0, 100)) {
      try {
        const mod = JSON.parse(await fs.promises.readFile(path.join(modsDirectory(), name), 'utf8'));
        if (mod.format === 'snipz-vehicle-mod' && mod.version === 1 && typeof mod.name === 'string') mods.push({ id: mod.id, name: mod.name, baseCar: mod.baseCar, color: mod.color });
      } catch {}
    }
    return mods;
  } catch { return []; }
});

ipcMain.handle('snipz:library', async (event) => {
  if (!isTrustedLauncher(event)) throw new Error('Untrusted IPC sender');
  return {
    serverOnline: true,
    installed: true,
    updateAvailable: false,
    latestVersion: 'NATIVE 3D',
    installedVersion: 'NATIVE 3D',
    game: { id: 'frankfurt-life', name: 'Frankfurt Life', subtitle: '3D City Drive · Native Windows · Arcade Drift', platform: 'Windows x64' }
  };
});

ipcMain.handle('snipz:security-status', async (event) => {
  if (!isTrustedLauncher(event)) throw new Error('Untrusted IPC sender');
  return verifyGameIntegrity();
});

ipcMain.handle('snipz:play-game', async (event) => {
  if (!isTrustedLauncher(event)) throw new Error('Untrusted IPC sender');
  const gamePath = app.isPackaged
    ? path.join(process.resourcesPath, 'game', GAME_EXE_NAME)
    : path.join(root, 'release-game', 'win-unpacked', GAME_EXE_NAME);
  const integrity = await verifyGameIntegrity();
  if (!integrity.ok) throw new Error(integrity.reason);
  const child = spawn(gamePath, [], { detached: true, stdio: 'ignore', windowsHide: false });
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('spawn', resolve);
  });
  child.unref();
  return true;
});

async function createWindow() {
  const baseUrl = await startLocalServer();
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 980, minHeight: 680,
    backgroundColor: '#08090c', autoHideMenuBar: true, title: 'SNIPZ Launcher',
    webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await win.loadURL(baseUrl + '/launcher.html');
}
app.whenReady().then(createWindow).catch((error) => { console.error('SNIPZ Launcher error:', error); app.quit(); });
app.on('window-all-closed', () => { if (server) server.close(); if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { if (server) server.close(); });

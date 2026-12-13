const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const root = __dirname;
const INSTALL_GAME_URL = 'https://github.com/tulixpro/Frankfurt-/actions';
const RELEASE_API = 'https://api.github.com/repos/tulixpro/Frankfurt-/releases/tags/frankfurt-life-latest';
const GAME_EXE_NAME = 'Frankfurt Life Game.exe';
const INSTALLER_ASSET_NAME = 'Frankfurt-Life-Game-Setup.exe';
let server;
let updateInfo = null;
const gameLocationFile = () => path.join(app.getPath('userData'), 'game-location.json');
const versionFile = () => path.join(app.getPath('userData'), 'game-version.json');

function requestBuffer(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const req = https.get(target, { headers: { 'User-Agent': 'SNIPZ-Launcher', 'Accept': 'application/vnd.github+json' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        requestBuffer(new URL(res.headers.location, target).toString(), redirects - 1).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error('Download fehlgeschlagen (HTTP ' + res.statusCode + ').')); return; }
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.setTimeout(30000, () => req.destroy(new Error('Zeitüberschreitung beim Update-Check.')));
    req.on('error', reject);
  });
}

async function getRelease() {
  const raw = await requestBuffer(RELEASE_API);
  const release = JSON.parse(raw.toString('utf8'));
  const asset = (release.assets || []).find(item => item.name === INSTALLER_ASSET_NAME);
  const version = (release.body || '').match(/Build:\s*([a-f0-9]{7,40})/i)?.[1];
  if (!asset || !version || !asset.browser_download_url) throw new Error('Noch kein gültiges Game-Update veröffentlicht.');
  return { version, asset, releaseUrl: release.html_url };
}

function startLocalServer() {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
      catch { res.writeHead(400).end('Bad request'); return; }
      const relative = pathname === '/' ? 'launcher.html' : pathname.replace(/^\\/+/, '');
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

ipcMain.handle('snipz:check-update', async (event) => {
  if (!isTrustedLauncher(event)) throw new Error('Untrusted IPC sender');
  const release = await getRelease();
  updateInfo = release;
  let installedVersion = '';
  try { installedVersion = JSON.parse(await fs.promises.readFile(versionFile(), 'utf8')).version || ''; } catch {}
  return { available: installedVersion !== release.version, version: release.version.slice(0, 7) };
});

ipcMain.handle('snipz:install-update', async (event) => {
  if (!isTrustedLauncher(event)) throw new Error('Untrusted IPC sender');
  const release = updateInfo || await getRelease();
  const tempInstaller = path.join(app.getPath('temp'), INSTALLER_ASSET_NAME);
  const data = await requestBuffer(release.asset.browser_download_url);
  let expectedHash = typeof release.asset.digest === 'string' && release.asset.digest.startsWith('sha256:') ? release.asset.digest.slice(7) : '';
  if (!expectedHash) {
    const checksumAsset = (await (async () => {
      const raw = await requestBuffer(RELEASE_API);
      return JSON.parse(raw.toString('utf8')).assets.find(item => item.name === 'SHA256SUMS.txt');
    })());
    if (checksumAsset) {
      const sums = (await requestBuffer(checksumAsset.browser_download_url)).toString('utf8');
      expectedHash = sums.match(/^([a-f0-9]{64})\\s+Frankfurt-Life-Game-Setup\\.exe$/mi)?.[1] || '';
    }
  }
  if (!expectedHash || crypto.createHash('sha256').update(data).digest('hex').toLowerCase() !== expectedHash.toLowerCase()) {
    throw new Error('Update-Prüfung fehlgeschlagen. Die Datei wurde nicht gestartet.');
  }
  await fs.promises.writeFile(tempInstaller, data, { mode: 0o700 });
  const child = spawn(tempInstaller, [], { detached: false, stdio: 'ignore' });
  child.once('error', async () => { try { await fs.promises.unlink(tempInstaller); } catch {} });
  child.once('close', async (code) => {
    if (code === 0) await fs.promises.writeFile(versionFile(), JSON.stringify({ version: release.version }, null, 2), 'utf8').catch(() => {});
    try { await fs.promises.unlink(tempInstaller); } catch {}
  });
  return true;
});

ipcMain.handle('snipz:install-game', async (event) => {
  if (!isTrustedLauncher(event)) throw new Error('Untrusted IPC sender');
  const result = await shell.openExternal(INSTALL_GAME_URL);
  if (result) throw new Error(result);
  return true;
});

ipcMain.handle('snipz:play-game', async (event) => {
  if (!isTrustedLauncher(event)) throw new Error('Untrusted IPC sender');
  let gamePath = '';
  try {
    const saved = JSON.parse(await fs.promises.readFile(gameLocationFile(), 'utf8'));
    if (typeof saved.path === 'string' && path.basename(saved.path).toLowerCase() === GAME_EXE_NAME.toLowerCase() && fs.existsSync(saved.path)) gamePath = saved.path;
  } catch {}
  if (!gamePath) {
    const selected = await dialog.showOpenDialog({ title: 'Frankfurt Life auswählen', buttonLabel: 'Spiel starten', properties: ['openFile'], filters: [{ name: 'Frankfurt Life Game', extensions: ['exe'] }] });
    if (selected.canceled || !selected.filePaths[0]) return false;
    gamePath = selected.filePaths[0];
    if (path.basename(gamePath).toLowerCase() !== GAME_EXE_NAME.toLowerCase() || !fs.existsSync(gamePath)) throw new Error('Bitte die installierte Datei "' + GAME_EXE_NAME + '" auswählen.');
    await fs.promises.mkdir(path.dirname(gameLocationFile()), { recursive: true });
    await fs.promises.writeFile(gameLocationFile(), JSON.stringify({ path: gamePath }, null, 2), 'utf8');
  }
  const error = await shell.openPath(gamePath);
  if (error) throw new Error(error);
  return true;
});

async function createWindow() {
  const baseUrl = await startLocalServer();
  const win = new BrowserWindow({
    width: 1320, height: 850, minWidth: 760, minHeight: 620,
    backgroundColor: '#090b10', autoHideMenuBar: true, title: 'SNIPZ Launcher',
    webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === INSTALL_GAME_URL || url.startsWith('https://github.com/tulixpro/Frankfurt-/')) shell.openExternal(url);
    return { action: 'deny' };
  });
  await win.loadURL(baseUrl + '/launcher.html');
}
app.whenReady().then(createWindow).catch((error) => { console.error('SNIPZ Launcher error:', error); app.quit(); });
app.on('window-all-closed', () => { if (server) server.close(); if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { if (server) server.close(); });

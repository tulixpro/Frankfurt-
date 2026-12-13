const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const INSTALL_GAME_URL = 'https://github.com/tulixpro/Frankfurt-/actions';
const GAME_EXE_NAME = 'Frankfurt Life Game.exe';
let server;
const gameLocationFile = () => path.join(app.getPath('userData'), 'game-location.json');

function startLocalServer() {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
      catch { res.writeHead(400).end('Bad request'); return; }
      const relative = pathname === '/' ? 'launcher.html' : pathname.replace(/^\/+/, '');
      const file = path.resolve(root, relative);
      if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(err.code === 'ENOENT' ? 404 : 500).end('Not found'); return; }
        res.writeHead(200, {
          'Content-Type': path.extname(file).toLowerCase() === '.html' ? 'text/html; charset=utf-8' : 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'self'; img-src 'self' https://images.unsplash.com data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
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
    if (typeof saved.path === 'string' && path.basename(saved.path).toLowerCase() === GAME_EXE_NAME.toLowerCase() && fs.existsSync(saved.path)) {
      gamePath = saved.path;
    }
  } catch {}

  if (!gamePath) {
    const selected = await dialog.showOpenDialog({
      title: 'Frankfurt Life auswählen',
      buttonLabel: 'Spiel starten',
      properties: ['openFile'],
      filters: [{ name: 'Frankfurt Life Game', extensions: ['exe'] }]
    });
    if (selected.canceled || !selected.filePaths[0]) return false;
    gamePath = selected.filePaths[0];
    if (path.basename(gamePath).toLowerCase() !== GAME_EXE_NAME.toLowerCase() || !fs.existsSync(gamePath)) {
      throw new Error('Bitte die installierte Datei "' + GAME_EXE_NAME + '" auswählen.');
    }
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
    webPreferences: {
      preload: path.join(root, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === INSTALL_GAME_URL || url.startsWith('https://github.com/tulixpro/Frankfurt-/')) shell.openExternal(url);
    return { action: 'deny' };
  });
  await win.loadURL(baseUrl + '/launcher.html');
}

app.whenReady().then(createWindow).catch((error) => {
  console.error('SNIPZ Launcher error:', error);
  app.quit();
});
app.on('window-all-closed', () => {
  if (server) server.close();
  if (process.platform !== 'darwin') app.quit();
});
app.on('before-quit', () => { if (server) server.close(); });

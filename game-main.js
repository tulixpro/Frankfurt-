const { app, BrowserWindow } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const modsDirectory = path.join(app.getPath('appData'), 'SNIPZ', 'mods');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};
let server;

function startServer() {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
      catch { res.writeHead(400).end('Bad request'); return; }

      if (pathname === '/mods.json') {
        fs.promises.readdir(modsDirectory).then(async names => {
          const mods = [];
          for (const name of names.filter(n => n.endsWith('.json')).slice(0, 100)) {
            try {
              const mod = JSON.parse(await fs.promises.readFile(path.join(modsDirectory, name), 'utf8'));
              if (mod.format === 'snipz-vehicle-mod' && mod.version === 1 &&
                  typeof mod.name === 'string' && typeof mod.baseCar === 'string' &&
                  /^#[0-9a-f]{6}$/i.test(mod.color)) {
                mods.push({ id: mod.id, name: mod.name, baseCar: mod.baseCar, color: mod.color });
              }
            } catch {}
          }
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(mods));
        }).catch(() => res.writeHead(200, { 'Content-Type': 'application/json' }).end('[]'));
        return;
      }

      const relative = pathname === '/' ? 'game-2d.html' : pathname.replace(/^\\/+/, '');
      const file = path.resolve(root, relative);
      if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(err.code === 'ENOENT' ? 404 : 500).end('Not found'); return; }
        res.writeHead(200, {
          'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'self' data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
        });
        res.end(data);
      });
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port));
  });
}

async function createWindow() {
  const url = await startServer();
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600,
    backgroundColor: '#080d16', autoHideMenuBar: true, title: 'Frankfurt Life',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webgl: false
    }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await win.loadURL(url + '/game-2d.html');
}

app.whenReady().then(createWindow).catch(error => {
  console.error('Frankfurt Life error:', error);
  app.quit();
});
app.on('window-all-closed', () => {
  if (server) server.close();
  if (process.platform !== 'darwin') app.quit();
});
app.on('before-quit', () => { if (server) server.close(); });

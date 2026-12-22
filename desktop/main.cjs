'use strict';

// Jogalo Reborn — app desktop (Electron).
// Serve o site empacotado em http://127.0.0.1 e faz proxy/cache dos jogos que não
// estão no starter pack, para o Ruffle não esbarrar em CORS.

const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DEV_WEB = path.join(__dirname, '..', 'dist', 'web');
const WEB_ROOT = app.isPackaged ? path.join(process.resourcesPath, 'web') : DEV_WEB;
const CACHE_ROOT = path.join(app.getPath('userData'), 'cache');
const PORT = 41877;

const REMOTE_SITE = 'https://www.jogalo.com';
const REMOTE_SWF = 'https://static.jogalo.com/j/';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.swf': 'application/x-shockwave-flash',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

function sendFile(res, file) {
  res.writeHead(200, {
    'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'content-length': fs.statSync(file).size,
    'cache-control': 'no-cache',
  });
  fs.createReadStream(file).pipe(res);
}

async function proxy(urlPath, res) {
  const isSwf = urlPath.toLowerCase().endsWith('.swf');
  const url = isSwf ? REMOTE_SWF + path.basename(urlPath) : REMOTE_SITE + urlPath;
  const cachePath = path.join(CACHE_ROOT, isSwf ? 'swf' : 'site', urlPath.replace(/^\//, ''));
  try {
    if (fs.existsSync(cachePath) && fs.statSync(cachePath).size > 512) {
      sendFile(res, cachePath);
      return;
    }
    const response = await fetch(url, { headers: { 'user-agent': 'JogaloReborn/1.0 (desktop)' } });
    if (!response.ok) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('404');
      return;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(cachePath, buffer);
    res.writeHead(200, {
      'content-type': MIME[path.extname(urlPath).toLowerCase()] || 'application/octet-stream',
      'content-length': buffer.length,
      'cache-control': 'public, max-age=604800',
    });
    res.end(buffer);
  } catch (error) {
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('502 ' + error.message);
  }
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/') {
        res.writeHead(302, { location: '/index.html' });
        res.end();
        return;
      }
      const local = path.join(WEB_ROOT, urlPath);
      if (local.startsWith(WEB_ROOT) && fs.existsSync(local) && fs.statSync(local).isFile()) {
        sendFile(res, local);
        return;
      }
      proxy(urlPath, res);
    });
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

function buildMenu(win) {
  const template = [
    {
      label: 'Jogalo',
      submenu: [
        { label: 'Página inicial', accelerator: 'CmdOrCtrl+H', click: () => win.loadURL(`http://127.0.0.1:${PORT}/`) },
        { label: 'Favoritos', accelerator: 'CmdOrCtrl+B', click: () => win.loadURL(`http://127.0.0.1:${PORT}/favoritos/`) },
        { label: 'Recentes', accelerator: 'CmdOrCtrl+R', click: () => win.loadURL(`http://127.0.0.1:${PORT}/recentes/`) },
        { type: 'separator' },
        { role: 'quit', label: 'Sair' },
      ],
    },
    {
      label: 'Exibir',
      submenu: [
        { role: 'reload', label: 'Recarregar' },
        { role: 'togglefullscreen', label: 'Tela cheia' },
        { role: 'zoomIn', label: 'Aumentar zoom' },
        { role: 'zoomOut', label: 'Diminuir zoom' },
        { role: 'resetZoom', label: 'Zoom padrão' },
        { type: 'separator' },
        { role: 'toggleDevTools', label: 'Ferramentas de desenvolvedor' },
      ],
    },
    {
      label: 'Ajuda',
      submenu: [
        {
          label: 'Sobre o Jogalo Reborn',
          click: () =>
            dialog.showMessageBox(win, {
              type: 'info',
              title: 'Jogalo Reborn',
              message: 'Jogalo Reborn 1.0.0',
              detail:
                'Reconstrução do portal Jogalo (jogalo.com) com 2.489 jogos.\n' +
                'Jogos Flash rodam no Ruffle, embutido no app.\n\n' +
                'Projeto de preservação — os jogos pertencem aos seus autores.',
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(async () => {
  try {
    await startServer();
  } catch (error) {
    dialog.showErrorBox('Jogalo Reborn', 'Não foi possível iniciar o servidor local: ' + error.message);
    app.quit();
    return;
  }

  const win = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#fdfdfd',
    title: 'Jogalo Reborn',
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  buildMenu(win);
  win.loadURL(`http://127.0.0.1:${PORT}/`);
});

app.on('window-all-closed', () => app.quit());

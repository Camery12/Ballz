// BALLZ – Desktop-App (Electron). Startet den Spielserver lokal und öffnet das Spiel im Fenster.
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
const os = require('os');

function lanIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list || []) if (n.family === 'IPv4' && !n.internal) out.push(n.address);
  }
  return out;
}

async function startServer() {
  const { start } = require(path.join(__dirname, '..', 'server.js'));
  for (let port = 3000; port < 3020; port++) {
    try { return await start(port); } catch (e) { if (e.code !== 'EADDRINUSE') throw e; }
  }
  throw new Error('Kein freier Port gefunden');
}

let port = 3000;

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#070818',
    title: 'BALLZ',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: false,
      contextIsolation: true,
      additionalArguments: ['--ballz-port=' + port, '--ballz-ips=' + lanIPs().join(',')],
    },
  });
  win.loadURL(`http://localhost:${port}/`);
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  try { port = await startServer(); } catch (e) { console.error(e); }
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => app.quit());

const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL, fileURLToPath } = require('url');

if (!app.requestSingleInstanceLock()) { app.quit(); }

ipcMain.on('paths', e => { e.returnValue = { dir: app.getPath('userData') }; });

const ordersRoot = () => path.join(app.getPath('documents'), 'TEKYA', 'COMMANDES');
const safe = s => String(s || '').replace(/[\\/:*?"<>|]/g, '-').trim() || 'PROJET';

/* HTML -> PDF A4 (bon de commande) dans Documents\TEKYA\COMMANDES\<code projet>\ */
ipcMain.handle('pdf', async (_e, { html, folder, name }) => {
  const base = path.join(ordersRoot(), safe(folder));
  fs.mkdirSync(base, { recursive: true });
  let n = safe(name), k = 2;
  while (fs.existsSync(path.join(base, n + '.pdf'))) { n = safe(name) + ' (' + k + ')'; k++; }
  const tmp = path.join(app.getPath('temp'), 'tekya-order-' + Date.now() + '.html');
  fs.writeFileSync(tmp, String(html), 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await w.loadFile(tmp);
    await w.webContents.executeJavaScript('Promise.all(Array.from(document.images).map(function(i){return i.decode().catch(function(){return 0})}))');
    const buf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
    const file = path.join(base, n + '.pdf');
    fs.writeFileSync(file, buf);
    return { path: file, url: pathToFileURL(file).href, name: n };
  } finally {
    w.destroy();
    fs.unlink(tmp, () => {});
  }
});

/* corbeille : uniquement les fichiers du dossier des commandes */
ipcMain.handle('trash', async (_e, p) => {
  const root = path.resolve(ordersRoot()), f = path.resolve(String(p));
  if (!f.startsWith(root + path.sep)) throw new Error('Fichier non autorisé');
  if (fs.existsSync(f)) await shell.trashItem(f);
  return true;
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1100, height: 800, minWidth: 420, minHeight: 600,
    title: 'TEKYA CHANTIER', backgroundColor: '#06112d', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: false,   // le preload doit voir le même localStorage que la page
      nodeIntegration: false,
      sandbox: false
    }
  });
  win.loadFile(path.join(__dirname, 'app', 'tekya.html'));
  /* F12 ou Ctrl+Maj+I : outils de développement (pas de menu dans l'application) */
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && (input.key === 'F12' || (input.control && input.shift && String(input.key).toUpperCase() === 'I'))) {
      win.webContents.toggleDevTools();
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('blob:')) {   // page d'impression générée par l'application
      return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { contextIsolation: true } } };
    }
    if (/^file:\/\//i.test(url) && /\.pdf$/i.test(url)) {   // PDF d'une commande : ouvert dans le lecteur PDF de Windows
      try { shell.openPath(fileURLToPath(url)); } catch (e) {}
      return { action: 'deny' };
    }
    if (/^https:\/\//i.test(url)) shell.openExternal(url);   // liens Google Maps
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('second-instance', () => {
  const w = BrowserWindow.getAllWindows()[0];
  if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
});
app.on('window-all-closed', () => app.quit());

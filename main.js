const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');

if (!app.requestSingleInstanceLock()) { app.quit(); }

ipcMain.on('paths', e => { e.returnValue = { dir: app.getPath('userData') }; });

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
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('blob:')) {   // page d'impression PDF générée par l'application
      return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { contextIsolation: true } } };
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

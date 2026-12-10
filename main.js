const { app, BrowserWindow, ipcMain, shell, Menu, dialog, nativeTheme, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL, fileURLToPath } = require('url');

if (!app.requestSingleInstanceLock()) { app.quit(); }

ipcMain.on('paths', e => { e.returnValue = { dir: app.getPath('userData') }; });

const tekyaRoot = () => path.join(app.getPath('documents'), 'TEKYA');
const ordersRoot = () => path.join(tekyaRoot(), 'COMMANDES');
const safe = s => String(s || '').replace(/[\\/:*?"<>|]/g, '-').trim() || 'PROJET';
const ROOTS = { COMMANDES: 'COMMANDES', FACTURES: 'FACTURES', RAPPORTS: 'RAPPORTS', TABLEAUX: 'TABLEAUX', SCHEMA: 'SCHEMA' };

/* HTML -> PDF A4 dans Documents\TEKYA\<COMMANDES|FACTURES>\<dossier>\
   opts.root : 'COMMANDES' (défaut) ou 'FACTURES' ; opts.landscape : A4 paysage ;
   opts.replacePrefix : supprime d'abord les PDF du dossier dont le nom commence ainsi (une situation = un seul fichier) */
ipcMain.handle('pdf', async (_e, { html, folder, name, opts }) => {
  opts = opts || {};
  const base = path.join(tekyaRoot(), ROOTS[opts.root] || 'COMMANDES', safe(folder));
  fs.mkdirSync(base, { recursive: true });
  if (opts.replacePrefix) {
    const pre = safe(opts.replacePrefix);
    for (const f of fs.readdirSync(base)) {
      if (f.startsWith(pre) && /\.pdf$/i.test(f)) { try { await shell.trashItem(path.join(base, f)); } catch (e) { try { fs.unlinkSync(path.join(base, f)); } catch (e2) {} } }
    }
  }
  let n = safe(name), k = 2;
  while (fs.existsSync(path.join(base, n + '.pdf'))) { n = safe(name) + ' (' + k + ')'; k++; }
  const tmp = path.join(app.getPath('temp'), 'tekya-pdf-' + Date.now() + '.html');
  fs.writeFileSync(tmp, String(html), 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await w.loadFile(tmp);
    await w.webContents.executeJavaScript('Promise.all(Array.from(document.images).map(function(i){return i.decode().catch(function(){return 0})}))');
    const buf = await w.webContents.printToPDF({ pageSize: 'A4', landscape: !!opts.landscape, printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
    const file = path.join(base, n + '.pdf');
    fs.writeFileSync(file, buf);
    return { path: file, url: pathToFileURL(file).href, name: n, folder: base };
  } finally {
    w.destroy();
    fs.unlink(tmp, () => {});
  }
});

/* corbeille : uniquement les fichiers du dossier Documents\TEKYA */
ipcMain.handle('trash', async (_e, p) => {
  const root = path.resolve(tekyaRoot()), f = path.resolve(String(p));
  if (!f.startsWith(root + path.sep)) throw new Error('Fichier non autorisé');
  if (fs.existsSync(f)) await shell.trashItem(f);
  return true;
});

/* sauvegarde complète de la base : Documents\TEKYA\SAUVEGARDES */
ipcMain.handle('backup-save', async (_e, { name, content }) => {
  const dir = path.join(tekyaRoot(), 'SAUVEGARDES'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, safe(name) + '.json'); fs.writeFileSync(f, String(content), 'utf8');
  return { path: f, folder: dir };
});
ipcMain.handle('backup-pick', async () => {
  const dir = path.join(tekyaRoot(), 'SAUVEGARDES'); fs.mkdirSync(dir, { recursive: true });
  const r = await dialog.showOpenDialog({ title: 'Restaurer une sauvegarde TEKYA', defaultPath: dir, filters: [{ name: 'Sauvegarde TEKYA', extensions: ['json'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  return { path: r.filePaths[0], content: fs.readFileSync(r.filePaths[0], 'utf8') };
});

/* ouvrir un PDF enregistré (lecteur PDF de Windows) */
ipcMain.handle('openfile', async (_e, p) => {
  const root = path.resolve(tekyaRoot()), f = path.resolve(String(p));
  if (!f.startsWith(root + path.sep)) throw new Error('Fichier non autorisé');
  const err = await shell.openPath(f);
  if (err) throw new Error(err);
  return true;
});

/* Mise à jour du Google Sheet : POST vers le Web App Apps Script (api.gs → apiPushAll) */
/* thème : le programme suit prefers-color-scheme ; nativeTheme le fixe (sombre par défaut, choix mémorisé par la page) */
nativeTheme.themeSource = 'dark';
ipcMain.handle('theme', (_e, mode) => { nativeTheme.themeSource = mode === 'light' ? 'light' : 'dark'; return nativeTheme.themeSource; });

/* appel court d'une fonction du Web App (ex. apiPushBons : bons de commande / de livraison → Drive) */
ipcMain.handle('gcall', async (_e, { url, token, fn, args }) => {
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(String(url || ''))) throw new Error('Lien Web App invalide');
  if (!/^api[A-Za-z]+$/.test(String(fn || ''))) throw new Error('Fonction invalide');
  const res = await fetch(url, {
    method: 'POST', redirect: 'follow', signal: AbortSignal.timeout(90000),
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token, fn, args: Array.isArray(args) ? args : [] })
  });
  const txt = await res.text();
  let out;
  try { out = JSON.parse(txt); } catch (e) { throw new Error('Réponse inattendue de Google (HTTP ' + res.status + ').'); }
  if (!out.ok) throw new Error(out.error === 'Unknown function' ? fn + ' absent : collez le nouveau Sync.gs, ajoutez la ligne dans API_FN et publiez une nouvelle version.' : out.error === 'Unauthorized' ? 'Jeton (APP_TOKEN) refusé.' : out.error);
  return out.data;
});

ipcMain.handle('gsync', async (_e, { url, token, db, force }) => {
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(String(url || ''))) throw new Error('Lien Web App invalide (doit commencer par https://script.google.com/)');
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 7 * 60 * 1000);
  try {
    const res = await fetch(url, {
      method: 'POST', redirect: 'follow', signal: ctl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token, fn: 'apiPushAll', args: [db, !!force] })
    });
    const txt = await res.text();
    let out;
    try { out = JSON.parse(txt); } catch (e) { throw new Error('Réponse inattendue de Google (HTTP ' + res.status + '). Vérifiez le lien /exec et le déploiement.'); }
    if (!out.ok) throw new Error(out.error === 'Unknown function' ? 'apiPushAll absent : ajoutez Sync.gs + la ligne dans API_FN, puis publiez une nouvelle version.' : out.error === 'Unauthorized' ? 'Jeton (APP_TOKEN) incorrect.' : out.error);
    return out.data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Délai dépassé (7 min).');
    throw e;
  } finally { clearTimeout(timer); }
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1100, height: 800, minWidth: 420, minHeight: 600,
    title: 'TEKYA CHANTIER', backgroundColor: '#06112d', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.ico'),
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
  /* fenêtre « Tableaux » (aperçu pendant la commande) : l'application à gauche, l'aperçu à droite */
  let vwPrev = null;
  win.webContents.on('did-create-window', (child, { frameName }) => {
    if (frameName !== 'tekya_vw') return;
    child.setMenuBarVisibility(false);
    child.on('closed', () => {
      if (vwPrev && !win.isDestroyed()) { try { if (vwPrev.max) win.maximize(); else win.setBounds(vwPrev.b); } catch (e) {} }
      vwPrev = null;
    });
  });
  win.on('closed', () => { BrowserWindow.getAllWindows().forEach(w => { try { w.close(); } catch (e) {} }); });
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === 'tekya_vw' && (url === 'about:blank' || url === '')) {
      const wa = screen.getDisplayMatching(win.getBounds()).workArea;
      if (!vwPrev) vwPrev = { max: win.isMaximized(), b: win.getBounds() };
      if (win.isFullScreen()) win.setFullScreen(false);
      if (win.isMaximized()) win.unmaximize();
      const half = Math.floor(wa.width / 2);
      win.setBounds({ x: wa.x, y: wa.y, width: half, height: wa.height });
      return { action: 'allow', overrideBrowserWindowOptions: {
        x: wa.x + half, y: wa.y, width: wa.width - half, height: wa.height, minWidth: 380, minHeight: 400,
        title: 'TEKYA – Tableaux', autoHideMenuBar: true, backgroundColor: '#06112d',
        icon: path.join(__dirname, 'build', 'icon.ico')
      } };
    }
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

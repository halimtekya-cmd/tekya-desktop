const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

if (!app.requestSingleInstanceLock()) app.quit();
const file = n => path.join(app.getPath('userData'), n);
const readJson = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch (e) { return d; } };
const writeJson = (n, o) => { fs.writeFileSync(file(n) + '.tmp', JSON.stringify(o)); fs.renameSync(file(n) + '.tmp', file(n)); };
const safe = s => String(s || '').replace(/[\\/:*?"<>|]/g, '-').trim() || 'document';

/* connexion intégrée ; un réglage saisi dans l'application reste prioritaire */
const DEFAULTS = { url: 'https://script.google.com/macros/s/AKfycbzMg-vjA0YoC6w9-mk0p2ROZVIgZq77xlhGw2bPhqWYQ2OVsuC-hDeVFW5k_QPVc_lM/exec', token: 'tekya2027' };
function settings() { const s = readJson('settings.json', {}); return { url: s.url || DEFAULTS.url, token: s.token || DEFAULTS.token }; }
ipcMain.handle('cache', () => readJson('cache.json', null));
ipcMain.handle('settings', () => settings());
ipcMain.handle('save-settings', (_e, s) => { writeJson('settings.json', Object.assign(readJson('settings.json', {}), s)); return true; });

/* lecture seule du Google Sheet : Web App → apiPullAll(libSig) */
let pulling = null;
async function pull() {
  const s = settings();
  if (!/^https:\/\/script\.google\.com\/.+\/exec\/?$/.test(s.url || '') || !s.token) throw new Error('NOCFG');
  const old = readJson('cache.json', null);
  const res = await fetch(s.url, {
    method: 'POST', redirect: 'follow', signal: AbortSignal.timeout(180000),
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: s.token, fn: 'apiPullAll', args: [(old && old.libSig) || ''] })
  });
  let out;
  try { out = JSON.parse(await res.text()); } catch (e) { throw new Error('Réponse inattendue de Google (HTTP ' + res.status + ')'); }
  if (!out.ok) throw new Error(out.error);
  const d = out.data;
  if (!d || !Array.isArray(d.data) || !Array.isArray(d.fact) || !d.data.length) throw new Error('Données vides ou invalides : ancienne copie conservée');
  const keep = !d.lib && old && old.lib && d.libSig === old.libSig;
  writeJson('cache.json', { data: d.data, fact: d.fact, orders: d.hasOrders ? d.orders : ((old && old.orders) || []), lib: d.lib || (keep ? old.lib : null), libSig: d.libSig || '', schema: d.schema || null, at: Date.now() });
  return true;
}
ipcMain.handle('pull', () => pulling || (pulling = pull().finally(() => { pulling = null; })));

/* sans Google : sauvegarde du programme principal, et/ou ses fichiers orders.json et schema-lib.json */
ipcMain.handle('import', async () => {
  const r = await dialog.showOpenDialog({ filters: [{ name: 'Fichiers TEKYA', extensions: ['json'] }], properties: ['openFile', 'multiSelections'] });
  if (r.canceled || !r.filePaths.length) return false;
  const c = readJson('cache.json', null) || { data: [], fact: [], orders: [], lib: null };
  for (const f of r.filePaths) {
    const o = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')), db = o.db || o;
    if (Array.isArray(db.data) && Array.isArray(db.fact)) { c.data = db.data; c.fact = db.fact; if (db.orders) c.orders = db.orders; if (db.lib) c.lib = db.lib; }
    else if (Array.isArray(o.list)) c.orders = o.list;
    else if (o.images) c.lib = o;
    else throw new Error('Fichier non reconnu : ' + path.basename(f));
  }
  c.libSig = ''; c.at = Date.now();
  writeJson('cache.json', c);
  return true;
});

/* document (facture, bon, tableau) → PDF dans Documents\TEKYA DIRECTION */
ipcMain.handle('pdf', async (_e, { html, name, landscape }) => {
  const dir = path.join(app.getPath('documents'), 'TEKYA DIRECTION');
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(app.getPath('temp'), 'tekya-' + Date.now() + '.html');
  fs.writeFileSync(tmp, String(html), 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await w.loadFile(tmp);
    const buf = await w.webContents.printToPDF({ pageSize: 'A4', landscape: !!landscape, printBackground: true, preferCSSPageSize: true });
    let out = path.join(dir, safe(name) + '.pdf'), k = 2;
    while (fs.existsSync(out)) out = path.join(dir, safe(name) + ' (' + k++ + ').pdf');
    fs.writeFileSync(out, buf);
    shell.openPath(out);
    return out;
  } finally { w.destroy(); fs.unlink(tmp, () => {}); }
});
/* impression directe (boîte de dialogue d'impression de Windows) */
ipcMain.handle('print', async (_e, { html, landscape }) => {
  const tmp = path.join(app.getPath('temp'), 'tekya-print-' + Date.now() + '.html');
  fs.writeFileSync(tmp, String(html), 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await w.loadFile(tmp);
    return await new Promise(res => w.webContents.print({ silent: false, printBackground: true, landscape: !!landscape, pageSize: 'A4' }, ok => res(ok)));
  } finally { w.destroy(); fs.unlink(tmp, () => {}); }
});
ipcMain.handle('external', (_e, url) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); });

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({ width: 1366, height: 860, minWidth: 900, minHeight: 600, backgroundColor: '#06112d', title: 'TEKYA DIRECTION', icon: path.join(__dirname, 'app', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  win.maximize();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
});
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { w.restore(); w.focus(); } });
app.on('window-all-closed', () => app.quit());

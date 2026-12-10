/* Stockage dans des fichiers JSON (AppData) au lieu du seul localStorage du navigateur,
   copie de sécurité quotidienne, API native (PDF, corbeille) et injection des modules SCHEMA / Commandes. */
/* fenêtre d'aperçu « Tableaux » (about:blank ouverte par l'application) : rien à charger, c'est la page principale qui la remplit */
if (location.protocol === 'about:' && window.opener) return;
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { ipcRenderer } = require('electron');

const { dir } = ipcRenderer.sendSync('paths');
const FILE = path.join(dir, 'tekya-store.json');
const BK = path.join(dir, 'backups');
const KEYS = ['tekya_local_db_v1', 'tekya_local_paused', 'wm_lang', 'wm_projects_v1'];
const origSet = Storage.prototype.setItem;
const origRemove = Storage.prototype.removeItem;

try { fs.mkdirSync(BK, { recursive: true }); } catch (e) {}

/* ---------- copie de sécurité quotidienne d'un fichier (avant la 1re écriture du jour) ---------- */
function dailyBackup(file, prefix, keep) {
  try {
    if (!fs.existsSync(file)) return;
    const dest = path.join(BK, prefix + '-' + new Date().toLocaleDateString('sv') + '.json');
    if (fs.existsSync(dest)) return;
    fs.copyFileSync(file, dest);
    const re = new RegExp('^' + prefix + '-\\d{4}-\\d{2}-\\d{2}\\.json$');
    fs.readdirSync(BK).filter(f => re.test(f)).sort().reverse().slice(keep).forEach(f => { try { fs.unlinkSync(path.join(BK, f)); } catch (e) {} });
  } catch (e) { console.error('copie de sécurité', e); }
}
function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

/* ---------- 1. localStorage <-> tekya-store.json ---------- */
try {
  if (fs.existsSync(FILE)) {
    const o = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    KEYS.forEach(k => { if (typeof o[k] === 'string') origSet.call(localStorage, k, o[k]); else origRemove.call(localStorage, k); });
  }
} catch (e) { console.error('lecture du fichier de données impossible', e); }

function persist() {
  try {
    const o = {};
    KEYS.forEach(k => { const v = localStorage.getItem(k); if (v !== null) o[k] = v; });
    dailyBackup(FILE, 'tekya', 30);
    writeAtomic(FILE, JSON.stringify(o));
  } catch (e) { console.error('écriture impossible', e); }
}
Storage.prototype.setItem = function (k, v) {
  origSet.call(this, k, v);
  if (this === window.localStorage && KEYS.includes(k)) persist();
};
Storage.prototype.removeItem = function (k) {
  origRemove.call(this, k);
  if (this === window.localStorage && KEYS.includes(k)) persist();
};

/* ---------- 2. API native pour les modules (bibliothèque SCHEMA, commandes) ---------- */
const xfile = name => path.join(dir, String(name).replace(/[^\w\-]/g, '') + '.json');
window.tekyaNative = {
  isElectron: true,
  get(name) { try { return JSON.parse(fs.readFileSync(xfile(name), 'utf8')); } catch (e) { return null; } },
  set(name, o) {
    const f = xfile(name);
    dailyBackup(f, String(name).replace(/[^\w\-]/g, ''), 10);
    writeAtomic(f, JSON.stringify(o));
  },
  seed() { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'app', 'modules', 'schema-seed.json'), 'utf8')); } catch (e) { return null; } },
  pdf(html, folder, name, opts) { return ipcRenderer.invoke('pdf', { html, folder, name, opts }); },
  theme(mode) { return ipcRenderer.invoke('theme', mode); },
  gcall(url, token, fn, args) { return ipcRenderer.invoke('gcall', { url, token, fn, args }); },
  trash(p) { return ipcRenderer.invoke('trash', p); },
  open(p) { return ipcRenderer.invoke('openfile', p); },
  backupSave(name, content) { return ipcRenderer.invoke('backup-save', { name, content }); },
  backupPick() { return ipcRenderer.invoke('backup-pick'); },
  gsync(url, token, db, force) { return ipcRenderer.invoke('gsync', { url, token, db, force }); }
};

/* ---------- 3. page chargée : police locale + modules ---------- */
window.addEventListener('DOMContentLoaded', () => {
  const f = path.join(__dirname, 'app', 'fonts', 'Cairo.woff2');
  if (fs.existsSync(f)) {
    const s = document.createElement('style');
    s.textContent = "@font-face{font-family:'Cairo';font-weight:200 900;src:url('" + pathToFileURL(f).href + "') format('woff2')}";
    document.head.appendChild(s);
  }
  ['bridge.js', 'schema.js', 'commandes.js', 'facturation.js','soustraitants.js', 'livraison.js', 'rapport.js', 'gsync.js', 'veille.js', 'groupes.js', 'theme.js'].forEach(name => {
    try {
      const code = fs.readFileSync(path.join(__dirname, 'app', 'modules', name), 'utf8');
      const s = document.createElement('script');
      s.textContent = code + '\n//# sourceURL=tekya-' + name;
      document.head.appendChild(s);
    } catch (e) { console.error('module ' + name + ' non chargé', e); }
  });
});

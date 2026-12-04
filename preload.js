/* Stockage dans un fichier JSON (AppData) au lieu du seul localStorage du navigateur.
   + copie de sécurité quotidienne (30 dernières gardées). */
const fs = require('fs');
const path = require('path');
const { ipcRenderer } = require('electron');

const { dir } = ipcRenderer.sendSync('paths');
const FILE = path.join(dir, 'tekya-store.json');
const BK = path.join(dir, 'backups');
const KEYS = ['tekya_local_db_v1', 'tekya_local_paused', 'wm_lang', 'wm_projects_v1'];
const origSet = Storage.prototype.setItem;
const origRemove = Storage.prototype.removeItem;

try { fs.mkdirSync(BK, { recursive: true }); } catch (e) {}

/* 1. chargement du fichier vers localStorage, avant les scripts de la page */
try {
  if (fs.existsSync(FILE)) {
    const o = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    KEYS.forEach(k => { if (typeof o[k] === 'string') origSet.call(localStorage, k, o[k]); else origRemove.call(localStorage, k); });
  }
} catch (e) { console.error('lecture du fichier de données impossible', e); }

/* 2. sauvegarde quotidienne, avant la 1re écriture du jour */
function dailyBackup() {
  try {
    if (!fs.existsSync(FILE)) return;
    const d = new Date().toLocaleDateString('sv');
    const dest = path.join(BK, 'tekya-' + d + '.json');
    if (!fs.existsSync(dest)) {
      fs.copyFileSync(FILE, dest);
      fs.readdirSync(BK).filter(f => /^tekya-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse()
        .slice(30).forEach(f => { try { fs.unlinkSync(path.join(BK, f)); } catch (e) {} });
    }
  } catch (e) { console.error('copie de sécurité', e); }
}

/* 3. écriture atomique à chaque changement */
function persist() {
  try {
    const o = {};
    KEYS.forEach(k => { const v = localStorage.getItem(k); if (v !== null) o[k] = v; });
    dailyBackup();
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(o));
    fs.renameSync(tmp, FILE);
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

/* 4. police Cairo locale (facultative) : app/fonts/Cairo.woff2 */
window.addEventListener('DOMContentLoaded', () => {
  const f = path.join(__dirname, 'app', 'fonts', 'Cairo.woff2');
  if (!fs.existsSync(f)) return;
  const s = document.createElement('style');
  s.textContent = "@font-face{font-family:'Cairo';font-weight:200 900;src:url('" + 'file:///' + f.replace(/\\/g, '/') + "') format('woff2')}";
  document.head.appendChild(s);
});

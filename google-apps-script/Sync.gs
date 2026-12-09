/**
 * TEKYA – SYNC + PULL (version « feuilles » : _DATA + _FACT3, sans Store.gs)
 * ---------------------------------------------------------------------------------------------------
 * REMPLACE l'ancien fichier « Sync » ET l'ancien fichier « Pull » : un seul fichier « Sync » contient tout.
 * Il utilise les fonctions déjà présentes dans votre projet : db_, parseRow_, saveRow_, writeProjectSheet_,
 * hideSystemSheets_ (Code.gs / Archive.gs) et fx_storeSheet_, FX_CFG (Facturation.gs).
 *
 * api.gs : dans API_FN, garder  apiPushAll: apiPushAll,  et ajouter  apiPullAll: apiPullAll,
 *
 * apiPushAll(db, force)  : programme Windows → Google Sheet (sens unique).
 *   - copie de sécurité AVANT tout : fichier JSON dans le dossier Drive TEKYA_BACKUPS (20 gardées) ;
 *   - _DATA est remplacée par les projets du programme (les feuilles des projets supprimés ne sont pas supprimées) ;
 *   - _FACT3 est remplacée par la facturation du programme ;
 *   - seules les feuilles des projets modifiés (ou sans feuille) sont régénérées ; si le temps manque (6 min),
 *     le reste est fait au clic suivant.
 * apiPullAll(libSig)     : lecture seule (application TEKYA DIRECTION) : renvoie {v, data, fact, orders, lib}, ne modifie RIEN.
 * Commandes et images : fichier Drive TEKYA_EXTRA.json, à côté du classeur.
 */

const SYNC_PENDING = 'SYNC_PENDING';          // propriété : ids des projets dont la feuille reste à régénérer
const SYNC_BUDGET_MS = 4.5 * 60 * 1000;       // marge sous la limite de 6 minutes
const SYNC_BACKUP_DIR = 'TEKYA_BACKUPS';
const SYNC_BACKUP_KEEP = 20;
const SYNC_EXTRA_FILE = 'TEKYA_EXTRA.json';   // commandes + images, à côté du classeur

/* ------------------------------ lecture ------------------------------ */

/** _DATA -> [[id, code, nom, maj, gid, feuille, projet], ...] */
function sync_readData_() {
  const vals = db_().getDataRange().getValues(), out = [];
  for (let r = 1; r < vals.length; r++) {
    if (!vals[r][0]) continue;
    const p = parseRow_(vals[r]);
    if (!p) continue;
    out.push([String(vals[r][0]), String(vals[r][1]), String(vals[r][2]), String(vals[r][3]), String(vals[r][4]), String(vals[r][5]), p]);
  }
  return out;
}

/** _FACT3 -> [[id, pid, kind, n, ts, objet], ...] (sans créer la feuille si elle n'existe pas) */
function sync_readFact_() {
  const sh = fx_ss_().getSheetByName(FX_CFG.STORE_SHEET), out = [];
  if (!sh) return out;
  const v = sh.getDataRange().getValues();
  for (let r = 1; r < v.length; r++) {
    if (!v[r][0]) continue;
    let s = '';
    for (let c = 5; c < v[r].length; c++) if (v[r][c] !== '' && v[r][c] != null) s += String(v[r][c]);
    if (s.charAt(0) === 'J') s = s.substring(1);
    let o = null;
    try { o = s ? JSON.parse(s) : null; } catch (e) { o = null; }
    if (o == null) continue;
    out.push([String(v[r][0]), String(v[r][1]), String(v[r][2]), String(v[r][3]), String(v[r][4]), o]);
  }
  return out;
}

/* ------------------------------ commandes + images (fichier Drive) ------------------------------ */

function sync_folder_() {
  const ps = DriveApp.getFileById(SPREADSHEET_ID).getParents();
  return ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
}
function sync_extraFile_() {
  const it = sync_folder_().getFilesByName(SYNC_EXTRA_FILE);
  return it.hasNext() ? it.next() : null;
}
function sync_readExtra_() {
  const f = sync_extraFile_();
  return f ? JSON.parse(f.getBlob().getDataAsString('UTF-8')) : {};
}
function sync_md5_(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8));
}
/** Remplace seulement ce qui est envoyé ; l'ancienne version est gardée dans TEKYA_EXTRA_AVANT.json. */
function sync_writeExtra_(db) {
  if (!db.orders && !db.lib) return;
  const f = sync_extraFile_(), x = sync_readExtra_();
  if (Array.isArray(db.orders)) x.orders = db.orders;
  if (db.lib && db.lib.images) { x.lib = db.lib; x.libSig = sync_md5_(JSON.stringify(db.lib)); }
  const text = JSON.stringify(x), dir = sync_folder_();
  if (!f) { dir.createFile(SYNC_EXTRA_FILE, text, 'application/json'); return; }
  const old = f.getBlob().getDataAsString('UTF-8');
  if (old === text) return;
  const bk = dir.getFilesByName('TEKYA_EXTRA_AVANT.json');
  if (bk.hasNext()) bk.next().setContent(old); else dir.createFile('TEKYA_EXTRA_AVANT.json', old, 'application/json');
  f.setContent(text);
}

/* ------------------------------ images du dossier Drive « SCHEMA » ------------------------------ */
/* Nom de chaque image = son numéro (1.png, 2.jpg…), le même que « N° image » dans le programme. */

function sync_schemaFolder_() {
  const id = PropertiesService.getScriptProperties().getProperty('SCHEMA_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const near = sync_folder_().getFoldersByName('SCHEMA');
  if (near.hasNext()) return near.next();
  const any = DriveApp.getFoldersByName('SCHEMA');
  return any.hasNext() ? any.next() : null;
}
function sync_schemaList_() {
  const dir = sync_schemaFolder_(), out = [];
  if (!dir) return {found: false, files: out};
  const it = dir.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (!/^image\/(png|jpe?g|gif|webp)$/.test(f.getMimeType()) || f.getSize() > 3 * 1024 * 1024) continue;
    let k = f.getName().trim().toLowerCase().replace(/\.(png|jpe?g|gif|webp)$/, '');
    if (/^\d+$/.test(k)) k = String(parseInt(k, 10));
    out.push({k: k, f: f});
  }
  return {found: true, files: out};
}

/** Lecture seule pour l'application TEKYA DIRECTION.
 *  libSig : empreinte des images déjà reçues ; si elles n'ont pas changé, elles ne sont pas renvoyées. */
function apiPullAll(libSig) {
  const x = sync_readExtra_();
  let sc = {found: false, files: []};
  try { sc = sync_schemaList_(); } catch (e) { console.warn('SCHEMA : ' + e); }
  const sig = sync_md5_((x.libSig || '') + '|' + sc.files.map(function (e) { return e.f.getId() + ':' + e.k + ':' + e.f.getLastUpdated().getTime(); }).sort().join(','));
  const out = {v: 1, data: sync_readData_(), fact: sync_readFact_(), orders: x.orders || [], hasOrders: Array.isArray(x.orders), libSig: sig,
               schema: {found: sc.found, count: sc.files.length}, at: new Date().toISOString()};
  if (sig !== libSig) {
    const images = Object.assign({}, x.lib && x.lib.images);
    sc.files.forEach(function (e) {
      const blob = e.f.getBlob();
      images[e.k] = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
    });
    out.lib = {v: 1, images: images, desig: (x.lib && x.lib.desig) || {}};
  }
  return out;
}

/* ------------------------------ écriture ------------------------------ */

const sync_sig_ = p => JSON.stringify(p, function (k, v) { return k === '_gid' ? undefined : v; });

function sync_writeFact_(fact) {
  const sh = fx_storeSheet_(), CH = FX_CFG.CHUNK;
  const rows = fact.map(function (f) {
    const s = 'J' + JSON.stringify(f[5]), arr = [String(f[0]), String(f[1]), String(f[2]), String(f[3]), String(f[4])];
    for (let p = 0; p < s.length; p += CH) arr.push(s.substr(p, CH));
    return arr;
  });
  const cols = Math.max(6, rows.reduce(function (m, a) { return Math.max(m, a.length); }, 0));
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, sh.getMaxColumns()).clearContent();
  if (!rows.length) return;
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
  if (sh.getMaxRows() < rows.length + 1) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 1 - sh.getMaxRows());
  rows.forEach(function (a) { while (a.length < cols) a.push(''); });
  const rg = sh.getRange(2, 1, rows.length, cols);
  rg.setNumberFormat('@');
  rg.setValues(rows);
}

function apiPushAll(db, force) {
  const t0 = Date.now();
  if (!db || !Array.isArray(db.data) || !Array.isArray(db.fact)) throw new Error('Données invalides');
  if (!db.data.length) throw new Error('Aucun projet dans le programme : envoi refusé (protection).');
  db.data.forEach(function (r) {
    if (!Array.isArray(r) || r.length < 7 || !r[0] || !r[6] || typeof r[6] !== 'object') throw new Error('Ligne de projet invalide');
  });
  db.fact.forEach(function (f) {
    if (!Array.isArray(f) || f.length < 6 || !f[0]) throw new Error('Ligne de facturation invalide');
  });

  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  const todo = [], gidOf = {};
  try {
    sync_backup_();

    const sh = db_(), vals = sh.getDataRange().getValues(), old = {}, keep = {};
    for (let r = 1; r < vals.length; r++) {
      if (!vals[r][0]) continue;
      const id = String(vals[r][0]);
      old[id] = {id: id, row: r + 1, gid: String(vals[r][4]), name: String(vals[r][5]), p: parseRow_(vals[r])};
    }
    db.data.forEach(function (r) { keep[String(r[0])] = true; });
    /* projets supprimés dans le programme : on retire leur ligne de _DATA (de bas en haut) ; leur feuille reste */
    Object.keys(old).map(function (id) { return old[id]; })
      .filter(function (o) { return !keep[o.id]; })
      .sort(function (a, b) { return b.row - a.row; })
      .forEach(function (o) { sh.deleteRow(o.row); delete old[o.id]; });

    const vals2 = sh.getDataRange().getValues(), pos = {};
    for (let r = 1; r < vals2.length; r++) if (vals2[r][0]) pos[String(vals2[r][0])] = r + 1;
    let next = Math.max(sh.getLastRow(), 1) + 1;

    const sheetIds = {};
    ss_().getSheets().forEach(function (s) { sheetIds[String(s.getSheetId())] = true; });
    let pending = [];
    try { pending = JSON.parse(props.getProperty(SYNC_PENDING) || '[]'); } catch (e) { pending = []; }

    db.data.forEach(function (r) {
      const id = String(r[0]), o = old[id], p = r[6];
      const gid = o ? o.gid : '', nm = o ? o.name : '';
      const changed = !o || !o.p || sync_sig_(o.p) !== sync_sig_(p);
      if (force || changed || !gid || !sheetIds[gid] || pending.indexOf(id) >= 0) todo.push(id);
      gidOf[id] = gid;
      const row = pos[id] || next++;
      pos[id] = row;
      saveRow_(sh, row, p, gid, nm);
    });

    sync_writeFact_(db.fact);
    props.setProperty(SYNC_PENDING, JSON.stringify(todo));
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  /* régénération des feuilles des projets (hors verrou : peut être longue) */
  let extraError = '';
  try { sync_writeExtra_(db); } catch (e) { extraError = String(e && e.message ? e.message : e); }

  const done = [], errors = [], links = {}, byId = {};
  db.data.forEach(function (r) { byId[String(r[0])] = r; });
  for (let k = 0; k < todo.length; k++) {
    if (Date.now() - t0 > SYNC_BUDGET_MS) break;
    const id = todo[k], r = byId[id];
    if (!r) { done.push(id); continue; }
    try {
      const p = JSON.parse(JSON.stringify(r[6]));
      delete p._gid;
      const target = writeProjectSheet_(p, gidOf[id]);
      links[id] = {gid: String(target.getSheetId()), name: target.getName()};
      done.push(id);
    } catch (e) {
      errors.push(r[1] + ' : ' + (e && e.message ? e.message : e));
      done.push(id);
    }
  }

  /* enregistrer les liens vers les feuilles + la liste restante */
  lock.waitLock(30000);
  try {
    const sh = db_(), vals = sh.getDataRange().getValues();
    for (let r = 1; r < vals.length; r++) {
      const l = links[String(vals[r][0])];
      if (!l) continue;
      const rg = sh.getRange(r + 1, 5, 1, 2);
      rg.setNumberFormat('@');
      rg.setValues([[l.gid, l.name]]);
    }
    const left = todo.filter(function (id) { return done.indexOf(id) < 0; });
    props.setProperty(SYNC_PENDING, JSON.stringify(left));
    try { SpreadsheetApp.flush(); hideSystemSheets_(); } catch (e) { /* facultatif */ }
    return {
      projects: db.data.length, fact: db.fact.length,
      rebuilt: done.length - errors.length, remaining: left.length, errors: errors, extraError: extraError,
      seconds: Math.round((Date.now() - t0) / 1000), at: new Date().toISOString()
    };
  } finally {
    lock.releaseLock();
  }
}

/** Copie de sécurité AVANT tout envoi : TEKYA_BACKUPS / TEKYA_DATA_AVANT_SYNC_<date>.json (contient _DATA + _FACT3). */
function sync_backup_() {
  try {
    const ps = DriveApp.getFileById(SPREADSHEET_ID).getParents();
    const parent = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
    const it = parent.getFoldersByName(SYNC_BACKUP_DIR);
    const dir = it.hasNext() ? it.next() : parent.createFolder(SYNC_BACKUP_DIR);
    const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd_HHmm');
    dir.createFile('TEKYA_DATA_AVANT_SYNC_' + stamp + '.json', sync_appBackupJson_(), 'application/json');
    const list = [], fi = dir.getFiles();
    while (fi.hasNext()) { const f = fi.next(); if (/^TEKYA_DATA_AVANT_SYNC_/.test(f.getName())) list.push(f); }
    list.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
    list.slice(SYNC_BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
  } catch (e) {
    throw new Error('Copie de sécurité impossible, envoi annulé : ' + e);
  }
}

/** Contenu au format de la sauvegarde du programme (bouton « Restaurer » du programme l'accepte). */
function sync_appBackupJson_() {
  return JSON.stringify({tekyaBackup: 1, at: new Date().toISOString(),
    db: {v: 1, data: sync_readData_(), fact: sync_readFact_()}});
}

/** ▶ Crée dans Drive (dossier TEKYA_BACKUPS) un fichier lisible par « Restaurer » du programme. */
function exportJson() {
  const ps = DriveApp.getFileById(SPREADSHEET_ID).getParents();
  const parent = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const it = parent.getFoldersByName(SYNC_BACKUP_DIR);
  const dir = it.hasNext() ? it.next() : parent.createFolder(SYNC_BACKUP_DIR);
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd_HHmm');
  const f = dir.createFile('TEKYA_' + stamp + '.json', sync_appBackupJson_(), 'application/json');
  Logger.log(f.getUrl());
}

/** ▶ Remet dans le Sheet une sauvegarde (ancien ou nouveau format). Renseigner FILE_ID. */
function restoreBackup() {
  const FILE_ID = 'ضع_المعرف_هنا';
  const o = JSON.parse(DriveApp.getFileById(FILE_ID).getBlob().getDataAsString());
  const db = o.db || o;
  Logger.log(JSON.stringify(apiPushAll({v: 1, data: db.data, fact: db.fact || []}, true)));
}

/** Test depuis l'éditeur (▶) : affiche l'état sans rien modifier. */
function syncStatus() {
  Logger.log(sync_readData_().length + ' projets, ' + sync_readFact_().length + ' enregistrements de facturation');
  Logger.log('En attente : ' + (PropertiesService.getScriptProperties().getProperty(SYNC_PENDING) || '[]'));
}

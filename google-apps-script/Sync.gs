/**
 * TEKYA – SYNC : mise à jour du Google Sheet depuis l'application Windows (sens unique : programme → Sheet).
 * ---------------------------------------------------------------------------------------------------
 * Fichier À AJOUTER au projet Apps Script existant (à côté de Code.gs, Store.gs, api.gs).
 *
 * INSTALLATION (une seule fois) :
 *  1) Créer un fichier de script nommé « Sync » et y coller ce code.
 *  2) Dans api.gs, ajouter UNE ligne dans const API_FN = { ... } :
 *         apiPushAll: apiPushAll,
 *  3) Déployer > Gérer les déploiements > (crayon) Modifier > Version : « Nouvelle version » > Déployer.
 *     Le lien /exec reste le même.
 *
 * FONCTIONNEMENT :
 *  - L'application envoie toute la base {v, data, fact} (projets + facturation).
 *  - Copie de sécurité du TEKYA_DATA.json actuel dans TEKYA_BACKUPS (TEKYA_DATA_AVANT_SYNC_<date>.json, 20 gardées).
 *  - TEKYA_DATA.json est remplacé par les données du programme.
 *  - Seules les feuilles des projets modifiés (ou sans feuille) sont régénérées (modèle « DBS4 MODEL »).
 *    Si le temps manque (limite Google de 6 min), les projets restants sont régénérés au prochain clic.
 *  - Les projets supprimés dans le programme ne suppriment PAS leur feuille (à supprimer à la main si besoin).
 */

const SYNC_PENDING = 'SYNC_PENDING';          // propriété : ids des projets dont la feuille reste à régénérer
const SYNC_BUDGET_MS = 4.5 * 60 * 1000;      // marge sous la limite de 6 minutes
const SYNC_BACKUP_KEEP = 20;

function apiPushAll(db, force) {
  const t0 = Date.now();
  if (!db || !Array.isArray(db.data) || !Array.isArray(db.fact)) throw new Error('Données invalides');
  if (!db.data.length) throw new Error('Aucun projet dans le programme : envoi refusé (protection).');
  db.data.forEach(function (r) {
    if (!Array.isArray(r) || r.length < 7 || !r[0] || !r[6] || typeof r[6] !== 'object') throw new Error('Ligne de projet invalide');
  });

  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let todo = [], S;
  try {
    S = storeLoad_();
    sync_backup_(S.file);

    /* projets à régénérer : contenu changé, pas de feuille, ou en attente d'un envoi précédent */
    const old = {};
    S.o.data.forEach(function (r) { old[String(r[0])] = r; });
    let pending = [];
    try { pending = JSON.parse(props.getProperty(SYNC_PENDING) || '[]'); } catch (e) { pending = []; }
    db.data.forEach(function (r) {
      const id = String(r[0]), o = old[id];
      if (o) { r[4] = o[4]; r[5] = o[5]; }                        // garder le lien vers la feuille existante
      else { r[4] = ''; r[5] = ''; }
      const changed = !o || JSON.stringify(o[6]) !== JSON.stringify(r[6]);
      if (force || changed || !r[4] || pending.indexOf(id) >= 0) todo.push(id);
    });

    S.o = {v: 1, data: db.data, fact: db.fact};
    S.file.setContent(JSON.stringify(S.o));
    props.setProperty(SYNC_PENDING, JSON.stringify(todo));
  } finally {
    lock.releaseLock();
  }

  /* régénération des feuilles (hors verrou : peut être longue) */
  const done = [], errors = [];
  for (let k = 0; k < todo.length; k++) {
    if (Date.now() - t0 > SYNC_BUDGET_MS) break;
    const id = todo[k];
    const r = S.o.data.filter(function (x) { return String(x[0]) === id; })[0];
    if (!r) { done.push(id); continue; }
    try {
      const p = JSON.parse(JSON.stringify(r[6]));
      const target = writeProjectSheet_(p, r[4]);
      r[4] = String(target.getSheetId()); r[5] = target.getName();
      done.push(id);
    } catch (e) {
      errors.push(r[1] + ' : ' + (e && e.message ? e.message : e));
      done.push(id);
    }
  }

  /* enregistrer les liens vers les feuilles + la liste restante */
  lock.waitLock(30000);
  try {
    const S2 = storeLoad_(), map = {};
    S.o.data.forEach(function (r) { map[String(r[0])] = r; });
    S2.o.data.forEach(function (r) { const n = map[String(r[0])]; if (n) { r[4] = n[4]; r[5] = n[5]; } });
    S2.file.setContent(JSON.stringify(S2.o));
    const left = todo.filter(function (id) { return done.indexOf(id) < 0; });
    props.setProperty(SYNC_PENDING, JSON.stringify(left));
    try { SpreadsheetApp.flush(); hideSystemSheets_(); } catch (e) { /* facultatif */ }
    return {
      projects: db.data.length, fact: db.fact.length,
      rebuilt: done.length - errors.length, remaining: left.length, errors: errors,
      seconds: Math.round((Date.now() - t0) / 1000), at: new Date().toISOString()
    };
  } finally {
    lock.releaseLock();
  }
}

function sync_backup_(file) {
  try {
    const parent = storeFolder_();
    const it = parent.getFoldersByName(STORE_BACKUP_DIR);
    const dir = it.hasNext() ? it.next() : parent.createFolder(STORE_BACKUP_DIR);
    const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd_HHmm');
    file.makeCopy('TEKYA_DATA_AVANT_SYNC_' + stamp + '.json', dir);
    const list = [], fi = dir.getFiles();
    while (fi.hasNext()) { const f = fi.next(); if (/^TEKYA_DATA_AVANT_SYNC_/.test(f.getName())) list.push(f); }
    list.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
    list.slice(SYNC_BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
  } catch (e) {
    throw new Error('Copie de sécurité impossible, envoi annulé : ' + e);
  }
}

/** Test depuis l'éditeur (▶) : affiche l'état sans rien modifier. */
function syncStatus() {
  const S = storeLoad_();
  Logger.log(S.o.data.length + ' projets, ' + S.o.fact.length + ' enregistrements de facturation');
  Logger.log('En attente : ' + (PropertiesService.getScriptProperties().getProperty(SYNC_PENDING) || '[]'));
}

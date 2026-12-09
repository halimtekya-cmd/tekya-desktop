/* GÉNÉRÉ depuis tekya.html (programme principal) : mêmes calculs. */
(function(){
'use strict';
const KEY='tekya_local_db_v1', PKEY='tekya_local_paused';
let mem=null;
const empty=()=>({v:1,data:[],fact:[]});
function read(){ if(mem) return mem; let s=null; try{s=localStorage.getItem(KEY)}catch(e){} mem=s?JSON.parse(s):empty(); return mem; }
function write(o){ try{localStorage.setItem(KEY,JSON.stringify(o))}catch(e){mem=null; throw new Error('تعذر الحفظ في المتصفح (الذاكرة ممتلئة أو محجوبة)')} mem=o; }
/* ===== بدائل خدمات Google ===== */
const LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};
const SpreadsheetApp={flush(){}};
const Utilities={getUuid:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')};
/* ===== منطق Code.gs و Store.gs و Locations.gs كما هو ===== */

/**
 * TEKYA – حاسب الكميات / Calcul des quantités
 * -------------------------------------------------------------
 * Backend Apps Script du fichier Index.html.
 *  - Sert l'interface (Web App) et l'ouvre aussi depuis le menu du Google Sheet.
 *  - Enregistre chaque projet dans la feuille cachée "_DATA" (source de vérité pour l'édition).
 *  - Génère / met à jour la feuille du projet À PARTIR DE LA FEUILLE MODÈLE "DBS4 MODEL" :
 *      B2 = liste déroulante PROPOSER / GLASS / BULDEX / VISE SUVE4250 / VISE SUVE3925
 *      PROPOSER  -> le tableau affiche les quantités des éléments par bloc
 *      matériau  -> le tableau affiche (quantité × quantité du matériau par unité)
 *  - Seules les feuilles des projets restent visibles (voir hideSystemSheets_ dans Archive.gs).
 *  - TRANSFERTS : p.tr = [{k, b, f, t, q, d}] déplace une quantité de l'élément f vers l'élément t dans le bloc b.
 *    apiAddTransfer accepte e.b === 'all' : le transfert est appliqué à tous les blocs (dans la limite du disponible).
 */

const SPREADSHEET_ID = '';
const DB_SHEET = '_DATA';
const GENERATE_SHEETS = false;  // false = plus de feuilles de projet dans Sheets (stockage JSON seul). true = comme avant (lent).
const TEMPLATE_SHEET = 'DBS4 MODEL';   // feuille modèle : NE PAS la supprimer ni la renommer
const CHUNK = 40000;          // taille max d'un morceau JSON par cellule (limite Sheets : 50 000)
const FIRST_CHUNK_COL = 7;    // colonne G : début des morceaux JSON (A id, B code, C nom, D date, E gid, F nom feuille)
const MATS = [
  {k: 'glass',  label: 'GLASS'},
  {k: 'buldex', label: 'BULDEX'},
  {k: 'v4250',  label: 'VISE SUVE4250'},
  {k: 'v3925',  label: 'VISE SUVE3925'}
];

/* ============================ Entrées ============================ */

/** Web App : https://script.google.com/macros/s/.../exec */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .append(HtmlService.createHtmlOutputFromFile('locations').getContent())
    .append(HtmlService.createHtmlOutputFromFile('pause').getContent())
    .append(HtmlService.createHtmlOutputFromFile('facturation').getContent())
    .append(HtmlService.createHtmlOutputFromFile('rapport').getContent())
    .append(HtmlService.createHtmlOutputFromFile('schema').getContent())
    .setTitle('TEKYA CHANTIER')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function apiPrintPdf(data) {
  var rows = data.rows, nc = rows[0].length;
  var ss = SpreadsheetApp.create('tmp_print_' + Date.now());
  try {
    var sh = ss.getSheets()[0];
    /* taille de police selon le nombre de colonnes : tableau grand et lisible sur A4 paysage */
    var fs = nc <= 8 ? 14 : nc <= 12 ? 12 : nc <= 18 ? 10 : nc <= 26 ? 9 : 8;
    var rg = sh.getRange(2, 1, rows.length, nc);
    rg.setValues(rows).setHorizontalAlignment('center').setVerticalAlignment('middle').setFontSize(fs)
      .setBorder(true, true, true, true, true, true);
    sh.getRange(2, 1, 2, nc).setFontWeight('bold').setBackground('#e8eef5');
    sh.getRange(4, 1, 1, nc).setFontWeight('bold').setBackground('#fff4cc');
    sh.autoResizeColumns(1, nc);   // avant d'écrire le titre : sinon la colonne A s'élargit à la longueur du titre
    sh.getRange(1, 1).setValue(data.title).setFontWeight('bold').setFontSize(fs + 3).setHorizontalAlignment('left');
    SpreadsheetApp.flush();
    var url = 'https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=pdf&size=A4' +
      '&portrait=false&fitw=true&gridlines=false&top_margin=0.3&bottom_margin=0.3' +
      '&left_margin=0.3&right_margin=0.3&horizontal_alignment=CENTER&gid=' + sh.getSheetId();
    var fname = String(data.fileName || data.title).replace(/[\\\/:*?"<>|]/g, '-');
    var blob = UrlFetchApp.fetch(url, {headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}})
      .getBlob().setName(fname + '.pdf');
    var f = DriveApp.createFile(blob);
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return {url: f.getUrl()};
  } finally {
    DriveApp.getFileById(ss.getId()).setTrashed(true);
  }
}

/** Menu dans le Google Sheet (apparaît après rechargement de la page). */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('TEKYA')
    .addItem('فتح حاسب الكميات / Ouvrir le calculateur', 'openCalculator')
    .addToUi();
}

function openCalculator() {
  const html = HtmlService.createHtmlOutputFromFile('Index').setWidth(1200).setHeight(780);
  SpreadsheetApp.getUi().showModalDialog(html, 'TEKYA CHANTIER');
}

/** À exécuter UNE fois depuis l'éditeur pour autoriser le script et créer la feuille _DATA. */
function setup() {
  db_();   // vérifie que TEKYA_DATA.json existe (sinon lancer migrateFromSheets())
  if (GENERATE_SHEETS) {
    if (!ss_().getSheetByName(TEMPLATE_SHEET)) throw new Error('Feuille modèle "' + TEMPLATE_SHEET + '" introuvable');
    hideSystemSheets_();
  }
  Logger.log('OK');
}

/* ============================ API appelée par l'interface ============================ */

function apiList() {
  const gids = {};
  let ssUrl = '';
  if (GENERATE_SHEETS) {
    const ss = ss_();
    ss.getSheets().forEach(s => { gids[String(s.getSheetId())] = true; });
    ssUrl = ss.getUrl();
  }
  const vals = db_().getDataRange().getValues();
  const projects = [];
  for (let r = 1; r < vals.length; r++) {
    const p = parseRow_(vals[r]);
    if (!p) continue;
    p._gid = (GENERATE_SHEETS && gids[String(vals[r][4])]) ? Number(vals[r][4]) : null;
    projects.push(p);
  }
  return {ssUrl: ssUrl, projects: projects};
}

/** Relit le projet (JSON en morceaux préfixés par 'J') d'une ligne de _DATA ; null si ligne vide ou illisible. */
function parseRow_(row) {
  if (!row || !row[0]) return null;
  let json = '';
  for (let c = FIRST_CHUNK_COL - 1; c < row.length; c++) {
    const v = row[c];
    if (v === '' || v === null) break;
    json += String(v).slice(1);
  }
  try { return JSON.parse(json); } catch (e) { return null; }
}

/** Écrit le projet sur une ligne du stockage (voir Store.gs). */
function saveRow_(sh, row, p, gid, sheetName) {
  const q = JSON.parse(JSON.stringify(p));
  delete q._gid;
  sh.putRow(row, [String(q.id), String(q.code), String(q.name), String(q.updatedAt),
                  String(gid == null ? '' : gid), String(sheetName == null ? '' : sheetName), 'J' + JSON.stringify(q)]);
}

function apiSave(p) {
  validate_(p);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    p.updatedAt = Date.now();
    const sh = db_();
    const vals = sh.getDataRange().getValues();
    let row = -1, oldGid = '', oldName = '';
    for (let r = 1; r < vals.length; r++) {
      if (String(vals[r][0]) === String(p.id)) {
        row = r + 1; oldGid = vals[r][4]; oldName = vals[r][5];
        const ex = parseRow_(vals[r]);                       // le journal des réalisations appartient au serveur
        p.log = (ex && Array.isArray(ex.log)) ? ex.log : [];
        break;
      }
    }
    if (row < 0) p.log = [];
    if (Array.isArray(p.perm)) {                              // éléments réordonnés : p.perm[nouvelle position] = ancienne position
      const pos = {};
      p.perm.forEach(function (o, n) { pos[String(o)] = n; });
      p.log = p.log.map(function (e) {
        const k = String(e.i);
        return pos.hasOwnProperty(k) ? Object.assign({}, e, {i: pos[k]}) : e;
      });
    }
    delete p.perm;
    let gidOut = oldGid, nameOut = oldName;
    if (GENERATE_SHEETS) {
      const target = writeProjectSheet_(p, oldGid);
      gidOut = target.getSheetId(); nameOut = target.getName();
    }
    if (row < 0) row = Math.max(sh.getLastRow(), 1) + 1;
    saveRow_(sh, row, p, gidOut, nameOut);
    if (GENERATE_SHEETS) {
      try { hideSystemSheets_(); } catch (e) { /* ignore */ }
      SpreadsheetApp.flush();
    }
    return {ok: true, updatedAt: p.updatedAt, gid: GENERATE_SHEETS ? gidOut : null, log: p.log, tr: p.tr, ad: p.ad};
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Réalisations (saisie des quantités réalisées) ---------- */

/** e = {b: n° de bloc (0..), i: n° d'élément (0..), q: quantité réalisée (entier > 0)} */
function apiAddReal(id, e) {
  return changeLog_(id, function (p, log) {
    const nb = p.blocs.length, ni = p.items.length;
    const b = parseInt(e && e.b, 10), i = parseInt(e && e.i, 10), q = parseInt(e && e.q, 10);
    if (!(b >= 0 && b < nb) || !(i >= 0 && i < ni)) throw new Error('Bloc ou élément invalide');
    if (!(q > 0 && q <= 1000000)) throw new Error('Quantité invalide');
    log.push({k: Utilities.getUuid().slice(0, 8), b: b, i: i, q: q, t: Date.now()});
    return log;
  });
}

function apiDelReal(id, k) {
  return changeLog_(id, function (p, log) { return log.filter(function (x) { return String(x.k) !== String(k); }); });
}

function changeLog_(id, fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = db_();
    const vals = sh.getDataRange().getValues();
    for (let r = 1; r < vals.length; r++) {
      if (String(vals[r][0]) !== String(id)) continue;
      const p = parseRow_(vals[r]);
      if (!p) throw new Error('Projet illisible');
      p.log = fn(p, Array.isArray(p.log) ? p.log : []);
      saveRow_(sh, r + 1, p, vals[r][4], vals[r][5]);
      let sheetOk = true;
      if (GENERATE_SHEETS) {
        try { updateRealSheet_(p, vals[r][4]); } catch (e) { sheetOk = false; }
        SpreadsheetApp.flush();
      }
      return {ok: true, log: p.log, sheetOk: sheetOk};
    }
    throw new Error('Projet introuvable');
  } finally {
    lock.releaseLock();
  }
}
/** vals = [{b: n° bloc, q: nouvelle quantité réalisée TOTALE de cette case}] pour l'élément i */
function apiSetRealItem(id, i, vals) {
  return changeLog_(id, function (p, log) {
    const nb = p.blocs.length, ni = p.items.length;
    i = parseInt(i, 10);
    if (!(i >= 0 && i < ni)) throw new Error('Élément invalide');
    const map = {};
    (vals || []).forEach(function (v) {
      const b = parseInt(v.b, 10), q = parseInt(v.q, 10);
      if (b >= 0 && b < nb && q >= 0 && q <= 1000000) map[b] = q;
    });
    log = log.filter(function (e) { return !(e.i === i && map.hasOwnProperty(e.b)); });
    Object.keys(map).forEach(function (b) {
      if (map[b] > 0) log.push({k: Utilities.getUuid().slice(0, 8), b: +b, i: i, q: map[b], t: Date.now()});
    });
    return log;
  });
}

/** vals = [{i: n° d'élément, q: nouvelle quantité réalisée TOTALE de cette case}] pour le bloc b */
function apiSetRealBloc(id, b, vals) {
  return changeLog_(id, function (p, log) {
    const nb = p.blocs.length, ni = p.items.length;
    b = parseInt(b, 10);
    if (!(b >= 0 && b < nb)) throw new Error('Bloc invalide');
    const map = {};
    (vals || []).forEach(function (v) {
      const i = parseInt(v.i, 10), q = parseInt(v.q, 10);
      if (i >= 0 && i < ni && q >= 0 && q <= 1000000) map[i] = q;
    });
    log = log.filter(function (e) { return !(e.b === b && map.hasOwnProperty(e.i)); });
    Object.keys(map).forEach(function (i) {
      if (map[i] > 0) log.push({k: Utilities.getUuid().slice(0, 8), b: b, i: +i, q: map[i], t: Date.now()});
    });
    return log;
  });
}

/** Matrice blocs × éléments des quantités réalisées, d'après le journal. */
function realMatrix_(p) {
  const nb = p.blocs.length, ni = p.items.length;
  const m = [];
  for (let b = 0; b < nb; b++) { m.push([]); for (let i = 0; i < ni; i++) m[b].push(0); }
  (p.log || []).forEach(function (e) { if (e.b >= 0 && e.b < nb && e.i >= 0 && e.i < ni) m[e.b][e.i] += toInt_(e.q); });
  return m;
}

function realValues_(p) {
  return realMatrix_(p).map(function (row) { return row.map(function (v) { return v > 0 ? v : ''; }); });
}

/** Met à jour uniquement le corps du tableau REALISER dans la feuille existante du projet (le gid ne change pas). */
function updateRealSheet_(p, gid) {
  const sh = sheetByGid_(gid);
  if (!sh) return;
  const nb = p.blocs.length, ni = p.items.length;
  const t2 = 5 + nb + 4, t2f = t2 + 4;                   // mêmes positions que buildFromTemplate_
  if (String(sh.getRange(t2, 1).getValue()) !== 'REALISER') return;   // feuille d'une ancienne disposition : ignorée
  sh.getRange(t2f, 3, nb, ni).setValues(realValues_(p));
}

/* ---------- Transferts de quantité entre éléments ---------- */

/** Relit le projet, applique fn(p, tr) -> nouveau tableau de transferts, puis enregistre via apiSave (la feuille est reconstruite). */
function changeTr_(id, fn) {
  const vals = db_().getDataRange().getValues();
  let p = null;
  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][0]) === String(id)) { p = parseRow_(vals[r]); break; }
  }
  if (!p) throw new Error('Projet introuvable');
  p.tr = fn(p, Array.isArray(p.tr) ? p.tr : []);
  return apiSave(p);
}

/**
 * e = {b: n° de bloc OU 'all', f: élément source, t: élément destination, q: quantité (entier > 0)}
 *  - b = n° de bloc : transfert dans ce bloc (refusé si q dépasse le disponible).
 *  - b = 'all'      : transfert appliqué à chaque bloc ; dans un bloc, on transfère min(q, disponible)
 *                     (disponible = requis − réalisé) ; les blocs sans disponible sont ignorés.
 */
function apiAddTransfer(id, e) {
  return changeTr_(id, function (p, tr) {
    const nb = p.blocs.length, ni = p.items.length;
    const f = parseInt(e && e.f, 10), t = parseInt(e && e.t, 10), q = parseInt(e && e.q, 10);
    if (!(f >= 0 && f < ni) || !(t >= 0 && t < ni) || f === t) throw new Error('Bloc ou élément invalide');
    if (!(q > 0 && q <= 1000000)) throw new Error('Quantité invalide');
    const all = !!e && e.b === 'all';
    const list = all ? p.blocs.map(function (_, i) { return i; }) : [parseInt(e && e.b, 10)];
    const rm = realMatrix_(p);
    let n = 0;
    list.forEach(function (b) {
      if (!(b >= 0 && b < nb)) throw new Error('Bloc ou élément invalide');
      if (all) {
        const av = Math.floor(bTot_(p, p.blocs[b], f, b) - rm[b][f] + 1e-9);
        const qq = Math.min(q, av);
        if (qq > 0) { tr.push({k: Utilities.getUuid().slice(0, 8), b: b, f: f, t: t, q: qq, d: Date.now()}); n++; }
      } else {
        if (q > bTot_(p, p.blocs[b], f, b) + 1e-9) throw new Error('Quantité supérieure au disponible');
        tr.push({k: Utilities.getUuid().slice(0, 8), b: b, f: f, t: t, q: q, d: Date.now()}); n++;
      }
    });
    if (!n) throw new Error('Quantité supérieure au disponible');
    return tr;
  });
}

function apiDelTransfer(id, k) {
  return changeTr_(id, function (p, tr) { return tr.filter(function (x) { return String(x.k) !== String(k); }); });
}

/* ---------- Augmentations de quantité d'un élément (p.ad = [{k, b, i, q, d}]) ---------- */

/** Relit le projet, applique fn(p, ad) -> nouveau tableau d'augmentations, puis enregistre via apiSave (la feuille est reconstruite). */
function changeAd_(id, fn) {
  const vals = db_().getDataRange().getValues();
  let p = null;
  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][0]) === String(id)) { p = parseRow_(vals[r]); break; }
  }
  if (!p) throw new Error('Projet introuvable');
  p.ad = fn(p, Array.isArray(p.ad) ? p.ad : []);
  return apiSave(p);
}

/**
 * e = {b: n° de bloc OU 'all', i: élément, q: quantité (entier > 0), s: 1 (augmentation, défaut) ou -1 (diminution)}
 *  - augmentation : ajoute q dans le bloc (ou dans chaque bloc si 'all').
 *  - diminution   : retire q, sans dépasser le disponible (requis − réalisé) ;
 *                   bloc précis : refusé si q > disponible ; 'all' : on retire min(q, disponible) dans chaque bloc.
 */
function apiAddIncrease(id, e) {
  return changeAd_(id, function (p, ad) {
    const nb = p.blocs.length, ni = p.items.length;
    const i = parseInt(e && e.i, 10), q = parseInt(e && e.q, 10), s = (e && Number(e.s) === -1) ? -1 : 1;
    if (!(i >= 0 && i < ni)) throw new Error('Bloc ou élément invalide');
    if (!(q > 0 && q <= 1000000)) throw new Error('Quantité invalide');
    const all = !!e && e.b === 'all';
    const list = all ? p.blocs.map(function (_, k) { return k; }) : [parseInt(e && e.b, 10)];
    const rm = realMatrix_(p);
    let n = 0;
    list.forEach(function (b) {
      if (!(b >= 0 && b < nb)) throw new Error('Bloc ou élément invalide');
      let qq = q;
      if (s === -1) {
        const av = Math.floor(bTot_(p, p.blocs[b], i, b) - rm[b][i] + 1e-9);
        if (all) qq = Math.min(q, av);
        else if (q > av) throw new Error('Quantité supérieure au disponible');
      }
      if (qq > 0) { ad.push({k: Utilities.getUuid().slice(0, 8), b: b, i: i, q: qq, s: s, d: Date.now()}); n++; }
    });
    if (!n) throw new Error('Quantité supérieure au disponible');
    return ad;
  });
}

function apiDelIncrease(id, k) {
  return changeAd_(id, function (p, ad) { return ad.filter(function (x) { return String(x.k) !== String(k); }); });
}

function apiDelete(id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = db_();
    const vals = sh.getDataRange().getValues();
    for (let r = 1; r < vals.length; r++) {
      if (String(vals[r][0]) === String(id)) {
        const gid = vals[r][4];
        sh.deleteRow(r + 1);
        const s = GENERATE_SHEETS ? sheetByGid_(gid) : null;
        if (s && s.getName() !== DB_SHEET && s.getName() !== TEMPLATE_SHEET) {
          try { ss_().deleteSheet(s); } catch (e) { s.clear(); }
        }
        break;
      }
    }
    return {ok: true};
  } finally {
    lock.releaseLock();
  }
}

/* ============================ Feuille du projet (basée sur le modèle) ============================ */

/**
 * Crée une copie de la feuille modèle, la remplit avec le projet, puis (si le projet existait)
 * supprime l'ancienne feuille et reprend sa position. Le gid de la feuille change donc à chaque enregistrement.
 */
function writeProjectSheet_(p, oldGid) {
  const ss = ss_();
  const tpl = ss.getSheetByName(TEMPLATE_SHEET);
  if (!tpl) throw new Error('Feuille modèle "' + TEMPLATE_SHEET + '" introuvable');
  const old = (oldGid !== '' && oldGid !== null && oldGid !== undefined) ? sheetByGid_(oldGid) : null;

  const sh = tpl.copyTo(ss);
  try {
    sh.showSheet();
    buildFromTemplate_(sh, p);
  } catch (e) {
    try { ss.deleteSheet(sh); } catch (x) { /* ignore */ }
    throw e;
  }

  let idx = 0;
  if (old && old.getName() !== TEMPLATE_SHEET && old.getName() !== DB_SHEET) {
    idx = old.getIndex();
    ss.deleteSheet(old);
  }
  sh.setName(uniqueName_(ss, sheetNameFor_(p.code), sh));
  if (idx) { ss.setActiveSheet(sh); ss.moveActiveSheet(idx); }
  return sh;
}

/**
 * Disposition : des tableaux EMPILÉS les uns sous les autres, chacun avec la même structure :
 *    ligne 1 : code projet | nom du projet
 *    ligne 2 : nom du tableau (PROPOSER, REALISER, GLASS, BULDEX, VISE SUVE4250, VISE SUVE3925)
 *    lignes 3-4 : TEKYA/NOMBRE + éléments ; BLOC/ETAGE + dimensions
 *    ligne 5 : TOTAL ; puis une ligne par bloc
 *  - PROPOSER : quantités des éléments par bloc
 *  - REALISER : quantités réalisées (saisies depuis l'application)
 *  - matériaux : quantité de l'élément × quantité du matériau par unité
 *  Tout en bas : tableau MATÉRIAUX (lignes masquées, quantité par unité) et tableau QUANTITÉS DE BASE (source des formules).
 */
function buildFromTemplate_(sh, p) {
  const ss = ss_();
  const ni = p.items.length, nb = p.blocs.length;
  const nMain = 2 + ni;                           // colonnes du tableau principal
  const nCols = Math.max(nMain, 10);              // le tableau matériaux a 10 colonnes
  const FIRST = 6, LAST = FIRST + nb - 1;         // lignes des blocs du 1er tableau
  const BLK = nb + 7;                             // hauteur d'un tableau (5 lignes d'en-tête + blocs) + 2 lignes vides
  const R0 = k => 1 + k * BLK;                    // 1re ligne (titre) du tableau k
  const KINDS = [{label: 'PROPOSER', kind: 'p'}, {label: 'REALISER', kind: 'r'}]
    .concat(MATS.map((m, idx) => ({label: m.label, kind: 'm', m: idx})));
  const END = R0(KINDS.length - 1) + 4 + nb;      // dernière ligne du dernier tableau
  const M0 = END + 3, MH = M0 + 1, MT = MH + ni + 1;   // matériaux : titre / en-tête / total
  const B0 = MT + 3, BH = B0 + 1;                 // quantités de base : titre / en-tête
  const nRows = BH + nb + 1;
  const PASTE_FORMAT = SpreadsheetApp.CopyPasteType.PASTE_FORMAT;

  /* --- 1. adapter le nombre de colonnes d'éléments du modèle --- */
  const head = sh.getRange(3, 1, 1, sh.getMaxColumns()).getValues()[0];
  let tLast = 3;
  for (let c = head.length; c >= 3; c--) { if (String(head[c - 1]).trim() !== '') { tLast = c; break; } }
  const tItems = tLast - 2;

  sh.getRange(1, 1, 2, sh.getMaxColumns()).breakApart();
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearDataValidations();

  if (ni < tItems) {
    sh.deleteColumns(3 + ni, tItems - ni);
  } else if (ni > tItems) {
    const add = ni - tItems, w = sh.getColumnWidth(tLast);
    sh.insertColumnsAfter(tLast, add);
    sh.getRange(1, tLast, 6, 1).copyTo(sh.getRange(1, tLast + 1, 6, add), PASTE_FORMAT, false);
    sh.setColumnWidths(tLast + 1, add, w);
  }
  if (sh.getMaxColumns() < nCols) sh.insertColumnsAfter(sh.getMaxColumns(), nCols - sh.getMaxColumns());
  const maxC = sh.getMaxColumns();

  /* --- 2. adapter les lignes : on garde les 6 premières (la ligne 6 sert de modèle de mise en forme) --- */
  const mr = sh.getMaxRows();
  if (mr > 6) sh.deleteRows(7, mr - 6);
  if (sh.getMaxRows() < nRows) sh.insertRowsAfter(sh.getMaxRows(), nRows - sh.getMaxRows());
  sh.getRange(1, 1, 6, maxC).clearContent();
  if (nb > 1) sh.getRange(6, 1, 1, nMain).copyTo(sh.getRange(7, 1, nb - 1, nMain), PASTE_FORMAT, false);
  sh.getRange(LAST + 1, 1, sh.getMaxRows() - LAST, maxC).clear();   // zone des tableaux du bas : repartir à zéro

  /* --- 3. tableaux empilés --- */
  const stamp = Utilities.formatDate(new Date(p.updatedAt), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm');
  const h3 = ['TEKYA', 'NOMBRE'].concat(p.items.map(String));
  const h4 = ['BLOC', 'ETAGE'].concat(p.items.map((_, i) => dim_(p.dims[i])));
  /* IMPORTANT : les formules sont écrites avec setFormulas() (syntaxe anglaise) ; setValues() interprète la formule
     selon la langue du fichier. Les formules n'utilisent que + * SUM : aucun séparateur d'arguments. */
  const numFmt = (rg) => { try { rg.setNumberFormat('General'); } catch (e) { rg.setNumberFormat('#,##0.##'); } };

  KINDS.forEach((K, k) => {
    const r0 = R0(k), rl = r0 + 1, rh = r0 + 2, rt = r0 + 4, rf = r0 + 5, rL = rf + nb - 1;
    if (k > 0) {   /* même mise en forme que le 1er tableau */
      sh.getRange(1, 1, 1, nMain).copyTo(sh.getRange(r0, 1, 1, nMain), PASTE_FORMAT, false);
      sh.getRange(2, 1, 1, nMain).copyTo(sh.getRange(rl, 1, 1, nMain), PASTE_FORMAT, false);
      sh.getRange(3, 1, 3, nMain).copyTo(sh.getRange(rh, 1, 3, nMain), PASTE_FORMAT, false);
      sh.getRange(6, 1, 1, nMain).copyTo(sh.getRange(rf, 1, nb, nMain), PASTE_FORMAT, false);
    }
    sh.getRange(r0, 1, 2, nMain).breakApart();

    const t = sh.getRange(r0, 1, 1, 2);                          // ligne titre : code + nom
    t.setNumberFormat('@');
    t.setValues([[String(p.code), String(p.name)]]);
    sh.getRange(r0, 2, 1, Math.min(7, nMain - 1)).merge();

    sh.getRange(rl, 1).setValue(K.label);                         // nom du tableau
    if (k === 0 && nMain >= 3) sh.getRange(rl, 3).setValue('Mis à jour le ' + stamp);

    const hr = sh.getRange(rh, 1, 2, nMain);                      // en-têtes
    hr.setNumberFormat('@');
    hr.setValues([h3, h4]);

    numFmt(sh.getRange(rt, 1, nb + 1, nMain));                    // TOTAL + blocs
    sh.getRange(rt, 1).setValue('TOTAL');
    const c0 = K.kind === 'r' ? 3 : 2;                            // REALISER : colonne ETAGE vide, pas de total
    const tot = [];
    for (let c = c0; c <= nMain; c++) tot.push('=SUM(' + col_(c) + rf + ':' + col_(c) + rL + ')');
    sh.getRange(rt, c0, 1, nMain - c0 + 1).setFormulas([tot]);

    sh.getRange(rf, 1, nb, 1).setValues(p.blocs.map((b, bi) => [bi + 1]));
    if (K.kind !== 'r') sh.getRange(rf, 2, nb, 1).setValues(p.blocs.map(b => [toNum_(b.floors)]));
    if (K.kind === 'r') {
      if ((p.log || []).length) sh.getRange(rf, 3, nb, ni).setValues(realValues_(p));
    } else {
      sh.getRange(rf, 3, nb, ni).setFormulas(p.blocs.map((b, bi) => p.items.map((_, i) => {
        const base = col_(3 + i) + (BH + 1 + bi);
        return K.kind === 'p' ? '=' + base : '=' + base + '*$' + col_(2 + K.m) + '$' + (MH + 1 + i);
      })));
    }
  });

  /* --- 5. tableau MATÉRIAUX --- */
  const mh = ['ELEMENT'].concat(MATS.map(m => m.label), ['QTÉ TOTALE'], MATS.map(m => m.label + ' (TOTAL)'));
  sh.getRange(M0, 1).setValue('MATÉRIAUX — quantité par unité d\'élément');
  const mhr = sh.getRange(MH, 1, 1, mh.length);
  mhr.setNumberFormat('@');
  mhr.setValues([mh]);

  numFmt(sh.getRange(MH + 1, 1, ni, mh.length));
  sh.getRange(MH + 1, 1, ni, 1).setFormulas(p.items.map((_, i) => ['=' + col_(3 + i) + '$3']));            // A : nom
  sh.getRange(MH + 1, 2, ni, 4).setValues(p.items.map((_, i) => MATS.map(m => toInt_(p.mats[i][m.k]))));   // B..E : par unité
  const mf = [];
  for (let i = 0; i < ni; i++) {
    const r = MH + 1 + i;
    const row = ['=SUM(' + col_(3 + i) + (BH + 1) + ':' + col_(3 + i) + (BH + nb) + ')'];   // F : quantité totale
    MATS.forEach((m, k) => row.push('=F' + r + '*' + col_(2 + k) + r));                      // G..J : totaux
    mf.push(row);
  }
  sh.getRange(MH + 1, 6, ni, 5).setFormulas(mf);

  sh.getRange(MT, 1).setValue('TOTAL');
  const tf = ['=SUM(F' + (MH + 1) + ':F' + (MT - 1) + ')'];
  MATS.forEach((m, k) => tf.push('=SUM(' + col_(7 + k) + (MH + 1) + ':' + col_(7 + k) + (MT - 1) + ')'));
  sh.getRange(MT, 6, 1, 5).setFormulas([tf]);

  /* --- 6. tableau QUANTITÉS DE BASE (source des formules du tableau principal) : inclut les transferts --- */
  sh.getRange(B0, 1).setValue('QUANTITÉS DE BASE (étages + sous-sols + transferts) — utilisées par les tableaux du haut, ne pas modifier');
  sh.getRange(BH, 1, 1, 2).setValues([['BLOC', 'SOUS-SOL']]);
  sh.getRange(BH, 3, 1, ni).setFormulas([p.items.map((_, i) => '=' + col_(3 + i) + '$3')]);
  const bbr = sh.getRange(BH + 1, 1, nb, nMain);
  numFmt(bbr);
  bbr.setValues(p.blocs.map((b, bi) =>
    [bi + 1, toNum_(b.under)].concat(p.items.map((_, i) => bTot_(p, b, i, bi)))));

  /* --- 7. mise en forme des tableaux du bas --- */
  const border = (rg) => rg.setBorder(true, true, true, true, true, true, '#c9d3e0', SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange(M0, 1).setFontWeight('bold').setFontSize(12);
  sh.getRange(MH, 1, 1, mh.length).setBackground('#173a80').setFontColor('#ffffff').setFontWeight('bold').setWrap(true);
  sh.getRange(MT, 1, 1, mh.length).setBackground('#fff4cc').setFontWeight('bold');
  sh.getRange(MH, 1, ni + 2, mh.length).setHorizontalAlignment('center').setVerticalAlignment('middle');
  border(sh.getRange(MH, 1, ni + 2, mh.length));

  sh.getRange(B0, 1).setFontWeight('bold').setFontSize(10).setFontColor('#667085');
  sh.getRange(BH, 1, 1, nMain).setBackground('#667085').setFontColor('#ffffff').setFontWeight('bold');
  sh.getRange(BH + 1, 1, nb, nMain).setFontColor('#667085');
  sh.getRange(BH, 1, nb + 1, nMain).setHorizontalAlignment('center').setVerticalAlignment('middle');
  border(sh.getRange(BH, 1, nb + 1, nMain));

  /* le tableau MATÉRIAUX (quantité par unité) n'est plus affiché : lignes masquées, mais source des tableaux GLASS, BULDEX, VISE */
  sh.hideRows(M0, MT - M0 + 1);

  sh.setFrozenRows(0);   // tableaux empilés : pas de lignes figées
  return sh;
}

/* ============================ Utilitaires ============================ */

function ss_() { return SpreadsheetApp.openById(SPREADSHEET_ID); }

/** Stockage des projets : fichier JSON dans Drive (voir Store.gs). Relu à chaque appel. */
function db_() { return new Table_('data'); }

function sheetByGid_(gid) {
  const sheets = ss_().getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (String(sheets[i].getSheetId()) === String(gid)) return sheets[i];
  }
  return null;
}

function sheetNameFor_(code) {
  let n = String(code).replace(/[\[\]\*\?\/\\:]/g, '-').replace(/^'+/, '').trim().slice(0, 90);
  if (!n || n === DB_SHEET || n === TEMPLATE_SHEET) n = 'Projet';
  return n;
}

function uniqueName_(ss, base, self) {
  let name = base, k = 2;
  for (;;) {
    const ex = ss.getSheetByName(name);
    if (!ex || (self && ex.getSheetId() === self.getSheetId())) return name;
    name = base + ' (' + k + ')';
    k++;
  }
}

function col_(n) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Dimension au format du modèle : 1190×1390 -> 1190X1390 */
function dim_(v) { return String(v || '').toUpperCase().replace(/[×*]/g, 'X').replace(/\s+/g, ''); }

function toNum_(v) { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; }
function toInt_(v) { const n = parseInt(v, 10); return isFinite(n) && n > 0 ? n : 0; }
function r2_(x) { return Math.round(x * 100) / 100; }
/** Quantités par niveau d'un bloc : les siennes s'il est personnalisé, sinon celles du modèle commun du projet. */
function cnt_(p, b) {
  if (b.custom) return b;
  const t = (p.tpls && (p.tpls[parseInt(b.type, 10) || 0] || p.tpls[0])) || p.tpl;
  return t || b;
}
function isS_(v) { return String(v == null ? '' : v).trim().toUpperCase() === 'S'; }
/** Formule d'un élément « S » : E = étages, C = sous-sols (+ - * / parenthèses). NaN si invalide. */
function rnd_(v, m) { return m === 'UP' || m === 'up' ? Math.ceil(v - 1e-9) : m === 'DOWN' || m === 'down' ? Math.floor(v + 1e-9) : m === 'ROUND' || m === 'near' ? Math.round(v + 1e-9) : v; }
function evalF_(expr, E, C) {
  const src = String(expr || '').replace(/,/g, '.').replace(/[×]/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  if (!src) return NaN;
  const T = src.toUpperCase().match(/\d+\.?\d*|\.\d+|UP|DOWN|ROUND|[EC+\-*\/()]/g);
  if (!T || T.join('') !== src.toUpperCase()) return NaN;
  let k = 0;
  function ex() { let v = tm(); while (T[k] === '+' || T[k] === '-') { const o = T[k++]; const r = tm(); v = o === '+' ? v + r : v - r; } return v; }
  function tm() { let v = un(); while (T[k] === '*' || T[k] === '/') { const o = T[k++]; const r = un(); v = o === '*' ? v * r : v / r; } return v; }
  function un() { if (T[k] === '-') { k++; return -un(); } if (T[k] === '+') { k++; return un(); } return at(); }
  function at() {
    const x = T[k++];
    if (x === undefined) return NaN;
    if (x === 'E') return E; if (x === 'C') return C;
    if (x === 'UP' || x === 'DOWN' || x === 'ROUND') { if (T[k++] !== '(') return NaN; const v = ex(); if (T[k++] !== ')') return NaN; return rnd_(v, x); }
    if (x === '(') { const v = ex(); if (T[k++] !== ')') return NaN; return v; }
    const n = parseFloat(x); return isFinite(n) ? n : NaN;
  }
  const v = ex();
  return k === T.length && isFinite(v) ? v : NaN;
}

/** Transferts : quantité nette ajoutée (+) ou retirée (−) à l'élément i dans le bloc d'indice bi. */
function trNet_(p, bi, i) {
  let s = 0;
  (p.tr || []).forEach(function (e) {
    if (Number(e.b) !== bi) return;
    if (Number(e.t) === i) s += toInt_(e.q);
    if (Number(e.f) === i) s -= toInt_(e.q);
  });
  return s;
}
/** Augmentations : quantité ajoutée à l'élément i dans le bloc d'indice bi. */
function adNet_(p, bi, i) {
  let s = 0;
  (p.ad || []).forEach(function (e) {
    if (Number(e.b) === bi && Number(e.i) === i) s += (Number(e.s) === -1 ? -1 : 1) * toInt_(e.q);   // s = -1 : diminution
  });
  return s;
}
/** Quantité de base (étages + sous-sols), sans les transferts. */
function bBase_(p, b, i) {
  const c = cnt_(p, b);
  if (isS_(c.normal[i]) || isS_(c.underc[i])) { let v = evalF_(c.f && c.f[i], toNum_(b.floors), toNum_(b.under)); v = rnd_(v, c.fr && c.fr[i]); return isFinite(v) && v > 0 ? r2_(v) : 0; }
  return r2_(toNum_(b.floors) * toInt_(c.normal[i]) + toNum_(b.under) * toInt_(c.underc[i]));
}
/** Quantité d'un élément dans un bloc, transferts inclus. bi (indice du bloc) est facultatif. */
function bTot_(p, b, i, bi) {
  if (bi === undefined) bi = p.blocs.indexOf(b);
  return r2_(Math.max(0, bBase_(p, b, i) + (bi >= 0 ? trNet_(p, bi, i) + adNet_(p, bi, i) : 0)));
}

function validate_(p) {
  if (!p || typeof p !== 'object') throw new Error('Projet invalide');
  if (!p.id || !String(p.name || '').trim() || !String(p.code || '').trim()) throw new Error('Nom ou code manquant');
  if (!Array.isArray(p.items) || !Array.isArray(p.blocs) || !Array.isArray(p.mats)) throw new Error('Données invalides');
  const ni = p.items.length;
  if (!ni || !p.blocs.length) throw new Error('Aucun bloc ou aucun élément');
  if (p.mats.length !== ni) throw new Error('Matériaux incohérents');
  if (p.tpl && (!Array.isArray(p.tpl.normal) || !Array.isArray(p.tpl.underc))) throw new Error('Modèle commun invalide');
  if (p.tpls) {
    if (!Array.isArray(p.tpls) || !p.tpls.length) throw new Error('Modèles communs invalides');
    p.tpls.forEach(function (t) { if (!t || !Array.isArray(t.normal) || !Array.isArray(t.underc)) throw new Error('Modèle commun invalide'); });
  }
  p.blocs.forEach(function (b) {
    if (!Array.isArray(b.normal) || b.normal.length !== ni || !Array.isArray(b.underc) || b.underc.length !== ni) {
      throw new Error('Données de bloc incohérentes');
    }
  });
  /* transferts : on ne garde que ceux dont les indices existent encore */
  p.tr = (Array.isArray(p.tr) ? p.tr : []).filter(function (e) {
    return e && Number(e.b) >= 0 && Number(e.b) < p.blocs.length &&
      Number(e.f) >= 0 && Number(e.f) < ni && Number(e.t) >= 0 && Number(e.t) < ni &&
      Number(e.f) !== Number(e.t) && toInt_(e.q) > 0;
  });
  /* augmentations : même nettoyage */
  p.ad = (Array.isArray(p.ad) ? p.ad : []).filter(function (e) {
    return e && Number(e.b) >= 0 && Number(e.b) < p.blocs.length &&
      Number(e.i) >= 0 && Number(e.i) < ni && toInt_(e.q) > 0;
  });
  const d = Array.isArray(p.dims) ? p.dims : [];
  p.dims = p.items.map(function (_, i) { return String(d[i] || ''); });
}

/** OPTIONNEL : régénère dans Sheets les feuilles de tous les projets à partir des données (pour les consulter). À lancer à la main. */
function rebuildAllSheets() {
  const sh = db_(), vals = sh.getDataRange().getValues();
  for (let r = 1; r < vals.length; r++) {
    const p = parseRow_(vals[r]);
    if (!p) continue;
    const target = writeProjectSheet_(p, vals[r][4]);
    saveRow_(sh, r + 1, p, target.getSheetId(), target.getName());
  }
  Logger.log('Feuilles régénérées : ' + (vals.length - 1));
}


/**
 * TEKYA – STORE : stockage des données dans un fichier JSON de Google Drive (remplace les feuilles _DATA et _FACT3).
 * Fichier À AJOUTER au projet Apps Script (à côté de Code.gs) : « Store.gs ».
 *
 *  - Fichier : TEKYA_DATA.json, dans le même dossier Drive que le Google Sheet.
 *  - Copie de sécurité automatique : une par jour dans le dossier TEKYA_BACKUPS (les 30 dernières sont gardées).
 *  - db_() (projets) et fx_storeSheet_() (facturation) renvoient un objet qui se comporte comme la feuille
 *    (getDataRange().getValues(), getLastRow(), deleteRow()) : le reste du code ne change pas.
 *  - Toutes les écritures se font déjà sous LockService (apiSave, changeLog_, apiSaveSchema, fx_withLock_).
 *
 * À lancer UNE fois depuis l'éditeur : migrateFromSheets()
 */
const STORE_NAME = 'TEKYA_DATA.json';
const STORE_PROP = 'STORE_FILE_ID';
const STORE_BACKUP_DIR = 'TEKYA_BACKUPS';
const STORE_BACKUP_KEEP = 30;
const STORE_META = {data: 6, fact: 5};   // nombre de colonnes avant le JSON
const STORE_HEAD = {
  data: ['id', 'code', 'name', 'updatedAt', 'gid', 'sheet', 'json (J + morceaux) →'],
  fact: ['id', 'pid', 'kind', 'n', 'ts', 'json (J + morceaux) →']
};

function storeFolder_() {
  try {
    const ps = DriveApp.getFileById(SPREADSHEET_ID).getParents();
    if (ps.hasNext()) return ps.next();
  } catch (e) { /* ignore */ }
  return DriveApp.getRootFolder();
}

function storeFile_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(STORE_PROP);
  if (id) {
    try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (e) { /* ignore */ }
  }
  const it = storeFolder_().getFilesByName(STORE_NAME);
  while (it.hasNext()) {
    const f = it.next();
    if (!f.isTrashed()) { props.setProperty(STORE_PROP, f.getId()); return f; }
  }
  throw new Error('Fichier ' + STORE_NAME + ' introuvable : lancez migrateFromSheets() une fois depuis l\'éditeur.');
}

function storeLoad_() {
  const file = storeFile_();
  let o;
  try { o = JSON.parse(file.getBlob().getDataAsString('UTF-8')); }
  catch (e) { throw new Error(STORE_NAME + ' illisible : ' + e); }
  if (!o || !Array.isArray(o.data) || !Array.isArray(o.fact)) throw new Error(STORE_NAME + ' : structure invalide');
  return {file: file, o: o};
}

/** Copie de sécurité : au plus une par jour, faite avant la 1re écriture du jour. Ne bloque jamais l'enregistrement. */
function storeBackup_(file) {
  try {
    const props = PropertiesService.getScriptProperties();
    const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    if (props.getProperty('STORE_LAST_BACKUP') === today) return;
    const parent = storeFolder_();
    const it = parent.getFoldersByName(STORE_BACKUP_DIR);
    const dir = it.hasNext() ? it.next() : parent.createFolder(STORE_BACKUP_DIR);
    file.makeCopy('TEKYA_DATA_' + today + '.json', dir);
    props.setProperty('STORE_LAST_BACKUP', today);
    const list = [], fi = dir.getFiles();
    while (fi.hasNext()) { const f = fi.next(); if (/^TEKYA_DATA_\d{4}-\d{2}-\d{2}\.json$/.test(f.getName())) list.push(f); }
    list.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
    list.slice(STORE_BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
  } catch (e) { console.error('backup : ' + e); }
}

/** Table qui imite l'interface de feuille utilisée par le code existant. Lecture fraîche à chaque création. */
function Table_(name) {
  this.name = name;
  this.S = storeLoad_();
  this.rows = this.S.o[name];
}
Table_.prototype.getDataRange = function () {
  const self = this, m = STORE_META[this.name];
  return {getValues: function () {
    return [STORE_HEAD[self.name]].concat(self.rows.map(function (r) {
      return r.slice(0, m).concat(['J' + JSON.stringify(r[m])]);
    }));
  }};
};
Table_.prototype.getLastRow = function () { return this.rows.length + 1; };
/** row = numéro de ligne « feuille » (2 = 1re donnée) ; arr = [colonnes..., 'J' + json]. */
Table_.prototype.putRow = function (row, arr) {
  const m = STORE_META[this.name], idx = row - 2;
  if (idx < 0) throw new Error('Ligne invalide');
  const s = String(arr[m]);
  const rec = arr.slice(0, m).map(String).concat([JSON.parse(s.charAt(0) === 'J' ? s.slice(1) : s)]);
  if (idx >= this.rows.length) this.rows.push(rec); else this.rows[idx] = rec;
  this.save_();
};
Table_.prototype.deleteRow = function (row) {
  const idx = row - 2;
  if (idx >= 0 && idx < this.rows.length) { this.rows.splice(idx, 1); this.save_(); }
};
Table_.prototype.save_ = function () {
  storeBackup_(this.S.file);
  this.S.file.setContent(JSON.stringify(this.S.o));
};


/* ============================================================
   Locations.gs — روابط مواقع المشاريع على Google Maps (تطبيق TEKYA CHANTIER)
   ------------------------------------------------------------
   لإضافة موقع: أضف سطرًا جديدًا بين القوسين بالشكل:
     'كود المشروع': 'رابط Google Maps',
   - الكود يطابق ما يظهر على البطاقة (مثل DAB1)، وحالة الأحرف لا تهم.
   - لا تنسَ الفاصلة , في آخر كل سطر.
   - بعد أي تعديل: Deploy ← Manage deployments ← Edit ← New version.
   ============================================================ */

const CHANTIER_LOCATIONS = {
  'DAB1': 'https://maps.app.goo.gl/WvMRMzNHVDTTXfiX7',
  'DAT1': 'https://maps.app.goo.gl/d6xSx8DDg4iZuQxG9',
   'DAT2': 'https://maps.app.goo.gl/d6xSx8DDg4iZuQxG9',
   'DBS3': 'https://maps.app.goo.gl/U8VApdeM6oa8u4Dv6',
   'DBS4': 'https://maps.app.goo.gl/U8VApdeM6oa8u4Dv6',
   'DTSB1': 'https://maps.app.goo.gl/5uimF1KG61YsfpkY7',
    'DTSB2': 'https://maps.app.goo.gl/5uimF1KG61YsfpkY7',
    'DTSB3': 'https://maps.app.goo.gl/5uimF1KG61YsfpkY7',

};

/* تعيد {الكود بحروف كبيرة: الرابط} — روابط https فقط */
function chantierLocations() {
  if (typeof guard_ === 'function') guard_();   // إن وُجدت دالة الحماية في المشروع
  const out = {};
  Object.keys(CHANTIER_LOCATIONS).forEach(function (k) {
    const u = String(CHANTIER_LOCATIONS[k] || '').trim();
    if (/^https:\/\//i.test(u)) out[String(k).trim().toUpperCase()] = u;
  });
  return out;
}

/* ===== Facturation.gs (tel quel) ===== */

/**
 * TEKYA – FACTURATION (module intégré au projet principal)
 * ---------------------------------------------------------------
 * Fichier à ajouter tel quel dans le projet Apps Script TEKYA, avec facturation.html.
 * Tous les noms sont préfixés « fx » / FX_ pour ne pas entrer en conflit avec les autres fichiers.
 * Appels depuis la page : fx_api_open, fx_api_calc, fx_api_saveCfg, fx_api_saveSituation, fx_api_sits, fx_api_getSituation, fx_api_deleteLast.
 * Lecture seule : _DATA (projets), feuille <CODE> (PROPOSER / REALISER).  Écriture : feuille _FACT3 uniquement.
 * Mot de passe optionnel : propriété de script FX_PASSWORD (Paramètres du projet > Propriétés du script).
 */

/* MODÈLE DE CALCUL
 * LECTURE seule : _DATA (projets), feuille <CODE> (PROPOSER), log de réalisation.
 * ÉCRITURE uniquement : feuille _FACT3 (réglages + situations).
 *
 * MODÈLE (exemple DBS4)
 *   Valeur projet TTC = nb logements × valeur logement ; HT = TTC ÷ (1 + TVA).
 *   Phases : Pose 70 %, Vitrage 15 %, Réglage 10 %, Réception 5 % (modifiables, somme = 100).
 *   POSE : certains éléments ont une part FIXE (ex. F1 = 30 % de la valeur du projet).
 *          Le reste de la Pose (70 − 30 = 40 %) est réparti entre les autres éléments
 *          proportionnellement à (prix de référence × quantité PROPOSER).
 *   Poids d'un élément = part de Pose ÷ % Pose  → valeur de l'élément = poids × valeur projet.
 *   Prix complet de la pièce = valeur de l'élément ÷ quantité. Chaque élément est découpé
 *   selon les mêmes % de phases.
 *   BASE (poids, prix) : totaux du tableau PROPOSER.   FACTURATION : tableau REALISER de la feuille du projet.
 *   Montant d'une case (bloc × élément) = Σ phases cochées de (quantité REALISER × prix pièce × % phase).
 *   Pour chaque bloc et chaque phase on peut exclure des éléments (grille éléments × phases).
 *   RÈGLE DE SOUSTRACTION : pour chaque ligne de la facture, « situation actuelle » = CUMUL − PRÉCÉDENT,
 *   ligne par ligne (production, travaux supplémentaires, HT, TVA, TTC, retenue …).
 *   Cumul HT = production cumulée + travaux supplémentaires cumulés ; TVA cumul = HT cumul × TVA ; TTC cumul = HT cumul + TVA cumul.
 *   Retenue de garantie = % × cumul TTC.
 *   Net = TTC de la situation − retenue de la situation − autres retenues (+ retenue récupérée).
 *   Éléments D/G d'un même modèle = un seul élément (F3D + F3G → F3).
 *
 */

var FX_CFG = {
  SS_ID: '',
  DATA_SHEET: '_DATA',
  STORE_SHEET: '_FACT3',
  CHUNK: 40000,
  PRIX_LOGEMENT: 130000, TVA: 9, RETENUE: 5,
  PH: ['Pose', 'Vitrage', 'Réglage', 'Réception'],
  PH_DEFAULT: [70, 15, 10, 5],
  FIXED_DEFAULT: { F1: 30 },                                   // part de Pose fixe par défaut (% de la valeur du projet)
  EX: ['avance', 'assurance', 'restauration', 'penalite', 'penaliteSec', 'magasin'],
  TOL: 0.01,
  DESIG: {
    F1: 'FENÊTRE EN PVC À DEUX VANTAUX AVEC VOLETS OUVRANT', F2: 'IMPOSTE OUVRANT A SOUFFLET',
    F3: 'FENÊTRE EN PVC À UN SEUL VENTAIL AVEC VOLETS OUVRANT',
    F4: "FENÊTRE POUR CAGE D'ESCALIER VERTICALE", F5: "FENÊTRE POUR CAGE D'ESCALIER HORIZONTALE", F6: 'FENÊTRE POUR ACCEE BLOC VERTICALE',
    P1: 'PORTE À UN SEUL VENTAIL EN PVC AVEC VOLETS OUVRANT', P2: 'PORTE EN PVC À DEUX VANTAUX AVEC VOLETS OUVRANT',
    P3: 'PORTE À UN SEUL VENTAIL EN PVC AVEC VOLETS OUVRANT'
  }
};

/* ---------- Mot de passe (optionnel) : propriété de script FX_PASSWORD ---------- */
function fx_guard_(pw) {
  var p = PropertiesService.getScriptProperties().getProperty('FX_PASSWORD');
  if (p && String(pw || '') !== p) throw new Error('Mot de passe incorrect');
}

/* ---------- Utilitaires ---------- */
function fx_ss_() { return FX_CFG.SS_ID ? SpreadsheetApp.openById(FX_CFG.SS_ID) : SpreadsheetApp.getActiveSpreadsheet(); }
function fx_num_(x) {
  if (typeof x === 'number') return isFinite(x) ? x : 0;
  var n = parseFloat(String(x == null ? '' : x).replace(/[\s ]/g, '').replace(',', '.'));
  return isFinite(n) ? n : 0;
}
function fx_blank_(x) { return x === '' || x == null; }
function fx_round_(x, d) { var f = Math.pow(10, d == null ? 2 : d); return Math.round((x + (x >= 0 ? 1e-9 : -1e-9)) * f) / f; }
function fx_zeros_(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
function fx_today_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }

/* ---------- Lecture d'un projet dans _DATA ---------- */
function fx_readProject_(code) {
  var v = db_().getDataRange().getValues();
  for (var r = 1; r < v.length; r++) {
    if (String(v[r][1]) !== String(code)) continue;
    var s = '';
    for (var c = 6; c < v[r].length; c++) if (v[r][c] !== '' && v[r][c] != null) s += String(v[r][c]);
    if (s.charAt(0) === 'J') s = s.substring(1);
    return { id: String(v[r][0]), code: String(v[r][1]), name: String(v[r][2]), data: JSON.parse(s) };
  }
  throw new Error('Projet introuvable : ' + code);
}

/* PROPOSER : calculé depuis les données du projet (mêmes valeurs que le tableau PROPOSER de l'ancienne feuille : bTot_ de Code.gs) */
function fx_readProposer_(code, d) {
  var rows = [];
  d.blocs.forEach(function (b, bi) {
    rows.push({ n: bi + 1, q: d.items.map(function (_, i) { return fx_num_(bTot_(d, b, i, bi)); }) });
  });
  return { rows: rows, source: 'données du projet', warn: [] };
}

/* REALISER : somme du journal de réalisation (mêmes valeurs que le tableau REALISER de l'ancienne feuille) */
function fx_readRealiser_(code, d, nb) {
  var m = realMatrix_(d), rows = [], b;
  for (b = 0; b < nb; b++) rows.push((m[b] || []).map(fx_num_));
  return { rows: rows, source: 'données du projet' };
}

/* ---------- Stockage _FACT3 ---------- */
function fx_storeSheet_() { return new Table_('fact'); }   // stockage JSON (voir Store.gs)
function fx_storeRead_() {
  var sh = fx_storeSheet_(), v = sh.getDataRange().getValues(), out = [];
  for (var r = 1; r < v.length; r++) {
    if (!v[r][0]) continue;
    var s = '';
    for (var c = 5; c < v[r].length; c++) if (v[r][c] !== '' && v[r][c] != null) s += String(v[r][c]);
    if (s.charAt(0) === 'J') s = s.substring(1);
    var obj = null; try { obj = s ? JSON.parse(s) : null; } catch (e) { obj = null; }
    out.push({ row: r + 1, id: String(v[r][0]), pid: String(v[r][1]), kind: v[r][2], n: fx_num_(v[r][3]), ts: v[r][4], obj: obj });
  }
  return { sh: sh, rows: out };
}
function fx_storeWrite_(sh, rowNum, meta, obj) {
  sh.putRow(rowNum, meta.concat(['J' + JSON.stringify(obj)]));
}
function fx_withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- Groupes D/G : F3D + F3G = un seul élément « F3 » ---------- */
function fx_groups_(items) {
  var map = {}, order = [];
  items.forEach(function (it, i) {
    var k = String(it).replace(/(\d)[DG]$/i, '$1');
    if (!map[k]) { map[k] = { key: k, idx: [] }; order.push(map[k]); }
    map[k].idx.push(i);
  });
  order.forEach(function (g) { if (g.idx.length < 2) g.key = items[g.idx[0]]; });
  return order;
}
function fx_shortName_(P, key) {
  var pre = String(P.code).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return String(key).replace(new RegExp('^' + pre + '-'), '');
}

/* ---------- Réglages ---------- */
function fx_normCfg_(P, c) {
  c = c || {};
  var G = fx_groups_(P.data.items), pcs = Array.isArray(c.pct) ? c.pct : [];
  var out = {
    nb: fx_num_(c.nb), prix: fx_blank_(c.prix) ? FX_CFG.PRIX_LOGEMENT : fx_num_(c.prix), tva: fx_blank_(c.tva) ? FX_CFG.TVA : fx_num_(c.tva),
    ret: fx_blank_(c.ret) ? FX_CFG.RETENUE : fx_num_(c.ret),
    pct: [0, 1, 2, 3].map(function (k) { return fx_blank_(pcs[k]) ? FX_CFG.PH_DEFAULT[k] : fx_num_(pcs[k]); }),
    titre: fx_blank_(c.titre) ? 'SOUS TRAITANT ( POSE FENETRE/PORTE EN PVC)' : String(c.titre),
    emetteur: String(c.emetteur || ''), client: String(c.client || ''), sig: c.sig == null ? 'SARL TEKYA ALUMINIUM PVC\nResponsable : AHMET AKOL' : String(c.sig), ref: {}, fixed: {}
  };
  out.logItem = c.logItem == null ? 'F2' : String(c.logItem);     // élément de référence pour le nombre de logements
  out.logDiv = fx_num_(c.logDiv) > 0 ? fx_num_(c.logDiv) : 2;           // nombre de ces éléments par logement
  out.logs = {};
  if (c.logs) Object.keys(c.logs).forEach(function (k) { var x = fx_num_(c.logs[k]); if (x > 0) out.logs[k] = x; });
  /* projet spécial : plusieurs types de logements (nombre, prix TTC, élément de référence, quantité par logement, réalisés manuels facultatifs) */
  out.special = c.special && Number(c.special) !== 0 ? 1 : 0;
  out.types = [];
  if (Array.isArray(c.types)) c.types.forEach(function (t) {
    if (!t) return;
    out.types.push({ name: String(t.name == null ? '' : t.name), nb: fx_num_(t.nb), prix: fx_num_(t.prix), item: String(t.item == null ? '' : t.item),
                     div: fx_num_(t.div) > 0 ? fx_num_(t.div) : 1, done: fx_blank_(t.done) ? '' : fx_num_(t.done) });
  });
  if (out.special && out.types.length) {
    var sN = 0, sV = 0;
    out.types.forEach(function (t) { sN += t.nb; sV += t.nb * t.prix; });
    out.nb = sN; out.prix = sN > 0 ? sV / sN : 0; out.valTTC = Math.round(sV * 100) / 100;     // le reste du moteur ne voit que le total et la moyenne
  }
  G.forEach(function (g) {
    var r = (c.ref || {})[g.key];
    out.ref[g.key] = fx_blank_(r) ? '' : fx_num_(r);
    var f;
    if (c.fixed) f = c.fixed[g.key]; else f = FX_CFG.FIXED_DEFAULT[fx_shortName_(P, g.key)];
    out.fixed[g.key] = fx_blank_(f) ? '' : fx_num_(f);
  });
  return out;
}
function fx_storedCfg_(P) {
  var found = null;
  fx_storeRead_().rows.forEach(function (x) { if (x.kind === 'cfg' && x.pid === P.id && x.obj) found = x.obj; });
  return found;
}
function fx_lastSit_(P) {
  var best = null;
  fx_storeRead_().rows.forEach(function (x) {
    if (x.kind === 'sit' && x.pid === P.id && x.obj && (!best || x.n > best.n)) best = x;
  });
  return best;
}

/* ---------- État d'une situation (phases cochées par bloc) ---------- */
function fx_stNorm_(st, nb, n, prev) {
  var po = prev && prev.st ? prev.st : null, blocks = [], b, k, i;
  for (b = 0; b < nb; b++) {
    var x = (st && st.blocks && st.blocks[b]) || (!st && po && po.blocks && po.blocks[b]) || {};
    var off = [];
    for (k = 0; k < 4; k++) {
      var row = [];
      for (i = 0; i < n; i++) row.push(x.off && x.off[k] && Number(x.off[k][i]) ? 1 : 0);
      off.push(row);
    }
    /* pp = % réalisé de la phase pour chaque élément du bloc (100 par défaut) */
    var pp = [];
    for (k = 0; k < 4; k++) {
      var rp = [];
      for (i = 0; i < n; i++) {
        var pv = x.pp && x.pp[k] ? x.pp[k][i] : null;
        pv = (pv === '' || pv == null) ? 100 : fx_num_(pv);
        rp.push(Math.max(0, Math.min(100, pv)));
      }
      pp.push(rp);
    }
    /* qty = quantité réalisée saisie dans la situation (décimale, 6 chiffres) ; null = quantité REALISER du projet */
    var qty = [];
    for (i = 0; i < n; i++) {
      var qv = x.qty ? x.qty[i] : null;
      qty.push((qv === '' || qv == null || !isFinite(Number(qv))) ? null : Math.max(0, Math.round(Number(qv) * 1e6) / 1e6));
    }
    blocks.push({ ph: [0, 1, 2, 3].map(function (kk) { return x.ph && Number(x.ph[kk]) ? 1 : 0; }), off: off, pp: pp, qty: qty });
  }
  var ex = {};
  FX_CFG.EX.forEach(function (k2) { ex[k2] = fx_num_(st && st.ex ? st.ex[k2] : 0); });
  return { date: (st && /^\d{4}-\d{2}-\d{2}$/.test(String(st.date || ''))) ? st.date : fx_today_(),
           blocks: blocks, supp: fx_num_(st ? st.supp : 0), ex: ex, recover: st && Number(st.recover) ? 1 : 0 };
}


/* répartition « plus fort reste » : valeurs arrondies à d décimales dont la somme vaut exactement total (arrondi à d décimales) */
function fx_alloc_(vals, total, d) {
  var m = Math.pow(10, d), T = Math.round(total * m + (total >= 0 ? 1e-7 : -1e-7)), fl = [], fr = [], s = 0, i;
  for (i = 0; i < vals.length; i++) { var x = vals[i] * m; var f = Math.floor(x + 1e-9); fl.push(f); fr.push({ i: i, r: x - f }); s += f; }
  var rest = T - s;
  fr.sort(function (a, b2) { return (b2.r - a.r) || (a.i - b2.i); });
  for (i = 0; i < fr.length && rest > 0; i++, rest--) fl[fr[i].i] += 1;
  if (rest < 0) { fr.sort(function (a, b2) { return (a.r - b2.r) || (a.i - b2.i); }); for (i = 0; i < fr.length && rest < 0; i++) if (fl[fr[i].i] > 0) { fl[fr[i].i] -= 1; rest++; } }
  return fl.map(function (x2) { return x2 / m; });
}

/* ---------- COEUR DU CALCUL ---------- */
function fx_compute_(P, cfg, st, prev) {
  var d = P.data, items = d.items || [], n = items.length, i, b, k;
  var pr = fx_readProposer_(P.code, d), nb = pr.rows.length, warn = pr.warn.slice(), errors = [];
  var G = fx_groups_(items), gi = [];
  G.forEach(function (g, kk) { g.idx.forEach(function (ii) { gi[ii] = kk; }); });

  var prop = [], rr = fx_readRealiser_(P.code, d, nb), real = rr.rows;
  for (b = 0; b < nb; b++) prop.push(pr.rows[b].q);
  if (rr.warn) warn = warn.concat(rr.warn);
  var qtot = fx_zeros_(n);
  for (b = 0; b < nb; b++) for (i = 0; i < n; i++) qtot[i] += prop[b][i];

  /* valeur du projet */
  var vTTC = cfg.valTTC != null ? cfg.valTTC : cfg.nb * cfg.prix, vHT = vTTC / (1 + cfg.tva / 100);
  var pose = cfg.pct[0], phSum = cfg.pct[0] + cfg.pct[1] + cfg.pct[2] + cfg.pct[3];
  if (!(vTTC > 0)) errors.push('Renseignez le nombre de logements et la valeur du logement.');
  if (Math.abs(phSum - 100) > 0.001) errors.push('Phases : somme ' + fx_round_(phSum, 2) + ' au lieu de 100');
  if (!(pose > 0)) errors.push('Le % de Pose doit être supérieur à 0.');

  /* poids des éléments : parts fixes + reste réparti selon (prix de référence × quantité) */
  var gQ = [], gRef = [], gVal = [], gFix = [], sumFix = 0, sumVal = 0, nFree = 0;
  G.forEach(function (g, kk) {
    var q = 0; g.idx.forEach(function (ii) { q += qtot[ii]; });
    var r = cfg.ref[g.key], f = cfg.fixed[g.key];
    gQ.push(q); gRef.push(r === '' ? 0 : r); gFix.push(f === '' ? 0 : f);
    if (q > 0 && gFix[kk] > 0) sumFix += gFix[kk];
    else if (q > 0) { nFree++; if (gRef[kk] > 0) sumVal += gRef[kk] * q; else errors.push('Prix de référence manquant : ' + fx_shortName_(P, g.key)); }
    g.idx.forEach(function (ii) {
      if (String(d.dims[ii]).toUpperCase() !== String(d.dims[g.idx[0]]).toUpperCase())
        warn.push(g.key + ' : dimensions différentes entre ' + items[g.idx[0]] + ' (' + d.dims[g.idx[0]] + ') et ' + items[ii] + ' (' + d.dims[ii] + ')');
    });
    gVal.push(gRef[kk] * q);
  });
  var restPose = pose - sumFix;
  if (restPose < -0.001) errors.push('Parts fixes (' + fx_round_(sumFix, 4) + ' %) supérieures à la Pose (' + fx_round_(pose, 2) + ' %).');
  if (nFree > 0 && sumVal <= 0 && restPose > 0.001) errors.push('Aucun prix de référence pour répartir la Pose restante.');
  if (nFree === 0 && Math.abs(restPose) > 0.001) errors.push('Pose non répartie : ' + fx_round_(restPose, 4) + ' % sans élément libre. Ajustez la part fixe.');

  var gPart = [], gW = [], gPriceHT = [], gValHT = [], totW = 0;
  G.forEach(function (g, kk) {
    var q = gQ[kk], part = 0;
    if (q > 0) part = gFix[kk] > 0 ? gFix[kk] : (sumVal > 0 ? Math.max(restPose, 0) * gRef[kk] * q / sumVal : 0);
    var w = pose > 0 ? part / pose : 0;
    gPart.push(part); gW.push(w); totW += w;
    gValHT.push(w * vHT); gPriceHT.push(q > 0 ? w * vHT / q : 0);
  });
  if (!errors.length && Math.abs(totW - 1) > 0.00001) errors.push('Les poids ne totalisent pas 100 % (' + fx_round_(totW * 100, 4) + ' %).');

  /* montants par case et par phase */
  /* nombre de logements d'un bloc = quantité PROPOSER de l'élément de référence ÷ diviseur (saisie manuelle prioritaire) */
  var refIdx = -1;
  if (cfg.logItem) {
    items.forEach(function (it, ii) { if (refIdx < 0 && fx_shortName_(P, it) === cfg.logItem) refIdx = ii; });
    if (refIdx < 0) warn.push('Élément de référence des logements introuvable : ' + cfg.logItem);
  }
  var tIdx = [], tInfo = [];
  if (cfg.special && cfg.types.length) {
    var seenRef = {};
    cfg.types.forEach(function (t, ti) {
      var ix = -1;
      if (t.item) {
        items.forEach(function (it, ii) { if (ix < 0 && fx_shortName_(P, it) === t.item) ix = ii; });
        if (ix < 0) warn.push('Type « ' + (t.name || ti + 1) + ' » : élément de référence introuvable : ' + t.item);
        else if (seenRef[t.item] != null) errors.push('Élément de référence « ' + t.item + ' » utilisé par deux types (« ' + (cfg.types[seenRef[t.item]].name || seenRef[t.item] + 1) + ' » et « ' + (t.name || ti + 1) + ' ») : les logements seraient comptés deux fois.');
        else seenRef[t.item] = ti;
      }
      tIdx.push(ix);
      var qty = 0; if (ix >= 0) for (var bb = 0; bb < nb; bb++) qty += Number(real[bb][ix]) || 0;
      var auto = ix >= 0 ? Math.min(t.nb, Math.floor(qty / t.div + 1e-9)) : null;
      var dn = t.done !== '' ? t.done : (auto == null ? 0 : auto);
      tInfo.push({ name: t.name, nb: t.nb, prix: t.prix, item: t.item, div: t.div, qty: qty, auto: auto, manual: t.done !== '', done: dn, value: fx_round_(t.nb * t.prix, 2), doneValue: fx_round_(dn * t.prix, 2) });
    });
  }
  var amtK = [], blocks = [], cum = 0;
  for (b = 0; b < nb; b++) {
    var blk = st.blocks[b], rowK = [], bsum = 0, has = false, realB = [];
    for (i = 0; i < n; i++) realB.push(blk.qty && blk.qty[i] != null ? blk.qty[i] : real[b][i]);
    for (i = 0; i < n; i++) {
      var cellK = [0, 0, 0, 0], price = gPriceHT[gi[i]];
      if (prop[b][i] > 0 || realB[i] > 0) has = true;
      for (k = 0; k < 4; k++) {
        if (!blk.ph[k] || (blk.off[k] && blk.off[k][i])) continue;
        var q = realB[i];
        var cp = blk.pp && blk.pp[k] && blk.pp[k][i] != null ? blk.pp[k][i] : 100;
        cellK[k] = fx_round_(q * price * cfg.pct[k] / 100 * cp / 100, 2);
        bsum += cellK[k];
      }
      if (realB[i] > prop[b][i] + 1e-9) warn.push('Bloc ' + pr.rows[b].n + ' · ' + fx_shortName_(P, items[i]) + ' : réalisé (' + realB[i] + ') supérieur au proposé (' + prop[b][i] + ').');
      rowK.push(cellK);
    }
    /* % du bloc = montant cumulé / valeur totale du bloc (propre aux quantités saisies) */
    var chk = 0, bVal = 0; for (i = 0; i < n; i++) bVal += (prop[b][i] || 0) * gPriceHT[gi[i]];
    chk = bVal > 0 ? bsum / bVal * 100 : 0;
    cum += bsum;
    amtK.push(rowK);
    var lgA = refIdx >= 0 ? fx_round_(prop[b][refIdx] / cfg.logDiv, 2) : 0;
    if (tInfo.length) { lgA = 0; tIdx.forEach(function (ix, ti) { if (ix >= 0) lgA += prop[b][ix] / cfg.types[ti].div; }); lgA = fx_round_(lgA, 2); }
    blocks.push({ n: pr.rows[b].n, ph: blk.ph, off: blk.off, real: realB, real0: real[b], prop: prop[b], has: has, pct: fx_round_(chk, 6), amt: fx_round_(bsum, 2),
                   logs: cfg.logs[String(pr.rows[b].n)] || lgA, logsAuto: lgA });
  }
  cum = fx_round_(cum, 2);

  /* lignes de facture : par élément et par phase, variation depuis la situation précédente
     (cellule par cellule : cumul − précédent)
     + det (récap par élément, pour le rapport / la facture REAL) + ops (archive : bloc × élément × phase) */
  var lines = [], det = [], opSort = [];
  for (i = 0; i < n; i++) {
    var pr2 = gPriceHT[gi[i]], sh = fx_shortName_(P, items[i]), dq = {}, dph = [], damt = 0, dbl = [];
    for (k = 0; k < 4; k++) {
      var sumD = 0, bl = [];
      for (b = 0; b < nb; b++) {
        var pa = (prev && prev.amtK && prev.amtK[b] && prev.amtK[b][i] && prev.amtK[b][i][k]) || 0;
        var dd = fx_round_(amtK[b][i][k] - pa, 2);
        if (Math.abs(dd) < 0.005) continue;
        sumD += dd; bl.push(pr.rows[b].n);
        if (pr2 > 0 && cfg.pct[k] > 0) {
          var qq = fx_round_(dd * 100 / (pr2 * cfg.pct[k]), 2), bn = pr.rows[b].n;
          if (dq[bn] == null) dbl.push(bn);
          if (dq[bn] == null || qq > dq[bn]) dq[bn] = qq;
          opSort.push({ b: b, i: i, k: k, o: { b: bn, c: String(items[i]), p: FX_CFG.PH[k], q: qq, a: dd } });
        }
      }
      if (!bl.length || !(pr2 > 0)) continue;
      lines.push({ code: String(items[i]), desig: FX_CFG.DESIG[String(sh).replace(/[DG]$/, '')] || sh, dim: d.dims[i], phase: FX_CFG.PH[k], blocs: bl.join(', '), blArr: bl,
                   qty: fx_round_(sumD * 100 / (pr2 * cfg.pct[k]), 2), pct: cfg.pct[k], price: fx_round_(pr2, 4), amt: fx_round_(sumD, 2), w: fx_round_(gW[gi[i]] * 100, 6) });
      dph.push(FX_CFG.PH[k]); damt += sumD;
    }
    if (dph.length) {
      dbl.sort(function (x, y) { return x - y; });
      det.push({ code: String(items[i]), desig: FX_CFG.DESIG[String(sh).replace(/[DG]$/, '')] || sh, dim: d.dims[i], ph: dph,
                 bq: dbl.map(function (bn) { return { n: bn, q: dq[bn] }; }), amt: fx_round_(damt, 2) });
    }
  }
  opSort.sort(function (x, y) { return (x.b - y.b) || (x.i - y.i) || (x.k - y.k); });
  var ops = opSort.map(function (x) { return x.o; });

  /* totaux : CHAQUE LIGNE = CUMUL − PRÉCÉDENT (ligne par ligne)
     production, travaux supplémentaires, HT, TVA, TTC et retenue : le cumul est calculé directement,
     le précédent est celui de la situation précédente, et « situation actuelle » = cumul − précédent. */
  var prevCum = prev ? fx_num_(prev.cum) : 0, act = fx_round_(cum - prevCum, 2);
  /* Travaux supplémentaires / ajustement : montant propre à CETTE situation, NON reporté à la suivante.
     cumul = valeur saisie ; situation actuelle = cumul − précédent (devient négative automatiquement quand on laisse 0 après un ajustement). */
  var prevSupp = prev ? fx_num_(prev.suppCum) : 0, suppCum = fx_round_(st.supp, 2), suppAct = fx_round_(suppCum - prevSupp, 2);
  var baseCum = fx_round_(cum + suppCum, 2), basePrev = fx_round_(prevCum + prevSupp, 2);
  var tvaCum = fx_round_(baseCum * cfg.tva / 100, 2);
  var tvaPrev = (prev && prev.tvaCum != null) ? fx_num_(prev.tvaCum) : fx_round_(basePrev * cfg.tva / 100, 2);
  var ttcCum = fx_round_(baseCum + tvaCum, 2);
  var ttcPrev = (prev && prev.ttcCum != null) ? fx_num_(prev.ttcCum) : fx_round_(basePrev + tvaPrev, 2);
  var base = fx_round_(baseCum - basePrev, 2), tva = fx_round_(tvaCum - tvaPrev, 2), ttc = fx_round_(ttcCum - ttcPrev, 2);
  var retCum = fx_round_(ttcCum * cfg.ret / 100, 2), retPrev = prev ? fx_num_(prev.retCum) : 0, retAct = fx_round_(retCum - retPrev, 2);
  var exCum = {}, exPrev = {}, exAct = {}, exSum = 0;
  FX_CFG.EX.forEach(function (x) {
    exPrev[x] = prev && prev.exCum ? fx_num_(prev.exCum[x]) : 0;
    exAct[x] = fx_round_(st.ex[x], 2); exCum[x] = fx_round_(exPrev[x] + exAct[x], 2); exSum += exAct[x];
  });
  var net = fx_round_(ttc - retAct - exSum + (st.recover ? retCum : 0), 2);
  if (act < 0) warn.push('Situation négative (' + act + ') : le cumul est inférieur au précédent.');
  var totals = { cum: cum, prevCum: prevCum, act: act, suppCum: suppCum, suppAct: suppAct,
                 baseCum: baseCum, basePrev: basePrev, base: base,
                 tvaPct: cfg.tva, tvaCum: tvaCum, tvaPrev: tvaPrev, tva: tva,
                 ttcCum: ttcCum, ttcPrev: ttcPrev, ttc: ttc,
                 retPct: cfg.ret, retCum: retCum, retPrev: retPrev, retAct: retAct, exCum: exCum, exPrev: exPrev, exAct: exAct, net: net, recover: st.recover };
  /* tableau d'avancement par bloc (précédent / mensuel / cumulé) */
  var prixHT = cfg.prix / (1 + cfg.tva / 100), bls = [];
  blocks.forEach(function (bk, bb) {
    var pv = 0;
    if (prev && prev.amtK && prev.amtK[bb]) prev.amtK[bb].forEach(function (r) { (r || []).forEach(function (x) { pv += fx_num_(x); }); });
    pv = fx_round_(pv, 2);
    if (bk.amt > 0 || pv > 0) bls.push({ n: bk.n, logs: bk.logs, cum: bk.amt, prev: pv });
  });
  var nextN = prev ? prev.n + 1 : 1;
  var inv = { code: P.code, name: P.name, n: nextN, date: st.date, titre: cfg.titre, emetteur: cfg.emetteur, client: cfg.client, sig: cfg.sig, pct: cfg.pct, lines: lines, t: totals,
              valHT: fx_round_(vHT, 2), valTTC: fx_round_(vTTC, 2),
              det: det, ops: ops, bls: bls, nb: cfg.nb, prixHT: fx_round_(prixHT, 4) };

  var mctx = { nb: cfg.nb, gi: gi, price: gPriceHT, fixed: gFix.map(function (f, kk) { return f > 0 && gQ[kk] > 0; }), prop: prop, pct: cfg.pct,
               bn: pr.rows.map(function (r) { return r.n; }), logs: blocks.map(function (bk) { return bk.logs; }), n: n };
  var mere = fx_mere_(mctx, amtK, prev && prev.amtK);
  /* affichage : parts = 70 / poids = 100 exacts, colonnes de phases et valeur HT égales au centime à la valeur du projet */
  var okW = totW > 0.5, vHTr = fx_round_(vHT, 2);
  var aPart = okW ? fx_alloc_(gPart, pose, 4) : gPart.map(function (x) { return fx_round_(x, 4); });
  var aW = okW ? fx_alloc_(gW.map(function (x) { return x * 100; }), 100, 4) : gW.map(function (x) { return fx_round_(x * 100, 4); });
  var phT = [0, 1, 2, 3].map(function (q2) { return q2 < 3 ? fx_round_(vHT * cfg.pct[q2] / 100, 2) : 0; });
  phT[3] = fx_round_(vHTr - phT[0] - phT[1] - phT[2], 2);
  var aPh = [0, 1, 2, 3].map(function (q2) { return okW ? fx_alloc_(gValHT.map(function (x) { return x * cfg.pct[q2] / 100; }), phT[q2], 2) : gValHT.map(function (x) { return fx_round_(x * cfg.pct[q2] / 100, 2); }); });
  var groups = G.map(function (g, kk) {
    var phv = [0, 1, 2, 3].map(function (q2) { return aPh[q2][kk]; });
    return { key: g.key, short: fx_shortName_(P, g.key), members: g.idx.map(function (ii) { return fx_shortName_(P, items[ii]); }), dim: d.dims[g.idx[0]],
             qtot: gQ[kk], ref: cfg.ref[g.key], fixed: cfg.fixed[g.key], part: aPart[kk], w: aW[kk],
             priceHT: fx_round_(gPriceHT[kk], 4), priceTTC: fx_round_(gPriceHT[kk] * (1 + cfg.tva / 100), 4),
             valHT: fx_round_(phv[0] + phv[1] + phv[2] + phv[3], 2), ph: phv };
  });
  return { code: P.code, name: P.name, source: pr.source, srcReal: rr.source, items: items.map(function (it, ii) { return { short: fx_shortName_(P, it), dim: d.dims[ii] }; }), cfg: cfg, types: tInfo, st: st, warnings: warn, errors: errors,
           value: { ttc: fx_round_(vTTC, 2), ht: fx_round_(vHT, 2), sumHT: fx_round_(groups.reduce(function (a, x) { return a + x.valHT; }, 0), 2), restPose: fx_round_(restPose, 4) },
           groups: groups, blocks: blocks, totals: totals, inv: inv, mere: mere, mctx: mctx, nextN: nextN, prevN: prev ? prev.n : 0, amtK: amtK, cum: cum };
}


/* ---------- facture « société mère » : par bloc et par article, chaque article = 100 % ---------- */
var FX_MERE_LAB = ['F/P FENETRE INTERIEUR LOGEMENTS', 'F/P PORTES LOGEMENTS / F/P FENETRE CHASIS SDB-WC / F/P FENETRE CAGE DE ESCALIERS', 'F/P MONTAGE VERRE', 'F/P MONTAGE ACCESSOIRE-REGLAGE ET SILICONE', 'RECEPTION ET MISE EN SERVICE'];
function fx_mere_(c, cumK, prevK) {
  var T = FX_MERE_LAB.map(function (l, t) { return { id: t + 1, label: l, blk: {} }; }), b, i, k, nb = c.bn.length;
  function tk(i2, k2) { return k2 === 0 ? (c.fixed[c.gi[i2]] ? 0 : 1) : k2 + 1; }
  for (b = 0; b < nb; b++) for (i = 0; i < c.n; i++) for (k = 0; k < 4; k++) {
    var t = tk(i, k), pr = c.price[c.gi[i]] || 0, B = T[t].blk[b] || (T[t].blk[b] = { C: 0, cum: 0, prev: 0 });
    B.C += (c.prop[b][i] || 0) * pr * c.pct[k] / 100;
    B.cum += (cumK[b] && cumK[b][i] && cumK[b][i][k]) || 0;
    B.prev += (prevK && prevK[b] && prevK[b][i] && prevK[b][i][k]) || 0;
  }
  var tot = { contract: 0, prev: 0, cum: 0 }, out = [];
  T.forEach(function (x) {
    var rows = [], sC = 0, sP = 0, sM = 0;
    for (b = 0; b < nb; b++) {
      var B = x.blk[b]; if (!B || !(B.C > 0)) continue;
      sC += B.C; sP += B.prev; sM += B.cum;
      if (Math.abs(B.cum) < 0.005 && Math.abs(B.prev) < 0.005) continue;
      rows.push({ n: c.bn[b], logs: c.logs[b], C: fx_round_(B.C, 2), prev: fx_round_(B.prev, 2), cum: fx_round_(B.cum, 2), month: fx_round_(B.cum - B.prev, 2),
                  pPrev: B.C > 0 ? B.prev / B.C * 100 : 0, pCum: B.C > 0 ? B.cum / B.C * 100 : 0 });
    }
    if (!(sC > 0)) return;
    tot.contract += sC; tot.prev += sP; tot.cum += sM;
    out.push({ id: x.id, label: x.label, unit: c.nb > 0 ? fx_round_(sC / c.nb, 2) : 0, contract: fx_round_(sC, 2), prev: fx_round_(sP, 2), cum: fx_round_(sM, 2), month: fx_round_(sM - sP, 2),
               pPrev: sC > 0 ? sP / sC * 100 : 0, pCum: sC > 0 ? sM / sC * 100 : 0, rows: rows });
  });
  return { tasks: out, tot: { contract: fx_round_(tot.contract, 2), prev: fx_round_(tot.prev, 2), cum: fx_round_(tot.cum, 2), month: fx_round_(tot.cum - tot.prev, 2),
           pPrev: tot.contract > 0 ? tot.prev / tot.contract * 100 : 0, pCum: tot.contract > 0 ? tot.cum / tot.contract * 100 : 0 } };
}
function fx_api_mere(pw, code, id) {
  fx_guard_(pw);
  var P = fx_readProject_(code), cfg = fx_normCfg_(P, fx_storedCfg_(P)), rows = fx_storeRead_().rows, rec = null, prevO = null;
  rows.forEach(function (x) { if (x.kind === 'sit' && x.pid === P.id && x.id === String(id) && x.obj) rec = x.obj; });
  if (!rec) throw new Error('Situation introuvable');
  rows.forEach(function (x) { if (x.kind === 'sit' && x.pid === P.id && x.obj && x.obj.n === rec.n - 1) prevO = x.obj; });
  var v = fx_compute_(P, cfg, fx_stNorm_(rec.st, P.data.blocs.length, P.data.items.length, prevO), prevO);
  return { mere: fx_mere_(v.mctx, rec.amtK, prevO && prevO.amtK), inv: rec.inv };
}

/* ---------- API appelée par Index.html ---------- */

function fx_sitList_(P) {
  var out = [];
  fx_storeRead_().rows.forEach(function (x) {
    if (x.kind === 'sit' && x.pid === P.id && x.obj) out.push({ id: x.id, n: x.n, date: x.obj.date, act: x.obj.act, net: x.obj.net });
  });
  out.sort(function (a, b) { return a.n - b.n; });
  return out;
}
function fx_api_open(pw, code) {
  fx_guard_(pw);
  var P = fx_readProject_(code);
  return { cfg: fx_normCfg_(P, fx_storedCfg_(P)), sits: fx_sitList_(P) };
}
function fx_api_sits(pw, code) { fx_guard_(pw); return fx_sitList_(fx_readProject_(code)); }

function fx_api_calc(pw, code, cfgIn, stIn) {
  fx_guard_(pw);
  var P = fx_readProject_(code), cfg = fx_normCfg_(P, cfgIn), last = fx_lastSit_(P), prev = last ? last.obj : null;
  return fx_compute_(P, cfg, fx_stNorm_(stIn, P.data.blocs.length, P.data.items.length, prev), prev);
}

function fx_cfgPut_(P, cfg) {
  var S = fx_storeRead_(), found = null;
  S.rows.forEach(function (x) { if (x.kind === 'cfg' && x.pid === P.id) found = x; });
  var rowNum = found ? found.row : Math.max(2, S.sh.getLastRow() + 1);
  fx_storeWrite_(S.sh, rowNum, [found ? found.id : Utilities.getUuid(), P.id, 'cfg', '', Date.now()], cfg);
}
function fx_api_saveCfg(pw, code, cfgIn) {
  fx_guard_(pw);
  return fx_withLock_(function () {
    var P = fx_readProject_(code), cfg = fx_normCfg_(P, cfgIn);
    fx_cfgPut_(P, cfg);
    return cfg;
  });
}

function fx_api_saveSituation(pw, code, cfgIn, stIn) {
  fx_guard_(pw);
  return fx_withLock_(function () {
    var P = fx_readProject_(code), cfg = fx_normCfg_(P, cfgIn), last = fx_lastSit_(P), prev = last ? last.obj : null;
    var st = fx_stNorm_(stIn, P.data.blocs.length, P.data.items.length, prev), v = fx_compute_(P, cfg, st, prev);
    if (v.errors.length) throw new Error(v.errors.join(' | '));
    var t = v.totals;
    var rec = { n: v.nextN, ts: Date.now(), date: st.date, st: st, amtK: v.amtK, cum: t.cum, suppCum: t.suppCum, baseCum: t.baseCum, tvaCum: t.tvaCum, ttcCum: t.ttcCum,
                retCum: t.retCum, exCum: t.exCum, act: t.act, net: t.net, inv: v.inv };
    var S = fx_storeRead_();
    fx_storeWrite_(S.sh, Math.max(2, S.sh.getLastRow() + 1), [Utilities.getUuid(), P.id, 'sit', rec.n, rec.ts], rec);
    fx_cfgPut_(P, cfg);
    return { n: rec.n };
  });
}

function fx_api_getSituation(pw, code, id) {
  fx_guard_(pw);
  var P = fx_readProject_(code), res = null;
  fx_storeRead_().rows.forEach(function (x) { if (x.kind === 'sit' && x.pid === P.id && x.id === String(id) && x.obj) res = x.obj.inv; });
  if (!res) throw new Error('Situation introuvable');
  return res;
}
function fx_api_deleteLast(pw, code) {
  fx_guard_(pw);
  return fx_withLock_(function () {
    var P = fx_readProject_(code), last = fx_lastSit_(P);
    if (!last) throw new Error('Aucune situation');
    fx_storeSheet_().deleteRow(last.row);
    return last.n;
  });
}
function fx_api_reportAll(pw) {
  fx_guard_(pw);
  var cfgBy = {};
  fx_storeRead_().rows.forEach(function (x) { if (x.kind === 'cfg' && x.obj) cfgBy[x.pid] = x.obj; });
  var v = db_().getDataRange().getValues(), out = [];
  for (var r = 1; r < v.length; r++) {
    var code = String(v[r][1] || '');
    if (!code) continue;
    try {
      var P = fx_readProject_(code), c = cfgBy[P.id];
      if (!c || !(fx_num_(c.nb) > 0)) continue;
      var cfg = fx_normCfg_(P, c);
      var V = fx_compute_(P, cfg, fx_stNorm_(null, P.data.blocs.length, P.data.items.length, null), null);
      out.push({ code: V.code, name: V.name, cfg: { nb: cfg.nb, prix: cfg.prix, tva: cfg.tva, pct: cfg.pct },
                 value: V.value, groups: V.groups, errors: V.errors });
    } catch (e) {}
  }
  return out;
}

/* ===== Modification de la dernière situation (équivalent FxEdit.gs) ===== */
function fx_prevOfLast_(P, last) {
  var best = null;
  fx_storeRead_().rows.forEach(function (x) {
    if (x.kind === 'sit' && x.pid === P.id && x.obj && x.n < last.n && (!best || x.n > best.n)) best = x;
  });
  return best;
}
function fx_api_loadLast(pw, code) {
  fx_guard_(pw);
  var P = fx_readProject_(code), last = fx_lastSit_(P);
  if (!last) throw new Error('Aucune situation');
  return { n: last.n, st: last.obj.st };
}
function fx_api_calcEdit(pw, code, cfgIn, stIn) {
  fx_guard_(pw);
  var P = fx_readProject_(code), cfg = fx_normCfg_(P, cfgIn), last = fx_lastSit_(P);
  if (!last) throw new Error('Aucune situation');
  var pv = fx_prevOfLast_(P, last), prev = pv ? pv.obj : null;
  return fx_compute_(P, cfg, fx_stNorm_(stIn || last.obj.st, P.data.blocs.length, P.data.items.length, prev), prev);
}
function fx_api_updateLast(pw, code, cfgIn, stIn) {
  fx_guard_(pw);
  return fx_withLock_(function () {
    var P = fx_readProject_(code), cfg = fx_normCfg_(P, cfgIn), last = fx_lastSit_(P);
    if (!last) throw new Error('Aucune situation');
    var pv = fx_prevOfLast_(P, last), prev = pv ? pv.obj : null;
    var st = fx_stNorm_(stIn, P.data.blocs.length, P.data.items.length, prev), v = fx_compute_(P, cfg, st, prev);
    if (v.errors.length) throw new Error(v.errors.join(' | '));
    var t = v.totals;
    var rec = { n: last.n, ts: Date.now(), date: st.date, st: st, amtK: v.amtK, cum: t.cum, suppCum: t.suppCum, baseCum: t.baseCum, tvaCum: t.tvaCum, ttcCum: t.ttcCum,
                retCum: t.retCum, exCum: t.exCum, act: t.act, net: t.net, inv: v.inv };
    rec.inv.n = last.n;
    var S = fx_storeRead_();
    fx_storeWrite_(S.sh, last.row, [last.id, P.id, 'sit', rec.n, rec.ts], rec);
    fx_cfgPut_(P, cfg);
    return { n: rec.n };
  });
}

/* ===== Sous-traitants (annuaire, contrats, situations) : stockage générique dans la table « fact » ===== */
function st_api_data(pw, code) {
  var P = fx_readProject_(code), d = P.data, n = d.items.length;
  var pr = fx_readProposer_(P.code, d), nb = pr.rows.length, rr = fx_readRealiser_(P.code, d, nb);
  return { id: P.id, code: P.code, name: P.name, items: d.items.map(function (it) { return fx_shortName_(P, it); }), full: d.items.map(String), dims: d.dims,
           desig: FX_CFG.DESIG, blocks: pr.rows.map(function (r) { return r.n; }), prop: pr.rows.map(function (r) { return r.q; }), real: rr.rows };
}
function st_api_list(pw) {
  return fx_storeRead_().rows.filter(function (x) { return x.kind === 'stp' || x.kind === 'stc' || x.kind === 'sts'; })
    .map(function (x) { return { id: x.id, pid: x.pid, kind: x.kind, n: x.n, ts: x.ts, obj: x.obj }; });
}
function st_api_put(pw, kind, pid, id, n, obj) {
  if (['stp', 'stc', 'sts'].indexOf(kind) < 0) throw new Error('Type inconnu');
  return fx_withLock_(function () {
    var S = fx_storeRead_(), found = null;
    if (id) S.rows.forEach(function (x) { if (x.id === String(id)) found = x; });
    var rowNum = found ? found.row : Math.max(2, S.sh.getLastRow() + 1), nid = found ? found.id : Utilities.getUuid();
    fx_storeWrite_(S.sh, rowNum, [nid, String(pid || ''), kind, n == null ? '' : n, Date.now()], obj);
    return nid;
  });
}
function st_api_del(pw, id) {
  return fx_withLock_(function () {
    var S = fx_storeRead_(), cnt = 0;
    S.rows.slice().reverse().forEach(function (x) { if (x.id === String(id) || (x.kind === 'sts' && x.pid === String(id)) || (x.kind === 'stc' && x.obj && x.obj.sid === String(id))) { S.sh.deleteRow(x.row); cnt++; } });
    return cnt;
  });
}

/* ===== adaptations locales de la facturation ===== */
fx_guard_=function(){};   // pas de mot de passe dans l'application de bureau
fx_today_=function(){ return new Date().toLocaleDateString('sv'); };

storeLoad_=function(){ return {file:null,o:JSON.parse(JSON.stringify(read()))}; };
Table_.prototype.save_=function(){ write(this.S.o); };
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const noYet=()=>{throw new Error('هذه الوظيفة تأتي في الدفعة 3')};
const API={apiList,apiSave,apiDelete,apiAddReal,apiDelReal,apiSetRealItem,apiSetRealBloc,apiAddTransfer,apiDelTransfer,apiAddIncrease,apiDelIncrease,chantierLocations,
 apiListOrders:()=>[], apiCreateOrder:noYet, apiDeleteOrder:noYet,
 fx_api_open,fx_api_sits,fx_api_calc,fx_api_saveCfg,fx_api_saveSituation,fx_api_getSituation,fx_api_mere,fx_api_deleteLast,fx_api_reportAll,fx_api_loadLast,fx_api_calcEdit,fx_api_updateLast,st_api_data,st_api_list,st_api_put,st_api_del,
 apiGetPause:()=>{try{return localStorage.getItem(PKEY)==='1'}catch(e){return false}},
 apiSetPause:f=>{localStorage.setItem(PKEY,f?'1':'0');return {ok:true,paused:!!f}},
 apiPrintPdf:d=>{const h='<!doctype html><meta charset="utf-8"><title>'+esc(d.fileName||d.title)+'</title><style>@page{size:A4 landscape;margin:8mm}body{font-family:Arial}table{border-collapse:collapse;margin:auto}td{border:1px solid #000;padding:3px 6px;text-align:center;font-size:'+(d.rows[0].length<=12?'13px':'9px')+'}</style><h3>'+esc(d.title)+'</h3><table>'+d.rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</table><script>onload=()=>print()<\/script>';
   return {url:URL.createObjectURL(new Blob([h],{type:'text/html'}))};}
};
function runner(ok,fail){ return new Proxy({},{get(_,k){
  if(k==='withSuccessHandler') return f=>runner(f,fail);
  if(k==='withFailureHandler') return f=>runner(ok,f);
  return (...a)=>{ const args=JSON.parse(JSON.stringify(a)); setTimeout(()=>{ let r;
    try{ if(!API[k]) noYet(); r=API[k](...args); r=r===undefined?r:JSON.parse(JSON.stringify(r)); }
    catch(e){ console.error(e); fail?fail(e):alert(e.message); return; }
    ok&&ok(r); },0); };
}}); }
window.TK={reset:()=>{mem=null},list:()=>apiList().projects,bTot:bTot_,real:realMatrix_,read:fx_readProject_,norm:fx_normCfg_,stored:fx_storedCfg_,
st:fx_stNorm_,compute:fx_compute_,rows:()=>fx_storeRead_().rows,desig:()=>FX_CFG.DESIG,short:fx_shortName_,loc:chantierLocations,subData:code=>st_api_data('',code)};
})();

/* TEKYA – SCHEMA (module injecté). Basé sur schema.html d'origine ; images et bibliothèque stockées localement. */
(function(){
  var st=document.createElement('style'); st.id='schStyle'; st.textContent="\n#schOv{display:none;position:fixed;inset:0;z-index:45;background:var(--bg);overflow:auto;padding:10px 12px 60px}\n#schOv .in{max-width:900px;margin:0 auto}\n#schOv .schth{width:56px;height:56px;border:1px solid var(--line);border-radius:8px;background:#fff;display:grid;place-items:center;overflow:hidden;color:#888;font-size:12px;margin:0 auto}\n#schOv .schth img{width:100%;height:100%;object-fit:contain}\n#schOv td input.inp{width:74px}\n#schOv .schrep{margin-top:4px;font-size:11px}\n#schOv .schrep select{max-width:170px;font-size:12px}\n#schOv td input.schfl{width:112px;margin-top:3px;font-size:11px;text-transform:uppercase}\n#schOv td[data-sf]{font-size:12px;white-space:nowrap}\n\n/* ---- feuille imprim\u00e9e ---- */\n#schPrint{display:none}\n#schPrint{padding:6mm;box-sizing:border-box;direction:ltr;color:#000;font-family:Arial,Helvetica,sans-serif;background:#fff}\n#schPrint .sp-h{height:10mm;display:flex;align-items:center;justify-content:space-between;gap:4mm;font-weight:700;font-size:13pt;border-bottom:.5mm solid #000;box-sizing:border-box;overflow:hidden;white-space:nowrap}\n#schPrint .sp-h small{font-size:8pt;font-weight:400}\n#schPrint .sp-sec{margin-top:3mm}\n#schPrint .sp-sec:first-of-type{margin-top:0}\n#schPrint .sp-t{height:6.5mm;line-height:6.5mm;padding:0 2mm;font-weight:800;font-size:11pt;background:#173a80;color:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}\n#schPrint .sp-g{display:grid;margin-top:1mm;justify-content:start}\n#schPrint .sp-c{border:.3mm solid #444;box-sizing:border-box;overflow:hidden;background:#fff}\n#schPrint .sp-i{display:block;overflow:hidden;box-sizing:border-box;padding:.8mm}\n#schPrint .sp-i img{display:block;width:100%;height:100%;object-fit:contain}\n#schPrint .sp-i .no{display:grid;place-items:center;width:100%;height:100%;color:#999;font-size:8pt}\n#schPrint .sp-x{display:flex;align-items:center;justify-content:space-between;gap:1mm;padding:0 1.2mm;border-top:.3mm solid #444;box-sizing:border-box;overflow:hidden}\n#schPrint .sp-n{display:flex;flex-direction:column;min-width:0;line-height:1.1}\n#schPrint .sp-n b{white-space:nowrap}\n#schPrint .sp-n span{color:#333;white-space:nowrap}\n#schPrint .sp-q{font-weight:800;white-space:nowrap}\n#schPrint .sp-f{display:flex;flex-direction:column;align-items:center;justify-content:center;border-top:.3mm solid #444;background:#e8eefb;color:#173a80;font-weight:800;white-space:nowrap;overflow:hidden;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}\n@media print{\n  html,body{background:#fff!important;margin:0!important;padding:0!important}\n  body.printsch>*:not(#schPrint){display:none!important}\n  body.printsch #schPrint{display:block!important}\n}\n";
  document.head.appendChild(st);
  ['schOv','schPrint'].forEach(function(id){ if(!document.getElementById(id)){ var d=document.createElement('div'); d.id=id; document.body.appendChild(d); } });
})();

(() => {
'use strict';

const CATS = [['F3', 'F3'], ['F4', 'F4'], ['ESC', 'ESCALIER']];
const L = {
  tr:{back:'Geri', title:'SCHEMA', sub:"Her eleman için, her tipteki (F3 / F4 / ESCALIER) BİR dairedeki adedini girin. Boş veya 0 = eleman bu tipte yok. Bu değerlerin projenin toplamıyla ilgisi yoktur. Her adedin altına gerekirse ilgili katları yazın (kat no, RDC, ENTRE-SOL, 2 DERNIERS ETAGES…); boş = tüm katlar. ⇄ düğmesi, bir elemanın başka bir elemanın yerine aynı adetle geçtiğini belirtir (adetler kopyalanır, « REMPLACE … » yazdırılır).",
      flph:'Kat · RDC', rep:'Yerine geçer', repsel:'Şu elemanın yerine geçer…', repdone:'Yerine geçilen elemanın adetleri kopyalandı',
      el:'Eleman', img:'Resim', pic:'Resim no', save:'Kaydet', print:'A4 yazdır', saved:'SCHEMA kaydedildi', err:'Hata', none:'Yazdırılacak adet yok',
      pdfOk:'PDF kaydedildi', pdfErr:'PDF oluşturulamadı', foot:'tip · adet', leave:'Kaydedilmemiş değişiklikler var. Çıkmak istiyor musunuz?', gas:'Google Apps Script gerekli'},
  fr:{back:'Retour', title:'SCHEMA', sub:"Saisissez pour chaque élément sa quantité dans UN appartement de chaque type (F3 / F4 / ESCALIER). Vide ou 0 = l'élément n'existe pas dans ce type. Ces valeurs n'ont aucun lien avec le total du projet. Sous chaque quantité, indiquez si besoin les étages concernés (n° d'étage, RDC, ENTRE-SOL, 2 DERNIERS ETAGES…) ; vide = tous les étages. Le bouton ⇄ indique qu'un élément en remplace un autre à quantité égale (quantités copiées, « REMPLACE … » imprimé).",
      flph:'Étage · RDC', rep:'Remplace', repsel:'Remplace l\'élément…', repdone:'Quantités copiées depuis l\'élément remplacé', el:'Élément', img:'Image', pic:'N° image', save:'Enregistrer', print:'Imprimer A4', saved:'SCHEMA enregistré', err:'Erreur', none:'Aucune quantité à imprimer',
      pdfOk:'PDF enregistré', pdfErr:'Échec de la création du PDF', foot:'types · pièces', leave:'Des modifications ne sont pas enregistrées. Quitter ?', gas:'Google Apps Script requis'}
};
const lang = () => document.documentElement.lang === 'fr' ? 'fr' : 'tr';
const t = k => L[lang()][k];
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toI = v => { const n = parseInt(v, 10); return n > 0 ? Math.min(n, 9999) : 0; };
const key = v => { const s = String(v == null ? '' : v).trim().toLowerCase().replace(/\.(png|jpe?g|gif|webp)$/, ''); return /^\d+$/.test(s) ? String(parseInt(s, 10)) : s; };
const dimTxt = v => String(v || '').toUpperCase().replace(/[×*]/g, 'X').replace(/\s+/g, '');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));

let toastT;
function toast(msg, kind) {
  const el = $('#toast'); if (!el) return;
  el.textContent = msg; el.className = 'toast show ' + (kind || '');
  clearTimeout(toastT); toastT = setTimeout(() => { el.className = 'toast'; }, 3200);
}
const call = (fn, ...a) => new Promise((res, rej) => {
  if (!(window.google && google.script && google.script.run)) return rej(new Error(t('gas')));
  google.script.run.withSuccessHandler(res).withFailureHandler(e => rej(new Error(e && e.message ? e.message : String(e))))[fn](...a);
});

let P = null, Q = [], FL = [], REP = [], repOpen = -1, PICS = [], dirty = false, busy = false;
const IMG = {}, PEND = {}, TM = {};
const ov = () => $('#schOv');

/* ---------- images ---------- */
async function load(list) {
  const need = Array.from(new Set(list.map(key).filter(k => k && IMG[k] === undefined && !PEND[k])));
  if (!need.length) return;
  need.forEach(k => { PEND[k] = 1; });
  try {
    const r = await call('apiSchemaImages', need);
    need.forEach(k => { IMG[k] = (r && r[k]) || ''; });
  } catch (e) {
    need.forEach(k => { IMG[k] = ''; });
    toast(t('err') + ' : ' + e.message, 'err');
  }
  need.forEach(k => { delete PEND[k]; });
  paint();
}
function paint() {
  document.querySelectorAll('#schOv [data-img]').forEach(d => {
    const i = +d.dataset.img, k = key(PICS[i]), v = k ? IMG[k] : '';
    d.innerHTML = !k ? '' : v === undefined ? '…' : v ? '<img alt="" src="' + v + '">' : '—';
  });
}

/* ---------- écran de saisie ---------- */
function foot() {
  CATS.forEach(c => {
    let n = 0, s = 0;
    Q.forEach(q => { if (q[c[0]] > 0) { n++; s += q[c[0]]; } });
    const td = document.querySelector('#schOv [data-sf="' + c[0] + '"]');
    if (td) td.textContent = n + ' · ' + s;
  });
}
const repUI = i => {
  if (repOpen === i) return `<div class="schrep"><select data-sel="rep" data-i="${i}"><option value="">${t('repsel')}</option>${P.items.map((n, j) => j === i ? '' : `<option value="${j}">${esc(n)}${P.dims && P.dims[j] ? ' · ' + esc(dimTxt(P.dims[j])) : ''}</option>`).join('')}</select></div>`;
  return `<div class="schrep">${REP[i] ? `<span class="chip" dir="auto">⇄ ${esc(REP[i])}</span> <button class="btn sm" data-sa="repx" data-i="${i}">✕</button>` : `<button class="btn sm" data-sa="rep" data-i="${i}">⇄ ${t('rep')}</button>`}</div>`;
};
function render() {
  const sc = ov().scrollTop;
  const rows = P.items.map((it, i) => `<tr>
    <td dir="auto">${esc(it)}${(P.dims && P.dims[i]) ? `<small class="dm" dir="ltr">${esc(dimTxt(P.dims[i]))}</small>` : ''}${repUI(i)}</td>
    <td><div class="schth" data-img="${i}"></div></td>
    <td><input class="inp num" data-s="pic" data-i="${i}" inputmode="numeric" value="${esc(PICS[i])}" placeholder="0" autocomplete="off"></td>
    ${CATS.map(c => `<td><input class="inp num" data-s="${c[0]}" data-i="${i}" inputmode="numeric" value="${Q[i][c[0]] || ''}" placeholder="0" autocomplete="off"><br><input class="inp schfl" list="schFl" data-s="fl" data-c="${c[0]}" data-i="${i}" value="${esc(FL[i][c[0]])}" placeholder="${t('flph')}" autocomplete="off" dir="auto"></td>`).join('')}
  </tr>`).join('');
  ov().innerHTML = `<datalist id="schFl"><option value="RDC"><option value="ENTRE-SOL"><option value="ETAGE 1"><option value="ETAGE 2"><option value="ETAGE 3"><option value="ETAGE 4"><option value="DERNIER ETAGE"><option value="2 DERNIERS ETAGES"><option value="3 DERNIERS ETAGES"></datalist><div class="in">
    <div class="wtitle"><button class="btn sm" data-sa="close"><svg class="flip" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg> ${t('back')}</button>
      <div class="wname" dir="auto">${esc(P.name)} <span class="chip">${esc(P.code)}</span></div></div>
    <section class="card"><h2>${t('title')}</h2><p class="sub">${t('sub')}</p>
      <div class="tw"><table class="tfix"><thead><tr><th>${t('el')}</th><th>${t('img')}</th><th>${t('pic')}</th>${CATS.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td>${t('foot')}</td><td></td><td></td>${CATS.map(c => `<td data-sf="${c[0]}"></td>`).join('')}</tr></tfoot></table></div>
      <div class="actions" style="justify-content:flex-end">
        <button class="btn" data-sa="lib">${x('lib')}</button>
        <button class="btn" data-sa="print">${t('print')}</button>
        <button class="btn primary" data-sa="save">${t('save')}</button></div></section></div>`;
  paint(); foot(); ov().scrollTop = sc;
}

window.schOpen = function (p) {
  P = p;
  Q = p.items.map((_, i) => { const s = (p.sch && p.sch.q && p.sch.q[i]) || {}; return {F3: toI(s.F3), F4: toI(s.F4), ESC: toI(s.ESC)}; });
  PICS = p.items.map((_, i) => String((p.pics || [])[i] || ''));
  REP = p.items.map((_, i) => String((p.sch && p.sch.r && p.sch.r[i]) || '')); repOpen = -1;
  FL = p.items.map((_, i) => { const s = (p.sch && p.sch.f && p.sch.f[i]) || {}; return {F3: String(s.F3 || ''), F4: String(s.F4 || ''), ESC: String(s.ESC || '')}; });
  dirty = false; busy = false;
  ov().style.display = 'block'; document.body.style.overflow = 'hidden';
  render(); ov().scrollTop = 0;
  load(PICS);
};
function close() {
  if (dirty && !confirm(t('leave'))) return;
  ov().style.display = 'none'; ov().innerHTML = ''; document.body.style.overflow = ''; P = null;
}

async function save() {
  if (busy || !P) return;
  busy = true;
  const b = document.querySelector('#schOv [data-sa=save]'); if (b) b.disabled = true;
  try {
    const r = await call('apiSaveSchema', P.id, {q: Q, f: FL, r: REP, pics: PICS});
    P.sch = r.sch; P.pics = r.pics;       // même objet que state.projects : l'application reste à jour
    dirty = false; toast(t('saved'));
  } catch (e) { toast(t('err') + ' : ' + e.message, 'err'); }
  busy = false; if (b) b.disabled = false;
}

/* ---------- feuille A4 : portrait/paysage + nombre de colonnes choisis pour que tout tienne sur 1 page ---------- */
const HEAD = 10, TT = 6.5, GAP = 2, SG = 3, M = 6, CAP = 60;
/* libellé d'étage bilingue FR / TR : "3" -> ETAGE 3 / 3. KAT ; RDC -> RDC / ZEMİN KAT ; texte libre inchangé */
function fmtFl(v) {
  const s = String(v || '').trim().toUpperCase().replace(/\s+/g, ' ');
  let m;
  if (!s) return '';
  if (/^\d+$/.test(s)) return 'ETAGE ' + s + ' / ' + s + '. KAT';
  if (/^\d+(\s*[,+\-\/&]\s*\d+)+$/.test(s)) { const l = s.replace(/\s+/g, ''); return 'ETAGES ' + l + ' / KAT ' + l; }
  if (s === 'RDC') return 'RDC / ZEMİN KAT';
  if (/^ENTRE[\s\-]?SOL$/.test(s)) return 'ENTRE-SOL / ALT KATLAR';
  if (s === 'DERNIER ETAGE') return 'DERNIER ETAGE / SON KAT';
  if ((m = s.match(/^(\d+)\s*DERNIERS?\s*ETAGES?$/))) return m[1] + (m[1] === '1' ? ' DERNIER ETAGE' : ' DERNIERS ETAGES') + ' / SON ' + m[1] + ' KAT';
  return s;
}
function plan(counts, r, hf) {
  let best = null;
  [['portrait', 210, 297], ['landscape', 297, 210]].forEach(o => {
    const W = o[1] - 2 * M, H = o[2] - 2 * M - HEAD;
    for (let c = 1; c <= 14; c++) {
      const cw = Math.min(CAP, (W - GAP * (c - 1)) / c);
      if (cw < 14) break;
      const fh = hf ? hf * clamp(cw * 0.12, 3.6, 5.5) : 0, th = clamp(cw * 0.3, 9, 14), ch = cw * r + th + fh;
      let tot = 0;
      counts.forEach((n, k) => { const rw = Math.ceil(n / c); tot += TT + 1 + rw * ch + (rw - 1) * GAP + (k ? SG : 0); });
      if (tot <= H && (!best || cw > best.cw + 1e-6)) best = {o: o[0], c, cw, th, ch, fh, hf, W: W};
    }
  });
  if (!best) { const cw = (198 - GAP * 13) / 14, th = 9, fh = hf ? hf * 3.6 : 0; best = {o: 'portrait', c: 14, cw, th, ch: cw * r + th + fh, fh, hf, W: 198}; }
  return best;
}
/* D / G : même nom de base + même dimension => un seul élément (les deux noms dans la même case, même quantité) */
function sideOf(name) {
  const m = String(name || '').trim().match(/^(.*?)[\s\-_.\/]*([DG])$/i);
  return m && m[1].trim() ? {base: m[1].trim().toUpperCase(), side: m[2].toUpperCase()} : null;
}
function entries(idx, k) {
  const grp = {};
  idx.forEach(i => {
    const sd = sideOf(P.items[i]); if (!sd) return;
    const g = sd.base + '|' + dimTxt(P.dims && P.dims[i]) + '|' + fmtFl(FL[i][k]) + '|' + (REP[i] || '');
    (grp[g] = grp[g] || {ids: [], sides: {}}); grp[g].ids.push(i); grp[g].sides[sd.side] = 1;
  });
  const done = {}, out = [];
  idx.forEach(i => {
    if (done[i]) return;
    const sd = sideOf(P.items[i]);
    const g = sd && grp[sd.base + '|' + dimTxt(P.dims && P.dims[i]) + '|' + fmtFl(FL[i][k]) + '|' + (REP[i] || '')];
    const ids = (g && g.sides.D && g.sides.G) ? g.ids : [i];
    ids.forEach(j => { done[j] = 1; });
    const pic = ids.find(j => IMG[key(PICS[j])]);
    out.push({ids, name: ids.map(j => P.items[j]).join(' / '), dim: dimTxt(P.dims && P.dims[i]),
      qty: Q[ids[0]][k], fl: fmtFl(FL[i][k]), rp: REP[i] ? 'REMPLACE / YERİNE : ' + REP[i].toUpperCase() : '', pic: pic != null ? pic : ids[0]});
  });
  return out;
}
const aspect = src => new Promise(res => { const im = new Image(); im.onload = () => res(im.naturalWidth ? im.naturalHeight / im.naturalWidth : 0); im.onerror = () => res(0); im.src = src; });
async function doPrint() {
  if (!P) return;
  load(PICS);
  for (let n = 0; Object.keys(PEND).length && n < 200; n++) await sleep(150);
  const secs = CATS.map(c => ({lab: c[0] === 'ESC' ? 'ESCALIER / MERDİVEN' : c[1], list: entries(P.items.map((_, i) => i).filter(i => Q[i][c[0]] > 0), c[0])})).filter(s => s.list.length);
  if (!secs.length) { toast(t('none'), 'err'); return; }
  /* rapport hauteur/largeur des images réellement utilisées -> la case image épouse leur forme */
  const srcs = []; secs.forEach(s => s.list.forEach(e => { const im = IMG[key(PICS[e.pic])]; if (im) srcs.push(im); }));
  const rs = (await Promise.all(srcs.map(aspect))).filter(x => x > 0).sort((a, b) => a - b);
  const r = rs.length ? clamp(rs[Math.floor(rs.length / 2)], 0.55, 1.5) : 0.75;
  const pl = plan(secs.map(s => s.list.length), r, Math.max(0, ...secs.map(s => Math.max(0, ...s.list.map(e => [e.fl, e.rp].filter(Boolean).length)))));
  const cw = pl.cw, iw = cw * r, MM = 0.3528;
  const card = (e) => {
    const im = IMG[key(PICS[e.pic])];
    const fQ = clamp(cw * 0.36, 8, 20);
    const qW = fQ * MM * 0.62 * (String(e.qty).length + 1) + 1;
    const avail = Math.max(4, cw - 2.4 - qW);
    const fCode = clamp(Math.min(cw * 0.26, avail / (Math.max(1, e.name.length) * 0.6 * MM)), 4, 13);
    const fDim = clamp(Math.min(cw * 0.17, avail / (Math.max(1, e.dim.length) * 0.58 * MM)), 3.5, 9);
    const lines = [e.fl, e.rp].filter(Boolean), lh = pl.hf ? pl.fh / pl.hf : 0;
    const band = pl.fh ? `<div class="sp-f" style="height:${pl.fh}mm">${lines.map(x => `<div style="line-height:${lh}mm;font-size:${clamp(Math.min(lh * 2.3, (cw - 2) / (Math.max(1, x.length) * 0.62 * MM)), 3.2, 8)}pt">${esc(x)}</div>`).join('')}</div>` : '';
    return `<div class="sp-c" style="width:${cw}mm;height:${pl.ch}mm">
      <div class="sp-i" style="height:${iw}mm">${im ? `<img alt="" src="${im}">` : `<div class="no">${esc(PICS[e.pic] ? 'N° ' + PICS[e.pic] : '')}</div>`}</div>
      <div class="sp-x" style="height:${pl.th}mm"><div class="sp-n"><b style="font-size:${fCode}pt">${esc(e.name)}</b><span style="font-size:${fDim}pt">${esc(e.dim)}</span></div>
      <div class="sp-q" style="font-size:${fQ}pt">×${e.qty}</div></div>${band}</div>`;
  };
  const ttl = P.code + ' — ' + P.name;
  const fH = clamp(Math.min(13, (pl.W - 45) / (ttl.length * 0.62 * MM)), 7, 13);
  const html = `<div class="sp-h"><span style="font-size:${fH}pt">${esc(ttl)}</span><small>SCHEMA · ${new Date().toLocaleDateString('fr-FR')}</small></div>` +
    secs.map(s => `<div class="sp-sec"><div class="sp-t">${s.lab}</div>
      <div class="sp-g" style="grid-template-columns:repeat(${pl.c},${cw}mm);gap:${GAP}mm">${s.list.map(card).join('')}</div></div>`).join('');
  /* Electron : le PDF est créé et enregistré automatiquement dans Documents\TEKYA\SCHEMA\<code projet> (une seule version par projet) */
  const NA = window.tekyaNative;
  if (NA && NA.isElectron && typeof NA.pdf === 'function') {
    try {
      const css = (document.getElementById('schStyle') || {textContent: ''}).textContent.replace('#schPrint{display:none}', '').split('@media print')[0];
      const name = 'SCHEMA ' + String(P.code || P.id).replace(/[\\/:*?"<>|]+/g, '-');
      const doc = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(name) + '</title><style>' + css +
        '\n@page{size:A4 ' + pl.o + ';margin:0}html,body{margin:0;padding:0;background:#fff}</style></head><body><div id="schPrint" style="display:block">' + html + '</div></body></html>';
      const res = await NA.pdf(doc, String(P.code || P.id), name, {root: 'SCHEMA', landscape: pl.o === 'landscape', replacePrefix: name});
      try { const reg = NA.get('schema-pdf') || {}; reg[String(P.id)] = {path: res.path, url: res.url, name: res.name, folder: res.folder, ts: Date.now()}; NA.set('schema-pdf', reg); } catch (e) { /* registre facultatif */ }
      toast(t('pdfOk') + ' : TEKYA\\SCHEMA\\' + P.code);
      try { window.open(res.url, '_blank'); } catch (e) {}
    } catch (e) { toast(t('pdfErr') + ' : ' + e.message, 'err'); }
    return;
  }
  const pr = $('#schPrint'), st = document.createElement('style');
  /* marge de page = 0 : le navigateur n'a plus de zone pour l'en-tête/pied (adresse du script, date, n° de page) ; la marge est faite par le padding de #schPrint */
  st.id = 'schPageStyle'; st.textContent = '@page{size:A4 ' + pl.o + ';margin:0}';
  document.head.appendChild(st); pr.innerHTML = html; document.body.classList.add('printsch');
  /* nom par défaut du PDF = titre du document : on le remplace par le nom du projet pendant l'impression */
  const oldTitle = document.title, tops = [];
  const pdfName = String(P.name || P.code || 'SCHEMA').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  document.title = pdfName;
  try { if (window.top && window.top !== window && window.top.document) { tops.push(window.top.document.title); window.top.document.title = pdfName; } } catch (e) { /* page parente inaccessible : le titre de ce document suffit */ }
  const done = () => {
    window.removeEventListener('afterprint', done);
    document.title = oldTitle;
    try { if (tops.length) window.top.document.title = tops[0]; } catch (e) {}
    document.body.classList.remove('printsch'); pr.innerHTML = ''; const s = $('#schPageStyle'); if (s) s.remove();
  };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 150);
}

/* ---------- bibliothèque d'images (ajout, désignations TR / FR) ---------- */
const LX = {
  tr:{lib:'Resim kütüphanesi', libT:'SCHEMA resim kütüphanesi', libSub:'Her resim bir numarayla kayıtlıdır; numarayı projedeki elemanın « Resim no » alanına yazın. Yeni resim ekleyebilir, açıklamaları (TR / FR) düzenleyebilirsiniz. Resimler otomatik küçültülür.',
      no:'No', dTr:'Türkçe açıklama', dFr:'Fransızca açıklama', use:'Proje', add:'Yeni resim ekle', addBtn:'Ekle', pick:'Resim seç', rep:'Değiştir', del:'Sil', back:'Geri', imp:'Dosyadan içe aktar',
      exists:'Bu numarada bir resim var. Değiştirilsin mi? (Bu numarayı kullanan tüm projelerde değişir.)', used:'Silinemez, projelerde kullanılıyor : ', delc:'Bu resim silinsin mi?', needImg:'Önce bir resim seçin.', needNo:'Geçerli bir numara girin.', ok:'Kaydedildi', imported:'İçe aktarıldı : {n} resim', bad:'Geçersiz dosya'},
  fr:{lib:'Bibliothèque d\'images', libT:'Bibliothèque d\'images SCHEMA', libSub:'Chaque image porte un numéro ; saisissez ce numéro dans « N° image » de l\'élément du projet. Vous pouvez ajouter des images et modifier les désignations (TR / FR). Les images sont réduites automatiquement.',
      no:'N°', dTr:'Désignation turque', dFr:'Désignation française', use:'Projets', add:'Ajouter une image', addBtn:'Ajouter', pick:'Choisir une image', rep:'Remplacer', del:'Supprimer', back:'Retour', imp:'Importer un fichier',
      exists:'Une image existe déjà avec ce numéro. La remplacer ? (Elle change dans tous les projets qui utilisent ce numéro.)', used:'Suppression impossible, utilisée dans : ', delc:'Supprimer cette image ?', needImg:'Choisissez d\'abord une image.', needNo:'Saisissez un numéro valide.', ok:'Enregistré', imported:'Importé : {n} image(s)', bad:'Fichier invalide'}
};
const x = k => LX[lang()][k];
let LIBM = false, LD = null, USE = {}, LDIRTY = false, LF = null, LTARGET = 'new';
const readURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('lecture impossible')); r.readAsDataURL(f); });
const loadImg = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('image illisible')); im.src = src; });
async function shrink(file) {
  const url = await readURL(file), im = await loadImg(url), MAXW = 900;
  const w = im.naturalWidth, h = im.naturalHeight;
  if (w <= MAXW && file.size < 400000 && /^image\/(png|jpeg)$/.test(file.type)) return url;
  const s = Math.min(1, MAXW / w), cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(im, 0, 0, cw, ch);
  let out = file.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.88);
  if (out.length > 700000) out = c.toDataURL('image/jpeg', 0.85);
  return out;
}
const numSort = (a, b) => (parseFloat(a) - parseFloat(b)) || (a < b ? -1 : a > b ? 1 : 0);
async function libOpen() {
  try {
    LD = JSON.parse(JSON.stringify(await call('apiSchemaLibGet')));
    USE = {};
    try { ((await call('apiList')) || {}).projects.forEach(p => (p.pics || []).forEach(v => { const k = key(v); if (k) (USE[k] = USE[k] || {})[p.code] = 1; })); } catch (e) { /* usage inconnu */ }
    LIBM = true; LDIRTY = false; LF = null; libRender();
  } catch (e) { toast(t('err') + ' : ' + e.message, 'err'); }
}
function libRender() {
  const sc = ov().scrollTop, keys = Object.keys(LD.images).sort(numSort);
  const next = keys.reduce((m, k) => /^\d+$/.test(k) ? Math.max(m, +k) : m, 0) + 1;
  const trs = Array.from(new Set(Object.keys(LD.desig).map(k => (LD.desig[k] || {}).tr).filter(Boolean)));
  const rows = keys.map(k => { const d = LD.desig[k] || {}, u = Object.keys(USE[k] || {}); return `<tr>
    <td><div class="schth"><img alt="" src="${LD.images[k]}"></div></td>
    <td dir="ltr"><b>${esc(k)}</b></td>
    <td><input class="inp" style="width:230px" dir="auto" list="schTrList" data-lf="tr" data-k="${esc(k)}" value="${esc(d.tr || '')}" autocomplete="off"></td>
    <td><input class="inp" style="width:270px" dir="ltr" data-lf="fr" data-k="${esc(k)}" value="${esc(d.fr || '')}" autocomplete="off"></td>
    <td title="${esc(u.join(', '))}">${u.length}</td>
    <td style="white-space:nowrap"><button class="btn sm" data-la="rep" data-k="${esc(k)}">${x('rep')}</button> <button class="btn sm danger" data-la="del" data-k="${esc(k)}">${x('del')}</button></td></tr>`; }).join('');
  ov().innerHTML = `<datalist id="schTrList">${trs.map(v => `<option value="${esc(v)}">`).join('')}</datalist>
    <input type="file" id="libF" accept="image/*" hidden><input type="file" id="libI" accept=".json,application/json" hidden>
    <div class="in"><div class="wtitle"><button class="btn sm" data-la="back"><svg class="flip" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg> ${x('back')}</button>
      <div class="wname">${x('libT')} <span class="chip">${keys.length}</span></div></div>
    <section class="card"><h2>${x('add')}</h2><p class="sub">${x('libSub')}</p>
      <div class="grid3"><label class="field"><span>${x('no')}</span><input class="inp num" id="libNo" inputmode="numeric" value="${next}" autocomplete="off"></label>
        <label class="field"><span>${x('dTr')}</span><input class="inp" id="libTr" list="schTrList" dir="auto" autocomplete="off"></label>
        <label class="field"><span>${x('dFr')}</span><input class="inp" id="libFr" dir="ltr" autocomplete="off"></label></div>
      <div class="actions"><button class="btn" data-la="pick">${x('pick')}</button><span class="sub" id="libFile" style="align-self:center;margin:0">${LF ? esc(LF.name) : ''}</span>
        <button class="btn primary" data-la="add">${x('addBtn')}</button></div></section>
    <section class="card"><div class="tw"><table class="tfix"><thead><tr><th></th><th>${x('no')}</th><th>${x('dTr')}</th><th>${x('dFr')}</th><th>${x('use')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="actions" style="justify-content:flex-start"><button class="btn sm" data-la="imp">${x('imp')}</button></div></section></div>`;
  ov().scrollTop = sc;
}
async function libSave(msg) {
  await call('apiSchemaLibSet', LD); LDIRTY = false; if (msg !== false) toast(x('ok'));
}
async function libAction(a, k) {
  try {
    if (a === 'back') {
      if (LDIRTY) await libSave(false);
      LIBM = false; Object.keys(IMG).forEach(i => { delete IMG[i]; }); render(); load(PICS); return;
    }
    if (a === 'pick') { LTARGET = 'new'; $('#libF').click(); return; }
    if (a === 'rep') { LTARGET = k; $('#libF').click(); return; }
    if (a === 'imp') { $('#libI').click(); return; }
    if (a === 'add') {
      const no = key($('#libNo').value);
      if (!/^\d+$/.test(no) || +no < 1) { toast(x('needNo'), 'err'); return; }
      if (!LF) { toast(x('needImg'), 'err'); return; }
      if (LD.images[no] && !confirm(x('exists'))) return;
      LD.images[no] = await shrink(LF);
      LD.desig[no] = {tr: $('#libTr').value.trim().slice(0, 120), fr: $('#libFr').value.trim().slice(0, 120)};
      LF = null; await libSave(); libRender(); return;
    }
    if (a === 'del') {
      const u = Object.keys(USE[k] || {});
      if (u.length) { toast(x('used') + u.join(', '), 'err'); return; }
      if (!confirm(x('delc'))) return;
      delete LD.images[k]; delete LD.desig[k]; await libSave(); libRender();
    }
  } catch (e) { toast(t('err') + ' : ' + e.message, 'err'); }
}
document.addEventListener('click', e => {
  const el = LIBM && e.target.closest && e.target.closest('#schOv [data-la]'); if (!el) return;
  libAction(el.dataset.la, el.dataset.k);
});
document.addEventListener('input', e => {
  const el = e.target; if (!LIBM || !el.dataset || !el.dataset.lf) return;
  const d = (LD.desig[el.dataset.k] = LD.desig[el.dataset.k] || {tr: '', fr: ''});
  d[el.dataset.lf] = String(el.value).slice(0, 120); LDIRTY = true;
});
document.addEventListener('change', async e => {
  const el = e.target; if (!LIBM || !el.id) return;
  const f = el.files && el.files[0]; el.value = ''; if (!f) return;
  try {
    if (el.id === 'libF') {
      if (LTARGET === 'new') { LF = f; const s = $('#libFile'); if (s) s.textContent = f.name; return; }
      if (!confirm(x('exists'))) return;
      LD.images[LTARGET] = await shrink(f); await libSave(); libRender();
    } else if (el.id === 'libI') {
      const o = JSON.parse(await f.text()), im = o && o.images, ds = (o && (o.designations || o.desig)) || {};
      if (!im || typeof im !== 'object') throw new Error(x('bad'));
      let n = 0;
      Object.keys(im).forEach(k0 => {
        const kk = key(k0); if (!kk || typeof im[k0] !== 'string' || im[k0].indexOf('data:image/') !== 0) return;
        LD.images[kk] = im[k0]; n++;
        const d = ds[k0]; if (typeof d === 'string') LD.desig[kk] = Object.assign({tr: '', fr: ''}, LD.desig[kk], {tr: d});
        else if (d && typeof d === 'object') LD.desig[kk] = {tr: String(d.tr || ''), fr: String(d.fr || '')};
      });
      await libSave(false); libRender(); toast(x('imported').replace('{n}', n));
    }
  } catch (err) { toast(t('err') + ' : ' + err.message, 'err'); }
});

/* ---------- événements ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('#schOv [data-sa]'); if (!el) return;
  const a = el.dataset.sa;
  if (a === 'close') close(); else if (a === 'save') save(); else if (a === 'print') doPrint();
  else if (a === 'lib') libOpen();
  else if (a === 'rep') { repOpen = +el.dataset.i; render(); }
  else if (a === 'repx') { REP[+el.dataset.i] = ''; dirty = true; render(); }
});
document.addEventListener('input', e => {
  const el = e.target, s = el.dataset && el.dataset.s;
  if (!s || !P || !el.closest('#schOv')) return;
  const i = +el.dataset.i;
  if (s === 'fl') { FL[i][el.dataset.c] = String(el.value).slice(0, 40); dirty = true; return; }
  const v = String(el.value).replace(/\D/g, '').slice(0, s === 'pic' ? 6 : 4);
  if (v !== el.value) el.value = v;
  dirty = true;
  if (s === 'pic') {
    PICS[i] = v; paint();
    clearTimeout(TM[i]); TM[i] = setTimeout(() => { load([v]); }, 450);
  } else { Q[i][s] = toI(v); foot(); }
});
document.addEventListener('change', e => {
  const el = e.target; if (!P || !el.dataset || el.dataset.sel !== 'rep') return;
  const i = +el.dataset.i, j = el.value === '' ? -1 : +el.value;
  repOpen = -1;
  if (j >= 0) { REP[i] = P.items[j]; Q[i] = {F3: Q[j].F3, F4: Q[j].F4, ESC: Q[j].ESC}; dirty = true; toast(t('repdone')); }
  render();
});
document.addEventListener('keydown', e => {
  const el = e.target, s = el.dataset && el.dataset.s;
  if (e.key !== 'Enter' || !s || !el.closest('#schOv')) return;
  e.preventDefault();
  const n = document.querySelector('#schOv [data-s="' + s + '"]' + (el.dataset.c ? '[data-c="' + el.dataset.c + '"]' : '') + '[data-i="' + (+el.dataset.i + 1) + '"]');
  if (n) { n.focus(); if (n.select) n.select(); }
});
})();

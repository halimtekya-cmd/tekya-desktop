/* TEKYA – LIVRAISON : saisie des bons de livraison (éléments reçus après les commandes) et comparaison
   Commandé / Reçu / Reste (pas encore traité) / Excès, par élément et par bloc.
   Le N° de bon est obligatoire et unique par projet (la date peut être erronée, le numéro est la référence).
   Données : stockage natif « livraisons » { v:1, list:[{id,pid,no,date,lines:[{i,b|null,q}],ts}] }. */
(function () {
  'use strict';
  const X = window.tekyaX; if (!X) return;
  if (window.lvOpen) return;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const store = () => { const o = X.N.get('livraisons'); return o && Array.isArray(o.list) ? o : {v: 1, list: []}; };
  const ordersOf = pid => { const o = X.N.get('orders'); return ((o && Array.isArray(o.list)) ? o.list : []).filter(r => String(r.pid) === String(pid)); };
  const today = () => { const d = new Date(), p = n => ('0' + n).slice(-2); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const dmy = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s || ''); };
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const nint = v => { const n = parseInt(String(v).replace(/\s/g, ''), 10); return Number.isFinite(n) && n > 0 ? n : 0; };

  const S = {pid: null, code: '', name: '', p: null, q: '', edit: null, lines: [{i: '', b: '', q: ''}], no: '', date: today(), msg: '', bad: false};

  /* ---------- styles ---------- */
  function css() {
    if (document.getElementById('lv-css')) return;
    const st = document.createElement('style'); st.id = 'lv-css';
    st.textContent = `
#lv-root{position:fixed;inset:0;z-index:9000;background:#eef1f7;overflow:auto;font:14px/1.45 Arial,Helvetica,sans-serif;color:#1b2422;direction:ltr}
#lv-root[hidden]{display:none}
#lv-root header{position:sticky;top:0;z-index:2;background:#112756;color:#fff;display:flex;align-items:center;gap:12px;padding:10px 14px}
#lv-root header h1{font-size:17px;margin:0;font-weight:800;letter-spacing:.04em}
#lv-root header .pill{background:rgba(255,255,255,.18);border-radius:20px;padding:2px 10px;font-size:12px;font-weight:600}
#lv-root button{font:inherit;cursor:pointer;border:0;border-radius:8px;padding:7px 12px;background:#e3e8f4;color:#112756;font-weight:700}
#lv-root button:hover{filter:brightness(.96)}
#lv-root button.pri{background:#112756;color:#fff}
#lv-root button.dan{background:#fbe3df;color:#a3281c}
#lv-root header button{background:rgba(255,255,255,.18);color:#fff}
#lv-root main{max-width:1080px;margin:0 auto;padding:14px}
#lv-root section{background:#fff;border-radius:12px;padding:14px;margin-bottom:14px;box-shadow:0 1px 4px rgba(17,39,86,.1)}
#lv-root h2{margin:0 0 10px;font-size:15px;color:#112756}
#lv-root label{display:block;font-size:12px;font-weight:700;color:#4a5a86;margin-bottom:3px}
#lv-root input,#lv-root select{font:inherit;border:1px solid #b9c4e0;border-radius:8px;padding:7px 9px;background:#fff;min-width:0;max-width:100%}
#lv-root input:focus,#lv-root select:focus{outline:2px solid #6f8bd6}
#lv-root .row{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px}
#lv-root table{border-collapse:collapse;width:100%}
#lv-root th,#lv-root td{border:1px solid #d5dcee;padding:5px 7px;text-align:center}
#lv-root th{background:#112756;color:#fff;font-size:12px}
#lv-root td.l{text-align:left}
#lv-root .msg{margin:0 0 10px;padding:8px 12px;border-radius:8px;background:#e4f4e8;color:#17602b;font-weight:700}
#lv-root .msg.bad{background:#fbe3df;color:#a3281c}
#lv-root .big{border:2px solid #112756;border-radius:14px;padding:12px;margin-bottom:12px;background:#fff}
#lv-root .big h3{margin:0 0 8px;font-size:16px;color:#112756;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}
#lv-root .nums{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
#lv-root .nums div{border-radius:10px;padding:8px 4px;text-align:center;background:#f1f4fb}
#lv-root .nums b{display:block;font-size:26px;line-height:1.1;color:#112756}
#lv-root .nums span{font-size:11px;font-weight:700;color:#4a5a86;text-transform:uppercase}
#lv-root .nums .rest{background:#fff3d6}#lv-root .nums .rest b{color:#9a6200}
#lv-root .nums .exc{background:#fbe3df}#lv-root .nums .exc b{color:#a3281c}
#lv-root .nums .ok{background:#e4f4e8}#lv-root .nums .ok b{color:#17602b}
#lv-root .sub{margin-top:8px;font-size:12.5px;color:#4a5a86}
#lv-root .tag{display:inline-block;border-radius:6px;padding:1px 7px;background:#e3e8f4;font-size:12px;font-weight:700;margin:0 4px 2px 0}
@media (max-width:640px){#lv-root .nums{grid-template-columns:repeat(2,1fr)}}
`;
    document.head.appendChild(st);
  }

  /* ---------- calculs ---------- */
  function ordered() {
    const per = {}, tot = {};
    ordersOf(S.pid).forEach(r => {
      ((r.spec || {}).items || []).forEach(x => {
        const i = x.i;
        if (x.qb && typeof x.qb === 'object') {
          Object.keys(x.qb).forEach(b => { const v = parseInt(x.qb[b], 10) || 0; per[i] = per[i] || {}; per[i][b] = (per[i][b] || 0) + v; tot[i] = (tot[i] || 0) + v; });
        } else tot[i] = (tot[i] || 0) + (parseInt(x.q, 10) || 0);
      });
    });
    return {per, tot};
  }
  function received() {
    const per = {}, tot = {}, bons = {};
    store().list.filter(r => String(r.pid) === String(S.pid)).forEach(r => {
      (r.lines || []).forEach(l => {
        const q = parseInt(l.q, 10) || 0; if (!q) return;
        tot[l.i] = (tot[l.i] || 0) + q;
        if (l.b != null && l.b !== '') { per[l.i] = per[l.i] || {}; per[l.i][l.b] = (per[l.i][l.b] || 0) + q; }
        (bons[l.i] = bons[l.i] || []).push({no: r.no, date: r.date, b: l.b, q});
      });
    });
    return {per, tot, bons};
  }
  const stat = (c, r) => ({c, r, rest: Math.max(0, c - r), exc: Math.max(0, r - c)});

  /* ---------- rendu ---------- */
  const root = () => document.getElementById('lv-root');
  const blocName = b => 'BLOC ' + (Number(b) + 1);
  const nBlocs = () => X.toInt(S.p && S.p.blocCount) || 0;

  function numsHTML(s) {
    const cls = s.exc ? 'exc' : (s.rest ? 'rest' : (s.c ? 'ok' : ''));
    return '<div class="nums"><div><b>' + s.c + '</b><span>Commandé</span></div><div><b>' + s.r + '</b><span>Reçu</span></div>' +
      '<div class="rest"><b>' + s.rest + '</b><span>Reste à recevoir</span></div><div class="' + (s.exc ? 'exc' : (cls === 'ok' ? 'ok' : '')) + '"><b>' + s.exc + '</b><span>Excès</span></div></div>';
  }
  function cardHTML(i, O, R, blocF, bonF) {
    const nm = esc(S.p.items[i]);
    const s = stat(O.tot[i] || 0, R.tot[i] || 0);
    let sub = '';
    const nb = nBlocs(), rows = [];
    for (let b = 0; b < nb; b++) {
      if (blocF != null && blocF !== b) continue;
      const c = ((O.per[i] || {})[b]) || 0, r = ((R.per[i] || {})[b]) || 0;
      if (!c && !r) continue;
      const t = stat(c, r);
      rows.push('<tr><td>' + blocName(b) + '</td><td>' + t.c + '</td><td>' + t.r + '</td><td>' + t.rest + '</td><td>' + t.exc + '</td></tr>');
    }
    if (rows.length) sub += '<table style="margin-top:8px"><tr><th>Bloc</th><th>Commandé</th><th>Reçu</th><th>Reste</th><th>Excès</th></tr>' + rows.join('') + '</table>';
    const leg = (R.tot[i] || 0) - Object.values(R.per[i] || {}).reduce((a, x) => a + x, 0);
    if (leg > 0) sub += '<div class="sub">Dont ' + leg + ' reçu(s) sans bloc précisé.</div>';
    const bs = (R.bons[i] || []).filter(x => bonF == null || bonF(x));
    if (bs.length) sub += '<div class="sub">' + bs.map(x => '<span class="tag">Bon ' + esc(x.no) + ' · ' + dmy(x.date) + (x.b != null && x.b !== '' ? ' · ' + blocName(x.b) : '') + ' : ' + x.q + '</span>').join('') + '</div>';
    return '<div class="big"><h3><span>' + nm + '</span></h3>' + numsHTML(s) + sub + '</div>';
  }

  /* recherche : N° de bon, date (jj/mm/aaaa ou aaaa-mm-jj, partielle), bloc (« bloc 3 » ou « b3 »), nom d'élément */
  function results() {
    const q = norm(S.q), O = ordered(), R = received(), ni = S.p.items.length, out = [];
    const all = [...Array(ni).keys()];
    if (!q) {
      const rows = all.filter(i => (O.tot[i] || 0) || (R.tot[i] || 0)).map(i => ({i, s: stat(O.tot[i] || 0, R.tot[i] || 0)}));
      if (!rows.length) return '<p>Aucune commande ni livraison pour ce projet.</p>';
      return '<table><tr><th>Élément</th><th>Commandé</th><th>Reçu</th><th>Reste à recevoir</th><th>Excès</th></tr>' +
        rows.map(x => '<tr><td class="l">' + esc(S.p.items[x.i]) + '</td><td>' + x.s.c + '</td><td>' + x.s.r + '</td><td' + (x.s.rest ? ' style="background:#fff3d6;font-weight:700"' : '') + '>' + x.s.rest + '</td><td' + (x.s.exc ? ' style="background:#fbe3df;font-weight:700;color:#a3281c"' : '') + '>' + x.s.exc + '</td></tr>').join('') + '</table>';
    }
    const mb = /^(?:bloc|b)\s*(\d+)$/.exec(q), blocF = mb ? parseInt(mb[1], 10) - 1 : null;
    const bons = store().list.filter(r => String(r.pid) === String(S.pid));
    const dq = q.replace(/\//g, '-');
    const hitBons = mb ? [] : bons.filter(r => norm(r.no).includes(q) || String(r.date).includes(dq) || dmy(r.date).includes(q));
    const seen = {};
    if (hitBons.length) {
      hitBons.forEach(r => {
        out.push('<h2 style="margin-top:6px">Bon de livraison N° ' + esc(r.no) + ' — ' + dmy(r.date) + '</h2>');
        (r.lines || []).forEach(l => { out.push(cardHTML(l.i, O, R, l.b != null && l.b !== '' ? +l.b : null, x => x.no === r.no)); seen[l.i] = 1; });
      });
    }
    let els = [];
    if (blocF != null) {
      els = all.filter(i => ((O.per[i] || {})[blocF]) || ((R.per[i] || {})[blocF]));
      if (!els.length) return '<p>Aucune commande ni livraison pour ' + blocName(blocF) + '.</p>';
      out.push('<h2 style="margin-top:6px">' + blocName(blocF) + '</h2>');
    } else els = all.filter(i => !seen[i] && norm(S.p.items[i]).includes(q));
    els.forEach(i => out.push(cardHTML(i, O, R, blocF, null)));
    return out.length ? out.join('') : '<p>Aucun résultat pour « ' + esc(S.q) + ' ».</p>';
  }

  /* ---------- rapport imprimable (PDF) : mêmes critères que la recherche ---------- */
  function matchSet() {
    const q = norm(S.q), O = ordered(), R = received(), ni = S.p.items.length, all = [...Array(ni).keys()];
    const bons = store().list.filter(r => String(r.pid) === String(S.pid)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.no).localeCompare(String(b.no), undefined, {numeric: true}));
    if (!q) return {O, R, els: all.filter(i => (O.tot[i] || 0) || (R.tot[i] || 0)), bons, blocF: null, crit: 'Tous les éléments'};
    const mb = /^(?:bloc|b)\s*(\d+)$/.exec(q), blocF = mb ? parseInt(mb[1], 10) - 1 : null, dq = q.replace(/\//g, '-');
    const hit = mb ? [] : bons.filter(r => norm(r.no).includes(q) || String(r.date).includes(dq) || dmy(r.date).includes(q));
    const set = new Set();
    hit.forEach(r => (r.lines || []).forEach(l => set.add(l.i)));
    if (blocF != null) all.forEach(i => { if (((O.per[i] || {})[blocF]) || ((R.per[i] || {})[blocF])) set.add(i); });
    else all.forEach(i => { if (norm(S.p.items[i]).includes(q)) set.add(i); });
    const bl = blocF != null ? bons.filter(r => (r.lines || []).some(l => l.b != null && l.b !== '' && +l.b === blocF)) : (hit.length ? hit : bons.filter(r => (r.lines || []).some(l => set.has(l.i))));
    return {O, R, els: [...set].sort((a, b) => a - b), bons: bl, blocF, crit: 'Recherche : « ' + S.q + ' »'};
  }
  function reportHTML() {
    const m = matchSet(), O = m.O, R = m.R, bf = m.blocF;
    const val = (i) => bf != null ? stat(((O.per[i] || {})[bf]) || 0, ((R.per[i] || {})[bf]) || 0) : stat(O.tot[i] || 0, R.tot[i] || 0);
    let tc = 0, tr = 0, trest = 0, texc = 0;
    const rows = m.els.map(i => {
      const t = val(i); tc += t.c; tr += t.r; trest += t.rest; texc += t.exc;
      return '<tr><td class="l">' + esc(S.p.items[i]) + '</td><td>' + t.c + '</td><td>' + t.r + '</td><td' + (t.rest ? ' class="w"' : '') + '>' + t.rest + '</td><td' + (t.exc ? ' class="e"' : '') + '>' + t.exc + '</td></tr>';
    }).join('');
    const bons = m.bons.map(r => '<tr><td>' + esc(r.no) + '</td><td>' + dmy(r.date) + '</td><td class="l">' + (r.lines || []).filter(l => bf == null || (l.b != null && l.b !== '' && +l.b === bf)).map(l => esc(S.p.items[l.i] || '?') + (l.b != null && l.b !== '' ? ' (' + blocName(l.b) + ')' : '') + ' × ' + l.q).join(' ; ') + '</td></tr>').join('');
    const d = new Date(), p2 = n => ('0' + n).slice(-2), now = p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
    return '<!doctype html><html><head><meta charset="utf-8"><title>LIVRAISON ' + esc(S.code) + '</title><style>' +
      '@page{size:A4;margin:12mm}*{box-sizing:border-box}html,body{margin:0;padding:0}body{font-family:Arial,Helvetica,"Liberation Sans",sans-serif;color:#1b2422;font-size:10.5pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      'h1{margin:0;font-size:17pt;color:#112756;border-bottom:3px solid #112756;padding-bottom:4px}h2{margin:16px 0 6px;font-size:12pt;color:#112756}' +
      '.m{margin:6px 0 10px;font-size:10pt;color:#333}table{border-collapse:collapse;width:100%}th,td{border:.3mm solid #9fb0d3;padding:4px 6px;text-align:center}' +
      'th{background:#112756;color:#fff;font-size:9.5pt}td.l{text-align:left}tr{page-break-inside:avoid}thead{display:table-header-group}' +
      'td.w{background:#fff3d6;font-weight:700}td.e{background:#fbe3df;font-weight:700;color:#a3281c}tr.t td{background:#dfe6f5;font-weight:700}' +
      '</style></head><body><h1>RAPPORT LIVRAISON — COMMANDÉ / REÇU</h1>' +
      '<div class="m"><b>Projet :</b> ' + esc(S.code) + ' — ' + esc(S.name) + '<br><b>Date du rapport :</b> ' + now + '<br><b>Critère :</b> ' + esc(m.crit) + (bf != null ? ' (quantités du ' + blocName(bf) + ')' : '') + '</div>' +
      (rows ? '<table><thead><tr><th>Élément</th><th>Commandé</th><th>Reçu</th><th>Reste à recevoir</th><th>Excès</th></tr></thead><tbody>' + rows +
        '<tr class="t"><td class="l">TOTAL</td><td>' + tc + '</td><td>' + tr + '</td><td>' + trest + '</td><td>' + texc + '</td></tr></tbody></table>' : '<p>Aucun élément à afficher.</p>') +
      '<h2>Bons de livraison</h2>' + (bons ? '<table><thead><tr><th style="width:24%">N° bon</th><th style="width:16%">Date</th><th>Éléments reçus</th></tr></thead><tbody>' + bons + '</tbody></table>' : '<p>Aucun bon de livraison.</p>') +
      '</body></html>';
  }
  async function printReport() {
    const html = reportHTML(), d = today(), name = 'LIVRAISON ' + S.code + ' ' + d;
    try {
      const res = await X.N.pdf(html, S.code || 'PROJET', name, {root: 'RAPPORTS'});
      if (res && res.url) window.open(res.url, '_blank');
      say(res && res.path ? 'Rapport enregistré : ' + res.path : 'Rapport généré.');
    } catch (e) { say('Échec du PDF : ' + (e && e.message ? e.message : e), true); }
    render(true);
  }

  function bonsHTML() {
    const l = store().list.filter(r => String(r.pid) === String(S.pid)).sort((a, b) => b.ts - a.ts);
    if (!l.length) return '<p>Aucun bon de livraison enregistré.</p>';
    return '<table><tr><th>N° bon</th><th>Date</th><th>Lignes</th><th></th></tr>' + l.map(r =>
      '<tr><td>' + esc(r.no) + '</td><td>' + dmy(r.date) + '</td><td class="l">' + (r.lines || []).map(x => esc(S.p.items[x.i] || '?') + (x.b != null && x.b !== '' ? ' (' + blocName(x.b) + ')' : '') + ' × ' + x.q).join(' ; ') + '</td>' +
      '<td><button data-lv="edit" data-id="' + esc(r.id) + '">Modifier</button> <button class="dan" data-lv="del" data-id="' + esc(r.id) + '">Supprimer</button></td></tr>').join('') + '</table>';
  }

  function formHTML() {
    const nb = nBlocs();
    const optI = v => '<option value="">— élément —</option>' + S.p.items.map((n, i) => '<option value="' + i + '"' + (String(v) === String(i) ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
    const optB = v => '<option value="">— bloc (facultatif) —</option>' + [...Array(nb).keys()].map(b => '<option value="' + b + '"' + (String(v) === String(b) ? ' selected' : '') + '>' + blocName(b) + '</option>').join('');
    return '<div class="row"><div><label>N° du bon de livraison *</label><input id="lv-no" value="' + esc(S.no) + '" placeholder="ex. 2026/0153"></div>' +
      '<div><label>Date</label><input id="lv-date" type="date" value="' + esc(S.date) + '"></div></div>' +
      '<table><tr><th>Élément</th><th>Bloc</th><th>Quantité reçue</th><th></th></tr>' +
      S.lines.map((l, k) => '<tr><td><select data-lv="li" data-k="' + k + '">' + optI(l.i) + '</select></td><td><select data-lv="lb" data-k="' + k + '">' + optB(l.b) + '</select></td>' +
        '<td><input data-lv="lq" data-k="' + k + '" inputmode="numeric" style="width:90px" value="' + esc(l.q) + '"></td>' +
        '<td><button class="dan" data-lv="rm" data-k="' + k + '">✕</button></td></tr>').join('') + '</table>' +
      '<div class="row" style="margin-top:10px"><button data-lv="add">+ Ligne</button><button class="pri" data-lv="save">' + (S.edit ? 'Enregistrer les modifications' : 'Enregistrer le bon') + '</button>' +
      (S.edit ? '<button data-lv="cancel">Annuler la modification</button>' : '') + '</div>';
  }

  function render(keepFocus) {
    const r = root(); if (!r) return;
    const f = document.activeElement, fid = keepFocus && f && f.id, fpos = f && f.selectionStart;
    r.innerHTML = '<header><button data-lv="close">← Retour</button><h1>LIVRAISON</h1><span class="pill">' + esc(S.code) + ' — ' + esc(S.name) + '</span></header><main>' +
      (S.msg ? '<div class="msg' + (S.bad ? ' bad' : '') + '">' + esc(S.msg) + '</div>' : '') +
      '<section><h2>' + (S.edit ? 'Modifier le bon de livraison' : 'Nouveau bon de livraison') + '</h2>' + formHTML() + '</section>' +
      '<section><h2>Recherche</h2><div class="row"><input id="lv-q" style="flex:1;min-width:240px" placeholder="Date, N° de bon, bloc (ex. bloc 3) ou élément…" value="' + esc(S.q) + '"><button class="pri" data-lv="print">Imprimer le rapport (PDF)</button></div><div id="lv-res">' + results() + '</div></section>' +
      '<section><h2>Bons enregistrés</h2>' + bonsHTML() + '</section></main>';
    if (fid) { const n = document.getElementById(fid); if (n) { n.focus(); try { n.setSelectionRange(fpos, fpos); } catch (e) {} } }
  }

  /* ---------- actions ---------- */
  function readForm() {
    const no = document.getElementById('lv-no'), dt = document.getElementById('lv-date');
    if (no) S.no = no.value; if (dt) S.date = dt.value;
  }
  function say(t, bad) { S.msg = t || ''; S.bad = !!bad; }
  function save() {
    readForm();
    const no = String(S.no).trim();
    if (!no) { say('Le N° du bon de livraison est obligatoire.', true); return render(); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(S.date)) { say('Date invalide.', true); return render(); }
    const lines = []; const seen = {};
    for (const l of S.lines) {
      if (l.i === '' && !String(l.q).trim()) continue;
      if (l.i === '') { say('Choisissez l\'élément de chaque ligne.', true); return render(); }
      const q = nint(l.q);
      if (!q) { say('Quantité invalide pour « ' + S.p.items[l.i] + ' ».', true); return render(); }
      const key = l.i + '|' + l.b; if (seen[key]) { say('Ligne en double : « ' + S.p.items[l.i] + ' »' + (l.b !== '' ? ' ' + blocName(l.b) : '') + '. Regroupez les quantités.', true); return render(); }
      seen[key] = 1; lines.push({i: +l.i, b: l.b === '' ? null : +l.b, q});
    }
    if (!lines.length) { say('Ajoutez au moins un élément reçu.', true); return render(); }
    const st = store();
    const dup = st.list.find(r => String(r.pid) === String(S.pid) && norm(r.no) === norm(no) && (!S.edit || r.id !== S.edit));
    if (dup) { say('Le bon N° ' + dup.no + ' existe déjà (' + dmy(dup.date) + '). Utilisez « Modifier » dans la liste des bons.', true); return render(); }
    if (S.edit) {
      const r = st.list.find(x => x.id === S.edit);
      if (r) { r.no = no; r.date = S.date; r.lines = lines; r.ts = Date.now(); }
    } else st.list.push({id: X.uuid(), pid: String(S.pid), no, date: S.date, lines, ts: Date.now()});
    try { X.N.set('livraisons', st); } catch (e) { say('Échec de l\'enregistrement : ' + e.message, true); return render(); }
    const was = S.edit; S.edit = null; S.no = ''; S.date = today(); S.lines = [{i: '', b: '', q: ''}];
    say(was ? 'Bon modifié.' : 'Bon N° ' + no + ' enregistré.'); S.q = no; render();
  }
  function onClick(e) {
    const el = e.target.closest('[data-lv]'); if (!el) return;
    const a = el.dataset.lv;
    if (a === 'close') { root().hidden = true; document.body.style.overflow = ''; return; }
    readForm();
    if (a === 'add') { S.lines.push({i: '', b: '', q: ''}); render(); }
    else if (a === 'rm') { S.lines.splice(+el.dataset.k, 1); if (!S.lines.length) S.lines.push({i: '', b: '', q: ''}); render(); }
    else if (a === 'print') printReport();
    else if (a === 'save') save();
    else if (a === 'cancel') { S.edit = null; S.no = ''; S.date = today(); S.lines = [{i: '', b: '', q: ''}]; say(''); render(); }
    else if (a === 'edit') {
      const r = store().list.find(x => x.id === el.dataset.id); if (!r) return;
      S.edit = r.id; S.no = r.no; S.date = r.date; S.lines = (r.lines || []).map(l => ({i: String(l.i), b: l.b == null ? '' : String(l.b), q: String(l.q)})); say(''); render(); root().scrollTop = 0;
    } else if (a === 'del') {
      const r = store().list.find(x => x.id === el.dataset.id); if (!r) return;
      if (!confirm('Supprimer le bon N° ' + r.no + ' ?')) return;
      const st = store(); st.list = st.list.filter(x => x.id !== r.id); X.N.set('livraisons', st);
      if (S.edit === r.id) { S.edit = null; S.no = ''; S.lines = [{i: '', b: '', q: ''}]; }
      say('Bon supprimé.'); render();
    }
  }
  function onInput(e) {
    const el = e.target;
    if (el.id === 'lv-q') { S.q = el.value; const r = document.getElementById('lv-res'); if (r) r.innerHTML = results(); }
  }
  function onChange(e) {
    const el = e.target, a = el.dataset && el.dataset.lv; if (!a) return;
    const k = +el.dataset.k, l = S.lines[k]; if (!l) return;
    readForm();
    if (a === 'li') l.i = el.value; else if (a === 'lb') l.b = el.value; else if (a === 'lq') l.q = el.value;
  }

  window.lvOpen = async function (pid, code, name) {
    css();
    const p = (await X.projects()).find(x => String(x.id) === String(pid));
    if (!p) { alert('Projet introuvable'); return; }
    Object.assign(S, {pid: String(pid), code: code || p.code, name: name || p.name, p, q: '', edit: null, no: '', date: today(), lines: [{i: '', b: '', q: ''}], msg: '', bad: false});
    let r = root();
    if (!r) {
      r = document.createElement('div'); r.id = 'lv-root'; document.body.appendChild(r);
      r.addEventListener('click', onClick); r.addEventListener('input', onInput); r.addEventListener('change', onChange);
    }
    r.hidden = false; document.body.style.overflow = 'hidden';
    render(); r.scrollTop = 0;
  };
})();

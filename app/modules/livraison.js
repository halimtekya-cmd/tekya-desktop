/* TEKYA – LIVRAISON : saisie des bons de livraison (éléments reçus après les commandes) et comparaison
   Commandé / Reçu / Reste à recevoir / Excès, par élément (sans notion de bloc).
   Le N° de bon est obligatoire et unique par projet. Les éléments s'affichent en tuiles ; un clic ouvre le détail.
   Données : stockage natif « livraisons » { v:1, list:[{id,pid,no,date,lines:[{i,q}],ts}] }. */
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
  const blank = () => [{i: '', q: ''}];

  const S = {pid: null, code: '', name: '', p: null, q: '', sel: null, edit: null, lines: blank(), no: '', date: today(), msg: '', bad: false};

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
#lv-root th:first-child,#lv-root td:first-child{position:static;inset-inline-start:auto;z-index:auto;min-width:0;font-weight:400;text-align:center;background:#fff;color:#1b2422}
#lv-root th:first-child{background:#112756;color:#fff;font-weight:700}
#lv-root td.l:first-child{text-align:left}
#lv-root td.cd{font-weight:800;color:#112756;white-space:nowrap}
#lv-root input,#lv-root select{color:#1b2422}
#lv-root .msg{margin:0 0 10px;padding:8px 12px;border-radius:8px;background:#e4f4e8;color:#17602b;font-weight:700}
#lv-root .msg.bad{background:#fbe3df;color:#a3281c}
#lv-root .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}
#lv-root .tile{display:flex;flex-direction:column;align-items:center;gap:3px;padding:7px 6px;border-radius:10px;background:#f1f4fb;border:2px solid #d5dcee;color:#112756;text-align:center}
#lv-root .tile svg{width:20px;height:20px;stroke:#112756;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
#lv-root .tile .nm{font-weight:800;font-size:12px;word-break:break-word}
#lv-root .tile .bd{border-radius:20px;padding:1px 7px;font-size:11px;font-weight:800;background:#e4f4e8;color:#17602b}
#lv-root .tile.rest{border-color:#e6b24c;background:#fffaf0}#lv-root .tile.rest .bd{background:#fff3d6;color:#9a6200}
#lv-root .tile.exc{border-color:#d9605a;background:#fff6f5}#lv-root .tile.exc .bd{background:#fbe3df;color:#a3281c}
#lv-root .tile.none{opacity:.75}#lv-root .tile.none .bd{background:#e3e8f4;color:#4a5a86}
#lv-root .nums{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
#lv-root .nums div{border-radius:10px;padding:8px 4px;text-align:center;background:#f1f4fb}
#lv-root .nums b{display:block;font-size:26px;line-height:1.1;color:#112756}
#lv-root .nums span{font-size:11px;font-weight:700;color:#4a5a86;text-transform:uppercase}
#lv-root .nums .rest{background:#fff3d6}#lv-root .nums .rest b{color:#9a6200}
#lv-root .nums .exc{background:#fbe3df}#lv-root .nums .exc b{color:#a3281c}
#lv-root .nums .ok{background:#e4f4e8}#lv-root .nums .ok b{color:#17602b}
#lv-root .sub{margin:8px 0;font-size:12.5px;color:#4a5a86}
#lv-root .tag{display:inline-block;border-radius:6px;padding:1px 7px;background:#e3e8f4;font-size:12px;font-weight:700;margin:0 4px 4px 0}
#lv-root .tag.hit{background:#112756;color:#fff}
#lv-root .mdl{position:fixed;inset:0;background:rgba(10,20,50,.55);z-index:5;display:flex;align-items:center;justify-content:center;padding:14px}
#lv-root .mdl .box{background:#fff;border-radius:16px;padding:16px;width:min(560px,100%);max-height:90vh;overflow:auto}
#lv-root .mdl h3{margin:0 0 10px;font-size:17px;color:#112756;display:flex;gap:10px;align-items:center;justify-content:space-between}
@media (max-width:640px){#lv-root .nums{grid-template-columns:repeat(2,1fr)}}
`;
    document.head.appendChild(st);
  }

  /* ---------- calculs (par élément, sans bloc) ---------- */
  function ordered() {
    const tot = {};
    ordersOf(S.pid).forEach(r => {
      ((r.spec || {}).items || []).forEach(x => {
        let v = 0;
        if (x.qb && typeof x.qb === 'object') Object.keys(x.qb).forEach(b => { v += parseInt(x.qb[b], 10) || 0; });
        else v = parseInt(x.q, 10) || 0;
        tot[x.i] = (tot[x.i] || 0) + v;
      });
    });
    return tot;
  }
  function received() {
    const tot = {}, bons = {};
    store().list.filter(r => String(r.pid) === String(S.pid)).forEach(r => {
      (r.lines || []).forEach(l => {
        const q = parseInt(l.q, 10) || 0; if (!q) return;
        tot[l.i] = (tot[l.i] || 0) + q;
        (bons[l.i] = bons[l.i] || []).push({no: r.no, date: r.date, q});
      });
    });
    return {tot, bons};
  }
  const stat = (c, r) => ({c, r, rest: Math.max(0, c - r), exc: Math.max(0, r - c)});
  const root = () => document.getElementById('lv-root');
  const isDoor = n => /porte|door|\bpf\b|\bp\d/i.test(String(n));
  const ICON_W = '<svg viewBox="0 0 48 48"><rect x="7" y="5" width="34" height="38" rx="2"/><path d="M24 5v38M7 24h34"/><path d="M13 11l5 5M30 28l5 5" opacity=".55"/></svg>';
  const ICON_D = '<svg viewBox="0 0 48 48"><rect x="11" y="4" width="26" height="40" rx="2"/><rect x="16" y="9" width="16" height="12" rx="1" opacity=".6"/><circle cx="31" cy="27" r="1.8"/></svg>';

  /* recherche : N° de bon, date (jj/mm/aaaa ou aaaa-mm-jj, partielle) ou nom d'élément */
  function match() {
    const q = norm(S.q), O = ordered(), R = received(), all = [...Array(S.p.items.length).keys()];
    const bons = store().list.filter(r => String(r.pid) === String(S.pid))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.no).localeCompare(String(b.no), undefined, {numeric: true}));
    if (!q) return {O, R, els: all.filter(i => (O[i] || 0) || (R.tot[i] || 0)), hit: [], bons};
    const dq = q.replace(/\//g, '-');
    const hit = bons.filter(r => norm(r.no).includes(q) || String(r.date).includes(dq) || dmy(r.date).includes(q));
    const set = new Set();
    hit.forEach(r => (r.lines || []).forEach(l => set.add(l.i)));
    all.forEach(i => { if (norm(S.p.items[i]).includes(q)) set.add(i); });
    return {O, R, els: [...set].sort((a, b) => a - b), hit, bons};
  }

  function tilesHTML() {
    const m = match();
    if (!m.els.length) return '<p>' + (S.q ? 'Aucun résultat pour « ' + esc(S.q) + ' ».' : 'Aucune commande ni livraison pour ce projet.') + '</p>';
    let h = '';
    if (m.hit.length) h += '<div class="sub">' + m.hit.map(r => '<span class="tag hit">Bon ' + esc(r.no) + ' · ' + dmy(r.date) + '</span><span class="sub">' +
      (r.lines || []).map(l => esc(S.p.items[l.i] || '?') + ' × ' + l.q).join(' ; ') + '</span>').join('<br>') + '</div>';
    let tc = 0, tr = 0, tre = 0, tx = 0;
    m.els.forEach(i => { const t = stat(m.O[i] || 0, m.R.tot[i] || 0); tc += t.c; tr += t.r; tre += t.rest; tx += t.exc; });
    h += '<div class="nums" style="margin-bottom:10px"><div><b>' + tc + '</b><span>Commandé</span></div><div class="ok"><b>' + tr + '</b><span>Reçu</span></div>' +
      '<div class="rest"><b>' + tre + '</b><span>Reste à recevoir</span></div><div class="exc"><b>' + tx + '</b><span>Excès</span></div></div>';
    h += '<div class="tiles">' + m.els.map(i => {
      const s = stat(m.O[i] || 0, m.R.tot[i] || 0), nm = S.p.items[i];
      const cls = s.exc ? 'exc' : (s.rest ? 'rest' : (s.c ? '' : 'none'));
      const bd = s.exc ? 'Excès +' + s.exc : (s.rest ? 'Reste ' + s.rest : (s.c ? '✓ Complet' : '—'));
      return '<button class="tile ' + cls + '" data-lv="open" data-i="' + i + '">' + (isDoor(nm) ? ICON_D : ICON_W) +
        '<span class="nm">' + esc(nm) + '</span><span class="bd">' + bd + '</span><span class="sub" style="margin:0;font-size:11px">' + s.r + ' / ' + s.c + '</span></button>';
    }).join('') + '</div>';
    return h;
  }

  function ordersDetail(i, total) {
    const rows = [];
    ordersOf(S.pid).forEach(r => {
      ((r.spec || {}).items || []).forEach(x => {
        if (+x.i !== +i) return;
        let q = 0, blocs = '';
        if (x.qb && typeof x.qb === 'object') {
          const ks = Object.keys(x.qb).filter(b => (parseInt(x.qb[b], 10) || 0) > 0);
          ks.forEach(b => { q += parseInt(x.qb[b], 10) || 0; });
          blocs = ks.map(b => 'Bloc ' + (isNaN(+b) ? esc(b) : (+b + 1)) + ' : ' + (parseInt(x.qb[b], 10) || 0)).join(' ; ');
        } else q = parseInt(x.q, 10) || 0;
        if (q) rows.push('<tr><td>' + esc(r.name || r.code || '') + '</td><td>' + dmy(String(r.date || '').slice(0, 10)) + '</td><td>' + q + '</td><td class="l">' + (blocs || '—') + '</td></tr>');
      });
    });
    return rows.length ? '<table><tr><th>Commande</th><th>Date</th><th>Qté</th><th>Détail par bloc</th></tr>' + rows.join('') +
      '<tr><td colspan="2" class="l"><b>Total commandé</b></td><td><b>' + total + '</b></td><td></td></tr></table>' : '<p>Aucune commande pour cet élément.</p>';
  }
  function detailHTML(i) {
    const O = ordered(), R = received(), s = stat(O[i] || 0, R.tot[i] || 0), nm = S.p.items[i];
    const cls = s.exc ? 'exc' : (s.rest ? 'rest' : (s.c ? 'ok' : ''));
    const bons = (R.bons[i] || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return '<div class="mdl" data-lv="closeD"><div class="box" data-lv="keep"><h3><span>' + esc(nm) + '</span><button data-lv="closeD">✕</button></h3>' +
      '<div class="nums"><div><b>' + s.c + '</b><span>Commandé</span></div><div><b>' + s.r + '</b><span>Reçu</span></div>' +
      '<div class="' + (s.rest ? 'rest' : cls) + '"><b>' + s.rest + '</b><span>Reste à recevoir</span></div><div class="' + (s.exc ? 'exc' : '') + '"><b>' + s.exc + '</b><span>Excès</span></div></div>' +
      '<h2 style="margin-top:14px">Commandes (demandé)</h2>' + ordersDetail(i, s.c) +
      '<h2 style="margin-top:14px">Bons de livraison (reçu)</h2>' +
      (bons.length ? '<table><tr><th>N° bon</th><th>Date</th><th>Quantité</th></tr>' + bons.map(b => '<tr><td>' + esc(b.no) + '</td><td>' + dmy(b.date) + '</td><td>' + b.q + '</td></tr>').join('') +
        '<tr><td colspan="2" class="l"><b>Total reçu</b></td><td><b>' + s.r + '</b></td></tr></table>' : '<p>Aucune livraison enregistrée pour cet élément.</p>') + '</div></div>';
  }

  /* ---------- rapport imprimable (PDF) ---------- */
  function reportHTML() {
    const m = match();
    let tc = 0, tr = 0, trest = 0, texc = 0;
    const rows = m.els.map(i => {
      const t = stat(m.O[i] || 0, m.R.tot[i] || 0); tc += t.c; tr += t.r; trest += t.rest; texc += t.exc;
      return '<tr><td class="l">' + esc(S.p.items[i]) + '</td><td>' + t.c + '</td><td>' + t.r + '</td><td' + (t.rest ? ' class="w"' : '') + '>' + t.rest + '</td><td' + (t.exc ? ' class="e"' : '') + '>' + t.exc + '</td></tr>';
    }).join('');
    const set = new Set(m.els);
    const lst = S.q ? (m.hit.length ? m.hit : m.bons.filter(r => (r.lines || []).some(l => set.has(l.i)))) : m.bons;
    const bons = lst.map(r => '<tr><td>' + esc(r.no) + '</td><td>' + dmy(r.date) + '</td><td class="l">' + (r.lines || []).filter(l => !S.q || m.hit.length || set.has(l.i)).map(l => esc(S.p.items[l.i] || '?') + ' × ' + l.q).join(' ; ') + '</td></tr>').join('');
    const d = new Date(), p2 = n => ('0' + n).slice(-2), now = p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
    return '<!doctype html><html><head><meta charset="utf-8"><title>LIVRAISON ' + esc(S.code) + '</title><style>' +
      '@page{size:A4;margin:12mm}*{box-sizing:border-box}html,body{margin:0;padding:0}body{font-family:Arial,Helvetica,"Liberation Sans",sans-serif;color:#1b2422;font-size:10.5pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      'h1{margin:0;font-size:17pt;color:#112756;border-bottom:3px solid #112756;padding-bottom:4px}h2{margin:16px 0 6px;font-size:12pt;color:#112756}' +
      '.m{margin:6px 0 10px;font-size:10pt;color:#333}table{border-collapse:collapse;width:100%}th,td{border:.3mm solid #9fb0d3;padding:4px 6px;text-align:center}' +
      'th{background:#112756;color:#fff;font-size:9.5pt}td.l{text-align:left}tr{page-break-inside:avoid}thead{display:table-header-group}' +
      'td.w{background:#fff3d6;font-weight:700}td.e{background:#fbe3df;font-weight:700;color:#a3281c}tr.t td{background:#dfe6f5;font-weight:700}' +
      '</style></head><body><h1>RAPPORT LIVRAISON — COMMANDÉ / REÇU</h1>' +
      '<div class="m"><b>Projet :</b> ' + esc(S.code) + ' — ' + esc(S.name) + '<br><b>Date du rapport :</b> ' + now + '<br><b>Critère :</b> ' + (S.q ? 'Recherche : « ' + esc(S.q) + ' »' : 'Tous les éléments') + '</div>' +
      (rows ? '<table><thead><tr><th>Élément</th><th>Commandé</th><th>Reçu</th><th>Reste à recevoir</th><th>Excès</th></tr></thead><tbody>' + rows +
        '<tr class="t"><td class="l">TOTAL</td><td>' + tc + '</td><td>' + tr + '</td><td>' + trest + '</td><td>' + texc + '</td></tr></tbody></table>' : '<p>Aucun élément à afficher.</p>') +
      '<h2>Bons de livraison</h2>' + (bons ? '<table><thead><tr><th style="width:24%">N° bon</th><th style="width:16%">Date</th><th>Éléments reçus</th></tr></thead><tbody>' + bons + '</tbody></table>' : '<p>Aucun bon de livraison.</p>') +
      '</body></html>';
  }
  async function printReport() {
    const html = reportHTML(), name = 'LIVRAISON ' + S.code + ' ' + today();
    try {
      const res = await X.N.pdf(html, S.code || 'PROJET', name, {root: 'RAPPORTS'});
      if (res && res.url) window.open(res.url, '_blank');
      say(res && res.path ? 'Rapport enregistré : ' + res.path : 'Rapport généré.');
    } catch (e) { say('Échec du PDF : ' + (e && e.message ? e.message : e), true); }
    render(true);
  }

  /* ---------- formulaire et liste des bons ---------- */
  function bonsHTML() {
    const l = store().list.filter(r => String(r.pid) === String(S.pid)).sort((a, b) => b.ts - a.ts);
    if (!l.length) return '<p>Aucun bon de livraison enregistré.</p>';
    return '<table><tr><th>N° bon</th><th>Date</th><th>Lignes</th><th></th></tr>' + l.map(r =>
      '<tr><td>' + esc(r.no) + '</td><td>' + dmy(r.date) + '</td><td class="l">' + (r.lines || []).map(x => esc(S.p.items[x.i] || '?') + ' × ' + x.q).join(' ; ') + '</td>' +
      '<td><button data-lv="edit" data-id="' + esc(r.id) + '">Modifier</button> <button class="dan" data-lv="del" data-id="' + esc(r.id) + '">Supprimer</button></td></tr>').join('') + '</table>';
  }
  function formHTML() {
    const optI = v => '<option value="">— élément —</option>' + S.p.items.map((n, i) => '<option value="' + i + '"' + (String(v) === String(i) ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
    return '<div class="row"><div><label>N° du bon de livraison *</label><input id="lv-no" value="' + esc(S.no) + '" placeholder="ex. 2026/0153"></div>' +
      '<div><label>Date</label><input id="lv-date" type="date" value="' + esc(S.date) + '"></div></div>' +
      '<table><tr><th>Élément</th><th>Quantité reçue</th><th></th></tr>' +
      S.lines.map((l, k) => '<tr><td><select data-lv="li" data-k="' + k + '">' + optI(l.i) + '</select></td>' +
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
      '<section><h2>Éléments</h2><div class="row"><input id="lv-q" style="flex:1;min-width:220px" placeholder="Rechercher : date, N° de bon ou élément…" value="' + esc(S.q) + '">' +
      '<button class="pri" data-lv="print">Imprimer le rapport (PDF)</button></div><div id="lv-res">' + tilesHTML() + '</div></section>' +
      '<section><h2>Bons enregistrés</h2>' + bonsHTML() + '</section></main><div id="lv-md">' + (S.sel != null ? detailHTML(S.sel) : '') + '</div>';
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
    const lines = [], seen = {};
    for (const l of S.lines) {
      if (l.i === '' && !String(l.q).trim()) continue;
      if (l.i === '') { say('Choisissez l\'élément de chaque ligne.', true); return render(); }
      const q = nint(l.q);
      if (!q) { say('Quantité invalide pour « ' + S.p.items[l.i] + ' ».', true); return render(); }
      if (seen[l.i]) { say('Élément en double : « ' + S.p.items[l.i] + ' ». Regroupez les quantités.', true); return render(); }
      seen[l.i] = 1; lines.push({i: +l.i, q});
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
    const was = S.edit; S.edit = null; S.no = ''; S.date = today(); S.lines = blank(); S.q = '';
    say(was ? 'Bon modifié.' : 'Bon N° ' + no + ' enregistré.'); render();
  }
  function onClick(e) {
    const el = e.target.closest('[data-lv]'); if (!el) return;
    const a = el.dataset.lv;
    if (a === 'keep') return;
    if (a === 'close') { root().hidden = true; document.body.style.overflow = ''; return; }
    if (a === 'closeD') { if (el !== e.target && el.classList.contains('mdl') && e.target.closest('.box')) return; S.sel = null; const md = document.getElementById('lv-md'); if (md) md.innerHTML = ''; return; }
    if (a === 'open') { S.sel = +el.dataset.i; const md = document.getElementById('lv-md'); if (md) md.innerHTML = detailHTML(S.sel); return; }
    readForm();
    if (a === 'add') { S.lines.push({i: '', q: ''}); render(); }
    else if (a === 'rm') { S.lines.splice(+el.dataset.k, 1); if (!S.lines.length) S.lines = blank(); render(); }
    else if (a === 'print') printReport();
    else if (a === 'save') save();
    else if (a === 'cancel') { S.edit = null; S.no = ''; S.date = today(); S.lines = blank(); say(''); render(); }
    else if (a === 'edit') {
      const r = store().list.find(x => x.id === el.dataset.id); if (!r) return;
      S.edit = r.id; S.no = r.no; S.date = r.date; S.lines = (r.lines || []).map(l => ({i: String(l.i), q: String(l.q)})); say(''); render(); root().scrollTop = 0;
    } else if (a === 'del') {
      const r = store().list.find(x => x.id === el.dataset.id); if (!r) return;
      if (!confirm('Supprimer le bon N° ' + r.no + ' ?')) return;
      const st = store(); st.list = st.list.filter(x => x.id !== r.id); X.N.set('livraisons', st);
      if (S.edit === r.id) { S.edit = null; S.no = ''; S.lines = blank(); }
      say('Bon supprimé.'); render();
    }
  }
  function onInput(e) {
    const el = e.target;
    if (el.id === 'lv-q') { S.q = el.value; const r = document.getElementById('lv-res'); if (r) r.innerHTML = tilesHTML(); }
  }
  function onChange(e) {
    const el = e.target, a = el.dataset && el.dataset.lv; if (!a) return;
    const l = S.lines[+el.dataset.k]; if (!l) return;
    readForm();
    if (a === 'li') l.i = el.value; else if (a === 'lq') l.q = el.value;
  }

  window.lvOpen = async function (pid, code, name) {
    css();
    const p = (await X.projects()).find(x => String(x.id) === String(pid));
    if (!p) { alert('Projet introuvable'); return; }
    Object.assign(S, {pid: String(pid), code: code || p.code, name: name || p.name, p, q: '', sel: null, edit: null, no: '', date: today(), lines: blank(), msg: '', bad: false});
    let r = root();
    if (!r) {
      r = document.createElement('div'); r.id = 'lv-root'; document.body.appendChild(r);
      r.addEventListener('click', onClick); r.addEventListener('input', onInput); r.addEventListener('change', onChange);
    }
    r.hidden = false; document.body.style.overflow = 'hidden';
    render(); r.scrollTop = 0;
  };
})();

/* TEKYA – FACTURATION (module injecté) : interface de facturation.
   Le calcul est celui de Facturation.gs (intégré à tekya.html, fonctions fx_api_*), données dans la même base (fact).
   PDF des situations : Documents\TEKYA\FACTURES\<CODE>\ ; rapport : Documents\TEKYA\FACTURES\RAPPORTS\ */
(function () {
  'use strict';
  if (window.fxOpen) return;
  const X = window.tekyaX || null;
  const N = X ? X.N : null;
  const PH = ['Pose', 'Vitrage', 'Réglage', 'Réception'];
  const PHT = ['Montaj', 'Cam', 'Ayar', 'Teslim'];
  const EXL = {avance: 'Avance (remboursement)', assurance: 'Assurance', restauration: 'Restauration', penalite: 'Pénalité de retard', penaliteSec: 'Pénalité sécurité', magasin: 'Magasin'};
  const EXK = Object.keys(EXL);

  /* ---------- utilitaires ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[\s ]/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const fmt = (n, d) => { d = d == null ? 2 : d; return (Number(n) || 0).toLocaleString('fr-FR', {minimumFractionDigits: d, maximumFractionDigits: d}).replace(/ | /g, ' '); };
  const money = n => fmt(n, 2);
  const qtyTxt = n => (Math.round(n * 100) % 100 === 0 ? fmt(n, 0) : fmt(n, 2));
  const dmy = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s || ''); };
  const n2 = n => ('0' + Number(n)).slice(-2);
  const call = (fn, ...a) => new Promise((res, rej) => {
    google.script.run.withSuccessHandler(res).withFailureHandler(e => rej(e instanceof Error ? e : new Error(String(e && e.message ? e.message : e))))[fn]('', ...a);
  });
  const pdfStore = () => (N && N.get('fx-pdf')) || {};
  const pdfRemember = (code, n, r) => { if (!N || !r || !r.path) return; const o = pdfStore(); (o[code] = o[code] || {})[n] = {path: r.path, url: r.url}; N.set('fx-pdf', o); };

  /* ---------- styles ---------- */
  const st = document.createElement('style');
  st.textContent = "#fx-root{--bg:#10161c;--card:#18212a;--line:#2a3743;--tx:#e8eef3;--mut:#8fa1b0;--acc:#2fb8a4;--warn:#e0a23a;--bad:#e5645a}#fx-root *{box-sizing:border-box}#fx-root{margin:0;position:fixed;inset:0;z-index:99999;overflow:auto;direction:ltr;text-align:left;background:var(--bg);color:var(--tx);font:17px/1.5 \"Segoe UI\",Tahoma,Arial,sans-serif}#fx-root header{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:12px 16px;border-bottom:1px solid var(--line);background:var(--card);position:sticky;top:0;z-index:5}#fx-root header h1{font-size:19px;margin:0 0 0 auto;color:var(--acc)}#fx-root main{max-width:1250px;margin:0 auto;padding:14px}#fx-root.busy main{pointer-events:none;opacity:.6}#fx-root section{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px;margin-bottom:14px}#fx-root h2{font-size:19px;margin:0 0 10px;color:var(--acc)}#fx-root label{display:block;font-size:14px;color:var(--mut);margin-bottom:3px}#fx-root input,#fx-root select,#fx-root textarea,#fx-root button{font:inherit;color:var(--tx);background:#0d1318;border:1px solid var(--line);border-radius:7px;padding:7px 9px}#fx-root input[type=number]{direction:ltr;text-align:right}#fx-root input[type=checkbox]{width:18px;height:18px;padding:0}#fx-root button{cursor:pointer;background:#1d2a34}#fx-root button.pri{background:var(--acc);color:#07201c;border-color:var(--acc);font-weight:600}#fx-root button.bad{border-color:var(--bad);color:var(--bad)}#fx-root button:disabled{opacity:.5;cursor:default}#fx-root .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}#fx-root .grid input:not([type=checkbox]),#fx-root .grid textarea,#fx-root .grid select{width:100%}#fx-root .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}#fx-root .wrap{overflow:auto}#fx-root table{border-collapse:collapse;width:100%;font-size:15px}#fx-root th,#fx-root td{border:1px solid var(--line);padding:5px 7px;text-align:center;white-space:nowrap}#fx-root th{background:#1d2a34;color:var(--mut);font-weight:600}#fx-root td.l{text-align:left}#fx-root td.n{direction:ltr}#fx-root td input:not([type=checkbox]){width:110px;padding:5px 7px}#fx-root .warn{background:#2a2312;border:1px solid var(--warn);color:var(--warn);border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:15px}#fx-root .err{background:#2a1513;border:1px solid var(--bad);color:var(--bad);border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:15px}#fx-root .warn div,#fx-root .err div{margin:2px 0}#fx-root .pill{display:inline-block;padding:2px 9px;border-radius:99px;border:1px solid var(--line);color:var(--mut);font-size:14px}#fx-root .ok{color:var(--acc)}#fx-root .bd{color:var(--bad)}#fx-root .hint{color:var(--mut);font-size:15px;margin-bottom:8px}#fx-root .info{display:flex;flex-wrap:wrap;gap:16px;color:var(--mut);font-size:15px;margin-top:10px}#fx_msg{color:var(--mut);font-size:15px}#fx_invoice{background:#fff;color:#111;border-radius:6px;padding:22px;direction:ltr;font-family:Arial,Helvetica,sans-serif;font-size:14.5px;line-height:1.4}#fx_invoice table{font-size:14px;margin-bottom:10px}#fx_invoice th{background:#e9eef2;color:#111}#fx_invoice th,#fx_invoice td{border:1px solid #999}#fx_invoice .hd{display:flex;justify-content:space-between;gap:20px;margin-bottom:12px}#fx_invoice .hd div{white-space:pre-wrap;flex:1}#fx_invoice h3{text-align:center;margin:10px 0;font-size:16px}#fx_invoice .tot td{font-weight:bold}#fx_invoice .page{margin-bottom:26px}#fx_invoice .ttl{text-align:center;font-weight:bold;font-size:16px;border:1px solid #111;padding:5px;margin-bottom:8px}#fx_invoice .hd2{display:flex;gap:16px;margin-bottom:8px}#fx_invoice .hd2>div{flex:1;white-space:pre-wrap}#fx_invoice .big{font-weight:bold;font-size:17px;margin-bottom:6px}#fx_invoice .sec th{background:#d7dee4;text-align:left}#fx_invoice .sig td{height:70px;vertical-align:top;font-weight:bold;text-align:center;width:33%}#fx_invoice .r{text-align:right}#fx_invoice thead{display:table-header-group}#fx_invoice tr{page-break-inside:avoid}#fx_invoice .sm table{font-size:12px}#fx_invoice .sm th,#fx_invoice .sm td{padding:3px 4px}#fx_invoice .rep h4{margin:12px 0 3px;font-size:13px}#fx_invoice .rep p{margin:2px 0}#fx-root .draft{color:#c0392b;font-weight:bold;text-align:center}" + `
#fx-root .sp{flex:1}
#fx-root .fxh{color:var(--mut);font-size:15px;margin-bottom:8px}
#fx-root th:first-child,#fx-root td:first-child{position:static;background:inherit;text-align:center;font-weight:inherit}
#fx-root th:first-child{background:#1d2a34}
#fx_invoice th:first-child{background:#e9eef2}
#fx-root .ex td{background:#121b22}
#fx-root .ex table th,#fx-root .ex table td{font-size:13px;padding:3px 5px}
#fx-root .tag{font-size:13px;color:var(--mut)}
#fx-root tr.cur td{background:#14302b}
#fx-root .mini{padding:3px 8px;font-size:14px}
#fx-root textarea{width:100%;min-height:64px}
#fx-root .big2{font-size:20px;font-weight:700;color:var(--acc)}
#fx_invoice .co{font-weight:normal;font-size:12px;margin-top:4px}
`;
  document.head.appendChild(st);

  /* ---------- état ---------- */
  let F = null, root = null, timer = null;

  function close() { if (root) root.remove(); root = null; F = null; document.body.style.overflow = ''; }
  function busy(on) { if (root) root.classList.toggle('busy', !!on); }
  function msg(t, cls) { const m = root && root.querySelector('#fx_msg'); if (m) { m.textContent = t || ''; m.className = cls || ''; } }

  function shell(title) {
    close();
    root = document.createElement('div');
    root.id = 'fx-root';
    root.innerHTML = `<header><button type="button" data-fx="close">✕ Fermer</button><span id="fx_msg"></span><h1>${esc(title)}</h1></header><main></main>`;
    document.body.appendChild(root);
    document.body.style.overflow = 'hidden';
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onInput);
    return root.querySelector('main');
  }

  /* ---------- ouverture d'un projet ---------- */
  window.fxOpen = async function (code, name) {
    const main = shell('Facturation · ' + code);
    main.innerHTML = '<section>Chargement…</section>';
    try {
      const o = await call('fx_api_open', code);
      F = {code, name, cfg: o.cfg, sits: o.sits || [], st: null, calc: null, open: {}, view: null};
      await recalc();
    } catch (e) { main.innerHTML = `<section><div class="err">${esc(e.message)}</div></section>`; }
  };

  async function recalc() {
    if (!F) return;
    busy(true);
    try {
      readForm();
      const v = await call('fx_api_calc', F.code, F.cfg, F.st);
      F.calc = v; F.st = v.st;
      render();
    } catch (e) { msg(e.message, 'bd'); }
    finally { busy(false); }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(recalc, 450); };

  /* ---------- lecture du formulaire vers F.cfg / F.st ---------- */
  function readForm() {
    if (!root || !F || !F.calc) return;
    const c = F.cfg, s = F.st;
    root.querySelectorAll('[data-c]').forEach(el => {
      const k = el.dataset.c;
      if (k.startsWith('pct')) c.pct[+k.slice(3)] = el.value;
      else c[k] = el.value;
    });
    root.querySelectorAll('[data-ref]').forEach(el => { c.ref[el.dataset.ref] = el.value; });
    root.querySelectorAll('[data-fix]').forEach(el => { c.fixed[el.dataset.fix] = el.value; });
    c.logs = {};
    root.querySelectorAll('[data-logs]').forEach(el => { if (num(el.value) > 0 && String(el.value).trim() !== '') c.logs[el.dataset.logs] = num(el.value); });
    if (!s) return;   /* nouvelle situation : état recalculé par le serveur */
    root.querySelectorAll('[data-s]').forEach(el => {
      const k = el.dataset.s;
      if (k === 'date') s.date = el.value; else if (k === 'supp') s.supp = el.value; else if (k === 'recover') s.recover = el.checked ? 1 : 0;
    });
    root.querySelectorAll('[data-ex]').forEach(el => { s.ex[el.dataset.ex] = el.value; });
    root.querySelectorAll('[data-ph]').forEach(el => { const [b, k] = el.dataset.ph.split(':').map(Number); s.blocks[b].ph[k] = el.checked ? 1 : 0; });
    root.querySelectorAll('[data-off]').forEach(el => { const [b, k, i] = el.dataset.off.split(':').map(Number); s.blocks[b].off[k][i] = el.checked ? 0 : 1; });
  }

  /* ---------- rendu ---------- */
  function render() {
    const v = F.calc, c = F.cfg, s = F.st, main = root.querySelector('main');
    const y = root.scrollTop;
    const inp = (k, val, lbl, type) => `<div><label>${lbl}</label><input ${type === 'n' ? 'type="number" step="any"' : ''} data-c="${k}" value="${esc(val)}"></div>`;
    const h = [];

    /* messages */
    if (v.errors.length) h.push('<div class="err">' + v.errors.map(e => '<div>⛔ ' + esc(e) + '</div>').join('') + '</div>');
    if (v.warnings.length) h.push('<div class="warn">' + Array.from(new Set(v.warnings)).slice(0, 15).map(e => '<div>⚠ ' + esc(e) + '</div>').join('') + '</div>');

    /* réglages */
    h.push(`<section><h2>Réglages du projet — ${esc(F.name || '')} (${esc(F.code)})</h2><div class="grid">
      ${inp('nb', c.nb, 'Nombre de logements', 'n')}${inp('prix', c.prix, 'Valeur d\'un logement TTC (DA)', 'n')}
      ${inp('tva', c.tva, 'TVA %', 'n')}${inp('ret', c.ret, 'Retenue de garantie %', 'n')}
      ${PH.map((p, k) => inp('pct' + k, c.pct[k], p + ' %', 'n')).join('')}
      ${inp('logItem', c.logItem, 'Élément de référence logements', '')}${inp('logDiv', c.logDiv, 'Nombre par logement', 'n')}
    </div><div class="grid" style="margin-top:10px">
      <div style="grid-column:1/-1"><label>Titre</label><input data-c="titre" value="${esc(c.titre)}" style="width:100%"></div>
      <div><label>Émetteur (sous-traitant)</label><textarea data-c="emetteur">${esc(c.emetteur)}</textarea></div>
      <div><label>Client</label><textarea data-c="client">${esc(c.client)}</textarea></div>
      <div><label>Signature (Le Sous-traitant)</label><textarea data-c="sig">${esc(c.sig == null ? '' : c.sig)}</textarea></div>
    </div>
    <div class="info"><span>Valeur TTC : <b class="ok">${money(v.value.ttc)}</b></span><span>Valeur HT : <b>${money(v.value.ht)}</b></span>
      <span>Somme des éléments HT : <b>${money(v.value.sumHT)}</b></span><span>Pose restante à répartir : <b>${fmt(v.value.restPose, 4)} %</b></span>
      <span>PROPOSER : ${esc(v.source)} · REALISER : ${esc(v.srcReal)}</span></div>
    <div class="wrap" style="margin-top:10px"><table><thead><tr><th>Élément</th><th>Membres</th><th>Dim.</th><th>Qté PROPOSER</th><th>Prix de référence</th><th>Part fixe Pose %</th>
      <th>Part %</th><th>Poids %</th><th>Prix pièce HT</th><th>Prix pièce TTC</th><th>Valeur HT</th></tr></thead><tbody>
      ${v.groups.map(g => `<tr><td class="l"><b>${esc(g.short)}</b></td><td class="l">${esc(g.members.join(' + '))}</td><td>${esc(g.dim || '')}</td><td>${qtyTxt(g.qtot)}</td>
        <td><input type="number" step="any" data-ref="${esc(g.key)}" value="${esc(g.ref)}"></td><td><input type="number" step="any" data-fix="${esc(g.key)}" value="${esc(g.fixed)}"></td>
        <td>${fmt(g.part, 4)}</td><td>${fmt(g.w, 4)}</td><td class="n">${money(g.priceHT)}</td><td class="n">${money(g.priceTTC)}</td><td class="n">${money(g.valHT)}</td></tr>`).join('')}
      </tbody></table></div>
    <div class="row"><button type="button" data-fx="savecfg">Enregistrer les réglages</button><span class="tag">Les réglages sont aussi enregistrés avec chaque situation.</span></div></section>`);

    /* situation */
    const prevTxt = v.prevN ? 'précédente : N° ' + n2(v.prevN) : 'première situation';
    h.push(`<section><h2>Situation N° ${n2(v.nextN)} <span class="pill">${prevTxt}</span></h2>
    <div class="fxh">Cochez les phases à facturer pour chaque bloc. « Exclusions » permet de retirer certains éléments d'une phase pour un bloc.</div>
    <div class="grid"><div><label>Date</label><input type="date" data-s="date" value="${esc(s.date)}"></div>
      <div><label>Travaux supplémentaires / ajustement (cumul HT)</label><input type="number" step="any" data-s="supp" value="${esc(s.supp)}"></div>
      ${EXK.map(k => `<div><label>${EXL[k]} (cette situation)</label><input type="number" step="any" data-ex="${k}" value="${esc(s.ex[k])}"></div>`).join('')}
      <div><label>&nbsp;</label><label style="display:flex;gap:6px;align-items:center;color:var(--tx)"><input type="checkbox" data-s="recover" ${s.recover ? 'checked' : ''}> Récupérer la retenue de garantie</label></div>
    </div>
    <div class="wrap" style="margin-top:10px"><table><thead><tr><th>Bloc</th><th>Logements</th>
      ${PH.map((p, k) => `<th>${p}<br><span class="tag">${fmt(c.pct[k], 0)} %</span><br><input type="checkbox" data-allph="${k}" title="Tous les blocs"></th>`).join('')}
      <th>% facturé</th><th>Montant cumulé HT</th><th></th></tr></thead><tbody>
      ${v.blocks.map((bk, b) => {
        const exc = bk.off.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0);
        let r = `<tr class="${F.open[b] ? 'cur' : ''}"><td><b>${bk.n}</b>${bk.has ? '' : ' <span class="tag">(vide)</span>'}</td>
          <td><input type="number" step="any" data-logs="${bk.n}" value="${c.logs && c.logs[String(bk.n)] ? esc(c.logs[String(bk.n)]) : ''}" placeholder="${fmt(bk.logsAuto, 0)}" style="width:80px"></td>
          ${PH.map((_, k) => `<td><input type="checkbox" data-ph="${b}:${k}" ${bk.ph[k] ? 'checked' : ''}></td>`).join('')}
          <td>${fmt(bk.pct, 0)} %</td><td class="n">${money(bk.amt)}</td>
          <td><button type="button" class="mini" data-fx="exc" data-b="${b}">Exclusions${exc ? ' (' + exc + ')' : ''}</button></td></tr>`;
        if (F.open[b]) {
          r += `<tr class="ex"><td colspan="${PH.length + 5}"><div class="wrap"><table><thead><tr><th>Phase</th>${v.items.map(it => `<th>${esc(it.short)}<br><span class="tag">R ${qtyTxt(bk.real[v.items.indexOf(it)] || 0)} / P ${qtyTxt(bk.prop[v.items.indexOf(it)] || 0)}</span></th>`).join('')}</tr></thead><tbody>
            ${PH.map((p, k) => `<tr><td class="l">${p}</td>${v.items.map((_, i) => `<td><input type="checkbox" data-off="${b}:${k}:${i}" ${bk.off[k][i] ? '' : 'checked'}></td>`).join('')}</tr>`).join('')}
            </tbody></table></div><div class="tag">Case cochée = facturée · décochée = exclue pour ce bloc.</div></td></tr>`;
        }
        return r;
      }).join('')}
      </tbody></table></div>
    <div class="info"><span>Production cumulée HT : <b>${money(v.totals.cum)}</b></span><span>Précédent : <b>${money(v.totals.prevCum)}</b></span>
      <span>Cette situation HT : <b class="${v.totals.act < 0 ? 'bd' : 'ok'}">${money(v.totals.act)}</b></span><span>Net à payer : <b class="big2">${money(v.totals.net)}</b></span></div>
    <div class="row"><button type="button" class="pri" data-fx="save" ${v.errors.length ? 'disabled' : ''}>Enregistrer la situation N° ${n2(v.nextN)} + PDF</button>
      <button type="button" data-fx="draftpdf">Aperçu PDF (brouillon)</button></div></section>`);

    /* situations enregistrées */
    h.push(`<section><h2>Situations enregistrées</h2>${F.sits.length ? `<div class="wrap"><table><thead><tr><th>N°</th><th>Date</th><th>Situation HT</th><th>Net à payer</th><th></th></tr></thead><tbody>
      ${F.sits.map((x, j) => `<tr class="${F.view === x.id ? 'cur' : ''}"><td><b>${n2(x.n)}</b></td><td>${dmy(x.date)}</td><td class="n">${money(x.act)}</td><td class="n">${money(x.net)}</td>
        <td><button type="button" class="mini" data-fx="view" data-id="${esc(x.id)}">Voir</button> <button type="button" class="mini" data-fx="pdf" data-id="${esc(x.id)}">PDF</button>
        ${j === F.sits.length - 1 ? ` <button type="button" class="mini bad" data-fx="dellast">Supprimer</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="fxh">Aucune situation pour ce projet.</div>'}</section>`);

    /* aperçu de la facture */
    h.push(`<section><h2>${F.viewInv ? 'Situation N° ' + n2(F.viewInv.n) + ' (enregistrée)' : 'Aperçu de la situation N° ' + n2(v.nextN) + ' (non enregistrée)'}</h2>
      ${F.viewInv ? '<div class="row" style="margin:0 0 10px"><button type="button" data-fx="unview">Revenir à l\'aperçu en cours</button></div>' : ''}
      ${frame(pdfDoc(invHTML(F.viewInv || v.inv, !F.viewInv, gw()), PDF_CSS + SCREEN_CSS, ''))}</section>`);

    main.innerHTML = h.join('');
    fitFrames();
    root.scrollTop = y;
    msg('');
  }

  /* ---------- montant en lettres (français) ---------- */
  const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
  const T = {2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante'};
  function w100(n, end) {
    if (n < 20) return U[n];
    const t = Math.floor(n / 10), u = n % 10;
    if (t <= 6) return T[t] + (u === 0 ? '' : u === 1 ? ' et un' : '-' + U[u]);
    if (t === 7) return 'soixante' + (u === 1 ? ' et onze' : '-' + U[10 + u]);
    if (t === 8) return u === 0 ? 'quatre-vingt' + (end ? 's' : '') : 'quatre-vingt-' + U[u];
    return 'quatre-vingt-' + U[10 + u];
  }
  function w1000(n, end) {
    const h = Math.floor(n / 100), r = n % 100;
    if (!h) return w100(r, end);
    return (h === 1 ? 'cent' : U[h] + ' cent' + (!r && end ? 's' : '')) + (r ? ' ' + w100(r, end) : '');
  }
  function words(n) {
    n = Math.floor(Math.abs(n));
    if (!n) return 'zéro';
    const md = Math.floor(n / 1e9), mi = Math.floor(n / 1e6) % 1000, th = Math.floor(n / 1000) % 1000, r = n % 1000, out = [];
    if (md) out.push(w1000(md, true) + ' milliard' + (md > 1 ? 's' : ''));
    if (mi) out.push(w1000(mi, true) + ' million' + (mi > 1 ? 's' : ''));
    if (th) out.push(th === 1 ? 'mille' : w1000(th, false) + ' mille');
    if (r) out.push(w1000(r, true));
    return out.join(' ');
  }
  function dinars(v) {
    const neg = v < 0, c = Math.round(Math.abs(v) * 100), d = Math.floor(c / 100), ct = c % 100;
    const s = (neg ? 'moins ' : '') + words(d) + ' dinars algériens' + (ct ? ' et ' + words(ct) + ' centimes' : '');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* ---------- facture : mêmes pages que l'ancien PDF ---------- */
  const DEF_SIG = 'SARL TEKYA ALUMINIUM PVC\nResponsable : AHMET AKOL';
  const lines1 = s => String(s || '').split(/\r?\n/);
  const firstLine = s => lines1(s)[0] || '';
  const restLines = s => lines1(s).slice(1).join('\n');
  /* liste de blocs « 1, 2, 4 à 6, 55 et 56 » */
  function blocList(a) {
    a = Array.from(new Set(a.map(Number))).sort((x, y) => x - y);
    const g = [];
    a.forEach(n => { const l = g[g.length - 1]; if (l && n === l[1] + 1) l[1] = n; else g.push([n, n]); });
    const p = g.reduce((o, [x, y]) => { if (y - x >= 2) o.push(x + ' à ' + y); else { o.push(String(x)); if (y !== x) o.push(String(y)); } return o; }, []);
    return p.length < 2 ? p.join('') : p.slice(0, -1).join(', ') + ' et ' + p[p.length - 1];
  }
  function invHTML(inv, draft, groupsW) {
    const t = inv.t, P = [], code = inv.code, nm = inv.name, dte = dmy(inv.date), N1 = inv.n;
    const sig = inv.sig == null ? DEF_SIG : inv.sig;
    const pctPh = inv.pct || [70, 15, 10, 5];
    const DR = draft ? '<div class="draft">BROUILLON — situation non enregistrée</div>' : '';
    const head = `${DR}<div class="hb"><div class="ht">${esc(inv.titre)}</div><div class="he">${esc(inv.emetteur)}</div></div>`;
    const client = `<div class="cl"><b>DOIT AU :</b> ${esc(firstLine(inv.client))}${restLines(inv.client) ? '<br>' + esc(restLines(inv.client)).replace(/\n/g, '<br>') : ''}</div>`;

    /* 1. récapitulatif */
    const row = (l, a, b, c, cls) => `<tr${cls ? ' class="' + cls + '"' : ''}><td class="l">${l}</td><td class="r">${money(a)}</td><td class="r">${money(b)}</td><td class="r">${money(c)}</td></tr>`;
    const ex = k => [t.exCum ? t.exCum[k] || 0 : 0, t.exPrev ? t.exPrev[k] || 0 : 0, t.exAct ? t.exAct[k] || 0 : 0];
    const EXP = [['avance', 'AVANCE'], ['assurance', 'ASSURANCE'], ['restauration', 'RESTAURATION'], ['penalite', 'PÉNALITÉ'], ['penaliteSec', 'PÉNALITÉ SÉCURITÉ'], ['magasin', 'FOURNITURE MAGASIN']];
    let rc = t.retCum, rp = t.retPrev, ra = t.retAct;
    EXP.forEach(([k]) => { const v = ex(k); rc += v[0]; rp += v[1]; ra += v[2]; });
    P.push(`<div class="page">${head}<div class="st">SITUATION DES TRAVAUX N° ${N1}</div>
      <div class="pj"><b>PROJET :</b> ${esc(code)} — ${esc(nm)}</div>${client}
      <table><thead><tr><th class="l">ARRETEE AU ${dte}</th><th>CUMULATIF</th><th>CUMULATIF PRECEDENT</th><th>SITUATION ACTUELLE</th></tr></thead><tbody>
      ${row('Production HT', t.cum, t.prevCum, t.act)}
      ${row('Travaux supplémentaires', t.suppCum, t.suppCum - t.suppAct, t.suppAct)}
      ${row('<b>Montant HT</b>', t.baseCum, t.basePrev, t.base, 'tot')}
      ${row('TVA ' + fmt(t.tvaPct, 2) + ' %', t.tvaCum, t.tvaPrev, t.tva)}
      ${row('<b>Montant TTC</b>', t.ttcCum, t.ttcPrev, t.ttc, 'tot')}
      <tr class="sec"><td class="l" colspan="4"><b>RETENUS</b></td></tr>
      ${row('RETENUE DE GARANTIE ' + fmt(t.retPct, 2) + ' % (sur TTC)', t.retCum, t.retPrev, t.retAct)}
      ${EXP.map(([k, l]) => { const v = ex(k); return row(l, v[0], v[1], v[2]); }).join('')}
      ${row('<b>Retenus TOTAL</b>', rc, rp, ra, 'tot')}
      ${t.recover ? `<tr><td class="l">RETENUE DE GARANTIE RÉCUPÉRÉE</td><td></td><td></td><td class="r">${money(t.retCum)}</td></tr>` : ''}
      <tr class="tot"><td class="nb"></td><td class="nb"></td><td class="r">MONTANT NET T.T.C</td><td class="r">${money(t.net)}</td></tr></tbody></table>
      <div class="wd">Le montant net à payer par la présente situation à la somme de :<br><b>${dinars(t.net)}</b></div>
      <table class="sg"><tr><td><b>Le Sous-traitant</b><br>${esc(sig).replace(/\n/g, '<br>')}</td></tr></table></div>`);

    /* 2. attachement */
    const L = inv.lines || [];
    const blocTxt = l => (l.blArr ? l.blArr.join(', ') : l.blocs);
    let tot = 0; L.forEach(l => { tot += l.amt; });
    const head2 = `${head}<div class="st">SITUATION DES TRAVAUX N° ${N1}</div><div class="pj"><b>ARRETEE LE :</b> ${dte}<br><b>PROJET :</b> ${esc(nm)}</div>${client}`;
    P.push(`<div class="page">${head2}
      <table><thead><tr><th>Code<br>article</th><th>Désignation</th><th>DIMENSION</th><th>BLOC</th><th>QUANTITE</th><th>P%</th><th>PRIX</th><th>MONTANT</th></tr></thead><tbody>
      ${L.map(l => `<tr><td>${esc(l.code)}</td><td class="l">${esc(l.desig)}${l.phase && l.phase !== 'Pose' ? ' — ' + esc(l.phase).toUpperCase() : ''}</td><td>${esc(l.dim || '')}</td><td>${esc(blocTxt(l))}</td>
        <td class="r">${qtyTxt(l.qty)}</td><td>${fmt(l.pct, 0)}</td><td class="r">${money(l.price)}</td><td class="r">${money(l.amt)}</td></tr>`).join('') || '<tr><td colspan="8">Aucune variation depuis la situation précédente</td></tr>'}
      <tr class="tot"><td colspan="7" class="r">TOTAL</td><td class="r">${money(tot)}</td></tr></tbody></table>
      <div class="wd">Le montant total de la présente attachement :<br><b>${dinars(tot)}</b></div></div>`);

    /* 3. facture REAL (par nombre de logements) */
    const wOf = l => (l.w != null ? l.w : (groupsW && groupsW[l.code]) || 0);
    P.push(`<div class="page"><div class="st">FACTURE REAL — SITUATION DES TRAVAUX N° ${N1}</div>
      <div class="pj"><b>${esc(firstLine(inv.emetteur))}</b><br><b>DOIT AU :</b> ${esc(lines1(inv.client).slice(0, 2).join(' — '))}<br>
      <b>PROJET :</b> ${esc(nm)} | Valeur d'un logement : ${money(inv.prixHT)} DA (HT)<br><b>ARRETEE LE</b> ${dte} <b>N°</b> ${N1}</div>
      <table><thead><tr><th>Code<br>article</th><th>Désignation</th><th>DIMENSION</th><th>BLOC</th><th>NB<br>LOGEMENTS</th><th>PRIX /<br>LOGEMENT</th><th>P%</th><th>MONTANT</th></tr></thead><tbody>
      ${L.map(l => { const pp = wOf(l) * l.pct / 100, nl = pp > 0 && inv.prixHT > 0 ? l.amt / (inv.prixHT * pp / 100) : 0;
        return `<tr><td>${esc(l.code)}</td><td class="l">${esc(l.desig)}${l.phase && l.phase !== 'Pose' ? ' — ' + esc(l.phase).toUpperCase() : ''}</td><td>${esc(l.dim || '')}</td><td>${esc(blocTxt(l))}</td>
        <td class="r">${fmt(nl, 2)}</td><td class="r">${money(inv.prixHT)}</td><td class="r">${fmt(pp, 2)}</td><td class="r">${money(l.amt)}</td></tr>`; }).join('')}
      <tr class="tot"><td colspan="7" class="r">TOTAL</td><td class="r">${money(tot)}</td></tr></tbody></table>
      <div class="wd">Le montant total de la présente facture :<br><b>${dinars(tot)}</b></div></div>`);

    /* 4. avancement par bloc (en logements) */
    const B = inv.bls || [];
    if (B.length) {
      let sp = 0, sm = 0, sc = 0;
      const pc = (v, lg) => (lg > 0 && inv.prixHT > 0 ? v / (lg * inv.prixHT) * 100 : 0);
      const rows = B.map(x => {
        const qp = x.logs * pc(x.prev, x.logs) / 100, qc = x.logs * pc(x.cum, x.logs) / 100, qm = qc - qp;
        sp += qp; sm += qm; sc += qc;
        return `<tr><td>${x.n}</td><td class="r">${fmt(x.logs, 2)}</td><td class="r">${fmt(pc(x.prev, x.logs), 2)}%</td><td class="r">${fmt(qp, 2)}</td>
          <td class="r">${fmt(pc(x.cum - x.prev, x.logs), 2)}%</td><td class="r">${fmt(qm, 2)}</td><td class="r">${fmt(pc(x.cum, x.logs), 2)}%</td><td class="r">${fmt(qc, 2)}</td></tr>`;
      }).join('');
      const nbT = inv.nb || 0, pt = v => (nbT > 0 ? v / nbT * 100 : 0);
      P.push(`<div class="page"><div class="pj"><b style="font-size:13px">${esc(nm)}</b><br><b>${esc(firstLine(inv.emetteur))}</b></div><div class="st" style="text-align:center">${esc(inv.titre)}</div>
        <table><thead><tr><th rowspan="2">BLOC</th><th rowspan="2">N°/LOG</th><th colspan="2">PRECEDENT</th><th colspan="2">MENSUEL</th><th colspan="2">CUMULE</th></tr>
        <tr><th>%</th><th>QUANTITE</th><th>%</th><th>QUANTITE</th><th>%</th><th>QUANTITE</th></tr></thead><tbody>${rows}
        <tr class="tot"><td colspan="2" class="r">S/TOTAL</td><td class="r">${fmt(pt(sp), 2)}%</td><td class="r">${fmt(sp, 2)}</td><td class="r">${fmt(pt(sm), 2)}%</td><td class="r">${fmt(sm, 2)}</td><td class="r">${fmt(pt(sc), 2)}%</td><td class="r">${fmt(sc, 2)}</td></tr></tbody></table></div>`);
    }

    /* 5. rapport des travaux réalisés */
    const D = inv.det || [];
    if (D.length) {
      const allB = []; D.forEach(d => d.bq.forEach(x => allB.push(x.n)));
      const ub = Array.from(new Set(allB));
      const h = [`<div class="page"><div class="st" style="text-align:center">RAPPORT DES TRAVAUX RÉALISÉS — SITUATION N° ${N1}</div>
        <div class="pj" style="text-align:center"><b>${esc(firstLine(inv.emetteur))}</b><br><b>PROJET :</b> ${esc(code)} — ${esc(nm)}<br>ARRETEE AU ${dte}</div><div class="rep">
        <p>Au cours de la présente situation (N° ${N1}, arrêtée au ${dte}), les travaux réalisés par ${esc(firstLine(inv.emetteur))} sur le projet ${esc(nm)} ont porté sur ${D.length} type${D.length > 1 ? 's' : ''} d'élément et sur ${ub.length} bloc${ub.length > 1 ? 's' : ''} (bloc${ub.length > 1 ? 's' : ''} ${blocList(ub)}).</p>`];
      D.forEach(d => {
        const units = d.bq.reduce((a, x) => a + (Number(x.q) || 0), 0);
        const ph = d.ph.map(x => x.toLowerCase());
        const phTxt = ph.length < 2 ? ph[0] : ph.slice(0, -1).join(', ') + ' et ' + ph[ph.length - 1];
        const bl = d.bq.map(x => x.n);
        let det;
        const qs = Array.from(new Set(d.bq.map(x => x.q)));
        if (qs.length === 1) det = `La quantité est de ${qtyTxt(qs[0])} unité${qs[0] > 1 ? 's' : ''} par bloc.`;
        else {
          const byQ = []; d.bq.forEach(x => { let g = byQ.find(y => y.q === x.q); if (!g) byQ.push(g = {q: x.q, b: []}); g.b.push(x.n); });
          det = 'Détail des quantités par bloc : ' + byQ.map(g => `${qtyTxt(g.q)} unité${g.q > 1 ? 's' : ''} dans ${g.b.length > 1 ? 'les blocs' : 'le bloc'} ${blocList(g.b)}`).join(' ; ') + '.';
        }
        h.push(`<h4>${esc(d.code)} — ${esc(d.desig)}${d.dim ? ' (' + esc(d.dim) + ')' : ''}</h4>
          <p>Les phases de ${esc(phTxt)} ont été réalisées dans ${bl.length > 1 ? 'les blocs' : 'le bloc'} ${blocList(bl)}, soit ${qtyTxt(units)} unité${units > 1 ? 's' : ''} pour un montant de ${money(d.amt)} DA.</p><p>${det}</p>`);
      });
      h.push(`<p style="margin-top:10px">Le montant total des travaux de cette situation s'élève à <b>${money(tot)} DA</b>.</p></div></div>`);
      P.push(h.join(''));
    }

    /* 6. archive des opérations facturées */
    const O = inv.ops || [];
    if (O.length) {
      const info = {}; L.forEach(l => { info[l.code] = {desig: l.desig, dim: l.dim, price: l.price}; });
      P.push(`<div class="page"><div class="st" style="text-align:center">ARCHIVE DES OPÉRATIONS FACTURÉES</div>
        <div class="pj" style="text-align:center"><b>${esc(firstLine(inv.emetteur))}</b><br><b>PROJET :</b> ${esc(nm)}<br>ARRETEE AU ${dte}</div>
        <table class="sm"><thead><tr><th>N°<br>FACT.</th><th>DATE</th><th>BLOC</th><th>CODE</th><th>DESIGNATION</th><th>DIMENSION</th><th>PHASE</th><th>%</th><th>QTE</th><th>PRIX</th><th>MONTANT</th></tr></thead><tbody>
        ${O.map(o => { const f = info[o.c] || {}, k = PH.indexOf(o.p);
          return `<tr><td>${N1}</td><td>${dte}</td><td>${o.b}</td><td>${esc(o.c)}</td><td class="l">${esc(f.desig || '')}</td><td>${esc(f.dim || '')}</td><td>${esc(String(o.p).toUpperCase())}</td><td>${fmt(k >= 0 ? pctPh[k] : 0, 0)}</td><td class="r">${qtyTxt(o.q)}</td><td class="r">${money(f.price || 0)}</td><td class="r">${money(o.a)}</td></tr>`; }).join('')}
        <tr class="tot"><td colspan="10" class="r">TOTAL</td><td class="r">${money(O.reduce((a, o) => a + o.a, 0))}</td></tr></tbody></table></div>`);
    }
    return P.join('');
  }

  const PDF_CSS = '@page{size:A4 portrait;margin:10mm}' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:10.5px;color:#111;margin:0}' +
    '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    'table{border-collapse:collapse;width:100%;margin:8px 0;font-size:10px}' +
    'th,td{border:1px solid #888;padding:3px 5px;text-align:center}th{background:#e9eef2;font-weight:bold}' +
    'td.r,.r{text-align:right}td.l,th.l,.l{text-align:left}.tot td{font-weight:bold}.sec td{background:#f2f4f6}td.nb{border:none}' +
    '.hb{border:1px solid #111;margin-bottom:8px}.ht{text-align:center;font-weight:bold;font-size:13px;padding:4px;border-bottom:1px solid #111}' +
    '.he{text-align:center;font-size:9.5px;white-space:pre-wrap;padding:3px}' +
    '.st{font-weight:bold;font-size:13px;margin:6px 0 4px}.pj{margin-bottom:4px;line-height:1.35}.cl{margin-bottom:6px;line-height:1.35;white-space:normal}' +
    '.wd{margin-top:6px;line-height:1.4}.sg{width:45%;margin-top:18px}.sg td{height:70px;vertical-align:top;line-height:1.5}' +
    '.page{page-break-after:always}.page:last-child{page-break-after:auto}.sm{font-size:8.5px}.sm th,.sm td{padding:2px 3px}' +
    '.rep h4{margin:9px 0 2px;font-size:11px}.rep p{margin:2px 0;line-height:1.45;text-align:justify}' +
    'thead{display:table-header-group}tr{page-break-inside:avoid}.draft{color:#c0392b;font-weight:bold;text-align:center;margin-bottom:6px}';

  const SCREEN_CSS = '@media screen{body{padding:16px;background:#fff}.page{border-bottom:3px dashed #bbb;padding-bottom:16px;margin-bottom:16px}.page:last-child{border:none}}';
  const frame = doc => `<iframe class="fxf" style="width:100%;border:0;border-radius:6px;background:#fff;min-height:300px" srcdoc="${esc(doc)}"></iframe>`;
  function fitFrames() {
    root && root.querySelectorAll('iframe.fxf').forEach(f => {
      const fit = () => { try { f.style.height = (f.contentDocument.documentElement.scrollHeight + 8) + 'px'; } catch (e) { f.style.height = '1200px'; } };
      f.addEventListener('load', fit); fit();
    });
  }
  /* poids (%) de chaque élément, pour les anciennes situations qui ne l'ont pas enregistré */
  function gw() {
    const o = {};
    if (F && F.calc) F.calc.groups.forEach(g => g.members.forEach(m => { o[m] = g.w; o[F.code + '-' + m] = g.w; }));
    return o;
  }
  const pdfDoc = (body, css, title) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${body}</body></html>`;

  async function makePdf(inv, draft) {
    if (!N) throw new Error('Module de stockage indisponible');
    const pre = inv.code + ' - Situation ' + n2(inv.n) + ' - ';
    const name = draft ? inv.code + ' - BROUILLON Situation ' + n2(inv.n) : pre + inv.date;
    const r = await N.pdf(pdfDoc(invHTML(inv, draft, gw()), PDF_CSS, name), inv.code, name, {root: 'FACTURES', replacePrefix: draft ? inv.code + ' - BROUILLON' : pre});
    if (!draft) pdfRemember(inv.code, inv.n, r);
    if (r && r.url) window.open(r.url, '_blank');
    return r;
  }

  /* ---------- événements ---------- */
  function onInput(e) {
    const el = e.target;
    if (!F || !F.calc) return;
    if (el.dataset.allph != null && e.type === 'change') {
      const k = el.dataset.allph;
      root.querySelectorAll(`[data-ph$=":${k}"]`).forEach(x => { x.checked = el.checked; });
      later(); return;
    }
    if (el.matches('[data-c],[data-ref],[data-fix],[data-logs],[data-s],[data-ex],[data-ph],[data-off]')) {
      if (el.type === 'checkbox' || el.type === 'date') { if (e.type === 'change') later(); }
      else if (e.type === 'input') later();
    }
  }

  async function onClick(e) {
    const b = e.target.closest('[data-fx]'); if (!b) return;
    const a = b.dataset.fx;
    if (a === 'close') { close(); return; }
    if (!F) return;
    try {
      if (a === 'exc') { readForm(); const k = +b.dataset.b; F.open[k] = !F.open[k]; render(); return; }
      if (a === 'unview') { F.viewInv = null; F.view = null; render(); return; }
      busy(true);
      if (a === 'savecfg') {
        readForm(); F.cfg = await call('fx_api_saveCfg', F.code, F.cfg); await recalc(); msg('Réglages enregistrés', 'ok');
      } else if (a === 'draftpdf') {
        clearTimeout(timer); await recalc(); await makePdf(F.calc.inv, true);
      } else if (a === 'save') {
        clearTimeout(timer); await recalc();
        if (F.calc.errors.length) throw new Error(F.calc.errors.join(' | '));
        if (!confirm('Enregistrer la situation N° ' + n2(F.calc.nextN) + ' du ' + dmy(F.st.date) + ' ?\nNet à payer : ' + money(F.calc.totals.net) + ' DA')) return;
        const r = await call('fx_api_saveSituation', F.code, F.cfg, F.st);
        F.sits = await call('fx_api_sits', F.code);
        const last = F.sits[F.sits.length - 1];
        const inv = await call('fx_api_getSituation', F.code, last.id);
        F.st = null; await recalc();
        try { await makePdf(inv, false); msg('Situation N° ' + n2(r.n) + ' enregistrée · PDF dans Documents\\TEKYA\\FACTURES\\' + F.code, 'ok'); }
        catch (e2) { msg('Situation enregistrée, mais PDF impossible : ' + e2.message, 'bd'); }
      } else if (a === 'view') {
        F.viewInv = await call('fx_api_getSituation', F.code, b.dataset.id); F.view = b.dataset.id; render();
        const p = root.querySelector('iframe.fxf'); if (p) p.scrollIntoView({behavior: 'smooth'});
      } else if (a === 'pdf') {
        const inv = await call('fx_api_getSituation', F.code, b.dataset.id); await makePdf(inv, false);
        msg('PDF enregistré dans Documents\\TEKYA\\FACTURES\\' + F.code, 'ok');
      } else if (a === 'dellast') {
        const last = F.sits[F.sits.length - 1];
        if (!last || !confirm('Supprimer la situation N° ' + n2(last.n) + ' du ' + dmy(last.date) + ' ?\nCette action est définitive.')) return;
        const n = await call('fx_api_deleteLast', F.code);
        const o = pdfStore(), p = o[F.code] && o[F.code][n];
        if (p && p.path && N) { try { await N.trash(p.path); } catch (e3) {} delete o[F.code][n]; N.set('fx-pdf', o); }
        F.sits = await call('fx_api_sits', F.code); F.viewInv = null; F.view = null; F.st = null;
        await recalc(); msg('Situation N° ' + n2(n) + ' supprimée', 'ok');
      }
    } catch (err) { msg(err.message, 'bd'); }
    finally { busy(false); }
  }

  /* ---------- rapport : tous les projets ---------- */
  window.fxReportAll = async function () {
    const main = shell('Rapport · tous les projets');
    main.innerHTML = '<section>Chargement…</section>';
    try {
      const list = await call('fx_api_reportAll');
      const rows = list.map(p => ({p}));
      F = null;
      const html = reportHTML(rows);
      const RCSS = PDF_CSS.replace('A4 portrait;margin:10mm', 'A4 landscape;margin:8mm') + '.tr{font-weight:normal;font-size:8px}.ht{font-size:12px}';
      main.innerHTML = `<section><div class="row" style="margin:0 0 10px"><button type="button" class="pri" id="fx_rpdf">PDF (A4 paysage)</button></div>${frame(pdfDoc(html, RCSS + SCREEN_CSS, ''))}</section>`;
      fitFrames();
      main.querySelector('#fx_rpdf').onclick = async () => {
        try {
          busy(true);
          const name = 'RAPPORT PROJETS ' + new Date().toLocaleString('sv').slice(0, 16).replace(':', '');
          const css = RCSS;
          const r = await N.pdf(pdfDoc(html, css, name), 'RAPPORTS', name, {root: 'FACTURES', landscape: true});
          if (r && r.url) window.open(r.url, '_blank');
          msg('PDF enregistré dans Documents\\TEKYA\\FACTURES\\RAPPORTS', 'ok');
        } catch (e) { msg(e.message, 'bd'); } finally { busy(false); }
      };
    } catch (e) { main.innerHTML = `<section><div class="err">${esc(e.message)}</div></section>`; }
  };

  function reportHTML(rows) {
    const h = [];
    if (!rows.length) return '<p>Aucun projet avec des réglages de facturation (nombre de logements).</p>';
    rows.forEach(({p}) => {
      const t = `${esc(p.code)} — ${esc(p.name)}`, c = p.cfg, v = p.value, G = p.groups || [];
      const th2 = (fr, tr, cls) => `<th${cls ? ' class="' + cls + '"' : ''}>${fr}<br><span class="tr">${tr}</span></th>`;
      const phV = [0, 1, 2, 3].map(k => v.ht * c.pct[k] / 100);
      let qT = 0, pT = 0, wT = 0, vT = 0; const phT = [0, 0, 0, 0];
      G.forEach(g => { qT += g.qtot; pT += g.part; wT += g.w; vT += g.valHT; g.ph.forEach((x, k) => { phT[k] += x; }); });
      h.push(`<div class="page"><div class="hb"><div class="ht">PROJET : ${t}<br>PROJE : ${t}</div></div>
        ${p.errors && p.errors.length ? '<div style="color:#c0392b">' + p.errors.map(esc).join(' · ') + '</div>' : ''}
        <div class="st">1) Valeur du projet et phases / Proje değeri ve aşamalar</div>
        <table><thead><tr>${th2('Nombre de logements', 'Konut sayısı')}${th2('Valeur du logement (TTC)', 'Konut değeri (KDV dahil)')}${th2('TVA %', 'KDV %')}${th2('Valeur TTC', 'Toplam değer (KDV dahil)')}${th2('Valeur HT', 'Toplam değer (KDV hariç)')}</tr></thead>
        <tbody><tr><td class="r">${fmt(c.nb, 0)}</td><td class="r">${money(c.prix)}</td><td class="r">${fmt(c.tva, 2)}</td><td class="r">${money(v.ttc)}</td><td class="r">${money(v.ht)}</td></tr></tbody></table>
        <table><thead><tr>${th2('Phase', 'Aşama')}${th2('% de la valeur', 'Değer %')}${th2('Valeur HT', 'Değer (KDV hariç)')}</tr></thead><tbody>
        ${PH.map((ph, k) => `<tr><td class="l"><b>${ph} / ${PHT[k]}</b></td><td class="r">${fmt(c.pct[k], 2)}</td><td class="r">${money(phV[k])}</td></tr>`).join('')}
        <tr class="tot"><td>Total / Toplam</td><td class="r">${fmt(c.pct.reduce((a, x) => a + Number(x), 0), 2)}</td><td class="r">${money(v.ht)}</td></tr></tbody></table>
        <div class="st">2) Éléments : prix de référence et poids / Elemanlar: referans fiyat ve ağırlık</div>
        <table class="sm"><thead><tr>${th2('Élément', 'Eleman')}${th2('Dimensions', 'Ölçüler')}${th2('Qté totale', 'Toplam adet')}${th2('Prix de référence', 'Referans fiyat')}${th2('Part Pose fixe', 'Sabit montaj payı')}
          ${th2('Part de Pose', 'Montaj payı')}${th2('Poids %', 'Ağırlık %')}${th2('Prix pièce HT', 'Birim fiyat HT')}${th2('Prix pièce TTC', 'Birim fiyat KDV dahil')}${th2('Valeur HT', 'Değer HT')}
          ${PH.map((ph, k) => th2(ph, PHT[k])).join('')}</tr></thead><tbody>
        ${G.map(g => { const fx = g.fixed !== '' && Number(g.fixed) > 0;
          return `<tr><td class="l"><b>${esc(g.short)}${g.members.length > 1 ? ' (' + esc(g.members.join(' + ')) + ')' : ''}</b></td><td>${esc(g.dim || '')}</td><td class="r">${fmt(g.qtot, 0)}</td>
          <td class="r">${!fx && g.ref !== '' ? money(g.ref) : ''}</td><td class="r">${fx ? money(g.fixed) : ''}</td><td class="r">${fmt(g.part, 4)}</td><td class="r">${fmt(g.w, 4)}</td>
          <td class="r">${money(g.priceHT)}</td><td class="r">${money(g.priceTTC)}</td><td class="r">${money(g.valHT)}</td>${g.ph.map(x => `<td class="r">${money(x)}</td>`).join('')}</tr>`; }).join('')}
        <tr class="tot"><td colspan="2">Total / Toplam</td><td class="r">${fmt(qT, 0)}</td><td></td><td></td><td class="r">${fmt(pT, 4)}</td><td class="r">${fmt(wT, 4)}</td><td></td><td></td>
          <td class="r">${money(vT)}</td>${phT.map(x => `<td class="r">${money(x)}</td>`).join('')}</tr></tbody></table></div>`);
    });
    return h.join('');
  }

  window.__fx = {invHTML, reportHTML, css: PDF_CSS, words: dinars};   /* pour les tests */
})();

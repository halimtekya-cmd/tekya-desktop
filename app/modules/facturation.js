/* TEKYA – FACTURATION (module injecté) : interface de facturation.
   Le calcul est celui de Facturation.gs (intégré à tekya.html, fonctions fx_api_*), données dans la même base (fact).
   PDF des situations : Documents\TEKYA\FACTURES\<CODE>\ ; rapport : Documents\TEKYA\FACTURES\RAPPORTS\ */
(function () {
  'use strict';
  if (window.fxOpen) return;
  const X = window.tekyaX || null;
  const N = X ? X.N : null;
  const PH = ['Pose', 'Vitrage', 'Réglage', 'Réception'];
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
      <div id="fx_invoice">${invHTML(F.viewInv || v.inv, !F.viewInv)}</div></section>`);

    main.innerHTML = h.join('');
    root.scrollTop = y;
    msg('');
  }

  /* ---------- facture (écran + PDF) ---------- */
  function invHTML(inv, draft) {
    const t = inv.t, h = [];
    h.push('<div class="page">');
    if (draft) h.push('<div class="draft">BROUILLON — situation non enregistrée</div>');
    h.push(`<div class="hd2"><div>${esc(inv.emetteur)}</div><div class="r">${esc(inv.client)}</div></div>`);
    h.push(`<div class="ttl">SITUATION DE TRAVAUX N° ${n2(inv.n)}<div class="co">${esc(inv.titre)}</div></div>`);
    h.push(`<div class="big">Projet : ${esc(inv.name)} (${esc(inv.code)}) — Date : ${dmy(inv.date)}</div>`);
    h.push(`<div style="margin-bottom:6px">Marché : ${fmt(inv.nb, 0)} logements × ${money(inv.prixHT)} DA HT = <b>${money(inv.valHT)} DA HT</b> (${money(inv.valTTC)} DA TTC)</div>`);
    h.push('<table><thead><tr><th>N°</th><th>Code</th><th>Désignation</th><th>Dim.</th><th>Phase</th><th>Blocs</th><th>Qté</th><th>%</th><th>P.U. HT pièce</th><th>Montant HT</th></tr></thead><tbody>');
    let tot = 0;
    (inv.lines || []).forEach((l, j) => {
      tot += l.amt;
      h.push(`<tr><td>${j + 1}</td><td>${esc(l.code)}</td><td style="text-align:left">${esc(l.desig)}</td><td>${esc(l.dim || '')}</td><td>${esc(l.phase)}</td><td>${esc(l.blocs)}</td>
        <td>${qtyTxt(l.qty)}</td><td>${fmt(l.pct, 0)} %</td><td class="r">${money(l.price)}</td><td class="r">${money(l.amt)}</td></tr>`);
    });
    if (!(inv.lines || []).length) h.push('<tr><td colspan="10">Aucune variation depuis la situation précédente</td></tr>');
    h.push(`<tr class="tot"><td colspan="9" class="r">TOTAL PRODUCTION DE LA SITUATION HT</td><td class="r">${money(tot)}</td></tr></tbody></table>`);

    const row = (lbl, cum, prev, act, b) => `<tr${b ? ' class="tot"' : ''}><td style="text-align:left">${lbl}</td><td class="r">${cum == null ? '' : money(cum)}</td><td class="r">${prev == null ? '' : money(prev)}</td><td class="r">${money(act)}</td></tr>`;
    h.push('<table><thead><tr><th style="text-align:left">Récapitulatif (DA)</th><th>Cumul</th><th>Précédent</th><th>Situation actuelle</th></tr></thead><tbody>');
    h.push(row('Production', t.cum, t.prevCum, t.act));
    if (t.suppCum || t.suppAct) h.push(row('Travaux supplémentaires / ajustement', t.suppCum, t.suppCum - t.suppAct, t.suppAct));
    h.push(row('TOTAL HT', t.baseCum, t.basePrev, t.base, true));
    h.push(row('TVA ' + fmt(t.tvaPct, 0) + ' %', t.tvaCum, t.tvaPrev, t.tva));
    h.push(row('TOTAL TTC', t.ttcCum, t.ttcPrev, t.ttc, true));
    h.push(row('Retenue de garantie ' + fmt(t.retPct, 0) + ' %', t.retCum, t.retPrev, -t.retAct));
    EXK.forEach(k => { if ((t.exCum && t.exCum[k]) || (t.exAct && t.exAct[k])) h.push(row(EXL[k], t.exCum[k], t.exPrev[k], -t.exAct[k])); });
    if (t.recover) h.push(row('Retenue de garantie récupérée', null, null, t.retCum));
    h.push(`<tr class="tot"><td style="text-align:left">NET À PAYER</td><td></td><td></td><td class="r">${money(t.net)}</td></tr></tbody></table>`);

    if ((inv.bls || []).length) {
      h.push('<table class="sm"><thead><tr><th>Bloc</th><th>Logements</th><th>Précédent HT</th><th>Cette situation HT</th><th>Cumul HT</th><th>Avancement</th></tr></thead><tbody>');
      let a = 0, b = 0, c = 0;
      inv.bls.forEach(x => {
        const val = x.logs * inv.prixHT, pc = val > 0 ? x.cum / val * 100 : 0;
        a += x.prev; b += x.cum - x.prev; c += x.cum;
        h.push(`<tr><td>${x.n}</td><td>${qtyTxt(x.logs)}</td><td class="r">${money(x.prev)}</td><td class="r">${money(x.cum - x.prev)}</td><td class="r">${money(x.cum)}</td><td>${val > 0 ? fmt(pc, 1) + ' %' : ''}</td></tr>`);
      });
      h.push(`<tr class="tot"><td colspan="2">TOTAL</td><td class="r">${money(a)}</td><td class="r">${money(b)}</td><td class="r">${money(c)}</td><td></td></tr></tbody></table>`);
    }
    h.push('<table class="sig"><tr><td>Le sous-traitant</td><td>L\'entreprise</td><td>Visa</td></tr></table>');
    h.push('</div>');
    return h.join('');
  }

  const PDF_CSS = '@page{size:A4 portrait;margin:10mm}' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111;margin:0}' +
    'table{border-collapse:collapse;width:100%;margin-bottom:8px;font-size:10.5px}' +
    'th,td{border:1px solid #999;padding:3px 5px;text-align:center}th{background:#e9eef2}' +
    'td.r,.r{text-align:right}.tot td{font-weight:bold}.sec th{background:#d7dee4;text-align:left}' +
    '.ttl{text-align:center;font-weight:bold;font-size:13px;border:1px solid #111;padding:4px;margin-bottom:6px}' +
    '.co{font-weight:normal;font-size:10px;margin-top:4px;padding-top:4px;border-top:1px solid #999;white-space:pre-wrap}' +
    '.big{font-weight:bold;font-size:13px;margin-bottom:4px}.hd2{display:flex;gap:16px;margin-bottom:6px}.hd2>div{flex:1;white-space:pre-wrap}' +
    '.sig td{height:60px;vertical-align:top;font-weight:bold;width:33%}.sm table,table.sm{font-size:9px}' +
    'thead{display:table-header-group}tr{page-break-inside:avoid}.draft{color:#c0392b;font-weight:bold;text-align:center;margin-bottom:6px}' +
    '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}';
  const pdfDoc = (body, css, title) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${body}</body></html>`;

  async function makePdf(inv, draft) {
    if (!N) throw new Error('Module de stockage indisponible');
    const pre = inv.code + ' - Situation ' + n2(inv.n) + ' - ';
    const name = draft ? inv.code + ' - BROUILLON Situation ' + n2(inv.n) : pre + inv.date;
    const r = await N.pdf(pdfDoc(invHTML(inv, draft), PDF_CSS, name), inv.code, name, {root: 'FACTURES', replacePrefix: draft ? inv.code + ' - BROUILLON' : pre});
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
        const p = root.querySelector('#fx_invoice'); if (p) p.scrollIntoView({behavior: 'smooth'});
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
      const rows = [];
      for (const p of list) {
        let sits = [];
        try { sits = await call('fx_api_sits', p.code); } catch (e) {}
        const cum = sits.reduce((a, x) => a + (Number(x.act) || 0), 0), net = sits.reduce((a, x) => a + (Number(x.net) || 0), 0);
        rows.push({p, sits, cum, net});
      }
      F = null;
      const html = reportHTML(rows);
      main.innerHTML = `<section><div class="row" style="margin:0 0 10px"><button type="button" class="pri" id="fx_rpdf">PDF (A4 paysage)</button></div><div id="fx_invoice">${html}</div></section>`;
      main.querySelector('#fx_rpdf').onclick = async () => {
        try {
          busy(true);
          const name = 'RAPPORT PROJETS ' + new Date().toLocaleString('sv').slice(0, 16).replace(':', '');
          const css = PDF_CSS.replace('A4 portrait;margin:10mm', 'A4 landscape;margin:8mm');
          const r = await N.pdf(pdfDoc(html, css, name), 'RAPPORTS', name, {root: 'FACTURES', landscape: true});
          if (r && r.url) window.open(r.url, '_blank');
          msg('PDF enregistré dans Documents\\TEKYA\\FACTURES\\RAPPORTS', 'ok');
        } catch (e) { msg(e.message, 'bd'); } finally { busy(false); }
      };
    } catch (e) { main.innerHTML = `<section><div class="err">${esc(e.message)}</div></section>`; }
  };

  function reportHTML(rows) {
    const h = [];
    h.push(`<div class="ttl">RAPPORT DE TOUS LES PROJETS — ${new Date().toLocaleDateString('fr-FR')}</div>`);
    if (!rows.length) return h.join('') + '<p>Aucun projet avec des réglages de facturation (nombre de logements).</p>';
    let tT = 0, tH = 0, tC = 0, tN = 0;
    h.push('<table><thead><tr><th>Code</th><th>Projet</th><th>Logements</th><th>Valeur logement TTC</th><th>Valeur projet TTC</th><th>Valeur projet HT</th><th>Situations</th><th>Production facturée HT</th><th>Avancement</th><th>Net payé cumulé</th></tr></thead><tbody>');
    rows.forEach(({p, sits, cum, net}) => {
      tT += p.value.ttc; tH += p.value.ht; tC += cum; tN += net;
      h.push(`<tr><td><b>${esc(p.code)}</b></td><td style="text-align:left">${esc(p.name)}</td><td>${fmt(p.cfg.nb, 0)}</td><td class="r">${money(p.cfg.prix)}</td><td class="r">${money(p.value.ttc)}</td><td class="r">${money(p.value.ht)}</td>
        <td>${sits.length ? 'N° ' + n2(sits[sits.length - 1].n) + ' (' + dmy(sits[sits.length - 1].date) + ')' : '—'}</td><td class="r">${money(cum)}</td><td>${p.value.ht > 0 ? fmt(cum / p.value.ht * 100, 1) + ' %' : ''}</td><td class="r">${money(net)}</td></tr>`);
    });
    h.push(`<tr class="tot"><td colspan="4">TOTAL</td><td class="r">${money(tT)}</td><td class="r">${money(tH)}</td><td></td><td class="r">${money(tC)}</td><td>${tH > 0 ? fmt(tC / tH * 100, 1) + ' %' : ''}</td><td class="r">${money(tN)}</td></tr></tbody></table>`);
    rows.forEach(({p}) => {
      h.push(`<h4 style="margin:10px 0 3px">${esc(p.code)} — ${esc(p.name)}</h4>`);
      if (p.errors && p.errors.length) h.push('<div style="color:#c0392b">' + p.errors.map(esc).join(' · ') + '</div>');
      h.push('<table class="sm"><thead><tr><th>Élément</th><th>Dim.</th><th>Qté</th><th>Part Pose %</th><th>Poids %</th><th>Prix pièce HT</th><th>Prix pièce TTC</th><th>Valeur HT</th></tr></thead><tbody>');
      p.groups.forEach(g => h.push(`<tr><td>${esc(g.short)}</td><td>${esc(g.dim || '')}</td><td>${qtyTxt(g.qtot)}</td><td>${fmt(g.part, 2)}</td><td>${fmt(g.w, 2)}</td><td class="r">${money(g.priceHT)}</td><td class="r">${money(g.priceTTC)}</td><td class="r">${money(g.valHT)}</td></tr>`));
      h.push('</tbody></table>');
    });
    return h.join('');
  }

  window.__fx = {invHTML, reportHTML};   /* pour les tests */
})();

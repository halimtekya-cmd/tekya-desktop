/* TEKYA – FACTURATION : interface d'origine (facturation.html de Google Sheet), reprise telle quelle.
   Adaptations locales : PDF enregistrés dans Documents\TEKYA\FACTURES (au lieu de Drive), aperçu et PDF
   de la facture au format « programme » (MY.invHTML), modification de la dernière situation (fx_api_loadLast/calcEdit/updateLast). */
(function () {
  'use strict';
  if (window.fxOpen) return;
  const X = window.tekyaX || null;
  const N = X ? X.N : null;

  /* ===== facture au format du programme ===== */
  const MY = (function () {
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
  const pdfDoc = (body, css, title) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${body}</body></html>`;

    return {invHTML, PDF_CSS, SCREEN_CSS, pdfDoc, n2, dinars, fmt, dmy, esc, num};
  })();
  window.__fxMY = MY;

  /* ===== styles + page d'origine ===== */
  const EXTRA_CSS = '\n#fx_invoice iframe.fxf{display:block;width:100%;border:0;background:#fff;min-height:300px}\n#fx_invoice.fxif{padding:0}\n#fx-root th:first-child,#fx-root td:first-child{position:static;background:inherit;text-align:center;font-weight:inherit}\n#fx-root th:first-child{background:#1d2a34}\n#fx-root td.l{text-align:left}\n#fx-root .chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}\n#fx-root .chips label{display:inline-flex;align-items:center;gap:4px;margin:0;padding:3px 9px;border:1px solid var(--line);border-radius:99px;font-size:14px;color:var(--tx);cursor:pointer}\n#fx-root .chips label.bdone{background:#17284f}#fx-root .chips label.bfull{background:#274c9a}#fx-root .chips label.sel{border-color:var(--acc)}\n#fx-root td input.qin{width:130px;text-align:right}';
  const st = document.createElement('style');
  st.id = 'fx-style';
  st.textContent = "\n#fx-root{--bg:#10161c;--card:#18212a;--line:#2a3743;--tx:#e8eef3;--mut:#8fa1b0;--acc:#4f7fe0;--warn:#e0a23a;--bad:#e5645a}#fx-root *{box-sizing:border-box}#fx-root{margin:0;position:fixed;inset:0;z-index:99999;overflow:auto;direction:ltr;text-align:left;background:var(--bg);color:var(--tx);font:17px/1.5 \"Segoe UI\",Tahoma,Arial,sans-serif}#fx-root header{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:12px 16px;border-bottom:1px solid var(--line);background:var(--card);position:sticky;top:0;z-index:5}#fx-root header h1{font-size:19px;margin:0 0 0 auto;color:var(--acc)}#fx-root main{max-width:1250px;margin:0 auto;padding:14px}#fx-root.busy main{pointer-events:none;opacity:.6}#fx-root section{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px;margin-bottom:14px}#fx-root h2{font-size:19px;margin:0 0 10px;color:var(--acc)}#fx-root label{display:block;font-size:14px;color:var(--mut);margin-bottom:3px}#fx-root input,#fx-root select,#fx-root textarea,#fx-root button{font:inherit;color:var(--tx);background:#0d1318;border:1px solid var(--line);border-radius:7px;padding:7px 9px}#fx-root input[type=number]{direction:ltr;text-align:right}#fx-root input[type=checkbox]{width:18px;height:18px;padding:0}#fx-root button{cursor:pointer;background:#1d2a34}#fx-root button.pri{background:var(--acc);color:#07201c;border-color:var(--acc);font-weight:600}#fx-root button.bad{border-color:var(--bad);color:var(--bad)}#fx-root button:disabled{opacity:.5;cursor:default}#fx-root .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}#fx-root .grid input:not([type=checkbox]),#fx-root .grid textarea,#fx-root .grid select{width:100%}#fx-root .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}#fx-root .wrap{overflow:auto}#fx-root table{border-collapse:collapse;width:100%;font-size:15px}#fx-root th,#fx-root td{border:1px solid var(--line);padding:5px 7px;text-align:center;white-space:nowrap}#fx-root th{background:#1d2a34;color:var(--mut);font-weight:600}#fx-root td.l{text-align:left}#fx-root td.n{direction:ltr}#fx-root td input:not([type=checkbox]){width:110px;padding:5px 7px}#fx-root .warn{background:#2a2312;border:1px solid var(--warn);color:var(--warn);border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:15px}#fx-root .err{background:#2a1513;border:1px solid var(--bad);color:var(--bad);border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:15px}#fx-root .warn div,#fx-root .err div{margin:2px 0}#fx-root .pill{display:inline-block;padding:2px 9px;border-radius:99px;border:1px solid var(--line);color:var(--mut);font-size:14px}#fx-root .ok{color:var(--acc)}#fx-root .bd{color:var(--bad)}#fx-root .hint{color:var(--mut);font-size:15px;margin-bottom:8px}#fx-root .info{display:flex;flex-wrap:wrap;gap:16px;color:var(--mut);font-size:15px;margin-top:10px}#fx_msg{color:var(--mut);font-size:15px}#fx_invoice{background:#fff;color:#111;border-radius:6px;padding:22px;direction:ltr;font-family:Arial,Helvetica,sans-serif;font-size:14.5px;line-height:1.4}#fx_invoice table{font-size:14px;margin-bottom:10px}#fx_invoice th{background:#e9eef2;color:#111}#fx_invoice th,#fx_invoice td{border:1px solid #999}#fx_invoice .hd{display:flex;justify-content:space-between;gap:20px;margin-bottom:12px}#fx_invoice .hd div{white-space:pre-wrap;flex:1}#fx_invoice h3{text-align:center;margin:10px 0;font-size:16px}#fx_invoice .tot td{font-weight:bold}#fx_invoice .page{margin-bottom:26px}#fx_invoice .ttl{text-align:center;font-weight:bold;font-size:16px;border:1px solid #111;padding:5px;margin-bottom:8px}#fx_invoice .hd2{display:flex;gap:16px;margin-bottom:8px}#fx_invoice .hd2>div{flex:1;white-space:pre-wrap}#fx_invoice .big{font-weight:bold;font-size:17px;margin-bottom:6px}#fx_invoice .sec th{background:#d7dee4;text-align:left}#fx_invoice .sig td{height:70px;vertical-align:top;font-weight:bold;text-align:center;width:33%}#fx_invoice .r{text-align:right}#fx_invoice thead{display:table-header-group}#fx_invoice tr{page-break-inside:avoid}#fx_invoice .sm table{font-size:12px}#fx_invoice .sm th,#fx_invoice .sm td{padding:3px 4px}#fx_invoice .rep h4{margin:12px 0 3px;font-size:13px}#fx_invoice .rep p{margin:2px 0}#fx-root .draft{color:#c0392b;font-weight:bold;text-align:center}\n\n#fx_invoice table{width:100%;table-layout:auto}\n#fx_invoice td,#fx_invoice th{white-space:normal;word-break:normal}\n#fx_invoice td.r{white-space:nowrap}\n#fx-root tr.bdone>td{background:#17284f}\n#fx-root tr.bfull>td{background:#274c9a}\n#fx-root td.rdone{color:#7ff0dc;font-weight:700}\n#fx-root .legend{display:flex;gap:18px;flex-wrap:wrap;font-size:14px;color:var(--mut);margin:6px 0}\n#fx-root .legend i{display:inline-block;width:14px;height:14px;border-radius:3px;margin-right:6px;vertical-align:-2px}\n#fx-root[hidden]{display:none}\n#fx-root .row .noprint{margin:0}\n#fx_invoice .ttl .co{font-weight:normal;font-size:13px;white-space:pre-wrap;margin-top:5px;padding-top:5px;border-top:1px solid #999;line-height:1.45}\n@media print{\n  @page{size:A4 portrait;margin:0}\n  html.fx-open,body.fx-open{height:auto!important;overflow:visible!important;background:#fff!important}\n  body.fx-open > *:not(#fx-root){display:none!important}\n  #fx-root{position:static!important;overflow:visible!important;background:#fff!important;color:#111}\n  #fx-root .noprint,#fx-root header{display:none!important}\n  #fx-root main{padding:0;max-width:none}\n  #fx-root section.inv{border:0;padding:0;background:#fff}\n  #fx_invoice{padding:0}\n  #fx_invoice .page{page-break-after:always;padding:12mm;margin:0}\n  #fx_invoice .page:last-child{page-break-after:auto}\n}\n\n" + EXTRA_CSS;
  document.head.appendChild(st);
  const holder = document.createElement('div');
  holder.innerHTML = "<div id=\"fx-root\" hidden>\n<header class=\"noprint\">\n  <button id=\"fx_btnClose\">\u2190 Retour</button>\n  <span id=\"fx_msg\"></span>\n  <h1>FACTURATION <span class=\"pill\" id=\"fx_fxTitle\"></span></h1>\n</header>\n<main>\n<div id=\"fx_warns\" class=\"noprint\"></div>\n\n<section class=\"noprint\" id=\"fx_secCfg\" hidden>\n  <h2>1) Valeur du projet et phases</h2>\n  <div class=\"grid\">\n    <div><label>Nombre de logements</label><input id=\"fx_nb\" type=\"number\" min=\"0\"></div>\n    <div><label>Valeur du logement (DA TTC)</label><input id=\"fx_prix\" type=\"number\" min=\"0\"></div>\n    <div><label>TVA %</label><input id=\"fx_tva\" type=\"number\" step=\"0.01\"></div>\n    <div><label>Retenue de garantie % (sur le cumul TTC)</label><input id=\"fx_ret\" type=\"number\" step=\"0.01\"></div>\n    <div><label>\u00c9l\u00e9ment de r\u00e9f\u00e9rence (nb de logements par bloc)</label><select id=\"fx_logItem\"></select></div>\n    <div><label>Quantit\u00e9 de cet \u00e9l\u00e9ment par logement</label><input id=\"fx_logDiv\" type=\"number\" step=\"any\" min=\"0\"></div>\n  </div>\n  <div class=\"row\" style=\"margin-top:8px\"><label style=\"margin:0\"><input type=\"checkbox\" id=\"fx_special\" style=\"margin-right:6px\"> Projet spécial (plusieurs types de logements)</label></div>\n  <div id=\"fx_secTypes\" hidden style=\"margin-top:8px\"><div class=\"wrap\"><table id=\"fx_tTypes\"></table></div><div class=\"row\"><button onclick=\"FX.addType()\">+ Ajouter un type de logement</button></div></div>\n  <div class=\"wrap\" style=\"margin-top:10px\"><table id=\"fx_tPh\"></table></div>\n  <div class=\"grid\" style=\"margin-top:10px;grid-template-columns:1fr\">\n    <div style=\"grid-column:1/-1\"><label>Titre de la facture</label><input id=\"fx_titre\"></div>\n    <div><label>\u00c9metteur (raison sociale, adresse, RC, NIF, AI, NIS, RIB)</label><textarea id=\"fx_emetteur\" rows=\"4\" style=\"width:100%\"></textarea></div>\n    <div><label>Doit au (client : raison sociale, adresse, RC, NIF, NIS, RIB)</label><textarea id=\"fx_client\" rows=\"4\" style=\"width:100%\"></textarea></div>\n    <div><label>Signature (cachet de la facture)</label><textarea id=\"fx_sig\" rows=\"4\" style=\"width:100%\"></textarea></div>\n  </div>\n  <div id=\"fx_valInfo\" class=\"info\"></div>\n</section>\n\n<section class=\"noprint\" id=\"fx_secEl\" hidden>\n  <h2>2) \u00c9l\u00e9ments : prix de r\u00e9f\u00e9rence et poids dans le projet</h2>\n  <div class=\"hint\">\n    Saisissez un <b>prix de r\u00e9f\u00e9rence</b> par pi\u00e8ce (seules les proportions comptent). Un \u00e9l\u00e9ment peut avoir une <b>part de Pose fixe</b> (% de la valeur du projet, ex. F1 = 30) ;\n    le reste de la Pose est r\u00e9parti entre les autres \u00e9l\u00e9ments selon (prix de r\u00e9f\u00e9rence \u00d7 quantit\u00e9). Le programme en d\u00e9duit le poids, la valeur et le prix complet de chaque pi\u00e8ce.\n    Les \u00e9l\u00e9ments D/G d'un m\u00eame mod\u00e8le forment un seul \u00e9l\u00e9ment.\n  </div>\n  <div class=\"wrap\"><table id=\"fx_tEl\"></table></div>\n  <div class=\"row\">\n    <button id=\"fx_btnCalc\" class=\"pri\">Calculer</button>\n    <button id=\"fx_btnSaveCfg\">Enregistrer les r\u00e9glages</button>\n  </div>\n</section>\n\n<section class=\"noprint\" id=\"fx_secBl\" hidden>\n  <h2>3) Saisie des travaux par bloc (cumulatif)</h2>\n  <div class=\"hint\">\n    1) Cochez les <b>blocs concern\u00e9s</b>. 2) Choisissez le <b>bloc \u00e0 saisir</b> : pour chaque \u00e9l\u00e9ment, saisissez la <b>quantit\u00e9 r\u00e9alis\u00e9e</b> (virgule possible, 6 d\u00e9cimales) ou le <b>%</b> : les deux sont li\u00e9s (Pose).\n    Vitrage / R\u00e9glage / R\u00e9ception : case d'activation + % r\u00e9alis\u00e9. Les % et nombres de logements par article (30 / 40 / 15 / 10 / 5 %) sont calcul\u00e9s. Situation = cumul &minus; situation pr\u00e9c\u00e9dente.\n  </div>\n  <div class=\"row\" style=\"margin-top:0\"><b>Blocs concern\u00e9s :</b>\n    <button onclick=\"FX.selAll(1)\">Tout</button><button onclick=\"FX.selAll(0)\">Aucun</button>\n    <span style=\"color:var(--mut);font-size:14px\">(par d\u00e9faut : blocs ayant du r\u00e9alis\u00e9)</span></div>\n  <div id=\"fx_chips\" class=\"chips\"></div>\n  <div class=\"row\"><label style=\"margin:0;display:inline\">Bloc \u00e0 saisir :</label><select id=\"fx_curB\"></select>\n    <button id=\"fx_btnCalc2\" class=\"pri\" onclick=\"FX.calc(false)\">Calculer</button>\n    <button onclick=\"FX.copyTo()\">Copier ce bloc (en %) vers les blocs coch\u00e9s</button>\n    <button onclick=\"FX.rev()\">Facture \u00e0 l'envers</button>\n    <span id=\"fx_dirty\" class=\"bd\"></span></div>\n  <div id=\"fx_rev\" hidden></div>\n  <div id=\"fx_entry\" class=\"wrap\" style=\"margin-top:8px\"></div>\n  <h2 style=\"margin-top:18px\">R\u00e9capitulatif des blocs concern\u00e9s</h2>\n  <div class=\"legend\"><span><i style=\"background:#17284f;border:1px solid #4f7fe0\"></i>R\u00e9alis\u00e9 (&gt; 0)</span><span><i style=\"background:#274c9a;border:1px solid #4f7fe0\"></i>Complet</span></div>\n  <div class=\"wrap\" style=\"margin-top:8px\"><table id=\"fx_tBl\"></table></div>\n  <div class=\"row\">\n    <button id=\"fx_btnApply\" class=\"pri\" onclick=\"FX.calc(false)\">Calculer</button>\n    <span id=\"fx_dirty2\" class=\"bd\"></span>\n  </div>\n</section>\n\n<section class=\"noprint\" id=\"fx_secEx\" hidden>\n  <h2>4) Travaux suppl\u00e9mentaires et retenues de cette situation</h2>\n  <div class=\"grid\">\n    <div><label>Arr\u00eat\u00e9e au</label><input id=\"fx_arrete\" type=\"date\"></div>\n    <div><label>Travaux suppl\u00e9mentaires / ajustement (HT) \u2014 non report\u00e9 \u00e0 la situation suivante</label><input id=\"fx_supp\" type=\"number\" step=\"any\"></div>\n    <div><label>Avance</label><input id=\"fx_ex_avance\" type=\"number\" step=\"any\"></div>\n    <div><label>Assurance</label><input id=\"fx_ex_assurance\" type=\"number\" step=\"any\"></div>\n    <div><label>Restauration</label><input id=\"fx_ex_restauration\" type=\"number\" step=\"any\"></div>\n    <div><label>P\u00e9nalit\u00e9</label><input id=\"fx_ex_penalite\" type=\"number\" step=\"any\"></div>\n    <div><label>P\u00e9nalit\u00e9 s\u00e9curit\u00e9</label><input id=\"fx_ex_penaliteSec\" type=\"number\" step=\"any\"></div>\n    <div><label>Fourniture magasin</label><input id=\"fx_ex_magasin\" type=\"number\" step=\"any\"></div>\n  </div>\n  <div class=\"row\"><label style=\"margin:0\"><input type=\"checkbox\" id=\"fx_recover\" style=\"margin-right:6px\"> R\u00e9cup\u00e9rer la retenue de garantie (cumul ajout\u00e9 au net)</label></div>\n</section>\n\n<section class=\"noprint\" id=\"fx_secSit\" hidden>\n  <h2>5) Situations</h2>\n  <div id=\"fx_editBar\" class=\"warn\" hidden></div>\n  <div class=\"row\" style=\"margin:0 0 8px\">\n    <button id=\"fx_btnSaveSit\" class=\"pri\">Enregistrer la nouvelle situation</button>\n    <button id=\"fx_btnEdit\">Modifier la derni\u00e8re situation</button>\n    <button id=\"fx_btnCancelEdit\" hidden>Annuler la modification</button>\n    <button id=\"fx_btnPrint\">Imprimer / PDF</button>\n    <button id=\"fx_btnPdf\">Enregistrer le PDF</button>\n    <button id=\"fx_btnMere\">Facture soci\u00e9t\u00e9 m\u00e8re (aper\u00e7u)</button>\n    <button id=\"fx_btnMerePdf\">PDF soci\u00e9t\u00e9 m\u00e8re</button>\n    <button id=\"fx_btnDraft\">Afficher le brouillon</button>\n    <button id=\"fx_btnDelLast\" class=\"bad\">Supprimer la derni\u00e8re situation (essais)</button>\n  </div>\n  <div id=\"fx_sitList\" class=\"row\"></div>\n</section>\n\n<section class=\"inv\" id=\"fx_secInv\" hidden>\n  <div id=\"fx_invoice\"></div>\n</section>\n</main>\n</div>\n";
  document.body.appendChild(holder.firstElementChild);

  /* ===== script d'origine (adapté) ===== */
  (function () {

(function () {

var S = { pw: '', code: '', cfg: null, st: null, view: null, sits: [], shown: null, busy: false, open: {}, masterOpen: false, dirty: false, edit: null };
var PH = ['Pose', 'Vitrage', 'Réglage', 'Réception'];
var EXK = ['avance', 'assurance', 'restauration', 'penalite', 'penaliteSec', 'magasin'];
var SIGN = { role: 'Le Sous-traitant', co: 'SARL TEKYA ALUMINIUM PVC', resp: 'Responsable : AHMET AKOL' };   /* bloc signature + cachet (page 1 de la facture) */
var EXL = { avance: 'AVANCE', assurance: 'ASSURANCE', restauration: 'RESTAURATION', penalite: 'PÉNALITÉ', penaliteSec: 'PÉNALITÉ SÉCURITÉ', magasin: 'FOURNITURE MAGASIN' };
var $ = function (id) { return document.getElementById('fx_' + id); };
function esc(x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fmt(x, d) { d = d == null ? 2 : d; return Number(x || 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function run_(fn, a) {
  return new Promise(function (ok, ko) { google.script.run.withSuccessHandler(ok).withFailureHandler(ko)[fn].apply(null, [S.pw].concat(a)); });
}
function call(fn) {
  var a = Array.prototype.slice.call(arguments, 1);
  return run_(fn, a).catch(function (e) {
    if (e && /Mot de passe/.test(e.message || '')) { var p = prompt('Mot de passe facturation :'); if (p != null) { S.pw = p; return run_(fn, a); } }
    throw e;
  });
}
function msg(t, bad) { $('msg').textContent = t || ''; $('msg').className = bad ? 'bd' : ''; }
function busy(on) {
  S.busy = on; document.getElementById('fx-root').classList.toggle('busy', on);
  ['btnCalc', 'btnCalc2', 'btnApply', 'btnSaveCfg', 'btnSaveSit', 'btnDelLast', 'btnPdf', 'btnMere', 'btnMerePdf', 'btnEdit', 'btnCancelEdit'].forEach(function (i) { $(i).disabled = on; });
  if (on) msg('… En cours');
}
function fail(e) { busy(false); msg((e && e.message) ? e.message : String(e), true); }

/* ---------- ouverture / fermeture du module ---------- */
function fxRoot() { return document.getElementById('fx-root'); }
/* A4 paysage uniquement pour le rapport « tous projets » : feuille de style ajoutée en fin de <body> (donc prioritaire sur @page portrait), retirée ailleurs */
function setLand_(on) {
  var s = document.getElementById('fx_land');
  if (on && !s) {
    s = document.createElement('style'); s.id = 'fx_land';
    s.textContent = '@media print{@page{size:A4 landscape;margin:0}#fx_invoice .page{padding:8mm 10mm}}';
    document.body.appendChild(s);
  } else if (!on && s) s.parentNode.removeChild(s);
}
window.fxOpen = function (code, name) {
  setLand_(false);
  if (!code) { alert('Aucun projet sélectionné.'); return; }
  S.code = String(code); S.edit = null; S.cfg = null; S.view = null; S.st = null; S.shown = null; S.open = {}; S.sel = null; S.cur = null;
  ['secCfg', 'secEl', 'secBl', 'secEx', 'secSit', 'secInv'].forEach(function (id) { $(id).hidden = true; });
  $('invoice').innerHTML = ''; $('warns').innerHTML = '';
  $('fxTitle').textContent = S.code + (name ? ' — ' + name : '');
  fxRoot().hidden = false; fxRoot().scrollTop = 0;
  document.body.classList.add('fx-open'); document.documentElement.classList.add('fx-open');
  busy(true);
  call('fx_api_open', S.code).then(function (r) {
    S.cfg = r.cfg; S.sits = r.sits;
    busy(false); calc(true);
  }).catch(fail);
};
window.fxClose = function () {
  setLand_(false);
  S.edit = null;
  fxRoot().hidden = true;
  document.body.classList.remove('fx-open'); document.documentElement.classList.remove('fx-open');
};
$('btnClose').onclick = window.fxClose;

/* ---------- calcul serveur ---------- */
function calc(init, done) {
  if (S.busy) { if (!init) S.again = true; return; }   /* saisie pendant un calcul : on recalcule juste après */
  if (!init && S.view) readForm();
  busy(true);
  call(S.edit ? 'fx_api_calcEdit' : 'fx_api_calc', S.code, S.cfg, init ? null : S.st).then(function (v) {
    S.view = v; S.cfg = v.cfg; S.st = v.st; S.shown = null;
    busy(false);
    if (S.again) { S.again = false; return calc(false, done); }   /* le formulaire contient encore les nouvelles valeurs */
    msg(''); fillAll();
    if (done) done();
  }).catch(fail);
}
$('btnCalc').onclick = function () { calc(false); };
['special', 'nb', 'prix', 'tva', 'ret', 'logItem', 'logDiv', 'titre', 'emetteur', 'client', 'sig', 'arrete', 'supp', 'recover'].concat(EXK.map(function (k) { return 'ex_' + k; })).forEach(function (id) {
  $(id).onchange = function () { calc(false); };
});

/* ---------- lecture du formulaire ---------- */
function readForm() {
  var v = S.view, c = S.cfg;
  c.special = $('special').checked ? 1 : 0;
  if (c.special) {
    if (!c.types || !c.types.length) c.types = [{ name: '', nb: $('nb').value, prix: $('prix').value, item: $('logItem').value, div: $('logDiv').value, done: '' }];   /* premier type : repris des champs habituels */
  } else { c.logItem = $('logItem').value; c.logDiv = $('logDiv').value; c.nb = $('nb').value; c.prix = $('prix').value; }
  c.tva = $('tva').value; c.ret = $('ret').value;
  c.titre = $('titre').value; c.emetteur = $('emetteur').value; c.client = $('client').value; c.sig = $('sig').value;
  c.pct = [0, 1, 2, 3].map(function (k) { return $('ph' + k).value; });
  c.ref = {}; c.fixed = {};
  v.groups.forEach(function (g, i) { c.ref[g.key] = $('ref' + i).value; c.fixed[g.key] = $('fix' + i).value; });
  var st = S.st;
  st.date = $('arrete').value; st.supp = $('supp').value; st.recover = $('recover').checked ? 1 : 0;
  EXK.forEach(function (k) { st.ex[k] = $('ex_' + k).value; });
  /* phases et éléments des blocs : modifiés localement dans S.st (setPh / setOff …) */
}

/* ---------- affichage ---------- */
/* le recalcul redessine les tableaux : on garde la case en cours de saisie (focus, curseur, texte tapé pendant le calcul) */
function fillAll() {
  var a = document.activeElement, id = a && a.id, val = null, ss = null, se = null;
  var keep = id && /^fx_/.test(id) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') && a.type !== 'checkbox';
  if (keep) { val = a.value; try { ss = a.selectionStart; se = a.selectionEnd; } catch (e) {} }
  fillAll_();
  if (!keep) return;
  var n = document.getElementById(id);
  if (!n) return;
  var changed = n.value !== val;
  if (changed) n.value = val;
  if (n !== document.activeElement) n.focus();
  try { if (ss != null) n.setSelectionRange(ss, se); } catch (e) {}
  if (changed) n.addEventListener('blur', function () { setTimeout(function () { calc(false); }, 0); }, { once: true });
}
function fillAll_() {
  var v = S.view, c = v.cfg;
  ['secCfg', 'secEl', 'secBl', 'secEx', 'secSit', 'secInv'].forEach(function (id) { $(id).hidden = false; });
  $('nb').value = c.nb || ''; $('prix').value = c.prix; $('tva').value = c.tva; $('ret').value = c.ret;
  $('titre').value = c.titre; $('emetteur').value = c.emetteur; $('client').value = c.client; $('sig').value = c.sig == null ? '' : c.sig;
  $('logItem').innerHTML = '<option value="">— saisie manuelle —</option>' + v.items.map(function (it) { return '<option value="' + esc(it.short) + '">' + esc(it.short) + '</option>'; }).join('');
  $('logItem').value = c.logItem || ''; $('logDiv').value = c.logDiv;
  $('special').checked = !!c.special;
  ['nb', 'prix', 'logItem', 'logDiv'].forEach(function (k) { $(k).parentNode.hidden = !!c.special; });
  $('secTypes').hidden = !c.special; renderTypes();
  $('arrete').value = v.st.date; $('supp').value = v.st.supp || ''; $('recover').checked = !!v.st.recover;
  EXK.forEach(function (x) { $('ex_' + x).value = v.st.ex[x] || ''; });
  var w = '';
  if (v.errors.length) w += '<div class="err"><b>À corriger avant d\'enregistrer une situation :</b>' + v.errors.map(function (e) { return '<div>✖ ' + esc(e) + '</div>'; }).join('') + '</div>';
  if (v.warnings.length) w += '<div class="warn">' + v.warnings.map(function (e) { return '<div>⚠ ' + esc(e) + '</div>'; }).join('') + '</div>';
  $('warns').innerHTML = w;
  $('valInfo').innerHTML = '<span>Valeur TTC : <b>' + fmt(v.value.ttc) + '</b></span><span>Valeur HT : <b>' + fmt(v.value.ht) + '</b></span>' +
    '<span class="' + (Math.abs(v.value.sumHT - v.value.ht) < 0.05 ? 'ok' : 'bd') + '">Somme des éléments HT : <b>' + fmt(v.value.sumHT) + '</b></span><span>PROPOSER : ' + esc(v.source) + '</span><span>REALISER : ' + esc(v.srcReal) + '</span>';
  S.dirty = false; $('dirty').textContent = $('dirty2').textContent = '';
  renderPh(); renderEl(); renderBlocks(); renderSits(); editUi();
  renderInvoice(v.inv, true);
}
function renderTypes() {
  var v = S.view, c = v.cfg, T = v.types || [];
  if (!c.special) { $('tTypes').innerHTML = ''; return; }
  var opt = function (sel) { return '<option value="">— aucun —</option>' + v.items.map(function (it) { return '<option value="' + esc(it.short) + '"' + (it.short === sel ? ' selected' : '') + '>' + esc(it.short) + '</option>'; }).join(''); };
  var h = '<tr><th>Type de logement</th><th>Nombre</th><th>Prix du logement (DA TTC)</th><th>Élément de référence</th><th>Quantité par logement</th><th>Réalisés (auto)</th><th>Réalisés (manuel)</th><th>Valeur TTC</th><th></th></tr>';
  var sn = 0, sv = 0, sd = 0;
  c.types.forEach(function (t, i) {
    var x = T[i] || {}, f = function (k, val, w, type) { return '<input type="' + (type || 'number') + '" step="any" min="0" style="width:' + w + 'px" value="' + esc(val) + '" onchange="FX.setType(' + i + ',\'' + k + '\',this.value)">'; };
    sn += Number(t.nb) || 0; sv += x.value || 0; sd += x.done || 0;
    h += '<tr><td>' + f('name', t.name, 130, 'text') + '</td><td>' + f('nb', t.nb, 70) + '</td><td>' + f('prix', t.prix, 100) + '</td>' +
      '<td><select onchange="FX.setType(' + i + ',\'item\',this.value)">' + opt(t.item) + '</select></td><td>' + f('div', t.div, 60) + '</td>' +
      '<td class="n">' + (x.auto == null ? '—' : fmt(x.auto, 0)) + '</td><td>' + f('done', t.done, 70) + '</td><td class="n">' + fmt(x.value || 0) + '</td>' +
      '<td><button class="bad" onclick="FX.delType(' + i + ')">✖</button></td></tr>';
  });
  h += '<tr><th>Total</th><th>' + fmt(sn, 0) + '</th><th></th><th></th><th></th><th></th><th>' + fmt(sd, 0) + ' réalisés</th><th>' + fmt(sv) + '</th><th></th></tr>';
  $('tTypes').innerHTML = h;
}
function setType(i, k, val) { S.cfg.types[i][k] = val; chg(); }
function addType() { S.cfg.types = S.cfg.types || []; S.cfg.types.push({ name: '', nb: '', prix: '', item: '', div: 1, done: '' }); chg(); }
function delType(i) { S.cfg.types.splice(i, 1); chg(); }
function renderPh() {
  var c = S.view.cfg, tot = 0;
  var h = '<tr><th>Phase</th><th>% de la valeur</th><th>Valeur HT</th></tr>';
  PH.forEach(function (p, k) {
    tot += Number(c.pct[k]) || 0;
    h += '<tr><td><b>' + p + '</b></td><td><input id="fx_ph' + k + '" type="number" step="0.01" min="0" value="' + esc(c.pct[k]) + '" style="width:80px" onchange="FX.calc(false)"></td>' +
      '<td class="n">' + fmt(S.view.value.ht * c.pct[k] / 100) + '</td></tr>';
  });
  h += '<tr><th>Total</th><th class="' + (Math.abs(tot - 100) > 0.001 ? 'bd' : 'ok') + '">' + fmt(tot, 2) + '</th><th>' + fmt(S.view.value.ht) + '</th></tr>';
  $('tPh').innerHTML = h;
}
function renderEl() {
  var v = S.view, tq = 0, tp = 0, tw = 0, tv = 0, tk = [0, 0, 0, 0];
  var h = '<tr><th>Élément</th><th>Dimensions</th><th>Qté totale</th><th>Prix de référence</th><th>Part Pose fixe (% projet)</th><th>Part de Pose (% projet)</th><th>Poids %</th>' +
    '<th>Prix pièce HT</th><th>Prix pièce TTC</th><th>Valeur HT</th>' + PH.map(function (p) { return '<th>' + p + '</th>'; }).join('') + '</tr>';
  v.groups.forEach(function (g, i) {
    var lbl = g.members.length > 1 ? esc(g.short) + ' <span style="color:var(--mut)">(' + g.members.map(esc).join(' + ') + ')</span>' : esc(g.members[0]);
    tq += g.qtot; tp += g.part; tw += g.w; tv += g.valHT; g.ph.forEach(function (x, k) { tk[k] += x; });
    h += '<tr><td class="l"><b>' + lbl + '</b></td><td>' + esc(g.dim) + '</td><td class="n">' + fmt(g.qtot, 0) + '</td>' +
      '<td><input id="fx_ref' + i + '" type="number" step="any" min="0" value="' + esc(g.ref) + '" onchange="FX.calc(false)"></td>' +
      '<td><input id="fx_fix' + i + '" type="number" step="any" min="0" value="' + esc(g.fixed) + '" onchange="FX.calc(false)"></td>' +
      '<td class="n">' + fmt(g.part, 4) + '</td><td class="n">' + fmt(g.w, 4) + '</td><td class="n">' + fmt(g.priceHT, 4) + '</td><td class="n">' + fmt(g.priceTTC, 4) + '</td><td class="n">' + fmt(g.valHT) + '</td>' +
      g.ph.map(function (x) { return '<td class="n">' + fmt(x) + '</td>'; }).join('') + '</tr>';
  });
  h += '<tr><th colspan="2">Total</th><th>' + fmt(tq, 0) + '</th><th></th><th></th><th>' + fmt(tp, 4) + '</th><th>' + fmt(tw, 4) + '</th><th></th><th></th><th>' + fmt(tv) + '</th>' + tk.map(function (x) { return '<th>' + fmt(x) + '</th>'; }).join('') + '</tr>';
  $('tEl').innerHTML = h;
}
$('btnSaveCfg').onclick = function () {
  readForm(); busy(true);
  call('fx_api_saveCfg', S.code, S.cfg).then(function (c) { S.cfg = c; busy(false); msg('Réglages enregistrés'); }).catch(fail);
};

function markDirty() { S.dirty = true; $('dirty').textContent = $('dirty2').textContent = '● Calcul en cours…'; }
function chg() { markDirty(); calc(false); }
function exists(bl, i) { return bl.real0[i] > 0 || bl.real[i] > 0 || bl.prop[i] > 0; }
function sumA(a) { var x = 0; (a || []).forEach(function (q) { x += Number(q) || 0; }); return x; }
function elCls(r, p) { return r > 0 ? (r >= p - 1e-9 ? 'bfull' : 'bdone') : ''; }
function blkState(bl) {
  var r = sumA(bl.real), p = sumA(bl.prop), full = r > 0;
  if (full) bl.prop.forEach(function (q, i) { if ((Number(q) > 0 || bl.real[i] > 0) && bl.real[i] < q - 1e-9) full = false; });
  return { cls: r > 0 ? (full ? 'bfull' : 'bdone') : '', txt: fmt(r, 0) + ' / ' + fmt(p, 0) };
}
function num6(x) { x = Number(x); return isFinite(x) ? Math.round(x * 1e6) / 1e6 : 0; }
function inpNum(x) { return String(num6(x)).replace('.', ','); }
function parseNum(v) { var x = parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? Math.max(0, x) : 0; }
/* articles de la facture société mère : { id: { pCum, pPrev } } pour un bloc */
function artOf(n) {
  var o = {}, m = S.view.mere;
  if (m && m.tasks) m.tasks.forEach(function (t) { var r = null; t.rows.forEach(function (x) { if (String(x.n) === String(n)) r = x; }); o[t.id] = r ? { pCum: r.pCum, pPrev: r.pPrev, has: true } : { pCum: 0, pPrev: 0, has: !!t.contract && false }; });
  return o;
}
function logsOf(bl) { return Number(bl.logs) || 0; }
/* sélection des blocs concernés (interface seulement) */
function initSel() {
  if (S.sel && S.sel.length === S.view.blocks.length) return;
  S.sel = S.view.blocks.map(function (bl, b) { return !!(bl.has || S.st.blocks[b].ph.some(function (x) { return x; })); });
  if (!S.sel.some(function (x) { return x; })) S.sel = S.view.blocks.map(function () { return true; });
}
function selAll(on) { initSel(); S.sel = S.sel.map(function () { return !!on; }); renderBlocks(); }
function setSel(b, on) { S.sel[b] = !!on; renderBlocks(); }
function setCur(b) { S.cur = Number(b); renderBlocks(); }
function renderChips() {
  var v = S.view, h = '';
  v.blocks.forEach(function (bl, b) {
    var c = blkState(bl).cls;
    h += '<label class="' + c + (S.sel[b] ? ' sel' : '') + '"><input type="checkbox"' + (S.sel[b] ? ' checked' : '') + ' onchange="FX.setSel(' + b + ',this.checked)">' + esc(bl.n) + '</label>';
  });
  $('chips').innerHTML = h;
  var opts = '', first = -1;
  v.blocks.forEach(function (bl, b) { if (S.sel[b]) { if (first < 0) first = b; opts += '<option value="' + b + '">Bloc ' + esc(bl.n) + '</option>'; } });
  if (S.cur == null || !S.sel[S.cur]) S.cur = first;
  $('curB').innerHTML = opts || '<option value="">— aucun bloc coché —</option>';
  if (S.cur >= 0) $('curB').value = String(S.cur);
  $('curB').onchange = function () { setCur(this.value); };
}
function renderEntry() {
  var v = S.view, b = S.cur;
  if (b == null || b < 0 || !v.blocks[b]) { $('entry').innerHTML = '<div class="hint">Cochez au moins un bloc.</div>'; return; }
  var bl = v.blocks[b], cur = S.st.blocks[b], lg = logsOf(bl), art = artOf(bl.n);
  var h = '<div class="info" style="margin:0 0 8px"><span><b>Bloc ' + esc(bl.n) + '</b></span><span>Logements : <input type="number" min="0" step="1" style="width:80px" id="fx_lg' + b + '" value="' + esc((S.cfg.logs || {})[bl.n] || '') + '" placeholder="' + esc(bl.logsAuto || '') + '" onchange="FX.setLogs(' + bl.n + ',this.value)"></span>' +
    '<span>% total du bloc : <b class="ok">' + fmt(bl.pct, 4) + ' %</b></span><span>Logements réalisés : <b class="ok">' + fmt(lg * bl.pct / 100, 4) + '</b> / ' + fmt(lg, 2) + '</span><span>Montant cumulé HT : <b>' + fmt(bl.amt) + '</b></span></div>';
  h += '<div class="row" style="margin:0 0 8px">Phases du bloc : ' + cur.ph.map(function (x, k) { return '<label style="display:inline-flex;gap:5px;margin:0 8px 0 0;color:var(--tx)"><input type="checkbox"' + (x ? ' checked' : '') + ' onchange="FX.setPh(' + b + ',' + k + ',this.checked)">' + PH[k] + '</label>'; }).join('') + '</div>';
  h += '<table style="width:auto"><tr><th>Élément</th><th>PROPOSER</th><th>Qté réalisée</th><th>% Pose</th><th>Pose ✓</th>' + [1, 2, 3].map(function (k) { return '<th>' + PH[k] + ' ✓ + %</th>'; }).join('') + '</tr>';
  v.items.forEach(function (it, i) {
    if (!exists(bl, i)) return;
    var pr = Number(bl.prop[i]) || 0, q = bl.real[i], pc = pr > 0 ? q / pr * 100 : 0, mod = cur.qty && cur.qty[i] != null;
    h += '<tr class="' + elCls(q, pr) + '"><td class="l"><b>' + esc(it.short) + '</b> <span style="color:var(--mut)">' + esc(it.dim) + '</span></td><td class="n">' + fmt(pr, 0) + '</td>' +
      '<td><input class="qin" id="fx_q' + b + '_' + i + '" type="text" inputmode="decimal" value="' + inpNum(q) + '" onchange="FX.setQty(' + b + ',' + i + ',this.value)"' + (mod ? ' style="border-color:var(--acc)"' : '') + '></td>' +
      '<td><input id="fx_pc' + b + '_' + i + '" type="text" inputmode="decimal" style="width:100px;text-align:right" value="' + (pr > 0 ? inpNum(pc) : '') + '" onchange="FX.setPct(' + b + ',' + i + ',this.value)">%</td>' +
      '<td><input type="checkbox"' + (cur.off[0][i] ? '' : ' checked') + ' onchange="FX.setOff(' + b + ',0,' + i + ',this.checked)"></td>' +
      [1, 2, 3].map(function (k) { var pv = ppOf(b, k, i); return '<td' + (pv < 100 && !cur.off[k][i] ? ' style="background:#3a3216"' : '') + '><input type="checkbox"' + (cur.off[k][i] ? '' : ' checked') + ' onchange="FX.setOff(' + b + ',' + k + ',' + i + ',this.checked)">' +
        '<input id="fx_pp' + b + '_' + k + '_' + i + '" type="text" inputmode="decimal" style="width:64px;padding:3px 5px;margin-left:6px;text-align:right" value="' + inpNum(pv) + '" onchange="FX.setPp(' + b + ',' + k + ',' + i + ',this.value)">%</td>'; }).join('') + '</tr>';
  });
  h += '</table>';
  var ids = Object.keys(art);
  if (ids.length) {
    h += '<table style="width:auto;margin-top:10px"><tr><th>Article (facture société mère)</th><th>% précédent</th><th>% cumulé</th><th>Logements cumulés</th></tr>';
    (S.view.mere.tasks || []).forEach(function (t) {
      var a = art[t.id] || { pCum: 0, pPrev: 0 };
      h += '<tr><td class="l">' + t.id + ') ' + esc(t.label) + '</td><td class="n">' + fmt(a.pPrev, 4) + ' %</td><td class="n"><b>' + fmt(a.pCum, 4) + ' %</b></td><td class="n">' + fmt(lg * a.pCum / 100, 4) + '</td></tr>';
    });
    h += '</table>';
  }
  $('entry').innerHTML = h;
}
function renderBlocks() {
  var v = S.view, tot = 0, sR = 0, sP = 0;
  initSel(); renderChips(); renderEntry();
  var tasks = (v.mere && v.mere.tasks) || [];
  var h = '<tr><th>Bloc</th><th>Logements</th><th>REALISER / PROPOSER</th><th>% bloc</th><th>Logts réalisés</th>' + tasks.map(function (t) { return '<th title="' + esc(t.label) + '">Art.' + t.id + ' %</th>'; }).join('') +
    PH.map(function (p, k) { return '<th><button onclick="FX.bulk(' + k + ')">' + p + ' ✓</button></th>'; }).join('') + '<th>Montant cumulé HT</th><th></th></tr>';
  var ncol = 8 + tasks.length + 4 - 3;
  v.blocks.forEach(function (bl, b) {
    tot += bl.amt; sR += sumA(bl.real); sP += sumA(bl.prop);
    if (!S.sel[b]) return;
    var cur = S.st.blocks[b], nOff = 0, nPart = 0, st2 = blkState(bl), art = artOf(bl.n), lg = logsOf(bl);
    cur.off.forEach(function (r, k) { if (cur.ph[k]) r.forEach(function (x, i) { if (x && exists(bl, i)) nOff++; else if (exists(bl, i) && ppOf(b, k, i) < 100) nPart++; }); });
    h += '<tr class="' + st2.cls + '"><td><a href="#" onclick="FX.setCur(' + b + ');return false" style="color:var(--acc)"><b>' + esc(bl.n) + '</b></a></td><td class="n">' + fmt(lg, 2) + '</td><td class="n' + (st2.cls ? ' rdone' : '') + '">' + st2.txt + '</td>' +
      '<td class="n">' + fmt(bl.pct, 4) + ' %</td><td class="n">' + fmt(lg * bl.pct / 100, 4) + '</td>' +
      tasks.map(function (t) { var a = art[t.id]; return '<td class="n">' + (a && (a.pCum || a.pPrev) ? fmt(a.pCum, 2) : '—') + '</td>'; }).join('') +
      cur.ph.map(function (x, k) { return '<td><input type="checkbox"' + (x ? ' checked' : '') + ' onchange="FX.setPh(' + b + ',' + k + ',this.checked)"></td>'; }).join('') +
      '<td class="n">' + fmt(bl.amt) + '</td>' +
      '<td><button onclick="FX.togEl(' + b + ')">' + (S.open[b] ? '▲' : '▼') + ' Éléments' + (nOff ? ' <span class="bd">(' + nOff + ' exclus)</span>' : '') + (nPart ? ' <span style="color:var(--warn)">(' + nPart + ' partiels)</span>' : '') + '</button></td></tr>';
    if (S.open[b]) h += '<tr><td colspan="' + (ncol + 3) + '" style="text-align:left">' + elGrid(b) + '</td></tr>';
  });
  h += '<tr><th colspan="3">Total cumulé (tous blocs)</th><th colspan="' + (2 + tasks.length + 4) + '"></th><th>' + fmt(tot) + '</th><th></th></tr>';
  $('tBl').innerHTML = h;
}
function setLogs(n, v) { S.cfg.logs = S.cfg.logs || {}; if (v === '' || Number(v) <= 0) delete S.cfg.logs[n]; else S.cfg.logs[n] = Number(v); chg(); }
function setPh(b, k, on) { S.st.blocks[b].ph[k] = on ? 1 : 0; chg(); }
function ppOf(b, k, i) { var p = S.st.blocks[b].pp; var v = p && p[k] ? p[k][i] : 100; return v == null || v === '' ? 100 : Number(v); }
function ensPp(bl) { if (!bl.pp) bl.pp = [0, 1, 2, 3].map(function () { return S.view.items.map(function () { return 100; }); }); return bl.pp; }
function clampPp(v) { v = parseFloat(String(v).replace(',', '.')); if (!isFinite(v)) v = 100; return Math.max(0, Math.min(100, v)); }
function setPp(b, k, i, v) { ensPp(S.st.blocks[b])[k][i] = clampPp(v); chg(); }
function setOff(b, k, i, on) { S.st.blocks[b].off[k][i] = on ? 0 : 1; chg(); }
function ensQty(b) { var cur = S.st.blocks[b]; if (!cur.qty) cur.qty = S.view.items.map(function () { return null; }); return cur.qty; }
function putQty(b, i, q) {
  var bl = S.view.blocks[b]; q = num6(Math.max(0, q));
  ensQty(b)[i] = Math.abs(q - (Number(bl.real0[i]) || 0)) < 1e-9 ? null : q;
}
/* quantité ↔ % : liés (Pose) */
function setQty(b, i, val) { putQty(b, i, parseNum(val)); chg(); }
function setPct(b, i, val) { var pr = Number(S.view.blocks[b].prop[i]) || 0; putQty(b, i, pr * parseNum(val) / 100); chg(); }
function elGrid(b) {
  var v = S.view, bl = v.blocks[b], cur = S.st.blocks[b];
  var h = '<table style="width:auto"><tr><th>Élément</th><th>Dimensions</th><th>PROPOSER</th><th>REALISER (saisi)</th>' +
    PH.map(function (p, k) { return '<th><button onclick="FX.gridAll(' + b + ',' + k + ')">' + p + ' ✓ (tous)</button></th>'; }).join('') + '</tr>';
  v.items.forEach(function (it, i) {
    if (!exists(bl, i)) return;
    h += '<tr class="' + elCls(bl.real[i], bl.prop[i]) + '"><td class="l"><b>' + esc(it.short) + '</b></td><td>' + esc(it.dim) + '</td><td class="n">' + fmt(bl.prop[i], 0) + '</td><td class="n' + (bl.real[i] > 0 ? ' rdone' : '') + '">' + fmt(bl.real[i], 6).replace(/,?0+$/, '') + '</td>' +
      [0, 1, 2, 3].map(function (k) { return '<td><input type="checkbox"' + (cur.off[k][i] ? '' : ' checked') + ' onchange="FX.setOff(' + b + ',' + k + ',' + i + ',this.checked)"></td>'; }).join('') + '</tr>';
  });
  return h + '</table>';
}
/* active (ou désactive) la phase pour TOUS les éléments du bloc */
function gridAll(b, k) {
  var bl = S.view.blocks[b], cur = S.st.blocks[b], idx = [], allOn = true;
  S.view.items.forEach(function (it, i) { if (exists(bl, i)) { idx.push(i); if (cur.off[k][i] || !cur.ph[k]) allOn = false; } });
  idx.forEach(function (i) { cur.off[k][i] = allOn ? 1 : 0; });
  cur.ph[k] = allOn ? 0 : 1;
  chg();
}
function togEl(b) { readForm(); S.open[b] = !S.open[b]; renderBlocks(); }
/* copie le bloc en cours (phases, éléments, % réalisés) vers les blocs cochés : mêmes % par élément */
function copyTo() {
  var b = S.cur; if (b == null || b < 0) return;
  var v = S.view, src = S.st.blocks[b], sb = v.blocks[b], n = 0;
  v.blocks.forEach(function (bl, x) {
    if (x === b || !S.sel[x]) return;
    var d = S.st.blocks[x]; n++;
    d.ph = src.ph.slice(); d.off = src.off.map(function (r) { return r.slice(); }); if (src.pp) d.pp = src.pp.map(function (r) { return r.slice(); });
    v.items.forEach(function (it, i) {
      var spr = Number(sb.prop[i]) || 0, dpr = Number(bl.prop[i]) || 0;
      if (dpr > 0 && spr > 0) putQty(x, i, dpr * (sb.real[i] / spr)); else if (dpr > 0) putQty(x, i, 0);
    });
  });
  if (!n) return msg('Cochez d\'autres blocs pour la copie.', true);
  chg();
}
function bulk(k) {
  var v = S.view, allOn = true, list = [];
  v.blocks.forEach(function (bl, b) { if (S.sel[b]) { list.push(b); if (!S.st.blocks[b].ph[k]) allOn = false; } });
  list.forEach(function (b) { S.st.blocks[b].ph[k] = allOn ? 0 : 1; });
  chg();
}

/* ---------- situations ---------- */
function renderSits() {
  $('sitList').innerHTML = S.sits.length ? S.sits.map(function (s) {
    return '<button onclick="FX.showSit(\'' + esc(s.id) + '\')">N° ' + s.n + ' · ' + esc(s.date || '') + ' · ' + fmt(s.net, 2) + '</button>';
  }).join('') : '<span style="color:var(--mut)">Aucune situation enregistrée</span>';
}
function showSit(id) {
  busy(true);
  call('fx_api_getSituation', S.code, id).then(function (inv) { S.shown = inv; renderInvoice(inv, false); busy(false); msg('Situation N° ' + inv.n + (S.note ? ' — ' + S.note : ''), S.noteBad); S.note = ''; S.noteBad = false; $('secInv').scrollIntoView(); }).catch(fail);
}
$('btnDraft').onclick = function () { S.shown = null; renderInvoice(S.view.inv, true); };
$('btnSaveSit').onclick = function () {
  readForm();
  if (!S.dirty && S.view.errors.length) return msg('Corrigez les erreurs affichées en haut avant d\'enregistrer.', true);
  if (!confirm(S.edit ? 'Enregistrer les modifications de la situation N° ' + S.edit + ' ? (le PDF sera remplacé)' : 'Enregistrer la situation N° ' + S.view.nextN + ' ?')) return;
  busy(true);
  call(S.edit ? 'fx_api_updateLast' : 'fx_api_saveSituation', S.code, S.cfg, S.st).then(function () { return call('fx_api_sits', S.code); }).then(function (list) {
    S.sits = list;
    var last = list[list.length - 1];
    if (!last) return { last: null };
    msg('… Enregistrement du PDF');
    return call('fx_api_getSituation', S.code, last.id).then(function (inv) {
      renderInvoice(inv, false);
      return savePdf(inv);
    }).then(function (r) { return { last: last, ok: r }; }, function (e) { return { last: last, err: e }; });
  }).then(function (o) {
    S.edit = null; busy(false);
    S.note = o.err ? 'PDF non enregistré : ' + ((o.err && o.err.message) || o.err) : (o.ok ? 'PDF enregistré : ' + o.ok.folder + ' / ' + o.ok.name : '');
    S.noteBad = !!o.err;
    calc(true, function () { if (o.last) showSit(o.last.id); });
  }).catch(fail);
};
$('btnDelLast').onclick = function () {
  if (!confirm('Supprimer la dernière situation ? Son PDF sera aussi mis à la corbeille.')) return;
  busy(true);
  var drv = ''; S.edit = null;
  call('fx_api_deleteLast', S.code).then(function (n) {
    return trashPdf(n).then(function (r) {
      drv = r && r.count ? ' + PDF supprimé' : ' (aucun PDF trouvé)';
    }, function (e) { drv = ' — PDF non supprimé : ' + ((e && e.message) || e); });
  }).then(function () { return call('fx_api_sits', S.code); }).then(function (list) {
    S.sits = list; busy(false); calc(true, function () { msg('Supprimée' + drv); });
  }).catch(fail);
};
$('btnPrint').onclick = function () { var f = $('invoice').querySelector('iframe.fxf'); if (f && f.contentWindow) f.contentWindow.print(); else window.print(); };

/* ---------- modification de la dernière situation ---------- */
function editUi() {
  var on = !!S.edit;
  $('editBar').hidden = !on;
  if (on) $('editBar').textContent = '✎ Mode modification : situation N° ' + S.edit + '. Les changements remplaceront cette situation (et son PDF) ; les situations précédentes ne sont pas touchées.';
  $('btnSaveSit').textContent = on ? 'Enregistrer les modifications (situation N° ' + S.edit + ')' : 'Enregistrer la nouvelle situation';
  $('btnCancelEdit').hidden = !on;
  $('btnEdit').hidden = on;
  $('btnEdit').disabled = !S.sits.length;
  $('btnDelLast').hidden = on;
}
$('btnEdit').onclick = function () {
  if (S.busy || !S.sits.length) return;
  if (!confirm('Charger la dernière situation (N° ' + S.sits[S.sits.length - 1].n + ') pour la modifier ?')) return;
  busy(true);
  call('fx_api_loadLast', S.code).then(function (r) {
    S.edit = r.n;
    return call('fx_api_calcEdit', S.code, S.cfg, r.st);
  }).then(function (v) {
    S.view = v; S.cfg = v.cfg; S.st = v.st; S.shown = null;
    busy(false); fillAll(); msg('Modification de la situation N° ' + S.edit);
    $('secBl').scrollIntoView();
  }).catch(function (e) { S.edit = null; fail(e); });
};
$('btnCancelEdit').onclick = function () {
  if (S.busy) return;
  if (!confirm('Annuler la modification en cours ?')) return;
  S.edit = null; calc(true, function () { msg('Modification annulée'); });
};
$('btnPdf').onclick = function () {
  if (!S.shown) return msg('Affichez d\'abord une situation enregistrée (boutons N° …).', true);
  busy(true);
  savePdf(S.shown).then(function (r) {
    busy(false); msg('PDF enregistré : ' + r.folder + ' / ' + r.name);
  }).catch(fail);
};

/* ---------- Facture (FR) : présentation de l'ancien système ---------- */
function dmy(s) { var p = String(s || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(s || ''); }
function r2(x) { return Math.round((x + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
function invHead(inv, right) {
  var co = String(inv.emetteur || '').trim();
  return '<div class="ttl">' + esc(inv.titre || '') + (co ? '<div class="co">' + esc(co) + '</div>' : '') + '</div>' +
    '<div class="hd2"><div><div class="big">SITUATION DES TRAVAUX N° ' + esc(inv.n) + '</div>' + right +
    '<div><b>DOIT AU :</b> ' + esc(inv.client || '[Client]') + '</div></div></div>';
}
function qf(q) { q = Number(q) || 0; return Math.abs(q - Math.round(q)) < 0.005 ? fmt(q, 0) : fmt(q, 2); }
function qu(q) { return qf(q) + (Number(q) > 1 ? ' unités' : ' unité'); }
function joinEt(a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1] : (a[0] || ''); }
function blocsTxt(a) {
  a = a.slice().sort(function (x, y) { return x - y; });
  var tok = [], i = 0, j, x;
  while (i < a.length) {
    j = i; while (j + 1 < a.length && Number(a[j + 1]) === Number(a[j]) + 1) j++;
    if (j - i >= 2) tok.push(a[i] + ' à ' + a[j]); else for (x = i; x <= j; x++) tok.push(String(a[x]));
    i = j + 1;
  }
  return joinEt(tok);
}
function blPrefix(a) { return (a.length > 1 ? 'les blocs ' : 'le bloc ') + blocsTxt(a); }
function renderInvoiceGS(inv, draft) {
  var t = inv.t, h = draft ? '<div class="draft">BROUILLON — non enregistré</div>' : '';
  /* chaque ligne : situation actuelle = CUMUL − PRÉCÉDENT (ligne par ligne) */
  var cumBase = t.baseCum != null ? t.baseCum : r2(t.cum + t.suppCum), prevBase = t.basePrev != null ? t.basePrev : r2(t.prevCum + t.suppCum - t.suppAct);
  var tvaPrev = t.tvaPrev != null ? t.tvaPrev : r2(prevBase * t.tvaPct / 100), tvaCum = t.tvaCum != null ? t.tvaCum : r2(tvaPrev + t.tva);
  var ttcCum = t.ttcCum != null ? t.ttcCum : r2(cumBase + tvaCum), ttcPrev = t.ttcPrev != null ? t.ttcPrev : r2(prevBase + tvaPrev);
  var retC = t.retCum, retP = t.retPrev, retA = t.retAct;
  EXK.forEach(function (k) { retC += t.exCum[k]; retP += t.exPrev[k]; retA += t.exAct[k]; });
  var row = function (lbl, a, b, c, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td style="text-align:left">' + lbl + '</td><td class="r">' + fmt(a) + '</td><td class="r">' + fmt(b) + '</td><td class="r">' + fmt(c) + '</td></tr>';
  };
  /* page 1 : récapitulatif */
  h += '<div class="page">' + invHead(inv, '<div><b>PROJET :</b> ' + esc(inv.code) + ' — ' + esc(inv.name) + '</div>') +
    '<table><tr><th style="text-align:left">ARRETEE AU ' + esc(dmy(inv.date)) + '</th><th>CUMULATIF</th><th>CUMULATIF PRECEDENT</th><th>SITUATION ACTUELLE</th></tr>' +
    row('Production HT', t.cum, t.prevCum, r2(t.cum - t.prevCum)) +
    row('Travaux supplémentaires', t.suppCum, r2(t.suppCum - t.suppAct), t.suppAct) +
    row('Montant HT', cumBase, prevBase, r2(cumBase - prevBase), 'tot') +
    row('TVA ' + fmt(t.tvaPct, 2) + ' %', tvaCum, tvaPrev, r2(tvaCum - tvaPrev)) +
    row('Montant TTC', ttcCum, ttcPrev, r2(ttcCum - ttcPrev), 'tot') +
    '<tr class="sec"><th colspan="4">RETENUS</th></tr>' +
    row('RETENUE DE GARANTIE ' + fmt(t.retPct, 2) + ' % (sur TTC)', t.retCum, t.retPrev, r2(t.retCum - t.retPrev));
  EXK.forEach(function (k) { h += row(EXL[k], t.exCum[k], t.exPrev[k], t.exAct[k]); });
  h += row('Retenus TOTAL', retC, retP, retA, 'tot') +
    '<tr class="tot"><td colspan="3" class="r">MONTANT NET T.T.C</td><td class="r">' + fmt(t.net) + '</td></tr></table>' +
    (t.recover ? '<p>Retenue de garantie récupérée (incluse dans le net) : <b>' + fmt(t.retCum) + '</b></p>' : '') +
    '<p>Le montant net à payer par la présente situation à la somme de :<br><b>' + esc(montantLettres(t.net)) + '</b></p>' +
    '<table style="width:48%;margin-top:18px"><tr><td style="height:130px;vertical-align:top;text-align:center;white-space:normal"><b>' + esc(SIGN.role) + '</b><div style="margin-top:3px">' + esc(SIGN.co) + '</div><div style="margin-top:3px">' + esc(SIGN.resp) + '</div></td></tr></table></div>';
  var sum = 0, lineMap = {}, logsBy = {}, who = String(inv.emetteur || '').split('\n')[0].trim();
  inv.lines.forEach(function (l) { lineMap[l.code + '|' + l.phase] = l; });
  (inv.bls || []).forEach(function (x) { logsBy[x.n] = x.logs || 0; });
  var pxHT = inv.prixHT || 0;
  /* page 2 : attachement */
  h += '<div class="page">' + invHead(inv, '<div><b>ARRETEE LE :</b> ' + esc(dmy(inv.date)) + '</div><div><b>PROJET :</b> ' + esc(inv.name) + '</div>') +
    '<table><thead><tr><th>Code article</th><th>Désignation</th><th>DIMENSION</th><th>BLOC</th><th>QUANTITE</th><th>P%</th><th>PRIX</th><th>MONTANT</th></tr></thead><tbody>';
  inv.lines.forEach(function (l) {
    sum += l.amt;
    h += '<tr><td style="text-align:left">' + esc(l.code) + '</td><td style="text-align:left">' + esc(l.desig) + '</td><td>' + esc(l.dim) + '</td><td>' + esc(l.blocs) +
      '</td><td class="r">' + qf(l.qty) + '</td><td class="r">' + fmt(l.pct, 0) + '</td><td class="r">' + fmt(l.price) + '</td><td class="r">' + fmt(l.amt) + '</td></tr>';
  });
  sum = r2(sum);
  h += '<tr class="tot"><td colspan="7" class="r">TOTAL</td><td class="r">' + fmt(sum) + '</td></tr></tbody></table>' +
    '<p>Le montant total de la présente attachement :<br><b>' + esc(montantLettres(sum)) + '</b></p></div>';

  if (inv.det) {
    var cl = String(inv.client || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 2).join(' — ');
    /* page 3 : FACTURE REAL */
    var s3 = 0;
    h += '<div class="page"><div class="big">FACTURE REAL — SITUATION DES TRAVAUX N° ' + esc(inv.n) + '</div><div><b>' + esc(who) + '</b></div>' +
      '<div><b>DOIT AU :</b> ' + esc(cl) + '</div>' +
      '<div><b>PROJET :</b> ' + esc(inv.name) + ' | Valeur d\'un logement : ' + fmt(pxHT) + ' DA (HT)</div>' +
      '<div style="text-align:right;font-weight:bold">ARRETEE LE ' + esc(dmy(inv.date)) + ' &nbsp; N° ' + esc(inv.n) + '</div>' +
      '<table><thead><tr><th>Code article</th><th>Désignation</th><th>DIMENSION</th><th>BLOC</th><th>NB LOGEMENTS</th><th>PRIX / LOGEMENT</th><th>P%</th><th>MONTANT</th></tr></thead><tbody>';
    inv.det.forEach(function (d) {
      var nbl = 0, ok = true; d.bq.forEach(function (x) { if (logsBy[x.n] > 0) nbl += logsBy[x.n]; else ok = false; });
      s3 += d.amt;
      h += '<tr><td style="text-align:left">' + esc(d.code) + '</td><td style="text-align:left">' + esc(d.desig) + '</td><td>' + esc(d.dim) + '</td><td>' + esc(d.bq.map(function (x) { return x.n; }).join(', ')) + '</td>' +
        (ok && nbl > 0 && pxHT > 0 ? '<td class="r">' + fmt(nbl) + '</td><td class="r">' + fmt(pxHT) + '</td><td class="r">' + fmt(d.amt * 100 / (nbl * pxHT)) + '</td>' : '<td class="r">—</td><td class="r">—</td><td class="r">—</td>') +
        '<td class="r">' + fmt(d.amt) + '</td></tr>';
    });
    s3 = r2(s3);
    h += '<tr class="tot"><td colspan="7" class="r">TOTAL</td><td class="r">' + fmt(s3) + '</td></tr></tbody></table>' +
      '<p>Le montant total de la présente facture :<br><b>' + esc(montantLettres(s3)) + '</b></p></div>';

    /* page 4 : avancement par bloc */
    var tq = [0, 0, 0], miss = false;
    h += '<div class="page"><div class="big">' + esc(inv.name) + '</div><div><b>' + esc(who) + '</b></div><div class="big" style="text-align:center">' + esc(inv.titre || '') + '</div>' +
      '<table><thead><tr><th rowspan="2">BLOC</th><th rowspan="2">N°/LOG</th><th colspan="2">PRECEDENT</th><th colspan="2">MENSUEL</th><th colspan="2">CUMULE</th></tr>' +
      '<tr><th>%</th><th>QUANTITE</th><th>%</th><th>QUANTITE</th><th>%</th><th>QUANTITE</th></tr></thead><tbody>';
    (inv.bls || []).forEach(function (x) {
      var lg = x.logs || 0, vals = [x.prev, r2(x.cum - x.prev), x.cum], c = '';
      vals.forEach(function (amt, j) {
        if (lg > 0 && pxHT > 0) { var q = amt / pxHT; tq[j] += q; c += '<td class="r">' + fmt(q * 100 / lg) + '%</td><td class="r">' + fmt(q) + '</td>'; }
        else { miss = true; c += '<td class="r">—</td><td class="r">—</td>'; }
      });
      h += '<tr><td>' + esc(x.n) + '</td><td class="r">' + (lg > 0 ? fmt(lg) : '—') + '</td>' + c + '</tr>';
    });
    h += '<tr class="tot"><td colspan="2" class="r">S/TOTAL</td>' + tq.map(function (q) {
      return '<td class="r">' + (inv.nb > 0 ? fmt(q * 100 / inv.nb) + '%' : '—') + '</td><td class="r">' + fmt(q) + '</td>';
    }).join('') + '</tr></tbody></table>' +
      (miss ? '<p class="noprint" style="color:#c0392b">⚠ Nombre de logements manquant pour certains blocs (colonne « Logements » de l\'étape 3).</p>' : '') + '</div>';

    /* page 5 : rapport des travaux réalisés */
    var allBl = [], seen = {};
    inv.det.forEach(function (d) { d.bq.forEach(function (x) { if (!seen[x.n]) { seen[x.n] = 1; allBl.push(x.n); } }); });
    h += '<div class="page rep"><div class="ttl">RAPPORT DES TRAVAUX RÉALISÉS — SITUATION N° ' + esc(inv.n) + '</div>' +
      '<div><b>' + esc(who) + '</b></div><div><b>PROJET :</b> ' + esc(inv.code) + ' — ' + esc(inv.name) + '</div><div><b>ARRETEE AU ' + esc(dmy(inv.date)) + '</b></div>' +
      '<p style="margin-top:10px">Au cours de la présente situation (N° ' + esc(inv.n) + ', arrêtée au ' + esc(dmy(inv.date)) + '), les travaux réalisés par ' + esc(who || 'le sous-traitant') +
      ' sur le projet ' + esc(inv.name) + ' ont porté sur ' + inv.det.length + ' type' + (inv.det.length > 1 ? 's' : '') + ' d\'élément et sur ' + allBl.length + ' bloc' + (allBl.length > 1 ? 's' : '') +
      ' (' + (allBl.length > 1 ? 'blocs ' : 'bloc ') + esc(blocsTxt(allBl)) + ').</p>';
    inv.det.forEach(function (d) {
      var tot = 0, gq = [], mp = {};
      d.bq.forEach(function (x) { tot += x.q; var key = qf(x.q); if (!mp[key]) { mp[key] = { q: x.q, bl: [] }; gq.push(mp[key]); } mp[key].bl.push(x.n); });
      var bl = d.bq.map(function (x) { return x.n; });
      h += '<h4>' + esc(d.code) + ' — ' + esc(d.desig) + ' (' + esc(d.dim) + ')</h4>' +
        '<p>Les phases de ' + esc(joinEt(d.ph.map(function (x) { return x.toLowerCase(); }))) + ' ont été réalisées dans ' + esc(blPrefix(bl)) + ', soit ' + esc(qu(tot)) + ' pour un montant de ' + fmt(d.amt) + ' DA.</p>' +
        (gq.length === 1 ? '<p>La quantité est de ' + esc(qu(gq[0].q)) + ' par bloc.</p>'
          : '<p>Détail des quantités par bloc : ' + gq.map(function (g2) { return esc(qu(g2.q)) + ' dans ' + esc(blPrefix(g2.bl)); }).join(' ; ') + '.</p>');
    });
    h += '<p style="margin-top:12px"><b>Le montant total des travaux de cette situation s\'élève à ' + fmt(s3) + ' DA.</b></p></div>';

    /* page 6 : archive des opérations facturées */
    var s6 = 0;
    h += '<div class="page sm"><div class="ttl">ARCHIVE DES OPÉRATIONS FACTURÉES</div><div><b>' + esc(who) + '</b></div><div><b>PROJET :</b> ' + esc(inv.name) + '</div><div><b>ARRETEE AU ' + esc(dmy(inv.date)) + '</b></div>' +
      '<table style="margin-top:8px"><thead><tr><th>N° FACT.</th><th>DATE</th><th>BLOC</th><th>CODE</th><th>DESIGNATION</th><th>DIMENSION</th><th>PHASE</th><th>%</th><th>QTE</th><th>PRIX</th><th>MONTANT</th></tr></thead><tbody>';
    (inv.ops || []).forEach(function (o) {
      var l = lineMap[o.c + '|' + o.p] || {}; s6 += o.a;
      h += '<tr><td>' + esc(inv.n) + '</td><td>' + esc(dmy(inv.date)) + '</td><td>' + esc(o.b) + '</td><td style="text-align:left">' + esc(o.c) + '</td><td style="text-align:left;white-space:normal">' + esc(l.desig || '') + '</td><td>' + esc(l.dim || '') +
        '</td><td>' + esc(String(o.p).toUpperCase()) + '</td><td class="r">' + fmt(l.pct || 0, 0) + '</td><td class="r">' + qf(o.q) + '</td><td class="r">' + fmt(l.price || 0) + '</td><td class="r">' + fmt(o.a) + '</td></tr>';
    });
    h += '<tr class="tot"><td colspan="10" class="r">TOTAL</td><td class="r">' + fmt(r2(s6)) + '</td></tr></tbody></table></div>';
  }
  $('invoice').innerHTML = h;
}

/* ---------- facture : format du programme (aperçu + PDF) ---------- */
function gw() {
  var o = {};
  if (S.view && S.view.groups) S.view.groups.forEach(function (g) { g.members.forEach(function (m) { o[m] = g.w; o[S.code + '-' + m] = g.w; }); });
  return o;
}
function renderInvoice(inv, draft) {
  var el = $('invoice'); el.classList.add('fxif');
  var doc = MY.pdfDoc(MY.invHTML(inv, draft, gw()), MY.PDF_CSS + MY.SCREEN_CSS, '');
  var f = document.createElement('iframe'); f.className = 'fxf';
  var fit = function () { try { f.style.height = (f.contentDocument.documentElement.scrollHeight + 8) + 'px'; } catch (e) { f.style.height = '1200px'; } };
  f.addEventListener('load', fit);
  el.innerHTML = ''; el.appendChild(f); f.srcdoc = doc;
}
function openFile_(r) {
  try { if (window.tekyaNative && window.tekyaNative.open && r.path) window.tekyaNative.open(r.path); else if (r.url) window.open(r.url, '_blank'); } catch (e) {}
}
function pdfStore_() { return (N && N.get('fx-pdf')) || {}; }
function savePdf(inv) {
  if (!N) return Promise.reject(new Error('Module PDF indisponible'));
  var pre = inv.code + ' - Situation ' + MY.n2(inv.n) + ' - ', name = pre + inv.date;
  return Promise.resolve(N.pdf(MY.pdfDoc(MY.invHTML(inv, false, gw()), MY.PDF_CSS, name), inv.code, name, { root: 'FACTURES', replacePrefix: pre })).then(function (r) {
    r = r || {};
    var o = pdfStore_(); (o[inv.code] = o[inv.code] || {})[inv.n] = { path: r.path, url: r.url }; N.set('fx-pdf', o);
    openFile_(r);
    return { folder: 'Documents\\TEKYA\\FACTURES\\' + inv.code, name: (r.name || name), url: r.url, path: r.path };
  });
}

/* ---------- facture « société mère » (par bloc et par article, chaque article = 100 %) ---------- */
function mereHTML(m, inv, draft) {
  var t = inv.t || {}, pct = function (x) { return fmt(x, 2) + ' %'; }, e = MY.esc, dte = MY.dmy(inv.date), n = MY.n2(inv.n);
  var cl = e(String(inv.client || '').trim()), em = e(String(inv.emetteur || '').trim()), pj = e(inv.name || inv.code), P = [];
  var dr = draft ? '<div class="draft">BROUILLON</div>' : '';
  var sg = function (a) { return '<table class="sg" style="width:100%"><tr>' + a.map(function (x) { return '<td>' + (x.indexOf('<br>') >= 0 ? x : e(x)) + '</td>'; }).join('') + '</tr></table>'; };
  P.push('<div class="page">' + dr + '<div class="st" style="text-align:center">RAPPORT DE SITUATION — SOUS-TRAITANT</div><table class="sm">' +
    [['NOM DU PROJET', pj], ['LIEU DU PROJET', ''], ['SOUS-TRAITANT', em.split('\n')[0]], ['TACHE DU SOUS-TRAITANT', 'F/P TRAVAUX PVC ALUMINIUM'], ['N° SITUATION', n], ['DATE DE SITUATION', dte],
     ['DATE DE CONTRAT', ''], ['DATE DEBUT DES TRAVAUX', ''], ['DATE FIN DES TRAVAUX', ''], ['DELAIS DE REALISATION', ''], ['MONTANT DU CONTRAT (HT)', fmt(m.tot.contract)]]
      .map(function (r) { return '<tr><td class="l" style="width:35%"><b>' + r[0] + '</b></td><td class="l">' + r[1] + '</td></tr>'; }).join('') + '</table>' +
    '<div class="st">INFORMATION DU SOUS-TRAITANT</div><div class="cl" style="white-space:pre-wrap">' + em + '</div>' +
    sg(['DIR. PROJET', 'ETABLI PAR', 'DIR. OFFICE TECHNIQUE', 'DIR. DE LA COMPTA.']) + '</div>');
  var L = function (lab, c, p, a, b) { return '<tr' + (b ? ' class="tot"' : '') + '><td class="l">' + lab + '</td><td class="r">' + fmt(c) + '</td><td class="r">' + fmt(p) + '</td><td class="r">' + fmt(a) + '</td></tr>'; };
  var exL = {avance: 'AVANCE', assurance: 'ASSURANCE', restauration: 'RESTAURATION', penalite: 'PENALITES', penaliteSec: 'PENALITE SECURITE', magasin: 'FOURNITURE MAGASIN'}, ex = '', exT = 0, exC = 0, exP = 0;
  Object.keys(exL).forEach(function (k) { var a = (t.exAct || {})[k] || 0; exT += a; exC += (t.exCum || {})[k] || 0; exP += (t.exPrev || {})[k] || 0; ex += L(exL[k], (t.exCum || {})[k] || 0, (t.exPrev || {})[k] || 0, a); });
  P.push('<div class="page">' + dr + '<div class="cl" style="white-space:pre-wrap">' + cl + '</div><div class="st" style="text-align:center">SITUATION DU SOUS-TRAITANT N° ' + n + ' — ' + dte + '</div>' +
    '<div class="pj"><b>PROJET :</b> ' + pj + '</div><div class="pj"><b>SOUS-TRAITANT :</b> <span style="white-space:pre-wrap">' + em + '</span></div>' +
    '<table><thead><tr><th class="l">1. SITUATION (HT)</th><th>MONTANT CUMULE</th><th>MONTANT PRECEDENT</th><th>MONTANT DU MOIS</th></tr></thead><tbody>' +
    L('1.01 PRODUCTION HT', t.cum, t.prevCum, t.act) + L('1.04 TRAVAUX SUPPLEMENTAIRES', t.suppCum, 0, t.suppAct) + L('1.08 SIT. ACTUELLE', t.baseCum, t.basePrev, t.base, 1) +
    L('1.09 TVA ' + fmt(t.tvaPct, 0) + ' %', t.tvaCum, t.tvaPrev, t.tva) + L('TOTAL TTC', t.ttcCum, t.ttcPrev, t.ttc, 1) +
    '<tr class="sec"><td class="l" colspan="4"><b>2. RETENUES</b></td></tr>' + ex + L('% ' + fmt(t.retPct, 0) + ' CAUTION DE GARANTIE TTC', t.retCum, t.retPrev, t.retAct) +
    L('TOTAL RETENUES', exC + (t.retCum || 0), exP + (t.retPrev || 0), exT + (t.retAct || 0), 1) + '</tbody></table>' +
    '<div class="wd"><b>MONTANT A PAYER POUR LA PRESENTE SITUATION : ' + fmt(t.net) + ' DA</b><br>' + e(MY.dinars(t.net)) + '</div>' +
    sg(['SOUS-TRAITANT', 'CHEF DE CHANTIER', 'DIR. OFFICE TECHNIQUE']) + sg(['DIR. REGIONAL - GERANT', 'VERIF. ET APPROBATION', 'GERANT']) + '</div>');
  var rc = '<tr class="tot"><td></td><td class="l">TOTAL GENERAL</td><td>' + pct(m.tot.pCum) + '</td><td class="r">' + fmt(m.tot.contract) + '</td><td class="r">' + fmt(m.tot.prev) + '</td><td class="r">' + fmt(m.tot.month) + '</td><td class="r">' + fmt(m.tot.cum) + '</td></tr>';
  m.tasks.forEach(function (x) { rc += '<tr><td>' + x.id + '</td><td class="l">' + e(x.label) + '</td><td>' + pct(x.pCum) + '</td><td class="r">' + fmt(x.contract) + '</td><td class="r">' + fmt(x.prev) + '</td><td class="r">' + fmt(x.month) + '</td><td class="r">' + fmt(x.cum) + '</td></tr>'; });
  P.push('<div class="page">' + dr + '<div class="st">RECAP GENERALE — SITUATION N° ' + n + ' — ' + dte + '</div><div class="pj"><b>CHANTIER :</b> ' + pj + '</div>' +
    '<table><thead><tr><th>N°</th><th>DESIGNATION</th><th>REALISATION %</th><th>MONTANT DE CONTRAT</th><th>MONTANT PRECEDENT</th><th>MONTANT MOIS</th><th>MONTANT CUMULE</th></tr></thead><tbody>' + rc + '</tbody></table>' +
    sg(['SOUS-TRAITANT', 'CHEF DE CHANTIER', 'OFFICE TECHNIQUE']) + '</div>');
  m.tasks.forEach(function (x) {
    if (!x.rows.length) return;
    var d2 = dte, lg = '<br>';
    P.push('<div class="page">' + dr + '<div class="pj"><b>CHANTIER :</b> ' + pj + '</div><div class="pj"><b>SOUS-TRAITANT :</b> ' + em.split('\n')[0] + '</div>' +
      '<div class="st" style="text-align:center;border:2px solid #444;background:#e3e6e9;padding:6px;margin:12px 0">ATTACHEMENT N° ' + n + ' ARRETE AU ' + d2 + '</div>' +
      '<table style="font-size:12px"><thead><tr><th colspan="5" style="background:#cfd5da;font-size:12.5px">' + e(x.label).replace(/ \/ /g, '<br>') + '</th></tr>' +
      '<tr><th>BLOC</th><th>Nombre de<br>Logements</th><th>Précédant</th><th>Dans le Mois</th><th>Cumulé</th></tr></thead><tbody>' +
      x.rows.map(function (r) { return '<tr><td>' + e(r.n) + '</td><td>' + fmt(r.logs, 0) + '</td><td>' + fmt(r.pPrev, 2) + '%</td><td>' + fmt(r.pCum - r.pPrev, 2) + '%</td><td>' + fmt(r.pCum, 2) + '%</td></tr>'; }).join('') +
      '<tr class="tot"><td colspan="2">S/TOTAL</td><td>' + fmt(x.pPrev, 2) + '%</td><td>' + fmt(x.pCum - x.pPrev, 2) + '%</td><td>' + fmt(x.pCum, 2) + '%</td></tr></tbody></table>' +
      sg(['Sous-traitant<br>' + em.split('\n')[0], 'CONDUCTEUR DE TRAVAUX', 'INGENIEUR DE SUIVI']) + sg(['Service Technique', 'Chef de projet']) + '</div>');
  });
  var blank = function (ti) { var r = ''; for (var i = 0; i < 8; i++) r += '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr>'; return '<table class="sm"><thead><tr><th colspan="6" class="l">' + ti + '</th></tr><tr><th>DATE</th><th class="l">DESIGNATION</th><th>UNIT</th><th>Q</th><th>P/U</th><th>TOTAL (DA)</th></tr></thead><tbody>' + r + '<tr class="tot"><td colspan="5" class="r">GENERAL TOTAL</td><td></td></tr></tbody></table>'; };
  P.push('<div class="page">' + dr + '<div class="pj"><b>CHANTIER :</b> ' + pj + ' — <b>SITUATION N° :</b> ' + n + ' — <b>DATE :</b> ' + dte + '</div>' + blank('RECAPITULATIF DES RESTAURATION') + blank('RECAPITULATIF DES PENALITES') + blank('RECAPITULATIF DES MATERIAUX') + blank('MAIN D\'ŒUVRE') + sg(['S/TRAITANT', 'CHEF DE CHANTIER', 'OFFICE TECHNIQUE']) + '</div>');
  return P.join('');
}
function mereData() {
  if (S.shown) {
    var it = (S.sits || []).filter(function (x) { return x.n === S.shown.n; })[0];
    if (!it) return Promise.reject(new Error('Situation introuvable'));
    return call('fx_api_mere', S.code, it.id).then(function (r) { return { m: r.mere, inv: r.inv, draft: false }; });
  }
  if (S.view && S.view.mere && S.view.inv) return Promise.resolve({ m: S.view.mere, inv: S.view.inv, draft: true });
  return Promise.reject(new Error('Calculez ou affichez d\'abord une situation.'));
}
$('btnMere').onclick = function () {
  busy(true);
  mereData().then(function (o) {
    var el = $('invoice'); el.classList.add('fxif');
    var f = document.createElement('iframe'); f.className = 'fxf';
    f.addEventListener('load', function () { try { f.style.height = (f.contentDocument.documentElement.scrollHeight + 8) + 'px'; } catch (e) { f.style.height = '1200px'; } });
    el.innerHTML = ''; el.appendChild(f); f.srcdoc = MY.pdfDoc(mereHTML(o.m, o.inv, o.draft), MY.PDF_CSS + MY.SCREEN_CSS, '');
    busy(false); $('secInv').scrollIntoView();
  }).catch(fail);
};
$('btnMerePdf').onclick = function () {
  if (!S.shown) return msg('Affichez d\'abord une situation enregistrée (boutons N° …).', true);
  busy(true);
  mereData().then(function (o) {
    var inv = o.inv, pre = inv.code + ' - MERE Situation ' + MY.n2(inv.n) + ' - ', name = pre + inv.date;
    return Promise.resolve(N.pdf(MY.pdfDoc(mereHTML(o.m, inv, false), MY.PDF_CSS, name), inv.code, name, { root: 'FACTURES', replacePrefix: pre })).then(function (r) {
      r = r || {}; openFile_(r); busy(false); msg('PDF société mère enregistré : Documents\\TEKYA\\FACTURES\\' + inv.code + ' / ' + (r.name || name));
    });
  }).catch(fail);
};
function trashPdf(n) {
  var o = pdfStore_(), p = o[S.code] && o[S.code][n];
  if (!p || !p.path || !window.tekyaNative) return Promise.resolve({ count: 0 });
  return Promise.resolve(window.tekyaNative.trash(p.path)).then(function () { delete o[S.code][n]; N.set('fx-pdf', o); return { count: 1 }; });
}
/* ---------- montant en lettres (français) ---------- */
function frInt(n) {
  if (n === 0) return 'zéro';
  var u = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
  var t = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
  function b100(x, fin) {
    if (x < 20) return u[x];
    var d = Math.floor(x / 10), r = x % 10;
    if (d === 7) return 'soixante' + (r === 1 ? ' et ' : '-') + u[10 + r];
    if (d === 9) return 'quatre-vingt-' + u[10 + r];
    if (d === 8) return r === 0 ? 'quatre-vingt' + (fin ? 's' : '') : 'quatre-vingt-' + u[r];
    if (r === 0) return t[d];
    return t[d] + (r === 1 ? ' et ' : '-') + u[r];
  }
  function b1000(x, fin) {
    var h = Math.floor(x / 100), r = x % 100, s = '';
    if (h > 0) { s = h === 1 ? 'cent' : u[h] + ' cent'; if (r === 0 && fin && h > 1) s += 's'; }
    if (r > 0) s += (s ? ' ' : '') + b100(r, fin);
    return s;
  }
  var g = Math.floor(n / 1e9), m = Math.floor(n / 1e6) % 1000, k = Math.floor(n / 1e3) % 1000, rest = n % 1000, p = [];
  if (g) p.push(b1000(g, true) + ' milliard' + (g > 1 ? 's' : ''));
  if (m) p.push(b1000(m, true) + ' million' + (m > 1 ? 's' : ''));
  if (k) p.push(k === 1 ? 'mille' : b1000(k, false) + ' mille');
  if (rest) p.push(b1000(rest, true));
  return p.join(' ');
}
function montantLettres(x) {
  var c = Math.round(Math.abs(x) * 100), di = Math.floor(c / 100), ce = c % 100;
  var s = frInt(di) + (di >= 1e6 && di % 1e6 === 0 ? ' de' : '') + ' dinar' + (di > 1 ? 's' : '') + ' algérien' + (di > 1 ? 's' : '');
  if (ce) s += ' et ' + frInt(ce) + ' centime' + (ce > 1 ? 's' : '');
  return (x < 0 ? 'moins ' : '') + s.charAt(0).toUpperCase() + s.slice(1);
}
/* ---------- Rapport tous projets (FR / TR) : sections 1 et 2 ---------- */
var PH_TR = ['Montaj', 'Cam', 'Ayar', 'Teslim'];
function bi(fr, tr) { return esc(fr) + '<br><span style="font-weight:normal">' + esc(tr) + '</span>'; }
function renderReport(list) {
  var h = '';
  list.forEach(function (p) {
    var c = p.cfg, tp = 0, tq = 0, tpart = 0, tw = 0, tv = 0, tk = [0, 0, 0, 0];
    h += '<div class="page sm" style="font-size:11px"><div class="ttl">PROJET : ' + esc(p.code) + ' — ' + esc(p.name) + '<br>PROJE : ' + esc(p.code) + ' — ' + esc(p.name) + '</div>';
    if (p.errors && p.errors.length) h += '<div style="color:#c0392b">⚠ ' + p.errors.map(esc).join(' | ') + '</div>';
    h += '<h4>1) ' + esc('Valeur du projet et phases') + ' / ' + esc('Proje değeri ve aşamalar') + '</h4>' +
      '<table><tr><th>' + bi('Nombre de logements', 'Konut sayısı') + '</th><th>' + bi('Valeur du logement (TTC)', 'Konut değeri (KDV dahil)') + '</th><th>' + bi('TVA %', 'KDV %') +
      '</th><th>' + bi('Valeur TTC', 'Toplam değer (KDV dahil)') + '</th><th>' + bi('Valeur HT', 'Toplam değer (KDV hariç)') + '</th></tr>' +
      '<tr><td class="r">' + fmt(c.nb, 0) + '</td><td class="r">' + fmt(c.prix) + '</td><td class="r">' + fmt(c.tva) + '</td><td class="r">' + fmt(p.value.ttc) + '</td><td class="r">' + fmt(p.value.ht) + '</td></tr></table>' +
      '<table><tr><th>' + bi('Phase', 'Aşama') + '</th><th>' + bi('% de la valeur', 'Değer %') + '</th><th>' + bi('Valeur HT', 'Değer (KDV hariç)') + '</th></tr>';
    PH.forEach(function (n, k) {
      tp += Number(c.pct[k]) || 0;
      h += '<tr><td style="text-align:left"><b>' + n + ' / ' + PH_TR[k] + '</b></td><td class="r">' + fmt(c.pct[k]) + '</td><td class="r">' + fmt(p.value.ht * c.pct[k] / 100) + '</td></tr>';
    });
    h += '<tr class="tot"><td>Total / Toplam</td><td class="r">' + fmt(tp) + '</td><td class="r">' + fmt(p.value.ht) + '</td></tr></table>' +
      '<h4>2) ' + esc('Éléments : prix de référence et poids') + ' / ' + esc('Elemanlar: referans fiyat ve ağırlık') + '</h4>' +
      '<table><thead><tr><th>' + bi('Élément', 'Eleman') + '</th><th>' + bi('Dimensions', 'Ölçüler') + '</th><th>' + bi('Qté totale', 'Toplam adet') + '</th><th>' + bi('Prix de référence', 'Referans fiyat') +
      '</th><th>' + bi('Part Pose fixe', 'Sabit montaj payı') + '</th><th>' + bi('Part de Pose', 'Montaj payı') + '</th><th>' + bi('Poids %', 'Ağırlık %') +
      '</th><th>' + bi('Prix pièce HT', 'Birim fiyat HT') + '</th><th>' + bi('Prix pièce TTC', 'Birim fiyat KDV dahil') + '</th><th>' + bi('Valeur HT', 'Değer HT') + '</th>' +
      PH.map(function (n, k) { return '<th>' + bi(n, PH_TR[k]) + '</th>'; }).join('') + '</tr></thead><tbody>';
    p.groups.forEach(function (g) {
      var lbl = g.members.length > 1 ? g.short + ' (' + g.members.join(' + ') + ')' : g.members[0];
      tq += g.qtot; tpart += g.part; tw += g.w; tv += g.valHT; g.ph.forEach(function (x, k) { tk[k] += x; });
      h += '<tr><td style="text-align:left"><b>' + esc(lbl) + '</b></td><td>' + esc(g.dim) + '</td><td class="r">' + fmt(g.qtot, 0) + '</td><td class="r">' + (g.ref === '' ? '' : fmt(g.ref)) +
        '</td><td class="r">' + (g.fixed === '' ? '' : fmt(g.fixed)) + '</td><td class="r">' + fmt(g.part, 4) + '</td><td class="r">' + fmt(g.w, 4) + '</td><td class="r">' + fmt(g.priceHT, 2) +
        '</td><td class="r">' + fmt(g.priceTTC, 2) + '</td><td class="r">' + fmt(g.valHT) + '</td>' + g.ph.map(function (x) { return '<td class="r">' + fmt(x) + '</td>'; }).join('') + '</tr>';
    });
    h += '<tr class="tot"><td colspan="2">Total / Toplam</td><td class="r">' + fmt(tq, 0) + '</td><td></td><td></td><td class="r">' + fmt(tpart, 4) + '</td><td class="r">' + fmt(tw, 4) +
      '</td><td></td><td></td><td class="r">' + fmt(tv) + '</td>' + tk.map(function (x) { return '<td class="r">' + fmt(x) + '</td>'; }).join('') + '</tr></tbody></table></div>';
  });
  $('invoice').classList.remove('fxif');
  $('invoice').innerHTML = h;
}
/* barre d'actions du rapport : imprimer (ordinateur) + PDF A4 paysage enregistré dans Drive (mobile) */
var RPT_N = 0;
function reportBar_(n, url) {
  RPT_N = n;
  $('warns').innerHTML = '<div class="row" style="margin:0 0 8px">' +
    '<button class="pri" onclick="window.print()">🖨 Imprimer / Yazdır (' + n + ')</button>' +
    '<button class="pri" onclick="window.fxReportPdf()">📄 PDF / PDF kaydet</button>' +
    (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener" style="color:var(--acc);font-weight:700;font-size:17px;padding:6px 4px">⬇ Ouvrir le PDF / PDF\'yi aç</a>' : '') +
    '</div>';
}
window.fxReportPdf = function () {
  if (S.busy) return;
  busy(true); msg('… Création du PDF / PDF hazırlanıyor');
  var css = '@page{size:A4 landscape;margin:8mm}' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#111;margin:0}' +
    'table{border-collapse:collapse;width:100%;margin-bottom:6px;font-size:9px}' +
    'th,td{border:1px solid #999;padding:2px 4px;text-align:center}th{background:#e9eef2}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    'td.r{text-align:right}.tot td{font-weight:bold}' +
    '.ttl{text-align:center;font-weight:bold;font-size:12px;border:1px solid #111;padding:4px;margin-bottom:6px}' +
    'h4{margin:8px 0 3px;font-size:11px}.page{page-break-after:always}.page:last-child{page-break-after:auto}.noprint{display:none}';
  var name = 'RAPPORT PROJETS ' + new Date().toLocaleString('sv').slice(0, 16).replace(':', '');
  Promise.resolve(N.pdf(MY.pdfDoc($('invoice').innerHTML, css, name), 'RAPPORTS', name, { root: 'FACTURES', landscape: true })).then(function (r) {
    r = r || {};
    busy(false); reportBar_(RPT_N, '');
    msg('PDF enregistré : Documents\\TEKYA\\FACTURES\\RAPPORTS / ' + (r.name || name));
    openFile_(r);
  }).catch(fail);
};
window.fxReportAll = function () {
  setLand_(true);
  S.code = ''; S.edit = null; S.view = null; S.st = null; S.shown = null;
  ['secCfg', 'secEl', 'secBl', 'secEx', 'secSit'].forEach(function (id) { $(id).hidden = true; });
  $('secInv').hidden = false; $('invoice').innerHTML = ''; $('warns').innerHTML = '';
  $('fxTitle').textContent = 'Rapport / Rapor';
  fxRoot().hidden = false; fxRoot().scrollTop = 0;
  document.body.classList.add('fx-open'); document.documentElement.classList.add('fx-open');
  busy(true);
  call('fx_api_reportAll').then(function (list) {
    busy(false);
    if (!list.length) return msg('Aucun projet avec données enregistrées.', true);
    renderReport(list);
    reportBar_(list.length, '');
    msg(list.length + ' projet(s)');
  }).catch(fail);
};
/* ---------- FACTURE À L'ENVERS : cumuls par bloc et par article (facture société mère) → quantités / % proposés ----------
   Articles : 1 = Pose des éléments à part fixe, 2 = Pose des autres éléments, 3 = Vitrage, 4 = Réglage, 5 = Réception.
   Pose : quantité réalisée = PROPOSER × fraction ; Vitrage / Réglage / Réception : % réalisé uniforme sur les éléments posés.
   Un cumul inférieur au précédent est accepté (situation négative sur la ligne). */
var REV_LAB = ['Art.1 Fenêtre intérieur', 'Art.2 Portes / SDB-WC / cage', 'Art.3 Montage verre', 'Art.4 Accessoires-réglage', 'Art.5 Réception'];
function revInit() {
  if (!S.rev || S.rev.code !== S.code) S.rev = { code: S.code, open: false, mode: 'amt', vals: {}, reset: false, expM: '', expC: '', plan: null };
  return S.rev;
}
function revArt(c, i, k) { return k === 0 ? (c.fixed[c.gi[i]] ? 1 : 2) : k + 2; }
function revC(c, b) {
  var C = [0, 0, 0, 0, 0, 0], i, k;
  for (i = 0; i < c.n; i++) {
    var p = Number(c.price[c.gi[i]]) || 0, q0 = Number(c.prop[b][i]) || 0;
    for (k = 0; k < 4; k++) C[revArt(c, i, k)] += q0 * p * (Number(c.pct[k]) || 0) / 100;
  }
  return C;
}
function revPlan() {
  var R = revInit(), v = S.view, c = v.mctx, plan = [], b, a, i, k;
  for (b = 0; b < v.blocks.length; b++) {
    var has = false, T = [0, 0, 0, 0, 0, 0], C = revC(c, b);
    for (a = 1; a <= 5; a++) {
      var raw = R.vals[b + '|' + a]; if (raw !== undefined && String(raw).trim() !== '') has = true;
      var x = parseNum(raw); T[a] = R.mode === 'pct' ? C[a] * x / 100 : x;
    }
    if (!has) { if (R.reset) plan.push({ b: b, zero: true }); continue; }
    var fr = [0, 0, 0], qty = [], reached = [0, 0, 0, 0, 0, 0], miss = [0, 0, 0, 0, 0, 0], pp = [100, 0, 0, 0];
    for (a = 1; a <= 2; a++) { fr[a] = C[a] > 0 ? Math.min(1, T[a] / C[a]) : 0; reached[a] = fr[a] * C[a]; }
    for (i = 0; i < c.n; i++) qty.push((Number(c.prop[b][i]) || 0) * fr[revArt(c, i, 0)]);
    for (k = 1; k < 4; k++) {
      a = k + 2; var mx = 0;
      for (i = 0; i < c.n; i++) mx += qty[i] * (Number(c.price[c.gi[i]]) || 0) * (Number(c.pct[k]) || 0) / 100;
      if (T[a] > 0 && mx > 0) { pp[k] = num6(Math.min(100, T[a] / mx * 100)); reached[a] = mx * pp[k] / 100; }
    }
    for (a = 1; a <= 5; a++) if (T[a] - reached[a] > 0.005) miss[a] = T[a] - reached[a];
    plan.push({ b: b, T: T, C: C, fr: fr, qty: qty, pp: pp, reached: reached, miss: miss });
  }
  return plan;
}
function revOut() {
  var R = revInit(), v = S.view, plan = R.plan, el = $('revOut'); if (!el) return;
  if (!plan) { el.innerHTML = ''; return; }
  var h = '<table style="width:auto"><tr><th>Bloc</th>' + REV_LAB.map(function (l) { return '<th>' + esc(l) + '</th>'; }).join('') + '<th>Cumul HT</th></tr>', cum = 0, planned = {}, nOk = 0, nMiss = 0;
  plan.forEach(function (p) {
    planned[p.b] = 1;
    if (p.zero) { h += '<tr><td>' + esc(v.blocks[p.b].n) + '</td><td colspan="6" style="color:var(--mut)">remis à zéro</td></tr>'; return; }
    var sum = 0;
    h += '<tr><td><b>' + esc(v.blocks[p.b].n) + '</b></td>';
    for (var a = 1; a <= 5; a++) {
      sum += p.reached[a];
      h += '<td class="n' + (p.miss[a] ? ' bd' : '') + '" title="' + (p.miss[a] ? 'Cible ' + fmt(p.T[a]) + ' — non atteignable : manque ' + fmt(p.miss[a]) : '') + '">' + (p.T[a] > 0 || p.reached[a] > 0 ? fmt(p.reached[a]) : '—') + (p.miss[a] ? ' ⚠' : '') + '</td>';
      if (p.miss[a]) nMiss++; else nOk++;
    }
    h += '<td class="n"><b>' + fmt(sum) + '</b></td></tr>';
    cum += sum;
  });
  v.blocks.forEach(function (bl, b) { if (!planned[b]) cum += Number(bl.amt) || 0; });
  var prevCum = Number(v.totals.prevCum) || 0, mois = cum - prevCum;
  h += '</table><div class="info"><span>Cumul HT proposé : <b>' + fmt(cum) + '</b></span><span>Cumul précédent HT : <b>' + fmt(prevCum) + '</b></span><span>Montant du mois HT proposé : <b class="ok">' + fmt(mois) + '</b></span></div>';
  var eM = parseFloat(String(R.expM).replace(/\s/g, '').replace(',', '.')), eC = parseFloat(String(R.expC).replace(/\s/g, '').replace(',', '.'));
  var cmp = function (lab, val, ex) { var d = val - ex; return '<span class="' + (Math.abs(d) < 0.05 ? 'ok' : 'bd') + '">' + lab + ' attendu ' + fmt(ex) + ' → écart ' + fmt(d) + '</span>'; };
  if (isFinite(eM) || isFinite(eC)) h += '<div class="info">' + (isFinite(eM) ? cmp('Mois', mois, eM) : '') + (isFinite(eC) ? cmp('Cumul', cum, eC) : '') + '</div>';
  if (nMiss) h += '<div class="warn" style="margin-top:8px">⚠ Cases rouges : la cible dépasse la valeur disponible du bloc / de l\'article dans ce projet (ou Vitrage/Réglage/Réception dépassent la Pose réalisée). La valeur atteinte maximale est proposée.</div>';
  el.innerHTML = h;
}
function renderRev() {
  var R = revInit(), el = $('rev'); if (!el) return;
  el.hidden = !R.open; if (!R.open) return;
  var v = S.view, c = v.mctx;
  var h = '<div style="border:1px solid var(--acc);border-radius:10px;padding:12px;margin:10px 0"><h2 style="margin:0 0 6px">Facture à l\'envers</h2>' +
    '<div class="hint">Saisissez, par bloc et par article, le <b>cumul</b> de l\'attachement de la société mère (ligne vide = rien pour cet article). Le programme propose les quantités (Pose) et les % (Vitrage / Réglage / Réception) qui donnent ces cumuls, puis vous les appliquez et vérifiez la facture. Un cumul inférieur au précédent est accepté.</div>' +
    '<div class="row" style="margin:0 0 8px"><label style="margin:0;display:inline">Saisie en :</label><select onchange="FX.revMode(this.value)"><option value="amt"' + (R.mode === 'amt' ? ' selected' : '') + '>Montants cumulés HT</option><option value="pct"' + (R.mode === 'pct' ? ' selected' : '') + '>% cumulés de l\'article</option></select>' +
    '<label style="margin:0 0 0 12px;display:inline">Mois HT attendu :</label><input type="text" style="width:150px" value="' + esc(R.expM) + '" onchange="FX.revExp(\'expM\',this.value)">' +
    '<label style="margin:0 0 0 12px;display:inline">Cumul HT attendu :</label><input type="text" style="width:150px" value="' + esc(R.expC) + '" onchange="FX.revExp(\'expC\',this.value)">' +
    '<label style="margin:0 0 0 12px;display:inline;color:var(--tx)"><input type="checkbox"' + (R.reset ? ' checked' : '') + ' onchange="FX.revReset(this.checked)" style="margin-right:6px">Remettre à zéro les blocs non saisis</label></div>' +
    '<div class="row" style="margin:0 0 8px"><textarea id="fx_revPaste" rows="2" style="width:min(520px,100%)" placeholder="Coller des lignes : bloc ; art.1 ; art.2 ; art.3 ; art.4 ; art.5 (tabulation ou ;)"></textarea><button onclick="FX.revPaste()">Remplir depuis le texte collé</button><button onclick="FX.revFill()">Lire le cumul actuel</button></div>' +
    '<div class="wrap" style="max-height:340px"><table style="width:auto"><tr><th>Bloc</th><th>Logts</th>' + REV_LAB.map(function (l) { return '<th>' + esc(l) + '</th>'; }).join('') + '</tr>';
  v.blocks.forEach(function (bl, b) {
    var C = revC(c, b);
    h += '<tr><td><b>' + esc(bl.n) + '</b></td><td class="n">' + fmt(logsOf(bl), 0) + '</td>';
    for (var a = 1; a <= 5; a++) {
      var val = R.vals[b + '|' + a];
      h += '<td><input type="text" inputmode="decimal" id="fx_rv' + b + '_' + a + '" value="' + esc(val === undefined ? '' : val) + '" placeholder="' + (R.mode === 'pct' ? '%' : fmt(C[a], 0)) + '" onchange="FX.revSet(' + b + ',' + a + ',this.value)"></td>';
    }
    h += '</tr>';
  });
  h += '</table></div><div class="row"><button class="pri" onclick="FX.revPropose()">Proposer</button><button class="pri" onclick="FX.revApply()">Appliquer à la situation</button><button onclick="FX.revClose()">Fermer</button></div><div id="fx_revOut" class="wrap" style="margin-top:8px"></div></div>';
  el.innerHTML = h; revOut();
}
function revToggle() { var R = revInit(); R.open = !R.open; renderRev(); }
function revSet(b, a, val) { revInit().vals[b + '|' + a] = val; }
function revMode(m) { var R = revInit(); R.mode = m; R.plan = null; renderRev(); }
function revExp(k, val) { var R = revInit(); R[k] = val; if (R.plan) revOut(); }
function revReset(on) { var R = revInit(); R.reset = !!on; R.plan = null; revOut(); }
function revPaste() {
  var R = revInit(), t = ($('revPaste') || {}).value || '', n = 0;
  t.split(/\r?\n/).forEach(function (line) {
    if (!line.trim()) return;
    var cells = line.split(/\t|;/); if (cells.length < 2) cells = line.trim().split(/\s{2,}/);
    var key = String(cells[0]).trim(), b = -1;
    S.view.blocks.forEach(function (bl, x) { if (String(bl.n) === key) b = x; });
    if (b < 0) return;
    for (var a = 1; a <= 5; a++) { var s = cells[a]; if (s !== undefined) R.vals[b + '|' + a] = String(s).replace('%', '').trim(); }
    n++;
  });
  R.plan = null; renderRev(); msg(n ? n + ' bloc(s) rempli(s).' : 'Aucun bloc reconnu dans le texte collé.', !n);
}
function revFill() {
  var R = revInit(), m = (S.view.mere && S.view.mere.tasks) || [], n = 0;
  R.mode = 'amt'; R.vals = {};
  m.forEach(function (t) { t.rows.forEach(function (x) { S.view.blocks.forEach(function (bl, b) { if (String(bl.n) === String(x.n) && Math.abs(x.cum) > 0.004) { R.vals[b + '|' + t.id] = String(x.cum).replace('.', ','); n++; } }); }); });
  R.plan = null; renderRev(); msg(n + ' valeur(s) lue(s) depuis le cumul actuel.');
}
function revPropose() { var R = revInit(); R.plan = revPlan(); revOut(); if (!R.plan.length) msg('Saisissez au moins une valeur.', true); }
function revApply() {
  var R = revInit(); R.plan = revPlan();
  if (!R.plan.length) { revOut(); return msg('Saisissez au moins une valeur.', true); }
  initSel();
  R.plan.forEach(function (p) {
    var cur = S.st.blocks[p.b], k;
    if (p.zero) { cur.ph = [0, 0, 0, 0]; return; }
    S.sel[p.b] = true;
    cur.off = [0, 1, 2, 3].map(function () { return S.view.items.map(function () { return 0; }); });
    var pp = ensPp(cur);
    cur.ph = [p.fr[1] + p.fr[2] > 0 ? 1 : 0, p.pp[1] > 0 ? 1 : 0, p.pp[2] > 0 ? 1 : 0, p.pp[3] > 0 ? 1 : 0];
    S.view.items.forEach(function (it, i) { pp[0][i] = 100; for (k = 1; k < 4; k++) pp[k][i] = p.pp[k]; putQty(p.b, i, p.qty[i]); });
  });
  markDirty();
  calc(false, function () { R.plan = null; renderRev(); msg('Proposition appliquée : vérifiez le récapitulatif et la facture ci-dessous, puis enregistrez la situation.'); });
}
function revClose() { revInit().open = false; renderRev(); }

var FX = window.FX = {};
FX.bulk = bulk; FX.calc = calc; FX.gridAll = gridAll; FX.setLogs = setLogs; FX.setType = setType; FX.addType = addType; FX.delType = delType; FX.setOff = setOff; FX.setPh = setPh; FX.setPp = setPp;
FX.setQty = setQty; FX.setPct = setPct; FX.setSel = setSel; FX.selAll = selAll; FX.setCur = setCur; FX.copyTo = copyTo; FX.showSit = showSit; FX.togEl = togEl;
FX.rev = revToggle; FX.revSet = revSet; FX.revMode = revMode; FX.revExp = revExp; FX.revReset = revReset; FX.revPaste = revPaste; FX.revFill = revFill; FX.revPropose = revPropose; FX.revApply = revApply; FX.revClose = revClose;

})();

  })();
})();

/* GÉNÉRÉ depuis les modules du programme principal : mêmes documents (factures, contrat, bon de commande). */
'use strict';
(function(){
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
})();
(function(){
const X = window.__X;
  const MY = () => window.__fxMY;
  const W = () => window.__wm || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[\s ]/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const fmt = (n, d) => { d = d == null ? 2 : d; return (Number(n) || 0).toLocaleString('fr-FR', {minimumFractionDigits: d, maximumFractionDigits: d}).replace(/[  ]/g, ' '); };
  const r2 = x => Math.round((x + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100;
  const dmy = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s || ''); };
  const n2 = n => ('0' + Number(n)).slice(-2);
  const today = () => new Date().toLocaleDateString('sv');
  const TITRE = 'SOUS TRAITANT ( POSE FENETRE/PORTE EN PVC)';
  const EXL = {avance: 'AVANCE', assurance: 'ASSURANCE', restauration: 'RESTAURATION', penalite: 'PENALITE', penaliteSec: 'PENALITE SECURITE', magasin: 'FOURNITRURE MAGASIN'};
  const EXK = Object.keys(EXL);
  const EMET = '';

  function run(fn) {
    const a = Array.prototype.slice.call(arguments, 1);
    return new Promise((ok, ko) => {
      try { const r = google.script.run.withSuccessHandler(ok).withFailureHandler(e => ko(e instanceof Error ? e : new Error(e && e.message || String(e)))); r[fn].apply(r, [''].concat(a)); } catch (e) { ko(e); }
    });
  }

  /* ================= calcul de la situation ================= */
  function blankSt(C, D, prev) {
    const n = D.items.length, src = prev && prev.st ? prev.st : null, blocks = {};
    C.blocks.forEach(bn => {
      const x = src && src.blocks && src.blocks[bn] || {};
      blocks[bn] = {
        ph: [0, 1, 2, 3].map(k => x.ph && Number(x.ph[k]) ? 1 : 0),
        off: [0, 1, 2, 3].map(k => D.items.map((_, i) => x.off && x.off[k] && Number(x.off[k][i]) ? 1 : 0)),
        pp: [0, 1, 2, 3].map(k => D.items.map((_, i) => { const v = x.pp && x.pp[k] ? x.pp[k][i] : null; return v == null || v === '' ? 100 : Math.max(0, Math.min(100, num(v))); }))
      };
    });
    const ex = {}; EXK.forEach(k => ex[k] = 0);
    return {date: today(), blocks, supp: 0, ex};
  }
  /* part (en %) déjà facturée aux AUTRES sous-traitants du projet pour une cellule bloc / élément / phase (cumul de leur dernière situation) */
  function shareSum(others, bn, k, i) {
    let sum = 0; const who = [];
    (others || []).forEach(o => {
      const a = o.amtK && o.amtK[bn] && o.amtK[bn][i] && o.amtK[bn][i][k] || 0; if (!(a > 0)) return;
      const b = o.st && o.st.blocks && o.st.blocks[bn], v = b && b.pp && b.pp[k] ? b.pp[k][i] : 100;
      const s = v == null || v === '' ? 100 : Math.max(0, Math.min(100, num(v)));
      sum += s; who.push(o.who + ' ' + fmt(s, 0) + '%');
    });
    return {sum, who};
  }
  function comp(C, D, st, prev, others) {
    const n = D.items.length, pct = C.ph.map(num), errors = [], warn = [], missing = {}, amtK = {}, blocks = [], conf = [];
    const sum = pct.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 100) > 0.001) errors.push('Taux de paiement : somme ' + fmt(sum, 2) + ' au lieu de 100');
    let cum = 0;
    C.blocks.forEach(bn => {
      const b = D.blocks.indexOf(bn); if (b < 0) return;
      const blk = st.blocks[bn], row = []; let bsum = 0, chk = 0;
      for (let i = 0; i < n; i++) {
        const cell = [0, 0, 0, 0], price = num(C.price[D.items[i]]), real = D.real[b][i], prop = D.prop[b][i];
        for (let k = 0; k < 4; k++) {
          if (!blk.ph[k] || blk.off[k][i] || !(real > 0)) continue;
          if (!(price > 0)) { missing[D.items[i]] = 1; continue; }
          cell[k] = r2(real * price * pct[k] / 100 * blk.pp[k][i] / 100); bsum += cell[k];
          const sh = shareSum(others, bn, k, i);
          if (sh.sum > 0 && blk.pp[k][i] + sh.sum > 100 + 1e-9) conf.push('Bloc ' + bn + ' · ' + D.items[i] + ' · ' + C.phN[k] + ' : ' + fmt(blk.pp[k][i], 0) + ' % + ' + sh.who.join(' + ') + ' = ' + fmt(blk.pp[k][i] + sh.sum, 0) + ' % (maximum 100 %)');
        }
        if (real > prop + 1e-9) warn.push('Bloc ' + bn + ' · ' + D.items[i] + ' : réalisé (' + real + ') supérieur au proposé (' + prop + ').');
        row.push(cell);
      }
      for (let k = 0; k < 4; k++) if (blk.ph[k]) chk += pct[k];
      amtK[bn] = row; cum += bsum;
      blocks.push({n: bn, b, amt: r2(bsum), pc: r2(chk), real: D.real[b], prop: D.prop[b]});
    });
    cum = r2(cum);
    if (Object.keys(missing).length) errors.push('Prix manquant dans le contrat : ' + Object.keys(missing).join(', '));
    if (!C.blocks.length) errors.push('Aucun bloc attribué à ce sous-traitant.');
    /* lignes / opérations : cellule par cellule, cumul − précédent */
    const lines = [], ops = [], det = {};
    for (let i = 0; i < n; i++) {
      const price = num(C.price[D.items[i]]);
      for (let k = 0; k < 4; k++) {
        let sumD = 0; const bl = [];
        C.blocks.forEach(bn => {
          if (!amtK[bn]) return;
          const pa = prev && prev.amtK && prev.amtK[bn] && prev.amtK[bn][i] && prev.amtK[bn][i][k] || 0;
          const dd = r2(amtK[bn][i][k] - pa); if (Math.abs(dd) < 0.005) return;
          sumD += dd; bl.push(bn);
          if (price > 0 && pct[k] > 0) {
            const q = r2(dd * 100 / (price * pct[k]));
            ops.push({b: bn, i, k, c: D.full[i], p: C.phN[k], q, a: dd, price, pc: pct[k]});
            const d = det[i] = det[i] || {bq: {}, ph: {}, amt: 0};
            d.bq[bn] = Math.max(d.bq[bn] || 0, q); d.ph[k] = 1; d.amt += dd;
          }
        });
        if (!bl.length || !(price > 0)) continue;
        lines.push({i, code: D.full[i], desig: nomFr(D, i), dim: D.dims[i], phase: C.phN[k], blArr: bl, qty: r2(sumD * 100 / (price * pct[k])), pct: pct[k], price, amt: r2(sumD)});
      }
    }
    ops.sort((x, y) => (x.b - y.b) || (x.i - y.i) || (x.k - y.k));
    const prevCum = prev ? prev.cum : 0, suppCum = r2(st.supp), prevSupp = prev ? prev.suppCum : 0;
    const baseCum = r2(cum + suppCum), basePrev = r2(prevCum + prevSupp), base = r2(baseCum - basePrev);
    const retPct = num(C.ret), retCum = r2(baseCum * retPct / 100), retPrev = prev ? prev.retCum : 0, retAct = r2(retCum - retPrev);
    const exCum = {}, exPrev = {}, exAct = {}; let exSum = 0;
    EXK.forEach(x => { exPrev[x] = prev && prev.exCum ? num(prev.exCum[x]) : 0; exAct[x] = r2(num(st.ex[x])); exCum[x] = r2(exPrev[x] + exAct[x]); exSum += exAct[x]; });
    const net = r2(base - retAct - exSum);
    if (base < 0) warn.push('Situation négative (' + fmt(base) + ') : le cumul est inférieur au précédent.');
    if (conf.length) errors.push('Quantités déjà facturées à un autre sous-traitant du projet (' + conf.length + ' cellule(s)) : ' + conf.slice(0, 6).join(' ; ') + (conf.length > 6 ? ' …' : '') + ' — corrigez les % ou décochez la phase.');
    const t = {cum, prevCum, act: r2(cum - prevCum), suppCum, prevSupp, suppAct: r2(suppCum - prevSupp), baseCum, basePrev, base, retPct, retCum, retPrev, retAct, exCum, exPrev, exAct, exSum: r2(exSum), net};
    return {errors, warn, blocks, amtK, lines, ops, det, t, cum, pct, nextN: prev ? prev.n + 1 : 1};
  }
  /* désignation en français : bibliothèque SCHEMA (champ FR) > table de désignations de la facturation > code de l'élément */
  const desig = (D, i) => (D.fr && D.fr[i]) || D.desig[String(D.items[i]).replace(/[DG]$/, '')] || D.items[i];
  const sens = (D, i) => { const m = /\d([DG])$/i.exec(String(D.items[i])); return m ? (m[1].toUpperCase() === 'D' ? 'ouverture droite' : 'ouverture gauche') : ''; };
  const nomFr = (D, i) => (D.fr && D.fr[i]) ? D.fr[i] : desig(D, i) + (sens(D, i) ? ' — ' + sens(D, i) : '');
  function enrich(D) {
    D.fr = D.items.map(() => '');
    try {
      const p = ((W() && W().state.projects) || []).find(x => String(x.code) === String(D.code)), lib = X && X.getLib ? X.getLib() : null;
      if (p && lib && Array.isArray(p.pics) && p.items && p.items.length === D.items.length)
        D.fr = D.items.map((_, i) => { const k = X.key(p.pics[i]), d = k && lib.desig && lib.desig[k]; return d && d.fr ? String(d.fr).trim() : ''; });
    } catch (e) { /* bibliothèque indisponible : désignations de la table */ }
    return D;
  }

  /* ================= facture (4 pages, format de l'ancienne situation du sous-traitant) ================= */
  function blocList(a) {
    a = a.slice().sort((x, y) => x - y); const p = []; let i = 0;
    while (i < a.length) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; p.push(j - i >= 2 ? a[i] + ' à ' + a[j] : a.slice(i, j + 1).join(', ')); i = j + 1; }
    return p.length > 1 ? p.slice(0, -1).join(', ') + ' et ' + p[p.length - 1] : p[0] || '';
  }
  const PDF_CSS = '@page{size:A4 portrait;margin:10mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111}' +
    'table{border-collapse:collapse;width:100%;margin-bottom:8px}th,td{border:1px solid #777;padding:3px 5px;text-align:center}th{background:#e9eef2}td.r{text-align:right}td.l{text-align:left}' +
    '.tot td{font-weight:bold}.ttl{text-align:center;font-weight:bold;font-size:13px;border:1px solid #111;padding:5px;margin-bottom:6px}.big{font-weight:bold;font-size:13px;margin:3px 0}' +
    '.co{white-space:pre-wrap;font-size:10px;margin:4px 0 6px;padding-top:4px;border-top:1px solid #999}.page{page-break-after:always}.page:last-child{page-break-after:auto}' +
    '.sg td{border:0;height:90px;vertical-align:top;font-weight:bold;font-size:10px;width:33%}.sec td{background:#d7dee4;font-weight:bold;text-align:left}.rep p{margin:2px 0 1px}.rep h4{margin:9px 0 1px;font-size:11px}.sm th,.sm td{font-size:9px;padding:2px 3px}' +
    '.words{margin:8px 0;padding:6px;border:1px solid #777}';
  /* nom + adresse du projet, saisis dans le contrat / la situation du sous-traitant */
  const projLine = inv => '<div>PROJET : <b>' + esc(inv.code) + ' -- ' + esc(inv.pname) + '</b></div>' + (inv.padr ? '<div>ADRESSE DU PROJET : <b>' + esc(inv.padr) + '</b></div>' : '');
  function head(inv, extra) {
    return '<div class="ttl">' + esc(TITRE) + '</div><div class="big">' + esc(inv.sub) + '</div><div class="big">SITUATION DES TRAVAUX N° ' + inv.n + (extra || '') + '</div>' +
      '<div class="big">ARRETEE AU ' + dmy(inv.date) + '</div><div>DOIT AU : <b>' + esc(inv.sub) + '</b></div><div class="co">' + esc(inv.emet) + '</div>' + projLine(inv) + '<br>';
  }
  function invHTML(inv) {
    const t = inv.t, M = MY(), f = fmt;
    const tr = (l, a, b, c, cls) => '<tr class="' + (cls || '') + '"><td class="l">' + l + '</td><td class="r">' + f(a) + '</td><td class="r">' + f(b) + '</td><td class="r">' + f(c) + '</td></tr>';
    let p1 = '<div class="page">' + head(inv) + '<table><tr><th>ARRETEE AU ' + dmy(inv.date) + '</th><th>CUMULATIF</th><th>CUMULATIF PRECEDENT</th><th>SITUATION ACTUELLE</th></tr>' +
      tr('Production en T.T.C', t.cum, t.prevCum, t.act) + tr('Travaux suplementaires', t.suppCum, t.prevSupp, t.suppAct) + tr('Montant avant la deduction', t.baseCum, t.basePrev, t.base, 'tot') +
      '<tr class="sec"><td colspan="4">RETENUS</td></tr>' + tr('RETENUE DE GARANTIE ' + fmt(t.retPct, 0) + '%', t.retCum, t.retPrev, t.retAct);
    EXK.forEach(k => { p1 += tr(EXL[k], t.exCum[k], t.exPrev[k], t.exAct[k]); });
    p1 += tr('Retenus TOTAL', t.retCum + EXK.reduce((a, k) => a + t.exCum[k], 0), t.retPrev + EXK.reduce((a, k) => a + t.exPrev[k], 0), t.retAct + t.exSum, 'tot') +
      '<tr class="tot"><td class="l">MONTANT NET T.T.C</td><td></td><td></td><td class="r">' + f(t.net) + '</td></tr></table>' +
      '<div class="words">Le montant net à payer par la présente situation à la somme de :<br><b>' + esc(M.dinars(t.net)) + '</b></div>' +
      '<table class="sg"><tr><td>SOUS-TRAITANT</td><td>OFFICE TECHNIQUE</td><td>GERANT</td></tr></table></div>';
    let p2 = '<div class="page">' + head(inv) + '<table class="sm"><tr><th>Code article</th><th>Désignation</th><th>DIMENSION</th><th>BLOC</th><th>QUANTITE</th><th>P%</th><th>PRIX</th><th>MONTANT</th></tr>';
    inv.lines.forEach(l => { p2 += '<tr><td>' + esc(l.code) + '</td><td class="l">' + esc(l.desig) + (inv.phased ? ' — ' + esc(l.phase) : '') + '</td><td>' + esc(l.dim) + '</td><td>' + blocList(l.blArr) + '</td><td>' + fmt(l.qty, Math.round(l.qty) === l.qty ? 0 : 2) + '</td><td>' + fmt(l.pct, 0) + '</td><td class="r">' + f(l.price) + '</td><td class="r">' + f(l.amt) + '</td></tr>'; });
    p2 += '<tr class="tot"><td colspan="7" class="r">TOTAL</td><td class="r">' + f(inv.lines.reduce((a, l) => a + l.amt, 0)) + '</td></tr></table><div>EN LETTRES <b>' + esc(M.dinars(inv.lines.reduce((a, l) => a + l.amt, 0))) + '</b></div></div>';
    const bAll = {}; inv.ops.forEach(o => bAll[o.b] = 1); const bl = Object.keys(bAll).map(Number), items = {}; inv.ops.forEach(o => items[o.i] = 1);
    let p3 = '<div class="page rep"><div class="ttl">RAPPORT DES TRAVAUX RÉALISÉS — SITUATION N° ' + inv.n + '</div><div>SOUS-TRAITANT : <b>' + esc(inv.sub) + '</b></div>' + projLine(inv) + '<div>ARRETEE AU ' + dmy(inv.date) + '</div><br>' +
      '<p>Au cours de la présente situation (N° ' + inv.n + ', arrêtée au ' + dmy(inv.date) + '), les travaux réalisés par le sous-traitant ' + esc(inv.sub) + ' sur le projet ' + esc(inv.code) + ' ont porté sur ' + Object.keys(items).length + ' types d\'élément et sur ' + bl.length + ' blocs (blocs ' + blocList(bl) + ').</p>';
    Object.keys(inv.det).forEach(i => {
      const d = inv.det[i], bns = Object.keys(d.bq).map(Number).sort((a, b) => a - b), tq = bns.reduce((a, b) => a + d.bq[b], 0), g = {};
      bns.forEach(b => (g[d.bq[b]] = g[d.bq[b]] || []).push(b));
      const phs = Object.keys(d.ph).map(k => inv.phN[k]).join(', ');
      p3 += '<h4>' + esc(inv.full[i]) + ' — ' + esc(inv.desigs[i]) + ' (' + esc(inv.dims[i]) + ')</h4><p>Phases réalisées (' + esc(phs) + ') dans les blocs ' + blocList(bns) + ', soit ' + fmt(tq, 0) + ' unités pour un montant de ' + f(d.amt) + ' DA.</p>' +
        '<p>' + (Object.keys(g).length === 1 ? 'La quantité est de ' + fmt(Object.keys(g)[0], 0) + ' unités par bloc.' : 'Détail des quantités par bloc : ' + Object.keys(g).map(q => fmt(q, 0) + ' unités dans ' + (g[q].length > 1 ? 'les blocs ' : 'le bloc ') + blocList(g[q])).join(' ; ') + '.') + '</p>';
    });
    p3 += '<p><b>Le montant total des travaux de cette situation s\'élève à ' + f(inv.t.act) + ' DA.</b></p></div>';
    let p4 = '<div class="page"><div class="ttl">ARCHIVE DES OPÉRATIONS FACTURÉES</div><div>SOUS-TRAITANT : <b>' + esc(inv.sub) + '</b></div>' + projLine(inv) + '<br><table class="sm"><tr><th>N° FACT.</th><th>DATE</th><th>BLOC</th><th>CODE</th><th>DESIGNATION</th><th>DIMENSION</th><th>PHASE</th><th>%</th><th>QTE</th><th>PRIX</th><th>MONTANT</th></tr>';
    inv.ops.forEach(o => { p4 += '<tr><td>' + inv.n + '</td><td>' + dmy(inv.date) + '</td><td>' + o.b + '</td><td>' + esc(o.c) + '</td><td class="l">' + esc(inv.desigs[o.i]) + '</td><td>' + esc(inv.dims[o.i]) + '</td><td>' + esc(o.p) + '</td><td>' + fmt(o.pc, 0) + '</td><td>' + fmt(o.q, Math.round(o.q) === o.q ? 0 : 2) + '</td><td class="r">' + f(o.price) + '</td><td class="r">' + f(o.a) + '</td></tr>'; });
    p4 += '<tr class="tot"><td colspan="10" class="r">TOTAL</td><td class="r">' + f(inv.ops.reduce((a, o) => a + o.a, 0)) + '</td></tr></table></div>';
    return p1 + p2 + p3 + p4;
  }
  const doc = (body, css, title) => '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(title || '') + '</title><style>' + css + '</style></head><body>' + body + '</body></html>';

  /* ================= contrat ================= */
  function defContract(D, sub) {
    const price = {}, cnt = {}; D.items.forEach(s => { price[s] = ''; cnt[s] = ['', '']; });
    return {sid: sub ? sub.id : '', code: D.code, pname: D.name, padr: '', date: today(), lieu: 'Oran', debut: today(), delai: 12, cadence: 250, ret: 5, jours: 10, garantie: 6, retard: 15,
      prog: 'La Réalisation De 2500/10000 Logements En Location-Vente AADL', site: D.name, montant: '', m3: '', m4: '', phN: ['Montage', 'Pose verre', 'Réglage', 'Réception'], ph: [40, 20, 15, 25],
      emet: EMET, resp: 'AHMET AKOL', blocks: [], price, cnt};
  }
  /* fusion D/G pour le CONTRAT seulement : mêmes nom de base + mêmes dimensions => une seule ligne (la facture garde les éléments séparés) */
  function groupDG(D) {
    const base = i => String(D.items[i]).replace(/(\d)[DG]$/i, '$1'), dim = i => String(D.dims[i] || '').toUpperCase().replace(/[×*]/g, 'X').replace(/\s+/g, '');
    const map = {}, out = [];
    D.items.forEach((s, i) => {
      const k = base(i) + '|' + dim(i) + '|' + desig(D, i);
      if (!map[k]) { map[k] = {idx: [], k}; out.push(map[k]); }
      map[k].idx.push(i);
    });
    return out.map(g => {
      const i0 = g.idx[0], merged = g.idx.length > 1;
      const letters = g.idx.map(i => (/\d([DG])$/i.exec(String(D.items[i])) || [])[1]).filter(Boolean).map(x => x.toUpperCase());
      const code = merged && letters.length === g.idx.length ? String(D.full[i0]).replace(/[DG]$/i, '') + letters.join('/') : String(D.full[i0]);
      return {idx: g.idx, merged, name: merged ? desig(D, i0) : nomFr(D, i0), code, dim: D.dims[i0]};
    });
  }
  function conHTML(C, sub, D) {
    const M = MY(), f = fmt, e = esc;
    const tab = (h, rows) => '<table><tr>' + h.map(x => '<th>' + x + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + r.map((c, i) => '<td' + (r.cls && r.cls[i] ? ' class="' + r.cls[i] + '"' : '') + '>' + c + '</td>').join('') + '</tr>').join('') + '</table>';
    const grp = groupDG(D);
    const cnt = (g, n) => { let any = false, sum = 0; g.idx.forEach(i => { const v = (C.cnt[D.items[i]] || [])[n]; if (v !== undefined && v !== null && String(v).trim() !== '') { any = true; sum += num(v); } }); return any ? String(sum) : ''; };
    const prix = g => f(num(C.price[D.items[g.idx[0]]]), 2);   /* un seul prix par ligne fusionnée D/G */
    const t2 = tab(['DESIGNATION', 'DIMENSIONS', 'NOMBRE PAR LOGEMENT F3', 'NOMBRE PAR LOGEMENT F4'], grp.map(g => [e(g.name) + ' (' + e(g.code) + ')', e(g.dim), e(cnt(g, 0)), e(cnt(g, 1))]));
    const t8 = tab(['DESIGNATION', 'DIMENSIONS', 'PRIX UNITAIRE'], grp.map(g => [e(g.name) + ' (' + e(g.code) + ')', e(g.dim), prix(g)]));
    const t5 = tab(C.phN.map(e), [C.ph.map(p => '<b>' + f(num(p), 0) + ' %</b>')]);
    const m = num(C.montant), spon = C.sponsor;
    const pnm = (C.pname && String(C.pname).trim() && String(C.pname).trim() !== String(C.site || '').trim()) ? String(C.pname).trim() : C.code;   /* nom du projet saisi ; sinon le code du site comme avant */
    const art = (n, t, body) => '<h3>Article ' + n + ' – ' + t + '</h3>' + body;
    const ul = a => '<ul>' + a.map(x => '<li>' + x + '</li>').join('') + '</ul>';
    return '<div class="co2"><b>' + e(C.emet).replace(/\n/g, '<br>') + '</b></div><div class="ttl">CONTRAT DE SOUS-TRAITANCE<br>DE POSE MENUISERIES PVC</div><p>DATE : ' + dmy(C.date) + '</p>' +
      '<p>ENTRE LES SOUSSIGNES.</p><p><b>ENTREPRISE PRINCIPALE :</b> SARL TEKYA ALUMINIUM PVC<br>' + e(C.emet).replace(/\n/g, '<br>') + '<br><b>Responsable : ' + e(C.resp) + '</b> D\'une part.</p>' +
      '<p><b>SOUS-TRAITANT :</b> ' + e(sub.nom) + (sub.naissance ? ' né(e) le : ' + e(sub.naissance) : '') + '<br>Adresse : ' + e(sub.adresse) + '<br>NIN : ' + e(sub.nin) + (sub.carte ? ' &nbsp; P.I.N n° : ' + e(sub.carte) : '') + (sub.cartedate ? ' délivrée le : ' + e(sub.cartedate) : '') + '<br><b>Responsable :</b> ' + e(sub.nom) + ' <b>D\'autre part.</b></p>' +
      '<p>Il a été convenu et arrêté ce qui suit :</p><h3>Préambule</h3><p>L\'ENTREPRISE Principale est chargée de la fourniture et pose des menuiseries PVC et accessoires relatifs aux projets. ' + e(C.prog) + ', adresse : ' + e(C.site) + '.</p>' +
      '<p>Dans ce cadre, elle confère au Sous-traitant, qui l\'accepte, la pose des menuiseries PVC du site <b>' + e(pnm) + '</b>, adresse : ' + e(C.site) + ', selon les conditions ci-après.</p>' +
      art(1, 'Objet', '<p>La présente convention a pour objet la <b>pose et l\'installation des fenêtres, portes-fenêtres et châssis en PVC</b> du site <b>' + e(pnm) + '</b>, adresse : ' + e(C.site) + ', les menuiseries étant fabriquées et fournies par l\'ENTREPRISE PRINCIPALE : SARL TEKYA ALUMINIUM PVC.</p>' + (C.blocks.length ? '<p>Blocs concernés : ' + blocList(C.blocks) + '.</p>' : '')) +
      art(2, 'Consistance des travaux', '<p>Les prestations comprennent, par logement : la pose des menuiseries PVC et accessoires (fenêtres et portes-fenêtres, à un ou deux vantaux, en profilés PVC avec vitrage isolant, y compris les rideaux à volets roulants) ; la pose des châssis des locaux humides (WC, salles de bain) ; la pose des châssis de la cage d\'escaliers et de l\'accès principal, y compris la mise en place des précadres, des accessoires et de la quincaillerie (poignées, ferrures, systèmes de fermeture, joints d\'étanchéité), ainsi que toutes sujétions nécessaires à la bonne exécution des travaux.</p><div class="kt"><p>Dimensions, implantations et détails d\'exécution : selon les plans approuvés. Les quantités par type d\'élément, d\'après le tableau des quantités ' + e(C.code) + ', sont :</p>' + t2 + '</div>') +
      art(3, 'Délais d\'exécution', '<p>Le délai global d\'exécution est fixé à <b>' + e(C.delai) + ' mois</b>, à compter de la date du : ' + dmy(C.debut) + '. Un planning détaillé par bloc est arrêté d\'un commun accord et la cadence minimale est de ' + e(C.cadence) + ' logements par mois.</p><p>Le délai est prorogé de plein droit en cas de force majeure, d\'intempéries avérées, d\'indisponibilité des fronts de pose ou de retard dans la livraison des menuiseries, constatés par écrit.</p>') +
      art(4, 'Prix', '<div class="kt"><p>Les travaux sont rémunérés au <b>prix unitaire par élément</b>, ferme et non révisable, tous matériels, main-d\'œuvre, outillage, échafaudages et charges sociales inclus :</p>' + t8 + '</div>' + (m ? '<p>Le montant du contrat est arrêté à <b>' + f(m) + ' DA TTC</b> (en lettres : ' + e(M.dinars(m).replace(' algériens', '')) + ') par 2 logements (F3+F4)' + (C.m3 || C.m4 ? ', <b>soit ' + e(C.m3) + ' DA pour un logement F3 et ' + e(C.m4) + ' DA pour un logement F4</b>, y compris les fenêtres de cage d\'escaliers et d\'accès' : '') + '.</p>' : '')) +
      art(5, 'Modalités de paiement', ul(['Le Sous-traitant est réglé sur la base d\'une situation mensuelle, établie selon les taux de paiement ci-dessous pour les éléments posés, et contrôlée par l\'Entreprise Principale.', 'Les paiements seront effectués dans un délai de <b>' + e(C.jours) + '</b> jours après validation de la situation.', 'Retenue de garantie de <b>' + e(C.ret) + ' %</b> sur chaque situation, libérée après ' + e(C.garantie) + ' mois à compter de la date de réception définitive.']) +
        '<div class="kt"><p><b>Taux de paiement :</b> les travaux sont rémunérés selon les taux d\'avancement suivants, appliqués au prix de chaque élément :</p>' + t5 + '</div>') +
      art(6, 'Obligations du Sous-traitant', '<p>Le Sous-traitant s\'engage à :</p>' + ul(['Exécuter les travaux conformément aux instructions de l\'ENTREPRISE Principale.', 'Mettre en œuvre un personnel qualifié, en nombre suffisant, déclaré auprès des organismes sociaux (CNAS/CASNOS) ;', 'Fournir l\'outillage, les échafaudages et les petits matériels de pose, et assurer le transport interne des menuiseries sur le chantier ;', 'Protéger les menuiseries et vitrages jusqu\'à la réception, et remplacer à ses frais tout élément détérioré par son fait ;', 'Respecter les règles d\'hygiène et de sécurité du chantier et assurer le nettoyage après pose ;', 'Ne pas sous-traiter tout ou partie des travaux sans accord écrit préalable de l\'ENTREPRISE Principale.', 'Toutes les charges sociales (CNAS, CASNOS, CNR) du personnel du Sous-traitant restent à sa charge exclusive conformément aux règles administratives.', 'Le Sous-traitant est responsable de la garde de l\'ensemble des matériaux qui lui sont fournis (menuiseries PVC, vitrages, quincaillerie, accessoires, mousse, silicone et autres), depuis leur réception jusqu\'à la signature du procès-verbal de réception finale.', 'En cas de vol, de perte, de bris ou de détérioration des matériaux réceptionnés et des équipements présents sur le chantier, leur valeur est à la charge du Sous-traitant. L\'ENTREPRISE Principale est autorisée à déduire ce montant des situations de travaux et/ou de la retenue de garantie du Sous-traitant.', 'Tout défaut, dommage et préjudice résultant d\'une pose défectueuse ou non conforme aux normes (y compris la dépose, la repose, le remplacement des matériaux, la reprise des travaux et les frais y afférents) est à la charge du Sous-traitant. Celui-ci y remédie par ses propres moyens, sans supplément de prix, dans un délai raisonnable fixé par le Maître d\'ouvrage.', 'Le Sous-traitant est responsable des actes de son personnel, des personnes qu\'il emploie et de toute personne accédant au chantier pour son compte.', 'En cas de vol, de bris ou de dommage, le Sous-traitant en informe immédiatement l\'ENTREPRISE Principale par écrit et, en cas de vol, dépose plainte auprès des autorités compétentes. Les manques et dégradations constatés font l\'objet d\'un procès-verbal signé par les parties.'])) +
      art(7, 'Obligations de l\'ENTREPRISE Principale', '<p>L\'ENTREPRISE Principale s\'engage à :</p>' + ul(['Livrer les menuiseries, accessoires et précadres sur le chantier, conformément au planning arrêté.', 'Remettre au Sous-traitant les instructions, tableaux de quantités et fronts de pose disponibles ;', 'Contrôler les travaux et payer les situations dans les délais prévus à l\'article 5.'])) +
      art(8, 'Contrôle et réception', '<p>Chaque bloc fait l\'objet d\'un procès-verbal de réception de la pose, signé par les deux parties. Les réserves sont levées par le Sous-traitant dans un délai de 10 jours. La réception définitive intervient après levée de toutes les réserves.</p>') +
      art(9, 'Garantie', '<p>Le Sous-traitant garantit la qualité de la pose pendant <b>' + e(C.garantie) + ' mois</b> à compter de la réception définitive et reprend à ses frais tout défaut de pose (fonctionnement, fixation).</p>') +
      art(10, 'Assurances, hygiène et sécurité', '<p>Le Sous-traitant souscrit, avant le démarrage, une assurance couvrant sa responsabilité civile, ses ouvriers et le matériel, et en remet l\'attestation à l\'Entreprise Principale. Il est seul responsable des accidents de travail de son personnel et se conforme au plan HSE du chantier.</p>') +
      art(11, 'Résiliation', '<p>L\'ENTREPRISE Principale peut résilier la convention en cas de manquement grave du Sous-traitant (abandon du chantier, malfaçons répétées, non-respect des règles de sécurité, retard supérieur à ' + e(C.retard) + ' jours). Les travaux exécutés et réceptionnés sont payés, sous déduction des pénalités et du coût des reprises.</p>') +
      art(12, 'Litiges', '<p>Les parties cherchent d\'abord une solution amiable. À défaut, le litige relève du tribunal.</p>') +
      art(13, 'Dispositions finales', '<p>La convention prend effet à la date de sa signature. Toute modification fait l\'objet d\'un avenant écrit.</p>') +
      '<div class="kt"><p>Fait à ' + e(C.lieu) + ', le ' + dmy(C.date) + '</p><table class="sg2"><tr><th>L\'ENTREPRISE PRINCIPALE</th><th>Le Sous-traitant (cachet et signature)</th></tr><tr><td><b>SARL TEKYA ALUMINIUM PVC<br>Responsable : ' + e(C.resp) + '</b></td><td><b>' + e(sub.nom) + '</b></td></tr></table></div>';
  }
  const CON_CSS = '@page{size:A4 portrait;margin:14mm}body{font-family:"Times New Roman",serif;font-size:12px;line-height:1.35;color:#000}h3{font-size:12.5px;margin:12px 0 3px}p{margin:3px 0}ul{margin:3px 0 3px 18px;padding:0}' +
    'table{border-collapse:collapse;width:100%;margin:5px 0}th,td{border:1px solid #444;padding:3px 5px;text-align:center;font-size:11px}th{background:#eee}.ttl{text-align:center;font-weight:bold;font-size:15px;margin:10px 0}.co2{text-align:center;font-size:11px}.sg2,.sg2 th,.sg2 td{border:0;background:none}.sg2 td{height:90px;vertical-align:top}table,tr,.kt{break-inside:avoid;page-break-inside:avoid}h3{break-after:avoid;page-break-after:avoid;margin:9px 0 3px}';

window.RSUB = {inv: d => doc(invHTML(d), PDF_CSS + 'body{padding:14px;max-width:820px;margin:0 auto}', 'Situation'), con: (C, s, D) => doc(conHTML(C, s, enrich(D)), CON_CSS, 'Contrat')};
})();
(function(){
  const MAX_ITEMS = 6;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const dimTxt = v => String(v || '').toUpperCase().replace(/[×*]/g, 'X').replace(/\s+/g, '');
  const r2 = x => Math.round(x * 100) / 100;
  const safe = s => String(s == null ? '' : s).replace(/[\\\/:*?"<>|]/g, '-').trim();

  /* ---------- la feuille ---------- */
  function orderHTML(c) {
    const fit = (txt, big, mid, small, l1, l2) => { const n = String(txt).length; return n <= l1 ? big : n <= l2 ? mid : small; };
    const rows = [];
    for (let k = 0; k < MAX_ITEMS; k++) {
      const r = c.rows[k];
      if (!r) { rows.push('<div class="r g"><div class="c"></div><div class="c"></div><div class="c"></div><div class="c"></div><div class="c"></div><div class="c"></div></div>'); continue; }
      const fc = fit(r.name, 11, 9.5, 8, 10, 14);
      rows.push(`<div class="r g">
        <div class="c b" style="font-size:${fc}pt">${esc(r.name)}</div>
        <div class="c im">${r.img ? `<img alt="" src="${r.img}">` : ''}</div>
        <div class="c b" style="font-size:11pt">${esc(r.dim)}</div>
        <div class="c b" style="font-size:10.5pt;line-height:1.25"><div>${r.des ? esc(r.des) : ''}${r.des && r.dim ? '<br>' : ''}${esc(r.dim)}</div></div>
        <div class="c b" style="font-size:${r.q > 999 ? 18 : 24}pt">${esc(r.q)}</div>
        <div class="c"></div></div>`);
    }
    const nm = String(c.project || '');
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(c.orderCode)}</title><style>
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff}
body{width:210mm;height:297mm;position:relative;font-family:Arial,Helvetica,'Liberation Sans',sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pg{position:absolute;left:16mm;top:10mm;width:177.8mm}
.g{display:grid;grid-template-columns:15.7mm 41.1mm 22.9mm 35.6mm 26.2mm 36.3mm}
.hd{height:13.4mm;align-items:center;text-align:center}
.hd>div{padding:0 .6mm;font-weight:700}
.tb{border-top:.3mm solid #000;border-left:.3mm solid #000;border-right:.3mm solid #000;border-bottom:.3mm solid #000}
.t{height:5.84mm;border-bottom:.3mm solid #000}
.t>div{display:flex;align-items:center;justify-content:center;font-weight:700;text-align:center}
.t .ttl{grid-column:1 / span 4;font-size:10.5pt}
.t .dl{border-left:.3mm solid #000;font-size:5.5pt;border-right:.3mm solid #000}
.t .dv{font-size:10.5pt}
.bd{height:13.1mm;background:#9dc3e6;border-bottom:.3mm solid #000}
.bd>div{display:flex;align-items:center;justify-content:center;text-align:center;font-weight:700;font-size:5.5pt;line-height:1.25;border-left:.2mm solid #fff}
.bd>div:first-child{border-left:0}
.r{height:32.6mm;border-bottom:.15mm solid #7f7f7f}
.r>.c{border-left:.15mm solid #7f7f7f;display:flex;align-items:center;justify-content:center;text-align:center;padding:1mm;overflow:hidden}
.r>.c:first-child{border-left:0}
.b{font-weight:700}
.im{padding:1.5mm!important}
.im img{max-width:38mm;max-height:29mm;object-fit:contain;display:block}
.ft{margin-top:3mm;display:grid;grid-template-columns:repeat(3,1fr);column-gap:8mm;font-weight:700;text-align:center}
.ft .dt{font-size:7pt;padding-bottom:1mm}
.ft .sg{margin-top:0;padding-top:1mm;font-size:7.5pt;line-height:1.2;height:22mm;display:flex;align-items:flex-start;justify-content:center}
.ft .sp{height:2mm}
</style></head><body><div class="pg">
<div class="g hd"><div style="font-size:5.5pt">PROJET</div><div style="font-size:${fit(nm, 6.5, 6, 5.5, 56, 80)}pt;line-height:1.25">${esc(nm)}</div>
<div style="font-size:12pt">${esc(c.code)}</div><div style="font-size:12pt">${esc(c.blocTxt)}</div><div style="font-size:7pt">CODE</div><div style="font-size:${fit(c.orderCode, 12, 10.5, 9, 14, 18)}pt">${esc(c.orderCode)}</div></div>
<div class="tb">
<div class="g t"><div class="ttl">BON DE COMMANDE (ŞANTİYE TALEP FORMU)</div><div class="dl">DATE</div><div class="dv">${esc(c.dateTxt)}</div></div>
<div class="g bd"><div>No</div><div>DOĞRAMA ŞEKLİ /SCHEMA</div><div>PROJE ÖLÇÜSÜ</div><div>ÖLÇÜ/ MESURES</div><div>TALEP MİKTARI<br>/QUANTITÉ DEMANDÉE</div><div>TALEP MİKTARI</div></div>
${rows.join('')}
</div>
<div class="ft">
<div class="sg">FABRİKA<br>USTA BAŞI</div><div class="sg">TALEBİ ONAYLAYAN</div><div class="sg">TALEP EDEN</div>
</div></div></body></html>`;
  }

window.RORDER = orderHTML;
})();

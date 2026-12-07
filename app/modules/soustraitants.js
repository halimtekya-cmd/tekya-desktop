/* TEKYA – SOUS-TRAITANTS : annuaire, contrat de sous-traitance (PDF) et situations (factures) des sous-traitants.
   Les quantités viennent de REALISER du projet, restreintes aux blocs attribués au sous-traitant ; les prix et les taux
   de paiement (Montage / Pose verre / Réglage / Réception) sont ceux du contrat, indépendants de la facture de l'entreprise.
   Stockage : table « fact » (kinds stp = sous-traitant, stc = contrat, sts = situation). PDF : Documents\TEKYA\FACTURES\SOUS-TRAITANTS … */
(function () {
  'use strict';
  if (window.__stOpen) return;
  const X = window.tekyaX || null;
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
  const EMET = 'SARL TEKYA ALUMINIUM PVC\nRC:31/00 1123602 B 20  NIF: 002 031 112 360 207\nAl: 31 111 873 116  NIS: 002 031 110 064 069  RIB: 02605305007138350034\nAdresse: Arbel Touazet Section 01 ilot 185 D depot 01 Ouled Tlelat Oran';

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

  /* ================= état et écrans ================= */
  const S = {view: 'list', dir: [], cons: [], sits: [], sub: null, con: null, D: null, cid: null, st: null, cur: null, prev: null, edit: false, shown: null, msg: ''};
  let root = null;
  const css = '#st-root{position:fixed;inset:0;z-index:9500;background:#0e141a;color:#e6edf3;overflow:auto;font:14px system-ui,Segoe UI,Arial,sans-serif;display:none}#st-root.on{display:block}' +
    '#st-root .w{max-width:1200px;margin:0 auto;padding:14px 16px 60px}#st-root h2{color:#2bbfa4;margin:18px 0 8px;font-size:18px}#st-root h1{font-size:20px;margin:0}' +
    '#st-root .bar{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-bottom:6px;flex-wrap:wrap}' +
    '#st-root button{background:#1b2630;color:#e6edf3;border:1px solid #33434f;border-radius:8px;padding:7px 13px;cursor:pointer;font:inherit}#st-root button:hover{background:#243241}#st-root button.p{background:#2bbfa4;color:#06201b;border-color:#2bbfa4;font-weight:600}#st-root button.d{color:#ff8a80}' +
    '#st-root .card{background:#141c24;border:1px solid #26333e;border-radius:10px;padding:12px;margin:8px 0}#st-root table{border-collapse:collapse;width:100%}#st-root th,#st-root td{border:1px solid #26333e;padding:5px 7px;text-align:center}#st-root th{background:#1a2530;color:#9fb3c2;font-weight:600}#st-root td.l{text-align:left}' +
    '#st-root input,#st-root select,#st-root textarea{background:#0b1015;color:#e6edf3;border:1px solid #33434f;border-radius:6px;padding:6px 8px;font:inherit;box-sizing:border-box}#st-root input:not([type=checkbox]),#st-root select,#st-root textarea{width:100%}#st-root input[type=checkbox]{width:18px;height:18px}' +
    '#st-root td input:not([type=checkbox]){min-width:60px}#st-root .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}#st-root label{display:block;font-size:12px;color:#9fb3c2;margin-bottom:3px}' +
    '#st-root .bad{color:#ff8a80}#st-root .ok{color:#2bbfa4}#st-root .warn{color:#e5c158}#st-root .chips{display:flex;flex-wrap:wrap;gap:5px}#st-root .chip{padding:4px 9px;border-radius:14px;min-width:30px;text-align:center}#st-root .chip.on{background:#2bbfa4;color:#06201b;border-color:#2bbfa4}' +
    '#st-root .pp{width:58px!important;min-width:0!important;margin-left:4px;padding:3px 4px!important}#st-root .part{background:#3a3216}#st-root .full{background:#173b33}#st-root iframe{width:100%;border:0;background:#fff;min-height:400px;border-radius:6px}#st-root .sm{font-size:12px;color:#9fb3c2}#st-root{direction:ltr;text-align:left}#st-root th:first-child,#st-root td:first-child{position:static!important;background:transparent!important;color:inherit!important;font-weight:inherit!important;text-align:center!important;box-shadow:none!important}#st-root th:first-child{background:#1a2530!important}#st-root td.l:first-child{text-align:left!important}#st-root tr.full td:first-child{background:#173b33!important}#st-root td.part{background:#3a3216!important}#st-root .card{background:#141c24}';
  function mount() {
    if (root) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'st-root'; document.body.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onChange);
  }
  const subName = id => { const s = S.dir.find(x => x.id === id); return s ? s.obj.nom : '—'; };
  function lastOf(cid) { let b = null; S.sits.filter(x => x.pid === cid).forEach(x => { if (!b || x.n > b.n) b = x; }); return b; }
  function sitsOf(cid) { return S.sits.filter(x => x.pid === cid).sort((a, b) => a.n - b.n); }
  async function load() {
    const all = await run('st_api_list');
    S.dir = all.filter(x => x.kind === 'stp'); S.cons = all.filter(x => x.kind === 'stc'); S.sits = all.filter(x => x.kind === 'sts');
  }
  function msg(t, bad) { S.msg = t || ''; const m = root.querySelector('#st-msg'); if (m) { m.textContent = S.msg; m.className = bad ? 'bad' : 'ok'; } }
  function fail(e) { msg('Erreur : ' + (e && e.message || e), true); }
  async function open(code) {
    mount(); root.classList.add('on'); S.view = 'list'; S.msg = ''; S.proj = typeof code === 'string' ? code : '';
    try { await load(); } catch (e) { S.dir = []; S.cons = []; S.sits = []; }
    render();
  }
  function close() { root.classList.remove('on'); }
  function top(title, back) {
    return '<div class="bar"><div><button data-a="' + (back || 'close') + '">← ' + (back ? 'Retour' : 'Fermer') + '</button> <h1 style="display:inline;margin-left:10px">' + title + '</h1></div><div id="st-msg" class="' + '">' + esc(S.msg) + '</div></div>';
  }
  function render() {
    const v = S.view;
    root.innerHTML = '<div class="w">' + (v === 'list' ? vList() : v === 'sub' ? vSub() : v === 'con' ? vCon() : vSit()) + '</div>';
    if (v === 'sit') refresh();
  }

  function vList() {
    const PJ = S.proj, pr = PJ && ((W() && W().state.projects) || []).find(p => p.code === PJ);
    const dirV = PJ ? S.dir.filter(s => S.cons.some(c => c.obj.sid === s.id && c.obj.code === PJ) || !S.cons.some(c => c.obj.sid === s.id)) : S.dir;
    const consV = PJ ? S.cons.filter(c => c.obj.code === PJ) : S.cons;
    let h = top('SOUS-TRAITANTS' + (PJ ? ' — ' + esc(PJ) + (pr ? ' ' + esc(pr.name) : '') : '')) + '<h2>Annuaire</h2><div class="card"><table><tr><th>Nom</th><th>Adresse</th><th>NIN</th><th>Contrats</th><th></th></tr>';
    dirV.forEach(s => { h += '<tr><td class="l"><b>' + esc(s.obj.nom) + '</b></td><td class="l">' + esc(s.obj.adresse) + '</td><td>' + esc(s.obj.nin) + '</td><td>' + S.cons.filter(c => c.obj.sid === s.id && (!PJ || c.obj.code === PJ)).length + '</td><td><button data-a="subEdit" data-id="' + s.id + '">Modifier</button> <button class="d" data-a="subDel" data-id="' + s.id + '">Supprimer</button></td></tr>'; });
    if (!dirV.length) h += '<tr><td colspan="5" class="sm">Aucun sous-traitant.</td></tr>';
    h += '</table><p><button class="p" data-a="subNew">+ Nouveau sous-traitant</button></p></div><h2>Contrats</h2><div class="card"><table><tr><th>Projet</th><th>Sous-traitant</th><th>Date</th><th>Blocs</th><th>Situations</th><th></th></tr>';
    consV.forEach(c => { const o = c.obj; h += '<tr><td><b>' + esc(o.code) + '</b></td><td class="l">' + esc(subName(o.sid)) + '</td><td>' + dmy(o.date) + '</td><td>' + o.blocks.length + '</td><td>' + sitsOf(c.id).length + '</td><td><button class="p" data-a="sitOpen" data-id="' + c.id + '">Situations</button> <button data-a="conEdit" data-id="' + c.id + '">Contrat</button> <button class="d" data-a="conDel" data-id="' + c.id + '">Supprimer</button></td></tr>'; });
    if (!consV.length) h += '<tr><td colspan="6" class="sm">Aucun contrat.</td></tr>';
    return h + '</table><p><button class="p" data-a="conNew">+ Nouveau contrat</button></p></div>';
  }
  const fld = (lab, o, f, type, extra) => '<div><label>' + lab + '</label><input type="' + (type || 'text') + '" data-o="' + o + '" data-f="' + f + '" value="' + esc(S[o][f]) + '" ' + (extra || '') + '></div>';
  function vSub() {
    return top(S.sub.id ? 'Modifier le sous-traitant' : 'Nouveau sous-traitant', 'list') + '<div class="card"><div class="g">' + fld('Nom et prénom', 'subo', 'nom') + fld('Né(e) le (date et lieu)', 'subo', 'naissance') + fld('Adresse', 'subo', 'adresse') + fld('NIN', 'subo', 'nin') + fld('P.I.N n° (carte)', 'subo', 'carte') + fld('Délivrée le (date et lieu)', 'subo', 'cartedate') + '</div><p><button class="p" data-a="subSave">Enregistrer</button></p></div>';
  }
  function vCon() {
    const C = S.con, D = S.D, projs = (W() && W().state.projects) || [];
    let h = top(S.conId ? 'Contrat de sous-traitance' : 'Nouveau contrat', 'list') + '<div class="card"><div class="g"><div><label>Sous-traitant</label><select data-o="con" data-f="sid">' + S.dir.map(s => '<option value="' + s.id + '"' + (s.id === C.sid ? ' selected' : '') + '>' + esc(s.obj.nom) + '</option>').join('') + '</select></div>' +
      '<div><label>Projet</label><select data-a="projSel"' + ((S.conId || S.proj) ? ' disabled' : '') + '>' + projs.map(p => '<option value="' + esc(p.code) + '"' + (p.code === C.code ? ' selected' : '') + '>' + esc(p.code) + ' — ' + esc(p.name) + '</option>').join('') + '</select></div>' +
      fld('Date du contrat', 'con', 'date', 'date') + fld('Fait à', 'con', 'lieu') + fld('Début des travaux', 'con', 'debut', 'date') + fld('Délai (mois)', 'con', 'delai') + fld('Cadence (logements / mois)', 'con', 'cadence') + fld('Retenue de garantie %', 'con', 'ret') +
      fld('Paiement sous (jours)', 'con', 'jours') + fld('Garantie (mois)', 'con', 'garantie') + fld('Résiliation si retard (jours)', 'con', 'retard') + fld('Responsable TEKYA', 'con', 'resp') + '</div>' +
      '<div class="g" style="margin-top:10px">' + fld('Programme (préambule)', 'con', 'prog') + fld('Nom du projet (contrat + facture)', 'con', 'pname') + fld('Adresse du projet (contrat + facture)', 'con', 'site') + fld('Montant du contrat par 2 logements (F3+F4), DA', 'con', 'montant') + fld('Soit pour F3 (texte)', 'con', 'm3') + fld('Soit pour F4 (texte)', 'con', 'm4') + '</div></div>';
    h += '<h2>Taux de paiement du sous-traitant</h2><div class="card"><table><tr>' + [0, 1, 2, 3].map(k => '<th><input data-o="con" data-f="phN" data-i="' + k + '" value="' + esc(C.phN[k]) + '"></th>').join('') + '<th>Total</th></tr><tr>' + [0, 1, 2, 3].map(k => '<td><input data-o="con" data-f="ph" data-i="' + k + '" value="' + esc(C.ph[k]) + '"></td>').join('') + '<td id="st-phs"></td></tr></table><p class="sm">Pourcentage de l\'honoraire (prix de l\'élément) payé à chaque phase. Indépendant des taux de la facture de l\'entreprise.</p></div>';
    h += '<h2>Blocs attribués</h2><div class="card">' + (D ? '<div class="chips" id="st-chips">' + chips() + '</div><p><input id="st-range" placeholder="Ex. 1-15, 20, 22-30" style="max-width:260px"> <button data-a="rangeAdd">Ajouter</button> <button data-a="rangeAll">Tous</button> <button data-a="rangeNone">Aucun</button> <span id="st-bcnt" class="sm"></span></p>' : '<span class="sm">Chargement du projet…</span>') + '</div>';
    h += '<h2>Prix unitaires et quantités par logement</h2><div class="card"><table><tr><th>Élément</th><th>Désignation</th><th>Dimensions</th><th>Prix unitaire (DA)</th><th>Nombre / logement F3</th><th>Nombre / logement F4</th></tr>';
    if (D) D.items.forEach((s, i) => { h += '<tr><td><b>' + esc(D.full[i]) + '</b></td><td class="l">' + esc(nomFr(D, i)) + '</td><td>' + esc(D.dims[i]) + '</td><td><input data-o="con" data-p="' + esc(s) + '" value="' + esc(C.price[s]) + '"></td><td><input data-o="con" data-c="' + esc(s) + '" data-j="0" value="' + esc((C.cnt[s] || [])[0] || '') + '"></td><td><input data-o="con" data-c="' + esc(s) + '" data-j="1" value="' + esc((C.cnt[s] || [])[1] || '') + '"></td></tr>'; });
    h += '</table><p id="st-ctl" class="sm"></p></div><p><button class="p" data-a="conSave">Enregistrer</button> <button data-a="conPdf">Contrat PDF</button> ' + (S.conId ? '<button class="p" data-a="sitOpen" data-id="' + S.conId + '">Situations ›</button>' : '') + '</p>';
    return h;
  }
  const chips = () => S.D.blocks.map(b => '<button class="chip' + (S.con.blocks.indexOf(b) >= 0 ? ' on' : '') + '" data-a="chip" data-b="' + b + '">' + b + '</button>').join('');
  function ctl() {
    const C = S.con, D = S.D; if (!D) return;
    const q = (s, j) => { const v = (C.cnt[s] || [])[j]; return /^\s*\d+([.,]\d+)?\s*$/.test(String(v)) ? num(v) : 0; };
    let t3 = 0, t4 = 0; D.items.forEach(s => { t3 += q(s, 0) * num(C.price[s]); t4 += q(s, 1) * num(C.price[s]); });
    const e = root.querySelector('#st-ctl'); if (e) e.innerHTML = 'Contrôle (éléments comptés par logement uniquement) : F3 = <b>' + fmt(t3) + '</b> · F4 = <b>' + fmt(t4) + '</b> · total = <b>' + fmt(t3 + t4) + '</b> DA' + (num(C.montant) && Math.abs(t3 + t4 - num(C.montant)) > 0.5 ? ' <span class="warn">— différent du montant du contrat (' + fmt(num(C.montant)) + ') : les éléments « par étage » / « en RDC » ne sont pas comptés.</span>' : '');
    const p = root.querySelector('#st-phs'); if (p) { const s = C.ph.reduce((a, b) => a + num(b), 0); p.innerHTML = '<b class="' + (Math.abs(s - 100) < 0.001 ? 'ok' : 'bad') + '">' + fmt(s, 2) + ' %</b>'; }
    const b = root.querySelector('#st-bcnt');
    if (b) {
      const ov = []; S.cons.forEach(c => { if (c.id === S.conId || c.obj.code !== C.code) return; const cm = (c.obj.blocks || []).filter(x => C.blocks.indexOf(x) >= 0); if (cm.length) ov.push(subName(c.obj.sid) + ' (blocs ' + blocList(cm) + ')'); });
      const dif = []; (S.D ? groupDG(S.D) : []).forEach(g => { if (g.merged) { const v = g.idx.map(i => num(C.price[S.D.items[i]])); if (v.some(x => x !== v[0])) dif.push(g.code + ' (' + g.idx.map(i => fmt(num(C.price[S.D.items[i]]), 2)).join(' / ') + ')'); } });
      b.innerHTML = esc(C.blocks.length + ' bloc(s) : ' + blocList(C.blocks)) + (dif.length ? ' <span class="warn">⚠ prix D ≠ G : saisissez un prix unique (le contrat affiche le prix de D) : ' + esc(dif.join(' ; ')) + '</span>' : '') + (ov.length ? ' <span class="warn">⚠ blocs déjà attribués à : ' + esc(ov.join(' ; ')) + ' — chaque phase/élément ne pourra être facturé qu\'une fois au total (100 %).</span>' : '');
    }
  }

  /* ---------- situations ---------- */
  function vSit() {
    const C = S.con, last = lastOf(S.cid);
    let h = top('Situations — ' + esc(subName(C.sid)) + ' · ' + esc(C.code), 'list') + '<div class="card"><div class="g"><div><label>Date de la situation</label><input type="date" data-o="st" data-f="date" value="' + esc(S.st.date) + '"></div><div><label>Travaux supplémentaires</label><input data-o="st" data-f="supp" value="' + esc(S.st.supp || '') + '"></div>' + fld('Nom du projet (contrat + facture)', 'con', 'pname') + fld('Adresse du projet (contrat + facture)', 'con', 'site') + '</div>' +
      '<h2 style="margin-top:12px">Retenues de la situation</h2><div class="g">' + EXK.map(k => '<div><label>' + EXL[k] + '</label><input data-o="st" data-ex="' + k + '" value="' + esc(S.st.ex[k] || '') + '"></div>').join('') + '</div></div>';
    h += '<div class="card"><b>Phases terminées par bloc</b> <span class="sm">(les quantités sont celles de REALISER ; ouvrez « Éléments » pour exclure un élément ou saisir un % réalisé)</span><br><span class="sm">Cocher pour tous les blocs :</span> ' + [0, 1, 2, 3].map(k => '<button data-a="phAll" data-k="' + k + '">' + esc(C.phN[k]) + ' ✓</button>').join(' ') + ' <button data-a="phNone">Tout décocher</button><div id="st-blocks" style="margin-top:8px"></div></div>';
    h += '<div id="st-res"></div><div class="card" id="st-btns"></div><div class="card"><b>Situations enregistrées</b><div id="st-sits"></div></div><div class="card"><b>Aperçu de la facture</b><div id="st-prev" style="margin-top:8px"></div></div>';
    return h;
  }
  const open_ = {};
  function ppOf(blk, k, i) { return blk.pp[k][i]; }
  const oth = (bn, k, i) => { const s = shareSum(S.others, bn, k, i); return s.sum > 0 ? '<div class="sm warn">autres : ' + esc(s.who.join(' + ')) + '</div>' : ''; };
  /* quand on coche une phase, ne proposer que le reste disponible si un autre sous-traitant a déjà facturé la cellule */
  function fitOthers(bn, k) {
    const D = S.D, b = D.blocks.indexOf(Number(bn)); if (b < 0) return;
    D.items.forEach((_, i) => { const s = shareSum(S.others, bn, k, i).sum; if (s > 0 && D.real[b][i] > 0) { const blk = S.st.blocks[bn]; blk.pp[k][i] = Math.min(blk.pp[k][i], Math.max(0, 100 - s)); } });
  }
  function refresh() {
    const C = S.con, D = S.D, ex = S.edit ? S.prevOfLast : S.prev;
    const others = [];
    S.cons.forEach(c => { if (c.id === S.cid || c.obj.code !== C.code) return; const l = lastOf(c.id); if (l) others.push({amtK: l.obj.amtK, st: l.obj.st, who: subName(c.obj.sid)}); });
    S.others = others;
    S.cur = comp(C, D, S.st, ex, others);
    const R = S.cur, y = root.scrollTop;
    let bt = '<table><tr><th>Bloc</th><th>REALISER / PROPOSER</th>' + [0, 1, 2, 3].map(k => '<th>' + esc(C.phN[k]) + ' ' + fmt(num(C.ph[k]), 0) + '%</th>').join('') + '<th>% cumulé</th><th>Montant</th><th></th></tr>';
    R.blocks.forEach(b => {
      const blk = S.st.blocks[b.n], tr = b.real.reduce((a, x) => a + x, 0), tp = b.prop.reduce((a, x) => a + x, 0);
      let part = 0; D.items.forEach((_, i) => [0, 1, 2, 3].forEach(k => { if (blk.ph[k] && !blk.off[k][i] && b.real[i] > 0 && blk.pp[k][i] < 100) part++; }));
      bt += '<tr><td><b>' + b.n + '</b></td><td class="' + (tp > 0 && tr >= tp ? 'ok' : '') + '">' + fmt(tr, 0) + ' / ' + fmt(tp, 0) + '</td>' + [0, 1, 2, 3].map(k => '<td><input type="checkbox" data-a="ph" data-b="' + b.n + '" data-k="' + k + '"' + (blk.ph[k] ? ' checked' : '') + '></td>').join('') + '<td>' + fmt(b.pc) + ' %</td><td class="r">' + fmt(b.amt) + '</td><td><button data-a="tog" data-b="' + b.n + '">' + (open_[b.n] ? '▲' : '▼') + ' Éléments' + (part ? ' <span class="warn">(' + part + ' partiels)</span>' : '') + '</button></td></tr>';
      if (open_[b.n]) {
        bt += '<tr><td colspan="9" style="padding:6px"><table><tr><th>Élément</th><th>PROPOSER</th><th>REALISER</th>' + [0, 1, 2, 3].map(k => '<th>' + esc(C.phN[k]) + '</th>').join('') + '</tr>';
        D.items.forEach((s, i) => {
          if (!(b.prop[i] > 0 || b.real[i] > 0)) return;
          bt += '<tr class="' + (b.real[i] > 0 ? 'full' : '') + '"><td><b>' + esc(D.full[i]) + '</b></td><td>' + fmt(b.prop[i], 0) + '</td><td>' + fmt(b.real[i], 0) + '</td>' + [0, 1, 2, 3].map(k => '<td class="' + (blk.pp[k][i] < 100 && !blk.off[k][i] ? 'part' : '') + '"><input type="checkbox" data-a="off" data-b="' + b.n + '" data-k="' + k + '" data-i="' + i + '"' + (blk.off[k][i] ? '' : ' checked') + '><input class="pp" type="number" min="0" max="100" step="any" data-a="pp" data-b="' + b.n + '" data-k="' + k + '" data-i="' + i + '" value="' + blk.pp[k][i] + '">%' + oth(b.n, k, i) + '</td>').join('') + '</tr>';
        });
        bt += '</table></td></tr>';
      }
    });
    root.querySelector('#st-blocks').innerHTML = bt + '</table>';
    const t = R.t;
    root.querySelector('#st-res').innerHTML = '<div class="card"><table><tr><th></th><th>CUMULATIF</th><th>PRÉCÉDENT</th><th>ACTUELLE</th></tr><tr><td class="l">Production TTC</td><td>' + fmt(t.cum) + '</td><td>' + fmt(t.prevCum) + '</td><td>' + fmt(t.act) + '</td></tr><tr><td class="l">Travaux supplémentaires</td><td>' + fmt(t.suppCum) + '</td><td>' + fmt(t.prevSupp) + '</td><td>' + fmt(t.suppAct) + '</td></tr><tr><td class="l">Retenue de garantie ' + fmt(t.retPct, 0) + '%</td><td>' + fmt(t.retCum) + '</td><td>' + fmt(t.retPrev) + '</td><td>' + fmt(t.retAct) + '</td></tr><tr><td class="l">Autres retenues</td><td></td><td></td><td>' + fmt(t.exSum) + '</td></tr><tr><td class="l"><b>MONTANT NET</b></td><td></td><td></td><td><b class="ok">' + fmt(t.net) + '</b></td></tr></table>' +
      R.errors.map(e => '<p class="bad">⚠ ' + esc(e) + '</p>').join('') + R.warn.slice(0, 12).map(e => '<p class="warn">• ' + esc(e) + '</p>').join('') + '</div>';
    const last = lastOf(S.cid);
    root.querySelector('#st-btns').innerHTML = '<button class="p" data-a="save"' + (R.errors.length ? ' disabled' : '') + '>' + (S.edit ? 'Enregistrer les modifications de la situation N° ' + (last ? last.n : '') : 'Enregistrer la situation N° ' + R.nextN) + '</button> ' +
      (S.edit ? '<button data-a="editCancel">Annuler la modification</button> ' : (last ? '<button data-a="edit">Modifier la dernière situation</button> <button class="d" data-a="delLast">Supprimer la dernière</button> ' : '')) + '<button data-a="pdfDraft">Aperçu / PDF brouillon</button>';
    root.querySelector('#st-sits').innerHTML = '<table><tr><th>N°</th><th>Date</th><th>Situation actuelle</th><th>Net</th><th></th></tr>' + sitsOf(S.cid).map(s => '<tr><td>' + s.n + '</td><td>' + dmy(s.obj.date) + '</td><td>' + fmt(s.obj.act) + '</td><td>' + fmt(s.obj.net) + '</td><td><button data-a="view" data-id="' + s.id + '">Voir</button> <button data-a="pdf" data-id="' + s.id + '">PDF</button></td></tr>').join('') + '</table>';
    showInv(S.shown || makeInv(R, S.st));
    root.scrollTop = y;
  }
  function makeInv(R, st) {
    const C = S.con, D = S.D, sub = (S.dir.find(x => x.id === C.sid) || {obj: {nom: ''}}).obj;
    return {n: S.edit ? lastOf(S.cid).n : R.nextN, date: st.date, sub: sub.nom, code: C.code, pname: C.pname || D.name, padr: (C.site && String(C.site).trim() !== String(C.pname || D.name).trim()) ? String(C.site).trim() : '', emet: C.emet, t: R.t, lines: R.lines, ops: R.ops, det: R.det, phN: C.phN.slice(), phased: R.lines.some(l => l.phase !== R.lines[0].phase),
      full: D.full, dims: D.dims, desigs: D.items.map((_, i) => nomFr(D, i)), draft: true};
  }
  function showInv(inv) {
    const el = root.querySelector('#st-prev'); if (!el) return;
    el.innerHTML = '<iframe></iframe>'; const f = el.firstChild;
    f.addEventListener('load', () => { try { f.style.height = (f.contentDocument.documentElement.scrollHeight + 10) + 'px'; } catch (e) {} });
    f.srcdoc = doc(invHTML(inv), PDF_CSS + 'body{padding:14px;max-width:820px;margin:0 auto}.page{border-bottom:2px dashed #aaa;margin-bottom:14px}', 'Situation');
  }
  async function pdfOf(inv, sub, final) {
    const N = X && X.N; if (!N) throw new Error('Module PDF indisponible');
    const pre = inv.sub + ' - Situation ' + n2(inv.n) + ' - ', name = pre + inv.date + (final ? '' : ' (brouillon)');
    const r = await N.pdf(doc(invHTML(inv), PDF_CSS, name), 'SOUS-TRAITANTS ' + inv.sub, name, {root: 'FACTURES', replacePrefix: final ? pre : name});
    try { if (window.tekyaNative && window.tekyaNative.open && r && r.path) window.tekyaNative.open(r.path); } catch (e) {}
    return r;
  }
  function recToSave(R, st, inv) {
    const t = R.t; delete inv.draft;
    return {n: inv.n, ts: Date.now(), date: st.date, st, amtK: R.amtK, cum: t.cum, suppCum: t.suppCum, retCum: t.retCum, exCum: t.exCum, act: t.act, net: t.net, inv};
  }

  /* ---------- événements ---------- */
  function setBlocks(arr) { S.con.blocks = arr.filter(b => S.D.blocks.indexOf(b) >= 0).sort((a, b) => a - b); root.querySelector('#st-chips').innerHTML = chips(); ctl(); }
  function parseRange(t) { const out = []; String(t).split(/[,;\s]+/).forEach(p => { const m = /^(\d+)(?:\s*[-–àa]\s*(\d+))?$/.exec(p.trim()); if (!m) return; const a = +m[1], b = +(m[2] || m[1]); for (let x = Math.min(a, b); x <= Math.max(a, b); x++) out.push(x); }); return out; }
  async function loadProject(code) {
    S.D = null; msg('Chargement du projet…');
    S.D = enrich(await run('st_api_data', code)); msg('');
  }
  async function enterSit(cid) {
    const c = S.cons.find(x => x.id === cid); S.cid = cid; S.con = JSON.parse(JSON.stringify(c.obj)); S.conId = cid;
    msg('Chargement…'); S.D = enrich(await run('st_api_data', S.con.code));
    const last = lastOf(cid); S.prev = last ? last.obj : null; S.edit = false; S.shown = null;
    S.st = blankSt(S.con, S.D, S.prev); S.st.date = today(); S.view = 'sit'; S.msg = ''; render();
  }
  async function onClick(e) {
    const t = e.target.closest ? e.target.closest('[data-a]') : null; if (!t) return;
    const a = t.getAttribute('data-a'), id = t.getAttribute('data-id');
    if (['ph', 'off', 'pp', 'projSel'].indexOf(a) >= 0) return;
    try {
      if (a === 'close') return close();
      if (a === 'list') { await load(); S.view = 'list'; return render(); }
      if (a === 'subNew') { S.sub = {id: ''}; S.subo = {nom: '', naissance: '', adresse: '', nin: '', carte: '', cartedate: ''}; S.view = 'sub'; return render(); }
      if (a === 'subEdit') { const s = S.dir.find(x => x.id === id); S.sub = {id}; S.subo = Object.assign({}, s.obj); S.view = 'sub'; return render(); }
      if (a === 'subSave') { if (!S.subo.nom.trim()) return msg('Le nom est obligatoire.', true); await run('st_api_put', 'stp', '', S.sub.id, '', S.subo); await load(); S.view = 'list'; return render(); }
      if (a === 'subDel') { if (S.cons.some(c => c.obj.sid === id)) return msg('Ce sous-traitant a des contrats : supprimez-les d\'abord.', true); if (!confirm('Supprimer ce sous-traitant ?')) return; await run('st_api_del', id); await load(); return render(); }
      if (a === 'conNew') {
        if (!S.dir.length) return msg('Ajoutez d\'abord un sous-traitant.', true);
        const projs = (W() && W().state.projects) || []; if (!projs.length) return msg('Aucun projet.', true);
        const pc = (S.proj && projs.some(p => p.code === S.proj)) ? S.proj : projs[0].code;
        await loadProject(pc); S.con = defContract(S.D, S.dir[0].obj && S.dir[0]); S.conId = ''; S.view = 'con'; render(); return ctl();
      }
      if (a === 'conEdit') { const c = S.cons.find(x => x.id === id); S.con = JSON.parse(JSON.stringify(c.obj)); S.conId = id; await loadProject(S.con.code); D_fill(); S.view = 'con'; render(); return ctl(); }
      if (a === 'conDel') { if (!confirm('Supprimer ce contrat et toutes ses situations ?')) return; await run('st_api_del', id); await load(); return render(); }
      if (a === 'chip') { const b = +t.getAttribute('data-b'), A = S.con.blocks.slice(), k = A.indexOf(b); if (k >= 0) A.splice(k, 1); else A.push(b); return setBlocks(A); }
      if (a === 'rangeAdd') return setBlocks(S.con.blocks.concat(parseRange(root.querySelector('#st-range').value)));
      if (a === 'rangeAll') return setBlocks(S.D.blocks.slice());
      if (a === 'rangeNone') return setBlocks([]);
      if (a === 'conSave' || a === 'conPdf') {
        const C = S.con; if (!C.sid) return msg('Choisissez un sous-traitant.', true);
        if (a === 'conSave') { const nid = await run('st_api_put', 'stc', S.D.id, S.conId, '', C); S.conId = nid; await load(); const y = root.scrollTop; render(); ctl(); root.scrollTop = y; msg('Contrat enregistré.'); return; }
        const sub = S.dir.find(x => x.id === C.sid).obj, name = 'CONTRAT ' + sub.nom + ' ' + C.code;
        const r = await X.N.pdf(doc(conHTML(C, sub, S.D), CON_CSS, name), 'SOUS-TRAITANTS ' + sub.nom, name, {root: 'FACTURES'});
        try { if (window.tekyaNative && r && r.path) window.tekyaNative.open(r.path); } catch (e2) {}
        return msg('Contrat PDF enregistré : Documents\\TEKYA\\FACTURES\\SOUS-TRAITANTS ' + sub.nom);
      }
      if (a === 'sitOpen') { if (S.view === 'con' && S.conId === id) { await run('st_api_put', 'stc', S.D.id, S.conId, '', S.con); await load(); } return enterSit(id); }
      if (a === 'tog') { const b = t.getAttribute('data-b'); open_[b] = !open_[b]; return refresh(); }
      if (a === 'phAll') { const k = +t.getAttribute('data-k'); S.con.blocks.forEach(b => { S.st.blocks[b].ph[k] = 1; fitOthers(b, k); }); return refresh(); }
      if (a === 'phNone') { S.con.blocks.forEach(b => S.st.blocks[b].ph = [0, 0, 0, 0]); return refresh(); }
      if (a === 'view') { const s = S.sits.find(x => x.id === id); S.shown = s.obj.inv; showInv(S.shown); return msg('Situation N° ' + s.n + ' affichée (aperçu).'); }
      if (a === 'pdf') { const s = S.sits.find(x => x.id === id); const r = await pdfOf(s.obj.inv, null, true); return msg('PDF enregistré : ' + r.name); }
      if (a === 'pdfDraft') { const inv = makeInv(S.cur, S.st), r = await pdfOf(inv, null, false); return msg('PDF brouillon : ' + r.name); }
      if (a === 'save') {
        const R = S.cur; if (R.errors.length) return;
        const inv = makeInv(R, S.st), n = inv.n; if (!confirm((S.edit ? 'Enregistrer les modifications de la situation N° ' : 'Enregistrer la situation N° ') + n + ' ?')) return;
        const rec = recToSave(R, S.st, inv), last = lastOf(S.cid);
        await run('st_api_put', 'stc', S.D.id, S.cid, '', S.con);
        await run('st_api_put', 'sts', S.cid, S.edit && last ? last.id : '', n, rec);
        await load(); const pr = await pdfOf(inv, null, true).catch(x => { msg('Situation enregistrée, PDF non créé : ' + x.message, true); return null; });
        S.prev = lastOf(S.cid) ? lastOf(S.cid).obj : null; S.edit = false; S.shown = null; S.st = blankSt(S.con, S.D, S.prev); S.st.date = today(); render();
        if (pr) msg('Situation N° ' + n + ' enregistrée — PDF : ' + pr.name);
        return;
      }
      if (a === 'edit') {
        const last = lastOf(S.cid); if (!confirm('Charger la dernière situation (N° ' + last.n + ') pour la modifier ?')) return;
        const prevs = sitsOf(S.cid).filter(x => x.n < last.n); S.prevOfLast = prevs.length ? prevs[prevs.length - 1].obj : null;
        S.edit = true; S.shown = null; S.st = JSON.parse(JSON.stringify(last.obj.st)); S.st = blankSt(S.con, S.D, {st: S.st}); S.st.date = last.obj.date; S.st.supp = last.obj.st.supp || 0; S.st.ex = Object.assign({}, last.obj.st.ex); render(); return msg('Modification de la situation N° ' + last.n);
      }
      if (a === 'editCancel') return enterSit(S.cid);
      if (a === 'delLast') {
        const last = lastOf(S.cid); if (!confirm('Supprimer la situation N° ' + last.n + ' ?')) return;
        await run('st_api_del', last.id); try { if (window.tekyaNative && S.con) { /* le PDF reste dans le dossier : à supprimer à la main si besoin */ } } catch (e3) {}
        await load(); return enterSit(S.cid);
      }
    } catch (err) { fail(err); }
  }
  function D_fill() { S.D.items.forEach(s => { if (!(s in S.con.price)) S.con.price[s] = ''; if (!(s in S.con.cnt)) S.con.cnt[s] = ['', '']; }); }
  async function onChange(e) {
    const t = e.target, a = t.getAttribute && t.getAttribute('data-a');
    try {
      if (a === 'projSel') { await loadProject(t.value); const old = S.con; S.con = defContract(S.D, null); S.con.sid = old.sid; S.con.date = old.date; S.con.blocks = []; render(); return ctl(); }
      if (a === 'ph') { const b = t.getAttribute('data-b'), k = +t.getAttribute('data-k'); S.st.blocks[b].ph[k] = t.checked ? 1 : 0; if (t.checked) fitOthers(b, k); return refresh(); }
      if (a === 'off') { const b = t.getAttribute('data-b'), k = +t.getAttribute('data-k'), i = +t.getAttribute('data-i'); S.st.blocks[b].off[k][i] = t.checked ? 0 : 1; return refresh(); }
      if (a === 'pp') { const b = t.getAttribute('data-b'), k = +t.getAttribute('data-k'), i = +t.getAttribute('data-i'); S.st.blocks[b].pp[k][i] = Math.max(0, Math.min(100 - shareSum(S.others, b, k, i).sum, num(t.value))); return refresh(); }
    } catch (err) { fail(err); }
    if (t.getAttribute && (t.getAttribute('data-o') === 'st' || (S.view === 'sit' && t.getAttribute('data-o') === 'con'))) { onInput(e); S.shown = null; refresh(); }
  }
  /* contrat : un seul prix pour un élément …D et son jumeau …G (même nom, mêmes dimensions) */
  function syncDG(name, v) {
    if (!S.D || !S.con) return;
    groupDG(S.D).forEach(g => {
      if (!g.merged || !g.idx.some(i => S.D.items[i] === name)) return;
      g.idx.forEach(i => { const n = S.D.items[i]; S.con.price[n] = v; const inp = root && root.querySelector('input[data-p="' + n + '"]'); if (inp && inp.value !== v) inp.value = v; });
    });
  }
  function onInput(e) {
    const t = e.target; if (!t.getAttribute || !t.getAttribute('data-o')) return;
    const o = t.getAttribute('data-o'), f = t.getAttribute('data-f'), tgt = o === 'subo' ? S.subo : o === 'st' ? S.st : S.con;
    if (t.hasAttribute('data-p')) { tgt.price[t.getAttribute('data-p')] = t.value; if (o === 'con') syncDG(t.getAttribute('data-p'), t.value); }
    else if (t.hasAttribute('data-c')) { const s = t.getAttribute('data-c'); (tgt.cnt[s] = tgt.cnt[s] || ['', ''])[+t.getAttribute('data-j')] = t.value; }
    else if (t.hasAttribute('data-ex')) tgt.ex[t.getAttribute('data-ex')] = num(t.value);
    else if (t.hasAttribute('data-i')) tgt[f][+t.getAttribute('data-i')] = t.value;
    else if (f === 'supp') tgt.supp = num(t.value);
    else tgt[f] = t.value;
    if (o === 'con') ctl();
  }

  /* ---------- bouton dans chaque page projet ---------- */
  function inject() {
    const w = W(); if (!w || w.state.view !== 'project') return;
    const grid = document.querySelector('.agrid2'); if (!grid || grid.querySelector('#stBtn')) return;
    const p = (w.state.projects || []).find(x => x.id === w.state.pid); if (!p) return;
    const del = grid.querySelector('[data-act="del"]');
    const b = document.createElement('button');
    b.id = 'stBtn'; b.type = 'button'; b.className = 'acard';
    b.innerHTML = '<span class="aic"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M17 11l2 2 3-4"/></svg></span><span>' + (w.state.lang === 'ar' ? 'المقاولون' : 'Sous-traitants') + '</span>';
    b.addEventListener('click', () => open(p.code));
    grid.insertBefore(b, del || null);
  }
  let sched = false;
  const host = document.getElementById('app') || document.body;
  new MutationObserver(() => { if (sched) return; sched = true; requestAnimationFrame(() => { sched = false; try { inject(); } catch (e) {} }); }).observe(host, {childList: true, subtree: true});
  try { inject(); } catch (e) {}
  window.__stOpen = open;
  window.__st = {comp, invHTML, conHTML, blankSt, defContract};
})();

'use strict';
/* Rapport général de facturation : tous les projets (ou ceux choisis), synthèse, liste des factures, totaux.
   Lecture seule : les montants des factures sont ceux enregistrés dans chaque situation (aucun recalcul). */
const FactRep = (() => {
  const L = (fr, tr) => lang === 'fr' ? fr : tr;
  const m = n => (Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sum = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0);
  const neg = v => v < -0.005 ? ' class="neg"' : '';
  let sel = null;                                   // { idProjet: true/false } — tout coché au départ

  const ensure = () => { if (!sel) sel = {}; M.P.forEach(o => { if (!(o.id in sel)) sel[o.id] = true; }); };

  /* données d'un projet */
  function data(o) {
    let vht = null, vttc = null, types = null;
    try {
      const P = TK.read(o.code), st = TK.stored(P);
      if (st && Number(st.nb) > 0) {
        const c = TK.norm(P, st), V = TK.compute(P, c, TK.st(null, o.p.blocs.length, o.p.items.length, null), null);
        if (V && V.value && V.value.ht > 0 && !(V.errors && V.errors.length)) { vht = V.value.ht; vttc = V.value.ttc; types = V.types && V.types.length ? V.types : null; }
      }
    } catch (e) { console.error(o.code, e); }
    const inv = o.sits.map(r => {
      const s = r.obj, T = (s.inv && s.inv.t) || {};
      return { n: s.n, date: s.date || (s.inv && s.inv.date) || '', ht: Number(T.base) || 0, tva: Number(T.tva) || 0, ttc: Number(T.ttc) || 0, ret: Number(T.retAct) || 0,
        other: Object.values(T.exAct || {}).reduce((a, x) => a + (Number(x) || 0), 0), back: T.recover ? Number(T.retCum) || 0 : 0, net: Number(T.net) || 0 };
    }).sort((a, b) => (Number(a.n) - Number(b.n)));
    const bht = sum(inv, x => x.ht), bttc = sum(inv, x => x.ttc);
    return { o, vht, vttc, types, inv, bht, bttc, tva: sum(inv, x => x.tva), ret: sum(inv, x => x.ret), other: sum(inv, x => x.other), back: sum(inv, x => x.back), net: sum(inv, x => x.net),
      rht: vht == null ? null : vht - bht, rttc: vttc == null ? null : vttc - bttc, pct: vht ? bht / vht * 100 : null };
  }
  const chosen = () => { ensure(); return M.P.filter(o => sel[o.id]).map(data); };

  /* corps du rapport (même HTML pour l'aperçu et pour l'impression) */
  function body(D) {
    const tr = (cells, tag, cls) => `<tr${cls ? ` class="${cls}"` : ''}>${cells.map(c => `<${tag}${c && c.cls ? ` class="${c.cls}"` : ''}>${c && c.h != null ? c.h : c}</${tag}>`).join('')}</tr>`;
    const val = D.filter(d => d.vht != null);
    const T = { vht: sum(val, d => d.vht), vttc: sum(val, d => d.vttc), bht: sum(D, d => d.bht), bttc: sum(D, d => d.bttc), tva: sum(D, d => d.tva), ret: sum(D, d => d.ret),
      other: sum(D, d => d.other), back: sum(D, d => d.back), net: sum(D, d => d.net), n: sum(D, d => d.inv.length), bval: sum(val, d => d.bht) };
    const rest = T.vht - T.bval, restT = T.vttc - sum(val, d => d.bttc), pct = T.vht ? T.bval / T.vht * 100 : 0;
    const noval = D.filter(d => d.vht == null).length;

    const sumRows = D.map(d => tr([{ h: `<b>${esc(d.o.code)}</b> ${esc(d.o.name)}`, cls: 'l' }, d.vht == null ? '—' : m(d.vht), d.vttc == null ? '—' : m(d.vttc), m(d.bht), m(d.bttc),
      d.rht == null ? '—' : { h: m(d.rht), cls: d.rht < -0.005 ? 'neg' : '' }, d.rttc == null ? '—' : { h: m(d.rttc), cls: d.rttc < -0.005 ? 'neg' : '' },
      d.pct == null ? '—' : nf(d.pct, 1) + ' %', m(d.tva), m(d.ret), m(d.net), nf(d.inv.length)], 'td')).join('');
    const sumFoot = tr([{ h: L('TOTAL GÉNÉRAL', 'GENEL TOPLAM'), cls: 'l' }, m(T.vht), m(T.vttc), m(T.bht), m(T.bttc), { h: m(rest), cls: rest < -0.005 ? 'neg' : '' }, { h: m(restT), cls: restT < -0.005 ? 'neg' : '' },
      nf(pct, 1) + ' %', m(T.tva), m(T.ret), m(T.net), nf(T.n)], 'td', 'tot');
    const heads = ['', L('Valeur HT', 'Değer (KDV hariç)'), L('Valeur TTC', 'Değer (KDV dahil)'), L('Facturé HT', 'Faturalanan (KDV hariç)'), L('Facturé TTC', 'Faturalanan (KDV dahil)'),
      L('Reste HT', 'Kalan (KDV hariç)'), L('Reste TTC', 'Kalan (KDV dahil)'), L('% facturé', '% faturalanan'), 'TVA', L('Retenue de garantie', 'Teminat kesintisi'), L('Net à payer', 'Ödenecek net'), L('Factures', 'Fatura')];
    heads[0] = L('Projet', 'Proje');

    const blocks = D.map(d => {
      const cols = [['ht', L('Montant HT', 'KDV hariç')], ['tva', 'TVA'], ['ttc', L('Montant TTC', 'KDV dahil')], ['ret', L('Retenue de garantie', 'Teminat kesintisi')]];
      if (d.other) cols.push(['other', L('Autres retenues', 'Diğer kesintiler')]);
      if (d.back) cols.push(['back', L('Garantie restituée', 'İade edilen teminat')]);
      cols.push(['net', L('Net à payer', 'Ödenecek net')]);
      const rows = d.inv.map(x => tr([esc(x.n), esc(dmy(x.date)), ...cols.map(([k]) => m(x[k]))], 'td')).join('');
      const foot = d.inv.length ? tr([{ h: `${L('Total', 'Toplam')} ${esc(d.o.code)}`, cls: 'l' }, '', ...cols.map(([k]) => m(k === 'ht' ? d.bht : k === 'ttc' ? d.bttc : d[k]))], 'td', 'tot') : '';
      const tyHtml = d.types ? `<p class="mut">${L('Logements par type', 'Tipe göre konutlar')} : ${d.types.map(x => `<b>${esc(x.name || '—')}</b> ${nf(x.done)}/${nf(x.nb)}${x.manual ? ' ✎' : ''}`).join(' · ')} — ${L('valeur réalisée', 'tamamlanan değer')} ${m(sum(d.types, x => x.doneValue))} DA TTC</p>` : '';
      return `<div class="blk"><h3><b>${esc(d.o.code)}</b> — ${esc(d.o.name)}</h3>${tyHtml}${d.inv.length
        ? `<table><thead>${tr(['N°', 'Date', ...cols.map(c => c[1])], 'th')}</thead><tbody>${rows}</tbody><tfoot>${foot}</tfoot></table>`
        : `<p class="mut">${L('Aucune facture établie pour ce projet.', 'Bu proje için fatura düzenlenmedi.')}</p>`}</div>`;
    }).join('');

    const gen = [[L('Valeur des projets (HT)', 'Proje değeri (KDV hariç)'), T.vht], [L('Facturé (HT)', 'Faturalanan (KDV hariç)'), T.bht], [L('Reste (HT)', 'Kalan (KDV hariç)'), rest],
      ['TVA', T.tva], [L('Facturé (TTC)', 'Faturalanan (KDV dahil)'), T.bttc], [L('Retenue de garantie', 'Teminat kesintisi'), T.ret], [L('Net à payer', 'Ödenecek net'), T.net]];
    return `<div class="fr-doc"><div class="hd"><div><b class="co">TEKYA</b><div class="mut">SARL TEKYA ALUMINIUM PVC</div></div><div class="ti"><h1>${L('RAPPORT GÉNÉRAL DE FACTURATION', 'GENEL FATURALAMA RAPORU')}</h1>
<div class="mut">${new Date().toLocaleDateString('fr-FR')} · ${nf(D.length)} ${L('projet(s)', 'proje')} · ${nf(T.n)} ${L('facture(s)', 'fatura')}</div></div></div>
<h2>${L('1. Synthèse des projets', '1. Proje özeti')}</h2>
<table><thead>${tr(heads, 'th')}</thead><tbody>${sumRows}</tbody><tfoot>${sumFoot}</tfoot></table>
${noval ? `<p class="mut">${nf(noval)} ${L('projet(s) sans valeur de facturation : exclu(s) de la valeur et du reste, mais leurs factures sont comptées.', 'proje için fatura değeri yok: değer ve kalandan hariç, faturaları dahil.')}</p>` : ''}
<h2>${L('2. Liste des factures par projet', '2. Projelere göre fatura listesi')}</h2>${blocks}
<h2>${L('3. Général', '3. Genel')}</h2><div class="gen">${gen.map(([l, v]) => `<div><span>${esc(l)}</span><b${neg(v)}>${m(v)} DA</b></div>`).join('')}</div></div>`;
  }

  const CSS = `.fr-doc{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#1b2422}.fr-doc table{border-collapse:collapse;width:100%;margin:6px 0 12px}
.fr-doc th,.fr-doc td{border:1px solid #9aa5c2;padding:4px 6px;text-align:right;white-space:nowrap}.fr-doc th{background:#112756;color:#fff;font-size:10px;white-space:normal;text-align:center}
.fr-doc td.l,.fr-doc th.l{text-align:left}.fr-doc td:first-child{text-align:left}.fr-doc tr.tot td{background:#e1e8f6;font-weight:700}
.fr-doc .neg{color:#c0392b}.fr-doc .mut{color:#6b7673}.fr-doc h1{font-size:18px;margin:0;color:#112756}.fr-doc h2{font-size:14px;margin:16px 0 4px;color:#112756;border-bottom:2px solid #112756;padding-bottom:2px}
.fr-doc h3{font-size:12px;margin:10px 0 2px}.fr-doc .hd{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #112756;padding-bottom:8px}
.fr-doc .co{font-size:26px;letter-spacing:.2em;color:#112756}.fr-doc .ti{text-align:right}.fr-doc .blk{break-inside:avoid}
.fr-doc .gen{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px}.fr-doc .gen div{border:1px solid #9aa5c2;border-radius:6px;padding:8px;background:#f3f6fc;display:flex;flex-direction:column}
.fr-doc .gen span{color:#6b7673}.fr-doc .gen b{font-size:14px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}`;
  const PRINT_CSS = '@page{size:A4 landscape;margin:8mm}body{margin:0;background:#fff}' + CSS;
  const doc = D => page(body(D), PRINT_CSS, 'RAPPORT FACTURATION ' + stampName());

  /* écran : choix des projets + aperçu en direct */
  function screen() {
    ensure();
    const n = Object.values(sel).filter(Boolean).length;
    return `<div class="page">${head(L('Rapport général de facturation', 'Genel faturalama raporu'), { v: 'fact' })}
<div class="card"><div class="row"><b>${L('Projets inclus dans le rapport', 'Rapora dahil projeler')}</b><span class="mut" id="fr-count">${n} / ${M.P.length}</span>
<button class="pill small" data-fr="all">${L('Tout cocher', 'Hepsini seç')}</button><button class="pill small" data-fr="none">${L('Tout décocher', 'Hiçbirini seçme')}</button></div>
<div class="chips">${M.P.map(o => `<label class="chip"><input type="checkbox" data-frc="${esc(o.id)}" ${sel[o.id] ? 'checked' : ''}><span><b>${esc(o.code)}</b> ${esc(o.name)}</span></label>`).join('')}</div>
<div class="row"><button class="pill on" data-fr="print" id="fr-print" ${n ? '' : 'disabled'}>${L('Imprimer', 'Yazdır')}</button><button class="pill" data-fr="pdf" ${n ? '' : 'disabled'} id="fr-pdf">${t('pdf')}</button></div></div>
<style>${CSS}</style><div class="fr-sheet" id="fr-out">${n ? body(chosen()) : `<div class="mut">${L('Cochez au moins un projet.', 'En az bir proje seçin.')}</div>`}</div></div>`;
  }
  function refreshOut() {
    const n = Object.values(sel).filter(Boolean).length;
    $('#fr-count').textContent = n + ' / ' + M.P.length;
    $('#fr-out').innerHTML = n ? body(chosen()) : `<div class="mut">${L('Cochez au moins un projet.', 'En az bir proje seçin.')}</div>`;
    ['#fr-print', '#fr-pdf'].forEach(s => { $(s).disabled = !n; });
  }

  document.addEventListener('change', e => {
    const id = e.target.dataset && e.target.dataset.frc; if (id == null) return;
    sel[id] = e.target.checked; refreshOut();
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-fr]'); if (!b) return;
    const a = b.dataset.fr;
    if (a === 'all' || a === 'none') { M.P.forEach(o => { sel[o.id] = a === 'all'; }); document.querySelectorAll('[data-frc]').forEach(c => { c.checked = a === 'all'; }); refreshOut(); return; }
    const D = chosen(); if (!D.length) return;
    try {
      if (a === 'print') await native.print(doc(D), true);
      else if (a === 'pdf') await native.pdf(doc(D), 'RAPPORT FACTURATION ' + stampName(), true);
    } catch (err) { msg = String(err.message || err); render(); }
  });
  return { screen, data, body };
})();

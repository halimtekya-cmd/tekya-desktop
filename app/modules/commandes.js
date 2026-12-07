/* TEKYA – Commandes (BON DE COMMANDE / ŞANTİYE TALEP FORMU) : feuille A4 portrait générée en HTML puis PDF.
   Remplace commandes.gs : plus de feuille Google Sheet. Disposition mesurée sur un PDF réel du TEKYA d'origine. */
(function () {
  'use strict';
  const X = window.tekyaX; if (!X) return;
  const MAX_ITEMS = 5;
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
.r{height:35.17mm;border-bottom:.15mm solid #7f7f7f}
.r>.c{border-left:.15mm solid #7f7f7f;display:flex;align-items:center;justify-content:center;text-align:center;padding:1mm;overflow:hidden}
.r>.c:first-child{border-left:0}
.b{font-weight:700}
.im{padding:1.5mm!important}
.im img{max-width:38mm;max-height:32mm;object-fit:contain;display:block}
.fr{grid-template-columns:15.7mm 64mm 35.6mm 62.5mm}
.f1{height:3mm}.f2{height:25.4mm}.f3{height:4.6mm}.f4{height:34mm}
.fr>div{border-top:.15mm solid #7f7f7f;border-left:.15mm solid #7f7f7f;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:700;font-size:5.5pt;line-height:1.15}
.fr>.n{grid-row:span 4;border-left:0;border-top:.15mm solid #7f7f7f}
.fr>div.f1,.fr>div.f3{align-self:stretch}
</style></head><body><div class="pg">
<div class="g hd"><div style="font-size:5.5pt">PROJET</div><div style="font-size:${fit(nm, 6.5, 6, 5.5, 56, 80)}pt;line-height:1.25">${esc(nm)}</div>
<div style="font-size:12pt">${esc(c.code)}</div><div style="font-size:12pt">${esc(c.blocTxt)}</div><div style="font-size:7pt">CODE</div><div style="font-size:${fit(c.orderCode, 12, 10.5, 9, 14, 18)}pt">${esc(c.orderCode)}</div></div>
<div class="tb">
<div class="g t"><div class="ttl">BON DE COMMANDE (ŞANTİYE TALEP FORMU)</div><div class="dl">DATE</div><div class="dv">${esc(c.dateTxt)}</div></div>
<div class="g bd"><div>No</div><div>DOĞRAMA ŞEKLİ /SCHEMA</div><div>PROJE ÖLÇÜSÜ</div><div>ÖLÇÜ/ MESURES</div><div>TALEP MİKTARI<br>/QUANTITÉ DEMANDÉE</div><div>TALEP MİKTARI</div></div>
${rows.join('')}
<div class="g fr" style="grid-template-rows:2.54mm 25.4mm 4.6mm 34.2mm">
<div class="n"></div><div class="f1">SEVKİYAT TARİHİ</div><div class="f1">____/____</div><div class="f1">İMALAT TARİHİ</div>
<div style="grid-column:2/3"></div><div></div><div></div>
<div>FABRİKA<br>USTA BAŞI</div><div>TALEBİ ONAYLAYAN</div><div>TALEP EDEN</div>
<div></div><div></div><div></div>
</div></div></div></body></html>`;
  }

  /* ---------- API : création / liste / suppression ---------- */
  const store = () => { const o = X.N.get('orders'); return o && Array.isArray(o.list) ? o : {v: 1, list: []}; };

  /* quantités déjà commandées pour un projet : per[item][bloc] (commandes par bloc) et leg[item] (anciennes commandes sans détail par bloc) */
  function orderedMap(pid) {
    const per = {}, leg = {};
    store().list.forEach(r => {
      if (String(r.pid) !== String(pid)) return;
      ((r.spec || {}).items || []).forEach(x => {
        const i = x.i;
        if (x.qb && typeof x.qb === 'object') {
          per[i] = per[i] || {};
          Object.keys(x.qb).forEach(b => { per[i][b] = (per[i][b] || 0) + (parseInt(x.qb[b], 10) || 0); });
        } else leg[i] = (leg[i] || 0) + (parseInt(x.q, 10) || 0);
      });
    });
    return {per, leg};
  }
  const propOf = (p, b, i) => { const W = window.__wm; return (W && typeof W.bTot === 'function') ? Math.floor(r2(W.bTot(p, p.blocs[b], i)) + 1e-9) : null; };

  /* pour l'écran Commande : PROPOSER / déjà commandé / reste, par élément et par bloc */
  X.register('apiOrderRemaining', async id => {
    const p = (await X.projects()).find(x => String(x.id) === String(id));
    if (!p) throw new Error('Projet introuvable');
    const {per, leg} = orderedMap(p.id);
    return p.items.map((name, i) => {
      const blocs = p.blocs.map((_, b) => {
        const pr = propOf(p, b, i), od = (per[i] || {})[b] || 0;
        return {b, proposer: pr, ordered: od, remaining: pr == null ? null : Math.max(0, pr - od)};
      });
      const ok = blocs.every(x => x.remaining != null);
      const total = ok ? Math.max(0, blocs.reduce((a, x) => a + x.remaining, 0) - (leg[i] || 0)) : null;
      return {i, name: String(name), legacy: leg[i] || 0, blocs, remaining: total};
    });
  });

  X.register('apiCreateOrder', async (id, o) => {
    const p = (await X.projects()).find(x => String(x.id) === String(id));
    if (!p) throw new Error('Projet introuvable');
    if (!o || !/^\d{4}-\d{2}-\d{2}$/.test(String(o.date))) throw new Error('Date invalide');
    const nb = p.blocs.length, ni = p.items.length;
    const seen = {};
    const split = (o.items || []).some(x => x && x.qb && typeof x.qb === 'object');
    let blocs, items;
    if (split) {
      /* quantité par bloc : x.qb = {indexBloc: quantité} ; q = somme des blocs */
      items = (o.items || []).map(x => {
        const qb = {}; let q = 0;
        Object.keys((x && x.qb) || {}).forEach(k => {
          const b = parseInt(k, 10), v = parseInt(x.qb[k], 10);
          if (b >= 0 && b < nb && v > 0) { qb[b] = (qb[b] || 0) + v; q += v; }
        });
        return {i: parseInt(x.i, 10), q, qb};
      }).filter(x => x.i >= 0 && x.i < ni && x.q > 0 && !seen[x.i] && (seen[x.i] = true));
      blocs = Array.from(new Set([].concat(...items.map(x => Object.keys(x.qb).map(Number))))).sort((a, b) => a - b);
    } else {
      blocs = Array.from(new Set((o.blocs || []).map(b => parseInt(b, 10)))).filter(b => b >= 0 && b < nb).sort((a, b) => a - b);
      items = (o.items || []).map(x => ({i: parseInt(x.i, 10), q: parseInt(x.q, 10)})).filter(x => x.i >= 0 && x.i < ni && x.q > 0 && !seen[x.i] && (seen[x.i] = true));
    }
    if (!blocs.length) throw new Error('Aucun bloc sélectionné');
    if (!items.length) throw new Error('Aucun élément');
    if (items.length > MAX_ITEMS) throw new Error('Maximum ' + MAX_ITEMS + ' éléments par commande');
    /* la quantité commandée ne dépasse pas le reste = PROPOSER − déjà commandé (même formules que l'écran) */
    if (window.__wm && typeof window.__wm.bTot === 'function') {
      const {per, leg} = orderedMap(p.id);
      items.forEach(x => {
        const nm = '« ' + p.items[x.i] + ' »', od = per[x.i] || {};
        const room = b => Math.max(0, propOf(p, b, x.i) - (od[b] || 0));
        if (x.qb) {
          Object.keys(x.qb).forEach(k => {
            if (x.qb[k] > room(+k)) throw new Error('BLOC ' + (+k + 1) + ' – ' + nm + ' : ' + x.qb[k] + ' > reste ' + room(+k));
          });
          let all = 0; p.blocs.forEach((_, b) => { all += room(b); });
          all = Math.max(0, all - (leg[x.i] || 0));
          if (x.q > all) throw new Error('Quantité supérieure au reste pour ' + nm + ' : ' + x.q + ' > ' + all);
        } else {
          let max = 0; blocs.forEach(b => { max += room(b); });
          max = Math.max(0, max - (leg[x.i] || 0));
          if (x.q > max) throw new Error('Quantité supérieure au reste pour ' + nm + ' : ' + x.q + ' > ' + max);
        }
      });
    }
    const lib = X.getLib(), d = String(o.date).split('-');
    const dateTxt = d[2] + '/' + d[1] + '/' + d[0], dateCode = d[2] + d[1] + d[0];
    const ctx = {
      project: String(p.name), code: String(p.code), orderCode: dateCode + p.code, dateTxt,
      blocTxt: 'BLOC ' + blocs.map(b => b + 1).join(' + '),
      rows: items.map(it => {
        const k = X.key((p.pics || [])[it.i]), dim = dimTxt((p.dims || [])[it.i]);
        return {name: String(p.items[it.i]), img: (k && lib.images[k]) || '', dim, des: (k && lib.desig[k] && lib.desig[k].tr) || '', q: it.q};
      })
    };
    const name = safe(p.code) + dateCode;
    const res = await X.N.pdf(orderHTML(ctx), safe(p.code) || String(p.id), name);
    const rec = {id: X.uuid(), pid: String(p.id), name: res.name || name, date: o.date, blocs: blocs.map(b => b + 1).join(' + '), code: ctx.orderCode,
      url: res.url, path: res.path || null, ts: Date.now(), spec: {date: o.date, blocs, items}};
    const st = store(); st.list.push(rec); X.N.set('orders', st);
    return {ok: true, id: rec.id, url: rec.url, name: rec.name};
  });

  X.register('apiListOrders', async pid => store().list.filter(r => String(r.pid) === String(pid))
    .sort((a, b) => b.ts - a.ts).map(r => ({id: r.id, name: r.name, url: r.url, date: r.date, blocs: r.blocs, code: r.code, ts: r.ts})));

  X.register('apiDeleteOrder', async id => {
    const st = store(), r = st.list.find(x => x.id === id);
    if (!r) return {ok: true};
    st.list = st.list.filter(x => x.id !== id); X.N.set('orders', st);
    if (r.path) { try { await X.N.trash(r.path); } catch (e) { /* fichier déjà supprimé */ } }
    return {ok: true};
  });

  window.tekyaOrderHTML = orderHTML;   /* utile pour les tests */
})();

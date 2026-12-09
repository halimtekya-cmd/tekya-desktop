'use strict';
/* Calcul libre (projet fictif ou copie d'un projet) : même moteur que la facturation, rien n'est enregistré. */
const Calc = (() => {
  const PH = ['Pose', 'Vitrage', 'Réglage', 'Réception'];
  let S = null;
  const blank = () => ({ src: '', nb: '', prix: 130000, tva: 9, pct: [70, 15, 10, 5], rows: [{ n: 'F1', d: '', q: '', ref: '', fix: 30 }, { n: 'F2', d: '', q: '', ref: '', fix: '' }], res: null });
  const L = (fr, tr) => lang === 'fr' ? fr : tr;

  function load(id) {
    const o = M.P.find(x => x.id === id);
    if (!o) { S = blank(); return; }
    const P = TK.read(o.code), c = TK.norm(P, TK.stored(P)), V = TK.compute(P, c, TK.st(null, o.p.blocs.length, o.p.items.length, null), null);
    S = { src: id, nb: c.nb || '', prix: c.prix, tva: c.tva, pct: c.pct.slice(), res: null,
      rows: V.groups.map(g => ({ n: g.short, d: g.dim || '', q: g.qtot, ref: g.ref, fix: g.fixed })) };
    compute();
  }
  function compute() {
    const rows = S.rows.filter(r => String(r.n).trim());
    const names = rows.map(r => String(r.n).trim());
    if (!rows.length) { S.res = { errors: [L('Ajoutez au moins un élément.', 'En az bir eleman ekleyin.')] }; return; }
    if (new Set(names).size !== names.length) { S.res = { errors: [L('Deux éléments portent le même nom.', 'İki eleman aynı ada sahip.')] }; return; }
    const num = v => parseFloat(String(v).replace(/\s/g, '').replace(',', '.')) || 0;
    const qty = rows.map(r => Math.max(0, Math.round(num(r.q))));
    const P = { id: 'sim', code: 'SIM', name: 'Simulation', data: { code: 'SIM', items: names, dims: rows.map(r => r.d), log: [], mats: names.map(() => ({})),
      blocs: [{ floors: 1, under: 0, custom: true, normal: qty, underc: names.map(() => 0), f: names.map(() => '') }] } };
    const ref = {}, fixed = {}, keys = names.map(n => n);
    keys.forEach((k, i) => { ref[k] = rows[i].ref; fixed[k] = rows[i].fix; });
    const cfg = TK.norm(P, { nb: num(S.nb), prix: num(S.prix), tva: num(S.tva), pct: S.pct.map(num), ref, fixed, logItem: '' });
    /* F3D et F3G saisis séparément sont réunis par le moteur sous « F3 » */
    Object.keys(cfg.ref).forEach(k => { if (!(k in ref)) { const m = keys.find(n => n.replace(/(\d)[DG]$/i, '$1') === k); cfg.ref[k] = m ? (ref[m] === '' ? '' : num(ref[m])) : ''; cfg.fixed[k] = m ? (fixed[m] === '' ? '' : num(fixed[m])) : ''; } });
    S.res = TK.compute(P, cfg, TK.st(null, 1, names.length, null), null);
  }
  const inp = (key, v, extra) => `<input data-c="${key}" value="${esc(v == null ? '' : v)}" ${extra || ''}>`;
  function result() {
    const R = S.res; if (!R) return '';
    if (R.errors && R.errors.length) return `<div class="note">${R.errors.map(esc).join('<br>')}</div>`;
    const f = (n, d) => (Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
    const sum = k => R.groups.reduce((a, g) => a + (Number(k(g)) || 0), 0);
    return `<div class="grid">${[[L('Valeur HT', 'KDV hariç değer'), R.value.ht], ['TVA', R.value.ttc - R.value.ht], [L('Valeur TTC', 'KDV dahil değer'), R.value.ttc]].map(([l, v]) => `<div class="card"><div class="mut">${l}</div><div class="num">${f(v, 2)}</div></div>`).join('')}</div>
${table([t('element'), t('dim'), L('Qté totale', 'Toplam adet'), L('Part de Pose %', 'Montaj payı %'), L('Poids %', 'Ağırlık %'), L('Prix pièce HT', 'Birim fiyat'), L('Prix pièce TTC', 'Birim fiyat KDV dahil'), L('Valeur HT', 'Değer'), ...PH],
      R.groups.map(g => [esc(g.short), esc(g.dim), f(g.qtot, 0), f(g.part, 4), f(g.w, 4), f(g.priceHT, 4), f(g.priceTTC, 4), f(g.valHT, 2), ...g.ph.map(x => f(x, 2))]),
      [t('total'), '', f(sum(g => g.qtot), 0), f(sum(g => g.part), 4), f(sum(g => g.w), 4), '', '', f(R.value.sumHT, 2), ...PH.map((_, k) => f(sum(g => g.ph[k]), 2))])}
<div><button class="pill" data-k="pdf">${t('pdf')}</button></div>`;
  }
  function html() {
    if (!S) S = blank();
    return `<div class="card"><div class="fields"><label>${L('Projet', 'Proje')}<select data-c="src"><option value="">${L('Projet fictif', 'Hayali proje')}</option>${M.P.map(o => `<option value="${esc(o.id)}" ${S.src === o.id ? 'selected' : ''}>${esc(o.code)}</option>`).join('')}</select></label>
<label>${L('Nombre de logements', 'Konut sayısı')}${inp('nb', S.nb)}</label><label>${L('Valeur du logement TTC', 'Konut değeri (KDV dahil)')}${inp('prix', S.prix)}</label><label>TVA %${inp('tva', S.tva)}</label>
${PH.map((p, k) => `<label>${p} %${inp('pct.' + k, S.pct[k])}</label>`).join('')}</div></div>
<div class="scroll"><table class="t"><thead><tr>${[t('element'), t('dim'), L('Qté totale', 'Toplam adet'), L('Prix de référence', 'Referans fiyat'), L('Part Pose fixe %', 'Sabit montaj payı %'), ''].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>
${S.rows.map((r, i) => `<tr>${['n', 'd', 'q', 'ref', 'fix'].map(k => `<td>${inp('row.' + i + '.' + k, r[k], 'aria-label="' + k + ' ' + (i + 1) + '"')}</td>`).join('')}<td><button class="tool" data-k="del" data-i="${i}" aria-label="${L('Supprimer', 'Sil')}">×</button></td></tr>`).join('')}</tbody></table></div>
<div class="row"><button class="pill" data-k="add">+ ${t('element')}</button><button class="pill on" data-k="run">${L('Calculer', 'Hesapla')}</button><button class="pill" data-k="reset">${L('Effacer', 'Temizle')}</button></div>
<div id="calc-res">${result()}</div>`;
  }
  const mount = () => {};
  document.addEventListener('input', e => {
    const k = e.target.dataset && e.target.dataset.c; if (!k || !S) return;
    if (k === 'src') { if (e.target.value) load(e.target.value); else S = blank(); render(); return; }
    const p = k.split('.');
    if (p[0] === 'row') S.rows[p[1]][p[2]] = e.target.value; else if (p[0] === 'pct') S.pct[p[1]] = e.target.value; else S[k] = e.target.value;
    if (S.res) { S.res = null; $('#calc-res').innerHTML = ''; }
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-k]'); if (!b || !S) return;
    const k = b.dataset.k;
    if (k === 'add') S.rows.push({ n: '', d: '', q: '', ref: '', fix: '' });
    else if (k === 'del') { S.rows.splice(Number(b.dataset.i), 1); S.res = null; }
    else if (k === 'reset') S = blank();
    else if (k === 'run') { try { compute(); } catch (err) { S.res = { errors: [err.message] }; } }
    else if (k === 'pdf') {
      const tb = $('#calc-res table').outerHTML, cards = $('#calc-res .grid').innerText;
      await native.pdf('<!doctype html><meta charset="utf-8"><style>@page{size:A4 landscape;margin:8mm}body{font-family:Arial;font-size:9px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #777;padding:3px;text-align:right}</style><h2>Calcul — simulation</h2><pre>' + esc(cards) + '</pre>' + tb, 'Calcul simulation', true);
      return;
    }
    render();
  });
  return { html, mount, load, state: () => S };
})();

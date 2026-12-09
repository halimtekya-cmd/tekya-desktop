'use strict';
/* Facturation de l'entreprise : liste des projets, puis résumé et factures d'un projet. Lecture seule.
   Estimation voulue : élément de référence posé = logement terminé. */
const Fact = (() => {
  const L = (fr, tr) => lang === 'fr' ? fr : tr;
  const m = n => (Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /* null = réglages de facturation absents */
  function info(o) {
    try {
      const P = TK.read(o.code), st = TK.stored(P);
      if (!st || !(Number(st.nb) > 0)) return null;
      const c = TK.norm(P, st), value = c.valTTC != null ? c.valTTC : c.nb * c.prix, ht = v => v / (1 + c.tva / 100);
      const i = o.p.items.findIndex(it => TK.short({ code: o.code }, it) === c.logItem);
      const r = { nb: c.nb, prix: c.prix, tva: c.tva, item: c.logItem, div: c.logDiv, value, ht, qty: null, done: null, doneValue: null, rest: null, over: false };
      if (c.special && c.types.length) {            // projet spécial : plusieurs types de logements
        r.types = c.types.map(tp => {
          const k = o.p.items.findIndex(it => TK.short({ code: o.code }, it) === tp.item);
          const qty = k < 0 ? null : o.real.reduce((a, row) => a + (Number(row[k]) || 0), 0);
          const auto = qty == null ? null : Math.min(tp.nb, Math.floor(qty / tp.div + 1e-9));
          const done = tp.done !== '' ? tp.done : (auto == null ? 0 : auto);
          return { name: tp.name, nb: tp.nb, prix: tp.prix, item: tp.item, div: tp.div, qty, manual: tp.done !== '', done, value: tp.nb * tp.prix, doneValue: done * tp.prix };
        });
        r.done = r.types.reduce((a, x) => a + x.done, 0); r.doneValue = r.types.reduce((a, x) => a + x.doneValue, 0); r.rest = value - r.doneValue;
        r.dup = c.types.some((a, x) => a.item && c.types.some((b, y) => y < x && b.item === a.item));
        return r;
      }
      if (i >= 0) {
        r.qty = o.real.reduce((a, row) => a + (Number(row[i]) || 0), 0);
        const n = Math.floor(r.qty / c.logDiv + 1e-9);
        r.over = n > c.nb;
        r.done = Math.min(n, c.nb);          // jamais plus que le nombre de logements du projet
        r.doneValue = r.done * c.prix;
        r.rest = value - r.doneValue;
      }
      return r;
    } catch (e) { console.error(o.code, e); return null; }
  }

  const list = () => `<div class="page narrow">${head(L('Facturation', 'Faturalama'), { v: 'projects' })}<div class="row"><button class="pill on" ${go({ v: 'factrep' })}>${L('Rapport général de facturation', 'Genel faturalama raporu')}</button></div><div class="lines">${M.P.map(o => `<button class="line" ${go({ v: 'factp', id: o.id })}><b>${esc(o.code)}</b><span>${esc(o.name)}</span><i aria-hidden="true">›</i></button>`).join('') || `<div class="mut">${t('empty')}</div>`}</div></div>`;

  function typesData(r) {
    return { heads: [L('Type', 'Tip'), L('Nombre', 'Adet'), L('Prix du logement (TTC)', 'Konut değeri'), L('Élément de réf.', 'Referans'), L('Réalisés', 'Tamamlanan'), L('Valeur TTC', 'Değer'), L('Valeur réalisée TTC', 'Tamamlanan değer')],
      rows: r.types.map(x => [esc(x.name || '—'), nf(x.nb), m(x.prix), esc(x.item || '—'), nf(x.done) + (x.manual ? ' ✎' : ''), m(x.value), m(x.doneValue)]),
      foot: [t('total'), nf(r.nb), '', '', nf(r.done), m(r.value), m(r.doneValue)] };
  }
  const typesTable = r => { const d = typesData(r); return `<h2>${L('Types de logements', 'Konut tipleri')}</h2>${table(d.heads, d.rows, d.foot)}`; };

  function cards(r) {
    if (!r) return `<div class="note">${L('Non défini : les réglages de facturation de ce projet ne sont pas enregistrés.', 'Tanımsız: bu projenin faturalama ayarları kayıtlı değil.')}</div>`;
    const money2 = v => v == null ? ['—', ''] : [m(v) + ' DA', 'HT : ' + m(r.ht(v)) + ' DA'];
    const items = [
      [L('Valeur du projet (TTC)', 'Proje değeri (KDV dahil)'), ...money2(r.value)],
      [L('Logements', 'Konut'), nf(r.nb), r.types ? L('Types', 'Tip') + ' : ' + nf(r.types.length) : L('Valeur du logement', 'Konut değeri') + ' : ' + m(r.prix) + ' DA'],
      [L('Logements réalisés', 'Tamamlanan konut'), r.done == null ? '—' : nf(r.done), r.done == null ? '' : nf(r.nb ? r.done / r.nb * 100 : 0, 1) + ' %' + (r.types ? '' : ' · ' + r.item + ' : ' + nf(r.qty, 2) + ' ÷ ' + nf(r.div, 2))],
      [L('Valeur estimée des logements réalisés (TTC)', 'Tamamlanan konutların tahmini değeri'), ...money2(r.doneValue)],
      [L('Reste du projet (TTC)', 'Projeden kalan'), ...money2(r.rest)]];
    return `<div class="grid">${items.map(([l, v, s]) => `<div class="card"><div class="mut">${esc(l)}</div><div class="num mid">${esc(v)}</div><div class="mut">${esc(s)}</div></div>`).join('')}</div>
${r.dup ? `<div class="note">${L('Un même élément de référence est utilisé par deux types : les logements sont comptés deux fois.', 'Aynı referans eleman iki tipte kullanılıyor: konutlar iki kez sayılır.')}</div>` : ''}${r.types ? typesTable(r) : ''}${r.done == null ? `<div class="note">${L('Élément de référence introuvable dans ce projet', 'Referans eleman bu projede bulunamadı')} : ${esc(r.item || '—')}</div>` : ''}${r.over ? `<div class="note">${L('La quantité réalisée de l’élément de référence dépasse le nombre de logements : vérifiez.', 'Referans elemanın yapılan miktarı konut sayısını aşıyor: kontrol edin.')}</div>` : ''}`;
  }

  /* montants tels qu'enregistrés dans chaque situation : aucun recalcul */
  function invoices(o) {
    const rows = o.sits.map(r => {
      const s = r.obj, T = (s.inv && s.inv.t) || {};
      return { n: s.n, date: dmy(s.date || (s.inv && s.inv.date)), ht: T.base, tva: T.tva, ttc: T.ttc, ret: T.retAct,
        other: Object.values(T.exAct || {}).reduce((a, x) => a + (Number(x) || 0), 0), back: T.recover ? Number(T.retCum) || 0 : 0, net: T.net };
    });
    const cols = [['ht', L('Montant HT', 'KDV hariç')], ['tva', 'TVA'], ['ttc', L('Montant TTC', 'KDV dahil')], ['ret', L('Retenue de garantie', 'Teminat kesintisi')]];
    if (rows.some(x => x.other)) cols.push(['other', L('Autres retenues', 'Diğer kesintiler')]);
    if (rows.some(x => x.back)) cols.push(['back', L('Garantie restituée', 'İade edilen teminat')]);
    cols.push(['net', L('Net à payer', 'Ödenecek net')]);
    return { heads: ['N°', 'Date', ...cols.map(c => c[1])],
      rows: rows.map(x => [esc(x.n), esc(x.date), ...cols.map(([k]) => x[k] == null ? '—' : m(x[k]))]),
      foot: rows.length ? [t('total'), '', ...cols.map(([k]) => m(rows.reduce((a, x) => a + (Number(x[k]) || 0), 0)))] : null };
  }

  function project(o) {
    const v = invoices(o), open = o.sits.map((_, i) => `<button class="pill small" data-a="inv" data-i="${i}">${t('open')}</button>`);
    return sub(o, L('Facturation', 'Faturalama'), `<div class="row"><button class="pill" data-a="fpdf">${t('pdf')}</button></div>${cards(info(o))}
<h2>${L('Factures', 'Faturalar')}</h2>${table([...v.heads, ''], v.rows.map((r, i) => [...r, open[i]]), v.foot && [...v.foot, ''])}`)
      .replace(`${go({ v: 'project', id: o.id })}>‹`, `${go({ v: 'fact' })}>‹`);   // « Retour » revient à la liste Facturation
  }

  async function pdf(o) {
    const r = info(o), v = invoices(o), name = 'FACTURATION ' + o.code + ' ' + stampName();
    const tr = (a, tag) => '<tr>' + a.map(c => `<${tag}>${c}</${tag}>`).join('') + '</tr>';
    const val = x => x == null ? '—' : m(x) + ' DA';
    const resume = !r ? '<p>' + L('Réglages de facturation non définis.', 'Faturalama ayarları tanımsız.') + '</p>' : '<table>' + [
      [L('Valeur du projet (TTC)', 'Proje değeri (KDV dahil)'), val(r.value)], [L('Logements', 'Konut'), nf(r.nb)],
      [L('Valeur du logement', 'Konut değeri'), val(r.prix)], [L('Logements réalisés', 'Tamamlanan konut'), r.done == null ? '—' : nf(r.done)],
      [L('Valeur estimée des logements réalisés (TTC)', 'Tamamlanan konutların tahmini değeri'), val(r.doneValue)], [L('Reste du projet (TTC)', 'Projeden kalan'), val(r.rest)]
    ].map(a => tr(a.map(esc), 'td')).join('') + '</table>';
    const ty = r && r.types ? (d => '<h3>' + L('Types de logements', 'Konut tipleri') + '</h3><table>' + tr(d.heads.map(esc), 'th') + d.rows.map(a => tr(a, 'td')).join('') + tr(d.foot.map(esc), 'th') + '</table>')(typesData(r)) : '';
    const inv = v.rows.length ? '<table>' + tr(v.heads.map(esc), 'th') + v.rows.map(a => tr(a, 'td')).join('') + tr(v.foot.map(esc), 'th') + '</table>' : '<p>' + t('empty') + '</p>';
    await native.pdf('<!doctype html><meta charset="utf-8"><style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial;font-size:11px}table{border-collapse:collapse;width:100%;margin-bottom:14px}th,td{border:1px solid #777;padding:5px;text-align:right}td:first-child,th:first-child{text-align:left}</style><h2>'
      + esc(name) + '</h2><p>' + esc(o.name) + '</p>' + resume + ty + '<h3>' + L('Factures', 'Faturalar') + '</h3>' + inv, name, true);
  }
  return { info, list, project, pdf };
})();

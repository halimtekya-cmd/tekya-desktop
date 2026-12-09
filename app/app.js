'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const app = $('#app'), over = $('#over');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n, d) => (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: d || 0 });
const money = n => n == null ? '—' : nf(n) + ' DA';
const dmy = s => String(s || '').split('-').reverse().join('/');
const pc = (a, b) => b > 0 ? Math.min(100, Math.round(a / b * 100)) : 0;
const norm = s => String(s).toLocaleLowerCase('fr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');

const TX = {
  back: ['Retour', 'Geri'], home: ['Synthèse générale', 'Genel özet'], projects: ['Projets', 'Projeler'], see: ['Voir les projets', 'Projeleri göster'],
  value: ['Valeur des projets (HT)', 'Projelerin değeri (KDV hariç)'], pvalue: ['Valeur du projet (HT)', 'Proje değeri (KDV hariç)'], done: ['Réalisé sur chantier', 'Sahada yapılan'],
  billed: ['Facturé (situations)', 'Faturalanan (hakedişler)'], unbilled: ['Réalisé non facturé', 'Yapılan, faturalanmamış'], left: ['Reste', 'Kalan'],
  progress: ['Avancement (quantités)', 'İlerleme (miktar)'], units: ['Logements', 'Konut'], elements: ['Éléments', 'Elemanlar'], element: ['Élément', 'Eleman'], dim: ['Dimension', 'Ölçü'],
  noval: ['projet(s) sans valeur de facturation, non compté(s) dans les montants', 'proje için fatura değeri yok, tutarlara dahil değil'],
  search: ['Rechercher : nom, code, élément, dimension, sous-traitant, commande…', 'Ara: ad, kod, eleman, ölçü, taşeron, sipariş…'], none: ['Aucun résultat', 'Sonuç yok'],
  tables: ['Tableaux', 'Tablolar'], tdesc: ['PROPOSER · REALISER · RESTE', 'PROPOSER · REALISER · RESTE'], edesc: ['Images, dimensions, quantités', 'Resimler, ölçüler, miktarlar'],
  details: ['Détails du projet', 'Proje detayları'], ddesc: ['Quantités et valeurs', 'Miktarlar ve değerler'], orders: ['Commandes', 'Siparişler'], odesc: ['Bons de commande', 'Sipariş formları'],
  subs: ['Sous-traitants', 'Taşeronlar'], sdesc: ['Contrats et situations', 'Sözleşmeler ve hakedişler'], inv: ['Factures TEKYA', 'TEKYA faturaları'], idesc: ['Situations établies', 'Hakedişler'],
  map: ['Localisation', 'Konum'], total: ['Total', 'Toplam'], open: ['Ouvrir', 'Aç'], pdf: ['Enregistrer en PDF', 'PDF olarak kaydet'], close: ['Fermer', 'Kapat'], situation: ['Situation', 'Hakediş'],
  amount: ['Montant', 'Tutar'], order: ['Commande', 'Sipariş'], blocs: ['Blocs', 'Bloklar'], contract: ['Contrat', 'Sözleşme'], empty: ['Rien à afficher', 'Gösterilecek bir şey yok'],
  nopic: ['Pas d’image', 'Resim yok'], refresh: ['Actualiser', 'Yenile'], settings: ['Réglages', 'Ayarlar'], updated: ['Mis à jour', 'Güncellendi'], loading: ['Actualisation…', 'Güncelleniyor…'],
  link: ['Lien du Web App (…/exec)', 'Web App bağlantısı (…/exec)'], token: ['Jeton de lecture (VIEW_TOKEN)', 'Okuma anahtarı (VIEW_TOKEN)'], save: ['Enregistrer', 'Kaydet'],
  imp: ['Charger une sauvegarde (.json)', 'Yedek yükle (.json)'], enter: ['Entrer', 'Giriş'], calcul: ['Calcul', 'Hesaplama'], calchint: ['Simulation uniquement : rien n\u2019est enregistré', 'Sadece hesaplama: hiçbir şey kaydedilmez'], pieces: ['total pièces', 'toplam parça'],
  noorders: ['Aucune commande reçue de Google. Dans le programme principal, installez le nouveau gsync.js puis « Mettre à jour Google Sheet ». Une sauvegarde .json ne contient pas les commandes.', 'Google\u2019dan sipariş gelmedi. Ana programda yeni gsync.js dosyasını kurup Google Sheet\u2019i güncelleyin.'], nofolder: ['dossier introuvable', 'klasör bulunamadı'],
  calc: ['Réalisé = quantités REALISER (pose) + phases cochées dans la dernière situation', 'Yapılan = REALISER miktarları (montaj) + son hakedişte işaretli aşamalar']
};
let lang = 'fr', route = { v: 'splash' }, M = { P: [], at: 0 }, q = '', msg = '', cfg = {};
try { lang = localStorage.getItem('lang') || 'fr'; } catch (e) {}
const t = k => TX[k][lang === 'fr' ? 0 : 1];

/* ---------- modèle : tous les calculs passent par le moteur du programme principal ---------- */
function build(c) {
  const L = (c && c.lib) || {}, base = window.SEED || { images: {}, desig: {} };
  const desig = Object.assign({}, base.desig);
  Object.keys(L.desig || {}).forEach(k => { const a = desig[k] || {}, b = L.desig[k] || {}; desig[k] = { fr: b.fr || a.fr || '', tr: b.tr || a.tr || '' }; });
  window.__lib = { images: Object.assign({}, base.images, L.images || {}), desig };
  const info = { orders: ((c && c.orders) || []).length, images: Object.keys(L.images || {}).length, schema: (c && c.schema) || null };
  localStorage.setItem('tekya_local_db_v1', JSON.stringify({ v: 1, data: (c && c.data) || [], fact: (c && c.fact) || [] }));
  TK.reset();
  const rows = TK.rows(), loc = TK.loc(), orders = (c && c.orders) || [];
  const dir = {}; rows.filter(r => r.kind === 'stp').forEach(r => { dir[r.id] = (r.obj && r.obj.nom) || ''; });
  const P = TK.list().map(p => {
    const real = TK.real(p);
    const prop = p.blocs.map((b, bi) => p.items.map((_, i) => TK.bTot(p, b, i, bi)));
    const sum = f => p.blocs.reduce((s, _, b) => s + p.items.reduce((a, __, i) => a + f(b, i), 0), 0);
    const o = { p, id: String(p.id), code: String(p.code), name: String(p.name), prop, real,
      rest: prop.map((r, b) => r.map((v, i) => Math.max(0, Math.round((v - (real[b][i] || 0)) * 100) / 100))),
      qp: sum((b, i) => prop[b][i]), qr: sum((b, i) => Math.min(prop[b][i], real[b][i] || 0)),
      map: loc[String(p.code).toUpperCase()] || '', value: null, done: null, billed: null, units: 0,
      sits: rows.filter(r => r.kind === 'sit' && r.pid === String(p.id) && r.obj).sort((a, b) => a.obj.n - b.obj.n),
      cons: rows.filter(r => r.kind === 'stc' && r.pid === String(p.id) && r.obj).map(r => ({ r, name: dir[r.obj.sid] || '', sits: rows.filter(s => s.kind === 'sts' && s.pid === r.id && s.obj).sort((a, b) => Number(a.n) - Number(b.n)) })),
      orders: orders.filter(x => String(x.pid) === String(p.id)).sort((a, b) => b.ts - a.ts) };
    try {
      const FP = TK.read(p.code), stored = TK.stored(FP);
      if (stored && Number(stored.nb) > 0) {
        const fc = TK.norm(FP, stored), nb = p.blocs.length, ni = p.items.length, last = o.sits.length ? o.sits[o.sits.length - 1].obj : null;
        const V = TK.compute(FP, fc, TK.st(null, nb, ni, null), null);
        /* réalisé : quantités REALISER actuelles ; pose toujours, autres phases comme dans la dernière situation */
        const s = TK.st(null, nb, ni, last);
        s.blocks.forEach(b => { b.ph[0] = 1; b.qty = b.qty.map(() => null); });
        const D = TK.compute(FP, fc, s, null);
        o.units = fc.nb; o.warn = V.errors;
        if (V.value.ht > 0 && !V.errors.length) { o.value = V.value.ht; o.done = D.cum; o.billed = last ? Number(last.cum) || 0 : 0; }
      }
    } catch (e) { console.error(o.code, e); }
    o.pct = pc(o.qr, o.qp);
    o.hay = norm([o.code, o.name, p.items.join(' '), (p.dims || []).join(' '), p.items.map((_, i) => both(o, i)).join(' '), o.cons.map(x => x.name).join(' '), o.orders.map(x => x.code + ' ' + x.name).join(' ')].join(' '));
    return o;
  });
  M = { P, at: (c && c.at) || 0, info };
}
const entry = (o, i) => { const k = __X.key((o.p.pics || [])[i]); return { k, d: (k && __lib.desig && __lib.desig[k]) || {}, img: (k && __lib.images[k]) || '' }; };
const both = (o, i) => { const d = entry(o, i).d; return (d.fr || '') + ' ' + (d.tr || ''); };
function label(o, i) {
  const d = entry(o, i).d, code = String(o.p.items[i]);
  return (lang === 'tr' ? d.tr : d.fr) || TK.desig()[TK.short({ code: o.code }, code).replace(/[DG]$/, '')] || code;
}
const isImg = s => /^data:image\//.test(s);

/* ---------- écrans ---------- */
const ic = d => `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  refresh: ic('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
  set: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>'),
  calc: ic('<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/>'),
  tables: ic('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>'),
  elements: ic('<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
  details: ic('<path d="M6 2h9l5 5v15H6Z"/><path d="M10 18v-4M13 18v-7M16 18v-2"/>'),
  orders: ic('<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  subs: ic('<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 11l2 2 4-4"/>'),
  inv: ic('<path d="M5 2h14v20l-3-2-4 2-4-2-3 2Z"/><path d="M9 7h6M9 11h6M9 15h4"/>'),
  rep: ic('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 17v-3M12 17v-6M15 17v-4"/>'),
  pin: ic('<path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/>')
};
const go = o => `data-go='${esc(JSON.stringify(o))}'`;
const head = (title, backTo, sub) => `<header class="bar-top"><button class="brand" ${go({ v: 'projects' })}>TEKYA</button>
<div class="row"><span class="stamp ${msg ? 'bad' : ''}">${esc(msg || (M.at ? t('updated') + ' ' + new Date(M.at).toLocaleString('fr-FR') : ''))}</span>
<button class="tool" data-a="rpg" title="Rapport global" aria-label="Rapport global">${I.rep}</button>
<button class="tool" data-a="rpall" title="Rapport tous projets" aria-label="Rapport tous projets">${I.inv}</button>
<button class="tool" ${go({ v: 'calc' })} title="${t('calcul')}" aria-label="${t('calcul')}">${I.calc}</button>
<button class="tool" data-a="refresh" title="${t('refresh')}" aria-label="${t('refresh')}">${I.refresh}</button>
<button class="tool" data-a="settings" title="${t('settings')}" aria-label="${t('settings')}">${I.set}</button>
<span class="lang"><button class="${lang === 'fr' ? 'on' : ''}" data-a="fr">Français</button><button class="${lang === 'tr' ? 'on' : ''}" data-a="tr">Türkçe</button></span></div></header>
<div class="title">${backTo ? `<button class="back" ${go(backTo)}>‹ ${t('back')}</button>` : ''}<h1>${esc(title)}</h1>${sub ? `<div class="mut">${esc(sub)}</div>` : ''}</div>`;
const bar = v => `<div class="bar"><i style="width:${v}%"></i></div>`;
const table = (heads, rows, foot) => `<div class="scroll"><table class="t"><thead><tr>${heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>${foot ? `<tfoot><tr>${foot.map(c => `<td>${c}</td>`).join('')}</tr></tfoot>` : ''}</table></div>${rows.length ? '' : `<div class="mut">${t('empty')}</div>`}`;
const moneyCards = (v, d, b, title) => [[title, v, 'var(--ink)'], [t('done'), d, 'var(--brand)'], [t('billed'), b, '#7fe3c0'], [t('unbilled'), v == null ? null : d - b, '#ffc371']]
  .map(([l, x, c], i) => `<div class="card"><div class="mut">${l}</div><div class="num" style="color:${c}">${money(x)}</div><div class="mut">${i && v ? nf(x / v * 100, 1) + ' %' : (v == null ? '' : t('left') + ' : ' + money(v - d))}</div></div>`).join('');

/* tableaux : éléments en colonnes (en haut), blocs en lignes (sur le côté) — comme le programme principal */
function tabData(o, tab) {
  const p = o.p, m = o[tab], fl = tab !== 'real', I = p.items.map((_, i) => i);
  const col = i => p.blocs.reduce((a, _, b) => a + (m[b][i] || 0), 0);
  const floors = b => Number(p.blocs[b].floors) || 0;
  const tot = I.reduce((a, i) => a + col(i), 0);
  return {
    fl,
    h1: ['TEKYA', ...(fl ? [lang === 'fr' ? 'NOMBRE' : 'ADET'] : []), ...p.items.map(esc), 'TOTAL'],
    h2: ['BLOC', ...(fl ? [lang === 'fr' ? 'ETAGE' : 'KAT'] : []), ...I.map(i => esc(String((p.dims || [])[i] || '').toUpperCase().replace(/[×*]/g, 'X').replace(/\s+/g, ''))), ''],
    h3: ['TOTAL', ...(fl ? [nf(p.blocs.reduce((a, _, b) => a + floors(b), 0))] : []), ...I.map(i => nf(col(i), 2)), nf(tot, 2)],
    rows: p.blocs.map((_, b) => [`<b>${b + 1}</b>`, ...(fl ? [floors(b) ? nf(floors(b)) : ''] : []), ...I.map(i => nf(m[b][i] || 0, 2)), `<b>${nf(I.reduce((a, i) => a + (m[b][i] || 0), 0), 2)}</b>`])
  };
}
function tablePdf(o, tab) {
  const T = tabData(o, tab), n = T.h1.length, name = o.code + ' ' + { prop: 'PROPOSER', real: 'REALISER', rest: 'RESTE' }[tab];
  const land = n > 15, fs = n > 22 ? 6.5 : n > 17 ? 7.5 : n > 14 ? 8.5 : 10;
  const tr = (r, tag, cls) => `<tr${cls ? ` class="${cls}"` : ''}>${r.map(c => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
  const css = `@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:9mm 8mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#112756}
.hd{display:flex;justify-content:space-between;align-items:center;background:#112756;color:#fff;border-radius:6px;padding:9px 14px;margin-bottom:8px}
.co{font-size:22px;font-weight:700;letter-spacing:.22em}.co small{display:block;font-size:8px;letter-spacing:.12em;font-weight:400;opacity:.85;margin-top:2px}
.ti{text-align:right}.ti b{font-size:15px;letter-spacing:.04em}.ti div{font-size:9px;opacity:.9;margin-top:2px}
table{border-collapse:collapse;width:100%;font-size:${fs}px;table-layout:fixed}thead{display:table-header-group}tr{break-inside:avoid}
th,td{border:.6px solid #b4c1e0;padding:${fs > 8 ? 3.5 : 2.2}px 2px;text-align:center;overflow:hidden}
tr.h1 th{background:#112756;color:#fff;font-size:${fs - 0.5}px}tr.h2 th{background:#dbe5fa;color:#112756;font-weight:600;font-size:${fs - 1.5}px}
tr.h3 th{background:#6f9bf0;color:#0a1630;font-weight:700}
th:first-child,td:first-child{width:${fs > 8 ? 34 : 26}px}tbody tr:nth-child(even) td{background:#f0f4fc}tbody td:first-child{background:#dbe5fa!important;font-weight:700}
td:last-child,th:last-child{background:#e6edfb!important;font-weight:700}tr.h1 th:last-child{background:#0a1630!important;color:#fff}tr.h3 th:last-child{background:#112756!important;color:#fff}
.ft{display:flex;justify-content:space-between;font-size:8px;color:#6a7aa3;margin-top:6px}`;
  const html = `<!doctype html><meta charset="utf-8"><title>${esc(name)}</title><style>${css}</style>
<div class="hd"><div class="co">TEKYA<small>SARL TEKYA ALUMINIUM PVC</small></div><div class="ti"><b>${esc(name)}</b><div>${esc(o.name)}</div></div></div>
<table><thead>${tr(T.h1, 'th', 'h1')}${tr(T.h2, 'th', 'h2')}${tr(T.h3, 'th', 'h3')}</thead><tbody>${T.rows.map(r => tr(r, 'td')).join('')}</tbody></table>
<div class="ft"><span>TEKYA DIRECTION</span><span>${new Date().toLocaleDateString('fr-FR')}</span></div>`;
  return { html, name, land };
}

const V = {
  splash: () => `<div class="splash"><h1>TEKYA</h1><span>DIRECTION</span><button class="pill big" ${go({ v: 'projects' })}>${TX.enter[0]} · ${TX.enter[1]}</button></div>`,
  projects() {
    return `<div class="page">${head(t('projects'))}<div class="banner"><img src="logo.png" alt="TEKYA"></div><div class="row"><button class="pill" data-a="rpg">Rapport global</button><button class="pill" data-a="rpall">Rapport tous projets</button><button class="pill" ${go({ v: 'calc' })}>${t('calcul')}</button><button class="pill" ${go({ v: 'fact' })}>${lang === 'fr' ? 'Facturation' : 'Faturalama'}</button></div><input class="search" id="q" type="search" placeholder="${esc(t('search'))}" value="${esc(q)}"><div class="grid fill" id="list">${cards()}</div></div>`;
  },
  calc() { return `<div class="page">${head(t('calcul'), { v: 'projects' }, t('calchint'))}${Calc.html()}</div>`; },
  fact: () => Fact.list(),
  factrep: () => FactRep.screen(),
  factp: o => Fact.project(o),
  project(o) {
    const items = [['tables', 'tdesc'], ['elements', 'edesc'], ['details', 'ddesc'], ['orders', 'odesc'], ['subs', 'sdesc'], ['inv', 'idesc']];
    return `<div class="page narrow">${head('', { v: 'projects' })}
<div class="hero"><div class="code">${esc(o.code)}</div><div>${esc(o.name)}</div><div class="tiles">${[[o.p.blocs.length, 'blocs'], [o.p.items.length, 'elements'], [o.qp, 'pieces']].map(([n, k]) => `<div><b>${nf(n)}</b><span>${t(k)}</span></div>`).join('')}</div>
<div>${t('progress')} : ${o.pct} %</div>${o.map ? `<button class="pin-in" data-a="map" data-u="${esc(o.map)}">${I.pin} ${t('map')}</button>` : ''}</div>
<div class="menu">${items.map(([v, d]) => `<button class="item" ${go({ v, id: o.id })}><span class="ico">${I[v]}</span><span><b>${t(v)}</b><small>${t(d)}</small></span></button>`).join('')}
<button class="item" data-a="rpp"><span class="ico">${I.rep}</span><span><b>Rapport</b><small>${lang === 'fr' ? 'Rapport d\u2019avancement' : 'İlerleme raporu'}</small></span></button></div></div>`;
  },
  tables(o) {
    const tab = route.tab || 'prop', T = tabData(o, tab);
    const hd = (r, cls) => `<tr class="${cls}">${r.map((c, k) => `<th>${c}</th>`).join('')}</tr>`;
    return sub(o, t('tables'), `<div class="row">${[['prop', 'PROPOSER'], ['real', 'REALISER'], ['rest', 'RESTE']].map(([k, n]) => `<button class="pill ${tab === k ? 'on' : ''}" ${go({ v: 'tables', id: o.id, tab: k })}>${n}</button>`).join('')}<button class="pill" data-a="tpdf">${t('pdf')}</button></div>
<div class="scroll"><table class="t tt"><thead>${hd(T.h1, 'h1')}${hd(T.h2, 'h2')}${hd(T.h3, 'h3')}</thead><tbody>${T.rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
  },
  elements(o) {
    return sub(o, t('elements'), `<div class="grid">${o.p.items.map((it, i) => `<button class="card" data-a="el" data-i="${i}">${picture(o, i)}<b>${esc(it)}</b><span style="color:#8ecfff">${esc((o.p.dims || [])[i] || '')}</span><span class="mut">${esc(label(o, i))}</span></button>`).join('')}</div>`);
  },
  details(o) {
    const per = o.p.items.map((it, i) => { const s = m => o.p.blocs.reduce((a, _, b) => a + (m[b][i] || 0), 0), p = s(o.prop), r = s(o.real); return [esc(it), esc((o.p.dims || [])[i] || ''), nf(p, 2), nf(r, 2), nf(s(o.rest), 2), pc(r, p) + ' %']; });
    return sub(o, t('details'), `<div class="grid">${moneyCards(o.value, o.done, o.billed, t('pvalue'))}</div>
${o.warn && o.warn.length ? `<div class="bad">${esc(o.warn.join(' · '))}</div>` : ''}<div class="mut">${t('calc')} · ${t('units')} : ${nf(o.units)} · ${t('progress')} : ${o.pct} %</div>
${table([t('element'), t('dim'), 'PROPOSER', 'REALISER', 'RESTE', '%'], per)}`);
  },
  orders(o) {
    return sub(o, t('orders'), (M.info.orders ? '' : `<div class="note">${t('noorders')}</div>`) + table(['Date', t('order'), t('blocs'), ''], o.orders.map((x, i) => [esc(dmy(x.date)), esc(x.name || x.code), esc(x.blocs), `<button class="pill" data-a="order" data-i="${i}">${t('open')}</button>`])));
  },
  inv(o) {
    return sub(o, t('inv'), table([t('situation'), 'Date', t('amount'), ''], o.sits.map((r, i) => [esc(r.obj.n), esc(dmy(r.obj.date)), money(r.obj.act), `<button class="pill" data-a="inv" data-i="${i}">${t('open')}</button>`])));
  },
  subs(o) {
    return sub(o, t('subs'), o.cons.length ? o.cons.map((c, i) => `<div class="card"><div class="top"><h2>${esc(c.name || '—')}</h2><button class="pill" data-a="con" data-i="${i}">${t('contract')}</button></div>
<div class="mut">${t('blocs')} : ${esc((c.r.obj.blocks || []).join(', '))}</div>${table([t('situation'), 'Date', t('amount'), ''], c.sits.map((s, j) => [esc(s.n), esc(dmy(s.obj.date || (s.obj.inv && s.obj.inv.date))), money(s.obj.inv && s.obj.inv.t ? s.obj.inv.t.act : null), `<button class="pill" data-a="sit" data-i="${i}" data-j="${j}">${t('open')}</button>`]))}</div>`).join('') : `<div class="mut">${t('empty')}</div>`);
  }
};
const sub = (o, title, body) => `<div class="page">${head(o.code + ' — ' + title, { v: 'project', id: o.id }, o.name)}${body}</div>`;
const picture = (o, i) => { const s = entry(o, i).img; return `<div class="pic">${isImg(s) ? `<img alt="" src="${esc(s)}">` : t('nopic')}</div>`; };
const cards = () => {
  const words = norm(q).split(/\s+/).filter(Boolean), L = M.P.filter(o => words.every(w => o.hay.includes(w)));
  return L.map(o => `<div class="proj"><button class="open" ${go({ v: 'project', id: o.id })}><span class="code">${esc(o.code)}</span><span class="mut">${esc(o.name)}</span><span class="pr"><span>P <b>${nf(o.qp)}</b></span><span>R <b>${nf(o.qr)}</b></span></span>${bar(o.qp ? o.qr / o.qp * 100 : 0)}<span class="p100">${(o.qp ? o.qr / o.qp * 100 : 0).toFixed(1)}%</span></button>${o.map ? `<button class="pin" data-a="map" data-u="${esc(o.map)}" aria-label="${t('map')}">${I.pin}</button>` : ''}</div>`).join('') || `<div class="mut">${t('none')}</div>`;
};
const current = () => M.P.find(o => o.id === route.id);

function render() {
  if (route.id && !current()) route = { v: 'projects' };
  app.innerHTML = V[route.v](current());
  if (route.v === 'calc') Calc.mount();
}

/* ---------- fenêtres plein écran ---------- */
let doc = null;
const shut = () => { over.hidden = true; over.innerHTML = ''; doc = null; };
function show(html, name, landscape) {
  doc = { html, name, landscape };
  over.innerHTML = `<div class="row"><button class="pill" data-a="close">← ${t('close')}</button><button class="pill on" data-a="pdf">${t('pdf')}</button><span>${esc(name)}</span></div><iframe sandbox="allow-same-origin"></iframe>`;
  over.hidden = false; $('iframe', over).srcdoc = html;
}
/* ---------- rapports (mêmes mises en page que le programme principal) ---------- */
const page = (body, css, name) => '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(name) + '</title><style>' + css + '</style></head><body>' + body + '</body></html>';
const RP_CSS = '@page{size:A4 landscape;margin:8mm}body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#1b2422;background:#fff;margin:0}table{border-collapse:collapse}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}@media screen{body{padding:16px;max-width:1100px;margin:0 auto}}';
const stampName = () => new Date().toLocaleDateString('fr-FR').replace(/\//g, '');
const plist = () => M.P.map(o => o.p);
function finOf(o) {
  const sits = o.sits.map(r => r.obj), last = sits[sits.length - 1];
  let stored = null, calc = null;
  try {
    const P = TK.read(o.code); stored = TK.stored(P);
    calc = TK.compute(P, TK.norm(P, stored), TK.st(null, o.p.blocs.length, o.p.items.length, null), null);
  } catch (e) { console.error(e); }
  return { cfg: stored, sits, inv: last ? last.inv : null, calc };
}
function projectReport(o) { const name = 'RAPPORT ' + o.code + ' ' + stampName(); show(page(RRAP.project(plist(), o.p, finOf(o)), RP_CSS, name), name, true); }
let gsel = {};
function globalSelect() {
  over.innerHTML = `<div class="row"><button class="pill" data-a="close">← ${t('close')}</button></div><div class="sheet">${RRAP.select(plist(), gsel)}</div>`;
  over.hidden = false;
}
function globalReport() { const name = 'RAPPORT GLOBAL ' + stampName(); show(page(RRAP.global(plist(), gsel), RP_CSS, name), name, true); }
function allReport() {
  const list = [];
  M.P.forEach(o => {
    try {
      const P = TK.read(o.code), c = TK.stored(P);
      if (!c || !(Number(c.nb) > 0)) return;
      const cf = TK.norm(P, c), V = TK.compute(P, cf, TK.st(null, o.p.blocs.length, o.p.items.length, null), null);
      list.push({ code: V.code, name: V.name, cfg: { nb: cf.nb, prix: cf.prix, tva: cf.tva, pct: cf.pct }, types: V.types && V.types.length ? V.types : null, value: V.value, groups: V.groups, errors: V.errors });
    } catch (e) { console.error(o.code, e); }
  });
  if (!list.length) { msg = lang === 'fr' ? 'Aucun projet avec données de facturation.' : 'Fatura verisi olan proje yok.'; render(); return; }
  const R = RALL(list), name = 'RAPPORT PROJETS ' + stampName();
  show(page(R.body, R.css + '@media screen{body{padding:16px}.page{border-bottom:3px dashed #bbb;padding-bottom:16px;margin-bottom:16px}}', name), name, true);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-gp]'); if (!b) return;
  const a = b.dataset.gp;
  if (a === 'go') { globalReport(); return; }
  gsel = {}; if (a === 'all') M.P.forEach(o => { gsel[o.id] = true; });
  globalSelect();
});
document.addEventListener('change', e => {
  const id = e.target.dataset && e.target.dataset.gc; if (id == null) return;
  gsel[id] = e.target.checked;
  const n = Object.values(gsel).filter(Boolean).length;
  $('#rp-gcount').textContent = n + ' / ' + M.P.length; $('#rp-gogen').disabled = !n;
});
function orderDoc(o, x) {
  const p = o.p, s = x.spec || {};
  return RORDER({ project: o.name, code: o.code, orderCode: x.code, dateTxt: dmy(x.date), blocTxt: 'BLOC ' + (s.blocs || []).map(b => b + 1).join(' + '),
    rows: (s.items || []).filter(it => p.items[it.i] !== undefined).map(it => { const e = entry(o, it.i); return { name: String(p.items[it.i]), img: isImg(e.img) ? e.img : '', dim: String((p.dims || [])[it.i] || '').toUpperCase().replace(/[×*]/g, 'X').replace(/\s+/g, ''), des: e.d.tr || '', q: it.q }; }) });
}
function settings() {
  over.innerHTML = `<div class="card form"><h2>${t('settings')}</h2><div class="mut">${t('orders')} : ${M.info.orders} · Images Google : ${M.info.images}${M.info.schema ? ' · SCHEMA : ' + (M.info.schema.found ? M.info.schema.count : t('nofolder')) : ''}</div><label>${t('link')}<input id="url" value="${esc(cfg.url || '')}"></label><label>${t('token')}<input id="tok" type="password" value="${esc(cfg.token || '')}"></label>
<div class="row"><button class="pill on" data-a="savecfg">${t('save')}</button><button class="pill" data-a="import">${t('imp')}</button><button class="pill" data-a="close">${t('close')}</button></div></div>`;
  over.hidden = false;
}

/* ---------- actualisation automatique : au démarrage puis toutes les 15 minutes ---------- */
const reload = async () => { build(await native.cache()); };
async function refresh(manual) {
  if (!cfg.url || !cfg.token) { if (manual) settings(); return; }
  if (manual) { msg = t('loading'); render(); }
  try { await native.pull(); await reload(); msg = ''; }
  catch (e) { msg = String(e.message || e).replace(/^Error invoking remote method 'pull': (Error: )?/, ''); }
  if (route.v !== 'splash' && route.v !== 'calc') { const y = window.scrollY, typing = document.activeElement && document.activeElement.id === 'q'; render(); window.scrollTo(0, y); if (typing) { const i = $('#q'); i.focus(); i.setSelectionRange(q.length, q.length); } }
}

document.addEventListener('input', e => { if (e.target.id === 'q') { q = e.target.value; $('#list').innerHTML = cards(); } });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-go],[data-a]'); if (!b) return;
  if (b.dataset.go) { route = JSON.parse(b.dataset.go); shut(); render(); window.scrollTo(0, 0); return; }
  const a = b.dataset.a, o = current(), i = Number(b.dataset.i);
  if (a === 'fr' || a === 'tr') { lang = a; localStorage.setItem('lang', a); render(); }
  else if (a === 'refresh') refresh(true);
  else if (a === 'settings') settings();
  else if (a === 'close') shut();
  else if (a === 'fpdf') await Fact.pdf(o);
  else if (a === 'rpp') projectReport(o);
  else if (a === 'rpg') { gsel = {}; M.P.forEach(x => { gsel[x.id] = true; }); globalSelect(); }
  else if (a === 'rpall') allReport();
  else if (a === 'map') native.open(b.dataset.u);
  else if (a === 'pdf') await native.pdf(doc.html, doc.name, doc.landscape);
  else if (a === 'savecfg') { cfg = { url: $('#url').value.trim(), token: $('#tok').value.trim() }; await native.saveSettings(cfg); shut(); refresh(true); }
  else if (a === 'import') { try { if (await native.importBackup()) { await reload(); shut(); msg = ''; render(); } } catch (err) { msg = err.message; shut(); render(); } }
  else if (a === 'el') {
    const p = o.p, rows = p.blocs.map((_, k) => ['Bloc ' + (k + 1), nf(o.prop[k][i], 2), nf(o.real[k][i], 2), nf(o.rest[k][i], 2)]);
    over.innerHTML = `<div class="row"><button class="pill" data-a="close">← ${t('close')}</button><h2>${esc(p.items[i])} · ${esc((p.dims || [])[i] || '')}</h2><span class="mut">${esc(label(o, i))}</span></div>${picture(o, i)}${table([t('blocs'), 'PROPOSER', 'REALISER', 'RESTE'], rows)}`;
    over.hidden = false;
  }
  else if (a === 'tpdf') { const d = tablePdf(o, route.tab || 'prop'); await native.pdf(d.html, d.name, d.land); }
  else if (a === 'order') show(orderDoc(o, o.orders[i]), o.orders[i].name || o.orders[i].code);
  else if (a === 'inv') { const inv = o.sits[i].obj.inv, F = window.__fxMY; show(F.pdfDoc(F.invHTML(inv, false, {}), F.PDF_CSS + F.SCREEN_CSS, ''), o.code + ' situation ' + inv.n); }
  else if (a === 'sit') { const c = o.cons[i], inv = c.sits[Number(b.dataset.j)].obj.inv; show(RSUB.inv(inv), c.name + ' situation ' + inv.n); }
  else if (a === 'con') { const c = o.cons[i], who = TK.rows().find(r => r.id === c.r.obj.sid); show(RSUB.con(c.r.obj, who ? who.obj : { nom: c.name }, TK.subData(o.code)), 'Contrat ' + c.name + ' ' + o.code); }
});

(async function start() {
  cfg = await native.settings();
  await reload();
  render();
  refresh(false);
  setInterval(() => refresh(false), 15 * 60 * 1000);
})();

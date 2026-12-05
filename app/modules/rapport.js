/* TEKYA – MODULE RAPPORT D'AVANCEMENT (rapport.html d'origine, tel quel).
   Ajoute « Rapport global » sur la page d'accueil et « Rapport » dans la page du projet.
   PDF : Documents\TEKYA\RAPPORTS\<CODE>\RAPPORT <CODE> <jjmmaaaa>.pdf (A4 paysage). */
(function () {
  'use strict';
  if (document.getElementById('rp-root')) return;
  var st = document.createElement('style');
  st.textContent = "\n#rp-root{display:none;position:fixed;inset:0;z-index:99998;overflow:auto;background:#e9eeec;color:#1b2422;direction:ltr;text-align:left;font:14px/1.45 Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%}\n#rp-root.on{display:block}\n#rp-root *{box-sizing:border-box}\n#rp-bar{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 12px;background:#13625d;color:#fff}\n#rp-bar b{letter-spacing:.25em;font-size:16px;margin-right:auto}\n#rp-bar button,#rp-bar a{font:inherit;font-size:13px;font-weight:700;color:#13625d;background:#fff;border:0;border-radius:8px;padding:7px 12px;cursor:pointer;text-decoration:none}\n#rp-bar button:disabled{opacity:.55;cursor:default}\n#rp-bar a{display:none;background:#dcebe8}\n#rp-bar a.on{display:inline-block}\n#rp-msg{font-size:12px;color:#cfe6e3}\n#rp-page{max-width:920px;margin:12px auto 40px;background:#fff;padding:16px;border-radius:6px;box-shadow:0 1px 3px rgba(0,0,0,.12)}\n#rp-page table{font-family:Arial,Helvetica,sans-serif}\n";
  document.head.appendChild(st);
  var box = document.createElement('div');
  box.innerHTML = "<div id=\"rp-root\" aria-hidden=\"true\">\n  <div id=\"rp-bar\">\n    <b>TEKYA</b>\n    <span id=\"rp-msg\"></span>\n    <a id=\"rp-link\" href=\"#\" target=\"_blank\" rel=\"noopener\">Ouvrir le PDF / PDF'yi a\u00e7</a>\n    <button type=\"button\" id=\"rp-sel\" style=\"display:none\">S\u00e9lection / Se\u00e7im</button>\n    <button type=\"button\" id=\"rp-ref\">Actualiser / Yenile</button>\n    <button type=\"button\" id=\"rp-pdf\">PDF</button>\n    <button type=\"button\" id=\"rp-x\">Fermer / Kapat</button>\n  </div>\n  <div id=\"rp-page\"></div>\n</div>";
  document.body.appendChild(box.firstElementChild);

  /* rp_api_pdf (Rapport.gs) remplacé : PDF enregistré sur le PC */
  var X = window.tekyaX;
  if (X && X.register) X.register('rp_api_pdf', async function (html, code, label) {
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; }, d = new Date();
    var c = String(code || 'PROJET'), name = 'RAPPORT ' + c + ' ' + p2(d.getDate()) + p2(d.getMonth() + 1) + d.getFullYear();
    var doc = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + name + '</title><style>' +
      '@page{size:A4 landscape;margin:8mm}' +
      'body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#1b2422;margin:0}' +
      'table{border-collapse:collapse}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>' + html + '</body></html>';
    var r = await X.N.pdf(doc, c, name, {root: 'RAPPORTS', landscape: true});
    return {url: r && r.url, name: (r && r.name) || name};
  });
})();

(function () {
'use strict';

/* ---------- réglages ---------- */
var RP_CO = 'SARL TEKYA ALUMINIUM PVC';           // ligne sous « TEKYA » dans l'en-tête
var GREEN = '#13625d', SOFT = '#dcebe8', LINE = '#cfd8d5', MUTED = '#6b7673', RED = '#c0392b', AMB = '#b7791f';
var DAY = 86400000, WEEK = 7 * DAY;

var pw = null, cur = null, busy = false, gsel = {};

/* ---------- utilitaires ---------- */
var $ = function (s) { return document.querySelector(s); };
function W() { return window.__wm || null; }
function toInt(v) { var n = parseInt(v, 10); return isFinite(n) && n > 0 ? n : 0; }
function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; }
function r2(x) { return Math.round(x * 100) / 100; }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function fmt(n, d) {
  n = Number(n); if (!isFinite(n)) return '-';
  var o = d == null ? {minimumFractionDigits: 0, maximumFractionDigits: 2} : {minimumFractionDigits: d, maximumFractionDigits: d};
  try { return n.toLocaleString('fr-FR', o).replace(/[  ]/g, ' '); } catch (e) { return String(r2(n)); }
}
function money(n) { return fmt(n, 2) + ' DA'; }
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function fmtDate(t) { var d = new Date(t); return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear(); }
function fmtDM(t) { var d = new Date(t); return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1); }
function pctTxt(p) { return fmt(Math.round(p * 10) / 10, 1) + ' %'; }
function weekStart(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }

/* ---------- calcul (lecture seule, via les fonctions de l'application) ---------- */
function compute(p) {
  var w = W(), b, i;
  var nb = Math.min(toInt(p.blocCount) || p.blocs.length, p.blocs.length);
  var ni = Math.min(toInt(p.itemCount) || p.items.length, p.items.length);
  var need = [], real = [];
  for (b = 0; b < nb; b++) {
    need.push([]); real.push([]);
    for (i = 0; i < ni; i++) { need[b].push(num(w.bTot(p, p.blocs[b], i))); real[b].push(0); }
  }
  (p.log || []).forEach(function (e) {
    var bb = +e.b, ii = +e.i;
    if (bb >= 0 && bb < nb && ii >= 0 && ii < ni) real[bb][ii] += toInt(e.q);
  });

  var els = [], blocs = [], P = 0, R = 0;
  for (i = 0; i < ni; i++) {
    var rq = 0, dn = 0;
    for (b = 0; b < nb; b++) { rq += need[b][i]; dn += real[b][i]; }
    rq = r2(rq);
    els.push({i: i, name: String(p.items[i] || ''), dim: String((p.dims && p.dims[i]) || ''), req: rq, done: dn, rest: r2(rq - dn),
              pct: rq > 0 ? Math.min(100, dn / rq * 100) : (dn > 0 ? 100 : 0)});
    P += rq; R += dn;
  }
  P = r2(P);
  var cnt = [0, 0, 0, 0], st0 = [];
  for (b = 0; b < nb; b++) {
    var bq = 0, bd = 0;
    for (i = 0; i < ni; i++) { bq += need[b][i]; bd += real[b][i]; }
    bq = r2(bq);
    var st = bq <= 0 && bd <= 0 ? 3 : bd <= 0 ? 0 : (bq > 0 && bd >= bq - 1e-9 ? 2 : 1);
    cnt[st]++; if (st === 0) st0.push(b + 1);
    blocs.push({b: b, n: b + 1, type: ((p.blocs[b].type | 0) || 0) + 1, floors: num(p.blocs[b].floors), under: num(p.blocs[b].under),
                req: bq, done: bd, rest: r2(bq - bd), pct: bq > 0 ? Math.min(100, bd / bq * 100) : (bd > 0 ? 100 : 0), st: st});
  }

  /* ajustements : augmentations / diminutions / transferts, par élément */
  var inc = [], dec = [], tin = [], tout = [];
  for (i = 0; i < ni; i++) { inc.push(0); dec.push(0); tin.push(0); tout.push(0); }
  (p.ad || []).forEach(function (e) { var k = +e.i; if (k >= 0 && k < ni) { if (Number(e.s) === -1) dec[k] += toInt(e.q); else inc[k] += toInt(e.q); } });
  (p.tr || []).forEach(function (e) { var f = +e.f, t = +e.t; if (t >= 0 && t < ni) tin[t] += toInt(e.q); if (f >= 0 && f < ni) tout[f] += toInt(e.q); });
  var adj = [];
  els.forEach(function (e) {
    var k = e.i;
    if (inc[k] || dec[k] || tin[k] || tout[k]) adj.push({name: e.name, init: r2(e.req - (inc[k] - dec[k] + tin[k] - tout[k])), inc: inc[k], dec: dec[k], tin: tin[k], tout: tout[k], now: e.req});
  });

  /* alertes */
  var over = [];
  for (b = 0; b < nb; b++) for (i = 0; i < ni; i++) if (real[b][i] > need[b][i] + 1e-9) over.push({n: b + 1, name: String(p.items[i] || ''), real: real[b][i], need: need[b][i]});
  var notStarted = els.filter(function (e) { return e.req > 0 && e.done === 0; }).map(function (e) { return e.name; });
  var complete = els.filter(function (e) { return e.req > 0 && e.done >= e.req - 1e-9; }).length;

  /* cadence (d'après les dates d'enregistrement du journal) */
  var now = Date.now(), cad = null;
  var logs = (p.log || []).filter(function (e) { return e && isFinite(+e.t) && +e.t > 0 && toInt(e.q) > 0; });
  if (logs.length) {
    var first = Infinity, last = 0, tot = 0, q4 = 0;
    logs.forEach(function (e) { var t = +e.t, q = toInt(e.q); if (t < first) first = t; if (t > last) last = t; tot += q; if (t >= now - 4 * WEEK) q4 += q; });
    var span = Math.max(1, (now - first) / WEEK), rate = tot / span, rate4 = q4 / 4;
    var restQ = r2(P - R), est = null, est4 = null;
    if (restQ > 0 && rate > 0) est = now + (restQ / rate) * WEEK;
    if (restQ > 0 && rate4 > 0) est4 = now + (restQ / rate4) * WEEK;
    var ws0 = weekStart(now), weeks = [], k;
    for (k = 7; k >= 0; k--) { var d = new Date(ws0); d.setDate(d.getDate() - 7 * k); weeks.push({t: weekStart(d.getTime()), q: 0}); }
    logs.forEach(function (e) { var ws = weekStart(+e.t); for (var j = 0; j < weeks.length; j++) if (weeks[j].t === ws) { weeks[j].q += toInt(e.q); break; } });
    cad = {first: first, last: last, rate: rate, rate4: rate4, est: est, est4: est4, weeks: weeks, rest: restQ};
  }

  return {nb: nb, ni: ni, P: P, R: R, rest: r2(P - R), pct: P > 0 ? Math.min(100, R / P * 100) : 0,
          els: els, blocs: blocs, cnt: cnt, st0: st0, need: need, real: real, adj: adj,
          nTr: (p.tr || []).length, nAd: (p.ad || []).length, over: over, notStarted: notStarted, complete: complete, cad: cad};
}

/* ---------- facturation (lecture seule, via les fonctions fx_api_* existantes) ---------- */
function gs(fn) {
  var args = [].slice.call(arguments, 1);
  return new Promise(function (res, rej) {
    var r = google.script.run.withSuccessHandler(res).withFailureHandler(function (e) { rej(new Error(e && e.message ? e.message : String(e))); });
    r[fn].apply(r, args);
  });
}
function fxCall(fn) {
  var rest = [].slice.call(arguments, 1);
  return gs.apply(null, [fn, pw == null ? '' : pw].concat(rest)).catch(function (e) {
    if (/Mot de passe/i.test(e.message)) {
      var x = window.prompt('Mot de passe facturation / Fatura şifresi :');
      if (x === null) throw new Error('cancel');
      pw = x;
      return gs.apply(null, [fn, pw].concat(rest));
    }
    throw e;
  });
}
function hasGoogle() { return typeof google !== 'undefined' && google.script && google.script.run; }
function fetchFin(p) {
  var code = p.code, out = {cfg: null, sits: [], inv: null, calc: null};
  return fxCall('fx_api_open', code).then(function (o) {
    out.cfg = o.cfg; out.sits = o.sits || [];
    if (!out.sits.length) return null;
    return fxCall('fx_api_getSituation', code, out.sits[out.sits.length - 1].id).then(function (inv) { out.inv = inv; });
  }).then(function () {
    return fxCall('fx_api_calc', code, out.cfg, null).then(function (c) { out.calc = c; }, function () { out.calc = null; });
  }).then(function () { return out; });
}
function realValue(calc) {
  if (!calc || (calc.errors && calc.errors.length) || !calc.groups || !calc.blocks || !calc.items) return null;
  var price = {}, v = 0;
  calc.groups.forEach(function (g) { (g.members || []).forEach(function (m) { price[m] = g.priceHT || 0; }); });
  calc.blocks.forEach(function (bk) { calc.items.forEach(function (it, i) { v += ((bk.real && bk.real[i]) || 0) * (price[it.short] || 0); }); });
  return r2(v);
}

/* ---------- gabarit HTML (tableaux + styles en ligne : identique à l'écran et au PDF) ---------- */
var TH = 'background:#13625d;color:#ffffff;padding:5px 6px;border:1px solid #0e4c48;font-size:11px;text-align:center;';
var TD = 'padding:4px 6px;border:1px solid #cfd8d5;font-size:11px;text-align:center;';
function tb() { return '<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">'; }
function sc(h) { return '<div style="overflow-x:auto">' + h + '</div>'; }
function th(fr, tr, st) { return '<th style="' + TH + (st || '') + '">' + fr + (tr ? '<br><span style="font-weight:normal;font-size:9px">' + tr + '</span>' : '') + '</th>'; }
function td(v, st) { return '<td style="' + TD + (st || '') + '">' + v + '</td>'; }
function title(fr, tr) {
  return '<div style="margin:16px 0 6px;padding:6px 9px;background:' + SOFT + ';color:' + GREEN + ';font-weight:bold;font-size:13px;border-left:4px solid ' + GREEN + '">' + fr + ' <span style="font-weight:normal;font-size:11px">/ ' + tr + '</span></div>';
}
function note(h, col) { return '<div style="font-size:11px;margin:3px 0;color:' + (col || '#1b2422') + '">' + h + '</div>'; }
function bar(p) {
  p = Math.max(0, Math.min(100, p)); var a = Math.round(p), c = '';
  if (a > 0) c += '<td width="' + a + '%" style="background:' + GREEN + ';height:7px;font-size:1px;line-height:1px">&nbsp;</td>';
  if (a < 100) c += '<td width="' + (100 - a) + '%" style="background:#dfe5e3;height:7px;font-size:1px;line-height:1px">&nbsp;</td>';
  return '<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;min-width:60px"><tr>' + c + '</tr></table>';
}
function elLbl(e) { return '<b>' + esc(e.name) + '</b>' + (e.dim ? '<br><span style="font-size:9px;color:' + MUTED + '">' + esc(e.dim) + '</span>' : ''); }
function sgn(v) { return v < 0 ? '<span style="color:' + RED + '">' + fmt(v) + '</span>' : fmt(v); }
function kpi(fr, tr, val, col) {
  return '<td width="25%" style="background:' + SOFT + ';border:2px solid #ffffff;padding:8px 6px;text-align:center"><div style="font-size:10px;color:' + MUTED + '">' + fr + ' / ' + tr + '</div><div style="font-size:20px;font-weight:bold;color:' + (col || GREEN) + '">' + val + '</div></td>';
}
var STL = [['Non commencé', 'Başlamadı', MUTED], ['En cours', 'Devam ediyor', AMB], ['Terminé', 'Tamamlandı', GREEN], ['—', '—', MUTED]];

/* ---------- rapport narratif (texte généré automatiquement à partir des chiffres) ---------- */
function pctTr(p) { return '%' + fmt(Math.round(p * 10) / 10, 1); }
function narrative(c) {
  var p = c.p, d = c.d, fr = [], tr = [], now = Date.now();
  var code = '<b>' + esc(p.code) + '</b>', nm = esc(p.name);
  var live = d.els.filter(function (e) { return e.req > 0; });
  var asc = live.slice().sort(function (a, b) { return b.pct - a.pct; });
  var byRest = live.filter(function (e) { return e.rest > 0; }).sort(function (a, b) { return b.rest - a.rest; });

  /* 1. situation générale */
  if (d.R <= 0) {
    fr.push('Le projet ' + code + ' (' + nm + ') comprend <b>' + d.nb + '</b> bloc(s) et <b>' + d.ni + '</b> type(s) d\'éléments, pour une quantité totale de <b>' + fmt(d.P) + '</b> pièces. Aucune réalisation n\'a encore été enregistrée à ce jour.');
    tr.push(code + ' (' + nm + ') projesi <b>' + d.nb + '</b> blok ve <b>' + d.ni + '</b> farklı eleman tipinden oluşmakta olup toplam planlanan miktar <b>' + fmt(d.P) + '</b> adettir. Bugüne kadar henüz herhangi bir gerçekleşme kaydedilmemiştir.');
  } else {
    fr.push('Le projet ' + code + ' (' + nm + ') comprend <b>' + d.nb + '</b> bloc(s) et <b>' + d.ni + '</b> type(s) d\'éléments, pour une quantité totale de <b>' + fmt(d.P) + '</b> pièces. À ce jour, <b>' + fmt(d.R) + '</b> pièces ont été réalisées, soit <b>' + pctTxt(d.pct) + '</b> de l\'ensemble' +
      (d.rest > 0 ? ' ; il reste <b>' + fmt(d.rest) + '</b> pièces à réaliser.' : (d.rest < 0 ? ', avec un dépassement global de <b>' + fmt(-d.rest) + '</b> pièces par rapport au requis.' : ' : le projet est entièrement réalisé.')));
    tr.push(code + ' (' + nm + ') projesi <b>' + d.nb + '</b> blok ve <b>' + d.ni + '</b> farklı eleman tipinden oluşmakta olup toplam planlanan miktar <b>' + fmt(d.P) + '</b> adettir. Bugüne kadar <b>' + fmt(d.R) + '</b> adet gerçekleştirilmiş olup bu, toplamın <b>' + pctTr(d.pct) + '</b>\'ine karşılık gelmektedir' +
      (d.rest > 0 ? '; geriye <b>' + fmt(d.rest) + '</b> adet kalmıştır.' : (d.rest < 0 ? '; planlanan miktara göre toplam <b>' + fmt(-d.rest) + '</b> adetlik bir aşım vardır.' : '; proje tamamen tamamlanmıştır.')));
  }

  /* 2. blocs et éléments */
  var s2f = 'Parmi les <b>' + d.nb + '</b> blocs : <b>' + d.cnt[2] + '</b> terminé(s), <b>' + d.cnt[1] + '</b> en cours et <b>' + d.cnt[0] + '</b> non commencé(s).';
  var s2t = d.nb + ' bloktan <b>' + d.cnt[2] + '</b> tanesi tamamlanmış, <b>' + d.cnt[1] + '</b> tanesi devam etmekte ve <b>' + d.cnt[0] + '</b> tanesi henüz başlamamıştır.';
  if (live.length > 1 && d.R > 0) {
    var top = asc[0], low = asc[asc.length - 1];
    s2f += ' L\'élément le plus avancé est <b>' + esc(top.name) + '</b> (' + pctTxt(top.pct) + '), le moins avancé est <b>' + esc(low.name) + '</b> (' + pctTxt(low.pct) + ').';
    s2t += ' En ileri eleman <b>' + esc(top.name) + '</b> (' + pctTr(top.pct) + '), en geride kalan eleman ise <b>' + esc(low.name) + '</b> (' + pctTr(low.pct) + ') olmuştur.';
  }
  if (byRest.length) {
    var tp = byRest.slice(0, 3);
    s2f += ' Le reste à réaliser porte principalement sur ' + tp.map(function (e) { return '<b>' + esc(e.name) + '</b> (' + fmt(e.rest) + ')'; }).join(', ') + '.';
    s2t += ' Kalan işin büyük bölümü ' + tp.map(function (e) { return '<b>' + esc(e.name) + '</b> (' + fmt(e.rest) + ')'; }).join(', ') + ' elemanlarındadır.';
  }
  fr.push(s2f); tr.push(s2t);

  /* 3. dépassements et ajustements */
  var s3f = d.over.length ? '<b>' + d.over.length + '</b> dépassement(s) ont été relevés (réalisé supérieur au requis) et méritent une vérification.' : 'Aucun dépassement n\'a été relevé.';
  var s3t = d.over.length ? '<b>' + d.over.length + '</b> adet aşım tespit edilmiştir (gerçekleşen, planlananı aşmaktadır); kontrol edilmesi gerekir.' : 'Herhangi bir aşım tespit edilmemiştir.';
  if (d.nAd || d.nTr) {
    s3f += ' Le projet a fait l\'objet de <b>' + d.nAd + '</b> ajustement(s) de quantité (augmentation ou diminution) et de <b>' + d.nTr + '</b> transfert(s) entre éléments.';
    s3t += ' Projede <b>' + d.nAd + '</b> miktar düzeltmesi (artış veya azalış) ve elemanlar arasında <b>' + d.nTr + '</b> transfer yapılmıştır.';
  }
  fr.push(s3f); tr.push(s3t);

  /* 4. cadence */
  var cd = d.cad;
  if (cd) {
    var s4f = 'La dernière activité enregistrée date du <b>' + fmtDate(cd.last) + '</b>, avec une cadence moyenne d\'environ <b>' + fmt(cd.rate, 1) + '</b> pièces par semaine.';
    var s4t = 'Son kayıtlı faaliyet <b>' + fmtDate(cd.last) + '</b> tarihindedir; ortalama hız haftada yaklaşık <b>' + fmt(cd.rate, 1) + '</b> adettir.';
    if (cd.rest > 0 && cd.est) {
      s4f += ' À ce rythme, l\'achèvement est estimé vers le <b>' + fmtDate(cd.est) + '</b> (estimation indicative).';
      s4t += ' Bu hızla işin yaklaşık <b>' + fmtDate(cd.est) + '</b> tarihinde tamamlanması öngörülmektedir (yaklaşık tahmin).';
    }
    fr.push(s4f); tr.push(s4t);
  }

  /* 5. finance (si chargée) */
  var f = c.fin;
  if (c.finState === 'ok' && f) {
    var inv = f.inv, t = inv && inv.t ? inv.t : null, calc = f.calc;
    var vHT = inv ? inv.valHT : (calc && calc.value ? calc.value.ht : 0), cum = t ? num(t.cum) : 0;
    if (vHT > 0) {
      var pc = Math.min(100, cum / vHT * 100);
      fr.push('Sur le plan financier, la production facturée cumulée s\'élève à <b>' + money(cum) + '</b> HT, soit <b>' + pctTxt(pc) + '</b> de la valeur du projet (' + money(vHT) + ' HT) ; le reste à facturer est de <b>' + money(Math.max(0, vHT - cum)) + '</b> HT, après <b>' + f.sits.length + '</b> situation(s).');
      tr.push('Mali açıdan, kümülatif faturalanan üretim <b>' + money(cum) + '</b> (KDV hariç) olup proje bedelinin (' + money(vHT) + ' KDV hariç) <b>' + pctTr(pc) + '</b>\'ine ulaşmıştır; <b>' + f.sits.length + '</b> hakediş sonrasında faturalanacak kalan tutar <b>' + money(Math.max(0, vHT - cum)) + '</b> (KDV hariç)\'tir.');
    }
  }

  /* conclusion */
  var cf, ct;
  if (d.R <= 0) { cf = 'Le chantier n\'a pas encore démarré : il convient de lancer les premières réalisations.'; ct = 'Şantiye henüz başlamamıştır; ilk uygulamaların başlatılması gerekmektedir.'; }
  else if (d.rest <= 0) { cf = 'En conclusion, le projet est achevé ; il reste à finaliser la facturation et la réception.'; ct = 'Sonuç olarak proje tamamlanmıştır; faturalandırma ve kabul işlemlerinin sonuçlandırılması gerekmektedir.'; }
  else if (d.pct < 25) { cf = 'En conclusion, le projet est en phase de démarrage ; l\'effort doit être soutenu pour atteindre le rythme prévu.'; ct = 'Sonuç olarak proje başlangıç aşamasındadır; öngörülen hıza ulaşmak için çalışmaların hızlandırılması gerekmektedir.'; }
  else if (d.pct < 75) { cf = 'En conclusion, le projet progresse de manière régulière ; il convient de poursuivre l\'effort, en priorité sur les blocs et éléments les moins avancés.'; ct = 'Sonuç olarak proje düzenli bir şekilde ilerlemektedir; çalışmaların, öncelikle en geride kalan blok ve elemanlarda sürdürülmesi gerekmektedir.'; }
  else { cf = 'En conclusion, le projet est en phase finale ; il reste à terminer les derniers blocs et éléments.'; ct = 'Sonuç olarak proje son aşamadadır; kalan son blok ve elemanların tamamlanması gerekmektedir.'; }
  fr.push('<i>' + cf + '</i>'); tr.push('<i>' + ct + '</i>');
  return {fr: fr, tr: tr};
}

function headerHTML(fr, tr) {
  return '<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>' +
    '<td style="background:' + GREEN + ';color:#ffffff;padding:14px 16px"><div style="font-size:30px;font-weight:bold;letter-spacing:9px;color:#ffffff">TEKYA</div>' +
    '<div style="font-size:10px;letter-spacing:2px;color:#cfe6e3;margin-top:2px">' + esc(RP_CO) + '</div></td>' +
    '<td align="right" style="background:' + GREEN + ';color:#ffffff;padding:14px 16px;text-align:right"><div style="font-size:15px;font-weight:bold;color:#ffffff">' + fr + '</div>' +
    '<div style="font-size:12px;color:#cfe6e3">' + tr + '</div>' +
    '<div style="font-size:11px;color:#ffffff;margin-top:4px">Date / Tarih : ' + fmtDate(Date.now()) + '</div></td></tr></table>';
}
function footHTML() {
  return '<div style="margin-top:18px;padding-top:6px;border-top:1px solid ' + LINE + ';font-size:9px;color:' + MUTED + ';text-align:center;letter-spacing:2px">TEKYA CHANTIER &nbsp;·&nbsp; ' + fmtDate(Date.now()) + ' &nbsp;·&nbsp; POWERED BY GHAOUI HALIM 2026</div>';
}

function buildReport(c) {
  var p = c.p, d = c.d, h = [], i, b, now = Date.now();

  h.push(headerHTML('RAPPORT D\'AVANCEMENT', 'İLERLEME RAPORU'));
  h.push('<div style="margin:12px 0 2px;font-size:24px;font-weight:bold;color:' + GREEN + ';letter-spacing:1px">' + esc(p.code) + '</div>');
  h.push('<div style="font-size:12px;color:#1b2422">' + esc(p.name) + '</div>');
  h.push('<div style="font-size:11px;color:' + MUTED + ';margin-top:2px">Blocs / Blok : <b>' + d.nb + '</b> &nbsp;·&nbsp; Éléments / Eleman : <b>' + d.ni + '</b></div>');

  /* 1. synthèse */
  h.push(title('1. Synthèse', 'Özet'));
  h.push('<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>' +
    kpi('Requis', 'Planlanan', fmt(d.P)) + kpi('Réalisé', 'Gerçekleşen', fmt(d.R)) +
    kpi('Reste', 'Kalan', fmt(d.rest), d.rest < 0 ? RED : '#c0392b') + kpi('Avancement', 'İlerleme', pctTxt(d.pct)) + '</tr></table>');
  h.push('<div style="margin-top:6px">' + bar(d.pct) + '</div>');
  h.push(note('Blocs terminés / Tamamlanan blok : <b>' + d.cnt[2] + '</b> &nbsp;·&nbsp; En cours / Devam eden : <b>' + d.cnt[1] + '</b> &nbsp;·&nbsp; Non commencés / Başlamayan : <b>' + d.cnt[0] + '</b>' +
    ' &nbsp;·&nbsp; Éléments terminés / Tamamlanan eleman : <b>' + d.complete + '</b> / ' + d.ni));

  /* 2. rapport narratif FR / TR */
  var nv = narrative(c);
  h.push(title('2. Rapport narratif', 'Anlatım raporu'));
  h.push('<div style="font-size:11px;font-weight:bold;color:' + GREEN + ';margin:6px 0 3px">FRANÇAIS</div>');
  nv.fr.forEach(function (t) { h.push('<p style="font-size:12px;line-height:1.6;margin:0 0 6px;text-align:justify">' + t + '</p>'); });
  h.push('<div style="font-size:11px;font-weight:bold;color:' + GREEN + ';margin:10px 0 3px">TÜRKÇE</div>');
  nv.tr.forEach(function (t) { h.push('<p style="font-size:12px;line-height:1.6;margin:0 0 6px;text-align:justify">' + t + '</p>'); });

  /* 3. par élément */
  h.push(title('3. Avancement par élément', 'Eleman bazında ilerleme'));
  var r = tb() + '<thead><tr>' + th('Élément', 'Eleman') + th('Requis', 'Planlanan') + th('Réalisé', 'Gerçekleşen') + th('Reste', 'Kalan') + th('%', '%') + th('Avancement', 'İlerleme', 'width:22%') + '</tr></thead><tbody>';
  d.els.forEach(function (e) {
    r += '<tr>' + td(elLbl(e), 'text-align:left') + td(fmt(e.req)) + td('<b>' + fmt(e.done) + '</b>') + td(sgn(e.rest), 'font-weight:bold;color:' + RED) + td(pctTxt(e.pct)) + td(bar(e.pct)) + '</tr>';
  });
  r += '<tr>' + td('<b>TOTAL</b>', 'text-align:left;background:#eef4f2') + td('<b>' + fmt(d.P) + '</b>', 'background:#eef4f2') + td('<b>' + fmt(d.R) + '</b>', 'background:#eef4f2') +
    td('<b>' + fmt(d.rest) + '</b>', 'background:#eef4f2;color:' + RED) + td('<b>' + pctTxt(d.pct) + '</b>', 'background:#eef4f2') + td(bar(d.pct), 'background:#eef4f2') + '</tr></tbody></table>';
  h.push(sc(r));

  /* 4. par bloc */
  h.push(title('4. Avancement par bloc', 'Blok bazında ilerleme'));
  var multi = false; d.blocs.forEach(function (x) { if (x.type > 1) multi = true; });
  r = tb() + '<thead><tr>' + th('Bloc', 'Blok') + (multi ? th('Type', 'Tip') : '') + th('Étages', 'Kat') + th('S-sols', 'Bodrum') + th('Requis', 'Planlanan') + th('Réalisé', 'Gerçekleşen') + th('Reste', 'Kalan') + th('%', '%') + th('Avancement', 'İlerleme', 'width:16%') + th('Statut', 'Durum') + '</tr></thead><tbody>';
  d.blocs.forEach(function (x) {
    var s = STL[x.st];
    r += '<tr>' + td('<b>Bloc ' + x.n + '</b>') + (multi ? td('V' + x.type) : '') + td(x.floors ? fmt(x.floors) : '') + td(x.under ? fmt(x.under) : '') + td(fmt(x.req)) + td('<b>' + fmt(x.done) + '</b>') +
      td(sgn(x.rest), 'font-weight:bold;color:' + RED) + td(pctTxt(x.pct)) + td(bar(x.pct)) +
      td('<span style="color:' + s[2] + ';font-weight:bold">' + s[0] + '</span><br><span style="font-size:9px;color:' + MUTED + '">' + s[1] + '</span>') + '</tr>';
  });
  r += '</tbody></table>';
  h.push(sc(r));
  if (d.st0.length) h.push(note('Blocs non commencés / Başlamayan bloklar : <b>' + d.st0.join(', ') + '</b>', AMB));

  /* 5. reste bloc × élément */
  h.push(title('5. Reste à réaliser (bloc × élément)', 'Kalan miktar (blok × eleman)'));
  var open = d.blocs.filter(function (x) { return x.st !== 2 && x.rest > 0; });
  if (!open.length) h.push(note('Rien à réaliser / Kalan iş yok.', GREEN));
  else {
    r = tb() + '<thead><tr>' + th('Bloc', 'Blok');
    d.els.forEach(function (e) { r += th(esc(e.name), e.dim ? esc(e.dim) : ''); });
    r += th('Total', 'Toplam') + '</tr></thead><tbody>';
    open.forEach(function (x) {
      r += '<tr>' + td('<b>Bloc ' + x.n + '</b>');
      d.els.forEach(function (e) { var v = r2(d.need[x.b][e.i] - d.real[x.b][e.i]); r += td(v > 0 ? fmt(v) : '', v > 0 ? 'background:#fbefe6' : ''); });
      r += td('<b>' + fmt(x.rest) + '</b>', 'color:' + RED) + '</tr>';
    });
    r += '<tr>' + td('<b>TOTAL</b>', 'background:#eef4f2');
    d.els.forEach(function (e) { r += td('<b>' + (e.rest > 0 ? fmt(e.rest) : '') + '</b>', 'background:#eef4f2'); });
    r += td('<b>' + fmt(d.rest) + '</b>', 'background:#eef4f2;color:' + RED) + '</tr></tbody></table>';
    h.push(sc(r));
  }

  /* 6. ajustements */
  h.push(title('6. Ajustements de quantités', 'Miktar düzeltmeleri'));
  if (!d.adj.length) h.push(note('Aucun ajustement. / Düzeltme yok.', MUTED));
  else {
    h.push(note('Transferts / Transferler : <b>' + d.nTr + '</b> &nbsp;·&nbsp; Augmentations et diminutions / Artış ve azalışlar : <b>' + d.nAd + '</b>'));
    r = tb() + '<thead><tr>' + th('Élément', 'Eleman') + th('Initial', 'Başlangıç') + th('Augm.', 'Artış') + th('Dimin.', 'Azalış') + th('Transf. reçu', 'Gelen transfer') + th('Transf. sorti', 'Giden transfer') + th('Actuel', 'Güncel') + '</tr></thead><tbody>';
    d.adj.forEach(function (a) {
      r += '<tr>' + td('<b>' + esc(a.name) + '</b>', 'text-align:left') + td(fmt(a.init)) + td(a.inc ? '+' + fmt(a.inc) : '') + td(a.dec ? '−' + fmt(a.dec) : '') + td(a.tin ? '+' + fmt(a.tin) : '') + td(a.tout ? '−' + fmt(a.tout) : '') + td('<b>' + fmt(a.now) + '</b>') + '</tr>';
    });
    r += '</tbody></table>';
    h.push(sc(r));
  }

  /* 7. alertes */
  h.push(title('7. Alertes', 'Uyarılar'));
  var al = 0;
  d.over.slice(0, 12).forEach(function (o) { al++; h.push(note('⚠ Bloc ' + o.n + ' · ' + esc(o.name) + ' : réalisé ' + fmt(o.real) + ' &gt; requis ' + fmt(o.need) + ' <span style="color:' + MUTED + '">/ gerçekleşen &gt; planlanan</span>', RED)); });
  if (d.over.length > 12) { al++; h.push(note('… +' + (d.over.length - 12) + ' autres dépassements / diğer aşımlar', RED)); }
  if (d.notStarted.length) { al++; h.push(note('Éléments non commencés / Başlanmamış elemanlar : <b>' + d.notStarted.map(esc).join(', ') + '</b>', AMB)); }
  if (d.cnt[0] > 0) { al++; h.push(note('Blocs non commencés / Başlanmamış bloklar : <b>' + d.cnt[0] + '</b> / ' + d.nb, AMB)); }
  if (!al) h.push(note('Aucune alerte. / Uyarı yok.', GREEN));

  /* 8. cadence */
  h.push(title('8. Cadence et prévision', 'Hız ve tahmin'));
  var cd = d.cad;
  if (!cd) h.push(note('Aucune réalisation datée. / Tarihli gerçekleşme kaydı yok.', MUTED));
  else {
    h.push(note('Première opération / İlk kayıt : <b>' + fmtDate(cd.first) + '</b> &nbsp;·&nbsp; Dernière activité / Son faaliyet : <b>' + fmtDate(cd.last) + '</b>'));
    h.push(note('Cadence moyenne / Ortalama hız : <b>' + fmt(cd.rate, 1) + '</b> pièces/semaine (adet/hafta) &nbsp;·&nbsp; 4 dernières semaines / son 4 hafta : <b>' + fmt(cd.rate4, 1) + '</b> /semaine'));
    if (cd.rest <= 0) h.push(note('Projet terminé. / Proje tamamlandı.', GREEN));
    else {
      h.push(note('Fin estimée (cadence moyenne) / Tahmini bitiş : <b>' + (cd.est ? fmtDate(cd.est) : '—') + '</b>' + (cd.est4 ? ' &nbsp;·&nbsp; (cadence récente / son hız : <b>' + fmtDate(cd.est4) + '</b>)' : '')));
    }
    var mx = 0; cd.weeks.forEach(function (x) { if (x.q > mx) mx = x.q; });
    r = tb() + '<thead><tr>' + th('Semaine du', 'Hafta başı') + th('Réalisé', 'Gerçekleşen') + th('', '', 'width:60%') + '</tr></thead><tbody>';
    cd.weeks.forEach(function (x) { r += '<tr>' + td(fmtDM(x.t)) + td(x.q ? '<b>' + fmt(x.q) + '</b>' : '') + td(mx > 0 ? bar(x.q / mx * 100) : '') + '</tr>'; });
    r += '</tbody></table>';
    h.push(sc(r));
    h.push(note('Estimation indicative, basée sur les dates d\'enregistrement. / Kayıt tarihlerine dayalı, yaklaşık tahmin.', MUTED));
  }

  /* 9. finance */
  h.push(title('9. Situation financière', 'Mali durum'));
  if (c.finState === 'na') h.push(note('Disponible uniquement dans Google Apps Script. / Yalnızca Google Apps Script içinde kullanılabilir.', MUTED));
  else if (c.finState === 'loading' || c.finState === 'idle') h.push(note('Chargement… / Yükleniyor…', MUTED));
  else if (c.finState === 'cancel') h.push(note('Mot de passe non saisi : section financière non chargée. / Şifre girilmedi.', AMB));
  else if (c.finState === 'err') h.push(note('Facturation indisponible / Fatura verisi alınamadı : ' + esc(c.finErr || ''), RED));
  else h.push(finHTML(c));

  h.push(footHTML());
  return h.join('');
}

function finHTML(c) {
  var f = c.fin, inv = f.inv, cfg = f.cfg || {}, calc = f.calc, t = inv && inv.t ? inv.t : null;
  var valHT = inv ? inv.valHT : (calc && calc.value ? calc.value.ht : 0);
  var valTTC = inv ? inv.valTTC : (calc && calc.value ? calc.value.ttc : 0);
  if (!(valHT > 0)) {
    var er = calc && calc.errors && calc.errors.length ? ' (' + esc(calc.errors.slice(0, 2).join(' | ')) + ')' : '';
    return note('Configuration de facturation incomplète : nombre de logements / valeur du logement à renseigner. / Fatura ayarları eksik.' + er, AMB);
  }
  var rv = realValue(calc), cum = t ? num(t.cum) : 0, last = f.sits.length ? f.sits[f.sits.length - 1] : null;
  var rows = [];
  function row(fr, tr, v, extra) { rows.push('<tr>' + td(fr + ' <span style="font-size:9px;color:' + MUTED + '">/ ' + tr + '</span>', 'text-align:left') + td('<b>' + v + '</b>', 'text-align:right') + td(extra || '', 'text-align:right') + '</tr>'); }
  row('Valeur du projet HT', 'Proje bedeli (KDV hariç)', money(valHT));
  row('Valeur du projet TTC', 'Proje bedeli (KDV dahil)', money(valTTC));
  if (rv != null) row('Valeur réalisée (100 % des phases)', 'Gerçekleşen değer', money(rv), pctTxt(valHT > 0 ? Math.min(100, rv / valHT * 100) : 0));
  row('Production facturée cumulée HT', 'Kümülatif faturalanan (KDV hariç)', money(cum), pctTxt(valHT > 0 ? Math.min(100, cum / valHT * 100) : 0));
  if (t && num(t.suppCum)) row('Travaux supplémentaires cumulés', 'Kümülatif ek işler', money(t.suppCum));
  if (t) row('Cumul TTC facturé', 'Kümülatif fatura (KDV dahil)', money(t.ttcCum));
  if (t && num(t.retCum)) row('Retenue de garantie cumulée', 'Kümülatif teminat kesintisi', money(t.retCum));
  row('Reste à facturer (valeur − production facturée)', 'Faturalanacak kalan', money(Math.max(0, valHT - cum)), pctTxt(valHT > 0 ? Math.max(0, 100 - Math.min(100, cum / valHT * 100)) : 0));
  if (rv != null) row('Réalisé non encore facturé (estimation)', 'Gerçekleşen, henüz faturalanmamış (tahmini)', money(Math.max(0, rv - cum)));
  row('Nombre de situations', 'Hakediş sayısı', String(f.sits.length));
  if (last) row('Dernière situation N° ' + last.n + ' (' + esc(last.date || '') + ')', 'Son hakediş', 'HT ' + money(last.act), 'Net ' + money(last.net));
  return sc(tb() + '<thead><tr>' + th('Désignation', 'Açıklama') + th('Montant', 'Tutar') + th('% / Net', '%') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>') +
    note('Lecture seule — montants issus du module de facturation. / Salt okunur — fatura modülünden alınan tutarlar.', MUTED);
}

/* ---------- rapport GLOBAL (plusieurs projets, style narratif, court) ---------- */
function joinList(a, w) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + w + ' ' + a[a.length - 1]; }
function band(d) {
  if (d.P > 0 && d.rest <= 0) return 0;
  if (d.R <= 0) return 4;
  if (d.pct >= 75) return 1;
  if (d.pct >= 25) return 2;
  return 3;
}
var BAND = [['Terminé', 'Tamamlandı', GREEN], ['Bien avancé', 'İleri aşamada', GREEN], ['En cours', 'Devam ediyor', AMB], ['Démarrage', 'Başlangıç', AMB], ['Non commencé', 'Başlamadı', MUTED]];

function globalData(ids) {
  var w = W(), list = [];
  w.state.projects.slice().sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); }).forEach(function (p) {
    if (!ids[p.id]) return;
    try { list.push({p: p, d: compute(p)}); } catch (e) { /* projet illisible : ignoré */ }
  });
  var G = {items: list, n: list.length, P: 0, R: 0, nb: 0, over: 0, overProj: 0, cnt: [0, 0, 0, 0, 0], rate: 0};
  list.forEach(function (x) {
    G.P += x.d.P; G.R += x.d.R; G.nb += x.d.nb; G.over += x.d.over.length; if (x.d.over.length) G.overProj++;
    x.band = band(x.d); G.cnt[x.band]++;
    if (x.d.cad && x.d.rest > 0) G.rate += x.d.cad.rate;
  });
  G.P = r2(G.P); G.rest = r2(G.P - G.R); G.pct = G.P > 0 ? Math.min(100, G.R / G.P * 100) : 0;
  return G;
}
function narrativeGlobal(G) {
  var fr = [], tr = [], now = Date.now(), it = G.items;
  var code = function (x) { return '<b>' + esc(x.p.code) + '</b>'; };
  var codes = it.slice(0, 8).map(code); if (it.length > 8) codes.push('…');

  if (G.R <= 0) {
    fr.push('Ce rapport couvre <b>' + G.n + '</b> projet(s) (' + joinList(codes, 'et') + '), soit <b>' + fmt(G.P) + '</b> pièces au total. Aucune réalisation n\'a encore été enregistrée.');
    tr.push('Bu rapor <b>' + G.n + '</b> projeyi (' + joinList(codes, 've') + ') kapsamakta olup toplam <b>' + fmt(G.P) + '</b> adet planlanmıştır. Henüz herhangi bir gerçekleşme kaydedilmemiştir.');
  } else {
    fr.push('Ce rapport couvre <b>' + G.n + '</b> projet(s) (' + joinList(codes, 'et') + '). L\'ensemble représente <b>' + fmt(G.P) + '</b> pièces, dont <b>' + fmt(G.R) + '</b> sont déjà réalisées, soit <b>' + pctTxt(G.pct) + '</b> ; il reste <b>' + fmt(G.rest) + '</b> pièces à réaliser, réparties sur <b>' + G.nb + '</b> blocs.');
    tr.push('Bu rapor <b>' + G.n + '</b> projeyi (' + joinList(codes, 've') + ') kapsamaktadır. Toplam planlanan <b>' + fmt(G.P) + '</b> adetin <b>' + fmt(G.R) + '</b> adedi gerçekleştirilmiş olup bu, <b>' + pctTr(G.pct) + '</b> oranına karşılık gelmektedir; <b>' + G.nb + '</b> blok üzerinde <b>' + fmt(G.rest) + '</b> adet kalmıştır.');
  }

  /* répartition */
  var F = ['terminé(s)', 'bien avancé(s)', 'en cours', 'en phase de démarrage', 'non commencé(s)'];
  var T = ['tamamlanmış', 'ileri aşamada', 'devam etmekte', 'başlangıç aşamasında', 'henüz başlamamış'];
  var pf = [], pt = [];
  for (var k = 0; k < 5; k++) if (G.cnt[k]) { pf.push('<b>' + G.cnt[k] + '</b> ' + F[k]); pt.push('<b>' + G.cnt[k] + '</b> proje ' + T[k]); }
  var s2f = 'Sur le plan de l\'avancement, on compte ' + joinList(pf, 'et') + '.';
  var s2t = 'İlerleme açısından ' + joinList(pt, 've') + ' bulunmaktadır.';

  var live = it.filter(function (x) { return x.d.P > 0; });
  if (live.length > 1) {
    var srt = live.slice().sort(function (a, b) { return b.d.pct - a.d.pct; });
    var top = srt[0];
    s2f += ' Le projet le plus avancé est ' + code(top) + ' (' + pctTxt(top.d.pct) + ').';
    s2t += ' En ileri proje ' + code(top) + ' (' + pctTr(top.d.pct) + ') olmuştur.';
    var lag = srt.slice(1).filter(function (x) { return x.band !== 0; }).slice(-2).reverse();
    if (lag.length) {
      var lf = lag.map(function (x) { return code(x) + ' (' + pctTxt(x.d.pct) + ')'; }), lt = lag.map(function (x) { return code(x) + ' (' + pctTr(x.d.pct) + ')'; });
      s2f += ' Les projets qui demandent le plus d\'attention sont ' + joinList(lf, 'et') + '.';
      s2t += ' En çok dikkat gerektiren projeler ' + joinList(lt, 've') + ' olmuştur.';
    }
    var big = live.slice().sort(function (a, b) { return b.d.rest - a.d.rest; })[0];
    if (big && big.d.rest > 0) {
      s2f += ' Le plus gros volume restant concerne ' + code(big) + ' (' + fmt(big.d.rest) + ' pièces).';
      s2t += ' Kalan en büyük hacim ' + code(big) + ' projesindedir (' + fmt(big.d.rest) + ' adet).';
    }
  }
  fr.push(s2f); tr.push(s2t);

  /* suivi : activité, prévision, dépassements */
  var last = 0, lastP = null, stale = [];
  it.forEach(function (x) {
    if (x.d.cad) {
      if (x.d.cad.last > last) { last = x.d.cad.last; lastP = x; }
      if (x.d.rest > 0 && x.d.cad.last < now - 30 * DAY) stale.push(code(x));
    }
  });
  var s3f = '', s3t = '';
  if (lastP) {
    s3f += 'La dernière activité enregistrée date du <b>' + fmtDate(last) + '</b> (projet ' + code(lastP) + ').';
    s3t += 'Son kayıtlı faaliyet <b>' + fmtDate(last) + '</b> tarihindedir (' + code(lastP) + ' projesi).';
  }
  if (stale.length) {
    s3f += ' Aucune activité depuis plus de 30 jours sur : ' + joinList(stale, 'et') + '.';
    s3t += ' Son 30 günden uzun süredir faaliyet kaydı olmayan projeler: ' + joinList(stale, 've') + '.';
  }
  if (G.rest > 0 && G.rate > 0) {
    var est = now + (G.rest / G.rate) * WEEK;
    s3f += ' Au rythme cumulé actuel (environ <b>' + fmt(G.rate, 1) + '</b> pièces par semaine), l\'achèvement de l\'ensemble est estimé vers le <b>' + fmtDate(est) + '</b> (estimation indicative).';
    s3t += ' Mevcut toplam hızla (haftada yaklaşık <b>' + fmt(G.rate, 1) + '</b> adet) tüm projelerin yaklaşık <b>' + fmtDate(est) + '</b> tarihinde tamamlanması öngörülmektedir (yaklaşık tahmin).';
  }
  if (G.over) {
    s3f += ' <b>' + G.over + '</b> dépassement(s) (réalisé supérieur au requis) ont été relevés sur <b>' + G.overProj + '</b> projet(s) ; une vérification est recommandée.';
    s3t += ' <b>' + G.overProj + '</b> projede toplam <b>' + G.over + '</b> aşım (gerçekleşen, planlananı aşıyor) tespit edilmiştir; kontrol edilmesi önerilir.';
  }
  if (s3f) { fr.push(s3f.trim()); tr.push(s3t.trim()); }

  var cf, ct;
  if (G.R <= 0) { cf = 'En conclusion, les chantiers sélectionnés n\'ont pas encore démarré.'; ct = 'Sonuç olarak seçilen şantiyeler henüz başlamamıştır.'; }
  else if (G.rest <= 0) { cf = 'En conclusion, l\'ensemble des projets sélectionnés est achevé.'; ct = 'Sonuç olarak seçilen tüm projeler tamamlanmıştır.'; }
  else if (G.pct < 25) { cf = 'En conclusion, l\'ensemble est encore en phase de démarrage ; l\'effort doit être soutenu et concentré sur les projets les moins avancés.'; ct = 'Sonuç olarak tüm projeler henüz başlangıç aşamasındadır; çalışmaların hızlandırılması ve en geride kalan projelere yoğunlaşılması gerekmektedir.'; }
  else if (G.pct < 75) { cf = 'En conclusion, l\'ensemble progresse de manière satisfaisante ; il convient de poursuivre l\'effort, en priorité sur les projets les moins avancés.'; ct = 'Sonuç olarak projeler genel olarak tatmin edici biçimde ilerlemektedir; çalışmaların, öncelikle en geride kalan projelerde sürdürülmesi gerekmektedir.'; }
  else { cf = 'En conclusion, l\'ensemble est en phase finale ; il reste à terminer les derniers volumes.'; ct = 'Sonuç olarak tüm projeler son aşamadadır; kalan son miktarların tamamlanması gerekmektedir.'; }
  fr.push('<i>' + cf + '</i>'); tr.push('<i>' + ct + '</i>');
  return {fr: fr, tr: tr};
}
function buildGlobal(c) {
  var G = c.G, h = [];
  h.push(headerHTML('RAPPORT GLOBAL D\'AVANCEMENT', 'GENEL İLERLEME RAPORU'));
  h.push('<div style="margin:12px 0 2px;font-size:11px;color:' + MUTED + '">Projets inclus / Dahil edilen projeler : <b>' + G.n + '</b></div>');

  h.push(title('1. Vue d\'ensemble', 'Genel görünüm'));
  h.push('<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>' +
    kpi('Requis', 'Planlanan', fmt(G.P)) + kpi('Réalisé', 'Gerçekleşen', fmt(G.R)) + kpi('Reste', 'Kalan', fmt(G.rest), RED) + kpi('Avancement', 'İlerleme', pctTxt(G.pct)) + '</tr></table>');
  h.push('<div style="margin-top:6px">' + bar(G.pct) + '</div>');

  var nv = narrativeGlobal(G);
  h.push(title('2. Rapport narratif', 'Anlatım raporu'));
  h.push('<div style="font-size:11px;font-weight:bold;color:' + GREEN + ';margin:6px 0 3px">FRANÇAIS</div>');
  nv.fr.forEach(function (t) { h.push('<p style="font-size:12px;line-height:1.6;margin:0 0 6px;text-align:justify">' + t + '</p>'); });
  h.push('<div style="font-size:11px;font-weight:bold;color:' + GREEN + ';margin:10px 0 3px">TÜRKÇE</div>');
  nv.tr.forEach(function (t) { h.push('<p style="font-size:12px;line-height:1.6;margin:0 0 6px;text-align:justify">' + t + '</p>'); });

  h.push(title('3. Détail par projet', 'Proje bazında özet'));
  var r = tb() + '<thead><tr>' + th('Projet', 'Proje') + th('Requis', 'Planlanan') + th('Réalisé', 'Gerçekleşen') + th('Reste', 'Kalan') + th('%', '%') + th('Avancement', 'İlerleme', 'width:18%') + th('Appréciation', 'Değerlendirme') + '</tr></thead><tbody>';
  G.items.forEach(function (x) {
    var b = BAND[x.band];
    r += '<tr>' + td('<b>' + esc(x.p.code) + '</b><br><span style="font-size:9px;color:' + MUTED + '">' + esc(x.p.name) + '</span>', 'text-align:left') +
      td(fmt(x.d.P)) + td('<b>' + fmt(x.d.R) + '</b>') + td(sgn(x.d.rest), 'font-weight:bold;color:' + RED) + td(pctTxt(x.d.pct)) + td(bar(x.d.pct)) +
      td('<span style="color:' + b[2] + ';font-weight:bold">' + b[0] + '</span><br><span style="font-size:9px;color:' + MUTED + '">' + b[1] + '</span>') + '</tr>';
  });
  r += '<tr>' + td('<b>TOTAL</b>', 'text-align:left;background:#eef4f2') + td('<b>' + fmt(G.P) + '</b>', 'background:#eef4f2') + td('<b>' + fmt(G.R) + '</b>', 'background:#eef4f2') +
    td('<b>' + fmt(G.rest) + '</b>', 'background:#eef4f2;color:' + RED) + td('<b>' + pctTxt(G.pct) + '</b>', 'background:#eef4f2') + td(bar(G.pct), 'background:#eef4f2') + td('', 'background:#eef4f2') + '</tr></tbody></table>';
  h.push(sc(r));
  h.push(footHTML());
  return h.join('');
}
function selectionHTML() {
  var w = W(), list = w.state.projects.slice().sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
  var n = 0, rows = '';
  list.forEach(function (p) {
    var on = !!gsel[p.id]; if (on) n++;
    var d = null; try { d = compute(p); } catch (e) { d = null; }
    rows += '<label style="display:flex;align-items:center;gap:10px;padding:9px 8px;border:1px solid ' + LINE + ';border-radius:8px;margin-bottom:6px;cursor:pointer">' +
      '<input type="checkbox" data-gc="' + esc(p.id) + '"' + (on ? ' checked' : '') + ' style="width:20px;height:20px;flex:none">' +
      '<span style="flex:1;min-width:0"><b style="color:' + GREEN + ';font-size:15px">' + esc(p.code) + '</b><br><span style="font-size:11px;color:' + MUTED + '">' + esc(p.name) + '</span></span>' +
      '<span style="font-size:12px;font-weight:bold;color:' + GREEN + ';white-space:nowrap">' + (d ? pctTxt(d.pct) : '') + '</span></label>';
  });
  var bs = 'font:inherit;font-size:13px;font-weight:700;border-radius:8px;padding:8px 14px;cursor:pointer;';
  return headerHTML('RAPPORT GLOBAL', 'GENEL RAPOR') +
    '<div style="margin:14px 0 8px;font-size:13px">Choisissez les projets à inclure dans le rapport.<br><span style="color:' + MUTED + '">Rapora dahil edilecek projeleri seçin.</span></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
    '<button type="button" data-gp="all" style="' + bs + 'background:#fff;color:' + GREEN + ';border:1.5px solid ' + GREEN + '">Tout / Tümü</button>' +
    '<button type="button" data-gp="none" style="' + bs + 'background:#fff;color:' + GREEN + ';border:1.5px solid ' + GREEN + '">Aucun / Hiçbiri</button>' +
    '<span id="rp-gcount" style="align-self:center;font-size:12px;color:' + MUTED + '">' + n + ' / ' + list.length + '</span></div>' +
    rows +
    '<button type="button" id="rp-gogen" data-gp="go" ' + (n ? '' : 'disabled ') + 'style="' + bs + 'width:100%;margin-top:6px;padding:12px;font-size:15px;background:' + GREEN + ';color:#fff;border:0">Générer le rapport / Raporu oluştur</button>';
}

/* ---------- affichage ---------- */
function msg(t) { var m = $('#rp-msg'); if (m) m.textContent = t || ''; }
function render() {
  if (!cur) return;
  $('#rp-page').innerHTML = cur.kind === 'gsel' ? selectionHTML() : cur.kind === 'global' ? buildGlobal(cur) : buildReport(cur);
  $('#rp-sel').style.display = cur.kind === 'global' ? '' : 'none';
  $('#rp-pdf').disabled = cur.kind === 'gsel' || busy;
  $('#rp-ref').style.display = cur.kind === 'gsel' ? 'none' : '';
}
function findProject(id) { var w = W(); return w ? w.state.projects.find(function (x) { return x.id === id; }) : null; }

function loadFin() {
  var c = cur; if (!c || c.kind !== 'project') return;
  if (!hasGoogle()) { c.finState = 'na'; render(); return; }
  c.finState = 'loading'; render();
  fetchFin(c.p).then(function (f) { if (cur !== c) return; c.fin = f; c.finState = 'ok'; render(); })
    .catch(function (e) {
      if (cur !== c) return;
      c.finState = e.message === 'cancel' ? 'cancel' : 'err';
      c.finErr = /not a function|undefined/i.test(e.message) ? 'module facturation non installé' : e.message;
      render();
    });
}
function openReport(pid) {
  var p = findProject(pid); if (!p || !W()) return;
  cur = {kind: 'project', p: p, d: compute(p), fin: null, finState: 'idle', finErr: ''};
  var root = $('#rp-root'); root.classList.add('on'); root.setAttribute('aria-hidden', 'false'); root.scrollTop = 0;
  $('#rp-link').classList.remove('on'); msg('');
  render(); loadFin();
}
function openGlobal() {
  var w = W(); if (!w || !w.state.projects.length) return;
  gsel = {}; w.state.projects.forEach(function (p) { gsel[p.id] = true; });
  cur = {kind: 'gsel'};
  var root = $('#rp-root'); root.classList.add('on'); root.setAttribute('aria-hidden', 'false'); root.scrollTop = 0;
  $('#rp-link').classList.remove('on'); msg('');
  render();
}
function genGlobal() {
  var ids = Object.keys(gsel).filter(function (k) { return gsel[k]; }); if (!ids.length) return;
  cur = {kind: 'global', G: globalData(gsel)};
  $('#rp-link').classList.remove('on'); msg('');
  render(); $('#rp-root').scrollTop = 0;
}
function closeReport() { var root = $('#rp-root'); root.classList.remove('on'); root.setAttribute('aria-hidden', 'true'); cur = null; }
function reload() {
  if (!cur || busy) return;
  var kind = cur.kind, id = cur.p && cur.p.id, w = W();
  busy = true; msg('…');
  Promise.resolve(w.refresh()).then(function () {
    if (kind === 'global') { cur = {kind: 'global', G: globalData(gsel)}; render(); msg(''); return; }
    var p = findProject(id); if (!p) { closeReport(); return; }
    cur = {kind: 'project', p: p, d: compute(p), fin: null, finState: 'idle', finErr: ''}; render(); loadFin(); msg('');
  }).catch(function (e) { msg(e.message); }).then(function () { busy = false; });
}
function makePdf() {
  if (!cur || busy) return;
  if (cur.kind === 'gsel') return;
  var isG = cur.kind === 'global', html = isG ? buildGlobal(cur) : buildReport(cur), b = $('#rp-pdf');
  if (!hasGoogle()) {
    var win = window.open('', '_blank');
    if (win) { win.document.write('<html><head><meta charset="utf-8"><title>' + (isG ? 'RAPPORT GLOBAL' : esc(cur.p.code)) + '</title></head><body style="font-family:Arial">' + html + '</body></html>'); win.document.close(); win.focus(); setTimeout(function () { win.print(); }, 400); }
    return;
  }
  busy = true; b.disabled = true; msg('PDF… / PDF hazırlanıyor…');
  gs('rp_api_pdf', html, isG ? 'GLOBAL' : cur.p.code, isG ? 'Rapport global' : cur.p.name).then(function (r) {
    var a = $('#rp-link'); a.href = r.url; a.classList.add('on');
    msg('PDF prêt / PDF hazır : ' + r.name);
    try { window.open(r.url, '_blank'); } catch (e) {}
  }).catch(function (e) { msg('Erreur PDF : ' + e.message); })
    .then(function () { busy = false; b.disabled = false; });
}

/* ---------- bouton injecté dans la page du projet (aucune modification d'Index.html) ---------- */
function injectHome() {
  var w = W(); if (!w || w.state.view !== 'home' || !w.state.projects.length) return;
  var host = document.querySelector('#app .pgrid'); if (!host || document.getElementById('rpGBtn')) return;
  var b = document.createElement('button');
  b.id = 'rpGBtn'; b.type = 'button'; b.className = 'btn'; b.setAttribute('data-rpg', '1'); b.style.cssText = 'display:flex;width:100%;margin:0 0 10px';
  b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 17v-3M12 17v-6M15 17v-4"/></svg> ' + (w.state.lang === 'ar' ? 'تقرير شامل' : 'Rapport global');
  host.parentNode.insertBefore(b, host);
}
function inject() {
  injectHome();
  var w = W(); if (!w || w.state.view !== 'project') return;
  var grid = document.querySelector('.agrid2'); if (!grid || grid.querySelector('#rpBtn')) return;
  var del = grid.querySelector('[data-act="del"]');
  var b = document.createElement('button');
  b.id = 'rpBtn'; b.type = 'button'; b.className = 'acard'; b.setAttribute('data-rp', w.state.pid);
  b.innerHTML = '<span class="aic"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 17v-3M12 17v-6M15 17v-4"/></svg></span><span>' + (w.state.lang === 'ar' ? 'تقرير' : 'Rapport') + '</span>';
  grid.insertBefore(b, del || null);
}
var sched = false;
function watch() {
  var host = document.getElementById('app') || document.body;
  new MutationObserver(function () {
    if (sched) return; sched = true;
    requestAnimationFrame(function () { sched = false; try { inject(); } catch (e) {} });
  }).observe(host, {childList: true, subtree: true});
  try { inject(); } catch (e) {}
}

document.addEventListener('click', function (e) {
  var t = e.target, el = t && t.closest ? t.closest('[data-rp]') : null;
  if (el) { openReport(el.getAttribute('data-rp')); return; }
  var g = t && t.closest ? t.closest('[data-rpg]') : null;
  if (g) openGlobal();
});
$('#rp-page').addEventListener('click', function (e) {
  var b = e.target.closest ? e.target.closest('[data-gp]') : null; if (!b || !cur || cur.kind !== 'gsel') return;
  var a = b.getAttribute('data-gp'), w = W();
  if (a === 'all' || a === 'none') { gsel = {}; if (a === 'all') w.state.projects.forEach(function (p) { gsel[p.id] = true; }); var y = $('#rp-root').scrollTop; render(); $('#rp-root').scrollTop = y; }
  else if (a === 'go') genGlobal();
});
$('#rp-page').addEventListener('change', function (e) {
  var el = e.target; if (!cur || cur.kind !== 'gsel' || !el.getAttribute || el.getAttribute('data-gc') == null) return;
  gsel[el.getAttribute('data-gc')] = !!el.checked;
  var n = Object.keys(gsel).filter(function (k) { return gsel[k]; }).length, w = W();
  var c = $('#rp-gcount'); if (c) c.textContent = n + ' / ' + w.state.projects.length;
  var go = $('#rp-gogen'); if (go) go.disabled = !n;
});
$('#rp-sel').addEventListener('click', function () { if (cur && cur.kind === 'global') { cur = {kind: 'gsel'}; render(); $('#rp-root').scrollTop = 0; } });
$('#rp-x').addEventListener('click', closeReport);
$('#rp-pdf').addEventListener('click', makePdf);
$('#rp-ref').addEventListener('click', reload);
watch();

window.__rp = {compute: compute, build: buildReport, open: openReport, globalData: globalData, buildGlobal: buildGlobal, openGlobal: openGlobal};   // pour les tests / appel manuel : __rp.open(idProjet)
})();

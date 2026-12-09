/* TEKYA – pont : stockage natif (fichiers) + API supplémentaires branchées sur google.script.run.
   Fonctionne dans Electron (fichiers dans AppData) et, en mode dégradé, dans un simple navigateur (localStorage). */
(function () {
  'use strict';
  if (window.tekyaX) return;

  /* ---------- stockage ---------- */
  const N = window.tekyaNative || {
    isElectron: false,
    get(name) { try { const s = localStorage.getItem('tekya_x_' + name); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
    set(name, o) { try { localStorage.setItem('tekya_x_' + name, JSON.stringify(o)); } catch (e) { throw new Error('تعذر الحفظ في المتصفح (الذاكرة ممتلئة)'); } },
    seed() { return null; },
    async pdf(html) {
      const h = html.replace('</body>', '<script>onload=function(){setTimeout(function(){print()},400)}<\/script></body>');
      return {path: null, url: URL.createObjectURL(new Blob([h], {type: 'text/html'}))};
    },
    async trash() { return true; }
  };

  let X_tool, X_toast, X_chrome;
  const key = v => { const s = String(v == null ? '' : v).trim().toLowerCase().replace(/\.(png|jpe?g|gif|webp)$/, ''); return /^\d+$/.test(s) ? String(parseInt(s, 10)) : s; };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

  /* ---------- bibliothèque SCHEMA : images + désignations (TR / FR) ---------- */
  let LIB = null;
  function getLib() {
    if (LIB) return LIB;
    let o = N.get('schema-lib');
    if (!o || !o.images) { o = N.seed() || {v: 1, images: {}, desig: {}}; if (o.images && Object.keys(o.images).length) N.set('schema-lib', o); }
    o.images = o.images || {}; o.desig = o.desig || {};
    return (LIB = o);
  }
  function setLib(o) { N.set('schema-lib', o); LIB = o; }

  /* ---------- accès aux projets par l'API d'origine (la vraie base de l'application) ---------- */
  const orig = window.google && window.google.script && window.google.script.run;
  const origCall = (fn, ...a) => new Promise((res, rej) => {
    if (!orig) return rej(new Error('API indisponible'));
    orig.withSuccessHandler(res).withFailureHandler(e => rej(e instanceof Error ? e : new Error(String(e))))[fn](...a);
  });
  const projects = async () => ((await origCall('apiList')) || {}).projects || [];

  /* ---------- registre d'API : les noms enregistrés ici remplacent ceux de l'application ---------- */
  const MINE = {};
  const clone = r => (r === undefined ? r : JSON.parse(JSON.stringify(r)));
  function runner(ok, fail) {
    return new Proxy({}, {
      get(_, k) {
        if (typeof k === 'symbol') return undefined;
        if (k === 'withSuccessHandler') return f => runner(f, fail);
        if (k === 'withFailureHandler') return f => runner(ok, f);
        if (MINE[k]) return (...a) => {
          Promise.resolve().then(() => MINE[k](...clone(a))).then(
            r => { ok && ok(clone(r)); },
            e => { console.error(e); if (fail) fail(e); else alert(e && e.message ? e.message : e); });
        };
        let r = orig;
        if (ok) r = r.withSuccessHandler(ok);
        if (fail) r = r.withFailureHandler(fail);
        return r[k];
      }
    });
  }
  if (orig) window.google.script.run = runner();
  const register = (name, fn) => { MINE[name] = fn; };

  /* ---------- API SCHEMA ---------- */
  register('apiSchemaImages', async keys => {
    const lib = getLib(), out = {};
    (keys || []).forEach(k => { const kk = key(k); if (kk && lib.images[kk]) out[kk] = lib.images[kk]; });
    return out;
  });
  register('apiSchemaLibGet', async () => getLib());
  register('apiSchemaLibSet', async lib => {
    if (!lib || typeof lib.images !== 'object' || typeof lib.desig !== 'object') throw new Error('Bibliothèque invalide');
    setLib({v: 1, images: lib.images, desig: lib.desig}); return {ok: true};
  });
  const SCH_CATS = ['F3', 'F4', 'ESC'];
  const toInt = v => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : 0; };
  const cl = (v, n) => String(v == null ? '' : v).replace(/[<>"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
  register('apiSaveSchema', async (id, d) => {
    const p = (await projects()).find(x => String(x.id) === String(id));
    if (!p) throw new Error('Projet introuvable');
    const ni = p.items.length;
    if (!d || !Array.isArray(d.q) || d.q.length !== ni || !Array.isArray(d.pics) || d.pics.length !== ni) throw new Error('Données incohérentes (rechargez la page)');
    p.sch = {
      q: d.q.map(x => { const o = {}; SCH_CATS.forEach(c => { o[c] = Math.min(9999, toInt(x && x[c])); }); return o; }),
      f: p.items.map((_, i) => { const o = {}, x = d.f && d.f[i]; SCH_CATS.forEach(c => { o[c] = cl(x && x[c], 40); }); return o; }),
      r: p.items.map((_, i) => cl(d.r && d.r[i], 40))
    };
    p.pics = d.pics.map(v => String(v == null ? '' : v).replace(/[^\w.\-]/g, '').slice(0, 20));
    delete p._gid;
    await origCall('apiSave', p);
    return {ok: true, sch: p.sch, pics: p.pics};
  });


  /* ---------- interface commune : barre d'outils dans l'en-tête + logo TEKYA bleu ---------- */
  (function () {
    const st = document.createElement('style');
    st.textContent = `
#tbTools{display:flex;gap:6px;align-items:center;direction:ltr;margin-inline-start:auto}
#tbTools[hidden]{display:none}
#tbTools .tbt{width:34px;height:34px;flex:none;border:0;border-radius:9px;background:rgba(255,255,255,.16);color:#fff;display:grid;place-items:center;cursor:pointer;padding:0;font:inherit;line-height:1}
#tbTools .tbt:hover{background:rgba(255,255,255,.28)}
#tbTools .tbt:disabled{opacity:.5;cursor:wait}
#tbTools .tbt svg{display:block;width:18px;height:18px}
.topbar .in .spacer{flex:0 1 auto}
@media (max-width:560px){.topbar .in{flex-wrap:wrap}#tbTools{order:5;width:100%;justify-content:center;margin:0}}
#tkLogo{text-align:center;margin:4px 0 16px;direction:ltr;background:#112756;border-radius:14px;padding:12px 16px;box-shadow:0 4px 14px rgba(17,39,86,.28)}
#tkLogo img{display:block;margin:0 auto;width:min(380px,86%);height:auto}
.topbar{background:#112756!important}
#gsMsg{position:fixed;left:50%;bottom:46px;transform:translateX(-50%);z-index:9999;max-width:min(560px,92vw);background:#112756;color:#fff;border-radius:10px;padding:9px 14px;font:13px/1.45 Arial,Helvetica,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);direction:ltr;text-align:center;cursor:pointer}
#gsMsg[hidden]{display:none}
#gsMsg.bad{background:#b3382c}`;
    document.head.appendChild(st);
    const bar = () => {
      let t = document.getElementById('tbTools');
      if (!t) { const row = document.querySelector('.topbar .in'); if (!row) return null; t = document.createElement('div'); t.id = 'tbTools'; t.hidden = true; const ref = row.querySelector('#topRef'); row.insertBefore(t, ref || null); }
      return t;
    };
    X_tool = (id, svg, title, ord) => {
      const t = bar(); if (!t) return null;
      let b = document.getElementById(id);
      if (!b) { b = document.createElement('button'); b.id = id; b.type = 'button'; b.className = 'tbt'; b.innerHTML = svg; b.style.order = ord || 0; t.appendChild(b); }
      b.title = title; b.setAttribute('aria-label', title);
      return b;
    };
    X_toast = (txt, cls, ms) => {
      let m = document.getElementById('gsMsg');
      if (!m) { m = document.createElement('div'); m.id = 'gsMsg'; m.hidden = true; m.onclick = () => { m.hidden = true; }; document.body.appendChild(m); }
      clearTimeout(m._t);
      if (!txt) { m.hidden = true; return; }
      m.textContent = txt; m.className = cls || ''; m.hidden = false;
      if (ms !== 0) m._t = setTimeout(() => { m.hidden = true; }, ms || (cls === 'bad' ? 15000 : 7000));
    };
    function chrome() {
      const w = window.__wm, home = !!(w && w.state && w.state.view === 'home');
      const t = bar(); if (t) t.hidden = !home || !t.children.length;
      const host = document.querySelector('#app .pgrid');
      let lg = document.getElementById('tkLogo');
      if (home && host && !lg) { lg = document.createElement('div'); lg.id = 'tkLogo'; lg.innerHTML = '<img src="modules/logo.png" alt="TEKYA">'; host.parentNode.insertBefore(lg, host); }
    }
    let sch = false;
    new MutationObserver(() => { if (sch) return; sch = true; requestAnimationFrame(() => { sch = false; try { chrome(); } catch (e) {} }); })
      .observe(document.getElementById('app') || document.body, {childList: true, subtree: true});
    X_chrome = chrome;
  })();

  /* ---------- Impression d'un tableau : mode PDF = fichier créé et ouvert directement (couleurs TEKYA) ---------- */
  const escH = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  function tableHTML(d) {
    const rows = d.rows || [], n = (rows[0] || []).length, land = n > 15;
    const fs = n > 22 ? 6.5 : n > 17 ? 7.5 : n > 14 ? 8.5 : 10;
    const tr = (r, tag, cls) => '<tr' + (cls ? ' class="' + cls + '"' : '') + '>' + r.map(x => '<' + tag + '>' + escH(x) + '</' + tag + '>').join('') + '</tr>';
    const css = '@page{size:A4 ' + (land ? 'landscape' : 'portrait') + ';margin:9mm 8mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      'body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#112756}' +
      '.hd{display:flex;justify-content:space-between;align-items:center;background:#112756;color:#fff;border-radius:6px;padding:9px 14px;margin-bottom:8px}' +
      '.co{font-size:22px;font-weight:700;letter-spacing:.22em}.co small{display:block;font-size:8px;letter-spacing:.12em;font-weight:400;opacity:.85;margin-top:2px}' +
      '.ti{text-align:right}.ti b{font-size:15px;letter-spacing:.04em}.ti div{font-size:9px;opacity:.9;margin-top:2px}' +
      'table{border-collapse:collapse;width:100%;font-size:' + fs + 'px;table-layout:fixed}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}' +
      'th,td{border:.6px solid #b4c1e0;padding:' + (fs > 8 ? 3.5 : 2.2) + 'px 2px;text-align:center;overflow:hidden}' +
      'tr.h1 th{background:#112756;color:#fff;font-size:' + (fs - 0.5) + 'px}tr.h2 th{background:#dbe5fa;color:#112756;font-weight:600;font-size:' + (fs - 1.5) + 'px}' +
      'tr.h3 th{background:#6f9bf0;color:#0a1630;font-weight:700}' +
      'th:first-child,td:first-child{width:' + (fs > 8 ? 34 : 26) + 'px}tbody tr:nth-child(even) td{background:#f0f4fc}tbody td:first-child{background:#dbe5fa!important;font-weight:700}' +
      'td:last-child,th:last-child{background:#e6edfb!important;font-weight:700}tr.h1 th:last-child{background:#0a1630!important;color:#fff}tr.h3 th:last-child{background:#112756!important;color:#fff}' +
      '.ft{display:flex;justify-content:space-between;font-size:8px;color:#6a7aa3;margin-top:6px}';
    const ttl = d.title || d.fileName || '';
    return '<!doctype html><html><head><meta charset="utf-8"><title>' + escH(d.fileName || ttl) + '</title><style>' + css + '</style></head><body>' +
      '<div class="hd"><div class="co">TEKYA<small>SARL TEKYA ALUMINIUM PVC</small></div><div class="ti"><b>' + escH((d.code ? d.code + ' ' : '') + (d.key || '')) + '</b><div>' + escH(d.project || ttl) + '</div></div></div>' +
      '<table><thead>' + tr(rows[0] || [], 'th', 'h1') + tr(rows[1] || [], 'th', 'h2') + tr(rows[2] || [], 'th', 'h3') + '</thead><tbody>' +
      rows.slice(3).map(r => tr(r, 'td')).join('') + '</tbody></table>' +
      '<div class="ft"><span>TEKYA</span><span>' + new Date().toLocaleDateString('fr-FR') + '</span></div></body></html>';
  }
  const safeName = s => String(s == null ? '' : s).replace(/[\\\/:*?"<>|]/g, '-').trim() || 'TABLEAU';

  register('apiPrintPdf', async d => {
    if (!d || d.mode !== 'pdf' || !N.isElectron) return origCall('apiPrintPdf', d);
    const nm = safeName(d.fileName || d.title), land = ((d.rows || [])[0] || []).length > 15;
    const res = await N.pdf(tableHTML(d), safeName(d.code || 'PROJET'), nm, {root: 'TABLEAUX', landscape: land, replacePrefix: nm});
    return {url: res.url, path: res.path, name: res.name};
  });

  window.tekyaX = {tool: X_tool, toast: X_toast, chrome: X_chrome, N, key, uuid, getLib, setLib, projects, origCall, register, toInt};
})();

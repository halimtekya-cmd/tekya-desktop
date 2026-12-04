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

  window.tekyaX = {N, key, uuid, getLib, setLib, projects, origCall, register, toInt};
})();

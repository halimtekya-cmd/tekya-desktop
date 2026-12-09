/* TEKYA – page projet : regroupe les cartes d'action par fonction (une carte = un groupe, fenêtre avec les boutons).
   Aucun bouton n'est modifié : les boutons d'origine (y compris ceux injectés par les autres modules) restent dans la page, masqués,
   et la fenêtre de groupe leur transmet le clic. */
(function () {
  'use strict';
  var G = [
    {id: 'cmd', ar: 'الطلبات', fr: 'Commandes', keys: ['cmd', 'orders']},
    {id: 'el', ar: 'العناصر', fr: 'Éléments', keys: ['elem', 'real']},
    {id: 'qty', ar: 'الكميات', fr: 'Quantités', keys: ['tr', 'ad', 'dc']},
    {id: 'fac', ar: 'الفوترة', fr: 'Facturation', keys: ['fact', 'st']},
    {id: 'rep', ar: 'التقارير', fr: 'Rapports', keys: ['rp', 'factall']},
    {id: 'tab', ar: 'الجداول', fr: 'Tableaux', keys: ['vw', 'sch', 'print']},
    {id: 'liv', solo: true, keys: ['liv']},
    {id: 'mat', solo: true, keys: ['mat']},
    {id: 'prj', ar: 'المشروع', fr: 'Projet', keys: ['edit', 'link', 'del']}
  ];
  var st = document.createElement('style');
  st.textContent = '.gp-off{display:none!important}' +
    '.gp-n{font-style:normal;font-weight:800;font-size:11px;background:var(--brand-soft);color:var(--brand);border-radius:99px;padding:1px 7px;margin-inline-start:6px}' +
    '.gp-ov{position:fixed;inset:0;z-index:60;background:rgba(5,10,24,.55);display:grid;place-items:center;padding:16px}' +
    '.gp-box{width:min(420px,100%);max-height:92vh;overflow:auto;background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:14px;box-shadow:0 20px 60px rgba(0,0,0,.35)}' +
    '.gp-h{display:flex;align-items:center;justify-content:space-between;margin:2px 4px 12px;font-weight:800;font-size:16px;color:var(--ink)}' +
    '.gp-h button{border:0;background:var(--line);color:var(--ink);width:32px;height:32px;border-radius:50%;font-size:20px;line-height:1;cursor:pointer}' +
    '.gp-list{display:grid;gap:10px}.gp-list .acard{width:100%;min-height:58px;box-sizing:border-box}';
  document.head.appendChild(st);

  var lang = function () { try { return window.__wm.state.lang === 'ar' ? 'ar' : 'fr'; } catch (e) { return 'fr'; } };
  var keyOf = function (b) {
    if (b.getAttribute('data-act')) return b.getAttribute('data-act');
    if (b.id === 'rpBtn') return 'rp';
    if (b.id === 'stBtn') return 'st';
    if (b.tagName === 'A') return 'link';
    return null;
  };

  function close() { var o = document.getElementById('gpPop'); if (o) o.remove(); }
  function openGroup(g, members) {
    close();
    var ov = document.createElement('div'); ov.id = 'gpPop'; ov.className = 'gp-ov';
    var box = document.createElement('div'); box.className = 'gp-box';
    box.innerHTML = '<div class="gp-h"><span></span><button type="button" aria-label="×">×</button></div><div class="gp-list"></div>';
    box.querySelector('.gp-h span').textContent = g[lang()];
    box.querySelector('.gp-h button').onclick = close;
    var list = box.querySelector('.gp-list');
    members.forEach(function (orig) {
      var b = document.createElement('button'); b.type = 'button';
      b.className = orig.className.replace(/\bgp-off\b/g, '').trim(); b.innerHTML = orig.innerHTML;   /* pas de data-act : le clic est transmis à l'original */
      b.onclick = function () { close(); setTimeout(function () { orig.click(); }, 0); };
      list.appendChild(b);
    });
    ov.appendChild(box);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }

  function regroup() {
    var grid = document.querySelector('.agrid2'); if (!grid) return;
    /* les boutons d'origine restent des enfants directs de la grille (les autres modules les retrouvent et insèrent avant « Supprimer ») :
       ils sont seulement masqués ; l'ordre d'affichage est donné par la propriété CSS order */
    var all = Array.prototype.slice.call(grid.children).filter(function (c) { return c.classList.contains('acard') && !c.classList.contains('gp-tile'); });
    if (!all.length) return;
    var sig = all.map(keyOf).join('|') + '#' + lang();
    if (grid.getAttribute('data-gps') === sig && grid.querySelector('.gp-tile')) return;
    grid.setAttribute('data-gps', sig);
    Array.prototype.slice.call(grid.querySelectorAll(':scope > .gp-tile')).forEach(function (t) { t.remove(); });
    all.forEach(function (b) { b.classList.remove('gp-off'); b.style.order = ''; });
    var byKey = {}, used = {};
    all.forEach(function (b) { var k = keyOf(b); if (k) byKey[k] = b; });
    G.forEach(function (g, idx) {
      var m = g.keys.map(function (k) { return byKey[k]; }).filter(Boolean);
      if (!m.length) return;
      m.forEach(function (b) { used[keyOf(b)] = 1; });
      if (g.solo || m.length === 1) { m[0].style.order = idx; return; }
      var tile = document.createElement('button'); tile.type = 'button'; tile.className = 'acard gp-tile'; tile.style.order = idx;
      tile.innerHTML = '<span class="aic">' + (m[0].querySelector('.aic') ? m[0].querySelector('.aic').innerHTML : '') + '</span><span></span>';
      var lab = tile.lastChild; lab.appendChild(document.createTextNode(g[lang()]));
      var n = document.createElement('i'); n.className = 'gp-n'; n.textContent = m.length; lab.appendChild(n);
      tile.onclick = function () { openGroup(g, m); };
      m.forEach(function (b) { b.classList.add('gp-off'); });
      grid.appendChild(tile);
    });
    all.forEach(function (b) { var k = keyOf(b); if (!k || !used[k]) b.style.order = 100; });   /* boutons inconnus : restent visibles, à la fin */
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  var host = document.getElementById('app') || document.body;
  new MutationObserver(function () { try { regroup(); } catch (e) { console.error('groupes', e); } }).observe(host, {childList: true, subtree: true});
  try { regroup(); } catch (e) {}
})();

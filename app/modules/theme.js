/* Bouton thème (☀ / 🌙) dans la barre du haut : sombre par défaut, choix mémorisé. */
(function () {
  'use strict';
  var KEY = 'tekya_theme', N = window.tekyaNative;
  var mode = 'dark';
  try { mode = localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch (e) {}
  var SUN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  function apply() { try { if (N && N.theme) N.theme(mode); } catch (e) {} }
  function label() { return mode === 'dark' ? 'Mode clair / الوضع الفاتح' : 'Mode sombre / الوضع الداكن'; }
  function inject() {
    var seg = document.querySelector('.topbar .seg'); if (!seg) return;
    var b = document.getElementById('themeBtn');
    if (!b) {
      b = document.createElement('button');
      b.id = 'themeBtn'; b.type = 'button'; b.className = 'topref';
      b.onclick = function () {
        mode = mode === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem(KEY, mode); } catch (e) {}
        apply(); inject();
      };
      seg.parentNode.insertBefore(b, seg);
    }
    b.innerHTML = mode === 'dark' ? SUN : MOON;      /* l'icône montre le mode vers lequel on bascule */
    b.title = b.ariaLabel = label();
  }
  apply(); inject();
  new MutationObserver(function () { if (!document.getElementById('themeBtn')) inject(); }).observe(document.body, { childList: true, subtree: true });
})();

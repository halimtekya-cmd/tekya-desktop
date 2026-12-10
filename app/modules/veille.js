/* TEKYA – écran de veille : après un moment d'inactivité, « TEKYA » rebondit sur l'écran (comme la page de démarrage bleue).
   Un clic, une touche ou un mouvement le ferme. */
(function () {
  'use strict';
  if (window.__veille) return;
  const DELAY = 15 * 60 * 1000;      /* inactivité avant la veille (15 min) */
  let timer = null, box = null, raf = 0, shownAt = 0;

  const st = document.createElement('style');
  st.textContent = `
#tkSaver{position:fixed;inset:0;z-index:200000;overflow:hidden;cursor:pointer;direction:ltr;
  background:radial-gradient(ellipse at 50% 46%,#0c2a63 0%,#06112d 62%,#030a1d 100%)}
#tkSaver .w{position:absolute;left:0;top:0;white-space:nowrap;font:800 clamp(40px,12vw,84px)/1 Arial,Helvetica,sans-serif;letter-spacing:.2em;padding-left:.2em;color:#58b8ff;
  text-shadow:0 0 6px #58b8ff,0 0 18px #2a8fe8,0 0 42px #1c6fd0,0 0 80px #1c6fd0;will-change:transform}
#tkSaver .f{position:absolute;left:0;right:0;bottom:14px;text-align:center;font:700 10px Arial,Helvetica,sans-serif;letter-spacing:.28em;color:#c9d6f0;opacity:.8}`;
  document.head.appendChild(st);

  function stop() { cancelAnimationFrame(raf); raf = 0; if (box) { box.remove(); box = null; } }
  function start() {
    if (box) return;
    box = document.createElement('div'); box.id = 'tkSaver';
    box.innerHTML = '<div class="w">TEKYA</div><div class="f">POWERED BY GHAOUI HALIM 2026</div>';
    document.body.appendChild(box);
    shownAt = Date.now();
    try { if (window.__wm && window.__wm.lock) window.__wm.lock(); } catch (e) {}   /* retour à la 1re page : mot de passe obligatoire */
    const w = box.firstChild;
    let W = box.clientWidth, H = box.clientHeight, ww = w.offsetWidth, wh = w.offsetHeight;
    let x = Math.random() * Math.max(1, W - ww), y = Math.random() * Math.max(1, H - wh);
    let vx = (Math.random() < .5 ? -1 : 1) * 1.6, vy = (Math.random() < .5 ? -1 : 1) * 1.2, hue = 0;
    const tick = () => {
      if (!box) return;
      W = box.clientWidth; H = box.clientHeight;
      x += vx; y += vy;
      let hit = false;
      if (x <= 0) { x = 0; vx = Math.abs(vx); hit = true; } else if (x + ww >= W) { x = Math.max(0, W - ww); vx = -Math.abs(vx); hit = true; }
      if (y <= 0) { y = 0; vy = Math.abs(vy); hit = true; } else if (y + wh >= H) { y = Math.max(0, H - wh); vy = -Math.abs(vy); hit = true; }
      if (hit) { hue = (hue + 35) % 70; w.style.filter = 'hue-rotate(' + (hue - 20) + 'deg)'; }
      w.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function reset(e) {
    if (box) {
      if (Date.now() - shownAt < 600) return;           /* ignore le geste qui vient d'allumer la veille */
      stop();
    }
    clearTimeout(timer);
    timer = setTimeout(start, DELAY);
  }
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'click'].forEach(ev => window.addEventListener(ev, reset, {passive: true, capture: true}));
  reset();
  window.__veille = {start, stop};
})();

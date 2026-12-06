/* TEKYA – MISE À JOUR DU GOOGLE SHEET (sens unique : programme → Sheet)
   Bouton « Mettre à jour Google Sheet » sur la page d'accueil.
   Envoie toute la base (projets + facturation) au Web App Apps Script existant (api.gs → apiPushAll, fichier Sync.gs),
   qui remplace TEKYA_DATA.json (avec copie de sécurité) et régénère les feuilles des projets modifiés. */
(function () {
  'use strict';
  if (window.__gsync) return;
  const X = window.tekyaX;
  const N = X ? X.N : null;
  const DBKEY = 'tekya_local_db_v1';
  const cfg = () => (N && N.get('gsync')) || {};
  const setCfg = o => { if (N) N.set('gsync', Object.assign(cfg(), o)); };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const when = iso => { if (!iso) return 'jamais'; const d = new Date(iso); return d.toLocaleDateString('fr-FR') + ' ' + d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}); };
  let running = false;

  const st = document.createElement('style');
  st.textContent = `
#gsBox{display:flex;flex-direction:column;gap:4px;margin:0 0 10px}
#gsBox .gsl{font-size:12px;color:#6b7673;text-align:center}
#gsBox .gsl.bad{color:#c0392b}#gsBox .gsl.ok{color:#13625d}
#gsDlg{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;direction:ltr;text-align:left}
#gsDlg .in{background:#fff;color:#1b2422;border-radius:12px;padding:18px;width:min(560px,92vw);font:14px/1.5 Arial,Helvetica,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.3)}
#gsDlg h3{margin:0 0 10px;color:#13625d;font-size:17px}
#gsDlg label{display:block;font-size:12px;color:#6b7673;margin:10px 0 3px}
#gsDlg input[type=text],#gsDlg input[type=password]{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #cfd8d5;border-radius:8px;font:inherit}
#gsDlg .row{display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}
#gsDlg button{font:inherit;font-weight:700;border-radius:8px;padding:8px 14px;cursor:pointer;border:1px solid #13625d;background:#fff;color:#13625d}
#gsDlg button.pri{background:#13625d;color:#fff}
#gsDlg .hint{font-size:12px;color:#6b7673;margin-top:8px}
#gsDlg .chk{display:flex;gap:6px;align-items:center;margin-top:12px;font-size:13px}`;
  document.head.appendChild(st);

  /* ---------- fenêtre de réglage ---------- */
  function dialog(thenSync) {
    const c = cfg(), d = document.createElement('div');
    d.id = 'gsDlg';
    d.innerHTML = `<div class="in"><h3>Mise à jour Google Sheet</h3>
      <label>Lien du Web App (se termine par /exec)</label><input type="text" id="gsUrl" value="${esc(c.url || '')}" placeholder="https://script.google.com/macros/s/.../exec">
      <label>Jeton APP_TOKEN (Paramètres du projet › Propriétés du script)</label><input type="password" id="gsTok" value="${esc(c.token || '')}">
      <label class="chk"><input type="checkbox" id="gsForce"> Régénérer TOUTES les feuilles (plus long)</label>
      <div class="hint">Sens unique : les données du programme remplacent celles du Google Sheet. Une copie de sécurité est faite dans TEKYA_BACKUPS avant chaque envoi.</div>
      <div class="row"><button type="button" data-g="x">Annuler</button><button type="button" data-g="s">Enregistrer</button><button type="button" class="pri" data-g="go">Enregistrer et mettre à jour</button></div></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-g]'); if (!b && e.target !== d) return;
      const a = b ? b.dataset.g : 'x';
      if (a === 'x') { d.remove(); return; }
      const url = d.querySelector('#gsUrl').value.trim(), token = d.querySelector('#gsTok').value.trim(), force = d.querySelector('#gsForce').checked;
      if (!/^https:\/\/script\.google\.com\/.+\/exec\/?$/.test(url)) { alert('Le lien doit commencer par https://script.google.com/ et se terminer par /exec'); return; }
      if (!token) { alert('Saisissez le jeton APP_TOKEN'); return; }
      setCfg({url, token});
      d.remove();
      if (a === 'go' || thenSync) run(force);
    });
  }

  /* ---------- envoi ---------- */
  function status(t, cls) { const l = document.getElementById('gsMsg'); if (l) { l.textContent = t; l.className = 'gsl' + (cls ? ' ' + cls : ''); } }
  function lastTxt() { const c = cfg(); return 'Dernière mise à jour : ' + when(c.last) + (c.lastInfo ? ' · ' + c.lastInfo : ''); }

  async function run(force) {
    if (running) return;
    const c = cfg();
    if (!c.url || !c.token) { dialog(true); return; }
    const NAT = window.tekyaNative;
    if (!NAT || !NAT.gsync) { alert('Fonction disponible uniquement dans l\'application Windows.'); return; }
    let db;
    try { db = JSON.parse(localStorage.getItem(DBKEY) || 'null'); } catch (e) { db = null; }
    if (!db || !Array.isArray(db.data) || !db.data.length) { alert('Aucun projet à envoyer.'); return; }
    running = true;
    const btn = document.getElementById('gsBtn'); if (btn) btn.disabled = true;
    status('Envoi en cours… (' + db.data.length + ' projets) — les feuilles modifiées sont régénérées, cela peut prendre quelques minutes.');
    try {
      const r = await NAT.gsync(c.url, c.token, {v: 1, data: db.data, fact: db.fact || []}, !!force);
      const info = r.rebuilt + ' feuille(s) régénérée(s)' + (r.remaining ? ', ' + r.remaining + ' restante(s)' : '');
      setCfg({last: new Date().toISOString(), lastInfo: info});
      if (r.errors && r.errors.length) status('Terminé avec erreurs : ' + r.errors.join(' | '), 'bad');
      else if (r.remaining) status('Données envoyées. ' + info + ' : cliquez encore une fois pour terminer.', 'bad');
      else status('✓ Google Sheet à jour (' + r.projects + ' projets, ' + info + ', ' + r.seconds + ' s)', 'ok');
    } catch (e) {
      status('Erreur : ' + String(e && e.message ? e.message : e).replace(/^Error invoking remote method 'gsync': (Error: )?/, ''), 'bad');
    } finally {
      running = false;
      const b2 = document.getElementById('gsBtn'); if (b2) b2.disabled = false;
    }
  }

  async function backup() {
    const NAT = window.tekyaNative; if (!NAT || !NAT.backupSave) { alert('Fonction disponible uniquement dans l\'application Windows.'); return; }
    const raw = localStorage.getItem(DBKEY); if (!raw) { alert('Aucune donnée à sauvegarder.'); return; }
    try {
      const d = new Date(), z = n => ('0' + n).slice(-2);
      const r = await NAT.backupSave('TEKYA ' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + z(d.getMinutes()), JSON.stringify({tekyaBackup: 1, at: d.toISOString(), db: JSON.parse(raw)}));
      status('✓ Sauvegarde : ' + r.path, 'ok');
    } catch (e) { status('Erreur sauvegarde : ' + (e && e.message || e), 'bad'); }
  }
  async function restore() {
    const NAT = window.tekyaNative; if (!NAT || !NAT.backupPick) { alert('Fonction disponible uniquement dans l\'application Windows.'); return; }
    try {
      const r = await NAT.backupPick(); if (!r) return;
      const o = JSON.parse(r.content), db = o && o.db;
      if (!db || !Array.isArray(db.data)) throw new Error('Fichier de sauvegarde invalide');
      if (!confirm('Remplacer TOUTES les données actuelles par cette sauvegarde (' + db.data.length + ' projets) ?\nUne copie des données actuelles sera d\'abord enregistrée.')) return;
      await backup();
      localStorage.setItem(DBKEY, JSON.stringify(db)); location.reload();
    } catch (e) { status('Erreur restauration : ' + (e && e.message || e), 'bad'); }
  }

  /* ---------- bouton sur la page d'accueil ---------- */
  function inject() {
    const w = window.__wm; if (!w || w.state.view !== 'home') return;
    const host = document.querySelector('#app .pgrid'); if (!host || document.getElementById('gsBox')) return;
    const box = document.createElement('div');
    box.id = 'gsBox';
    box.innerHTML = `<div style="display:flex;gap:8px"><button id="gsBtn" type="button" class="btn" style="display:flex;flex:1">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>
      ${w.state.lang === 'ar' ? 'تحديث Google Sheet' : 'Mettre à jour Google Sheet'}</button>
      <button id="gsSet" type="button" class="btn" title="Réglages" style="flex:0 0 auto">⚙</button></div>
      <div style="display:flex;gap:8px;margin-top:6px"><button id="gsBk" type="button" class="btn" style="display:flex;flex:1">${w.state.lang === 'ar' ? '💾 نسخة احتياطية' : '💾 Sauvegarde'}</button>
      <button id="gsRs" type="button" class="btn" style="display:flex;flex:1">${w.state.lang === 'ar' ? '♻ استرجاع نسخة' : '♻ Restaurer'}</button></div>
      <div id="gsMsg" class="gsl">${esc(lastTxt())}</div>`;
    host.parentNode.insertBefore(box, host);
    box.querySelector('#gsBtn').onclick = () => run(false);
    box.querySelector('#gsSet').onclick = () => dialog(false);
    box.querySelector('#gsBk').onclick = backup;
    box.querySelector('#gsRs').onclick = restore;
    if (running) { box.querySelector('#gsBtn').disabled = true; status('Envoi en cours…'); }
  }
  let sched = false;
  new MutationObserver(() => {
    if (sched) return; sched = true;
    requestAnimationFrame(() => { sched = false; try { inject(); } catch (e) {} });
  }).observe(document.getElementById('app') || document.body, {childList: true, subtree: true});
  try { inject(); } catch (e) {}

  window.__gsync = {run, dialog};
})();

/* le moteur lit localStorage : on y met la dernière copie avant tout calcul */
window.__X = { key: v => { const s = String(v == null ? '' : v).trim().toLowerCase().replace(/\.(png|jpe?g|gif|webp)$/, ''); return /^\d+$/.test(s) ? String(parseInt(s, 10)) : s; }, getLib: () => window.__lib || { images: {}, desig: {} } };

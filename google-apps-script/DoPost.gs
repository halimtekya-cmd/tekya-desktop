/**
 * À COLLER dans api.gs à la place de l'ancienne fonction doPost (le reste d'api.gs ne change pas).
 * APP_TOKEN : accès complet (programme principal). VIEW_TOKEN : lecture seule, uniquement apiPullAll.
 */
const READ_ONLY_FN = {apiPullAll: true};

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();
    const tok = props.getProperty('APP_TOKEN'), vtok = props.getProperty('VIEW_TOKEN');
    const full = !!tok && req.token === tok;
    const view = !!vtok && req.token === vtok && READ_ONLY_FN[req.fn] === true;
    if (!full && !view) throw new Error('Unauthorized');
    const f = Object.prototype.hasOwnProperty.call(API_FN, req.fn) ? API_FN[req.fn] : null;
    if (!f) throw new Error('Unknown function');
    out = {ok: true, data: f.apply(null, Array.isArray(req.args) ? req.args : [])};
  } catch (err) {
    out = {ok: false, error: String(err && err.message ? err.message : err)};
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

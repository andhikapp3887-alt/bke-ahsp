/**
 * Panggilan ke Supabase REST (PostgREST).
 * Script Properties yang wajib diisi (Project Settings > Script Properties):
 *   SUPABASE_URL         https://mnetplaotslfmnadwozm.supabase.co
 *   SUPABASE_SECRET_KEY  secret key (sb_secret_...) atau service_role key lama (eyJ...)
 * Key ini hanya ada di server Apps Script, tidak pernah dikirim ke browser.
 */
function sb_(method, path, body) {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('SUPABASE_URL');
  const key = props.getProperty('SUPABASE_SECRET_KEY');
  if (!url || !key) throw new Error('Server belum disiapkan: isi Script Properties SUPABASE_URL dan SUPABASE_SECRET_KEY.');

  const opt = {
    method: method.toLowerCase(),
    muteHttpExceptions: true,
    contentType: 'application/json',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      Prefer: 'return=representation'
    }
  };
  if (body !== undefined) opt.payload = JSON.stringify(body);

  const res = UrlFetchApp.fetch(url.replace(/\/+$/, '') + '/rest/v1/' + path, opt);
  const code = res.getResponseCode();
  const text = res.getContentText();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  if (code >= 300) {
    const msg = data && (data.message || data.hint || data.error) ? (data.message || data.hint || data.error) : ('HTTP ' + code);
    console.error('Supabase ' + method + ' ' + path.split('?')[0] + ' -> ' + code + ': ' + text);
    throw new Error(msg);
  }
  return data;
}

/** Pastikan nilai berbentuk UUID sebelum ditaruh di URL. */
function uuid_(v) {
  const s = String(v || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) throw new Error('ID tidak valid');
  return s;
}

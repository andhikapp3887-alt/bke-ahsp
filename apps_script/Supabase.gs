/**
 * Panggilan ke Supabase REST (PostgREST).
 * Script Properties yang wajib diisi (Project Settings > Script Properties):
 *   SUPABASE_URL         https://qqigkjqcoqqogaksavvd.supabase.co
 *   SUPABASE_SECRET_KEY  secret key (sb_secret_...) atau service_role key lama (eyJ...)
 * Key ini hanya ada di server Apps Script, tidak pernah dikirim ke browser.
 */
function sb_(method, path, body) {
  const props = PropertiesService.getScriptProperties();
  const url = String(props.getProperty('SUPABASE_URL') || '').replace(/\s+/g, '');
  const key = String(props.getProperty('SUPABASE_SECRET_KEY') || '').replace(/\s+/g, '').replace(/^["']|["']$/g, '');
  if (!url || !key) throw new Error('Server belum disiapkan: isi Script Properties SUPABASE_URL dan SUPABASE_SECRET_KEY.');
  if (/^sb_publishable_/.test(key)) throw new Error('SUPABASE_SECRET_KEY berisi publishable key. Pakai secret key (sb_secret_...).');

  const headers = { apikey: key, Prefer: 'return=representation' };
  // Key lama (JWT eyJ...) juga dikirim di Authorization; key baru sb_secret_ cukup di header apikey.
  if (/^eyJ/.test(key)) headers.Authorization = 'Bearer ' + key;

  const opt = {
    method: method.toLowerCase(),
    muteHttpExceptions: true,
    contentType: 'application/json',
    headers: headers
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

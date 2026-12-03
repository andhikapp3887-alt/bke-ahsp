/**
 * Kalkulator AHSP BKE — backend Apps Script.
 * Browser memanggil login() dan api() lewat google.script.run.
 * Data disimpan di Supabase (lihat Supabase.gs).
 */

const SESI_DETIK = 6 * 60 * 60;      // sesi login 6 jam
const BATAS_GAGAL = 5;               // salah password 5x ...
const KUNCI_DETIK = 10 * 60;         // ... dikunci 10 menit

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Kalkulator AHSP BKE')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ---------------- login & sesi ---------------- */

function login(email, password) {
  email = String(email || '').trim().toLowerCase();
  if (!email || !password) throw new Error('Email dan password wajib diisi.');
  const cache = CacheService.getScriptCache();
  const kunciGagal = 'gagal_' + email;
  const gagal = Number(cache.get(kunciGagal) || 0);
  if (gagal >= BATAS_GAGAL) throw new Error('Terlalu banyak percobaan. Coba lagi 10 menit lagi.');

  const hasil = sb_('POST', 'rpc/ahsp_login', { p_email: email, p_password: String(password) });
  if (!hasil || !hasil.length) {
    cache.put(kunciGagal, String(gagal + 1), KUNCI_DETIK);
    throw new Error('Email atau password salah.');
  }
  cache.remove(kunciGagal);
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  const user = { email: hasil[0].email, nama: hasil[0].nama || hasil[0].email };
  cache.put('sesi_' + token, JSON.stringify(user), SESI_DETIK);
  return { token: token, email: user.email, nama: user.nama };
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove('sesi_' + token);
  return true;
}

function sesi_(token) {
  const isi = token ? CacheService.getScriptCache().get('sesi_' + token) : null;
  if (!isi) throw new Error('SESI_HABIS');
  return JSON.parse(isi);
}

/* ---------------- API data ---------------- */

const KOLOM_HARGA = ['kode', 'nama', 'kategori', 'satuan', 'harga', 'sumber', 'tgl_harga', 'aktif'];

const AKSI = {
  saya: (d, u) => u,

  listAnalisa: () => sb_('GET', 'ahsp_hitung?select=*&order=kode'),

  listHarga: () => sb_('GET', 'ahsp_harga_dasar?select=*&order=kode'),

  getAnalisa: (d) => {
    const id = uuid_(d.id);
    const a = sb_('GET', 'ahsp_analisa?select=*&id=eq.' + id);
    if (!a.length) throw new Error('Analisa tidak ditemukan');
    const k = sb_('GET', 'ahsp_komponen_detail?select=*&analisa_id=eq.' + id + '&order=urut');
    return { a: a[0], k: k };
  },

  simpanAnalisa: (d, u) => {
    const p = {
      id: d.id ? uuid_(d.id) : null,
      kode: String(d.kode || '').trim(),
      nama_pekerjaan: String(d.nama_pekerjaan || '').trim(),
      satuan: String(d.satuan || '').trim(),
      kelompok: d.kelompok || null,
      overhead_persen: Number(d.overhead_persen),
      sumber: d.sumber || null,
      keterangan: d.keterangan || null,
      aktif: d.aktif !== false,
      komponen: (d.komponen || []).map(k => ({ harga_dasar_id: uuid_(k.harga_dasar_id), koefisien: Number(k.koefisien) }))
    };
    if (!p.kode || !p.nama_pekerjaan || !p.satuan) throw new Error('Kode, nama pekerjaan, dan satuan wajib diisi.');
    if (!(p.overhead_persen >= 0 && p.overhead_persen <= 15)) throw new Error('Overhead + profit harus 0 sampai 15%.');
    if (p.komponen.some(k => !(k.koefisien > 0))) throw new Error('Koefisien harus lebih dari 0.');
    return sb_('POST', 'rpc/ahsp_simpan_analisa', { p: p, p_email: u.email });
  },

  salinAnalisa: (d, u) => sb_('POST', 'rpc/ahsp_salin_analisa', { p_id: uuid_(d.id), p_email: u.email }),

  hapusAnalisa: (d) => { sb_('DELETE', 'ahsp_analisa?id=eq.' + uuid_(d.id)); return true; },

  simpanHarga: (d, u) => {
    const isi = {};
    KOLOM_HARGA.forEach(k => { if (d[k] !== undefined) isi[k] = d[k]; });
    isi.harga = Number(isi.harga);
    if (!isi.kode || !isi.nama || !isi.satuan) throw new Error('Kode, nama, dan satuan wajib diisi.');
    if (['upah', 'bahan', 'alat'].indexOf(isi.kategori) < 0) throw new Error('Kategori harus upah, bahan, atau alat.');
    if (!(isi.harga >= 0)) throw new Error('Harga harus angka 0 atau lebih.');
    if (d.id) {
      isi.diubah_oleh = u.email;
      sb_('PATCH', 'ahsp_harga_dasar?id=eq.' + uuid_(d.id), isi);
    } else {
      isi.dibuat_oleh = u.email;
      sb_('POST', 'ahsp_harga_dasar', isi);
    }
    return true;
  },

  hapusHarga: (d) => { sb_('DELETE', 'ahsp_harga_dasar?id=eq.' + uuid_(d.id)); return true; }
};

function api(token, aksi, data) {
  const user = sesi_(token);
  if (!Object.prototype.hasOwnProperty.call(AKSI, aksi)) throw new Error('Aksi tidak dikenal: ' + aksi);
  return AKSI[aksi](data || {}, user);
}

/** Jalankan dari editor untuk mengecek koneksi ke Supabase (tidak mengubah data). */
function cekKoneksi() {
  const p = PropertiesService.getScriptProperties();
  const key = String(p.getProperty('SUPABASE_SECRET_KEY') || '').trim();
  console.log('URL: ' + p.getProperty('SUPABASE_URL') + ' | key: ' + key.slice(0, 11) + '… (' + key.length + ' karakter)');
  const r = sb_('GET', 'ahsp_hitung?select=kode&limit=1');
  console.log('Koneksi OK. Contoh data: ' + JSON.stringify(r));
}

/**
 * Impor AHSP dari Google Sheet Database_AHSP_2026 ke Supabase.
 * Jalankan dari editor Apps Script:
 *   1. cekImporAhsp()       -> hanya membaca & melaporkan (tidak menulis apa pun)
 *   2. imporAhspDariSheet() -> menulis ke Supabase dalam 1 transaksi (aman diulang;
 *                              data dengan kode sama diperbarui, komponen analisa diganti)
 */

const AHSP_SHEET_ID = '126k6nDJDHIJQdPoBF27KZNeSNrp2ku5qo1lfxehQn0E';

function bacaSheetAhsp_() {
  const ss = SpreadsheetApp.openById(AHSP_SHEET_ID);
  const ambil = (nama, kolom, kolomAngka) => {
    const sh = ss.getSheetByName(nama);
    if (!sh) throw new Error('Tab ' + nama + ' tidak ditemukan');
    const n = sh.getLastRow() - 1;
    if (n < 1) return [];
    const rng = sh.getRange(2, 1, n, kolom);
    const tampil = rng.getDisplayValues();
    const nilai = rng.getValues();
    // kolom kode/teks pakai nilai tampilan; kolom angka pakai nilai asli (desimal utuh)
    return tampil.map((r, i) => r.map((v, j) => kolomAngka.indexOf(j) >= 0 ? nilai[i][j] : v));
  };
  return {
    hs: ambil('HS', 6, [5]),
    hsp: ambil('HSP', 9, [5, 6, 7, 8]),
    koef: ambil('KOEFISIEN', 9, [5, 7, 8])
  };
}

function laporImpor_(h) {
  const L = h.laporan;
  console.log('Akan diimpor: ' + JSON.stringify(h.ringkas));
  console.log('Harga dasar tanpa harga (diisi 0, nonaktif): ' + L.harga_tanpa_nilai.length);
  if (L.kode_hs_kembar.length) console.log('Kode HS kembar (dipakai yang pertama): ' + L.kode_hs_kembar.join(', '));
  if (L.komponen_dilewati.length) console.log('Komponen dilewati (' + L.komponen_dilewati.length + '): ' + L.komponen_dilewati.join(' | '));
  const g = Object.keys(L.grup_tanpa_hsp);
  if (g.length) console.log('Grup KOEFISIEN tanpa baris HSP, dilewati (' + g.length + '): ' + g.join(', '));
  if (L.hsp_tanpa_komponen.length) console.log('HSP tanpa komponen: ' + L.hsp_tanpa_komponen.join(', '));
  console.log(L.total_beda.length ? 'Total beda dengan kolom harga HSP (' + L.total_beda.length + '): ' + L.total_beda.join(' | ')
                                  : 'Semua total sama dengan kolom harga HSP.');
}

function cekImporAhsp() {
  const d = bacaSheetAhsp_();
  laporImpor_(bangunPayloadImpor_(d.hs, d.hsp, d.koef));
}

function imporAhspDariSheet() {
  const d = bacaSheetAhsp_();
  const h = bangunPayloadImpor_(d.hs, d.hsp, d.koef);
  laporImpor_(h);
  const oleh = 'impor ' + IMPOR_SUMBER;
  const hasil = sb_('POST', 'rpc/ahsp_impor', { p: h.payload, p_email: oleh });
  console.log('Selesai. Ditulis ke Supabase: ' + JSON.stringify(hasil));
}

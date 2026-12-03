/**
 * Logika impor sheet Database_AHSP_2026 -> payload ahsp_impor (tanpa akses Google/Supabase,
 * supaya bisa diuji terpisah).
 *
 * Tab sumber:
 *   HS        : ID_HS | KATEGORI | SUB KATEGORI | URAIAN | SATUAN | HARGA SATUAN     -> ahsp_harga_dasar
 *   HSP       : id_hsp | kategori | sub_kategori | uraian_pekerjaan | satuan | harga  -> ahsp_analisa
 *   KOEFISIEN : id_koef | REF HSP | KATEGORI | SUB | URAIAN(=ID_HS) | KOEFISIEN       -> ahsp_komponen
 *
 * Sheets mengubah kode berpola d.m.y menjadi tanggal: "1.6.2" tampil "1.6.2002",
 * "2.7.3" tersimpan sebagai angka seri 37804. normKode_ mengembalikannya.
 */

const IMPOR_SUMBER = 'DB_AHSP_2026';

function normKode_(s) {
  s = String(s == null ? '' : s).trim();
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.((?:19|20)\d\d)$/);
  if (m) return Number(m[1]) + '.' + Number(m[2]) + '.' + (Number(m[3]) % 100);
  if (/^\d{5}$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000);
    return d.getUTCDate() + '.' + (d.getUTCMonth() + 1) + '.' + (d.getUTCFullYear() % 100);
  }
  return s;
}

/** Angka dari sel: number apa adanya; teks "1.234,5" -> 1234.5; kosong/#N/A -> null. */
function angkaSel_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const s = String(v == null ? '' : v).trim();
  if (!s || s.charAt(0) === '#') return null;
  const n = Number(s.replace(/\s/g, '').replace(/\./g, '').replace(',', '.'));
  return isFinite(n) ? n : null;
}

function kategoriApp_(k) {
  k = String(k || '').trim().toUpperCase();
  if (k === 'TENAGA KERJA' || k === 'TENAGA') return 'upah';
  if (k === 'PERALATAN') return 'alat';
  return 'bahan';
}

/**
 * hs, hsp, koef: array baris (tanpa judul). Kolom kode/teks memakai nilai tampilan,
 * kolom angka boleh number atau teks berformat Indonesia.
 * Mengembalikan { payload, laporan }.
 */
function bangunPayloadImpor_(hs, hsp, koef) {
  const lap = { harga_tanpa_nilai: [], kode_hs_kembar: [], komponen_dilewati: [], grup_tanpa_hsp: {}, total_beda: [], hsp_tanpa_komponen: [] };

  // ---- harga dasar
  const harga = [], hargaMap = {}, kodeUpper = {};
  hs.forEach(r => {
    const kode = String(r[0] || '').trim();
    if (!kode) return;
    const up = kode.toUpperCase();
    if (kodeUpper[up]) { lap.kode_hs_kembar.push(kode); return; }
    kodeUpper[up] = true;
    const kat = String(r[1] || '').trim();
    const nilai = angkaSel_(r[5]);
    const app = kategoriApp_(kat);
    const katAsli = kat.toUpperCase();
    const ket = (['TENAGA KERJA', 'MATERIAL', 'PERALATAN'].indexOf(katAsli) < 0 && kat) ? ' · ' + kat : '';
    if (nilai === null) lap.harga_tanpa_nilai.push(kode);
    const h = {
      kode: kode,
      nama: String(r[3] || r[2] || kode).trim(),
      kategori: app,
      satuan: String(r[4] || '').trim() || '-',
      harga: nilai === null ? 0 : nilai,
      sumber: IMPOR_SUMBER + ket + (nilai === null ? ' · harga kosong' : ''),
      aktif: nilai !== null
    };
    harga.push(h); hargaMap[kode] = h;
  });

  // ---- analisa
  const analisa = [], analisaMap = {};
  hsp.forEach(r => {
    const kode = normKode_(r[0]);
    if (!kode || !String(r[3] || '').trim()) return;
    if (analisaMap[kode]) return;
    const a = {
      kode: kode,
      nama_pekerjaan: String(r[3]).trim(),
      satuan: String(r[4] || '').trim() || '-',
      kelompok: String(r[2] || '').trim() || String(r[1] || '').trim(),
      keterangan: String(r[1] || '').trim(),
      overhead_persen: 0,
      sumber: IMPOR_SUMBER,
      _harga_sheet: angkaSel_(r[5])
    };
    analisa.push(a); analisaMap[kode] = a;
  });

  // ---- komponen
  const komponen = [], total = {};
  koef.forEach((r, i) => {
    const ref = normKode_(r[1]);
    const kodeHs = String(r[4] || '').trim();
    const k = angkaSel_(r[5]);
    if (!ref && !kodeHs) return;
    if (!analisaMap[ref]) { lap.grup_tanpa_hsp[ref || '(kosong)'] = (lap.grup_tanpa_hsp[ref || '(kosong)'] || 0) + 1; return; }
    if (!hargaMap[kodeHs]) { lap.komponen_dilewati.push(ref + ' / ' + (kodeHs || '(kosong)') + ': kode tidak ada di HS'); return; }
    if (!(k > 0)) { lap.komponen_dilewati.push(ref + ' / ' + kodeHs + ': koefisien kosong/0'); return; }
    komponen.push({ analisa: ref, harga: kodeHs, koefisien: k, urut: i + 1 });
    total[ref] = (total[ref] || 0) + k * hargaMap[kodeHs].harga;
  });

  analisa.forEach(a => {
    const t = total[a.kode] || 0;
    if (!(a.kode in total)) lap.hsp_tanpa_komponen.push(a.kode);
    if (a._harga_sheet === null) lap.total_beda.push(a.kode + ': sheet kosong/#N/A, hitungan ' + Math.round(t));
    else if (Math.abs(a._harga_sheet - t) > 1) lap.total_beda.push(a.kode + ': sheet ' + a._harga_sheet + ', hitungan ' + Math.round(t * 100) / 100);
    delete a._harga_sheet;
  });

  return {
    payload: { harga: harga, analisa: analisa, komponen: komponen },
    laporan: lap,
    ringkas: { harga_dasar: harga.length, analisa: analisa.length, komponen: komponen.length }
  };
}

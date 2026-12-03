-- =====================================================================
-- KALKULATOR AHSP BKE — CONTOH DATA (boleh dilewati)
-- Semua harga dan koefisien di bawah ini hanya CONTOH untuk mencoba
-- aplikasi, BUKAN angka resmi. Ganti dengan AHSP / harga BKE.
-- Jalankan setelah 01_skema_ahsp.sql. Aman dijalankan ulang.
-- Hapus contoh:  delete from public.ahsp_analisa where kode like 'CTH.%';
--                delete from public.ahsp_harga_dasar where sumber = 'CONTOH';
-- =====================================================================

insert into public.ahsp_harga_dasar (kode, nama, kategori, satuan, harga, sumber, tgl_harga, dibuat_oleh) values
  ('L.01', 'Pekerja',                 'upah',  'OH',    120000, 'CONTOH', '2026-12-01', 'contoh'),
  ('L.02', 'Tukang',                  'upah',  'OH',    150000, 'CONTOH', '2026-12-01', 'contoh'),
  ('L.03', 'Kepala tukang',           'upah',  'OH',    165000, 'CONTOH', '2026-12-01', 'contoh'),
  ('L.04', 'Mandor',                  'upah',  'OH',    180000, 'CONTOH', '2026-12-01', 'contoh'),
  ('B.01', 'Atap spandek 0,45 mm',    'bahan', 'm2',     85000, 'CONTOH', '2026-12-01', 'contoh'),
  ('B.02', 'Sekrup roofing',          'bahan', 'buah',     800, 'CONTOH', '2026-12-01', 'contoh'),
  ('B.03', 'Semen portland',          'bahan', 'kg',      1500, 'CONTOH', '2026-12-01', 'contoh'),
  ('B.04', 'Pasir beton',             'bahan', 'm3',    280000, 'CONTOH', '2026-12-01', 'contoh'),
  ('B.05', 'Kerikil / split 1-2',     'bahan', 'm3',    320000, 'CONTOH', '2026-12-01', 'contoh'),
  ('B.06', 'Air kerja',               'bahan', 'liter',     50, 'CONTOH', '2026-12-01', 'contoh'),
  ('A.01', 'Molen / concrete mixer',  'alat',  'jam',    45000, 'CONTOH', '2026-12-01', 'contoh')
on conflict (kode) do nothing;

insert into public.ahsp_analisa (kode, nama_pekerjaan, satuan, kelompok, overhead_persen, sumber, dibuat_oleh) values
  ('CTH.01', 'Bongkar atap lama',                    'm2', 'Atap',  10, 'CONTOH', 'contoh'),
  ('CTH.02', 'Pasang atap spandek 0,45 mm',          'm2', 'Atap',  10, 'CONTOH', 'contoh'),
  ('CTH.03', 'Beton mutu rendah, aduk dengan molen', 'm3', 'Beton', 10, 'CONTOH', 'contoh')
on conflict (kode) do nothing;

insert into public.ahsp_komponen (analisa_id, harga_dasar_id, koefisien, urut, dibuat_oleh)
select a.id, h.id, v.koef, v.urut, 'contoh'
from (values
  ('CTH.01', 'L.01', 0.100, 1), ('CTH.01', 'L.04', 0.010, 2),
  ('CTH.02', 'L.01', 0.080, 1), ('CTH.02', 'L.02', 0.080, 2), ('CTH.02', 'L.03', 0.008, 3), ('CTH.02', 'L.04', 0.004, 4),
  ('CTH.02', 'B.01', 1.100, 5), ('CTH.02', 'B.02', 6.000, 6),
  ('CTH.03', 'L.01', 1.650, 1), ('CTH.03', 'L.02', 0.275, 2), ('CTH.03', 'L.03', 0.028, 3), ('CTH.03', 'L.04', 0.083, 4),
  ('CTH.03', 'B.03', 326.000, 5), ('CTH.03', 'B.04', 0.540, 6), ('CTH.03', 'B.05', 0.760, 7), ('CTH.03', 'B.06', 215.000, 8),
  ('CTH.03', 'A.01', 0.250, 9)
) as v(kode_analisa, kode_harga, koef, urut)
join public.ahsp_analisa a     on a.kode = v.kode_analisa
join public.ahsp_harga_dasar h on h.kode = v.kode_harga
on conflict (analisa_id, harga_dasar_id) do nothing;

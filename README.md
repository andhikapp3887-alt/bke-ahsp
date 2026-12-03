# Kalkulator AHSP BKE

Aplikasi web (mobile-friendly) untuk menyusun Analisa Harga Satuan Pekerjaan (AHSP) dan menghitung biaya dari volume.

```
HP / laptop ──> GitHub Pages (bingkai) ──> Apps Script web app (tampilan + backend) ──> Supabase (database)
```

- **Apps Script** menampilkan halaman dan menjadi backend. Hanya Apps Script yang memegang key Supabase.
- **Supabase** project BKE-WebApp (`qqigkjqcoqqogaksavvd`) menyimpan data. Tabel tertutup untuk akses publik.
- **GitHub Pages** hanya membingkai web app supaya alamatnya pendek, dan repo menyimpan salinan kode.

## Isi folder

| Path | Fungsi |
|---|---|
| `01_skema_ahsp.sql` | Tabel `ahsp_pengguna`, `ahsp_harga_dasar`, `ahsp_analisa`, `ahsp_komponen`, view hitungan, fungsi login/simpan/salin, dan hak akses |
| `02_contoh_data.sql` | Contoh 11 harga dasar dan 3 analisa (kode `CTH.*`). Angkanya contoh, bukan AHSP resmi |
| `apps_script/` | Kode Apps Script (`Code.gs`, `Supabase.gs`, `Index.html`, `appsscript.json`). Project: `AHSP_APP_BKE`, scriptId `1thJ14RiSnXsFQIjgyVZbBMAnOs4JlBgbeAxOnZRNee_uPH2T1fJ6BxV_` |
| `index.html` | Halaman bingkai untuk GitHub Pages (membuka web app Apps Script) |

Web app (deployment `AHSP v1`):
https://script.google.com/macros/s/AKfycbymefKArXwgZlVj-zmMLuke2AfjlnOoKkhN1UlJogJUYBTXiivjYFQLRY-JDW2Pt-AF/exec

## Pemasangan

### A. Supabase
1. Project: https://supabase.com/dashboard/project/qqigkjqcoqqogaksavvd (organisasi BKE, dibuat 03-12-2026; klik **Restore** bila dijeda karena lama tidak dipakai).
2. Skema `01_skema_ahsp.sql` **sudah dijalankan** di project ini (migration `ahsp_skema`). Jalankan ulang hanya bila skema berubah. (Opsional: `02_contoh_data.sql`.)
3. Tambah pengguna (ulangi per orang, email huruf kecil):
   ```sql
   insert into public.ahsp_pengguna (email, nama, password_hash)
   values ('nama@bke.co.id', 'Nama', extensions.crypt('PASSWORD_AWAL', extensions.gen_salt('bf')))
   on conflict (email) do update set password_hash = excluded.password_hash, aktif = true;
   ```
   Password disimpan sebagai hash bcrypt. Cabut akses: `update public.ahsp_pengguna set aktif = false where email = '…';`
4. **Project Settings › API Keys**: salin **secret key** (`sb_secret_…`), atau `service_role` key bila memakai key lama. Jangan bagikan key ini.

### B. Apps Script
1. Buka https://script.google.com/d/1thJ14RiSnXsFQIjgyVZbBMAnOs4JlBgbeAxOnZRNee_uPH2T1fJ6BxV_/edit
2. **Project Settings › Script Properties**, tambahkan:
   - `SUPABASE_URL` = `https://qqigkjqcoqqogaksavvd.supabase.co`
   - `SUPABASE_SECRET_KEY` = key dari langkah A.4
3. Di editor, pilih fungsi `cekKoneksi` › **Run** › setujui izin (akun office@bke.co.id). Langkah ini juga memberi izin web app; sebelum ini URL web app menjawab 403.
4. Buka URL web app di atas, masuk dengan akun dari langkah A.3.

Mengubah kode: edit file di `apps_script/`, lalu dari folder itu jalankan `clasp push --force` dan
`clasp create-deployment -i AKfycbymefKArXwgZlVj-zmMLuke2AfjlnOoKkhN1UlJogJUYBTXiivjYFQLRY-JDW2Pt-AF` (URL tetap sama).

### C. GitHub
Repo: https://github.com/andhikapp3887-alt/bke-ahsp (publik; tidak berisi key apa pun).
Alamat aplikasi: https://andhikapp3887-alt.github.io/bke-ahsp/ (GitHub Pages dari branch `main`, folder `/`).
Bila URL web app berubah, ganti `appUrl` di `index.html`.

### D. Impor dari sheet Database_AHSP_2026
Sumber: `DATABASE/DB_AHSP/Database_AHSP_2026` (`126k6nDJDHIJQdPoBF27KZNeSNrp2ku5qo1lfxehQn0E`), tab HS → harga dasar, HSP → analisa, KOEFISIEN → komponen.
Di editor Apps Script jalankan `cekImporAhsp` (hanya laporan), lalu `imporAhspDariSheet` (menulis lewat fungsi `ahsp_impor`, 1 transaksi, aman diulang).
- Kode yang diubah Sheets menjadi tanggal dipulihkan (`1.6.2002` → `1.6.2`, `37804` → `2.7.3`).
- Overhead hasil impor 0%, sama dengan sheet. Harga kosong di HS → 0 dan nonaktif. Kategori HS selain tenaga/material/peralatan dimasukkan sebagai bahan.
- Grup KOEFISIEN yang tidak punya baris di HSP dilewati (dilaporkan di log).

## Cara pakai

- **Harga Dasar**: upah, bahan, alat beserta harganya. Mengubah harga langsung mengubah harga satuan semua analisa yang memakainya.
- **Analisa**: 1 analisa = 1 pekerjaan per satuan. Komponen = koefisien × harga dasar; harga satuan = (A upah + B bahan + C alat) × (1 + overhead), overhead 0–15%. **Salin analisa** membuat salinan nonaktif.
- **Kalkulator**: pilih analisa aktif + volume → jumlah, PPN, total; bisa diunduh CSV. Daftar kalkulator disimpan di browser itu saja.

Angka boleh ditulis `0,1` atau `0.1`; harga boleh `150.000`. Di HP menu ada di bawah dan tabel tampil sebagai kartu.

## Keamanan

- Login email + password dicek di Supabase (bcrypt). Sesi berlaku 6 jam. Salah password 5 kali → dikunci 10 menit.
- Browser tidak pernah menerima key Supabase. Semua tabel tertutup untuk `anon`/`authenticated`; hanya `service_role` (Apps Script) yang bisa membaca/menulis.
- Kolom `dibuat_oleh`/`diubah_oleh` diisi backend dari akun yang login; `waktu_dibuat`/`waktu_diubah` diisi database.
- Semua pengguna aktif bisa menambah, mengubah, dan menghapus. Belum ada pembagian role.
- Belum terhubung ke tahap RAB (`Rab_Boq`) di template PR.

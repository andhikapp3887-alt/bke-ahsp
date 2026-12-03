-- =====================================================================
-- KALKULATOR AHSP BKE — skema Supabase
-- Project: BKE-WebApp (qqigkjqcoqqogaksavvd)
-- Jalankan di Supabase Dashboard > SQL Editor. Aman dijalankan ulang.
-- Semua objek diberi awalan ahsp_ supaya tidak bentrok dengan tabel PO.
--
-- Arsitektur: browser -> Apps Script (backend) -> Supabase REST dengan
-- secret/service_role key. Browser TIDAK pernah memegang key Supabase.
-- Karena itu semua tabel ditutup untuk anon & authenticated (RLS aktif,
-- tanpa policy); hanya service_role (Apps Script) yang bisa mengakses.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- 0. Pengguna aplikasi (login email + password) ---------------------------
create table if not exists public.ahsp_pengguna (
  email          text primary key check (email = lower(email)),
  nama           text,
  password_hash  text not null,
  aktif          boolean not null default true,
  waktu_dibuat   timestamptz not null default now()
);

-- 1. Harga dasar: upah, bahan, alat --------------------------------------
create table if not exists public.ahsp_harga_dasar (
  id            uuid primary key default gen_random_uuid(),
  kode          text not null unique,
  nama          text not null,
  kategori      text not null check (kategori in ('upah', 'bahan', 'alat')),
  satuan        text not null,
  harga         numeric(18,2) not null default 0 check (harga >= 0),
  sumber        text,
  tgl_harga     date,
  aktif         boolean not null default true,
  dibuat_oleh   text,
  waktu_dibuat  timestamptz not null default now(),
  diubah_oleh   text,
  waktu_diubah  timestamptz
);

-- 2. Analisa (1 baris = 1 jenis pekerjaan per satuan) --------------------
create table if not exists public.ahsp_analisa (
  id              uuid primary key default gen_random_uuid(),
  kode            text not null unique,
  nama_pekerjaan  text not null,
  satuan          text not null,
  kelompok        text,
  overhead_persen numeric(5,2) not null default 10
                  check (overhead_persen >= 0 and overhead_persen <= 15),
  sumber          text,
  keterangan      text,
  aktif           boolean not null default true,
  dibuat_oleh     text,
  waktu_dibuat    timestamptz not null default now(),
  diubah_oleh     text,
  waktu_diubah    timestamptz
);

-- 3. Komponen analisa: koefisien x harga dasar ----------------------------
create table if not exists public.ahsp_komponen (
  id              uuid primary key default gen_random_uuid(),
  analisa_id      uuid not null references public.ahsp_analisa(id) on delete cascade,
  harga_dasar_id  uuid not null references public.ahsp_harga_dasar(id) on delete restrict,
  koefisien       numeric(14,5) not null check (koefisien > 0),
  urut            integer not null default 0,
  dibuat_oleh     text,
  waktu_dibuat    timestamptz not null default now(),
  diubah_oleh     text,
  waktu_diubah    timestamptz,
  unique (analisa_id, harga_dasar_id)
);
create index if not exists ahsp_komponen_analisa_idx on public.ahsp_komponen (analisa_id);
create index if not exists ahsp_komponen_harga_idx   on public.ahsp_komponen (harga_dasar_id);

-- Kode tidak boleh kembar walau beda huruf besar/kecil (cth.01 = CTH.01)
create unique index if not exists ahsp_harga_dasar_kode_ci on public.ahsp_harga_dasar (upper(kode));
create unique index if not exists ahsp_analisa_kode_ci     on public.ahsp_analisa (upper(kode));

-- 4. Kolom audit: waktu diisi server, pembuat tidak bisa diubah ------------
create or replace function public.ahsp_audit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.waktu_dibuat := now();
    new.diubah_oleh  := null;
    new.waktu_diubah := null;
  else
    new.dibuat_oleh  := old.dibuat_oleh;
    new.waktu_dibuat := old.waktu_dibuat;
    new.waktu_diubah := now();
  end if;
  return new;
end $$;

drop trigger if exists ahsp_harga_dasar_audit on public.ahsp_harga_dasar;
create trigger ahsp_harga_dasar_audit before insert or update on public.ahsp_harga_dasar
  for each row execute function public.ahsp_audit();
drop trigger if exists ahsp_analisa_audit on public.ahsp_analisa;
create trigger ahsp_analisa_audit before insert or update on public.ahsp_analisa
  for each row execute function public.ahsp_audit();
drop trigger if exists ahsp_komponen_audit on public.ahsp_komponen;
create trigger ahsp_komponen_audit before insert or update on public.ahsp_komponen
  for each row execute function public.ahsp_audit();

-- 5. View hitungan (selalu memakai harga dasar terbaru) ---------------------
create or replace view public.ahsp_komponen_detail with (security_invoker = true) as
select k.id, k.analisa_id, k.harga_dasar_id, k.koefisien, k.urut,
       h.kode, h.nama, h.kategori, h.satuan, h.harga,
       round(k.koefisien * h.harga, 2) as jumlah
from public.ahsp_komponen k
join public.ahsp_harga_dasar h on h.id = k.harga_dasar_id;

create or replace view public.ahsp_hitung with (security_invoker = true) as
select a.id, a.kode, a.nama_pekerjaan, a.satuan, a.kelompok, a.overhead_persen,
       a.sumber, a.aktif,
       count(k.id)                                                                 as jumlah_komponen,
       coalesce(sum(k.koefisien * h.harga) filter (where h.kategori = 'upah'),  0) as jumlah_upah,
       coalesce(sum(k.koefisien * h.harga) filter (where h.kategori = 'bahan'), 0) as jumlah_bahan,
       coalesce(sum(k.koefisien * h.harga) filter (where h.kategori = 'alat'),  0) as jumlah_alat,
       coalesce(sum(k.koefisien * h.harga), 0)                                      as jumlah_dasar,
       round(coalesce(sum(k.koefisien * h.harga), 0) * a.overhead_persen / 100, 2)       as overhead,
       round(coalesce(sum(k.koefisien * h.harga), 0) * (1 + a.overhead_persen / 100), 2) as harga_satuan,
       a.keterangan
from public.ahsp_analisa a
left join public.ahsp_komponen k on k.analisa_id = a.id
left join public.ahsp_harga_dasar h on h.id = k.harga_dasar_id
group by a.id;

-- 6. Fungsi yang dipanggil Apps Script (POST /rest/v1/rpc/...) -------------

-- Cek login. Mengembalikan nama bila email & password cocok dan aktif.
create or replace function public.ahsp_login(p_email text, p_password text)
returns table (email text, nama text)
language sql stable set search_path = '' as $$
  select p.email, p.nama
  from public.ahsp_pengguna p
  where p.email = lower(trim(p_email))
    and p.aktif
    and p.password_hash = extensions.crypt(p_password, p.password_hash);
$$;

-- Simpan analisa + semua komponennya dalam 1 transaksi.
-- p = {id?, kode, nama_pekerjaan, satuan, kelompok, overhead_persen, sumber,
--      keterangan, aktif, komponen: [{harga_dasar_id, koefisien}, ...]}
create or replace function public.ahsp_simpan_analisa(p jsonb, p_email text)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_id   uuid := nullif(p ->> 'id', '')::uuid;
  v_komp jsonb := coalesce(p -> 'komponen', '[]'::jsonb);
  r      jsonb;
  i      integer := 0;
begin
  if v_id is null then
    insert into public.ahsp_analisa (kode, nama_pekerjaan, satuan, kelompok, overhead_persen,
                                     sumber, keterangan, aktif, dibuat_oleh)
    values (trim(p ->> 'kode'), trim(p ->> 'nama_pekerjaan'), trim(p ->> 'satuan'),
            nullif(trim(p ->> 'kelompok'), ''), coalesce((p ->> 'overhead_persen')::numeric, 10),
            nullif(trim(p ->> 'sumber'), ''), nullif(trim(p ->> 'keterangan'), ''),
            coalesce((p ->> 'aktif')::boolean, true), p_email)
    returning id into v_id;
  else
    update public.ahsp_analisa set
      kode = trim(p ->> 'kode'), nama_pekerjaan = trim(p ->> 'nama_pekerjaan'),
      satuan = trim(p ->> 'satuan'), kelompok = nullif(trim(p ->> 'kelompok'), ''),
      overhead_persen = coalesce((p ->> 'overhead_persen')::numeric, 10),
      sumber = nullif(trim(p ->> 'sumber'), ''), keterangan = nullif(trim(p ->> 'keterangan'), ''),
      aktif = coalesce((p ->> 'aktif')::boolean, true), diubah_oleh = p_email
    where id = v_id;
    if not found then raise exception 'Analisa tidak ditemukan'; end if;
  end if;

  delete from public.ahsp_komponen k
  where k.analisa_id = v_id
    and k.harga_dasar_id not in (
      select (x ->> 'harga_dasar_id')::uuid from jsonb_array_elements(v_komp) x);

  for r in select * from jsonb_array_elements(v_komp) loop
    i := i + 1;
    insert into public.ahsp_komponen (analisa_id, harga_dasar_id, koefisien, urut, dibuat_oleh)
    values (v_id, (r ->> 'harga_dasar_id')::uuid, (r ->> 'koefisien')::numeric, i, p_email)
    on conflict (analisa_id, harga_dasar_id) do update
      set koefisien = excluded.koefisien, urut = excluded.urut, diubah_oleh = p_email;
  end loop;

  return v_id;
end $$;

-- Salin analisa (beserta komponen) sebagai analisa nonaktif dengan kode baru.
create or replace function public.ahsp_salin_analisa(p_id uuid, p_email text)
returns uuid language plpgsql set search_path = '' as $$
declare
  a      public.ahsp_analisa%rowtype;
  v_kode text;
  n      integer := 1;
  v_id   uuid;
begin
  select * into a from public.ahsp_analisa where id = p_id;
  if not found then raise exception 'Analisa tidak ditemukan'; end if;
  v_kode := a.kode || '-SALIN';
  while exists (select 1 from public.ahsp_analisa where upper(kode) = upper(v_kode)) loop
    n := n + 1;
    v_kode := a.kode || '-SALIN' || n;
  end loop;
  insert into public.ahsp_analisa (kode, nama_pekerjaan, satuan, kelompok, overhead_persen,
                                   sumber, keterangan, aktif, dibuat_oleh)
  values (v_kode, a.nama_pekerjaan || ' (salinan)', a.satuan, a.kelompok, a.overhead_persen,
          a.sumber, a.keterangan, false, p_email)
  returning id into v_id;
  insert into public.ahsp_komponen (analisa_id, harga_dasar_id, koefisien, urut, dibuat_oleh)
  select v_id, harga_dasar_id, koefisien, urut, p_email
  from public.ahsp_komponen where analisa_id = p_id;
  return v_id;
end $$;

-- 7. Keamanan: tutup untuk anon & authenticated; hanya service_role ---------
alter table public.ahsp_pengguna    enable row level security;
alter table public.ahsp_harga_dasar enable row level security;
alter table public.ahsp_analisa     enable row level security;
alter table public.ahsp_komponen    enable row level security;

-- bersihkan policy / fungsi dari versi rancangan sebelumnya bila pernah dijalankan
do $$
declare t text;
begin
  foreach t in array array['ahsp_harga_dasar', 'ahsp_analisa', 'ahsp_komponen'] loop
    execute format('drop policy if exists "login baca" on public.%I', t);
    execute format('drop policy if exists "login tambah" on public.%I', t);
    execute format('drop policy if exists "login ubah" on public.%I', t);
    execute format('drop policy if exists "login hapus" on public.%I', t);
  end loop;
end $$;
drop policy if exists "lihat diri sendiri" on public.ahsp_pengguna;
drop function if exists public.ahsp_boleh();
drop function if exists public.ahsp_set_diubah() cascade;

revoke all on public.ahsp_pengguna, public.ahsp_harga_dasar, public.ahsp_analisa,
              public.ahsp_komponen, public.ahsp_hitung, public.ahsp_komponen_detail
  from anon, authenticated;
grant select, insert, update, delete on public.ahsp_pengguna, public.ahsp_harga_dasar,
              public.ahsp_analisa, public.ahsp_komponen to service_role;
grant select on public.ahsp_hitung, public.ahsp_komponen_detail to service_role;

revoke execute on function public.ahsp_login(text, text)             from public, anon, authenticated;
revoke execute on function public.ahsp_simpan_analisa(jsonb, text)   from public, anon, authenticated;
revoke execute on function public.ahsp_salin_analisa(uuid, text)     from public, anon, authenticated;
grant  execute on function public.ahsp_login(text, text)             to service_role;
grant  execute on function public.ahsp_simpan_analisa(jsonb, text)   to service_role;
grant  execute on function public.ahsp_salin_analisa(uuid, text)     to service_role;

-- 8. Tambah pengguna (ganti email, nama, password; ulangi per orang) ------
-- insert into public.ahsp_pengguna (email, nama, password_hash)
-- values ('nama@bke.co.id', 'Nama', extensions.crypt('PASSWORD_AWAL', extensions.gen_salt('bf')))
-- on conflict (email) do update set password_hash = excluded.password_hash, aktif = true;
-- Cabut izin:  update public.ahsp_pengguna set aktif = false where email = 'nama@bke.co.id';

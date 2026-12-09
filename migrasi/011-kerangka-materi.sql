-- ===================================================================
-- MIGRASI 011 — KERANGKA PENILAIAN KELAS (Catatan Materi, Fase 6, F6-1)
-- ===================================================================
-- Dijalankan di Supabase → SQL Editor, SEKALI SAJA. Aman diulang.
-- Satu BEGIN … COMMIT: gagal di tengah jalan = tidak ada yang berubah.
-- Rancangan dan alasannya: docs/RENCANA_CATATAN_MATERI.md (bagian 17.3, F6-1).
--
-- Apa ini: sebuah VIEW (bukan tabel baru, tidak ada data tersalin) yang
-- mendaftar PENILAIAN apa saja yang ada di satu kelas: per (kelas, mapel,
-- bulan, baris_sheet) berikut nama materi dan tanggalnya. Tidak ada nis,
-- nilai, status, ataupun jumlah siswa di dalamnya.
--
-- Untuk apa: label "Pecahan, ke-2" / "penilaian ke-3 bulan Juli" harus sama
-- untuk satu penilaian, siswa mana pun yang membukanya. Sel kosong hanya
-- disimpan pada baris yang mayoritas terisi (rencana 4.3 langkah 4), jadi
-- siswa yang tidak ikut penilaian susulan tidak punya barisnya dan
-- nomornya bergeser bila dihitung dari barisnya sendiri. Rapor orang tua
-- hanya boleh membaca baris ANAKNYA, jadi ia butuh daftar penilaian kelas
-- yang terpisah dan aman: inilah view ini, dibaca /api/rapor satu kali
-- per rapor (sekitar 300 baris per kelas per tahun, bukan ribuan).
--
-- Siapa boleh membaca: HANYA service_role (server /api/rapor).
--   * Dasbor (wali kelas, kepala sekolah) TIDAK memakai view ini. Ia
--     membaca kerangka langsung dari tabel nilai_materi, yang sudah
--     dilindungi RLS baca_nilai_materi, dan kelas fokusnya sudah memuat
--     barisnya sendiri. Karena itu view ini TIDAK diberi GRANT ke anon
--     maupun authenticated: tidak ada alasan membuka pintu yang tidak
--     dipakai.
--   * security_invoker = true tetap dipasang sebagai sabuk kedua. Bila
--     suatu hari seseorang memberi GRANT ke authenticated, RLS tabel
--     nilai_materi tetap berlaku atas nama pemanggil (wali kelas kelas A
--     tidak melihat kerangka kelas B). Tanpa opsi ini view berjalan
--     dengan hak pemilik dan melewati RLS.
--
-- Catatan: bila guru mengubah nama materi di SATU sel saja, dua baris
-- view dengan baris_sheet yang sama dapat muncul. Itu disengaja: aplikasi
-- (susunKerangka di lib/catatan-materi.js) menyatukannya, nama pertama
-- menang, jadi view tidak perlu sempurna.
--
-- Prasyarat: migrasi 010 (tabel nilai_materi). Membutuhkan PostgreSQL 15+
-- untuk opsi security_invoker (Supabase memakai 15 atau lebih baru).
-- ===================================================================

BEGIN;

DROP VIEW IF EXISTS kerangka_materi;

CREATE VIEW kerangka_materi
  WITH (security_invoker = true) AS
  SELECT DISTINCT
         kelas_id,
         mapel,
         bulan,
         urutan_bulan,
         baris_sheet,
         nama_materi,
         tanggal
    FROM nilai_materi;

COMMENT ON VIEW kerangka_materi IS
    'Daftar penilaian materi per kelas (tanpa nis, nilai, status). Dibaca '
    '/api/rapor lewat service_role untuk menomori label materi secara '
    'konsisten. security_invoker: RLS nilai_materi tetap berlaku.';

-- Hanya service_role. REVOKE ALL membersihkan hak bawaan Supabase; tanpa
-- GRANT sesudahnya, anon dan authenticated tidak bisa membaca view ini.
REVOKE ALL ON kerangka_materi FROM PUBLIC, anon, authenticated;

COMMIT;

-- ===================================================================
-- PEMERIKSAAN SESUDAH MIGRASI
-- ===================================================================
-- Jalankan terpisah, satu per satu.
--
-- 1. View ada dan memakai security_invoker (harus: security_invoker=true):
--
--   SELECT c.relname, c.reloptions
--     FROM pg_class c
--    WHERE c.oid = 'public.kerangka_materi'::regclass AND c.relkind = 'v';
--
-- 2. Hak peramban pada view (harus 0 baris):
--
--   SELECT grantee, privilege_type
--     FROM information_schema.role_table_grants
--    WHERE table_schema = 'public' AND table_name = 'kerangka_materi'
--      AND grantee IN ('anon','authenticated','PUBLIC');
--
-- 3. Kolom view hanya tujuh, tanpa nis / nilai / status (harus 7 baris,
--    tidak ada nis, nilai, status):
--
--   SELECT column_name FROM information_schema.columns
--    WHERE table_schema = 'public' AND table_name = 'kerangka_materi'
--    ORDER BY ordinal_position;
--
-- 4. Isinya (tabel nilai_materi kosong sampai sinkronkanMateri() jalan,
--    jadi 0 baris itu wajar; sesudah aktivasi, hitungan ini harus kurang
--    dari kira-kira 400 per kelas):
--
--   SELECT kelas_id, COUNT(*) FROM kerangka_materi GROUP BY kelas_id;

-- ===================================================================
-- PEMBATALAN (hanya bila migrasi ini harus ditarik kembali)
-- ===================================================================
-- Tidak ada data yang hilang (view tidak menyimpan apa pun). Sesudah
-- dibatalkan, /api/rapor membaca view yang tidak ada, mendapat [] dan
-- rapor kembali menomori label dari baris anak itu sendiri.
--
--   DROP VIEW IF EXISTS kerangka_materi;

-- ===================================================================
-- PRATINJAU sebelum menghapus nilai materi satu sekolah (cara mundur 7b)
-- ===================================================================
-- HANYA MEMBACA. Satu perintah SELECT, sehingga hasilnya PASTI tampil di
-- Supabase → SQL Editor (editor itu hanya menampilkan hasil perintah
-- terakhir; berkas hapus-nilai-materi-sekolah.sql berakhir ROLLBACK,
-- jadi uji keringnya tidak memperlihatkan angka di sana).
--
-- Cara pakai: ganti 'ISI_KODE_SEKOLAH' di SATU baris bertanda GANTI, lalu
-- jalankan. Hasilnya satu baris per sekolah:
--   baris_materi   jumlah baris nilai_materi sekolah itu sekarang
--   akan_dihapus   true hanya untuk sekolah yang kodenya Anda isi
-- Bila TIDAK ADA baris bertanda true, kodenya salah: jangan lanjut.
-- Sesudah ini, jalankan hapus-nilai-materi-sekolah.sql dengan COMMIT
-- (lihat docs/PANDUAN_AKTIVASI_MATERI.md bagian 7b).
-- ===================================================================

WITH param AS (SELECT 'ISI_KODE_SEKOLAH'::text AS kode)                -- <== GANTI
SELECT s.kode,
       count(nm.id)               AS baris_materi,
       (s.kode = param.kode)      AS akan_dihapus
  FROM sekolah s
  CROSS JOIN param
  LEFT JOIN kelas k ON k.sekolah_id = s.id
  LEFT JOIN nilai_materi nm ON nm.kelas_id = k.id
 GROUP BY s.kode, param.kode
 ORDER BY akan_dihapus DESC, s.kode;

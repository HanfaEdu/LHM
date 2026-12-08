-- ===================================================================
-- HAPUS NILAI MATERI SATU SEKOLAH — cara mundur (Catatan Materi, F6-4)
-- ===================================================================
-- Dijalankan PEMILIK di Supabase → SQL Editor. Tidak ada yang
-- menjalankannya otomatis.
--
-- ╔═══════════════════════════════════════════════════════════════╗
-- ║  JALANKAN HANYA SETELAH  AKTIFKAN_MATERI = false  DI sync.js   ║
-- ║  SEKOLAH ITU, DAN PEMICU HARIAN sinkronkanMateri DIHAPUS.      ║
-- ║  Kalau tidak, sinkron berikutnya mengisi tabelnya lagi dan     ║
-- ║  kartu muncul kembali.                                         ║
-- ╚═══════════════════════════════════════════════════════════════╝
--
-- APA YANG TERJADI
-- ----------------
-- Menghapus SELURUH baris nilai_materi milik kelas-kelas SATU sekolah.
-- Setelah itu semua kartu Catatan Materi (rapor orang tua, Telusur,
-- Perlu Pendampingan, kartu sekelas) hilang sendiri untuk sekolah itu dan
-- halaman kembali persis seperti sebelum fitur ada. Tidak ada galat yang
-- tampak oleh pengguna.
--
-- YANG TIDAK DISENTUH
-- -------------------
-- Sekolah lain. Tabel dan struktur nilai_materi (migrasi 010), view
-- kerangka_materi (migrasi 011), nilai bulanan, siswa, kelas, tautan orang
-- tua, dan sheet. Isinya TURUNAN MURNI dari sheet, jadi tidak ada yang
-- hilang permanen: menyalakan kembali AKTIFKAN_MATERI dan menjalankan
-- Sinkronkan Materi membangunnya ulang.
--
-- CARA PAKAI
-- ----------
--   1. Ganti 'ISI_KODE_SEKOLAH' di baris bertanda panah dan kata GANTI
--      (SATU tempat, di bawah BEGIN).
--   2. Jalankan berkas ini APA ADANYA. Ia berakhir dengan ROLLBACK,
--      jadi TIDAK ada yang berubah: hasilnya hanya menampilkan jumlah
--      baris yang AKAN dihapus dan sisanya (harus 0 untuk sekolah ini
--      dan tidak berubah untuk sekolah lain).
--   3. Bila angkanya cocok dengan perkiraan, jalankan lagi dengan baris
--      "ROLLBACK;" di ujung diganti "COMMIT;".
-- ===================================================================

BEGIN;

-- Parameter (berlaku hanya di dalam transaksi ini).
SELECT set_config('materi.kode', 'ISI_KODE_SEKOLAH', true);            -- <== GANTI

-- Pengaman: kode harus menunjuk TEPAT satu sekolah. Kode yang salah atau
-- belum diganti membatalkan seluruh transaksi sebelum apa pun dihapus.
DO $$
BEGIN
    IF (SELECT count(*) FROM sekolah WHERE kode = current_setting('materi.kode')) <> 1 THEN
        RAISE EXCEPTION 'Kode sekolah "%" tidak ditemukan. Ganti ISI_KODE_SEKOLAH di baris bertanda GANTI.',
                        current_setting('materi.kode');
    END IF;
END $$;

-- Sebelum: jumlah baris per sekolah (sekolah ini yang akan dihapus; lainnya tidak).
SELECT 'SEBELUM' AS saat, s.kode, count(nm.id) AS baris_materi,
       (s.kode = current_setting('materi.kode')) AS akan_dihapus
  FROM sekolah s
  LEFT JOIN kelas k ON k.sekolah_id = s.id
  LEFT JOIN nilai_materi nm ON nm.kelas_id = k.id
 GROUP BY s.kode
 ORDER BY s.kode;

DELETE FROM nilai_materi
 WHERE kelas_id IN (
        SELECT k.id FROM kelas k
          JOIN sekolah s ON s.id = k.sekolah_id
         WHERE s.kode = current_setting('materi.kode'));

-- Sesudah: sekolah ini harus 0; sekolah lain harus sama dengan "SEBELUM".
SELECT 'SESUDAH' AS saat, s.kode, count(nm.id) AS baris_materi,
       (s.kode = current_setting('materi.kode')) AS dihapus
  FROM sekolah s
  LEFT JOIN kelas k ON k.sekolah_id = s.id
  LEFT JOIN nilai_materi nm ON nm.kelas_id = k.id
 GROUP BY s.kode
 ORDER BY s.kode;

-- Ganti baris di bawah menjadi COMMIT; hanya bila angkanya sudah benar.
ROLLBACK;

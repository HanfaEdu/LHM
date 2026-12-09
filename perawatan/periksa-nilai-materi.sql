-- ===================================================================
-- PERIKSA NILAI MATERI — hanya membaca (Catatan Materi, Fase 6, F6-4)
-- ===================================================================
-- Dijalankan PEMILIK di Supabase → SQL Editor, SESUDAH Sinkronkan
-- Materi, untuk membandingkan isi basis data dengan log Apps Script.
-- Berkas ini HANYA berisi satu SELECT: tidak ada yang diubah, tidak ada
-- yang dibuat, aman dijalankan berapa kali pun.
--
-- CARA PAKAI
-- ----------
--   1. Ganti 'ISI_KODE_SEKOLAH' di baris yang ditandai tanda panah dan
--      kata GANTI, tepat di bawah komentar ini, dengan KODE_SEKOLAH sekolah yang diperiksa (sama dengan
--      KODE_SEKOLAH di sync.js sekolah itu; pada sekolah Kudus: SDYFK).
--      Itu SATU-SATUNYA tempat yang diubah.
--   2. Jalankan seluruh berkas. Hasilnya SATU tabel dengan lima kolom:
--      bagian | kelas | kunci | jumlah | catatan
--      Baca per bagian (A, B, C, ...) seperti di bawah.
--
-- ARTI TIAP BAGIAN
-- ----------------
--   A  jumlah baris materi per kelas. Bandingkan dengan log
--      "Materi kelas N: ... M baris": M harus sama dengan jumlah di sini
--      (log menyebut baris yang dikirim; baris yang mendapat NIS di luar
--      roster tidak ikut dan disebut di log).
--   B  rincian per kelas, mapel, dan bulan.
--   C  sebaran status. NULL = ada nilainya; izin/sakit = belum mengikuti
--      (bukan nol); kosong = belum dinilai; tak_terbaca dan
--      di_luar_rentang = sel yang salah isi di sheet (Cek Kesehatan
--      Materi menyebut selnya).
--   D  jumlah siswa berbeda per kelas. Harus sama dengan jumlah siswa
--      kelas itu di sheet mapel (kurang dari itu: ada siswa tanpa baris).
--   E  waktu sinkron materi TERBARU per kelas, dan umurnya dalam jam.
--      Umur lebih dari kira-kira 36 jam berarti pemicu harian tidak
--      jalan: data basi.
--   F  siswa yang punya nilai materi tetapi rata-rata bulanan mapel itu
--      KOSONG di nilai_bulanan pada bulan yang sama (kebalikan
--      rekonsiliasi di sync.js). Idealnya 0; angka > 0 berarti sheet
--      rata-rata dan sheet materi tidak sejalan. Kartu mapel-bulan itu
--      tidak akan tampil (kartu mensyaratkan rata-rata terisi).
--   G  baris yang siswanya dan kelasnya berbeda sekolah. HARUS 0
--      (pemicu jaga_sekolah_nilai_materi mencegahnya; ini sabuk kedua).
--   H  baris yang kelasnya BUKAN milik sekolah yang diperiksa tetapi
--      siswanya milik sekolah itu. HARUS 0.
--
-- Tidak ada data siswa yang ditampilkan: hanya jumlah dan nama kelas.
-- ===================================================================

WITH param AS (
    SELECT 'ISI_KODE_SEKOLAH'::text AS kode               -- <== GANTI
),
sek AS (
    SELECT s.id AS sekolah_id, s.kode
      FROM sekolah s JOIN param p ON p.kode = s.kode
),
kls AS (
    SELECT k.id AS kelas_id, k.nama_kelas, k.tahun_ajaran
      FROM kelas k JOIN sek ON sek.sekolah_id = k.sekolah_id
),
m AS (
    SELECT nm.* FROM nilai_materi nm JOIN kls ON kls.kelas_id = nm.kelas_id
),
-- F: (siswa, kelas, mapel, bulan) bernilai di materi tetapi rata-rata bulanannya kosong.
f AS (
    SELECT DISTINCT m.kelas_id, m.nis, m.mapel, m.bulan
      FROM m
     WHERE m.nilai IS NOT NULL
       AND NOT EXISTS (
            SELECT 1 FROM nilai_bulanan nb
             WHERE nb.nis = m.nis AND nb.kelas_id = m.kelas_id AND nb.bulan = m.bulan
               AND CASE m.mapel
                     WHEN 'b_indo' THEN nb.rata_b_indo
                     WHEN 'mtk'    THEN nb.rata_mtk
                     WHEN 'ipa'    THEN nb.rata_ipa
                   END IS NOT NULL)
)
SELECT '0. sekolah' AS bagian, '' AS kelas, (SELECT kode FROM param) AS kunci,
       (SELECT count(*) FROM sek) AS jumlah,
       CASE WHEN (SELECT count(*) FROM sek) = 1 THEN 'ok: kode ditemukan'
            ELSE 'KODE SEKOLAH TIDAK DITEMUKAN: periksa baris GANTI di atas' END AS catatan
UNION ALL
SELECT 'A. baris per kelas', kls.nama_kelas, kls.tahun_ajaran, count(m.id), ''
  FROM kls LEFT JOIN m ON m.kelas_id = kls.kelas_id
 GROUP BY kls.nama_kelas, kls.tahun_ajaran
UNION ALL
SELECT 'B. baris per mapel dan bulan', kls.nama_kelas, m.mapel || ' / ' || m.bulan, count(*), ''
  FROM m JOIN kls ON kls.kelas_id = m.kelas_id
 GROUP BY kls.nama_kelas, m.mapel, m.bulan
UNION ALL
SELECT 'C. sebaran status', kls.nama_kelas, coalesce(m.status, 'ada nilai'), count(*), ''
  FROM m JOIN kls ON kls.kelas_id = m.kelas_id
 GROUP BY kls.nama_kelas, coalesce(m.status, 'ada nilai')
UNION ALL
SELECT 'D. siswa berbeda', kls.nama_kelas, '', count(DISTINCT m.nis), ''
  FROM kls LEFT JOIN m ON m.kelas_id = kls.kelas_id
 GROUP BY kls.nama_kelas
UNION ALL
SELECT 'E. sinkron terbaru', kls.nama_kelas,
       coalesce(to_char(max(m.disinkron_pada), 'YYYY-MM-DD HH24:MI'), '(belum pernah)'),
       coalesce(round(extract(epoch FROM (now() - max(m.disinkron_pada))) / 3600)::bigint, 0),
       CASE WHEN max(m.disinkron_pada) IS NULL THEN 'belum ada data materi'
            WHEN now() - max(m.disinkron_pada) > interval '36 hours' THEN 'DATA BASI: pemicu harian tidak jalan? (jumlah = umur dalam jam)'
            ELSE 'segar (jumlah = umur dalam jam)' END
  FROM kls LEFT JOIN m ON m.kelas_id = kls.kelas_id
 GROUP BY kls.nama_kelas
UNION ALL
SELECT 'F. materi bernilai, rata-rata bulanan kosong', kls.nama_kelas, f.mapel || ' / ' || f.bulan, count(DISTINCT f.nis),
       'idealnya 0'
  FROM f JOIN kls ON kls.kelas_id = f.kelas_id
 GROUP BY kls.nama_kelas, f.mapel, f.bulan
UNION ALL
SELECT 'G. siswa dan kelas beda sekolah (harus 0)', '', '',
       (SELECT count(*) FROM nilai_materi nm
          JOIN siswa s ON s.nis = nm.nis
          JOIN kelas k ON k.id = nm.kelas_id
         WHERE s.sekolah_id IS DISTINCT FROM k.sekolah_id), 'harus 0'
UNION ALL
SELECT 'H. kelas luar sekolah ini, siswa sekolah ini (harus 0)', '', '',
       (SELECT count(*) FROM nilai_materi nm
          JOIN siswa s ON s.nis = nm.nis
          JOIN kelas k ON k.id = nm.kelas_id
         WHERE s.sekolah_id IN (SELECT sekolah_id FROM sek)
           AND k.sekolah_id NOT IN (SELECT sekolah_id FROM sek)), 'harus 0'
ORDER BY 1, 2, 3;

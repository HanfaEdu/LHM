-- ===================================================================
-- MIGRASI 010 — NILAI PER MATERI (Catatan Materi, Fase 2)
-- ===================================================================
-- Dijalankan di Supabase → SQL Editor, SEKALI SAJA. Aman diulang.
-- Satu BEGIN … COMMIT: gagal di tengah jalan = tidak ada yang berubah.
-- Rancangan dan alasannya: docs/RENCANA_CATATAN_MATERI.md (bagian 4.2).
--
-- Menyimpan nilai SETIAP penilaian materi (bukan hanya rata-rata bulanan)
-- untuk B. Indonesia, Matematika, dan IPA jenjang SD. Diisi oleh
-- sinkronkanMateri() di sync.js lewat /api/sync -- jalur yang TERPISAH
-- dari sinkronkanSemua(), jadi kegagalan tabel ini tidak pernah
-- menggagalkan sinkron nilai bulanan.
--
-- Satu tabel datar, bukan dua: jalur sinkronnya sama dengan nilai_bulanan.
-- Nama materi berulang per siswa; pada 20-30 ribu baris per sekolah itu
-- tidak masalah.
--
-- Isi tabel ini TURUNAN MURNI dari sheet. Itu sebabnya ia satu-satunya
-- tabel yang barisnya dihapus otomatis ("sapu", app/api/sync/route.js):
-- baris yang sudah tidak ada di sheet harus ikut hilang. Kunci
-- baris_sheet = nomor baris di sheet; bila guru menyisipkan baris, nomor
-- bergeser, tetapi setiap sinkron menulis ulang SELURUH baris dengan nomor
-- terbarunya lalu menyapu yang tidak tersentuh.
--
-- Prasyarat: migrasi 001-009 (tabel siswa/kelas, fungsi tolak_lintas_sekolah).
-- ===================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS nilai_materi (
    id             BIGSERIAL    PRIMARY KEY,
    nis            VARCHAR(50)  NOT NULL REFERENCES siswa(nis) ON DELETE CASCADE,
    kelas_id       BIGINT       NOT NULL REFERENCES kelas(id)  ON DELETE CASCADE,
    mapel          VARCHAR(10)  NOT NULL CHECK (mapel IN ('b_indo','mtk','ipa')),
    baris_sheet    INTEGER      NOT NULL CHECK (baris_sheet >= 7),
    bulan          VARCHAR(20)  NOT NULL,
    urutan_bulan   SMALLINT     NOT NULL CHECK (urutan_bulan BETWEEN 1 AND 12),
    tanggal        SMALLINT     CHECK (tanggal BETWEEN 1 AND 31),
    -- TEXT, bukan VARCHAR: VARCHAR MENOLAK kelebihan, tidak memotongnya.
    -- Pembaca di sync.js yang memotong sampai 200 karakter.
    nama_materi    TEXT,
    nilai          NUMERIC(5,2) CHECK (nilai BETWEEN 0 AND 100),
    -- NULL = ada nilainya. Selain itu salah satu dari lima keadaan:
    --   izin / sakit      belum mengikuti (BUKAN nol)
    --   kosong            belum dinilai
    --   tak_terbaca       teks yang bukan angka maupun kode izin/sakit
    --   di_luar_rentang   angka di luar 0-100
    status         VARCHAR(15)  CHECK (status IN
                     ('izin','sakit','kosong','tak_terbaca','di_luar_rentang')),
    disinkron_pada TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_nilai_materi UNIQUE (kelas_id, nis, mapel, baris_sheet),
    -- Tepat salah satu: nilai ATAU status. Mencegah baris yang tampak
    -- bernilai sekaligus "izin".
    CONSTRAINT ck_nilai_atau_status CHECK (
        (nilai IS NOT NULL AND status IS NULL)
     OR (nilai IS NULL AND status IS NOT NULL))
);

COMMENT ON TABLE nilai_materi IS
    'Nilai tiap penilaian materi SD (B. Indonesia, Matematika, IPA), turunan '
    'murni dari sheet mapel file kelas. Diisi sync.js (sinkronkanMateri); '
    'baris yang tak lagi ada di sheet disapu otomatis.';

CREATE INDEX IF NOT EXISTS idx_nilai_materi_kelas ON nilai_materi(kelas_id, urutan_bulan);
CREATE INDEX IF NOT EXISTS idx_nilai_materi_nis   ON nilai_materi(nis, kelas_id);

-- Peramban hanya boleh MEMBACA; seluruh penulisan lewat server
-- (service_role), seperti tabel lain sejak migrasi 009.
ALTER TABLE nilai_materi ENABLE ROW LEVEL SECURITY;

-- Sama persis dengan baca_nilai: baris terlihat bila kelasnya terlihat
-- (kelas sendiri diatur policy baca_kelas).
DROP POLICY IF EXISTS baca_nilai_materi ON nilai_materi;
CREATE POLICY baca_nilai_materi ON nilai_materi
    FOR SELECT USING (kelas_id IN (SELECT id FROM kelas));

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON nilai_materi FROM anon, authenticated;
-- Hak baca biasanya sudah datang dari hak bawaan Supabase; ditulis eksplisit
-- supaya migrasi ini tidak bergantung padanya. RLS di atas yang menyaring baris.
GRANT SELECT ON nilai_materi TO anon, authenticated;

-- Siswa dan kelas dalam satu baris HARUS satu sekolah. Fungsinya dibuat
-- migrasi 009 dan dipakai ulang apa adanya; tanpa 009, CREATE TRIGGER di
-- bawah gagal dan seluruh transaksi dibatalkan.
DROP TRIGGER IF EXISTS jaga_sekolah_nilai_materi ON nilai_materi;
CREATE TRIGGER jaga_sekolah_nilai_materi
  BEFORE INSERT OR UPDATE OF nis, kelas_id ON nilai_materi
  FOR EACH ROW EXECUTE FUNCTION tolak_lintas_sekolah();

COMMIT;

-- ===================================================================
-- PEMERIKSAAN SESUDAH MIGRASI
-- ===================================================================
-- Jalankan terpisah, satu per satu.
--
-- 1. Tabel ada dan RLS menyala (harus: true):
--
--   SELECT relrowsecurity FROM pg_class WHERE oid = 'public.nilai_materi'::regclass;
--
-- 2. Izin tulis peramban yang tersisa (harus 0):
--
--   SELECT COUNT(*) FROM information_schema.role_table_grants
--    WHERE table_schema = 'public' AND table_name = 'nilai_materi'
--      AND grantee IN ('anon','authenticated')
--      AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE',
--                             'REFERENCES','TRIGGER');
--
-- 3. Pemicu lintas sekolah terpasang (harus 1):
--
--   SELECT COUNT(*) FROM pg_trigger
--    WHERE tgrelid = 'public.nilai_materi'::regclass
--      AND tgname = 'jaga_sekolah_nilai_materi';
--
-- 4. Baris yang siswa dan kelasnya beda sekolah (harus 0):
--
--   SELECT COUNT(*) FROM nilai_materi m
--     JOIN siswa s ON s.nis = m.nis
--     JOIN kelas k ON k.id  = m.kelas_id
--    WHERE s.sekolah_id IS DISTINCT FROM k.sekolah_id;
--
-- Tabel baru kosong sampai sinkronkanMateri() dijalankan (butuh
-- AKTIFKAN_MATERI dan FILE_KELAS di Apps Script).

-- ===================================================================
-- PEMBATALAN (hanya bila migrasi ini harus ditarik kembali)
-- ===================================================================
-- Menghapus seluruh data materi; sheet tidak tersentuh dan data bisa
-- dibangun ulang dengan menjalankan sinkronkanMateri() lagi.
--
--   DROP TABLE IF EXISTS nilai_materi;
--
-- (tolak_lintas_sekolah() JANGAN dihapus: dipakai penempatan dan nilai_bulanan.)

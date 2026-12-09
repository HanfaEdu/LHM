# Rencana Kerja: Catatan Materi di Dasbor dan Rapor

> **Status saat ini** (ditulis di Fase 6, F6-6; bagian-bagian di bawah tetap
> sebagai riwayat keputusan)
> - **Selesai:** Fase 1 sampai Fase 5 (bagian 11, 12.4, 13.11, 15, 16).
> - **Fase 6** (penyempurnaan dan kesiapan operasional): dikerjakan di PR
>   tersendiri; menunggu Gerbang E oleh manajer. Ketentuannya ada di bagian 17
>   bila PR yang memuatnya sudah digabung.
> - **Di produksi:** migrasi 009 dan 010 (bagian 15.1). Migrasi **011**
>   (`kerangka_materi`) ditulis di Fase 6 dan baru diterapkan manajer atas izin
>   pemilik setelah PR Fase 6 digabung.
> - **Langkah pemilik berikutnya:** ikuti `docs/PANDUAN_AKTIVASI_MATERI.md`
>   (pasang `sync.js`, isi `KELAS_DIHARAPKAN`/`FILE_KELAS`, Cek Kesehatan
>   Materi, aktifkan Juwana, periksa, pemicu harian, baru Pati).
> - Sampai pemilik mengaktifkan, tabel `nilai_materi` kosong dan **tidak ada
>   kartu materi yang tampil** di mana pun.

Disusun 5 Desember 2026, setelah pemeriksaan langsung terhadap file kelas
SD Juwana (6 file) dan SD Pati (7 file) beserta kedua Master Rekapnya.
Dokumen ini adalah **perintah kerja untuk pelaksana** (chat/model lain).
Pembagian peran:

| Peran | Tugas |
|---|---|
| **Manajer/QC** (chat perencana) | Menyusun rencana, menjaga keputusan, memeriksa tiap PR terhadap gerbang QC (bagian 6), menjalankan pemeriksaan terhadap **data nyata** pemilik. |
| **Pelaksana** (chat lain) | Mengerjakan fase sesuai urutan, satu fase satu cabang satu PR draf, melapor dengan format bagian 10. |
| **Pemilik** | Menyetujui kalimat (Gerbang A), menjalankan migrasi SQL, mengisi konfigurasi Apps Script, membetulkan temuan di spreadsheet (bagian 8). |

---

## 0. Aturan kerja untuk pelaksana

1. **Satu fase = satu cabang = satu PR draf.** Urutan: Fase 1 → 2 → 3 → 4 → 5.
   Fase 4 boleh dikerjakan kapan saja, tetapi wajib selesai sebelum Pati
   diaktifkan (bagian 5). Fase 5 baru dimulai setelah manajer menyatakannya.
2. Bahasa kode, komentar, dan antarmuka: **Indonesia**, mengikuti gaya
   berkas yang ada (komentar menjelaskan *mengapa*, bukan *apa*).
3. JavaScript biasa, bukan TypeScript. **Jangan menambah pustaka baru.**
4. **Jangan menjalankan SQL apa pun ke basis data produksi.** Migrasi
   ditulis sebagai berkas di `migrasi/`; pemilik yang menjalankannya.
5. `sync.js` dan `sync-pg.js` biasanya kembar. **Fitur ini pengecualian
   tertulis:** hanya `sync.js` (SD/TK) yang berubah, karena B. Indonesia dan
   Matematika di PG berbentuk poin tahapan, bukan nilai per materi.
   Pelaksana wajib menambahkan komentar pengecualian di `sync-pg.js` dan
   satu uji yang memastikan `sync-pg.js` tidak memuat pembaca materi.
6. Blok `@media print` di `app/dashboard/dasbor.module.css` harus tetap
   paling bawah berkas. Aturan cetak baru ditulis **di dalam** blok itu.
7. **Dilarang menaruh data nyata siswa** (nama, NIS, nomor WA) di berkas uji,
   dokumen, komentar, atau pesan commit. Semua fixture dibuat sintetis dengan
   pola dari bagian 2.
8. Yang **tidak boleh** disentuh: tabel/fungsi berawalan `ekskul_`, token
   orang tua, isi `quran_mapping.js` dan `lib/poin.js`, serta alur
   `sinkronkanSemua()` yang sudah berjalan. Jalur materi **terpisah penuh**
   dari sinkron utama: kegagalan materi tidak boleh menggagalkan sinkron nilai.
9. Sebelum mendorong: `npm run build` lulus **dan** semua skrip uji yang
   disebut di fase itu lulus. Ingat: `next build` tidak menangkap
   `ReferenceError` di JSX; uji lewat halaman jadinya.
10. Bila ada butir yang ternyata tidak cocok dengan kode saat dikerjakan,
    **berhenti di butir itu dan laporkan.** Jangan berimprovisasi.
11. Jangan memperluas cakupan. Hal di luar cakupan ada di bagian 9.

---

## 1. Tujuan dan keputusan final

Nilai per materi sudah diisi guru di sheet B. Indonesia, Matematika, dan IPA
tiap file kelas, tetapi sistem hanya membawa **rata-rata bulanan**. Tujuan:
menampilkan keterangan materi mana yang kuat dan mana yang perlu
pendampingan, di tiga tempat: rapor orang tua, Telusur Satu Siswa, dan daftar
Perlu Pendampingan.

Keputusan yang **sudah disetujui pemilik** (jangan dibuka ulang):

| # | Keputusan |
|---|---|
| K1 | Penggolongan **per materi**, bukan per rata-rata bulan. |
| K2 | Kalimat **disusun di aplikasi** dari data mentah, bukan rumus di kolom sheet. |
| K3 | Jalur data: **Apps Script di Master Rekap membaca langsung file kelas**, bukan IMPORTRANGE baru. |
| K4 | Bahasa dibedakan per pembaca: guru/kepala sekolah apa adanya, orang tua dilembutkan. |
| K5 | Tahap awal hanya **SD** (B. Indonesia, Matematika, IPA), mulai dari Juwana. |
| K6 | Ringkasan "materi sulit sekelas" **menyusul** (Fase 5). |
| K7 | Ambang: ≥ target kelas = sangat baik; 76 sampai di bawah target = baik; 60–75 = cukup; ≤ 59 = sangat kurang, dihitung setelah nilai dibulatkan (`nilaiTampil`). |

---

## 2. Bukti dari data nyata (baseline)

Sumber: file kelas dan Master Rekap SD Juwana dan SD Pati, data Juli–November
2026-2027. Tidak ada nama siswa di bagian ini, dengan sengaja.

### 2.1 Susunan sheet mapel (sama di semua file)

- Kolom A Tgl, B Bulan, C Pengampu, D No Modul, E Materi.
- **Baris 5 = NIS** siswa, **baris 6 = nama panggilan**, **data mulai baris 7**
  (rumus rata-rata membaca sampai baris 994).
- Kolom siswa mulai F dan berakhir sebelum judul **"Jumlah Siswa"** di baris 5.
  **Letak judul itu tidak tetap:** umumnya kolom AF, tetapi di Pati Kelas 6
  (26 siswa) menjadi AG untuk B. Indonesia dan Matematika, dan AF untuk IPA.
  Pembaca **tidak boleh** memakai rentang tetap (F..AD dan sejenisnya).
- Sheet Matematika dan IPA mengambil baris 5–6 dari sheet B. Indonesia
  (`='B. Indonesia'!F5`), jadi ketiganya selalu selaras.
- Rumus `Rekap Kelas` mencocokkan siswa dengan **nama panggilan** (baris 6),
  bukan NIS, dan menyaring baris hanya dengan kolom **Bulan**. Nama materi
  **tidak** dipakai rumus sama sekali.

### 2.2 Isi sel yang ditemukan

| Temuan | Di mana | Akibat sekarang |
|---|---|---|
| Kode `i`, `I`, `Izin`, `izin` (izin) dan `s`, `sakit` (sakit) | semua kelas | Diabaikan rata-rata. Pembaca wajib membakukan huruf besar-kecil dan kata penuh. |
| Teks salah ketik di sel nilai (`90'` dan `` `100 ``) | Pati Kelas 2 B. Indonesia, sel AA21 dan P32 | **Diam-diam keluar dari rata-rata** (rata-rata mengabaikan teks). |
| Baris **bernilai tetapi nama materi kosong** | Juwana Kelas 4 B. Indonesia baris 7–8 (Juli); Juwana Kelas 3 B. Indonesia baris 42–43 (November); Pati 5B B. Indonesia baris 35 (November) | **Tetap dihitung** dalam rata-rata. Harus tetap dihitung di data materi. |
| Baris **bernilai tetapi Bulan kosong** | Pati Kelas 3 Matematika baris 9–12 (4 materi bernama); Pati Kelas 6 B. Indonesia baris 34 (bernama, bernilai) | **Tidak masuk rata-rata bulan mana pun.** Harus dilaporkan, tidak ditebak bulannya. |
| Sel nyasar (satu nilai di baris kosong) | Pati 5B B. Indonesia baris 9; Matematika baris 23 | Tidak berpengaruh; cukup dilaporkan. |
| Dua kolom untuk **NIS yang sama** | Pati Kelas 5A (baris Data Siswa kembar, dua kolom bernama sama) | Rumus memakai kolom pertama. Pembaca: kolom pertama menang, peringatkan. |
| Siswa **tanpa NIS** padahal punya nilai | Pati Kelas 5A: siswa ke-4 di Data Siswa (baris 5), kolom I di sheet mapel (27 nilai angka di B. Indonesia); di Master Rekap barisnya juga tanpa NIS (Juli baris 1205) | Siswa itu tidak tersimpan di database (sinkron utama melewati baris tanpa NIS), tetapi rumus tetap menghitung rata-ratanya lewat nama panggilan. Pembaca materi **tidak boleh gagal karenanya** dan **harus melaporkannya** (4.3). |
| **Cacat rumus:** `J100` menunjuk `$E994`/`$H994` (bukan `$E100`/`$H100`); idem K100 dan L100 | Pati Kelas 2 dan Kelas 3 (siswa ke-24, bulan Oktober) | Rata-rata Oktober siswa itu **kosong** padahal nilainya ada. Tertangkap oleh rekonsiliasi (2.4). |

### 2.3 Kapasitas kelas

- Pati Kelas 6 berisi **26 siswa** dan sudah dijalankan lewat penyesuaian
  manual: `Data Siswa` disaring sampai baris 27; di `Rekap Kelas` blok bulan
  26 baris (Juli 2–27, Agustus 28–53, dst.), rumus blok memakai `$E$2:$E$27`
  dan `$E$2:$E$320`; rentang Tahfidz `$B$7:$B$32`; di Master Rekap kelas itu
  26 baris per bulan tanpa baris kosong.
- Template baku: 25 siswa. Pada 27 siswa atau lebih, kolom siswa ke-27
  bertabrakan dengan judul "Jumlah Siswa" (di AF) kecuali satu kolom disisipkan
  (seperti yang dilakukan Pati Kelas 6).
- Basis data dan aplikasi **tidak punya batas 25**. `sync.js` membaca baris
  demi baris dan melewati yang kosong. Satu-satunya pemeriksaan adalah
  peringatan di Cek Kesehatan Data yang berbunyi "dari kapasitas 25 siswa"
  mulai 23 siswa (`sync.js` bagian "4. Kapasitas blok"), yang **menyesatkan**
  untuk kelas yang sudah dilebarkan.

### 2.4 Rekonsiliasi: rata-rata bulanan bisa direproduksi dari data materi

Dihitung ulang dari baris materi per NIS (rata-rata sel angka pada baris
berbulan sama), dibanding nilai di Master Rekap:

| Sekolah | Sel (siswa, bulan, mapel) | Cocok (selisih < 1e-6) | Tidak cocok |
|---|---|---|---|
| Juwana | 839 | **839** | 0 |
| Pati | 1.371 | 1.365 | 15 baris selisih = 6 (cacat rumus J100/K100/L100 di Kelas 2 dan 3) + 9 (siswa ke-4 Kelas 5A tanpa NIS) |

Ini menjadi **baseline Gerbang B**: pembaca baru wajib menghasilkan angka yang
sama, dan 15 selisih Pati harus muncul di laporan dengan sebab yang benar.

### 2.5 Volume

Sampai November: kira-kira 8.200 nilai siswa (Pati) dan 5.800 (Juwana). Setahun
penuh diperkirakan 20–30 ribu baris `nilai_materi` per sekolah, sekitar
100–200 ribu untuk seluruh jaringan. Aman untuk Postgres. Konsekuensinya:
query kelas harus memakai `ambilSemua` (batas 1.000 baris), dan kirim ke
`/api/sync` bertahap 400 baris.

---

## 3. Dua pertanyaan pemilik: jawaban yang mengikat

### 3.1 Bagaimana jika siswa dalam satu kelas lebih dari 25?

| Lapisan | Perilaku |
|---|---|
| Database, dasbor, rapor | Tidak ada batas. 26, 30, atau 40 siswa tetap tersimpan dan tampil. |
| Sinkron utama (`sync.js`) | Tidak ada batas; peringatan kapasitas diperbaiki di Fase 4. |
| **Pembaca materi baru** | **Harus tanpa batas.** Kolom siswa dicari dari **header** (NIS di baris 5) sampai judul "Jumlah Siswa", bukan rentang tetap. Uji wajib: 25, 26, 27, dan 30 siswa, serta judul statistik yang bergeser. |
| **Template spreadsheet** | **Inilah batas sebenarnya.** Kelas > 25 harus dilebarkan tangan di file kelas dan Master. Fase 4 menulis prosedurnya dan membuat peringatan kapasitas jujur. Kegagalan diam-diam (rata-rata kosong karena rentang tidak mencakup) tertangkap oleh rekonsiliasi. |

### 3.2 Bagaimana jika guru tidak mengisi kolom Materi?

**Tidak boleh ada galat, dan tidak boleh ada kotak kosong.** Tangga
penurunan (diuji di Fase 1, diverifikasi tampilannya di Fase 3):

1. **Sebagian baris tanpa nama.** Nilainya tetap dihitung (sama dengan rata-rata
   di sheet). Pelabelan: `penilaian tgl {tanggal} {bulan}` bila kolom Tgl
   terisi; kalau tidak, `penilaian ke-{n} bulan {bulan}` (n = urutan baris
   dalam mapel dan bulan itu). **Tidak pernah mengarang nama materi.**
   Nilai rendah pada baris tanpa nama tetap disebut, tidak disembunyikan.
2. **Seluruh baris sebulan untuk satu mapel tanpa nama.** Kartu materi mapel itu
   tidak ditampilkan; dipakai kalimat angka yang sudah ada (`narasiAkademik`).
   Di tampilan guru muncul satu baris kecil "N penilaian belum diberi nama
   materi". **Orang tua tidak melihat catatan itu** (itu urusan guru).
3. **Tidak ada data materi sama sekali** untuk kelas atau bulan itu (sekolah
   belum diaktifkan, PG/TK, atau belum disinkron): fitur **tersembunyi total**;
   tampilan sama persis seperti sebelum fitur ini. Uji dengan `undefined`,
   `null`, dan `[]`.
4. **Ringkasan sekelas (Fase 5)** tidak menyertakan baris tanpa nama; diberi
   catatan kaki "N penilaian tanpa nama tidak disertakan".
5. **Cek Kesehatan Materi** melaporkan jumlah baris tanpa nama per kelas,
   mapel, dan bulan, supaya guru tahu apa yang harus dilengkapi.

---

## 4. Rancangan teknis

### 4.1 Aturan penggolongan dan kalimat (`lib/catatan-materi.js`, fungsi murni)

Masukan per siswa per mapel per bulan: daftar `{ nama_materi, tanggal,
baris_sheet, nilai, status }`. Keluaran: struktur data **dan** kalimat; komponen
tampilan hanya merender, tidak menghitung.

**Penggolongan** (nilai dibulatkan dengan `nilaiTampil` dari `lib/statistik.js`):

| Nilai | Golongan | Ditampilkan sebagai |
|---|---|---|
| ≥ `ambangSangatBaik` | sangat baik | dihitung ("5 dari 6 materi") |
| 76 s.d. `ambangSangatBaik - 1` | baik | "dapat ditingkatkan" |
| 60–75 | cukup | perlu pendampingan, disebut nama dan nilai |
| ≤ 59 | sangat kurang | perlu pendampingan (prioritas), disebut nama dan nilai |

`ambangSangatBaik = Math.max(target_kelas, 76)`. Contoh: target 90 → baik
76–89; target 80 → baik 76–79; target 70 → sangat baik mulai 76 (tidak ada
golongan baik).

**Status sel:** `izin` dan `sakit` = belum mengikuti (bukan nol, bukan dihitung
lemah); `kosong` = belum dinilai; `tak_terbaca` dan `di_luar_rentang` = tidak
dihitung, hanya dicatat untuk guru.

**Klaim "memahami seluruh materi"** hanya bila ada ≥ 1 materi dinilai, semuanya
≥ `ambangSangatBaik`, dan **tidak ada** izin, sakit, atau kosong. Bila semua yang
dinilai ≥ ambang tetapi ada yang izin/sakit/kosong, kalimatnya "seluruh materi
yang dinilai (4 dari 6) sudah ..., 2 materi belum diikuti karena izin".

**Penyebutan nama** mengikuti aturan repositori (RENCANA_OPTIMASI 1.2): **sebut
semua nama, atau sebut jumlahnya saja, tidak pernah sebagian.** Sampai 3 nama:
ditulis semua (`gabung()` dari `lib/statistik.js`). 4 atau lebih: jumlahnya di
kalimat, daftar lengkap di `<details>` ("lihat daftar"; tidak ikut tercetak).
Urutan nama: nilai naik, lalu urutan baris.

**Merapikan nama materi untuk tampilan saja:** `trim`, rapatkan spasi ganda,
huruf pertama kapital. Data di database tidak diubah.

Contoh kalimat (enam materi, satu di antaranya bernilai 70):

| Kasus | Guru/kepala sekolah | Orang tua |
|---|---|---|
| Semua ≥ ambang, tanpa izin | "B. Indonesia: seluruh materi (3 dari 3) sudah sangat baik." | "{Nama} sudah memahami seluruh materi B. Indonesia bulan Juli." |
| Ada yang cukup | "B. Indonesia: perlu pendampingan pada Cara membuat buku (70, cukup). 5 dari 6 materi sangat baik." | "{Nama} sudah sangat baik pada 5 dari 6 materi B. Indonesia bulan Agustus. Materi yang perlu didampingi di rumah: Cara membuat buku (70)." |
| Ada sangat kurang | "... perlu pendampingan khusus pada Pecahan (55, sangat kurang)." | "... Materi yang perlu pendampingan khusus: Pecahan (55)." |
| Hanya golongan baik di bawah target | "MTK: dapat ditingkatkan pada Desimal (85) dan Pecahan (88)." | "... Materi yang masih bisa lebih tinggi: Desimal (85) dan Pecahan (88)." |
| Izin | "Belum mengikuti 2 materi karena izin: Bagian-bagian buku dan Cara membuat buku." | "{Nama} belum mengikuti penilaian 2 materi karena izin; materi ini dapat dipelajari ulang di rumah." |
| 4+ materi bermasalah | "perlu pendampingan pada 5 dari 8 materi" + daftar di `<details>` | idem, lembut |

Label "sangat kurang" **tidak pernah** muncul di tampilan orang tua.

### 4.2 Model data: satu tabel `nilai_materi` (migrasi `010`)

Satu tabel datar (bukan dua tabel) supaya jalur sinkron sama dengan
`nilai_bulanan`. Nama materi berulang per siswa; pada 20–30 ribu baris per
sekolah ini tidak masalah.

```sql
CREATE TABLE IF NOT EXISTS nilai_materi (
  id             BIGSERIAL    PRIMARY KEY,
  nis            VARCHAR(50)  NOT NULL REFERENCES siswa(nis) ON DELETE CASCADE,
  kelas_id       BIGINT       NOT NULL REFERENCES kelas(id)  ON DELETE CASCADE,
  mapel          VARCHAR(10)  NOT NULL CHECK (mapel IN ('b_indo','mtk','ipa')),
  baris_sheet    INTEGER      NOT NULL CHECK (baris_sheet >= 7),
  bulan          VARCHAR(20)  NOT NULL,
  urutan_bulan   SMALLINT     NOT NULL CHECK (urutan_bulan BETWEEN 1 AND 12),
  tanggal        SMALLINT     CHECK (tanggal BETWEEN 1 AND 31),
  nama_materi    TEXT,                       -- dipotong 200 karakter di pembaca
  nilai          NUMERIC(5,2) CHECK (nilai BETWEEN 0 AND 100),
  status         VARCHAR(15)  CHECK (status IN
                   ('izin','sakit','kosong','tak_terbaca','di_luar_rentang')),
  disinkron_pada TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_nilai_materi UNIQUE (kelas_id, nis, mapel, baris_sheet),
  CONSTRAINT ck_nilai_atau_status CHECK (
    (nilai IS NOT NULL AND status IS NULL) OR (nilai IS NULL AND status IS NOT NULL))
);
```

`nama_materi` memakai `TEXT` dan dipotong di pembaca. Pelajaran lama:
`VARCHAR` **menolak** kelebihan, tidak memotongnya.

Ikutan wajib di migrasi (ikuti pola `001`, `009`): indeks `(kelas_id, urutan_bulan)`
dan `(nis, kelas_id)`; `ENABLE ROW LEVEL SECURITY`; kebijakan baca
`kelas_id IN (SELECT id FROM kelas)` (sama dengan `baca_nilai`); `REVOKE
INSERT, UPDATE, DELETE, TRUNCATE ...  FROM anon, authenticated`; pemicu
`tolak_lintas_sekolah` seperti pada `nilai_bulanan`; bagian pemeriksaan sesudah
migrasi dan bagian pembatalan (`DROP TABLE nilai_materi`) di akhir berkas,
seperti gaya migrasi yang ada. Migrasi harus aman diulang.

Kunci baris `baris_sheet` = nomor baris di sheet. Bila guru menyisipkan baris,
nomor bergeser, tetapi setiap sinkron menulis ulang **seluruh** baris dengan
nomor terbarunya dan **sapu** (4.4) membuang yang tidak tersentuh, jadi data
tetap benar.

### 4.3 Jalur data Apps Script (hanya `sync.js`)

Fungsi **terpisah** `sinkronkanMateri()`, dengan menu dan pemicu sendiri
(jalan sesudah `sinkronkanSemua()`, mis. 00.30). **`sinkronkanSemua()` tidak
disentuh.**

Konfigurasi baru di bagian atas `sync.js` (nilai bawaan aman, isian nyata
**tidak** dikomit):

```js
const AKTIFKAN_MATERI = false;   // true hanya untuk SD yang sudah siap
const FILE_KELAS = {};           // { '1': '<ID file Kelas 1>', '5A': '<ID>' ... }
const KAPASITAS_KELAS_KHUSUS = {};  // { '6': 26 } -- lihat Fase 4
```

Kunci `FILE_KELAS` harus sama persis dengan nilai kolom "Kelas" di Master
Rekap. Cek Kesehatan melaporkan kelas Master yang tidak punya file, dan
sebaliknya.

**Dua lapis kode** (supaya bisa diuji dengan data nyata):

1. **Fungsi murni** `bacaMateriDariTabel(tabel2D, mapel, namaKelas)`, menerima
   array 2 dimensi (hasil `getValues()`), tanpa `SpreadsheetApp`. Mengembalikan
   `{ baris, laporan }`.
2. **Pembungkus** yang membuka file (`SpreadsheetApp.openById`), membaca tiga
   sheet dengan **satu** `getDataRange().getValues()` per sheet, dan memanggil
   fungsi murni.

**Algoritma fungsi murni:**

1. Cari baris judul: baris pertama (dalam 10 baris awal) yang kolom E-nya
   "Materi" (tanpa membedakan huruf). Baris itu = baris NIS; baris berikutnya
   = nama panggilan; data mulai dua baris sesudah baris judul. Tidak ketemu →
   galat jelas yang menyebut kelas dan mapel (**bukan** kosong diam-diam).
2. Kolom siswa: mulai kolom F; ambil tiap kolom yang sel NIS-nya berbentuk
   angka (dibakukan lewat `normalNis`); **berhenti** pada sel judul yang tidak
   kosong dan bukan angka (judul "Jumlah Siswa"). Bila tak ada judul
   penutup, berhenti di kolom ke-60. Kolom yang NIS-nya kosong dan nama
   panggilannya (baris 6) juga kosong diabaikan. **Kolom yang punya nama
   panggilan tetapi NIS kosong tidak diabaikan diam-diam:** ia masuk
   `laporan.kolomTanpaNis` (dengan jumlah nilai angkanya), datanya tidak
   disimpan. NIS kembar: **kolom pertama menang**, sisanya dilaporkan.
3. Untuk tiap baris data:
   - Bulan kosong → **tidak disimpan**. Bila baris itu punya nilai atau nama,
     masuk `laporan.tanpaBulan` (sel nyasar tunggal tetap dilaporkan).
   - Bulan di luar `BULAN_AJARAN` → `laporan.bulanTakDikenal`.
   - `tanggal` = angka 1–31, selain itu `null`. `nama_materi` = teks rapi atau
     `null`, dipotong 200 karakter.
4. Klasifikasi sel (**ketat**, selaras dengan rata-rata di sheet):
   - angka sejati 0–100 → `nilai`;
   - angka di luar 0–100 → status `di_luar_rentang`, `nilai` null;
   - teks `i`, `izin` (tanpa membedakan huruf, tanpa spasi tepi) → `izin`;
   - teks `s`, `sakit` → `sakit`;
   - teks lain, **termasuk teks yang mirip angka** (`90'`, `94,5`) →
     `tak_terbaca`, dengan teks aslinya masuk laporan. Alasan: rata-rata sheet
     mengabaikan teks, dan rekonsiliasi hanya konsisten bila pembaca ikut
     mengabaikannya;
   - sel kosong → status `kosong` **hanya** bila baris itu "mayoritas terisi"
     (≥ separuh kolom siswa tidak kosong); selain itu tidak ada baris.
5. Hasil: baris `{ nis, mapel, baris_sheet, bulan, urutan_bulan, tanggal,
   nama_materi, nilai, status }`. `mapel` ∈ `b_indo`, `mtk`, `ipa`.

**Langkah sinkron (`sinkronkanMateri`):**

1. Hentikan dengan pesan jelas bila `AKTIFKAN_MATERI` false.
2. Waktu mulai dicatat (`mulai`), dipakai sebagai penanda sapu.
3. Baca `bacaMasterRekap()` (murah, lokal) untuk `roster` dan `nisValid`;
   `pastikanSekolah()` dan `kirim('kelas', ...)` yang sudah ada untuk
   mendapatkan `kelasIdMap` (idempoten). Jangan membuat jalur baca baru.
4. Untuk tiap kelas di `FILE_KELAS`: baca tiga mapel lewat pembungkus.
5. **Saring seperti `nilai_bulanan`:** hanya NIS yang ada di `nisValid` dan
   kelas yang ada di `kelasIdMap`. NIS lain **dilewati dan dilaporkan** (tidak
   boleh menyebabkan galat FK yang menggagalkan seluruh paket).
6. Kirim `nilai_materi` bertahap 400 baris dengan `onConflict`
   `kelas_id,nis,mapel,baris_sheet` dan `disinkron_pada` = `mulai`.
7. **Hanya bila seluruh paket satu kelas berhasil**, panggil sapu untuk kelas
   itu (4.4).
8. Satu kelas gagal tidak menghentikan kelas lain; ringkasan akhir menyebut
   yang gagal, dan fungsi melempar galat di akhir bila ada yang gagal (supaya
   pemicu mengirim surel, seperti `sinkronkanSemua`).
9. Batas waktu Apps Script (6 menit): bila sudah lewat 4,5 menit, berhenti rapi,
   laporkan kelas yang belum diproses, dan lempar galat.

**Cek Kesehatan Materi** (menu baru, **tanpa jaringan**, hanya baca): melaporkan
per kelas dan mapel jumlah baris tanpa nama, tanpa bulan, teks `tak_terbaca`,
nilai `di_luar_rentang`, NIS kembar, kolom bernama tanpa NIS, siswa Data Siswa
tanpa kolom, kolom yang NIS-nya tidak ada di roster Master, kelas tanpa file,
dan hasil **rekonsiliasi**
(di bawah). Laporan dibatasi 20 contoh per jenis ditambah jumlah totalnya.

**Rekonsiliasi:** untuk tiap (kelas, NIS, bulan, mapel), rata-rata `nilai`
dari data materi dibanding `Rata B. Indo`/`Rata MTK`/`Rata IPA` di Master Rekap,
toleransi 1e-6. Golongan: `cocok`; `master_kosong_padahal_ada_nilai` (cacat
rumus atau salah cocok nama); `master_tanpa_nis` (Master terisi tetapi barisnya
tanpa NIS, jadi tak bisa dicocokkan); `nilai_hilang` (Master terisi, data
materi tidak ada, sebab lain); `selisih`.
**Rekonsiliasi hanya melapor.** Ia tidak memperbaiki nilai_bulanan dan tidak
mengubah rata-rata yang tampil (lihat bagian 9).

### 4.4 Server

- `app/api/sync/route.js`: tambah `nilai_materi` ke `TABEL_DIIZINKAN`.
- `lib/sinkron-terikat.js`: tambah ke `TABEL_TERIKAT` dengan aturan **sama**
  seperti `nilai_bulanan` (NIS berawalan kode sekolah; `kelas_id` milik
  sekolah pemilik kunci; tolak kolom `id`). Tambahkan juga ke
  `ambilKonteksTerikat` agar `idKelas` terisi untuk tabel ini.
- **Aksi sapu** (cabang baru di `POST`, sebelum validasi `tabel/data/onConflict`):
  `{ aksi: 'sapu_materi', kelas_id, sebelum, jumlah_baru, paksa? }`.
  - Mode terikat: `kelas_id` wajib milik sekolah pemilik kunci, selain itu 403.
  - Hapus baris `nilai_materi` dengan `kelas_id` itu dan `disinkron_pada <
    sebelum`.
  - **Pengaman:** bila baris yang ada (termasuk yang baru ditulis) ≥ 20 dan
    `jumlah_baru` < 50% dari yang ada, **tolak (409), tidak hapus**, dan jelaskan di pesan. `paksa: true`
    hanya dikirim dari menu manual "Sinkronkan Materi (izinkan pengurangan
    besar)".
  - `jumlah_baru` 0 **tidak pernah** menyapu tanpa `paksa`.
  - Ini **satu-satunya penghapusan otomatis** di sistem. Alasan pengecualiannya
    ditulis di komentar: data ini turunan murni dari sheet, dan baris yang
    sudah tidak ada di sheet harus ikut hilang.

### 4.5 Tampilan

Aturan umum: tampil hanya bila ada data materi; tidak ada galat untuk data
kosong (bagian 3.2); mapel mengikuti `mapelSkor(mapelUntuk(jenjang))` sehingga PG
otomatis tidak tampil.

| Tempat | Perilaku |
|---|---|
| **Rapor orang tua** (`app/rapor/[token]/page.jsx`) | Kartu baru "Catatan Materi" tepat di bawah kartu Capaian Akademik. Pilihan bulan (hanya bulan berdata materi), bawaan bulan terakhir berdata. Kalimat bahasa orang tua. `narasiAkademik` **tetap** (kalimat setahun), tidak dihapus. Ikut tercetak di rapor. |
| **Telusur Satu Siswa** (`app/dashboard/wali-kelas/page.jsx`, `kepala-sekolah/page.jsx`) | Kartu "Catatan Materi" di bawah grafik Capaian Akademik, mengikuti `bulan` yang sedang dipilih di halaman. Bahasa guru. Ikut tercetak pada sasaran cetak `siswa`, **tidak** ikut laporan bulanan. |
| **Perlu Pendampingan** (`PeringatanDini` di `app/dashboard/komponen.jsx`) | Alasan "MTK 85 (target 90)" ditambah "· materi: Pecahan, Desimal" (maks 3 nama; selebihnya jumlah). Data materi kelas dimuat **malas** (hanya kelas dan bulan yang sedang dibuka), bukan untuk semua kelas. |

Akses data:
- Dasbor guru/kepala sekolah: dari peramban memakai RLS (anon key) lewat fungsi
  baru di `lib/data-dasbor.js`, **wajib `ambilSemua`** dengan `.order('id')`.
- Rapor orang tua: **hanya lewat `app/api/rapor/route.js`** (service_role),
  dan **hanya baris NIS anak itu** untuk kelas yang dipilih. Respons
  tidak boleh memuat nilai materi teman sekelas dalam bentuk apa pun.

---

## 5. Fase kerja

Ukuran: S kecil, M sedang, L besar. Urutan rilis ke sekolah: **Juwana (percobaan)
→ Pati → Kudus.** Pati baru diaktifkan setelah Fase 4 selesai dan pemilik
membereskan atau menerima temuan bagian 8.

### Fase 1 (S) Mesin aturan dan kalimat

Tujuan: seluruh aturan 4.1 sebagai fungsi murni yang teruji, **tanpa database
dan tanpa tampilan**, supaya kalimatnya bisa dinilai pemilik lebih dulu.

Berkas: `lib/catatan-materi.js` (baru), `scripts/uji-catatan-materi.mjs` (baru).

Tanda tangan yang diusulkan (boleh disesuaikan asal uji lulus):

```js
golongkanNilai(nilai, target)        // -> 'sangat_baik' | 'baik' | 'cukup' | 'sangat_kurang'
susunCatatanSiswa({ baris, mapel, bulan, target, pembaca, namaPanggilan })
// baris: nilai_materi satu siswa. pembaca: 'guru' | 'ortu'.
// -> { adaData, perMapel: [{ kunci, label, status, kalimat, kurang, dapatDitingkatkan,
//       sangatBaik, dinilai, tidakIkut, belumDinilai, tanpaNama, perluRincian }] }
alasanMateri(baris, mapel, bulan, target)   // untuk PeringatanDini: nama materi lemah, maks 3
```

Uji wajib (semua dengan fixture sintetis):
- batas golongan: 59, 60, 75, 76, 89, 90; pembulatan 74,5 / 75,5 / 89,5 / 89,49;
  target 80 dan target 70.
- semua ≥ ambang → klaim "seluruh materi"; satu `izin`, satu `sakit`, satu
  `kosong` masing-masing **mencegah** klaim itu dan memunculkan varian
  "seluruh yang dinilai".
- izin/sakit tidak dihitung sebagai nilai dan tidak pernah menjadi 0.
- ≤ 3 nama ditulis semua; ≥ 4 hanya jumlah + daftar rinci; tidak pernah sebagian.
- baris tanpa nama: label tanggal; label urutan bila tanggal kosong; nilai
  rendahnya tetap disebut; nama tidak pernah dikarang.
- seluruh baris sebulan tanpa nama → status `tanpa_nama`, tanpa kalimat materi.
- `baris` kosong / `undefined` / `null` → `adaData: false`, tidak melempar.
- mapel PG (poin) dan jenjang tanpa mapel skor → tidak ada keluaran.
- orang tua: kata "sangat kurang" tidak pernah ada dalam kalimat; guru: ada.
- nama materi dirapikan (spasi ganda, huruf awal) tanpa mengubah masukan.

Selesai bila: `node scripts/uji-catatan-materi.mjs` hijau; tidak ada berkas lain
yang berubah; **Gerbang A** lulus (bagian 6).

### Fase 2 (L) Jalur data

Tujuan: data materi masuk ke database lewat jalur terpisah yang aman,
dengan rekonsiliasi.

Berkas: `migrasi/010-nilai-materi.sql`, `sync.js`, `sync-pg.js` (hanya komentar
pengecualian), `app/api/sync/route.js`, `lib/sinkron-terikat.js`,
`scripts/uji-sinkron-materi.mjs` (baru), tambahan di `scripts/uji-sinkron-terikat.mjs`
dan `scripts/uji-sinkron.mjs`.

Uji wajib (`uji-sinkron-materi.mjs`, memuat `sync.js` di `vm` seperti
`uji-sinkron.mjs`, fixture tabel 2D sintetis):
- **kapasitas:** 25, 26, 27, dan 30 siswa; judul "Jumlah Siswa" di AF, AG, dan
  AJ; kolom kosong di antara siswa terakhir dan judul; hasil memuat **semua**
  siswa.
- header tidak ditemukan → galat bernama (kelas dan mapel), bukan hasil kosong.
- kode: `i`, `I`, `izin`, `Izin`, `s`, `sakit`, kode tak dikenal, `90'`,
  `` `100 ``, `94,5` sebagai teks → status benar; 105 → `di_luar_rentang`.
- baris tanpa nama dan nilainya **tetap tersimpan**; baris tanpa bulan **tidak
  tersimpan** tetapi dilaporkan; sel nyasar dilaporkan.
- sel kosong menjadi `kosong` hanya pada baris mayoritas terisi.
- NIS kembar: kolom pertama menang, ada peringatan.
- kolom ber-nama-panggilan tanpa NIS tetapi berisi nilai: tidak disimpan, **muncul di
  `kolomTanpaNis`** (bukan hilang diam-diam), dan tidak menggagalkan paket lain.
- NIS tak ada di `nisValid` → dilewati dan dilaporkan; **paket lain tetap terkirim**.
- rekonsiliasi: cocok pada data bersih; mendeteksi `master_kosong_padahal_ada_nilai`
  (rumus rusak) dan `master_tanpa_nis` (baris Master tanpa NIS).
- sapu: tidak dipanggil bila ada batch gagal; tidak dipanggil untuk kelas
  yang paketnya gagal; ditolak bila `jumlah_baru` < 50% atau 0 tanpa `paksa`.
- `AKTIFKAN_MATERI = false` → tidak membaca dan tidak mengirim apa pun.
- `sinkronkanSemua()` **tidak berubah perilaku**: `uji-sinkron.mjs` lama tetap lulus
  tanpa diubah (kecuali menambah kasus).
- `sync-pg.js` tidak memuat pembaca materi.
- `uji-sinkron-terikat.mjs`: baris `nilai_materi` dengan NIS atau kelas sekolah
  lain → 403; aksi sapu untuk kelas sekolah lain → 403.
- Migrasi: uji dengan Postgres sungguhan seperti `uji-cakupan-jenjang.mjs` bila
  caranya tersedia: CHECK `ck_nilai_atau_status`, `uq_nilai_materi`, RLS (wali
  kelas kelas A tidak melihat baris kelas B), dan pemicu lintas sekolah.

Selesai bila: semua uji hijau; **Gerbang B** lulus (bagian 6).

### Fase 3 (M) Tampilan

Tujuan: rapor orang tua, Telusur Satu Siswa, dan Perlu Pendampingan memakai
mesin Fase 1 dan data Fase 2.

Berkas: `lib/data-dasbor.js`, `app/api/rapor/route.js`,
`app/rapor/[token]/page.jsx`, `app/dashboard/komponen.jsx`,
`app/dashboard/wali-kelas/page.jsx`, `app/dashboard/kepala-sekolah/page.jsx`,
`app/dashboard/dasbor.module.css` (aturan cetak di blok `@media print`
paling bawah), `app/rapor/[token]/rapor.module.css`.

Uji wajib: tambahkan kasus ke `uji-tampilan-dasbor.mjs`, `uji-privasi-rapor.mjs`,
`uji-cetak-dasbor.mjs`, `uji-cetak-rapor.mjs`:
- kartu muncul dengan data; **tidak muncul sama sekali** tanpa data (tampilan
  identik dengan sebelumnya), dengan `[]`, dan saat mapel PG.
- seluruh baris tanpa nama → kartu mapel itu hilang, kalimat angka tetap ada.
- **privasi:** respons `/api/rapor` hanya memuat baris NIS anak itu; tidak ada
  nama materi dengan nilai teman; kata "sangat kurang" tidak ada di halaman
  orang tua.
- cetak: kartu ikut sasaran `siswa` dan rapor orang tua; tidak ikut laporan
  bulanan; tidak ada lembar kosong baru; grafik tercetak tidak rusak.
- lebar ponsel (390) dan desktop (1280): tidak ada teks terpotong atau meluber.
- data materi kelas dimuat malas dan lewat `ambilSemua` (uji: kelas dengan
  >1.000 baris materi terbaca utuh).

Selesai bila: build dan semua uji hijau; **Gerbang C** lulus.

### Fase 4 (S) Kapasitas kelas dan kebersihan template

Dapat dikerjakan kapan saja; wajib selesai sebelum Pati diaktifkan.

1. `sync.js` (bagian "4. Kapasitas blok"): kapasitas **per kelas** dari
   `KAPASITAS_KELAS_KHUSUS` (bawaan 25). Pesan: "Kelas X: N dari kapasitas K
   siswa." Peringatan mulai K-2; **kesalahan** (bukan peringatan) bila N > K,
   dengan petunjuk ke `docs/KELAS_LEBIH_25.md`. Perbarui uji terkait.
2. `docs/KELAS_LEBIH_25.md` (baru): prosedur melebarkan template, ditulis dari
   bagian 2.3: `Data Siswa` (rentang FILTER), `Rekap Kelas` (12 blok × N baris,
   rumus `$E$2:$E$(N+1)`; rumus larik A/B/I memakai batas bawah yang mencakup
   seluruh 12 blok: template 25 siswa memakai `$E$2:$E$301`, Pati Kelas 6 memakai
   `$E$2:$E$320`), sheet Tahfidz/Tahsin (rentang
   `$B$7:$B$(6+N)`), sheet mapel (kolom siswa dan, untuk N ≥ 27, sisipkan satu
   kolom sebelum "Jumlah Siswa"; perbarui rentang `MATCH`/`INDEX` rumus J/K/L),
   Master Rekap (rentang IMPORTRANGE kelas itu). Cantumkan: **lembar Grafik
   dan rumus IMPORTRANGE Master belum diperiksa**; langkah itu harus
   dikonfirmasi pemilik dari file Pati Kelas 6 sebelum dokumen dianggap final.
   Akhiri dengan "jalankan Cek Kesehatan Materi; rekonsiliasi harus bersih".
3. Dokumen yang sama memuat daftar periksa rumus rusak umum (rujukan baris
   salah seperti `$E994` pada baris ke-100) dan cara menemukannya lewat
   rekonsiliasi.

Selesai bila: uji sinkron hijau, dokumen ditinjau manajer.

### Fase 5 (M) Ringkasan materi sekelas (menyusul)

**Dimulai atas keputusan manajer dan pemilik; rincian mengikat ada di bagian 14
(bagian 14 menang bila berbeda dari paragraf ini).** Spesifikasi ringkas awal:
untuk satu kelas, bulan, dan mapel, daftar materi bernama dengan persentase
siswa di bawah target (dibulatkan; hanya bila ≥ 5 siswa dinilai); tampil di
dasbor wali kelas dan kepala sekolah saja (tidak di rapor orang tua). Materi
berulang antar bulan hanya dicocokkan bila nama ternormalisasi **persis sama**
(atau No Modul sama, bila terisi); selain itu diperlakukan terpisah. Rincian
disusun manajer setelah Fase 3.

> **Usang (catatan Fase 6):** kalimat "Materi berulang antar bulan hanya
> dicocokkan bila nama ... persis sama (atau No Modul sama ...)" **dibatalkan**
> di bagian 14.1: Fase 5 tidak mencocokkan materi antarbulan, dan "No Modul"
> tidak tersimpan di `nilai_materi`. Yang mengikat: bagian 14.

---

## 6. Gerbang QC (dijalankan manajer)

Pelaksana **tidak menyatakan fase selesai**; manajer yang menyatakan setelah
gerbangnya lulus. PR tidak digabung sebelum itu.

### Daftar periksa umum tiap PR

- [ ] `npm run build` lulus; semua skrip uji fase itu dijalankan dan keluarannya
      ditempel di laporan (bukan sekadar "lulus").
- [ ] Tidak ada berkas di luar daftar fase; tidak ada pustaka baru.
- [ ] Tidak ada data nyata siswa di berkas mana pun (cari nama, NIS, nomor WA).
- [ ] Komentar berbahasa Indonesia, menjelaskan *mengapa*.
- [ ] `sinkronkanSemua()` tidak berubah (diff kosong atau hanya penyesuaian peringatan Fase 4).
- [ ] Setiap uji punya kasus yang **gagal bila fiturnya dirusak** (manajer
      merusak satu aturan sengaja dan memastikan ujinya merah).
- [ ] Penyimpangan dari dokumen ini dilaporkan, tidak disembunyikan.

### Gerbang A (sesudah Fase 1): persetujuan kalimat

Manajer menjalankan `lib/catatan-materi.js` pada **data nyata** pemilik (zip
Juwana dan Pati yang diunggah ulang ke chat manajer; diubah menjadi
fixture sementara di luar repo) dan menunjukkan ke pemilik contoh keluaran
**guru dan orang tua** untuk: siswa semua ≥ 90, siswa dengan satu materi cukup,
siswa dengan izin, bulan yang seluruhnya tanpa nama, dan baris tanpa nama.
**Fase 2 tidak dimulai sebelum pemilik menyetujui kalimat.**

### Gerbang B (sesudah Fase 2): data nyata

Manajer mengubah sheet nyata menjadi tabel 2D, menjalankan **fungsi murni**
pembaca dari PR, lalu memeriksa:
- Juwana: rekonsiliasi **839 dari 839 cocok**, nol selisih.
- Pati: **1.365 cocok dan tepat 15 selisih** dengan sebab benar: 6 kali
  `master_kosong_padahal_ada_nilai` (Kelas 2 dan 3) dan 9 kali `master_tanpa_nis`
  (5A, siswa ke-4); siswa itu juga muncul di `kolomTanpaNis` dengan 27 nilai
  di B. Indonesia.
- Pati Kelas 6: 26 siswa terbaca lengkap; kolom statistik AG/AF ditangani.
- Kelima kelompok temuan bagian 2.2 muncul di Cek Kesehatan Materi dengan
  jumlah yang cocok dengan bagian 2.2 (tanpa nama, tanpa bulan, teks aneh,
  NIS kembar, nyasar, kolom tanpa NIS).
- Jumlah baris `nilai_materi` per kelas masuk akal terhadap bagian 2.5.

### Gerbang C (sesudah Fase 3): tampilan

Manajer menjalankan halaman jadi dengan data fixture, memeriksa tangkapan layar
ponsel dan desktop (rapor orang tua, Telusur, Perlu Pendampingan, hasil cetak),
dan memastikan uji privasi dan cetak hijau. Pemilik meninjau satu rapor nyata
di Juwana sebelum Pati diaktifkan.

---

## 7. Risiko

| Risiko | Pengaman |
|---|---|
| Penghapusan otomatis (sapu) menghapus data bila baca sheet gagal | Sapu hanya setelah seluruh paket kelas sukses; tolak bila baris baru < 50% atau 0; `paksa` hanya manual. |
| Salah kunci siswa (rumus sheet memakai nama panggilan, bukan NIS) | Pembaca memakai NIS; rekonsiliasi menangkap siswa yang rata-ratanya tidak cocok. |
| Pembaca bergantung pada rentang kolom tetap | Larangan bagian 2.1; uji 25/26/27/30 siswa dan judul bergeser. |
| Siswa tanpa NIS menggagalkan paket (FK) atau hilang diam-diam | Penyaringan `nisValid`, `kolomTanpaNis`, uji. |
| Kegagalan materi menghentikan sinkron nilai | Fungsi dan pemicu terpisah; `sinkronkanSemua()` tidak disentuh. |
| Data materi bocor ke orang tua lain | Hanya lewat `/api/rapor`, hanya NIS anak itu; uji privasi. |
| Kalimat keliru menyebut "paham semua" saat ada izin/kosong | Aturan 4.1 + uji. |
| Query >1.000 baris terpotong diam-diam | `ambilSemua` + uji >1.000 baris. |
| Nama materi sangat panjang ditolak database | Kolom `TEXT`, dipotong 200 karakter di pembaca. |
| Spreadsheet berubah bentuk (judul "Materi" pindah) | Galat bernama, bukan hasil kosong. |

---

## 8. Tugas pemilik (bukan kode)

Tidak menghambat Fase 1–3, tetapi memengaruhi ketepatan data nyata:

1. **Pati Kelas 2 dan Kelas 3:** sel `J100`, `K100`, `L100` di sheet Rekap
   Kelas menunjuk `$E994`/`$H994`. Ubah menjadi `$E100`/`$H100` (samakan dengan
   rumus di bawah dan atasnya). Setelah itu rata-rata Oktober siswa ke-24 muncul.
2. **Pati Kelas 5A:** (a) Data Siswa memuat satu siswa dua kali (NIS sama);
   hapus baris kembar. (b) Siswa ke-4 (Data Siswa baris 5) **belum punya NIS**;
   isi, kalau tidak ia tidak tersimpan di database dan tidak punya rapor.
3. **Pati Kelas 3 Matematika baris 9–12** dan **Kelas 6 B. Indonesia baris 34:**
   kolom Bulan kosong sehingga nilainya tidak masuk rata-rata mana pun.
   Isi bulannya.
4. **Pati Kelas 2 B. Indonesia:** sel `AA21` (`90'`) dan `P32` (`` `100 ``)
   adalah teks, bukan angka; ketik ulang sebagai angka.
5. **Nama materi kosong:** Juwana Kelas 4 B. Indonesia baris 7–8, Juwana Kelas 3
   B. Indonesia baris 42–43, Pati 5B B. Indonesia baris 35. Isi namanya agar
   masuk catatan.
6. Isi `FILE_KELAS` di Apps Script Master Rekap tiap sekolah (ID file kelas).
   **Jangan dikomit ke GitHub.**
7. Jalankan `migrasi/010-nilai-materi.sql` di Supabase SQL Editor setelah PR
   Fase 2 disetujui manajer.
   *(Usang, catatan Fase 6: migrasi 009 dan 010 sudah diterapkan ke produksi
   oleh manajer atas izin pemilik, bagian 15.1. Tidak perlu dijalankan lagi.)*
8. Kebiasaan yang membantu: isi kolom Tgl dan nama materi pada setiap
   penilaian; kolom No Modul (opsional) menjadi kunci pencocokan materi antar
   bulan di Fase 5.

---

## 9. Di luar cakupan

- Mengubah rumus `Rekap Kelas` atau Master Rekap.
- Menghitung `rata_*` di `nilai_bulanan` dari `nilai_materi`. (Mungkin
  kelak, sesudah data materi terbukti stabil; itu menghapus titik rapuh
  rumus sheet, tetapi bukan sekarang.)
- PG dan TK (nilai per materi 0–100 hanya ada di SD).
- Perubahan isi pengingat WhatsApp wali kelas.
- Teks buatan model bahasa; semua kalimat berbasis aturan.
- Menyeragamkan istilah seperti PTS/PAS/Ulangan yang diketik sebagai nama materi
  (ditampilkan apa adanya; keputusan menyusul bila mengganggu).
- Rapor PDF dari sheet `Grafik Siswa` (tidak mendapat kalimat ini).

---

## 10. Format laporan pelaksana (tiap PR)

1. **Ringkasan** satu paragraf: apa yang dikerjakan, apa yang tidak.
2. **Berkas yang berubah**, satu baris per berkas dengan alasannya.
3. **Perintah dan keluaran** build dan tiap skrip uji (ditempel).
4. **Penyimpangan** dari dokumen ini, dan alasannya. Kosong bila tidak ada.
5. **Pertanyaan terbuka** untuk manajer atau pemilik.
6. **Langkah pemilik** yang muncul dari PR ini (migrasi, konfigurasi), urut.
7. Pernyataan eksplisit: "tidak ada data nyata siswa di PR ini" dan
   "`sinkronkanSemua()` tidak berubah" (atau penjelasannya).

---

## 11. Putaran revisi Fase 1 (hasil QC manajer dan Gerbang A)

Dicatat oleh manajer setelah PR Fase 1 diperiksa dan modulnya dijalankan pada
data nyata Juwana dan Pati (fixture sementara di luar repo). Bagian ini
**mengikat** pelaksana sama seperti bagian 4.1.

### 11.1 Hasil pemeriksaan

- 77 dari 77 pemeriksaan pelaksana lolos; 10 mutasi tambahan dari manajer
  (batas golongan, pembulatan, izin dianggap nol, label guru bocor ke orang tua,
  urutan, ambang tanpa target, dsb.) semuanya tertangkap uji. Hanya dua berkas
  berubah; `sinkronkanSemua()` tidak disentuh; tidak ada data siswa di PR.
- Dijalankan pada seluruh kombinasi siswa × mapel × bulan (865 Juwana, 1.424
  Pati): **0 galat, 0 teks sampah** ("undefined", "NaN", "null"), dan kata
  "sangat kurang" **tidak pernah** sampai ke versi orang tua.
- Namun data nyata memperlihatkan tiga pola yang belum tertangani dengan baik:

| Pola di data nyata | Juwana | Pati |
|---|---|---|
| Kelompok kelas × mapel × bulan yang memuat **nama materi sama di lebih dari satu baris** | 26 dari 91 | 13 dari 65 |
| Baris dengan **nama materi lebih dari 60 huruf** (terpanjang 135); sebagian berkoma atau berkurung, ada yang kurungnya tak seimbang | 96 dari 699 | 15 dari 401 |
| Siswa × mapel × bulan yang **seluruh selnya kosong** (tanpa nilai, izin, maupun sakit) | 24 dari 865 | 53 dari 1.424 |

### 11.2 Perubahan wajib (Putaran revisi 1)

**R1. Label kembar diberi nomor.** Bila dalam satu mapel dan bulan ada dua
baris atau lebih yang tampil dengan label yang sama (tanpa membedakan huruf
besar-kecil; berlaku untuk nama materi maupun label "penilaian tgl …"), tiap
baris itu diberi akhiran `, ke-N` (N = urutan di antara label yang sama, mulai
1, menurut `baris_sheet`). Label yang unik **tidak** diberi akhiran. Contoh:
`Penjumlahan rumpang tanpa menyimpan, ke-2 (80)`. Berlaku sama untuk
`susunCatatanSiswa` dan `alasanMateri` (satu fungsi bersama, jangan ditulis dua
kali). Ini menjawab pertanyaan pelaksana soal tanggal sama: ya, dan diperluas
ke semua label kembar karena data nyata menunjukkan materi bernama sama
memang sering dinilai berulang.

**R2. Nama panjang tidak masuk kalimat.** Nama disebut di dalam kalimat hanya
bila jumlahnya ≤ 3 **dan** tidak ada nama dalam daftar itu yang lebih dari 60
huruf (setelah `rapikanNamaMateri`). Jika tidak, kalimat hanya memuat jumlah
dan daftar lengkap masuk `rincian` (aturan "semua atau jumlah saja" tetap
terjaga). `rapikanNamaMateri` juga merapatkan spasi di dalam kurung
(`( segitiga` → `(segitiga`, `lingkaran )` → `lingkaran)`). Berlaku untuk
guru, orang tua, dan `alasanMateri`. Untuk orang tua, bila ada nama panjang di
antara materi yang perlu didampingi, seluruh golongan "kurang" memakai satu
kalimat jumlah (bentuk yang sama dengan kasus > 3 nama), bukan dipecah per
golongan.

**R3. "Belum dinilai" tidak boleh berdiri sendiri.** Bila satu siswa pada satu
mapel dan bulan tidak punya nilai **dan** tidak punya izin/sakit (semua
kosong, atau hanya kosong ditambah teks tak terbaca), hasilnya berstatus
`tanpa_nilai` tanpa kalimat, untuk guru maupun orang tua. Alasannya: bulan
seperti itu juga tidak punya rata-rata bulanan, jadi kalimat "N materi belum
dinilai" hanya menambah kebisingan dan membuat orang tua cemas tanpa dasar.
Kalimat "N materi belum dinilai" tetap boleh muncul **sebagai pelengkap**
bila siswa punya setidaknya satu nilai atau satu izin/sakit.

**R4. Gaya kalimat orang tua versi ringkas (B): DISETUJUI pemilik.**
Versi lama mengulang "Ananda … materi Matematika bulan Agustus" di tiap
kalimat (terpanjang 602 huruf). Aturan baru:

- Nama mapel dan bulan disebut **sekali**, sebagai awalan kalimat pertama
  (`{Mapel} bulan {Bulan}: `). Kalimat berikutnya tidak mengulang nama anak,
  mapel, maupun bulan.
- **Syarat pemilik: orang tua harus bisa tahu pada materi apa.** Karena itu
  nama selalu tersedia: di dalam kalimat bila ≤ 3 nama dan tak ada yang
  lebih dari 60 huruf (R2); jika tidak, kalimat memuat jumlah **dan** daftar
  lengkap ada di `rincian`. Tiap entri `rincian` mendapat bidang baru
  `terlihat` (boolean). Untuk orang tua: golongan "perlu didampingi" dan
  izin/sakit `terlihat: true` (ditampilkan langsung sebagai daftar, tidak
  dilipat); golongan "masih bisa lebih tinggi" `terlihat: false` (dilipat).
  Untuk guru semua `terlihat: false` (perilaku guru tidak berubah).
- Kalimat guru tidak berubah selain R1–R3.

Bentuk kalimat orang tua (tepat seperti ini; `{nm}` = nama panggilan):

| Situasi | Kalimat |
|---|---|
| Seluruh materi sangat baik, tanpa izin/sakit/kosong | `{nm} sudah memahami seluruh materi {Mapel} bulan {Bulan}.` (tanpa awalan) |
| Seluruh yang dinilai sangat baik, tetapi ada izin/sakit/kosong | `{Mapel} bulan {Bulan}: {nm} sudah sangat baik pada seluruh materi yang dinilai (n dari N).` |
| Sebagian sangat baik | `{nm} sudah sangat baik pada {sb} dari {dinilai} materi.` |
| Sangat kurang, ≤ 3 nama pendek | `Perlu pendampingan khusus: A (50) dan B (45).` |
| Cukup, ≤ 3 nama pendek | `Perlu didampingi di rumah: A (70).` |
| Golongan kurang (sangat kurang + cukup) lebih dari 3 atau ada nama panjang | `Perlu didampingi di rumah pada {n} dari {N} materi, daftarnya di bawah.` + rincian `terlihat: true` |
| Golongan baik, ≤ 3 nama pendek | `Masih bisa lebih tinggi: A (80) dan B (88).` |
| Golongan baik, lebih dari 3 atau ada nama panjang | `Masih bisa lebih tinggi pada {n} materi.` + rincian `terlihat: false` |
| Izin atau sakit, ≤ 3 nama pendek | `Belum mengikuti penilaian karena izin: A dan B; dapat dipelajari ulang di rumah.` (idem `sakit`) |
| Izin atau sakit, lebih dari 3 atau ada nama panjang | `Belum mengikuti penilaian {n} materi karena izin; dapat dipelajari ulang di rumah.` + rincian `terlihat: true` |
| Kosong (hanya sebagai pelengkap, lihat R3) | `{n} materi belum dinilai.` |

Awalan `{Mapel} bulan {Bulan}: ` dipasang di depan kalimat pertama yang
dihasilkan, apa pun bentuknya (kecuali baris pertama tabel, yang sudah memuat
mapel dan bulan). Kata "sangat kurang" dan label golongan dalam kurung tetap
tidak pernah muncul di versi orang tua.

### 11.3 Uji tambahan wajib untuk R1–R4

Fixture sintetis (tanpa data nyata) yang meniru pola di 11.1: tiga baris
bernama sama dengan nilai 80; dua baris bernama sama dengan nilai berbeda di
dua golongan berbeda; dua baris tanpa nama dengan tanggal sama; satu daftar
berisi nama 61 huruf (jatuh ke jumlah) dan nama tepat 60 huruf (tetap
disebut); nama berkurung dengan spasi di dalam; semua sel kosong (tanpa
kalimat), semua kosong ditambah teks tak terbaca (tanpa kalimat), hanya izin
(tetap berkalimat), satu nilai dengan sisanya kosong (berkalimat). Untuk R4: setiap
baris tabel kalimat orang tua diuji dengan kalimat persis; nama bulan muncul
paling banyak sekali per mapel; `terlihat` benar untuk "perlu didampingi" dan
izin/sakit, salah untuk "masih bisa lebih tinggi"; "sangat kurang" tak pernah
muncul. Tiap aturan baru harus punya setidaknya satu mutasi yang membuat ujinya
gagal.

### 11.4 Dampak ke fase lain

- **Fase 3:** kartu Catatan Materi per mapel hanya tampil bila siswa itu
  **punya rata-rata bulanan terisi** untuk mapel dan bulan tersebut (sumbernya
  `nilai_bulanan`), supaya kartu tidak pernah muncul di bulan tanpa nilai.
- **Fase 2:** tidak berubah. Urutan `baris_sheet` harus tetap menjadi dasar
  penomoran "ke-N" dan "penilaian ke-n", jadi kolom itu wajib stabil dan terurut.
- **Pertanyaan pelaksana soal "MTK" atau "Matematika":** pakai `label` lengkap
  ("Matematika") di semua kalimat, sama seperti halaman rapor yang sudah
  memakai `label`; `pendek` hanya untuk ruang sempit seperti sumbu grafik.

### 11.5 Keputusan pemilik pada Gerbang A

1. Kalimat guru: **disetujui** (bentuk bagian 4.1 dengan R1–R3).
2. Kalimat orang tua: **gaya B (ringkas)** dengan syarat nama materi dapat
   dibaca (R4).
3. Materi kembar: **diberi nomor "ke-N"** (R1), tidak digabung.

Dengan ini Gerbang A dinyatakan lulus pada tingkat kalimat. Fase 1 dinyatakan
**selesai oleh manajer** setelah revisi R1–R4 lolos QC. Fase 2 boleh dimulai
sekarang dan berjalan bersamaan dengan revisi, karena bentuk baris data
(`nilai_materi`) tidak berubah.

### 11.6 Status: Fase 1 SELESAI

Dinyatakan selesai oleh manajer setelah revisi 1 (R1–R4) dan R5 lolos QC.
PR Fase 1: HanfaEdu/LHM#42, commit akhir `ccf5b5d`.

- 145 dari 145 pemeriksaan pelaksana lolos; mutasi manajer terhadap R1–R5
  semuanya tertangkap (satu mutan setara, `repeat(0)`, memang tidak mengubah
  perilaku).
- Data nyata (865 kombinasi Juwana, 1.424 Pati): 0 galat, 0 pelanggaran;
  kombinasi `tanpa_nilai` (24 dan 53) persis sama dengan kombinasi yang
  seluruh selnya kosong; kalimat orang tua terpanjang turun dari 602 ke 428
  huruf.
- Hanya `lib/catatan-materi.js` dan `scripts/uji-catatan-materi.mjs` yang
  berubah; `sinkronkanSemua()` tidak disentuh; tidak ada data pribadi.
- Belum teruji pada data nyata: bulan yang seluruh namanya kosong **tetapi
  ada nilainya** (di data nyata, bulan tanpa nama selalu juga tanpa nilai);
  hanya diuji dengan data buatan. Perhatikan lagi di Gerbang B dan C.
- Catatan kecil untuk Fase 3: kalimat orang tua yang diawali golongan "perlu"
  memuat dua tanda titik dua berurutan ("B. Indonesia bulan Juli: Perlu
  didampingi di rumah: …"). Tidak salah, hanya kurang rapi; boleh dirapikan di
  tampilan tanpa mengubah modul.

Tahap berikutnya: Fase 2 (sudah dapat berjalan), lalu Fase 3 yang memakai
modul ini. PR #42 digabung ke `main` oleh pemilik sebelum Fase 3 dimulai.

---

## 12. Gerbang B (Fase 2): hasil pemeriksaan manajer

PR Fase 2: HanfaEdu/LHM#43, commit `22de2e1`. Pembaca `bacaMateriDariTabel` dan
`rekonsiliasiMateri` dijalankan pada tabel 2D hasil ubahan file kelas dan
Master Rekap nyata Juwana dan Pati (di luar repo), lalu dibandingkan dengan
ekstraksi independen (skrip Python terpisah milik manajer).

### 12.1 Yang lulus

- **Uji:** `uji-sinkron-materi` 162, `uji-sinkron-terikat` 92, `uji-sinkron` 24
  pemeriksaan lolos, termasuk migrasi 010 di Postgres 16 sungguhan (CHECK,
  UNIQUE, RLS per peran, pemicu lintas sekolah, hak tulis peramban, cascade).
  `npm run build` hijau; `uji-tampilan-dasbor` (yang belum selesai di laporan
  pelaksana) lulus; skrip uji lain yang gagal di lingkungan manajer gagal
  juga di `main` (butuh peramban/server build), jadi bukan akibat PR ini.
- **Mutasi manajer:** 18 kesalahan sengaja (aturan mayoritas, kolom kembar,
  teks mirip angka, `disinkron_pada`, sapu tanpa baris / separuh / paksa /
  cek kelas sekolah / `<` vs `<=` / masa depan, baris tanpa bulan, paket gagal
  tetap menyapu, `nilai_materi` tak dicek baris, pembaca disalin ke PG)
  semuanya tertangkap uji.
- **Keterpisahan:** `sinkronkanSemua`, `sinkronkanDariMaster`, `bacaMasterRekap`,
  `kirim` identik byte demi byte dengan `main`; `sync-pg.js` hanya bertambah
  komentar; tidak ada data pribadi di PR.
- **Pembaca vs ekstraksi independen:** nilai dan status identik pada seluruh
  sel; satu-satunya perbedaan adalah yang disengaja (sel kosong di baris yang
  bukan mayoritas tidak disimpan; kolom NIS kembar memakai kolom pertama;
  spasi ganda pada nama dirapatkan; NIS berangka nol di depan dipertahankan).
  Tidak ada kunci `(kelas, nis, mapel, baris_sheet)` kembar dalam satu
  pengiriman.
- **Juwana:** rekonsiliasi **839 cocok, nol selisih**.
- **Pati:** 1.374 cocok, **6** `master_kosong_padahal_ada_nilai` (Kelas 2 dan 3,
  Oktober, tiga mapel) dan **9** `master_tanpa_nis` (5A), nol `selisih`, nol
  `nilai_hilang`. Angka cocok 1.374 = 1.365 + 9 karena siswa kembar di Master
  5A terhitung dua kali; sebab-sebabnya sama dengan bagian 2.4.
- **Kelas 6 Pati:** 26 siswa terbaca; judul penutup ditemukan pada semua kelas.
- **Temuan sel** sama persis dengan bagian 2.2: 2 teks di sel nilai (AA21,
  P32), 3 NIS kembar dan 3 kolom tanpa NIS di 5A (27 nilai angka di B. Indonesia),
  2 sel nyasar di 5B, nama materi kosong 1 (Pati 5B) dan 4 (Juwana), baris
  tanpa Bulan di Kelas 3 Matematika dan Kelas 6 B. Indonesia.

### 12.2 Satu perbaikan wajib (R-F2-1)

Cek Kesehatan Materi melaporkan **13** baris tanpa Bulan di Pati padahal
bagian 2.2 menghitung **5**. Selisih 8 berasal dari Kelas 6 IPA baris 10-17:
baris itu hanya berisi nama materi, tanpa satu pun nilai siswa dan tanpa
Bulan (tampaknya daftar rencana materi), tetapi dilaporkan dengan keterangan
"TIDAK masuk rata-rata bulan mana pun" -- menyesatkan, karena tidak ada nilai
yang terbuang.

Aturan yang benar di `bacaMateriDariTabel` (pelaporan `tanpaBulan` dan `nyasar`):
- baris tanpa Bulan dan **tanpa satu pun sel siswa terisi** (walau bernama):
  **tidak dilaporkan** sebagai `tanpaBulan` maupun `nyasar`;
- baris tanpa Bulan dengan tepat satu sel siswa terisi dan tanpa nama: `nyasar`;
- baris tanpa Bulan dengan sel siswa terisi lainnya: `tanpaBulan` (seperti sekarang).
Tidak ada yang tersimpan dari baris tanpa Bulan, sebelum maupun sesudah
perubahan. Tambahkan uji untuk ketiga keadaan dan satu mutasi. Setelah
perbaikan, jumlah `tanpaBulan` Pati harus 5 (manajer memverifikasi ulang
dengan data nyata). Perbaikan ini juga satu-satunya syarat sebelum Fase 2
dinyatakan selesai.

### 12.3 Urutan pengaktifan (tugas pemilik, setelah Fase 2 dinyatakan selesai)

1. Gabungkan PR Fase 2 ke `main` (Vercel menerbitkan; aman, tabel dan aksi
   baru belum dipakai siapa pun).
2. Jalankan `migrasi/010-nilai-materi.sql` di Supabase SQL Editor, lalu
   empat pemeriksaan di akhir berkas (hasil harus: `true`, `0`, `1`, `0`).
   *(Usang, catatan Fase 6: sudah diterapkan ke produksi, bagian 15.1; lewati
   langkah ini. Urutan yang berlaku sekarang ada di
   `docs/PANDUAN_AKTIVASI_MATERI.md`.)*
3. Perbarui `sync.js` di Apps Script tiap sekolah (prosedur sama dengan
   `docs/LAYANAN_WA.md` bagian 2); isi `FILE_KELAS` (ID file kelas, **tidak
   dikomit**). Biarkan `AKTIFKAN_MATERI = false`.
4. Jalankan menu **Cek Kesehatan Materi** (hanya membaca). Sebelum sheet
   dibetulkan, hasil yang wajar: Juwana hanya "nama materi kosong: 4"; Pati
   persis daftar di 12.1 (dengan 5 baris tanpa Bulan setelah R-F2-1). Betulkan
   sheet sesuai bagian 8; ulangi sampai bersih atau sisanya dipahami.
5. Ubah `AKTIFKAN_MATERI = true`, jalankan **Sinkronkan Materi** sekali dari
   menu, periksa log (jumlah siswa dan baris per kelas), lalu pasang pemicu
   harian di jam sesudah jendela `sinkronkanSemua`.

Data materi belum tampil di aplikasi sampai Fase 3; mengaktifkan lebih awal
tidak berbahaya, hanya mengisi tabel.

### 12.4 Status: Fase 2 SELESAI

Dinyatakan selesai oleh manajer setelah R-F2-1 lolos QC. PR Fase 2:
HanfaEdu/LHM#43, commit akhir `e05506b`, digabung ke `main` (commit
gabungan `228179a`).

- **Uji pelaksana, dihitung ulang manajer:** `uji-sinkron-materi` 167,
  `uji-sinkron` 24, `uji-sinkron-terikat` 92, `uji-sinkron-pg` 18, nol gagal.
  Pada `main` hasil gabungan, ditambah `uji-catatan-materi` 145: semuanya
  lolos.
- **Perubahan R-F2-1:** satu syarat di `bacaMateriDariTabel`
  (`terisi > 0 || nama` menjadi `terisi > 0`) beserta lima pemeriksaan baru.
  Hanya `sync.js` dan `scripts/uji-sinkron-materi.mjs` yang berubah.
- **Mutasi manajer:** mengembalikan syarat lama (2 pemeriksaan merah),
  melepas `!nama` dari penanda nyasar (1 merah), dan melepas `continue`
  setelah laporan tanpa Bulan (1 merah). Semuanya tertangkap.
- **Data nyata:** Pati `tanpaBulan` turun dari 13 menjadi **5**, sel nyasar
  tetap 2, dan semua angka lain tidak bergeser (rekonsiliasi 1.374 cocok / 6 /
  9 / 0 / 0; teks di sel 2; NIS kembar 3; kolom tanpa NIS 3; nama materi kosong
  1). Juwana tetap **839 dari 839**, nama materi kosong 4.
- **Belum dapat diuji di sini:** waktu jalan sebenarnya di Apps Script
  (penjaga 270 detik sudah ada) dan rumus Master Kelas 6 Pati yang memakai
  IMPORTRANGE. Keduanya dibuktikan pemilik pada langkah 4 dan 5 bagian 12.3,
  dengan membaca log.

Tahap berikutnya: **Fase 3 (bagian 13)**. Langkah pengaktifan pemilik
(bagian 12.3) tidak menghalangi Fase 3, tetapi tampilan baru terlihat bila
tabel sudah terisi.

---

## 13. Fase 3 (tampilan): ketentuan rinci dari manajer

Bagian ini **mengikat** dan melengkapi bagian 4.5 dan 5 (Fase 3). Bila
bertentangan, bagian 13 menang.

### 13.1 Titik awal

- Cabang baru dari `main` yang sudah memuat PR #42 (modul) dan #43 (jalur data)
  serta dokumen ini. Jangan menyentuh `lib/catatan-materi.js`, `sync.js`,
  `sync-pg.js`, `migrasi/`, `app/api/sync/route.js`. Bila modul ternyata
  perlu diubah, **berhenti dan laporkan**; manajer yang memutuskan.
- Di produksi tabel `nilai_materi` mungkin **belum ada** (migrasi 010 dijalankan
  pemilik belakangan) atau **kosong**. Fase 3 harus aman pada keduanya:
  galat "relation does not exist" atau hasil `[]` berarti kartu tidak
  tampil dan halaman tidak berubah sedikit pun, tanpa pesan galat untuk
  pengguna. Ada uji untuk dua keadaan itu.

### 13.2 Masukan modul

- `baris` = baris `nilai_materi` apa adanya milik **satu siswa** (kolom
  `mapel`, `baris_sheet`, `bulan`, `tanggal`, `nama_materi`, `nilai`,
  `status`). Modul yang menyaring mapel dan bulan; jangan menyaring ulang
  dengan aturan sendiri.
- `bulan` memakai tulisan bulan yang sama dengan `nilai_bulanan`; `target` =
  target kelas bulan itu, dari sumber yang sama dengan grafik Capaian
  Akademik (`ambangSangatBaik` dihitung modul); `namaPanggilan` = nama
  panggilan anak yang sudah dipakai halaman rapor.
- `mapel` = `mapelUntuk(jenjang)`. PG otomatis tidak menghasilkan apa pun
  (`adaData: false`); jangan menambah kasus khusus PG.

### 13.3 Syarat tampil (bagian 11.4, dipertegas)

Modul tidak mengetahui `nilai_bulanan`; **tampilan yang menyaring**. Kartu
mapel tertentu hanya muncul bila siswa itu punya rata-rata bulanan **terisi**
untuk mapel dan bulan yang sama (kunci `rata_b_indo`, `rata_mtk`, `rata_ipa`
pada `perMapel[].kunci`). Bulan tanpa nilai bulanan tidak muncul di pilihan
bulan. Bila setelah penyaringan tidak ada mapel tersisa, **seluruh kartu
tidak dirender**.

### 13.4 Rapor orang tua

- Pembaca `'ortu'`. Satu kartu "Catatan Materi" tepat di bawah Capaian
  Akademik; satu paragraf per mapel (`kalimat` apa adanya).
- `rincian[]`: butir dengan `terlihat: true` **ditampilkan langsung** sebagai
  daftar di bawah kalimat (kalimat memang menunjuk "daftarnya di bawah").
  Butir `terlihat: false` ada dalam lipatan `<details>` bertulisan "Lihat
  daftar materi".
- **Cetak:** hanya butir `terlihat: true` ikut tercetak; lipatan
  `terlihat: false` tidak dicetak. Tidak ada lembar kosong baru dan grafik
  tercetak tidak rusak (uji cetak rapor yang sudah ada tetap hijau).
- Pilihan bulan: hanya bulan yang punya baris materi **dan** nilai bulanan
  (bagian 13.3); bawaan = bulan terakhir yang memenuhi.
- **Privasi (wajib diuji):** `app/api/rapor/route.js` hanya mengembalikan
  baris `nilai_materi` untuk NIS anak itu pada kelas yang dipilih, hanya
  kolom yang dibutuhkan modul. Tidak ada jumlah atau nama materi dari teman
  sekelas dalam bentuk apa pun. Kata "sangat kurang" tidak boleh ada
  di halaman orang tua (modul sudah menjamin untuk `'ortu'`; tetap diuji pada
  halaman jadi). `catatan` (urusan guru) tidak pernah ditampilkan ke orang tua.
- Kalimat tidak diubah-ubah di tampilan. Dua tanda titik dua berurutan pada
  beberapa kalimat (bagian 11.6) **dibiarkan**; tidak wajib dirapikan.

### 13.5 Telusur Satu Siswa (wali kelas dan kepala sekolah)

- Pembaca `'guru'`; `bulan` mengikuti bulan yang sedang dipilih di halaman.
  `catatan` (mis. "belum diberi nama") **ditampilkan** untuk guru.
- Data dimuat **malas**: hanya saat siswa dibuka, lewat `ambilSemua` dengan
  `.order('id')`, ditapis `kelas_id` dan `nis` siswa itu. Tidak ada
  pemuatan semua kelas saat halaman dibuka.
- Cetak: ikut sasaran cetak `siswa`; **tidak** ikut laporan bulanan.

### 13.6 Perlu Pendampingan

- Alasan sekarang mis. "MTK 85 (target 90)" ditambah " · " lalu `teks` dari
  `alasanMateri(...)` (mis. "materi: Pecahan, Desimal" atau "5 materi belum
  sangat baik"). Bila `alasanMateri` mengembalikan `null`, **alasan tidak
  berubah**.
- Data materi dimuat malas per kelas dan bulan yang sedang dibuka, lewat
  `ambilSemua`. Gagal memuat = alasan tetap seperti semula, tanpa pesan galat.
- Hanya tambahan di baris alasan; jangan mengubah aturan siapa yang masuk
  daftar.

### 13.7 Uji tambahan wajib (di luar daftar bagian 5 Fase 3)

1. Tabel belum ada / galat basis data / `[]` -> halaman identik dengan
   sebelum Fase 3 (kartu tidak ada, tidak ada pesan galat).
2. Materi ada tetapi nilai bulanan mapel itu kosong -> kartu mapel itu tidak
   muncul; mapel lain tetap.
3. `terlihat: true` tampil langsung, `terlihat: false` dalam lipatan;
   tercetak sesuai bagian 13.4.
4. `/api/rapor`: dengan dua siswa sekelas berisi materi, respons siswa A tidak
   memuat satu pun baris atau nama milik siswa B; token siswa A tidak bisa
   membaca kelas lain.
5. Pada tiap uji baru: sebuah mutasi (aturan dirusak sengaja) yang membuatnya
   merah, dilaporkan.

### 13.8 Bukti untuk Gerbang C

Pelaksana melampirkan tangkapan layar halaman jadi dari fixture sintetis
(ponsel 390 dan desktop 1280) untuk rapor orang tua, Telusur Satu Siswa,
Perlu Pendampingan, dan hasil cetak rapor; fixture memuat siswa bersih,
siswa dengan materi lemah, siswa dengan izin, dan siswa dengan lebih dari 3
materi lemah (supaya `rincian` terpakai). Tangkapan tidak memuat data nyata.
Manajer menjalankan Gerbang C sendiri sesudahnya.

### 13.9 Gerbang C (Fase 3): hasil pemeriksaan manajer

PR Fase 3: HanfaEdu/LHM#44. Pemeriksaan pertama pada commit `34db214`;
satu mutasi lolos dan satu pemisah perlu diperbaiki, keduanya diselesaikan
lewat R-F3-1 (bagian 13.10, commit `b60bbeb`; hasil verifikasi di 13.11).

**Lulus**
- `npm run build` hijau. Uji pelaksana dihitung ulang manajer: tampilan 289,
  privasi 58, cetak dasbor 157, cetak rapor 20 (390) dan 20 (1280); regresi
  `catatan-materi` 145, `sinkron-materi` 167, `sinkron-pg` 18,
  `sinkron-terikat` 92, `sinkron` 24, `statistik` 34, `jenjang` 49,
  `cakupan-jenjang` 31, `ketahanan-data` 74. Nol gagal.
- Kode dibaca: `/api/rapor` menapis `kelas_id` dan `nis` di basis data dan
  hanya mengambil kolom yang dibutuhkan modul; galat apa pun menjadi `[]`;
  semua pemuat malas lewat `ambilSemua` + `.order('id')` dan gagal = `[]`;
  hook dipanggil sebelum `return` dini; aturan cetak baru berada di dalam blok
  `@media print` terakhir di kedua berkas CSS; modul `lib/catatan-materi.js`,
  `sync.js`, `sync-pg.js`, `migrasi/`, `app/api/sync/route.js` tidak disentuh.
- **Mutasi manajer (6):** menghapus penapis `kelas_id` di rapor (7 merah),
  menganggap rata-rata `null` terisi (6 merah), alasan materi memakai baris
  semua siswa (18 merah), bulan bawaan rapor = bulan pertama (3 merah),
  Telusur memakai bahasa orang tua (38 merah): tertangkap. **Satu lolos:**
  melepas penjaga jawaban terlambat di `useMuatMalas` (kembalikan
  `hasil.baris` tanpa membandingkan `kunci`). Itu bukan mutan setara: selama
  data siswa baru belum tiba, kartu menampilkan kalimat siswa sebelumnya di
  bawah nama siswa baru. Kodenya sekarang benar; yang kurang adalah ujinya.
- **Data nyata** (fungsi penyaring PR dijalankan pada seluruh siswa): Juwana
  **839** kartu mapel-bulan untuk orang tua dan Pati **1.365**, persis sama
  dengan rekonsiliasi Gerbang B; nol galat, nol teks rusak, kata "sangat
  kurang" nol kali ke orang tua. Dua siswa Pati punya materi tetapi tanpa
  rata-rata bulanan (Oktober Kelas 2 dan 3, rumus Master J100): kartunya
  memang disembunyikan sampai sheet dibetulkan (bagian 8). Satu siswa Pati
  tanpa kartu = siswa 5A tanpa NIS (sudah diketahui). Perlu Pendampingan:
  Juwana 118 siswa dengan 202 alasan diperkaya, Pati 312 siswa dengan 419;
  nol teks rusak; alasan siswa tanpa materi tidak berubah.
- **Tangkapan layar** 390 dan 1280 (rapor, Telusur, Perlu Pendampingan, hasil
  cetak) diperiksa: terbaca, tidak terpotong, tidak ada lembar kosong; lipatan
  tidak tercetak, daftar `terlihat: true` tercetak.
- **Data pribadi:** nol NIS nyata dan tidak ada nama nyata baru dalam PR (setiap
  kecocokan nama pendek sudah ada di `main` sebelum PR).
- **Penyimpangan pelaksana yang diterima:** berkas baru
  `lib/tampil-catatan-materi.js` (fungsi murni, dapat diuji); pilihan bulan
  rapor hanya bulan yang benar-benar menghasilkan kartu; lipatan guru juga tidak
  tercetak; mapel tanpa nama hanya meninggalkan catatan guru; rapor cetak
  fixture terberat menjadi 6 halaman (semua halaman berisi).

### 13.10 Dua perubahan wajib (R-F3-1)

1. **Uji penjaga jawaban terlambat.** Tambahkan pada `uji-tampilan-dasbor.mjs`
   satu uji untuk Telusur (dan satu untuk Perlu Pendampingan bila mudah):
   pindah dari siswa A ke siswa B (atau bulan lama ke bulan baru) dengan
   jawaban B ditahan; selama itu halaman **tidak boleh** memuat kalimat atau
   nama materi milik A di bawah judul B, dan sesudah jawaban B datang, kartu
   B tampil. Uji harus merah bila `useMuatMalas` mengembalikan `hasil.baris`
   tanpa membandingkan `kunci`; laporkan mutasinya.
2. **Pemisah alasan di Perlu Pendampingan** (pertanyaan terbuka pelaksana).
   Data nyata Pati: 96 siswa punya dua alasan atau lebih, dan baris menjadi
   "B. Indo 84 (target 90) · 6 materi belum sangat baik · MTK 88 (target 90) ·
   materi: ..." (sampai 297 huruf) karena " · " dipakai untuk dua hal.
   Keputusan manajer: sambungan materi memakai **" — "** (spasi, tanda
   pisah panjang, spasi), pemisah antaralasan tetap " · ":
   "MTK 78 (target 90) — materi: Pecahan, Desimal" dan
   "B. Indo 84 (target 90) — 6 materi belum sangat baik · MTK 88 (target 90) —
   materi: Pecahan". Ubah di `alasanDenganMateri` beserta ujinya dan
   tangkapan layar Perlu Pendampingan; jangan menyentuh hal lain.

Setelah R-F3-1 lolos, manajer menyatakan Fase 3 selesai dan menggabungkan
PR #44. Tangkapan layar yang dikomit di `docs/tangkapan-fase3/` boleh tetap
(2,8 MB, dapat dibuat ulang lewat `scripts/buat-tangkapan-catatan-materi.mjs`).

### 13.11 Status: Fase 3 SELESAI

Dinyatakan selesai oleh manajer setelah R-F3-1 lolos QC. PR Fase 3:
HanfaEdu/LHM#44, commit akhir `b60bbeb`, digabung ke `main` (commit gabungan
`6fa2d89`).

- **Uji, dihitung ulang manajer pada commit akhir:** tampilan dasbor 306
  (sebelumnya 289; tambahan 17 untuk penjaga jawaban terlambat dan pemisah),
  privasi rapor 58, cetak dasbor 157, cetak rapor 20 (390) dan 20 (1280);
  regresi `catatan-materi` 145, `sinkron-materi` 167, `sinkron-pg` 18,
  `sinkron-terikat` 92, `sinkron` 24, `statistik` 34, `jenjang` 49,
  `cakupan-jenjang` 31, `ketahanan-data` 74. Build hijau. Nol gagal.
- **Mutasi yang dulu lolos kini tertangkap:** `useMuatMalas` mengembalikan
  `hasil.baris` tanpa membandingkan `kunci` membuat 2 pemeriksaan merah
  (wali kelas dan kepala sekolah). Uji menahan jawaban di peramban, memastikan
  penahanan benar terjadi, lalu memeriksa isi halaman selama dan sesudah
  jawaban datang. Mutasi tambahan (pemisah kembali ke " · ") membuat 21
  pemeriksaan merah.
- **Data nyata, ulang:** Juwana 839 dan Pati 1.365 kartu mapel-bulan, sama
  dengan rekonsiliasi; Perlu Pendampingan Juwana 202 dan Pati 419 alasan
  diperkaya, seluruhnya berbentuk "... — materi: ..." dan nol yang memuat " · "
  di dalam satu alasan; 96 siswa Pati dengan dua alasan atau lebih kini
  terbaca jelas ("B. Indo 84 (target 90) — 6 materi belum sangat baik ·
  MTK 88 (target 90) — materi: ...").
- Hanya enam berkas yang berubah pada R-F3-1 (tiga kode/komentar, dua uji,
  tangkapan layar dan log); tidak ada perubahan perilaku lain.

**Yang belum teruji dan menjadi tugas pemilik:** kartu belum pernah dilihat
dengan data nyata di peramban sungguhan (tabel produksi masih kosong sampai
bagian 12.3 dijalankan). Sesuai Gerbang C, pemilik meninjau satu rapor nyata
di Juwana sesudah sinkron materi pertama dan sebelum Pati diaktifkan.

Tahap berikutnya: **Fase 4** (kapasitas kelas, wajib sebelum Pati diaktifkan)
dan pengaktifan data (bagian 12.3). Fase 5 menunggu keputusan manajer.

---

## 14. Fase 5 (ringkasan materi sekelas): ketentuan rinci dari manajer

Bagian ini **mengikat**. Fase 5 dimulai setelah Fase 1-3 selesai dan
tergabung (bagian 11.6, 12.4, 13.11). Tujuan: wali kelas dan kepala sekolah
melihat, untuk satu kelas pada bulan yang sedang dibuka, **materi mana yang
paling banyak belum sangat baik** di seluruh kelas.

### 14.1 Cakupan versi pertama

- **Ada:** ringkasan per bulan, per mapel (B. Indonesia, Matematika, IPA), di
  dasbor wali kelas dan kepala sekolah.
- **Tidak ada (sengaja):**
  - perbandingan atau penggabungan **antarbulan** (nama materi yang sama di
    bulan berbeda diperlakukan terpisah). Pencocokan lewat "No Modul" juga
    tidak mungkin: `nilai_materi` tidak menyimpan kolom itu;
  - daftar nama siswa (itu sudah tugas Perlu Pendampingan);
  - "materi yang dikuasai sekelas";
  - rapor orang tua (kartu ini **tidak boleh** muncul di sana, dan `/api/rapor`
    tidak boleh mengembalikan agregat kelas);
  - hasil cetak (kartu tidak ikut tercetak pada versi ini);
  - PG dan TK.

### 14.2 Aturan hitung (fungsi murni)

Satuan = satu penilaian = satu `baris_sheet` pada (mapel, bulan) satu kelas.

| Istilah | Definisi |
|---|---|
| `dinilai` | siswa yang pada baris itu punya `nilai` angka. `izin`, `sakit`, `kosong`, `tak_terbaca`, `di_luar_rentang` **tidak dihitung dinilai dan tidak dihitung lemah**. |
| `belum` | di antara yang dinilai, jumlah yang `nilaiTampil(nilai) < ambangSangatBaik(target)` (`target` = target kelas bulan itu, sumber yang sama dengan kartu Perlu Pendampingan). |
| `sangatKurang` | di antara yang dinilai, jumlah dengan golongan `sangat_kurang` (<= 59 setelah dibulatkan). |
| memenuhi syarat | `dinilai >= 5` (konstanta bernama `MIN_DINILAI`). |
| sulit | `belum * 100 >= 40 * dinilai` (>= 40%; konstanta bernama `AMBANG_SULIT_PERSEN`; bandingkan dengan perkalian bulat, bukan pecahan). |

- Urutan daftar: persentase `belum` menurun (bandingkan dengan perkalian
  silang), lalu `sangatKurang` menurun, lalu `baris_sheet` menaik.
- Tampil **5 teratas** per mapel; sisanya dalam `<details>` "Lihat semua (n)".
- Mapel tanpa materi sulit tidak tampil. Bila tak ada mapel sama sekali, **seluruh
  kartu tidak dirender** (tidak ada kartu kosong, tidak ada kalimat "tidak ada").
- Nama dan label materi **harus identik** dengan kalimat per siswa (Fase 1):
  rapikan nama dengan `rapikanNamaMateri`, label kembar dalam satu (mapel,
  bulan) bernomor ", ke-N" menurut `baris_sheet`, baris tanpa nama berlabel
  "penilaian tgl ..." seperti modul. Label dihitung dari **gabungan
  `baris_sheet` kelas** (bukan per siswa), supaya penomoran sama untuk semua
  siswa. Satu-satunya perubahan yang **diizinkan** pada
  `lib/catatan-materi.js`: menambahkan `export` pada helper yang sudah ada
  (mis. `siapkanBaris`) tanpa mengubah isinya; `uji-catatan-materi` harus tetap
  hijau (145). Hal lain di modul itu tidak boleh diubah.
- Kalimat tiap butir (bahasa guru, apa adanya):
  "{label}: {belum} dari {dinilai} siswa ({persen}%) belum sangat baik" dan,
  hanya bila `sangatKurang > 0`, ditambah ", {sangatKurang} di antaranya di
  bawah 60". `persen` = `Math.round(belum * 100 / dinilai)`.

### 14.3 Berkas dan tampilan

- Baru: `lib/ringkasan-materi-kelas.js` (fungsi murni, tanpa efek samping,
  tanpa akses basis data) dan `scripts/uji-ringkasan-materi-kelas.mjs`.
- Diubah: `app/dashboard/komponen.jsx` (komponen kartu),
  `app/dashboard/wali-kelas/page.jsx` dan `kepala-sekolah/page.jsx`
  (pemasangan), `app/dashboard/dasbor.module.css` (gaya; aturan sembunyi pada
  cetak **di dalam** blok `@media print` paling bawah), serta tambahan kasus
  pada `uji-tampilan-dasbor.mjs`, `uji-cetak-dasbor.mjs`, `uji-privasi-rapor.mjs`
  dan `scripts/fixture-catatan-materi.mjs` (fixture perlu kelas dengan >= 6
  siswa supaya syarat `dinilai >= 5` terpenuhi).
- **Tidak ada permintaan data baru:** pakai `materiKelas` (hasil
  `muatMateriKelas(kelasId, bulan)`) yang **sudah dimuat** untuk Perlu
  Pendampingan. Gagal memuat atau `[]` = kartu tidak tampil, halaman identik
  dengan sebelumnya, tanpa pesan galat. Jangan menyentuh `app/api/rapor/route.js`,
  `sync.js`, `sync-pg.js`, `migrasi/`, `app/api/sync/route.js`.
- Penempatan: kartu "Materi yang Perlu Diperkuat Sekelas · {bulan}" **tepat di
  bawah** kartu Perlu Pendampingan, di kedua halaman, mengikuti `bulan` yang
  sedang dipilih. Ponsel (390) dan desktop (1280): tidak terpotong atau
  meluber.

### 14.4 Uji wajib

1. **Fungsi murni** (`uji-ringkasan-materi-kelas.mjs`): batas `dinilai` 4 lawan
   5; batas 40% (39 lawan 40 dari 100 dinilai; juga 2 dari 5 = 40% memenuhi,
   1 dari 5 tidak); izin/sakit/kosong/tak_terbaca/di_luar_rentang tidak
   dihitung; `target` 90 dan `target` 70 (ambang tetap 76); nilai pembulatan
   (89,5 dan 75,5 dihitung setelah `nilaiTampil`); urutan dan seri; batas 5
   teratas; label kembar ", ke-N" dan tanpa nama identik dengan modul;
   masukan `[]`/null/bukan larik menghasilkan kosong; kelas dengan >= 26
   siswa.
2. **Tampilan** (`uji-tampilan-dasbor.mjs`): kartu tampil di wali kelas dan
   kepala sekolah (390 dan 1280) dengan fixture; **tidak tampil sama sekali**
   (DOM identik dengan sebelumnya) pada `[]`, galat tabel, PG, `dinilai < 5`,
   dan bulan tanpa materi sulit; berganti bulan mengganti isi tanpa sisa bulan
   lama (kasus jawaban ditahan seperti G3b Fase 3).
3. **Privasi** (`uji-privasi-rapor.mjs`): halaman dan respons `/api/rapor`
   tidak memuat kartu atau agregat kelas; respons identik dengan sebelum Fase 5.
4. **Cetak** (`uji-cetak-dasbor.mjs`): kartu tidak tercetak di laporan
   bulanan maupun cetak siswa; tidak ada lembar kosong baru.
5. Tiap uji baru disertai **mutasi** yang membuatnya merah (mis. ambang 40%
   diganti 50%, `dinilai >= 5` diganti `>= 4`, izin dihitung lemah, urutan
   dibalik, kartu ikut tercetak, kartu muncul pada `[]`), dilaporkan.

### 14.5 Pemeriksaan manajer (Gerbang D)

Manajer membaca kode, menghitung ulang semua uji, membuat mutasi sendiri,
menjalankan fungsi murni pada **data nyata** Juwana dan Pati (tidak ada galat,
tidak ada teks rusak, hanya materi dengan >= 5 siswa dinilai, daftar sulit
masuk akal), dan memeriksa tangkapan layar. Pelaksana **tidak** menyatakan
selesai.

---

## 15. Status produksi: migrasi 009 dan 010, dan Fase 4 SELESAI

### 15.1 Migrasi basis data diterapkan ke produksi (8 Desember 2026)

Proyek Supabase "Database LHM". Sebelum diterapkan, produksi **belum pernah
menerima migrasi 009** (fungsi `tolak_lintas_sekolah` tidak ada, fungsi
warisan `link_parent_by_nis_wa` masih ada, `anon` dan `authenticated` masih
punya hak tulis penuh pada tabel inti; RLS tetap menolak penulisan karena
tidak ada policy tulis). Migrasi 010 tidak bisa diterapkan tanpa 009, jadi
keduanya diterapkan berurutan atas izin pemilik, oleh manajer:

| Migrasi | Hasil pemeriksaan sesudahnya |
|---|---|
| 009 pengerasan keamanan | enam pemeriksaan semuanya **0** (baris lintas sekolah di `penempatan` dan `nilai_bulanan`, `search_path` belum tetap, izin tulis peramban, izin pada `akses_ortu`, fungsi warisan); dua pemicu terpasang |
| 010 `nilai_materi` | RLS menyala (`true`), izin tulis peramban **0**, pemicu lintas sekolah **1**, baris lintas sekolah **0**; satu policy baca; `anon` dan `authenticated` hanya `SELECT`; tabel **0 baris** |

Sebelum 009 diperiksa: semua penulisan aplikasi lewat `supabaseServer()`
(`service_role`); satu-satunya klien kunci publik (`app/api/tautan`) hanya
memanggil `auth.getUser`; tidak ada fungsi basis data yang menulis ke tabel
itu sebagai pemanggil biasa; tidak ada baris lintas sekolah. Sesudahnya:
peran `anon` dan `authenticated` tanpa identitas membaca nol baris tanpa
galat, dan seorang kepala sekolah uji tetap melihat datanya. Pemicu diuji
langsung: memasukkan baris `nilai_materi` dengan siswa dan kelas dari sekolah
berbeda ditolak (SQLSTATE 23514) dan dibatalkan. Keduanya tercatat di riwayat
migrasi Supabase (`009_pengerasan_keamanan`, `010_nilai_materi`).

Cara membatalkan 010 tetap yang tertulis di berkasnya
(`DROP TABLE IF EXISTS nilai_materi;`). 009 tidak punya pembatalan satu
perintah; bila perlu, izin tulis dikembalikan dengan `GRANT` per tabel.

### 15.2 Fase 4: kapasitas kelas dan kebersihan template (SELESAI)

PR #47, kepala `c0772a1`, digabung `0226b48`. Berkas: `sync.js` (hanya
`cekKesehatanData()` bagian 4, fungsi `kapasitasKelas()`, konstanta
`KAPASITAS_BAWAAN`), `scripts/uji-sinkron.mjs`, `docs/KELAS_LEBIH_25.md`
(baru). `sinkronkanSemua()`, `sync-pg.js`, `app/`, `lib/`, `migrasi/` tidak
berubah. Tidak ada data nyata di diff.

Gerbang manajer:

- Semua uji dihitung ulang dan sesuai laporan: `uji-sinkron` **40**,
  `uji-sinkron-materi` **167**, `uji-sinkron-terikat` **92**,
  `uji-sinkron-pg` **18**, `uji-catatan-materi` **145**; Vercel hijau.
- Mutasi manajer: ambang peringatan K-1 dan K-3, isian 0 diterima, isian
  desimal diterima, kesalahan hanya bila N > K+1, hitung baris (bukan NIS
  unik), kapasitas bawaan 26, pesan tanpa K: **semuanya tertangkap**.
  Dua mutan lolos dan tidak memblokir: menghapus pemeriksaan tipe isian
  (setara, karena `Math.floor(nilai) === nilai` sudah menolak teks), dan
  mencari kunci lewat `parseInt` (tidak ada uji kelas berhuruf seperti
  `2A` dan `2B` pada `KAPASITAS_KELAS_KHUSUS`; kodenya memakai kunci persis,
  sesuai dokumen).
- Data nyata (hanya jumlah siswa per kelas): Juwana tanpa temuan kapasitas.
  Pati tanpa `KAPASITAS_KELAS_KHUSUS`: Kelas 6 (26 siswa) **KESALAHAN**,
  Kelas 2 dan 3 (25 dari 25) peringatan. Dengan `{ '6': 26 }`, Kelas 6 turun
  menjadi peringatan "26 dari kapasitas 26".
- Dokumen `docs/KELAS_LEBIH_25.md` dicocokkan dengan bagian 2.3 dan 2.4: isi
  sesuai; bagian 2.6 (rumus IMPORTRANGE Master) dan 2.7 (lembar Grafik Siswa)
  **tetap BELUM DIPERIKSA** dan menjadi tugas pemilik di bawah.

Catatan untuk pemilik saat memasang `sync.js` di Apps Script per sekolah:

1. Pemeriksaan kapasitas hanya berlaku untuk kelas yang ada di
   `KELAS_DIHARAPKAN` sekolah itu. Untuk Pati, daftar itu harus memuat kelas
   Pati yang sebenarnya (mis. `2`, `3`, `4`, `5A`, `5B`, `6`); bawaan di
   berkas adalah daftar Kudus.
2. Isi `KAPASITAS_KELAS_KHUSUS` (mis. `{ '6': 26 }`) **hanya** setelah
   template kelas itu dilebarkan; kuncinya persis sama dengan kolom Kelas di
   Master Rekap.
3. Pati Kelas 2 dan 3 sudah tepat penuh (25). Menambah satu siswa pada
   salah satunya menuntut pelebaran template lebih dulu.
4. Selesaikan TODO bagian 2.6 dan 2.7 dokumen `KELAS_LEBIH_25.md` dari file
   Pati Kelas 6 sebelum dokumen itu dipakai untuk kelas lain.

### 15.3 Urutan sisa menuju pengaktifan

1. Fase 5 (bagian 14): selesai (bagian 16).
2. Pemilik memasang `sync.js` terbaru (memuat Fase 2 dan Fase 4) di Apps
   Script tiap sekolah, mengisi `KELAS_DIHARAPKAN`, `FILE_KELAS`, dan
   `KAPASITAS_KELAS_KHUSUS` setempat (tidak dikomit), lalu menjalankan
   **Cek Kesehatan Materi** dan memperbaiki temuannya (bagian 8).
3. Pengaktifan mengikuti bagian 12.3: Juwana dulu, pemilik memeriksa satu
   rapor nyata (bagian 13.11), baru Pati.

---

## 16. Fase 5 (ringkasan materi sekelas): SELESAI

PR #49, kepala `27ce257`, digabung `a769ca5`. Kartu "Materi yang Perlu
Diperkuat Sekelas · {bulan}" di dasbor wali kelas dan kepala sekolah, tepat di
bawah Perlu Pendampingan. Berkas: `lib/ringkasan-materi-kelas.js` (baru,
fungsi murni), `lib/catatan-materi.js` (hanya menambah `export` pada
`normalkan` dan `siapkanBaris`), `app/dashboard/komponen.jsx`, kedua halaman
dasbor, `dasbor.module.css` (aturan cetak di blok `@media print` paling
bawah), skrip uji dan fixture, `docs/tangkapan-fase5/`. `sync.js`,
`sync-pg.js`, `migrasi/`, `app/api/sync`, `app/api/rapor` dan rapor orang tua
tidak berubah (diff kosong).

Gerbang D (manajer), dijalankan pada gabungan PR dengan `main` terbaru:

- Semua uji hijau dan sama dengan laporan pelaksana: ringkasan-materi-kelas
  **100**, catatan-materi **145**, sinkron-materi **167**, sinkron-pg **18**,
  sinkron-terikat **92**, sinkron **40** (naik dari 24 karena Fase 4),
  statistik **34**, jenjang **49**, cakupan-jenjang **31**, ketahanan-data
  **74**, tampilan-dasbor **398**, privasi-rapor **65**, cetak-dasbor **239**,
  cetak-rapor **20**; `npm run build` bersih.
- Mutasi manajer pada fungsi murni, **18 dari 18 tertangkap**: ambang 40 ke
  50, `MIN_DINILAI` 4, tepat 40% dikeluarkan, izin dihitung lemah, urutan
  persen dibalik, seri sangatKurang menaik, seri baris menurun, 6 butir
  tampil, tanpa lantai ambang 76, tanpa pembulatan `nilaiTampil`, bulan tidak
  disaring, siswa ganda dihitung dua kali, persen dibulatkan ke bawah,
  golongan sangat kurang salah, baris tanpa NIS ikut dihitung, kalimat tanpa
  bagian "di bawah 60", masukan bukan larik melempar, label bukan dari
  gabungan kelas. Mutasi berbasis build pelaksana (kartu ikut tercetak, kartu
  muncul pada `[]`, kartu di atas Perlu Pendampingan, jawaban lambat menimpa
  bulan) juga merah.
- Data nyata (hitung ulang independen dari baris mentah, tanpa nama siswa):
  Juwana 31 kelas-bulan, 26 berkartu, 188 butir (21 di lipatan); Pati 29
  kelas-bulan, 26 berkartu, 116 butir (10 di lipatan). **0** selisih
  hitungan (dinilai, belum, sangat kurang), **0** butir di bawah 5 dinilai
  atau di bawah 40%, **0** salah urut, **0** label kembar, **0** teks rusak
  (`undefined`/`NaN`/`null`), label identik dengan modul Fase 1 pada 564
  (Juwana) dan 348 (Pati) pasangan yang diperiksa. Target 70 pada Pati (ambang
  tetap 76) menghasilkan 15 butir di 8 kelas-bulan; tidak ada galat.
- Tampilan: kartu tepat satu, di bawah Perlu Pendampingan, 390 dan 1280;
  halaman identik dengan sebelum Fase 5 pada `[]`, galat tabel, koneksi
  putus, PG, 4 siswa dinilai, dan bulan tanpa materi sulit; ganti bulan
  dengan jawaban tertahan tidak menyisakan bulan lama; tidak ada daftar nama
  siswa. Privasi: respons `/api/rapor` identik (sidik jari sha256) dan rapor
  tidak memuat agregat kelas. Cetak: kartu tidak tercetak di laporan bulanan
  maupun cetak siswa (juga bila lipatan dibuka paksa) dan tidak menambah
  tinggi lembar.

Catatan:

1. Uji berbasis peramban butuh build dengan
   `NEXT_PUBLIC_SUPABASE_URL=https://placeholder-project.supabase.co` (kunci
   sesi uji bernama `sb-placeholder-project-auth-token`); URL lain membuat
   halaman kepala sekolah gagal dimuat dan uji tampak merah padahal bukan
   kesalahan kode.
2. Label lipatan "Lihat semua (n)" memuat **jumlah seluruh butir** mapel itu,
   sedangkan isi lipatan hanya sisanya (mis. 9 dan 4 butir). Sesuai laporan
   pelaksana; bila membingungkan, ganti menjadi "Lihat {sisa} lainnya".
   *(Selesai di Fase 6, F6-5: label kini "Lihat {sisa} lainnya".)*
3. Dengan target 90 (ambang sangat baik 90) kartu muncul pada sekitar 84% dari
   kelas-bulan di data nyata, karena 40% siswa di bawah 90 mudah tercapai.
   Itu akibat aturan yang disepakati, bukan galat; bila terlalu ramai di
   lapangan, ambang 40% adalah satu konstanta (`AMBANG_SULIT_PERSEN`).
4. Menghapus pembanding kunci di `useMuatMalas` saja tidak membuat uji kartu
   ini merah, karena fungsi murni sudah menyaring bulan; mutasi gabungan
   (pembanding kunci dan filter bulan sama-sama dibuang) merah. Penjagaan
   ganda itu disengaja.
5. Pemeriksaan visual pada data nyata di peramban hidup belum bisa dilakukan
   (tabel produksi masih kosong); itu bagian dari pemeriksaan satu rapor nyata
   dan dasbor oleh pemilik setelah sinkron materi pertama (bagian 12.3 dan
   13.11).

### 16.1 Yang tersisa menuju pengaktifan (tugas pemilik)

1. Pasang `sync.js` terbaru di Apps Script tiap sekolah; isi `KELAS_DIHARAPKAN`,
   `FILE_KELAS`, `KAPASITAS_KELAS_KHUSUS` setempat (jangan dikomit).
2. Jalankan **Cek Kesehatan Materi**; perbaiki temuan sheet (bagian 8).
3. Ubah `AKTIFKAN_MATERI = true`, jalankan **Sinkronkan Materi** satu kali di
   Juwana, lalu periksa satu rapor nyata dan dasbor wali kelas/kepala sekolah
   Juwana (termasuk kartu sekelas).
4. Baru sesudah itu Pati (setelah Kelas 6 dilebarkan dan Fase 4 dipasang).

---

## 17. Fase 6: penyempurnaan dan kesiapan operasional (ketentuan dari manajer)

Disusun 8 Desember 2026 setelah pemeriksaan ulang menyeluruh atas Fase 1-5
(build, seluruh skrip uji dihitung ulang, kode sapu, `/api/rapor`, dan status
produksi dibaca langsung). Bagian ini **mengikat**; bila bertentangan dengan
bagian sebelumnya, bagian 17 menang. Aturan kerja bagian 0 tetap berlaku.

### 17.1 Hasil pemeriksaan ulang (titik awal)

- Seluruh uji hijau dengan jumlah persis seperti bagian 16; `npm run build`
  bersih. Produksi sesuai bagian 15.1: `nilai_materi` RLS menyala, 0 baris,
  izin tulis peramban 0, satu pemicu, `tolak_lintas_sekolah` ada, fungsi
  warisan hilang, riwayat migrasi memuat 009 dan 010.
- **Satu cacat yang terbukti (C1): label materi tidak konsisten antarsiswa
  dan antara kartu siswa dengan kartu sekelas.** Label "…, ke-N" dan
  "penilaian ke-N" dihitung dari baris milik **satu siswa** (Fase 1), sedangkan
  kartu sekelas menghitung dari **gabungan baris kelas** (Fase 5). Karena sel
  kosong hanya disimpan pada baris yang mayoritas terisi (4.3 langkah 4),
  siswa yang tidak ikut penilaian susulan tidak punya baris itu, sehingga
  nomornya bergeser. Contoh sintetis yang terbukti: 8 siswa, "Pecahan" di
  baris 10 untuk semua dan "Pecahan" susulan di baris 20 untuk 3 siswa; baris
  31 tanpa nama untuk semua dan baris 30 tanpa nama untuk 2 siswa.
  Kartu sekelas: "Pecahan, ke-1" dan "penilaian ke-4 bulan Juli". Kartu siswa
  ke-8: "Pecahan" dan "penilaian ke-2 bulan Juli" untuk penilaian yang sama.
  Ini pertentangan di dalam aturan (bagian 11.2 R1 lawan 14.2), bukan
  kelalaian pelaksana; pemeriksaan data nyata tidak menangkapnya karena
  keadaannya belum muncul di data yang diperiksa.
- Belum pernah dibuktikan: alur penuh **sheet → pembaca → modul → kartu**
  dalam satu uji (tiap lapis diuji terpisah), dan pengalaman pemilik saat
  aktivasi pertama (log, pemeriksaan sesudahnya, cara mundur).

### 17.2 Tujuan Fase 6

1. Memperbaiki C1 sehingga **satu penilaian (satu `baris_sheet`) selalu
   berlabel sama** di rapor orang tua, Telusur, Perlu Pendampingan, dan kartu
   sekelas, untuk siswa mana pun.
2. Menutup celah uji dengan satu uji ujung-ke-ujung.
3. Membuat aktivasi oleh pemilik aman dan mudah diperiksa: panduan langkah
   demi langkah, kueri pemeriksaan hanya-baca, dan cara mundur yang jelas.
4. Merapikan dua hal kecil yang sudah dicatat (bagian 16 catatan 2, dokumen).

Bukan tujuan: mengubah kalimat yang disetujui di Gerbang A, ambang
golongan, ambang 40% / 5 siswa, atau jalur `sinkronkanSemua()`.

### 17.3 Butir kerja

Satu cabang, satu PR draf, dengan **satu commit per butir** (supaya manajer
bisa memeriksa dan, bila perlu, menolak per butir). Urutan wajib F6-1 → F6-6.

#### F6-1 (M) Kerangka penilaian kelas: label konsisten

**Keputusan manajer:** label dihitung dari **kerangka kelas** = daftar unik
`(mapel, bulan, baris_sheet, nama_materi, tanggal)` seluruh siswa satu kelas.
Penomoran ", ke-N" dan "penilaian ke-N" mengikuti urutan `baris_sheet` di
kerangka itu. Akibat yang **diterima**: siswa yang hanya ikut penilaian
pertama melihat "Pecahan, ke-1" walau ia tidak punya "ke-2"; label itu tetap
bisa ditelusuri guru ke baris sheet yang sama.

Perubahan:

1. `lib/catatan-materi.js` (**izin khusus** untuk butir ini saja):
   - `siapkanBaris(semuaBaris, kode, bulan, pembaca, kerangka)` menerima
     parameter kelima opsional `kerangka` (larik baris berbentuk sama, tanpa
     `nis`/`nilai`/`status`). Bila `kerangka` larik tak kosong, `jumlah`,
     `urutan`, dan nomor "penilaian ke-N" dihitung dari kerangka (disaring
     mapel dan bulan, diurut `baris_sheet`, unik per `baris_sheet`), lalu label
     ditempelkan ke baris siswa menurut `baris_sheet`. Baris siswa yang
     `baris_sheet`-nya tidak ada di kerangka memakai perilaku lama (aman,
     tidak melempar). Tanpa `kerangka`, perilaku **identik** dengan sekarang.
   - `susunCatatanSiswa({ ..., kerangka })` dan
     `alasanMateri(baris, mapel, bulan, target, kerangka)` meneruskannya.
   - Nama, tanggal, dan bulan untuk label diambil dari kerangka bila ada
     (satu sumber), supaya baris tanpa nama di satu siswa tidak berbeda
     dengan siswa lain.
   - **Kalimat tidak berubah** selain label. `uji-catatan-materi` lama (145)
     wajib tetap hijau **tanpa diubah**; uji baru ditambahkan.
2. `lib/ringkasan-materi-kelas.js`: bangun kerangka dengan fungsi bersama
   (lihat butir 3) dan teruskan ke `siapkanBaris`, sehingga kode label tidak
   ditulis dua kali.
3. Fungsi bersama `susunKerangka(baris)` di `lib/catatan-materi.js`: dari baris
   (dengan atau tanpa `nis`), kembalikan kerangka unik per
   `(mapel, bulan dibakukan, baris_sheet)`; nama = nama pertama yang tidak
   kosong, tanggal = tanggal sah pertama. Murni dan tahan `null`/bukan larik.
4. **Dasbor** (`lib/tampil-catatan-materi.js`, `app/dashboard/komponen.jsx`,
   kedua halaman):
   - Perlu Pendampingan dan kartu sekelas: kerangka dari `materiKelas` yang
     sudah dimuat (tanpa permintaan baru).
   - Telusur wali kelas: bila bulan Telusur sama dengan bulan halaman, pakai
     kerangka dari `materiKelas`; Telusur memang mengikuti bulan halaman (13.5),
     jadi ini selalu benar di wali kelas.
   - Telusur kepala sekolah: kelas siswa bisa berbeda dari kelas fokus. Bila
     sama, pakai `materiKelas`; bila berbeda, muat kerangka malas lewat fungsi
     baru `muatKerangkaMateri(kelasId, bulan)` di `lib/data-dasbor.js`
     (`ambilSemua`, `.order('id')`, kolom `mapel, bulan, baris_sheet,
     nama_materi, tanggal` saja). Kunci `useMuatMalas` memuat kelas dan bulan.
   - Gagal memuat kerangka = `[]` = perilaku lama (label per siswa), tanpa
     pesan galat. Kartu **tidak boleh** menunggu kerangka untuk tampil; bila
     kerangka datang belakangan, label menyesuaikan.
5. **Rapor orang tua** (`app/api/rapor/route.js`, `app/rapor/[token]/page.jsx`):
   - Respons mendapat bidang baru `kerangkaMateri`: kerangka kelas anak itu
     untuk tahun ajaran yang dipilih, **hanya** kolom `mapel, bulan,
     baris_sheet, nama_materi, tanggal`. Dilarang memuat `nis`, `nilai`,
     `status`, jumlah siswa, atau apa pun yang dapat dihitung menjadi nilai atau
     kehadiran teman.
   - Sumber: view baru (butir 6) agar satu permintaan cukup (kira-kira 300
     baris per kelas per tahun, bukan ribuan). Bila view belum ada atau galat:
     `kerangkaMateri: []` dan rapor berperilaku seperti sekarang.
   - Ingat: rapor hanya menampilkan baris milik anak; kerangka hanya dipakai
     untuk menomori label.
6. **Migrasi `migrasi/011-kerangka-materi.sql`** (ditulis pelaksana, **tidak
   dijalankan**; manajer yang menerapkan atas izin pemilik, seperti 15.1):
   view `kerangka_materi` = `SELECT DISTINCT kelas_id, mapel, bulan,
   urutan_bulan, baris_sheet, nama_materi, tanggal FROM nilai_materi` dengan
   `WITH (security_invoker = true)` sehingga RLS `nilai_materi` tetap berlaku;
   `REVOKE ALL ... FROM anon, authenticated` lalu `GRANT SELECT` hanya bila
   dasbor memakainya (bila dasbor cukup dengan tabel, biarkan view hanya untuk
   `service_role`, dan tulis alasannya). Pola aman diulang, bagian pemeriksaan
   sesudah migrasi, dan pembatalan `DROP VIEW IF EXISTS kerangka_materi;` di
   akhir, seperti 009/010. Catatan: bila guru mengubah nama materi di satu sel
   saja, dua baris kerangka dengan `baris_sheet` sama dapat muncul;
   `susunKerangka` di aplikasi tetap menyatukannya (nama pertama menang), jadi
   view tidak perlu sempurna.

Uji wajib F6-1:
- `uji-catatan-materi.mjs`: kasus C1 persis seperti 17.1 (susulan 3 siswa,
  baris tanpa nama sebagian) → label siswa mana pun = label kartu sekelas
  untuk tiap `baris_sheet`; tanpa kerangka → keluaran lama byte demi byte;
  kerangka berisi nama berbeda untuk `baris_sheet` sama → nama pertama;
  kerangka `null`/`[]`/bukan larik → perilaku lama; baris siswa yang tak ada
  di kerangka → tidak melempar, label lama.
- `uji-ringkasan-materi-kelas.mjs` tetap 100 lolos plus kasus C1.
- `uji-tampilan-dasbor.mjs`: Telusur wali kelas, Telusur kepala sekolah
  (kelas siswa = dan ≠ kelas fokus), Perlu Pendampingan, kartu sekelas:
  label sama untuk satu penilaian; kerangka gagal dimuat → halaman seperti
  sebelum Fase 6.
- `uji-privasi-rapor.mjs`: `kerangkaMateri` hanya memuat lima kolom yang
  diizinkan; tidak ada `nis`, `nilai`, `status`; token siswa A tidak
  mendapat kerangka kelas lain; view tidak ada → `[]` dan halaman tetap.
  Uji Fase 5 "respons identik" diganti menjadi "identik kecuali bidang
  `kerangkaMateri`", dan alasannya ditulis di komentar uji.
- Migrasi 011 di Postgres sungguhan seperti uji 010 bila caranya tersedia:
  `security_invoker` membuat wali kelas kelas A tidak melihat kerangka kelas B.
- Mutasi wajib dilaporkan: kerangka diabaikan (label per siswa lagi),
  kerangka memuat `nilai`, urutan kerangka menurun, kerangka lintas bulan.

#### F6-2 (S) Uji ujung-ke-ujung sintetis

Berkas baru `scripts/uji-alur-materi.mjs`: satu kelas sintetis 26 siswa dalam
bentuk tabel 2D sheet (tiga mapel, dua bulan) dimasukkan ke
`bacaMateriDariTabel` (memuat `sync.js` di `vm` seperti `uji-sinkron-materi`),
hasilnya dipetakan seperti `prosesMateriKelas` (tanpa jaringan), lalu ke
`susunCatatanSiswa` (guru dan orang tua, dengan kerangka), `alasanMateri`, dan
`ringkasMateriKelas`. Fixture memuat: izin/sakit huruf campur, teks `90'`,
nilai 105, baris tanpa nama dengan dan tanpa tanggal, bulan yang seluruh
namanya kosong **tetapi bernilai** (belum pernah teruji di data nyata, 11.6),
nama kembar, penilaian susulan 3 siswa, nama 61 huruf, kolom tanpa NIS,
NIS kembar. Pemeriksaan:
- tidak ada galat dan tidak ada `undefined`/`NaN`/`null`/`[object` di kalimat;
- untuk setiap `(mapel, bulan, baris_sheet)`, label sama di seluruh siswa dan
  di kartu sekelas;
- rata-rata nilai per siswa-mapel-bulan dari baris pembaca = rata-rata yang
  dihitung langsung dari tabel 2D (meniru rekonsiliasi);
- "sangat kurang" nol kali di kalimat orang tua;
- siswa tanpa NIS dan kolom kembar tidak menghasilkan kalimat.
Mutasi wajib: matikan kerangka di salah satu lapis → uji merah.

#### F6-3 (S) Panduan aktivasi dan pemulihan untuk pemilik

Berkas baru `docs/PANDUAN_AKTIVASI_MATERI.md`, bahasa sederhana untuk pemilik
(bukan programmer), berurutan dan bisa dicentang. Isi wajib:
1. Prasyarat: PR Fase 6 digabung; migrasi 011 diterapkan manajer.
2. Memasang `sync.js` di Apps Script satu sekolah (rujuk `docs/LAYANAN_WA.md`
   bagian 2), mengisi `KELAS_DIHARAPKAN` (**bawaan berkas adalah daftar
   Kudus**: Juwana dan Pati wajib diganti), `FILE_KELAS`, dan
   `KAPASITAS_KELAS_KHUSUS`. Peringatan tebal: ketiganya tidak dikomit.
3. Menjalankan **Cek Kesehatan Materi**: contoh keluaran yang wajar untuk
   Juwana dan Pati (dari bagian 12.3 langkah 4 dan 12.4), dan arti tiap jenis
   temuan dengan tindakan di sheet (rujuk bagian 8).
4. Aktivasi Juwana: `AKTIFKAN_MATERI = true`, **Sinkronkan Materi** sekali,
   contoh log yang benar (`[OK] Materi kelas …: N siswa, M baris`), dan arti
   tiap baris `[GAGAL]` beserta tindakannya (termasuk sapu 409 dan kapan boleh
   memakai menu "izinkan pengurangan besar").
5. Memasang pemicu harian `sinkronkanMateri` secara manual (Apps Script →
   Pemicu → berbasis waktu → harian), di jam **sesudah** pemicu
   `sinkronkanSemua`; cara memastikan surel galat pemicu aktif.
6. Pemeriksaan sesudah sinkron: jalankan kueri di
   `perawatan/periksa-nilai-materi.sql` (F6-4) dan bandingkan dengan log;
   lalu buka satu rapor nyata dan dasbor wali kelas/kepala sekolah Juwana
   (kartu siswa, Perlu Pendampingan, kartu sekelas). Daftar hal yang dilihat.
7. **Cara mundur**, dari yang paling ringan:
   (a) `AKTIFKAN_MATERI = false` dan hapus pemicu: data berhenti diperbarui,
   tampilan tetap; (b) sembunyikan dari pengguna untuk satu sekolah: kueri
   hapus `nilai_materi` per sekolah yang ada di `perawatan/` (F6-4), setelah
   langkah (a) agar tidak terisi lagi; semua kartu otomatis hilang dan halaman
   kembali seperti sebelum fitur; (c) pembatalan total: bagian pembatalan
   migrasi 011 lalu 010 (manajer).
8. Baru sesudah Juwana bersih satu minggu: Pati (Kelas 6 dilebarkan sesuai
   `docs/KELAS_LEBIH_25.md`, temuan bagian 8 dibereskan).
9. Pemeriksaan rutin bulanan (5 menit): pemicu masih ada, log terakhir
   `[OK]`, Cek Kesehatan Materi tidak bertambah temuan baru.

#### F6-4 (S) Kueri perawatan hanya-baca dan kueri mundur

- `perawatan/periksa-nilai-materi.sql`: **hanya SELECT**, dengan parameter
  kode sekolah di satu tempat di atas berkas. Isi: jumlah baris per kelas,
  mapel, bulan; sebaran `status`; jumlah siswa berbeda per kelas; waktu
  `disinkron_pada` terbaru per kelas (untuk melihat data basi); siswa yang
  punya `nilai_materi` tetapi tidak punya `nilai_bulanan` di bulan sama
  (cocok dengan rekonsiliasi); baris dengan NIS atau kelas sekolah lain
  (harus 0).
- `perawatan/hapus-nilai-materi-sekolah.sql`: hapus `nilai_materi` satu
  sekolah, dibungkus `BEGIN; … SELECT jumlah; -- ROLLBACK/COMMIT` dengan
  komentar besar "jalankan hanya setelah AKTIFKAN_MATERI = false". Ikuti gaya
  `perawatan/bersihkan-data.sql`.
- Tidak ada yang dijalankan ke produksi oleh pelaksana. Bila tersedia
  Postgres lokal, uji keduanya di sana dan tempel keluarannya.

#### F6-5 (S) Rapikan teks lipatan kartu sekelas

Bagian 16 catatan 2: `Lihat semua ({m.jumlah})` menjadi
`Lihat {m.lipat.length} lainnya`, karena lipatan hanya berisi sisanya.
Perbarui uji yang memeriksa teks itu dan tangkapan layar
`docs/tangkapan-fase5/` yang memuat lipatan (buat ulang lewat skrip yang
ada). Tidak ada perubahan lain pada kartu.

#### F6-6 (S) Kebersihan dokumen

Di dokumen ini saja, tanpa mengubah keputusan:
- tambahkan di paling atas (sesudah judul) kotak **"Status saat ini"** 5-8
  baris: fase yang selesai, migrasi yang sudah di produksi, langkah pemilik
  berikutnya, dan rujukan ke `docs/PANDUAN_AKTIVASI_MATERI.md`;
- tandai kalimat yang sudah usang dengan catatan pendek, bukan dihapus:
  bagian 5 Fase 5 (pencocokan "No Modul", dibatalkan 14.1), bagian 12.3
  langkah 2 (migrasi 010 sudah diterapkan, 15.1), bagian 8 butir 7 (idem).

### 17.4 Yang TIDAK boleh disentuh di Fase 6

- `sinkronkanSemua()`, `sinkronkanDariMaster`, `bacaMasterRekap`, `kirim`,
  `bacaMateriDariTabel`, `rekonsiliasiMateri`, `sync-pg.js`,
  `app/api/sync/route.js`, `lib/sinkron-terikat.js`, migrasi 001-010.
  (`sync.js` sama sekali tidak perlu berubah di Fase 6. Bila ternyata
  perlu, **berhenti dan laporkan**.)
- Kalimat dan ambang di `lib/catatan-materi.js` dan
  `lib/ringkasan-materi-kelas.js`; satu-satunya perubahan modul yang
  diizinkan adalah F6-1 butir 1 dan 3.
- Tidak ada pustaka baru, tidak ada data nyata siswa, tidak ada SQL ke
  produksi.

### 17.5 Gerbang E (manajer)

Manajer: menghitung ulang semua uji (seluruh daftar bagian 16 ditambah
`uji-alur-materi`); membaca diff per commit; membuat mutasi sendiri pada F6-1;
menjalankan kerangka pada data nyata Juwana dan Pati dan memastikan **nol**
`baris_sheet` dengan label berbeda antarsiswa atau antara kartu siswa dan
kartu sekelas, sambil memastikan jumlah kartu mapel-bulan orang tua tetap
839 (Juwana) dan 1.365 (Pati) dan seluruh kalimat lain tidak berubah selain
label; memeriksa `kerangkaMateri` di respons rapor (hanya lima kolom);
menerapkan migrasi 011 atas izin pemilik dan memeriksanya; meninjau panduan
F6-3 dari sudut pandang pemilik. Pelaksana **tidak** menyatakan fase selesai.

### 17.6 Sesudah Fase 6

Pengaktifan mengikuti `docs/PANDUAN_AKTIVASI_MATERI.md`: Juwana dulu, rapor
dan dasbor nyata ditinjau pemilik, satu minggu berjalan bersih, baru Pati.
Hal yang **ditunda sampai ada data lapangan** (jangan dikerjakan di Fase 6):
ambang 40% kartu sekelas (bagian 16 catatan 3), pencatatan waktu sinkron
materi bila log pertama menunjukkan lebih dari 150 detik (penjaga 270 detik
sudah ada; bila kelas yang sama berulang kali tidak terproses, manajer akan
merancang "lanjutkan dari kelas terakhir"), dan penyeragaman istilah
PTS/PAS (bagian 9).

---

## 18. Gerbang E (Fase 6): hasil pemeriksaan manajer

PR Fase 6: HanfaEdu/LHM#52, kepala `ad52de2`, enam commit (F6-1 sampai F6-6,
satu per butir). Diperiksa 8 Desember 2026.

### 18.1 Yang lulus

- **Batas sentuh (17.4):** `sync.js`, `sync-pg.js`, `app/api/sync/route.js`,
  `lib/sinkron-terikat.js`, dan migrasi 001-010 tidak berubah. Kasus uji lama
  tidak diubah (uji catatan-materi hanya bertambah; uji ringkasan hanya
  satu baris `import`).
- **Uji, dihitung ulang manajer:** catatan-materi **175** (145 + 30),
  ringkasan-materi-kelas **105**, alur-materi **27** (baru), sinkron-materi
  **202** (termasuk migrasi 011 di Postgres sungguhan), sinkron-pg 18,
  sinkron-terikat 92, sinkron 40, statistik 34, jenjang 49, cakupan-jenjang 31,
  ketahanan-data 74, tampilan-dasbor **424**, privasi-rapor **90**,
  cetak-dasbor 239, cetak-rapor 20. Build bersih. Nol gagal.
- **Cacat C1 beres:** kasus 17.1 dijalankan ulang pada kode baru. Penilaian
  yang sama kini berlabel "Pecahan, ke-1" dan "penilaian ke-4 bulan Juli" di
  kartu sekelas, kartu siswa (guru dan orang tua), dan Perlu Pendampingan.
  Tanpa kerangka, atau dengan kerangka bulan lain, keluaran sama persis
  dengan sebelum Fase 6.
- **Mutasi manajer, 6 dari 6 tertangkap:** kerangka diabaikan (11 merah di
  tiga uji), kerangka lintas bulan (3), Perlu Pendampingan tanpa kerangka
  (6 merah di uji tampilan), nama terakhir menang (1), kerangka membawa
  `nilai` (2), urutan kerangka menurun (20).
- **Privasi:** `/api/rapor` membaca view `kerangka_materi` per `kelas_id`,
  lima kolom, dan menyaringnya lagi lewat `susunKerangka`; galat atau view
  belum ada berarti `[]` dan rapor seperti sebelum Fase 6. Migrasi 011:
  view `security_invoker`, tanpa hak `anon`/`authenticated`, aman diulang,
  ada pembatalan. Dasbor tidak bergantung pada view (memakai tabel ber-RLS).
- **Panduan dan kueri:** `docs/PANDUAN_AKTIVASI_MATERI.md` lengkap dan
  terbaca untuk pemilik; `perawatan/periksa-nilai-materi.sql` satu kueri
  SELECT tunggal (cocok untuk SQL Editor); kueri hapus dijaga kode sekolah
  dan berakhir `ROLLBACK`.
- PR #51 dan #52 dapat digabung tanpa konflik dalam urutan mana pun.

### 18.2 Tiga perbaikan kecil (R-F6-1), tidak menghalangi penggabungan

1. **Panduan bagian 4, baris "Batas waktu"** menulis "kelas yang selesai
   tidak diulang tanpa guna". Itu keliru: `jalankanSinkronMateri` selalu
   mulai dari kelas pertama `FILE_KELAS`. Ganti dengan: "Jalankan lagi. Bila
   kelas yang sama selalu tertinggal, laporkan ke manajer (bagian 17.6)."
2. **Kueri hapus di SQL Editor Supabase:** editor itu umumnya hanya
   menampilkan hasil perintah **terakhir**, padahal perintah terakhirnya
   `ROLLBACK`, jadi uji kering kemungkinan tidak memperlihatkan jumlah apa
   pun. Pisahkan menjadi dua langkah: (a) satu kueri SELECT pratinjau
   (jumlah yang akan dihapus); (b) `BEGIN; DELETE …; SELECT` sesudah; lalu
   `COMMIT`, dengan petunjuk panduan bagian 7(b) disesuaikan.
3. **Komentar `siapkanBaris`** menyebut baris siswa yang tak ada di kerangka
   "tidak menggeser penilaian lain". Sebenarnya ia ikut disisipkan ke
   penomoran, sehingga nomor "penilaian ke-N" sesudahnya bergeser untuk
   siswa itu. Ini hanya terjadi bila kerangka dan baris siswa berasal dari
   sumber berbeda (praktis tidak terjadi, karena keduanya dari tabel yang
   sama). Cukup perbaiki komentarnya; perilakunya diterima.

### 18.3 Belum dapat dilakukan di sini

- **Data nyata Juwana dan Pati** (17.5: nol label berbeda, 839 dan 1.365
  kartu tetap) belum dijalankan ulang karena berkas data nyata tidak ada di
  lingkungan pemeriksaan ini. Pengganti sementara: uji alur 26 siswa dan
  kasus C1. Wajib dibuktikan lewat pemeriksaan panduan bagian 6 setelah
  sinkron pertama Juwana.
- **Migrasi 011 belum diterapkan.** Diterapkan manajer setelah PR #52
  digabung dan pemilik memberi izin tertulis; lalu empat pemeriksaan di
  akhir berkasnya.

### 18.4 Status

Fase 6 **lulus Gerbang E dengan tiga perbaikan kecil** (18.2). Urutan:
gabungkan #51 dan #52, kerjakan R-F6-1 (boleh sesudah penggabungan, satu PR
kecil), lalu aktivasi mengikuti panduan. Migrasi 011 dan pemeriksaan data
nyata sudah selesai (18.5), jadi 18.3 tidak berlaku lagi.

### 18.5 Migrasi 011 diterapkan dan data nyata diperiksa (9 Desember 2026)

**Migrasi 011** diterapkan manajer ke proyek Supabase "Database LHM" atas izin
pemilik, sebelum PR #52 digabung (aman: view belum dibaca kode mana pun di
produksi). Isinya persis berkas di PR #52 tanpa `BEGIN`/`COMMIT` (alat migrasi
membungkus transaksi sendiri). Pemeriksaan sesudahnya: `security_invoker=true`;
hak `anon`/`authenticated`/`PUBLIC` **0**; kolom persis tujuh (`kelas_id`,
`mapel`, `bulan`, `urutan_bulan`, `baris_sheet`, `nama_materi`, `tanggal`);
isi 0 baris (tabel `nilai_materi` masih kosong); `anon` dan `authenticated`
tidak bisa SELECT, `service_role` bisa. Tercatat di riwayat migrasi sebagai
`011_kerangka_materi`. Pembatalan tetap `DROP VIEW IF EXISTS kerangka_materi;`.

**Data nyata** (ekspor file kelas dan Master Rekap Juwana, Pati, Kudus dari
Google Drive pemilik, diubah ke tabel 2D di luar repo, dijalankan dengan kode
`ad52de2`: `bacaMateriDariTabel`, `rekonsiliasiMateri`, `temuanMateri`,
penyaringan roster seperti `prosesMateriKelas`, lalu modul tampilan dengan
kerangka):

| | Juwana | Pati | Kudus (pertama kali) |
|---|---|---|---|
| Kelas terbaca, galat | 6, 0 | 7, 0 | 7, 0 |
| Siswa per kelas | 17/13/5/5/7/10 | 24/25/25/22/14/17/**26** | 19/16/16/20/22/18/24 |
| Baris `nilai_materi` | 5.978 | 8.164 | 17.163 |
| Rekonsiliasi cocok / master kosong / tanpa NIS / hilang / selisih | **849** / 0 / 0 / 0 / 0 | **1.374** / 6 / 9 / 0 / 0 | **1.970** / 2 / 0 / 0 / 0 |
| Kartu mapel-bulan orang tua | 849 | 1.365 | 1.898 (guru 1.970; selisihnya mapel yang seluruh barisnya tanpa nama) |
| Label beda antarsiswa (guru / orang tua) | 0 / 0 | 0 / 0 | 0 / 0 |
| Label kartu siswa ≠ kartu sekelas (pasangan diperiksa) | 0 (1.380) | 0 (2.323) | 0 (3.437) |
| Kalimat berubah karena kerangka | 0 | 0 | 0 |
| Teks rusak / "sangat kurang" ke orang tua | 0 / 0 | 0 / 0 | 0 / 0 |
| Kelas-bulan berkartu sekelas | 27 dari 31 | 26 dari 29 | 31 dari 35 |

Catatan:
- Pati **persis sama** dengan Gerbang B (12.4): 1.374 / 6 / 9, kartu 1.365,
  tanpa Bulan 5, teks 2, NIS kembar 3, kolom tanpa NIS 3, nyasar 2, nama
  kosong 1. Kelas 6 terbaca 26 siswa. Temuan bagian 8 untuk Pati belum
  dibetulkan di sheet.
- Juwana bertambah dari 839 menjadi 849 kartu (data baru sejak 5 Desember),
  tetap nol selisih; nama materi kosong turun dari 4 menjadi **2** (Kelas 4
  B. Indonesia).
- "Kalimat berubah 0" berarti data nyata saat ini belum memuat keadaan C1
  (penilaian susulan sebagian siswa). Kerangka tidak mengubah apa pun pada
  data yang ada, dan akan menyeragamkan label begitu keadaan itu muncul.
- **Kudus, temuan baru untuk pemilik** (tidak menghalangi Juwana/Pati):
  1. Teks di sel nilai: Kelas 1 B. Indonesia sel J10 (`-`), Kelas 4 IPA sel
     L30 (`1 00`). Ketik ulang sebagai angka atau kosongkan.
  2. Nilai di luar 0-100: Kelas 2A IPA sel M28 dan H29 (`108`).
  3. Rekonsiliasi Kelas 2A, Oktober, IPA: satu siswa punya nilai materi
     (rata-rata 100) tetapi rata-rata di Master kosong; periksa rumus Rekap
     Kelas baris siswa itu (pola sama dengan cacat J100 Pati, bagian 2.2).
  4. Baris bernilai tanpa nama materi: 36 (Kelas 3 Matematika 12, Kelas 5
     Matematika 6, Kelas 6 B. Indonesia 3, Kelas 6 IPA 15). Kartu tetap
     aman (label "penilaian ke-N"), tetapi orang tua tidak mendapat kalimat
     untuk mapel yang seluruh barisnya tanpa nama. Ini juga kasus "bulan
     yang seluruh namanya kosong tetapi bernilai" (11.6), kini terbukti di
     data nyata tanpa galat.
  5. `KELAS_DIHARAPKAN` bawaan di `sync.js` sudah sama dengan kelas Kudus.

### 18.6 Status: Fase 6 SELESAI (9 Desember 2026)

Gerbang E selesai. PR #52 (Fase 6) dan #51 (rencana, bagian 17-18)
digabung; R-F6-1 dikerjakan manajer di PR #53 dan digabung (pratinjau hapus
satu SELECT dengan tiga pemeriksaan Postgres baru, panduan batas waktu,
komentar kerangka). Migrasi 011 di produksi (18.5); data nyata tiga
sekolah bersih dari sisi kode (18.5). Vercel menerbitkan `main`.

**Jadwal pemicu** (pertanyaan pemilik): `sinkronkanMateri` boleh setiap 6 jam
seperti `sinkronkanSemua`, atau harian. Urutan tidak wajib dan keduanya boleh
bertumpuk: tidak ada kunci bersama, `kelas` di-upsert idempoten oleh
keduanya, dan materi hanya menulis `nilai_materi`. Akibat urutan terbalik
hanya untuk siswa yang baru ditambahkan di Master: FK `nilai_materi.nis →
siswa` menolak paket kelasnya, kelas itu `[GAGAL]` tanpa sapu (data lama
utuh), lalu beres pada jalan berikutnya. Panduan bagian 5 sudah memuat ini.

Tahap berikutnya sepenuhnya tugas pemilik: aktivasi Juwana mengikuti
`docs/PANDUAN_AKTIVASI_MATERI.md`, pembetulan sheet Pati (bagian 8) dan
Kudus (18.5), lalu Pati dan Kudus.

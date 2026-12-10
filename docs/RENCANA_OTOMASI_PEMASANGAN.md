# Rencana Otomasi Pemasangan Sekolah dan File Kelas

Dokumen kerja untuk pelaksana (Sonnet) dan manajer (QC). Ditulis 9 Desember
2026 oleh manajer, dari pemeriksaan langsung atas file spreadsheet nyata
(SD Pati Kelas 3 dan Kelas 6, PG Kudus PG Kecil, TK Pati TK A1, Master
Rekap SD Pati dan PG Kudus).

**Baca seluruh dokumen ini sebelum menulis satu baris kode.** Bagian 2 dan 3
adalah peta rumus yang sebenarnya. Kalau dilewati, generator akan menulis
rumus yang "kelihatan benar" tetapi salah menghitung.

---

## 0. Aturan kerja untuk pelaksana

1. **Data nyata dilarang** di berkas uji, dokumen, komentar, maupun pesan
   commit. Larangan ini mencakup nama, NIS, nomor WA, email guru, dan ID
   file Google. Fixture di `scripts/data-cetak-biru/` hanya berisi rumus.
   Siswa contoh memakai nama sintetis ("Siswa 01") dan NIS 9001 dst.
2. **Jangan menjalankan SQL apa pun ke basis data produksi.** Migrasi ditulis
   sebagai berkas dan diuji di Postgres lokal. Manajer yang menerapkannya,
   dengan izin pemilik.
3. **Jangan menyentuh** tabel `ekskul_*`, token orang tua, `quran_mapping.js`,
   atau `lib/poin.js` (kecuali Fase T, dan hanya bila pemilik mengizinkan
   tertulis).
4. **Isi fungsi `sinkronkanSemua()`, `bacaMasterRekap()`, dan
   `sinkronkanDariMaster()` di `sync.js` maupun `sync-pg.js` TIDAK BOLEH
   berubah satu karakter pun.** Yang boleh berubah adalah *deklarasi
   konstanta* di bagian konfigurasi (lihat 4.7). Kepatuhan ini dijaga uji
   otomatis yang membandingkan isi ketiga fungsi itu dengan versi di `main`
   (Fase 3).
5. **Tidak ada pustaka baru.** Kode Apps Script memakai layanan bawaan Google
   saja. Kode Next.js tetap JavaScript tanpa dependensi tambahan.
6. Satu fase = satu PR draft ke cabang kerja. Semua skrip uji lama harus tetap
   hijau. Laporan memakai format di bagian 10.
7. **Kalau ragu, berhenti dan tanyakan.** Jangan menebak tata letak sheet.
   Semua yang perlu diketahui ada di fixture. Kalau tidak ada di sana, tulis
   pertanyaannya di laporan.

---

## 1. Tujuan dan keputusan pemilik (mengikat)

### 1.1 Masalah yang diselesaikan

Saat ini setiap sekolah baru (dan setiap tahun ajaran baru) dipasang dengan
tangan:

1. file kelas disalin dari template, identitas diketik di tiap file;
2. kelas yang siswanya tidak 25 harus dilebarkan atau dibiarkan kosong, dan
   pelebaran manual terbukti menghasilkan rumus yang tidak konsisten
   (bagian 3.2);
3. Master Rekap diisi rumus IMPORTRANGE satu per satu, dengan slot baris yang
   dihitung sendiri;
4. Apps Script ditempel dan diisi konfigurasinya, pemicu dibuat satu per satu.

Setiap langkah bergantung pada ketelitian, dan kesalahannya tidak bersuara.

### 1.2 Keputusan pemilik

| # | Keputusan | Akibat untuk rancangan |
|---|---|---|
| K1 | **Tetap memakai spreadsheet.** Di sisi guru tidak ada yang berubah. | Nama sheet, tata letak, letak kolom input, dan cara mengisi tetap sama. Yang diotomasi hanya pemasangan dan perawatan. |
| K2 | **Template maksimal 25 siswa** sebagai bentuk dasar. Jumlah baris disesuaikan otomatis: **kurang dari 15 siswa → 15 baris**; **15 atau lebih → jumlah siswa + cadangan (3 sampai 5)**. | Rumus kapasitas di 4.2. Generator harus bisa **menyempitkan** (file baru) dan **melebarkan** (file baru dan file berjalan). |
| K3 | **Satu kunci sinkron yang sama untuk semua sekolah** (`SYNC_SHARED_SECRET`), bukan kunci per sekolah. Pemilik menerima risikonya karena kepala sekolah dipercaya. | Kode Apps Script benar-benar identik antar sekolah. Sebagai ganti pengaman kunci per sekolah, server memasang **pengaman salah-salin** yang tidak menambah kerja (4.8). |
| K4 | Alur data harus tetap teliti dan valid: sheet input → Rekap Kelas di tiap file → Master Rekap → database. | Seluruh rumus ditulis dari satu cetak biru dan bisa diaudit ulang kapan saja (Periksa Rumus). |

> Tafsiran manajer atas K3: "kunci" di sini adalah `SYNC_SECRET`. Untuk
> proteksi sel rumus (4.9) dipakai mode **peringatan saja**, sehingga tidak
> ada daftar izin per guru yang perlu dikelola. Bila tafsiran ini keliru,
> pemilik meralatnya di Gerbang 0.
>
> **Dikonfirmasi pemilik (Gerbang 0 butir 4):** "kunci" = `SYNC_SECRET`,
> satu kunci yang sama untuk semua sekolah. Pemilik sengaja tidak memakai
> kunci per sekolah agar Vercel tidak perlu menyimpan satu kunci untuk
> setiap sekolah baru.

### 1.3 Hasil akhir yang diharapkan

Memasang sekolah baru menjadi:

1. Salin satu file **Master Template** (sesuai jenjang) di Drive.
2. Buka salinannya, isi sheet **Pengaturan**: kode, nama, area, jenjang,
   tahun ajaran, dan daftar kelas (nama, wali, perkiraan jumlah siswa).
3. Menu **SiPaGi → Pemasangan → Buat File Kelas**. Folder, file kelas, rumus,
   kapasitas, identitas kelas, validasi, dan proteksi terpasang sendiri.
4. Menu **Pasang Kunci Sinkron** (sekali, tempel kunci bersama) dan **Pasang
   Pemicu Otomatis**.
5. **Cek Kesehatan Data**, lalu sinkron pertama.

Tidak ada rumus yang diketik tangan. Tidak ada IMPORTRANGE. Tidak ada kode
yang disunting.

---

## 2. Peta alur rumus (dari file nyata)

Fixture lengkap ada di `scripts/data-cetak-biru/`. Formatnya: per sheet,
daftar `rentang` dan `rumus_sel_pertama`. Sel-sel dalam satu rentang punya
rumus yang sama secara relatif, seperti hasil "tarik ke bawah". Fixture juga
memuat validasi data, format bersyarat, sel gabung, dan rentang grafik.

Notasi di bawah: **N** = kapasitas kelas (jumlah baris/kolom siswa yang
disediakan). **Z** = huruf kolom siswa terakhir di sheet mapel SD, yaitu
kolom ke-(5+N), sehingga N=25 → `AD`. **R** = baris terakhir Rekap Kelas =
`1 + 12N`.

### 2.1 Keluarga SD (nilai 0-100): `Data Siswa`, `B. Indonesia`, `Matematika`, `IPA`, `Tahfidz`, `Tahsin`, `Grafik 3 Mapel`, `Grafik Tahfidz`, `Grafik Tahsin`, `Grafik Siswa`, `Rekap Kelas`

```
Data Siswa  (input guru)
  A2:A(N+1) No | B Nama Lengkap | C Nama Panggilan | D NISN/NIS | E No WA
  G2:H4 blok identitas: H2 Kelas, H3 Wali Kelas, H4 Tahun ("2026-2027")
      │
      ├─► B. Indonesia  F5 = TRANSPOSE('Data Siswa'!D2:D(N+1))   ← NIS ke samping
      │                 F6 = TRANSPOSE('Data Siswa'!C2:C(N+1))   ← nama panggilan
      │     baris 7..198: A Tgl, B Bulan (dropdown), C Pengampu, D No Modul, E Materi
      │     F7:Z198   = NILAI (input guru; angka, "i", "s", "a")
      │     kolom ringkas tepat setelah Z (6 kolom), per baris 7..198:
      │       Z+1 SPARKLINE | Z+2 "Jumlah Siswa" COUNTA($F$6:$Z$6)
      │       Z+3 "Siswa Tidak Masuk" COUNTIF i/s/a | Z+4 "Jumlah Siswa Yang Tuntas" teks
      │       Z+5 "Prosentase Siswa Tuntas" | Z+6 "Rata-Rata" AVERAGE(F:Z)
      │     judul baris 5 di kolom Z+2..Z+6 ("Jumlah Siswa" dst.) = PENANDA
      │     akhir kolom siswa bagi pembaca materi sync.js
      │
      ├─► Matematika, IPA  F5:Z6 = ='B. Indonesia'!F5 (per sel, relatif)
      │     susunan baris/kolom ringkas sama dengan B. Indonesia
      │
      └─► (lewat Grafik 3 Mapel)
Grafik 3 Mapel  B7 = TRANSPOSE('B. Indonesia'!F6:Z6)   ← nama panggilan ke bawah
      │     D/E/F 7..(6+N) = rata-rata bulan $B$3 per mapel (FILTER+INDEX+MATCH nama)
      │     baris ringkas di bawah tabel (template: D32 rata, D33 % tuntas)
      │     tabel sebaran I25:N34, narasi A34, H35
      ▼
Tahfidz, Tahsin  B7:B(6+N) = ='Grafik 3 Mapel'!B7 (relatif)
      │     C5:N5 nama bulan, C6:N6 TARGET (input), C7:N(6+N) CAPAIAN (input)
      │     O:P tabel peta poin → nama surah/bab (Tahfidz O4:P54, Tahsin O6:P34)
      ▼
Grafik Tahfidz / Grafik Tahsin  baris 6..(5+N), B = ='Grafik 3 Mapel'!B7
Grafik Siswa  B1 = dropdown nama (sumber Tahfidz!B7:B(6+N)), 12 baris bulan 6..17
      ▼
Rekap Kelas  (tanpa input guru; kolom A:P seluruhnya rumus)
  12 blok bulan × N baris. Blok b (1..12): baris 2+(b-1)N sampai 1+bN.
  D(awal blok) = FILTER('Data Siswa'!$B$2:$E$(N+1), 'Data Siswa'!$C$2:$C$(N+1) <> "")
                 ← meluap ke D:G (Nama Lengkap, Nama Siswa, NIS, No WA)
  H(awal blok) = ARRAYFORMULA(IF(ISBLANK($E$2:$E$(N+1)), "", "<Bulan b>"))
  A2/B2/C2/I2 = ARRAYFORMULA(IF(ISBLANK($E$2:$E$R), "", <Tahun|Kelas|Wali|90>))
  J/K/L r = rata-rata mapel untuk siswa $E r bulan $H r (sampai baris 994)
  M/O r = target Tahfidz/Tahsin bulan $H r;  N/P r = capaian siswa $E r
  kolom Q ke kanan: tabel statis buatan sekolah (SD: U4:Z31). JANGAN DISENTUH.
      ▼
Master Rekap Sheet1  (sekarang) A2, A302, A602, ... = IMPORTRANGE(<file>, "Rekap Kelas!A2:P301")
      ▼
sync.js bacaMasterRekap()  membaca berdasarkan NAMA JUDUL kolom, melewati
baris kosong. Tidak peduli batas blok atau slot.
```

### 2.2 Keluarga PG (dipakai juga oleh **TK**): `Data Siswa`, `B. Indonesia`, `Matematika`, `Tahfidz`, `Tahsin`, `Grafik B. Indo`, `Grafik Mtk`, `Grafik Tahfidz`, `Grafik Tahsin`, `Grafik Siswa`, `Rekap Kelas`

```
Data Siswa  sama dengan SD.
Keempat sheet input (B. Indonesia, Matematika, Tahfidz, Tahsin) — siswa KE BAWAH:
  A7:A(6+N) = IF(B7="", "", ROW()-6)
  B7:B(6+N) = ='Data Siswa'!C2 (relatif: baris r → 'Data Siswa'!C(r-5))
  baris 5: nama bulan di C, E, G, ... (pasangan Target|Capaian, sel gabung)
  baris 6: "Target" | "Capaian"
  C7:Z(6+N) = INPUT (Target di kolom ganjil pasangan, Capaian = +1)
  AA:AB baris 4..54 = tabel "Keterangan" peta poin → nama. JANGAN DIGESER.
Grafik B. Indo / Mtk / Tahfidz / Tahsin  baris 6..(5+N), B = ='Data Siswa'!C2
Grafik Siswa  B1 dropdown nama; C..J baris 6..17 per bulan (target/capaian)
Rekap Kelas  blok bulan sama dengan SD; I..P per baris:
  I = INDEX('B. Indonesia'!$C$7:$Z$(6+N), MATCH($E r, ...$B$7:$B$(6+N),0), MATCH($H r, ...$C$5:$Y$5,0))      ← target
  J = sama, kolom +1                                                                                    ← capaian
  K/L Matematika, M/N Tahfidz, O/P Tahsin
Master Rekap PG  judul kolom: ... Target B. Indo | Capaian B. Indo | Target MTK | Capaian MTK | ...
  dibaca sync-pg.js.
```

**TK memakai tata letak PG**, terbukti dari file TK A1: sheet dan rumusnya
identik dengan PG Kecil. Peta poin B. Indonesia dan Matematika TK sama
dengan PG. Peta Tahfidz dan Tahsin TK **berbeda** dari PG dan sama dengan
peta SD (`quran_mapping.js`): Tahfidz TK = SD poin 1-48, Tahsin TK = SD poin
1-24 (poin 22-24 Ikhfa', Idghom, Idhar dikonfirmasi pemilik 10 Desember 2026;
file TK A1 masih memuat sisa PG di tiga poin itu, lihat P12). Lihat Fase T.

Audit 10 Desember 2026 atas **seluruh** file kelas PG (Jepara 2, Juwana 1,
Pati 4, Kudus 3) dan TK A1: rumus, validasi, format bersyarat, sel gabung,
dan tabel Keterangan identik dengan fixture `template-pg-25.json` /
`template-tk-25.json`. Satu-satunya penyimpangan rumus adalah rumus nama
yang tertimpa ketikan di satu file (3.5, A2). Perbedaan rentang grafik antar
file hanya akibat ekspor xlsx (sebagian file mengekspor seri grafik kosong),
bukan perbedaan isi.

### 2.3 Rumus yang menyimpan larik (penting untuk Apps Script)

Di fixture, sel bertanda `"larik": true` adalah rumus larik. Di Google Sheets,
sel `A2`, `B2`, `C2`, `I2`, `H(awal blok)` di Rekap Kelas, `C7` di Grafik 3
Mapel, dan sejenisnya ditulis sebagai `=ARRAYFORMULA(...)`. Ekspor xlsx
membuang pembungkus itu.

Aturan menulis rumus:

- Rumus berbentuk `IF(ISBLANK(<rentang>), ...)` dan rumus lain yang harus
  meluap **wajib** dibungkus `ARRAYFORMULA(...)` saat ditulis lewat
  `setFormula`.
- `TRANSPOSE(...)` dan `FILTER(...)` meluap sendiri tanpa pembungkus.

Aturan membandingkan rumus (audit, uji golden). Dua rumus dianggap sama bila
setelah dinormalkan identik:

- buang `=ARRAYFORMULA(` ... `)` terluar;
- nama fungsi tidak peka huruf besar/kecil (`average` = `AVERAGE`,
  `COUNTIFs` = `COUNTIFS`);
- spasi di luar tanda kutip diabaikan.

### 2.4 Aturan yang tidak boleh dilanggar generator

1. **Rumus dan input tidak pernah bercampur.** Generator hanya menulis sel
   rumus dan sel identitas. Sel input guru dan isi kolom Q+ Rekap Kelas tidak
   pernah ditimpa.
2. **Tabel peta poin tidak boleh bergeser.** Tabelnya ada di `O:P` (Tahfidz
   dan Tahsin SD) dan `AA:AB` (sheet input PG). Jadi **dilarang
   `insertRows`/`deleteRows` penuh** di sheet berisi siswa ke bawah. Baris
   7..54 sudah tersedia dan kosong di luar tabel peta (diperiksa:
   SD A:N baris 32-54 kosong, PG A:Z baris 32-54 kosong). Siswa ke-26 dst.
   cukup ditulis di baris kosong itu dengan menyalin format baris
   sebelumnya, khusus untuk kolom A:N (SD) atau A:Z (PG).
3. **Sheet berisi siswa ke samping** (mapel SD) boleh `insertColumns` /
   `deleteColumns` **hanya di dalam rentang kolom siswa** (F..Z), supaya
   kolom ringkas ikut bergeser utuh.
4. **Setelah setiap operasi struktur, SEMUA rumus di area yang dikelola
   ditulis ulang dari cetak biru.** Penyesuaian rujukan otomatis oleh Google
   tidak pernah dijadikan sandaran. Karena itu emulator uji tidak perlu
   meniru penyesuaian rujukan.
5. Grafik, format bersyarat, dan validasi yang rentangnya bergantung pada N
   diperbarui secara eksplisit (daftar di 4.3.4).

---

## 3. Temuan cacat di template yang beredar

Ini **bukan** tugas memperbaiki file satu per satu dengan tangan. Cetak biru
(bagian 4.3) langsung menulis bentuk yang benar, dan fungsi **Perbaiki Rumus**
(Fase 8) membetulkan file yang sedang berjalan.

### 3.1 Cacat rumus di template SD (Pati Kelas 3, template baku)

| Kode | Letak | Cacat | Akibat | Perbaikan di cetak biru |
|---|---|---|---|---|
| P1 | Rekap Kelas `J100`, `K100`, `L100` | Rujukan `$E994`/`$H994`, padahal seharusnya `$E100`/`$H100` | Satu siswa di blok Oktober rata-ratanya kosong padahal nilainya ada (butir 1 di `KELAS_LEBIH_25.md`). **Masih ada di file Pati Kelas 3.** | Semua baris memakai baris sendiri |
| P2 | Grafik Siswa `C6:E17` | Rentang nilai berhenti di baris `$100`, sedangkan sheet mapel menyediakan sampai 198 | Grafik dan rapor cetak per siswa kehilangan penilaian setelah baris 100 | `$994`, sama dengan Rekap Kelas |
| P3 | Grafik Siswa `G6:G17`, `I6:I17` | Tahfidz/Tahsin `$C$7:$N$30` dan `$B$7:$B$30` (24 siswa) | Siswa ke-25 tidak punya capaian Tahfidz/Tahsin di rapor cetak | `6+N` |
| P4 | Grafik 3 Mapel `H35` | `$B$7:$B$21`, `D7:D21` (15 siswa) | Kalimat "siswa terbaik" salah bila siswa terbaik di urutan 16-25 | `6+N` |
| P5 | Grafik Tahfidz/Tahsin `K26` | `MATCH(MAX(D6:D20), D6:D30, 0)` | Kalimat capaian tertinggi salah bila tertinggi di urutan 16-25 | `D6:D(5+N)` di kedua tempat |
| P6 | Judul `H3` semua sheet grafik (SD dan PG) | `"(2026/2027)"` ditulis mati | Tahun ajaran baru tetap tertulis 2026/2027 | `SUBSTITUTE('Data Siswa'!$H$4, "-", "/")` |
| P7 | Grafik Tahfidz/Tahsin, rentang grafik | `B6:B31` (26 baris untuk 25 siswa) | Satu kategori kosong di grafik | `B6:B(5+N)` |
| P10 | `AG8`, `AH8` mapel SD; kolom N Rekap (`E2` tanpa `$`) | Anomali penulisan, hasil sama | Tidak ada; mengganggu audit | Seragamkan dengan pola mayoritas |
| P11 | Grafik 3 Mapel `I29:K33` (tabel sebaran) | Batas `<=70` lalu `>=71`, `<=98` lalu `>=99`. Rata-rata desimal (70,5 atau 98,5) tidak masuk rentang mana pun | Tabel sebaran di rapor PDF tidak menjumlah seluruh siswa (temuan #10 di `PERBAIKAN_SPREADSHEET.md`) | **Butuh persetujuan pemilik**, lihat 3.4 |

### 3.2 Bukti bahwa pelebaran manual tidak konsisten (Pati Kelas 6, 26 siswa)

Dibandingkan dengan template 25 (fixture `template-sd-26-dilebarkan.json`):

- Rentang kolom siswa: B. Indonesia dan Matematika diperlebar sampai `AF`
  (27 kolom, satu melewati kolom siswa terakhir), sedangkan IPA sampai `AE`.
- Tahfidz punya rumus untuk 27 baris (`A7:A33`), Tahsin 26 baris (`A7:A32`).
- Grafik Siswa Tahsin: `INDEX(Tahsin!$C$7:$N$30, MATCH(..., Tahsin!$B$7:$B$32, 0))`.
  Ukuran kedua rentang tidak sama, jadi siswa ke-25 dan 26 salah ambil.
- Larik A/B/C/I Rekap Kelas sampai baris 320, sedangkan J..P sampai 312.
- Cacat P1 sampai P5 tetap ada.

Kesimpulan: pelebaran harus dikerjakan mesin dari satu sumber. Fixture 26
siswa dipakai sebagai **contoh kesalahan**, bukan sebagai acuan benar.

### 3.3 Cacat di template PG/TK dan Master

| Kode | Letak | Cacat | Perbaikan |
|---|---|---|---|
| P8 | PG Grafik Siswa, validasi `B1` | Sumber dropdown `Tahfidz2!$B$7:$B$31`: sheet tidak ada, dropdown rusak | `Tahfidz!$B$7:$B$(6+N)` |
| P9 | PG Rekap Kelas `R1` | `=FORMULATEXT(#REF!)` sisa | Hapus |
| M1 | Master PG Kudus | Blok kelas ketiga mulai `A603`, bukan `A602` | Hilang dengan sendirinya: Master tidak lagi memakai slot (4.5) |
| M2 | Master SD Pati | Kelas 6 (313 baris) harus ditaruh paling akhir agar tidak menimpa slot berikutnya | Hilang dengan sendirinya (4.5) |
| P12 | TK Tahsin `AB27:AB29` (poin 22-24) | Masih huruf hijaiyah sisa template PG (`س`, `س`, `ش`); legenda `Grafik Tahsin!P24:P26` kosong | Isi `Ikhfa'`, `Idghom`, `Idhar` (keputusan pemilik) dan `P24:P26` = `=Tahsin!AB27` dst. Dikerjakan di template induk TK, bukan oleh generator rumus. |
| P13 | TK `Grafik Tahfidz` kolom O:P | Legenda berupa teks ketikan, bukan rumus `=Tahfidz!AB..` seperti PG; tabel Keterangan TK 48 baris (`AA6:AB53`) | Biarkan sebagai nilai milik template TK; `PENGECUALIAN_GOLDEN` TK mencatatnya |
| M3 | Master TK ("Salinan Master Rekap PG Jepara") | Hasil salin Master PG Jepara: IMPORTRANGE masih menunjuk **dua kelas PG Jepara**, TK A1 belum ada. Bila skrip TK dijalankan dengan Master ini, siswa PG Jepara masuk sebagai siswa TK. | Pemilik: ganti sebelum TK diaktifkan. Pengaman permanen: 4.5 butir 3a dan 4.8 (server menolak kiriman Master yang bukan Master resmi sekolah itu). |
| D1 | `sync.js` komentar kepala | Memuat ID file kelas Kudus yang nyata | Hapus dari komentar (Fase 3). Riwayat git tetap memuatnya. Risikonya rendah karena file tidak dibagikan publik. |

### 3.4 P11 (sebaran nilai): usulan, menunggu persetujuan pemilik

Dasbor (`lib/statistik.js`, `RENTANG`) membulatkan nilai lebih dulu, lalu
memakai rentang `< 70`, `70–79`, `80–89`, `90–98`, `99–100`. Usulan: tabel
sebaran di spreadsheet dibuat **sama persis dengan dasbor**, sehingga rapor
PDF dan dasbor tidak pernah berbeda. Nilai 0 di kolom D/E/F Grafik 3 Mapel
berarti "belum ada nilai" (hasil `IFERROR(..., 0)`), jadi tidak dihitung.

Untuk kolom D, rentang `min..max` (bilangan bulat), dengan e = `6+N`:

```
=SUMPRODUCT(ISNUMBER(D7:De) * (IFERROR(D7:De,0) > 0)
            * (IFERROR(ROUND(D7:De,0),-1) >= min) * (IFERROR(ROUND(D7:De,0),-1) <= max))
```

`< 70` tidak memakai syarat `min` (cukup nilai > 0 dan bulat <= 69; QC
Fase 1), sehingga 0 < nilai < 0,5 tetap masuk `< 70` seperti dasbor.
`99–100` memakai `min = 99`, `max = 100`. Label di `H29:H33` diganti
menjadi `< 70`, `70–79`, `80–89`, `90–98`, `99–100` (tanda pisah en, sama
dengan `RENTANG`).

Batas yang diketahui (diterima): bila rata-rata seorang siswa benar-benar
0 (semua nilai bulan itu 0), `sync.js` mengirim 0, bukan NULL, dan dasbor
menghitungnya di `< 70`, sedangkan tabel sebaran sheet tidak. Kasus ini
hanya terjadi bila guru mengisi 0 untuk semua materi.

Bentuk rumus ini harus terbukti dihitung benar oleh Google di Gerbang G.
**Bila pemilik menolak, P11 dilewati** dan rumus template dipertahankan apa
adanya.

### 3.5 Kesalahan isian di file yang sedang berjalan (audit 10 Desember 2026)

Bukan cacat template, melainkan kesalahan saat pemasangan atau pengisian.
Dicatat karena masing-masing harus **tertangkap otomatis** oleh sistem baru.

| Kode | Letak | Dampak di produksi (dicek ke basis data) | Pengaman yang menangkapnya |
|---|---|---|---|
| A1 | PG Pati, file kelas "B2": `Data Siswa!H2` berisi `A2` | Kelas A2 berisi 18 siswa (11 + 7 dari B2); kelas B2 tidak ada | 4.5 butir 3 dan 3a: nama kelas di file harus sama dengan Pengaturan, dan tidak boleh ada dua file dengan nama kelas sama |
| A2 | PG Jepara, file "PG Kecil": `B. Indonesia!B7:B13` berisi nama ketikan, bukan `='Data Siswa'!C2` dst.; satu nama berbeda dari nama panggilan di Data Siswa | Satu siswa tidak punya data B. Indonesia di dasbor walau 6 nilai sudah diisi di sheet (MATCH nama panggilan gagal) | `periksaRumus` (4.4) dan proteksi peringatan (4.9) |
| A3 | PG Jepara, file "PG Besar": 10 nama di Data Siswa, 8 siswa di basis data | Dua siswa tidak tersinkron (dugaan: NIS kosong atau ganda; belum dipastikan) | Validasi NIS unik dan wajib (4.9) dan 4.5 butir 3b |

**Nama kelas bebas per sekolah.** Setiap PG/TK memakai penamaan dari kepala
sekolahnya ("A1/B2", "PG Kecil/PG Besar", "Playgroup"). Sistem **tidak**
boleh memaksakan pola nama. Yang dijaga hanya: unik dalam satu sekolah, dan
sama antara Pengaturan dan `Data Siswa!H2` file kelasnya.

---

## 4. Rancangan

### 4.1 Komponen

| Komponen | Berkas | Isi |
|---|---|---|
| A. Cetak biru (fungsi murni) | `pemasangan.js` (berkas Apps Script baru, satu proyek dengan `sync.js`) | `cetakBiru(jenjang, N)` → daftar `{sheet, sel, rumus, larik}` + daftar rentang grafik/validasi/format bersyarat. Tanpa layanan Google. |
| B. Operator Google | `pemasangan.js` | Menerapkan cetak biru ke Spreadsheet sungguhan: buat file dari template, ubah kapasitas, tulis identitas, audit, cadangan. |
| C. Sheet `Pengaturan` | di Master Rekap | Satu-satunya tempat identitas sekolah dan daftar kelas. |
| D. Pemuat konfigurasi | `sync.js`, `sync-pg.js` (bagian konfigurasi saja) | Konstanta diisi dari `Pengaturan` + Script Properties; mundur ke nilai di kode bila `Pengaturan` belum ada. |
| E. Perbarui Master | `pemasangan.js` | Menggantikan IMPORTRANGE: menyalin nilai Rekap Kelas tiap file ke Sheet1. |
| F. Penjadwal | `pemasangan.js` | Satu pemicu per jam memutuskan apa yang dijalankan; LockService; catatan durasi. |
| G. Pengaman | `pemasangan.js` | Validasi data, proteksi mode peringatan, penjaga kapasitas, cadangan sebelum ubah struktur. |
| H. Server | `app/api/sync/route.js`, `lib/`, `migrasi/012-...sql` | Pengaman salah-salin (ikatan Master) + versi skrip. |
| I. Dokumen | `docs/PANDUAN_PEMASANGAN_SEKOLAH.md` + pembaruan dokumen lama | Langkah pemilik, bahasa awam. |

`pemasangan.js` dipakai bersama oleh Master SD (bersama `sync.js`) dan Master
PG/TK (bersama `sync-pg.js`). Isinya harus sama persis di keduanya. Jenjang
dibaca dari `Pengaturan`.

### 4.2 Aturan kapasitas

```
CADANGAN_SISWA = 5         // dapat diubah pemilik di Pengaturan: 3, 4, atau 5
MIN_KAPASITAS  = 15
MAKS_KAPASITAS = 40        // batas aman tata letak (baris 7..46 sheet ke bawah)

kapasitas(n) = min(MAKS_KAPASITAS, max(MIN_KAPASITAS, n + CADANGAN_SISWA))
```

| n siswa | kapasitas (cadangan 5) | catatan |
|---|---|---|
| 6 | 15 | kelas PG/TK kecil |
| 10 | 15 | |
| 12 | 17 | lihat catatan di bawah |
| 19 | 24 | |
| 24 | 29 | melewati 25, otomatis dilebarkan |
| 36 | 40 | dibatasi MAKS; Cek Kesehatan memperingatkan |
| 41 ke atas | **galat** | `kapasitas()` melempar galat; kelas harus dipecah (QC Fase 1) |

Catatan untuk pemilik: aturan K2 dibaca harfiah sebagai "kurang dari 15 → 15
baris". Kelas 14 siswa lalu hanya punya 1 baris cadangan. Rumus di atas
memakai `max(15, n + cadangan)`, sehingga kelas kecil pun selalu punya
cadangan penuh (12 siswa → 17 baris). Bila pemilik menginginkan bentuk
harfiah, cukup ubah satu baris: `n < 15 ? 15 : n + CADANGAN_SISWA`. Diputuskan
di Gerbang 0.

Aturan pakai:

- **File baru**: kapasitas dari "Perkiraan Jumlah Siswa" di Pengaturan.
- **File berjalan**: kapasitas **hanya boleh naik**. Penyempitan file yang
  sudah berisi data tidak pernah dilakukan.
- **Kapan naik**: penjaga kapasitas (4.9) melapor bila sisa baris kosong
  kurang dari 2, lalu menawarkan **Perbesar Kapasitas** ke `kapasitas(n)`
  yang baru. Pelebaran otomatis tanpa klik hanya bila pemilik menyalakan
  `Perbesar Otomatis = Ya` (bawaan: Tidak), dan hanya pada jam 01.00-04.00.
- **Lembar grafik**: tinggi tata letaknya `T = max(N, 25)`. (Diubah saat QC
  Fase 1: rencana awal memakai `hideRows` dan `insertCells`. `hideRows`
  ikut menyembunyikan tabel rekap di kolom H:N baris 24-36, dan
  `insertCells` A:E memotong sel gabung narasi `A32:J33`.)
  - N <= 25: tata letak 25 baris dipakai apa adanya. Rumus dan rentang
    grafik memakai N baris; baris `7+N..31` (Grafik 3 Mapel) dan `6+N..30`
    (grafik lain) dibiarkan kosong, **tidak disembunyikan**, tidak dihapus.
  - N > 25: **blok bawah dipindah** dengan `Range.moveTo` sejauh `T-25`
    baris (atau `T_baru - T_lama` saat Perbesar Kapasitas). `moveTo`
    membawa nilai, format, dan sel gabung.
    - Grafik 3 Mapel: blok `A32:F36` (Rata-Rata, Ketuntasan, narasi
      `A34:F36`) → mulai baris `7+T`.
    - Grafik Tahfidz/Tahsin SD dan keempat grafik PG/TK: blok `A32:J33`
      (narasi) → mulai baris `7+T`.
    - Sebelum memindah, operator memastikan wilayah tujuan kosong; bila
      tidak, berhenti dengan galat (file tidak diubah).
    - Kolom H ke kanan (tabel rekap, sebaran, legenda O:P, grafik yang
      berjangkar di kolom H) tidak bergeser dan tidak bertabrakan dengan
      tabel siswa A:F sampai N = 40 (diperiksa di file Pati Kelas 3).
    - Sesudah memindah, seluruh rumus ditulis ulang dari cetak biru.

### 4.3 Cetak biru

#### 4.3.1 Cara membangunnya

Cetak biru **bukan** daftar rumus yang diketik ulang dari nol. Langkahnya:

1. Ambil teks rumus dari fixture `template-sd-25.json` / `template-pg-25.json`.
2. Ubah menjadi templat berparameter: setiap token rentang yang bergantung
   pada N diganti fungsi N. Daftar tokennya ada di 4.3.2.
3. Terapkan perbaikan P1-P10 (dan P11 bila disetujui).
4. **Uji golden**: `cetakBiru('SD', 25)`, setelah dinormalkan (2.3), harus
   **sama persis** dengan `template-sd-25.json` untuk setiap sel rumus,
   kecuali sel yang terdaftar di `PENGECUALIAN_GOLDEN` dengan kode
   perbaikannya. Hal yang sama berlaku untuk PG. Tidak boleh ada sel tambahan
   maupun sel yang hilang.
5. **Uji sifat** untuk N = 15, 17, 24, 25, 26, 29, 40:
   - jumlah blok 12;
   - blok tidak bertumpuk;
   - setiap rumus J/K/L/N/P baris r merujuk `$E r`/`$H r`;
   - setiap rentang siswa berakhir tepat di `6+N`, `5+N`, `N+1`, atau
     kolom Z sesuai jenisnya;
   - tidak ada rujukan ke kolom > Z di dalam rentang siswa;
   - kolom ringkas tepat di Z+1..Z+6;
   - tidak ada `#REF!` di teks rumus;
   - setiap rumus larik yang harus meluap ditandai.

#### 4.3.2 Token yang bergantung pada N

SD (template N=25 → N umum):

| Token di template | Menjadi | Dipakai di |
|---|---|---|
| `D2:D26`, `C2:C26`, `$B$2:$E$26`, `$C$2:$C$26`, `$E$2:$E$26` | `...(N+1)` | B. Indonesia F5/F6, Rekap D/H blok |
| `$E$2:$E$301` | `$E$2:$E$R` | Rekap A2, B2, C2, I2 |
| `F6:AD6`, `$F$6:$AD$6`, `$F$7:$AD$994`, `F r:AD r` | kolom akhir `Z` | mapel, Grafik 3 Mapel, Rekap J/K/L, Grafik Siswa |
| kolom ringkas `AE..AJ` | `Z+1..Z+6` | mapel |
| `$B$7:$B$31`, `$C$7:$N$31`, `B7:B31`, `D7:D31` (dst. E, F) | `...(6+N)` | Tahfidz/Tahsin, Grafik 3 Mapel, Rekap N/P, Grafik Siswa, validasi B1 Grafik Siswa |
| `B6:B30`, `D6:D30`, `E6:E30`, rumus baris 6..30 | `...(5+N)` | Grafik Tahfidz/Tahsin |
| baris ringkas `32`, `33` Grafik 3 Mapel; narasi `A34` | `7+T`, `8+T`, `9+T` | Grafik 3 Mapel |
| narasi `A32` Grafik Tahfidz/Tahsin | `32+(T-25)` | |
| awal blok Rekap `2, 27, 52, ...` | `2+(b-1)N` | Rekap D/H |
| rentang grafik (4.3.4) | sesuai N | grafik |

**Yang TIDAK bergantung pada N**: baris data mapel `7..198` (ringkas,
validasi Bulan, format bersyarat), batas rata-rata `$994`, tabel peta
`O:P`/`AA:AB`, `C5:N5`/`C5:Y5`, Grafik Siswa baris `6..17`, tabel sebaran
`I25:N34`.

PG: token `$C$7:$Z$31`, `$B$7:$B$31` → `(6+N)`; baris grafik 6..30 → `5+N`;
`$E$2:$E$301` → `R`; blok Rekap sama dengan SD; `'Data Siswa'!C2` relatif
per baris.

#### 4.3.3 Identitas yang ditulis generator (nilai, bukan rumus)

`Data Siswa!H2` = nama kelas, `H3` = wali kelas, `H4` = tahun ajaran
(`2026-2027`). Sumbernya baris kelas di Pengaturan. `A2:A(N+1)` = 1..N.

Label tabel sebaran SD (P11): `Grafik 3 Mapel!H29:H33` = `< 70`, `70–79`,
`80–89`, `90–98`, `99–100`, sama persis dengan label `RENTANG` di
`lib/statistik.js` (tanda pisah en). Di template sekarang labelnya
`... < 70`, `71-79`, `80-89`, `90-98`, `99-100` (diperiksa langsung di file
Pati Kelas 3; judul tabel `H27` "Keterangan", `I28:N28` nama mapel, tidak
diubah).

#### 4.3.4 Objek non-rumus yang bergantung pada N

| Objek | SD | PG |
|---|---|---|
| Grafik | Grafik 3 Mapel: `B7:B(6+N)`, `C7:F(6+N)` + judul seri `C5:F6`. Grafik Tahfidz/Tahsin: `B6:D(5+N)` + `C5`, `D5`. Grafik Siswa: tetap (12 bulan). | Grafik B. Indo/Mtk/Tahfidz/Tahsin: `B6:C(5+N)` + `C5`. Grafik Siswa tetap. |
| Validasi | Grafik Siswa `B1`: daftar dari `Tahfidz!$B$7:$B$(6+N)`. Mapel `B7:B198`: dropdown bulan (tetap). | Grafik Siswa `B1`: `Tahfidz!$B$7:$B$(6+N)` (P8). |
| Format bersyarat | mapel `F7:Z198` dan kolom Rata `Z+6` baris 7..198 | — |

Grafik diubah dengan
`sheet.updateChart(chart.modify().clearRanges().addRange(...).build())`.
Urutan dan jenis seri dipertahankan. Uji emulator memastikan rentang yang
diminta tepat. Gerbang G memastikan grafiknya benar-benar tampil.

### 4.4 Operator Google (`pemasangan.js`)

Fungsi utama (nama boleh disesuaikan, perilaku tidak):

| Fungsi | Perilaku |
|---|---|
| `buatFileKelas()` (menu) | Untuk setiap baris kelas di Pengaturan yang kolom ID File-nya kosong: salin template jenjang ke folder sekolah, beri nama `<Nama Kelas> <Tahun Ajaran>`, sesuaikan ke `kapasitas(perkiraan)`, tulis identitas, pasang pengaman, tulis ID file ke Pengaturan, lalu audit. Baris yang ID-nya sudah terisi **dilewati**, tidak pernah ditimpa. |
| `sesuaikanKapasitas(ss, jenjang, Nlama, Nbaru, {fileBaru})` | Inti operasi struktur, idempoten. `Nbaru < Nlama` hanya bila `fileBaru` **dan** area input kosong (diperiksa, bukan diasumsikan). Selalu diakhiri dengan menulis ulang seluruh rumus dari cetak biru (2.4 butir 4). |
| `perbesarKapasitas()` (menu) | Pilih kelas → **cadangan** dulu → `sesuaikanKapasitas` → audit → laporan. |
| `periksaRumus()` (menu, juga terjadwal malam) | Membaca rumus seluruh area yang dikelola di setiap file kelas, membandingkannya dengan cetak biru pada N file itu (2.3), lalu melapor per kelas: sel menyimpang, sel hilang, rumus asing. Hanya membaca, tidak mengubah apa pun. |
| `perbaikiRumus()` (menu) | Untuk kelas yang dipilih: cadangan → tulis ulang rumus menyimpang dari cetak biru → audit. Tidak mengubah struktur maupun input. |
| `buatCadangan(idFile)` | `DriveApp.getFileById(id).makeCopy(...)` ke folder `Cadangan SiPaGi/<yyyy-mm-dd>` di folder sekolah. Dipanggil sebelum setiap operasi yang mengubah file kelas. Gagal mencadangkan → operasi dibatalkan. |
| `isiDataContoh()` (menu, khusus uji) | Mengisi siswa sintetis dan nilai acak. **Menolak** berjalan bila nama file tidak diawali `UJI - `. Dipakai untuk Gerbang G. |
| `bacaKapasitasFile(ss)` | Menurunkan N dari file itu sendiri (rentang TRANSPOSE di B. Indonesia F5 untuk SD, baris rumus A7.. untuk PG), **bukan** dari Pengaturan. Bila keduanya berbeda, audit melaporkannya. |

Syarat umum:

- `LockService.getDocumentLock()` selama operasi tulis. Bila kunci tidak
  didapat dalam 30 detik, batal dengan pesan.
- **Pratinjau dulu.** Setiap menu yang mengubah file menampilkan ringkasan
  apa yang akan dilakukan, lalu meminta konfirmasi (`ui.alert` YES/NO). Dari
  pemicu terjadwal tidak ada dialog; yang dijalankan hanya operasi yang
  diizinkan Pengaturan.
- Batas 6 menit per eksekusi. Operasi per kelas mencatat kemajuan ke Script
  Properties dan bisa dilanjutkan (menu yang sama melanjutkan dari kelas yang
  belum selesai).
- `SpreadsheetApp.flush()` setelah operasi struktur, sebelum menulis rumus.
- Rumus ditulis per rentang dengan `setFormulas` / `setFormulaR1C1`, tidak
  sel demi sel, agar cepat.
- **Wilayah baru harus kosong (QC Fase 2).** Saat kapasitas naik, sel yang
  baru masuk wilayah kelola (rumus atau nilai cetak biru `Nbaru` yang tidak
  ada di cetak biru `Nlama` pada posisi yang sama setelah operasi struktur,
  termasuk nomor `Data Siswa!A`) harus kosong. Bila ada isi apa pun (nilai
  atau rumus asing), operasi berhenti **sebelum** ada perubahan, dan pesan
  menyebut selnya. Sel yang sudah dikelola cetak biru lama boleh ditulis
  ulang (cadangan sudah dibuat). Rumus asing di wilayah lama hanya
  dilaporkan oleh `periksaRumus`, tidak dihapus; `perbaikiRumus` menimpanya
  setelah cadangan dan konfirmasi.
- **Batas Master lama.** Selama Master sekolah masih memakai IMPORTRANGE
  `Rekap Kelas!A2:P301`, Rekap kelas dengan N > 25 (lebih dari 300 baris)
  terpotong di Master. Hasil `perbesarKapasitas` ke N > 25 memuat
  peringatan ini. Mulai Fase 3, menu Perbesar Kapasitas ke N > 25 ditolak
  bila Mode Master = `IMPORTRANGE`.

### 4.5 Perbarui Master (pengganti IMPORTRANGE)

`perbaruiMaster()`:

1. Untuk setiap kelas di Pengaturan, sesuai urutannya:
   `openById(idFile).getSheetByName('Rekap Kelas').getRange(1, 1, 1 + 12N, 16).getValues()`.
   N diambil dengan `bacaKapasitasFile` dari file itu sendiri. Bila berbeda
   dengan kolom Kapasitas di Pengaturan, Pengaturan diperbarui dan ini dicatat
   sebagai peringatan, bukan galat.
2. Periksa **baris judul** (baris 1) sama persis dengan judul baku jenjang itu
   (SD: 16 judul di fixture master-sd; PG: master-pg). Berbeda → galat
   bernama kelas.
3. Periksa nilai `Kelas` (kolom B) di baris terisi = nama kelas di
   Pengaturan. Berbeda → galat. Inilah pengganti pemeriksaan "kunci
   FILE_KELAS harus sama persis".
   3a. Sebelum membaca: nama kelas di Pengaturan unik (tanpa membedakan huruf
   besar/kecil dan spasi tepi), ID File unik, dan `Data Siswa!H2` setiap
   file = nama kelasnya di Pengaturan. Dua file dengan nama kelas sama →
   galat yang menyebut kedua file (kasus 3.5 A1).
   3b. Jumlah NIS terisi unik di Rekap Kelas (blok Juli) = jumlah nama di
   `Data Siswa`. Berbeda → galat yang menyebut baris Data Siswa yang NIS-nya
   kosong atau ganda (kasus 3.5 A3).
4. **Semua kelas harus terbaca.** Satu saja gagal (file tidak bisa dibuka,
   judul salah, kelas tidak cocok) → Sheet1 **tidak disentuh**, sinkron
   dibatalkan, galat dilempar sehingga pemicu mengirim email kegagalan.
5. Semua terbaca → tulis judul + seluruh baris (termasuk baris kosong
   cadangan, tidak masalah bagi `bacaMasterRekap`) ke Sheet1 sekaligus, lalu
   bersihkan sisa baris lama di bawahnya. Kolom Q ke kanan Sheet1 tidak
   disentuh.
6. Simpan cap waktu di sel catatan (Pengaturan: "Master terakhir diperbarui").

**Peralihan sekolah lama** (`alihkanMasterKeModeSalin()`):

1. Baca Sheet1 sekarang (hasil IMPORTRANGE).
2. Jalankan langkah 1-4 tanpa menulis.
3. Bandingkan per (Kelas, NIS, Bulan) seluruh 16 kolom. Toleransi angka 1e-9.
   Baris kosong diabaikan.
4. **Hanya bila identik 100%**: tulis nilai, sehingga rumus IMPORTRANGE
   hilang. Pengaturan → `Mode Master = SALIN`.
5. Berbeda → tampilkan daftar perbedaan, dan Sheet1 tidak diubah.

Selama `Mode Master` belum `SALIN`, `perbaruiMaster` tidak dijalankan dan
perilaku lama tetap berlaku.

### 4.6 Sheet `Pengaturan` (di Master Rekap)

Bagian A, identitas (kolom A label, kolom B nilai, baris tetap):

| Baris | Label | Contoh | Divalidasi |
|---|---|---|---|
| 2 | Kode Sekolah | `SDYFJ` | `^[A-Z0-9]{3,12}$` |
| 3 | Nama Sekolah | `SD Yaumi Fatimah Juwana` | tidak kosong |
| 4 | Area | `Pati Raya` | — |
| 5 | Jenjang | `SD` | dropdown `PG,TK,SD,SMP,SMA` |
| 6 | Link LHM | `https://...` | kosong atau `https://` |
| 7 | Tahun Ajaran | `2026-2027` | `^\d{4}-\d{4}$`, tahun kedua = pertama + 1 |
| 8 | ID Folder Sekolah | (otomatis) | |
| 9 | ID Template Kelas | (dari Master Template) | |
| 10 | Cadangan Siswa | `5` | 3..5 |
| 11 | Aktifkan Catatan Materi | `Tidak` | Ya/Tidak; khusus SD |
| 12 | Mode Master | `IMPORTRANGE` / `SALIN` | otomatis |
| 13 | Perbesar Otomatis | `Tidak` | Ya/Tidak |
| 14 | Jam Sinkron | `0,6,12,18` | daftar jam 0-23 |
| 15 | Jam Materi | `2,8,14,20` | daftar jam 0-23 |
| 16 | Master terakhir diperbarui | (otomatis) | |

Bagian B, tabel kelas mulai baris 20 (judul di baris 19):

| Nama Kelas | Wali Kelas | Perkiraan Siswa | Jumlah Siswa (otomatis) | Kapasitas (otomatis) | ID File (otomatis) | Status (otomatis) | Diperiksa (otomatis) |

- Nama kelas: maksimal 20 karakter, unik (validasi `COUNTIF`), tanpa spasi di
  awal atau akhir.
- Kolom otomatis diproteksi mode peringatan.
- Data diturunkan dari sini:
  - `KELAS_DIHARAPKAN` = daftar Nama Kelas;
  - `FILE_KELAS` = Nama → ID File;
  - `KAPASITAS_KELAS_KHUSUS` = Nama → Kapasitas;
  - `AKTIFKAN_MATERI` = baris 11.

### 4.7 Perubahan di `sync.js` dan `sync-pg.js` (sempit)

Yang berubah hanya **bagian konfigurasi dan titik masuk**:

```js
const VERSI_SKRIP = '2027.1';       // dinaikkan setiap rilis
const KONFIG = muatKonfigurasi_();  // dari Pengaturan + Script Properties; tidak pernah melempar
const APP_URL         = KONFIG.appUrl     || 'https://ISI_DENGAN_DOMAIN_VERCEL_ANDA.vercel.app';
const SYNC_SECRET     = KONFIG.syncSecret || 'ISI_DENGAN_KUNCI_RAHASIA_YANG_SAMA_DENGAN_VERCEL';
const KODE_SEKOLAH    = KONFIG.kodeSekolah    || 'SDYFK';
// ... NAMA_SEKOLAH, AREA_SEKOLAH, JENJANG_SEKOLAH, LINK_LHM, AKTIFKAN_MATERI,
//     FILE_KELAS, KAPASITAS_KELAS_KHUSUS, KELAS_DIHARAPKAN dengan pola sama
```

- **`muatKonfigurasi_()` ditulis di bagian konfigurasi `sync.js` dan
  `sync-pg.js` itu sendiri (isinya identik di keduanya; diuji), BUKAN di
  `pemasangan.js`.** Alasannya: Apps Script V8 mengevaluasi berkas-berkas satu
  proyek berurutan, dan kode tingkat atas di satu berkas tidak bisa memanggil
  fungsi yang dideklarasikan di berkas yang belum dievaluasi. Sebaliknya,
  `pemasangan.js` **dilarang** memakai konstanta `sync.js` di tingkat atas.
  Ia hanya memakainya di dalam fungsi.
- `muatKonfigurasi_()` **tidak boleh melempar galat** dan harus tahan bila
  `SpreadsheetApp`/`PropertiesService` tidak ada atau tidak lengkap (boneka
  uji lama tidak menyediakannya), jadi semuanya dibungkus `try/catch`. Kode
  tingkat atas yang melempar akan mematikan semua menu, termasuk `onOpen`. Pengaturan yang tidak sah dicatat di `KONFIG.galat`.
  `cekKesehatanData()` dan titik masuk baru (penjadwal, menu) menolak berjalan
  bila `KONFIG.galat` tidak kosong. Fungsi lama tidak diubah.
- Bila sheet `Pengaturan` tidak ada, semua nilai `null` dan konstanta jatuh
  ke nilai di kode. Sekolah yang belum diperbarui tetap berjalan seperti
  sekarang. Uji lama (`uji-sinkron*.mjs`) harus lulus tanpa perubahan
  fixture.
- `APP_URL` dan `SYNC_SECRET` disimpan di **Script Properties** lewat menu
  **Pasang Kunci Sinkron** (prompt, nilai tidak pernah ditampilkan kembali;
  laporan hanya menyebut "terpasang, 48 karakter").
- `cekKesehatanData()` menambah baris di kepala laporan:
  - "Versi skrip X; konfigurasi dari Pengaturan / dari kode";
  - "Kunci sinkron: terpasang / BELUM";
  - "Mode Master: ...".

  Penambahan ini lewat fungsi baru yang dipanggil dari `laporkanKesehatan`
  atau pembungkus. Bila tidak bisa tanpa mengubah isi fungsi terlarang,
  tanyakan.
- `onOpen()` boleh diubah: menambah submenu **Pemasangan** (Buat File Kelas,
  Perbesar Kapasitas, Periksa Rumus, Perbaiki Rumus, Pasang Pengaman,
  Perbarui Master Sekarang, Alihkan Master ke Mode Salin, Pasang Kunci
  Sinkron, Pasang Pemicu Otomatis). Item **Sinkronkan Sekarang** diarahkan ke
  pembungkus `sinkronkanSekarang()`, yang menjalankan `perbaruiMaster()`
  (bila mode SALIN) lalu `sinkronkanSemua()`.
- Komentar kepala berisi ID file nyata dihapus (D1).
- **Uji "tidak tersentuh"**: ambil teks fungsi `sinkronkanSemua`,
  `bacaMasterRekap`, `sinkronkanDariMaster` dari `git show main:sync.js` (dan
  `sync-pg.js`), lalu bandingkan dengan berkas kerja. Harus identik. Bila
  `main` maju di tengah jalan, pakai komit dasar cabang.

### 4.8 Server: pengaman salah-salin dengan kunci bersama

Masalah yang dijaga: Master sekolah A disalin untuk sekolah B tetapi Kode
Sekolah lupa diganti, atau Kode salah ketik. Dengan kunci bersama, server
lama menerima semuanya.

Rancangan, tanpa kerja tambahan bagi pemilik:

1. Migrasi `012-ikatan-master.sql`: `sekolah.id_master text null`,
   `sekolah.versi_skrip text null`. Tanpa perubahan RLS. Kolom baru tidak
   terbaca dari peramban.
2. Skrip mengirim dua header tambahan: `x-sipagi-kode` (Kode Sekolah) dan
   `x-sipagi-master` (`SpreadsheetApp.getActiveSpreadsheet().getId()`).
   Caranya lewat pembungkus di tempat permintaan dibuat (fungsi `kirim` dan
   `kirimSapuMateri`, keduanya **boleh** diubah karena tidak termasuk 0.4).
3. `/api/sync`, mode kunci bersama:
   - Ada `x-sipagi-kode` → jalankan **pemeriksaan batas sekolah yang sama
     dengan mode kunci terikat** (`lib/sinkron-terikat.js`), memakai kode dari
     header. Seluruh baris dalam satu permintaan harus milik kode itu.
   - Ada `x-sipagi-master` dan `sekolah.id_master` sudah terisi tetapi
     berbeda → **409** dengan pesan: "File Master ini bukan Master resmi
     sekolah <KODE>. Bila ini Master tahun ajaran baru, jalankan menu
     Jadikan Master Resmi." Tidak ada yang ditulis.
   - `sekolah.id_master` masih kosong → diisi pada sinkron pertama.
   - Menu **Jadikan Master Resmi** mengirim `aksi: 'ikat_master'` dengan
     konfirmasi dua langkah di skrip (ketik ulang Kode Sekolah). Server
     menimpa `id_master` dan mencatat waktunya.
   - Header tidak ada (skrip lama) → perilaku lama, selama env
     `SYNC_WAJIB_IKATAN` tidak bernilai `1`. Setelah semua sekolah diperbarui,
     pemilik menyalakannya.
4. `versi_skrip` diperbarui setiap sinkron. Dipakai pemilik untuk melihat
   sekolah yang skripnya tertinggal (kueri baca di dokumen panduan).
5. Kunci per sekolah (`SYNC_SECRETS`) **tetap didukung** apa adanya. Tidak ada
   yang dihapus.

Dokumen `MULTI_SEKOLAH.md` dan `RINGKASAN_SISTEM.md` diperbarui: kunci
bersama adalah keputusan sadar pemilik (K3), lengkap dengan risikonya dan
pengaman penggantinya.

### 4.9 Pengaman di file kelas

| Pengaman | Rentang | Mode |
|---|---|---|
| Nilai mapel SD: angka 0-100 atau `i`/`s`/`a` (huruf kecil/besar) | `F7:Z198` tiga sheet mapel | **Tolak input**, dengan teks bantuan "Isi angka 0-100, atau i (izin), s (sakit), a (alpa)" |
| Target/capaian Tahfidz/Tahsin SD, target/capaian PG: bilangan bulat ≥ 0 | area input | **Peringatan saja**, karena guru kadang menulis nama surah. Sync sudah menanganinya lewat `OVERRIDE_TARGET_TEKS`. |
| NIS: hanya angka, unik dalam kelas | `Data Siswa!D2:D(N+1)` | Tolak |
| Nama panggilan: unik dalam kelas | `Data Siswa!C2:C(N+1)` | Tolak. Rumus mencocokkan siswa lewat nama panggilan (butir 7 daftar periksa). |
| Baris di luar kapasitas | `Data Siswa!B(N+2):E(N+11)` | Format bersyarat merah + catatan "Di luar kapasitas, minta admin Perbesar Kapasitas" |
| Sel rumus dan identitas | Rekap Kelas `A:P` seluruhnya; mapel baris 5-6 dan kolom ringkas; Tahfidz/Tahsin `A:B`; sheet grafik kecuali sel pilihan (`B1`, `B3`, `C3`); `Data Siswa!H2:H4` | Proteksi **peringatan saja** (`setWarningOnly(true)`), tanpa daftar editor |

Keputusan terbuka untuk pemilik (Gerbang 0): pembaca materi `sync.js`
mengenal `i`/`izin` dan `s`/`sakit`, tetapi **belum** `a` (alpa), padahal
rumus sheet menghitung `a`. Usulan manajer: validasi menerima `a`, dan Fase
5 menambahkan `a`/`alpa` ke pembaca materi sebagai status `alpa`. Perubahan
ini **tidak** menyentuh fungsi terlarang, tetapi berdampak ke tabel
`nilai_materi` (CHECK status) dan tampilan. Bila ditolak, validasi hanya
menerima `i`/`s`.

**Penjaga kapasitas** (terjadwal malam, juga di Cek Kesehatan):

- Setiap kelas: hitung nama di `Data Siswa` sampai baris N+11.
- Ada nama di luar kapasitas → **KESALAHAN** (siswa itu tidak masuk Rekap,
  tidak tersinkron).
- Sisa < 2 → peringatan + tawaran Perbesar Kapasitas.
- Tulis Jumlah Siswa, Kapasitas, dan Status ke Pengaturan.

### 4.10 Penjadwal dan kuota

- **Pasang Pemicu Otomatis**:
  - menghapus pemicu proyek ini yang memanggil `sinkronkanSemua`,
    `sinkronkanMateri`, atau `jadwalSiPaGi` (setelah menampilkan daftarnya
    dan meminta konfirmasi);
  - **tidak** menyentuh pemicu lain (mis. pengingat wali kelas);
  - membuat **satu** pemicu per jam ke `jadwalSiPaGi`.
- `jadwalSiPaGi()`:
  1. Ambil `LockService.getScriptLock()` (tunggu ≤ 10 detik; gagal → keluar
     diam-diam, dicatat).
  2. Jam sekarang (zona waktu skrip, `Asia/Jakarta`) ada di Jam Sinkron →
     `perbaruiMaster()` (bila SALIN) lalu `sinkronkanSemua()`.
  3. Jam ada di Jam Materi dan materi aktif → `sinkronkanMateri()`.
  4. Jam 3 → `periksaRumus()` ringan + penjaga kapasitas. Jam 1-4 dengan
     Perbesar Otomatis = Ya → pelebaran.
  5. Catat durasi tiap tugas ke Script Properties (7 hari terakhir).
  6. Galat dilempar ulang setelah dicatat, supaya email kegagalan Google
     tetap terkirim.
- Urutan sinkron → materi terjamin oleh jam dan kunci. Keduanya tidak pernah
  berjalan bersamaan.
- **Kuota.** Akun Gmail biasa punya batas total waktu pemicu ±90 menit per
  hari, **untuk semua skrip milik akun itu** (seluruh sekolah dijumlah). Akun
  Google Workspace (mis. belajar.id) ±6 jam per hari. Cek Kesehatan
  menampilkan rata-rata menit per hari sekolah itu, dan panduan menjelaskan
  cara menjumlahkannya. Bila jumlah semua sekolah mendekati 60 menit,
  pemilik:
  - menjarangkan Jam Materi (mis. sekali sehari), atau
  - memindahkan kepemilikan pemicu ke akun Workspace.

  Tidak ada pemicu yang dibuat oleh akun selain pemilik. Panduan menegaskan
  hal ini.

---

## 5. Fase kerja

Ukuran: S kecil, M sedang, L besar. Setiap fase satu PR draft. Fase yang
mengubah perilaku di Google selalu diakhiri gerbang uji di Google nyata
(file `UJI - ...`, data sintetis).

### Fase 0 (manajer, SELESAI dengan PR ini)

- Fixture rumus `scripts/data-cetak-biru/` (tanpa data pribadi; sudah
  dipindai terhadap seluruh nama/NIS/WA di file sumbernya).
- Dokumen ini.

### Gerbang 0 (pemilik): keputusan sebelum Fase 1

1. Rumus kapasitas: `max(15, n+5)` (usulan) atau harfiah `n<15 ? 15 : n+5`?
   Cadangan 5 atau 3?
2. P11 (tabel sebaran disamakan dengan dasbor): setuju?
3. Kode `a` (alpa): diterima validasi dan dibaca sebagai status `alpa`?
4. ~~Tafsiran "kunci" = `SYNC_SECRET` (1.2): benar?~~ **Ya, dikonfirmasi pemilik:
   satu kunci bersama untuk semua sekolah.**
5. Fase T (TK): lanjut? Bila ya, perlu izin tertulis menyentuh `lib/poin.js`.

### Fase 1 (M): cetak biru murni + uji golden

- `pemasangan.js` bagian A: `kapasitas(n, cadangan)`, `cetakBiru(jenjang, N)`,
  `normalkanRumus(f)`, `hurufKolom(i)`, `PENGECUALIAN_GOLDEN`.
- `scripts/uji-cetak-biru.mjs`: memuat `pemasangan.js` di VM (pola
  `uji-sinkron-materi.mjs`). Isinya:
  - uji golden SD-25 dan PG-25 terhadap fixture;
  - uji sifat untuk N = 15, 17, 24, 25, 26, 29, 40;
  - uji kapasitas (tabel 4.2);
  - uji normalisasi;
  - uji `TK` = `PG`.
- **Uji silang pembaca materi**: bangun tabel 2D sintetis sheet mapel SD
  untuk N = 15, 25, 31 menurut cetak biru (judul "Jumlah Siswa" di kolom
  Z+2). `bacaMateriDariTabel` (dari `sync.js`, tanpa perubahan) harus
  menemukan tepat N kolom siswa.
- Tidak ada layanan Google yang dipanggil.

### Fase 2 (L): operator Google + emulator

- `pemasangan.js` bagian B (4.4).
- `scripts/boneka-spreadsheet.mjs`: emulator minimal di memori.
  - API yang perlu ditiru:
    - `getSheetByName`, `getRange(a1|r,c,nr,nc)`;
    - `getValues`/`setValues`/`getFormulas`/`setFormulas`/`setFormula`;
    - `insertColumnsAfter`, `deleteColumns` (kolom siswa sheet mapel SD);
    - `Range.moveTo` (membawa nilai, format, dan sel gabung; blok bawah
      lembar grafik, 4.2), `getMergedRanges`/`merge`;
    - `getCharts`/`updateChart`/`modify`;
    - `hideRows`/`insertCells` **tidak** dipakai (QC Fase 1); uji memastikan
      operator tidak memanggilnya;
    - `setDataValidation`, `protect`, `setConditionalFormatRules`;
    - `DriveApp.makeCopy`, `LockService`, `PropertiesService`.
  - Penyesuaian rujukan otomatis **tidak** ditiru (2.4 butir 4).
- `scripts/uji-pemasangan.mjs`:
  - buat file N=15, 25, 29 dari template boneka;
  - perbesar 15→20 pada file berisi input (input tetap utuh per sel, rumus
    sesuai cetak biru);
  - menolak menyempitkan file berisi;
  - cadangan dibuat sebelum ubah;
  - cadangan gagal → batal;
  - tabel peta `O:P`/`AA:AB` tidak bergeser;
  - kolom Q+ Rekap tidak tersentuh;
  - N=29 dan perbesar 25→29: blok bawah (`blokBawah` cetak biru) pindah ke
    baris `7+T` lengkap dengan sel gabungnya; tabel kolom H+ tidak bergeser;
  - wilayah tujuan `moveTo` tidak kosong → galat, file tidak berubah;
  - N <= 25: tidak ada baris yang disembunyikan atau dipindah;
  - label sebaran SD (`nilai` cetak biru) tertulis di H29:H33;
  - TK: sel bertanda `legenda` tidak ditimpa;
  - kelas > 40 siswa: galat dari `kapasitas()` diteruskan sebagai pesan,
    tidak ada file yang dibuat;
  - `isiDataContoh` menolak file tanpa awalan `UJI - `;
  - audit menemukan rumus P1 yang disisipkan sengaja.

**Gerbang G (Google nyata, wajib sebelum Fase 3 digabung)**:

1. Pemilik menyiapkan folder uji berisi salinan template SD dan PG, diberi
   awalan `UJI - `, lalu menjalankan dari Master uji: Buat File Kelas
   (N = 15, 25, 29), Isi Data Contoh, Perbesar Kapasitas satu kelas.
2. Manajer mengunduh file hasilnya, lalu memeriksa:
   - rumus = cetak biru (alat ekstrak yang sama dengan fixture);
   - **nilai yang dihitung Google** (rata-rata Rekap Kelas, capaian
     Tahfidz/Tahsin, sebaran) sama dengan hitungan ulang independen dari data
     contoh;
   - rentang grafik benar;
   - validasi menolak isian salah.

### Fase 3 (M): Pengaturan + pemuat konfigurasi + menu

- 4.6 dan 4.7. Uji "tidak tersentuh". Uji pemuat:
  - Pengaturan sah;
  - Pengaturan rusak (kode salah, jenjang salah, nama kelas kembar, >20
    karakter) → `KONFIG.galat` berisi pesan, menu tetap tampil;
  - tanpa Pengaturan → nilai kode.
- `Buat File Kelas` tersambung ke Pengaturan. ID file ditulis balik.
- Perbesar Kapasitas ke N > 25 ditolak bila Mode Master = `IMPORTRANGE`
  (4.4, batas Master lama).
- Komentar kepala `sync.js` dibersihkan (D1).
- Uji lama hijau tanpa perubahan fixture.

### Fase 4 (M): Perbarui Master + peralihan + penjadwal

- 4.5 dan 4.10. Uji:
  - Perbarui Master dengan 3 kelas berkapasitas berbeda (15, 25, 29) →
    `bacaMasterRekap` membaca jumlah baris yang benar;
  - satu kelas gagal → Sheet1 tidak berubah dan galat dilempar;
  - judul salah → galat;
  - nama kelas tidak cocok → galat;
  - peralihan identik → beralih;
  - peralihan berbeda 1 sel → tidak beralih dan perbedaan dilaporkan;
  - penjadwal: jam sinkron, jam materi, jam lain tidak melakukan apa-apa;
    kunci terpakai → keluar; durasi tercatat;
  - Pasang Pemicu tidak menghapus pemicu pengingat.

### Fase 5 (S/M): pengaman + penjaga kapasitas

- 4.9. Uji: aturan validasi yang diminta (rentang + rumus kustom), proteksi
  `warningOnly`, penjaga kapasitas (nama di luar kapasitas → KESALAHAN).
- Bila Gerbang 0 butir 3 disetujui: `a`/`alpa` di pembaca materi + migrasi
  CHECK status + tampilan. Bagian ini dijadikan sub-PR tersendiri.

### Fase 6 (M): server ikatan Master + versi

- 4.8. Migrasi `012`. Uji:
  - Postgres sungguhan untuk migrasi;
  - rute `/api/sync` dengan basis data di memori (pola
    `uji-sinkron-terikat.mjs`): header kode + baris sekolah lain → 403;
    Master berbeda → 409; ikat ulang → berhasil; tanpa header → perilaku lama;
    `SYNC_WAJIB_IKATAN=1` tanpa header → 403;
  - kunci terikat tetap berjalan seperti sebelumnya.

### Fase 7 (S): dokumen

- `docs/PANDUAN_PEMASANGAN_SEKOLAH.md`: langkah pemilik, bahasa awam, dengan
  daftar centang. Isinya:
  - membuat Master Template SD dan PG sekali saja;
  - memasang sekolah baru;
  - tahun ajaran baru;
  - menambah kelas di tengah tahun;
  - memperbesar kapasitas;
  - membaca laporan Periksa Rumus;
  - kuota pemicu.
- Perbarui `MULTI_SEKOLAH.md`, `TAHUN_AJARAN_BARU.md`,
  `KELAS_LEBIH_25.md` (prosedur manual diganti menu; bagian manual disimpan
  sebagai lampiran sejarah), `RINGKASAN_SISTEM.md`, dan `README.md`.

### Fase 8 (M): adopsi sekolah yang sedang berjalan (Kudus, Pati, Juwana)

- `adopsiSekolahLama()`:
  - membaca rumus IMPORTRANGE di Sheet1 Master → daftar ID file + urutan;
  - membuka tiap file → nama kelas (`Data Siswa!H2`), wali (`H3`), N
    (`bacaKapasitasFile`);
  - mengisi Pengaturan, dengan identitas sekolah dari konstanta kode lama;
  - menampilkan pratinjau, lalu menulis setelah dikonfirmasi.
- Urutan aman per sekolah (ditulis di panduan):
  1. tempel kode baru;
  2. Adopsi;
  3. Cek Kesehatan;
  4. Periksa Rumus;
  5. Perbaiki Rumus (P1 dst.);
  6. Alihkan Master ke Mode Salin;
  7. Pasang Pemicu Otomatis.
- Uji emulator untuk adopsi, termasuk Master dengan slot janggal (`A603`) dan
  kelas 26 siswa di urutan terakhir.

### Fase T (S, hanya dengan izin pemilik): TK memakai tata letak PG

Bukti: file TK A1 identik dengan PG Kecil. Peta poin B. Indonesia dan
Matematika sama dengan PG. Peta Tahfidz dan Tahsin berbeda dari PG dan sama
dengan peta SD: Tahfidz TK = `TAHFIDZ_MAPPING` poin 1-48 (dibandingkan butir
per butir, identik), Tahsin TK = `TAHSIN_MAPPING` poin 1-24 (1-21 identik di
file; 22-24 Ikhfa', Idghom, Idhar dikonfirmasi pemilik 10 Desember 2026).

1. TK disinkronkan dengan `sync-pg.js`, dan Master Template TK = Master
   Template PG.
2. `lib/statistik.js`: `MAPEL_PER_JENJANG.TK = []` dan
   `MAPEL_POIN_PER_JENJANG.TK` = poin B. Indonesia + Matematika, seperti PG.
3. `lib/poin.js` (perlu izin): `TK` = `PG_B_INDO`, `PG_MTK`, ditambah
   Tahfidz = `TAHFIDZ_MAPPING` dibatasi poin 1-48 dan Tahsin =
   `TAHSIN_MAPPING` dibatasi poin 1-24. Ambil dari objek SD yang sudah ada
   (jangan diketik ulang); poin di atas batas tampil "Poin N" seperti biasa.
4. Uji `uji-jenjang.mjs` diperluas untuk TK.

---

## 6. Gerbang QC (manajer)

Daftar periksa umum tiap PR:

- [ ] semua skrip uji lama hijau, jumlah OK tidak turun;
- [ ] `next build` bersih;
- [ ] tidak ada data nyata (pindai otomatis nama/NIS dari fixture sumber);
- [ ] berkas terlarang tidak tersentuh, uji "tidak tersentuh" hijau;
- [ ] mutasi oleh manajer tertangkap uji.

Contoh mutasi yang akan dicoba manajer:

- geser satu rujukan baris di cetak biru (P1 kambuh);
- kapasitas off-by-one;
- lupa `ARRAYFORMULA`;
- `perbaruiMaster` tetap menulis walau satu kelas gagal;
- peralihan menerima perbedaan;
- penjadwal menjalankan materi tanpa kunci;
- pengaman ikatan Master hilang.

Gerbang khusus:

| Gerbang | Setelah | Isi |
|---|---|---|
| 0 | dokumen ini | keputusan pemilik (5) |
| G | Fase 2 | uji di Google nyata, nilai dihitung Google = hitungan independen |
| M | Fase 4 | peralihan satu sekolah nyata (usul: Juwana, rekonsiliasinya paling bersih) dengan bukti perbandingan 100% identik sebelum beralih |
| S | Fase 6 | migrasi 012 diterapkan manajer dengan izin pemilik; uji 409 dari Master uji |

---

## 7. Risiko

| Risiko | Penangkal |
|---|---|
| Generator merusak file berjalan | Cadangan wajib sebelum ubah; tidak pernah menyempitkan file berisi; input tidak pernah ditimpa (uji per sel); Gerbang G sebelum dipakai di file nyata |
| Rumus "kelihatan benar" tetapi salah hitung | Uji golden terhadap template nyata + Gerbang G (nilai dihitung Google dibandingkan hitungan independen) |
| `perbaruiMaster` menyalin data setengah | Semua-atau-tidak sama sekali; galat keras; sinkron dibatalkan |
| Pemicu bertabrakan dengan guru yang sedang mengisi | Ubah struktur hanya lewat menu atau jam 01-04; LockService |
| Kuota pemicu habis saat sekolah bertambah | Catatan durasi, peringatan di Cek Kesehatan, opsi jam materi lebih jarang atau akun Workspace |
| Kode tingkat atas melempar galat sehingga semua menu hilang | `muatKonfigurasi_` tidak pernah melempar (diuji) |
| Kunci bersama dipakai salah sekolah | Pengaman ikatan Master + batas sekolah dari header (4.8) |
| Grafik tidak ikut berubah | Rentang grafik diuji di emulator dan dilihat di Gerbang G |
| Perubahan tak sengaja pada jalur sinkron utama | Uji "tidak tersentuh" berbasis teks fungsi |

---

## 8. Tugas pemilik (bukan kode)

1. Gerbang 0: jawab 5 keputusan.
2. Tunjuk **template induk** SD, PG, dan TK: file kelas paling bersih
   (usulan: SD dari Juwana, PG dari Kudus, TK dari TK A1 setelah P12
   dibetulkan). Generator membuat Master Template dari
   salinannya (Fase 3). Template asli tidak pernah diubah.
3. Gerbang G: siapkan folder uji, jalankan menu sesuai panduan, kirim tautan
   folder ke manajer.
4. Setelah Fase 4: pilih satu sekolah untuk peralihan pertama (Gerbang M).
5. Setelah semua sekolah diperbarui: nyalakan `SYNC_WAJIB_IKATAN=1` di
   Vercel (manajer bisa membantu lewat alat Vercel dengan izin).
6. Tetap jadi satu-satunya akun pembuat pemicu.
7. Segera, tanpa menunggu fase apa pun (3.3 dan 3.5):
   - PG Pati file "B2": `Data Siswa!H2` diganti nama kelasnya yang benar
     (bukan `A2`), lalu sinkron. Manajer memeriksa apakah 7 siswa pindah dari
     A2; pembersihan basis data, bila perlu, diajukan dulu ke pemilik.
   - PG Jepara file "PG Kecil": salin `B. Indonesia!B14` ke atas sampai `B7`.
   - PG Jepara file "PG Besar": periksa NIS dua siswa yang tidak tersinkron.
   - TK: Master TK diganti (jangan menunjuk kelas PG Jepara) sebelum skrip TK
     dijalankan; Tahsin `AB27:AB29` diisi Ikhfa', Idghom, Idhar dan legenda
     `Grafik Tahsin!P24:P26` dilengkapi.

## 9. Di luar cakupan

- Halaman input web (dibahas, ditunda).
- Menggabungkan `sync.js` dan `sync-pg.js` menjadi satu berkas (bisa
  menyusul; Master Template yang tepat sudah mencegah salah pilih).
- Apps Script Library (pembaruan kode sekali untuk semua sekolah). Ditunda
  sampai kode baru stabil.
- Sinkron terpusat dari satu skrip untuk semua sekolah.
- Target 90 yang tertanam di rumus (temuan #7 lama). Tidak diubah karena
  bukan cacat hitung.

## 10. Format laporan pelaksana (tiap PR)

```
Fase: <n>   Cabang/komit: <...>
Berkas berubah: <daftar>
Uji: <skrip: OK/GAGAL, jumlah> (semua skrip, bukan hanya yang baru)
Uji "tidak tersentuh": <hijau/merah>
Penyimpangan dari rencana: <tidak ada / uraian + alasan>
Pertanyaan untuk manajer: <...>
Yang perlu dilakukan pemilik di Google: <langkah, bila ada>
```

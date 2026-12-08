# Kelas dengan Lebih dari 25 Siswa, dan Daftar Periksa Rumus Rusak

Dokumen ini menjawab dua hal yang sering muncul bersamaan:

1. **Prosedur melebarkan template spreadsheet** kelas yang siswanya lebih dari 25.
2. **Daftar periksa rumus rusak umum** di file kelas, beserta cara
   menemukannya lewat Cek Kesehatan Materi.

> ## Status: BELUM FINAL
>
> Prosedur di bagian 2 ditulis dari catatan pemeriksaan **Pati Kelas 6**
> (26 siswa, satu-satunya kelas yang sudah dilebarkan) di
> `docs/RENCANA_CATATAN_MATERI.md` bagian 2.3 dan dari rumus yang tercatat di
> `docs/PERBAIKAN_SPREADSHEET.md`. Penulis dokumen ini tidak membuka file
> spreadsheet aslinya. Dua hal **belum diperiksa**:
>
> - **Lembar `Grafik Siswa`** (dan lembar grafik lain, bila ada): belum
>   diketahui apakah rentangnya ikut dibatasi 25 siswa.
> - **Rumus IMPORTRANGE di Master Rekap** untuk kelas yang dilebarkan:
>   bentuk persisnya (rentang sel, cara menyusun 12 blok × N baris tanpa baris
>   kosong) belum dibaca.
>
> **Pemilik perlu mengonfirmasi keduanya dari file Pati Kelas 6**, lalu
> melengkapi bagian 2.6 dan 2.7. Sampai itu dilakukan, dokumen ini jangan
> dianggap final dan kelas lain jangan dilebarkan hanya dengan mengikutinya.

---

## 1. Mengapa ada batas 25

| Lapisan | Perilaku |
|---|---|
| Database, dasbor, rapor | Tidak ada batas. 26, 30, atau 40 siswa tetap tersimpan dan tampil. |
| `sync.js` dan pembaca materi | Tidak ada batas. Pembaca materi mencari kolom siswa dari header (NIS di baris 5) sampai judul "Jumlah Siswa", bukan dari rentang tetap. |
| **Template spreadsheet** | **Batas sebenarnya:** 25 siswa. Rentang rumus dan susunan blok di file kelas dan di Master Rekap ditulis untuk 25. |

Kegagalan di template tidak memunculkan galat. Rumus yang rentangnya tidak
mencakup siswa ke-26 menghasilkan **sel kosong**, dan blok bulan yang
terlalu sempit **menabrak blok bulan berikutnya**. Angkanya tetap tampil,
hanya salah atau hilang. Karena itu Cek Kesehatan Data (menu Apps Script di
Master Rekap) menjaga kapasitas per kelas:

- Peringatan mulai **K-2** siswa ("Kelas X: N dari kapasitas K siswa. Hampir
  penuh ...").
- **KESALAHAN** bila N lebih dari K, dengan petunjuk ke dokumen ini.
- K = 25 untuk setiap kelas, kecuali kelas itu tercantum di
  `KAPASITAS_KELAS_KHUSUS` pada konfigurasi `sync.js` di Apps Script.

**Urutan yang benar: lebarkan template dulu, baru isi `KAPASITAS_KELAS_KHUSUS`.**
Mengisinya lebih dulu hanya membungkam kesalahan tanpa memperbaiki apa pun.

---

## 2. Prosedur melebarkan template ke N siswa

Ganti **N** dengan jumlah siswa yang disediakan (sebaiknya jumlah sekarang
ditambah beberapa kursi cadangan). Kerjakan di **salinan** file kelas lebih
dulu, atau pastikan riwayat versi Google Sheets bisa dipakai untuk kembali.

Contoh yang sudah berjalan: Pati Kelas 6, **N = 26**.

### 2.1 Sheet `Data Siswa`

Daftar siswa di `Rekap Kelas` diambil dengan `FILTER` dari `Data Siswa`.
Template baku membaca 25 baris (`'Data Siswa'!$B$2:$E$26`, lihat
`docs/PERBAIKAN_SPREADSHEET.md` bagian 4). Lebarkan rentang itu sampai
**baris N+1** (Pati Kelas 6: sampai baris 27).

### 2.2 Sheet `Rekap Kelas`: blok bulan

`Rekap Kelas` terdiri dari **12 blok bulan**. Template baku memakai 25 baris
per blok. Setelah dilebarkan, tiap blok **N baris**:

| Blok | Baris (N = 26, contoh Pati Kelas 6) | Rumus umum |
|---|---|---|
| Juli | 2–27 | `2` sampai `N+1` |
| Agustus | 28–53 | `N+2` sampai `2N+1` |
| dst. | bergeser N baris tiap bulan | blok ke-b: `2+(b-1)N` sampai `1+bN` |

Yang harus diubah:

1. **Rumus di dalam blok** yang menyebut rentang kolom E (nama panggilan
   siswa): blok pertama memakai `$E$2:$E$(N+1)` (Pati Kelas 6: `$E$2:$E$27`).
   Blok berikutnya mengikuti pola blok pertama, hanya bergeser N baris.
2. **Rumus larik di kolom A, B, dan I** (satu rumus yang menutup seluruh
   sheet) memakai batas bawah yang harus mencakup **seluruh 12 blok**, yaitu
   paling sedikit baris `12N+1`:
   - template 25 siswa: `$E$2:$E$301` (12 × 25 + 1 = 301),
   - Pati Kelas 6 (26 siswa): `$E$2:$E$320` (minimum 12 × 26 + 1 = 313, jadi
     320 memberi sisa).

> Kolom J, K, L (rata-rata B. Indonesia, Matematika, IPA) dibahas di 2.4,
> karena yang perlu diubah di sana rentang kolom sheet mapel.

### 2.3 Sheet `Tahfidz` dan `Tahsin`

Daftar siswa di sheet ini mulai baris 7. Semua rentang yang membaca kolom
nama (`B`) harus berakhir di **baris 6+N**:

- template 25 siswa: `Tahfidz!$B$7:$B$31`,
- Pati Kelas 6 (26 siswa): `Tahfidz!$B$7:$B$32`.

Rumus Capaian di `Rekap Kelas` (kolom N, P) memakai rentang ini **dua kali**:
pada `MATCH` nama (`$B$7:$B$...`) dan pada `INDEX` area nilai
(`$C$7:$N$...`). Ubah **keduanya**, juga di sheet `Tahsin`.

### 2.4 Sheet mapel (`B. Indonesia`, `Matematika`, `IPA`)

Tata letak: baris 5 = NIS, baris 6 = nama panggilan, data mulai baris 7,
kolom siswa mulai di **F** dan berakhir sebelum judul **"Jumlah Siswa"** di
baris 5 (umumnya kolom AF).

1. **Siapkan N kolom siswa** (F dan seterusnya). Untuk **N ≥ 27**, kolom
   siswa ke-27 bertabrakan dengan judul "Jumlah Siswa": **sisipkan satu
   kolom sebelum judul itu** (atau lebih, bila kurang). Hasil di Pati Kelas 6:
   judul menjadi AG untuk B. Indonesia dan Matematika, dan AF untuk IPA.
   Letak judul memang tidak tetap, dan pembaca materi tidak bergantung
   padanya.
2. Sheet **Matematika** dan **IPA** mengambil baris 5 dan 6 dari sheet
   **B. Indonesia** (`='B. Indonesia'!F5`). Setelah menambah kolom, **isi
   rumus rujukan itu pada kolom baru di kedua sheet** supaya ketiganya
   selalu selaras.
3. **Perbarui rentang `MATCH`/`INDEX` rumus J, K, L** di `Rekap Kelas`.
   Bentuk bakunya (satu rumus per mapel):

   ```
   =IF($E2="", "", IFERROR(AVERAGE(FILTER(
       INDEX('B. Indonesia'!$F$7:$AD$100, 0, MATCH($E2, 'B. Indonesia'!$F$6:$AD$6, 0)),
       'B. Indonesia'!$B$7:$B$100 = $H2)), ""))
   ```

   Kolom penutup rentang (`$AD` di contoh) harus **sama dengan kolom siswa
   terakhir**, di kedua tempat dalam rumus (`INDEX` dan `MATCH`). Kalau
   tidak, siswa yang kolomnya di luar rentang rata-ratanya **kosong tanpa
   galat**. Angka baris penutup (`$100` di contoh; di file yang sudah
   diperbaiki `$994`) **jangan diubah** dalam prosedur ini; ikuti nilai yang
   dipakai file itu. Ulangi untuk `Matematika` dan `IPA`.

### 2.5 Hal yang tidak berubah

Nama panggilan di baris 6 dipakai rumus sebagai kunci pencocokan. Menambah
siswa tidak mengubah kunci itu, tetapi **nama panggilan harus unik dalam
satu kelas** (lihat daftar periksa 3, butir 7).

### 2.6 Master Rekap: rentang IMPORTRANGE kelas itu — BELUM DIPERIKSA

Di Master Rekap, kelas yang dilebarkan harus menarik **N baris per bulan**
dan **tanpa baris kosong** di antara blok (itulah yang tercatat di Pati
Kelas 6: 26 baris per bulan). Bentuk rumus IMPORTRANGE-nya, termasuk rentang
sel yang dipakai, **belum diperiksa dan harus dikonfirmasi pemilik dari file
Pati Kelas 6**.

> TODO pemilik: tempelkan di sini rumus IMPORTRANGE kelas 6 (tanpa ID
> spreadsheet: ganti ID dengan `<ID file kelas>`), lalu uraikan langkahnya
> untuk N lain. **Jangan menempelkan nama atau NIS siswa.**

### 2.7 Lembar `Grafik Siswa` — BELUM DIPERIKSA

Belum diketahui apakah daftar siswa/dropdown di lembar grafik dibatasi 25
baris atau rentang tetap. **Pemilik perlu memeriksanya di file Pati Kelas 6**
(apakah siswa ke-26 muncul di dropdown dan grafiknya terisi) dan mencatat
rentang yang perlu diubah di sini.

### 2.8 Setelah semua langkah selesai

1. Di Apps Script Master Rekap, isi `KAPASITAS_KELAS_KHUSUS`, contoh
   `{ '6': 26 }`. Kuncinya harus sama dengan nilai kolom "Kelas" di Master
   Rekap. Isian yang bukan bilangan bulat ≥ 1 diabaikan dan kapasitas
   kembali 25.
2. Jalankan **Cek Kesehatan Data**: temuan "Kelas X: N dari kapasitas K
   siswa" tidak boleh berupa KESALAHAN.
3. **Jalankan Cek Kesehatan Materi; rekonsiliasi harus bersih** (lihat
   bagian 3.2). Kelas itu harus sudah terdaftar di `FILE_KELAS`.

---

## 3. Daftar periksa rumus rusak umum

### 3.1 Daftar periksa

Periksa di file kelas (sheet `Rekap Kelas` dan sheet mapel). Lihat rumus
sungguhan dengan **Lihat > Tampilkan rumus** (Ctrl+`) alih-alih mengandalkan
angka yang tampil.

| # | Yang diperiksa | Gejala | Cara memeriksa | Rekonsiliasi menangkap? |
|---|---|---|---|---|
| 1 | **Rujukan baris salah.** Rumus di baris ke-R menunjuk baris lain, contoh nyata: sel `J100`, `K100`, `L100` menunjuk `$E994`/`$H994` alih-alih `$E100`/`$H100`. | Rata-rata satu siswa pada satu bulan **kosong** padahal nilainya ada. Baris di atas dan di bawahnya normal. | Bandingkan rumus baris itu dengan tetangganya: angka baris pada `$E`/`$H` harus sama dengan nomor baris selnya. Tarik rumus yang benar dari sel di atasnya. | Ya: `master_kosong_padahal_ada_nilai` |
| 2 | **Rentang kolom siswa terlalu pendek.** Penutup `$AD` pada rumus J/K/L tidak mencakup kolom siswa terakhir (terutama setelah kelas dilebarkan). | Rata-rata kosong untuk siswa yang kolomnya di luar rentang. | Pastikan kolom penutup rentang `INDEX` dan `MATCH` = kolom siswa terakhir di sheet mapel. | Ya: `master_kosong_padahal_ada_nilai` |
| 3 | **Rentang blok bulan terlalu pendek.** `$E$2:$E$(N+1)` dan batas rumus larik A/B/I tidak mencakup 12 blok (`12N+1`). | Bagian bawah sheet kosong, bulan akhir tahun tidak terisi, atau `#REF!` karena blok menabrak blok lain. | Cocokkan dengan 2.2. | Sebagian: bagian rata-rata mapel saja |
| 4 | **Rentang `Tahfidz`/`Tahsin` terlalu pendek.** `$B$7:$B$31` pada kelas yang lebih dari 25 siswa. | Capaian Tahfidz/Tahsin kosong untuk siswa ke-26 dan seterusnya. | Ujung rentang `MATCH` dan `INDEX` = baris `6+N`. | **Tidak** (Tahfidz/Tahsin tidak direkonsiliasi) |
| 5 | **Rumus tidak ditarik ke bawah.** Contoh yang pernah ditemukan: kolom Capaian Tahfidz (N) hanya berisi rumus di `N2` (lihat `docs/PERBAIKAN_SPREADSHEET.md` bagian 1). | Hanya 1 dari sekian siswa yang terbaca. | Klik sel paling bawah kolom itu; harus ada rumus yang sama dengan tetangganya. | **Tidak** (Tahfidz/Tahsin tidak direkonsiliasi) |
| 6 | **Batas baris data pendek.** Rumus rata-rata berhenti di baris 100 padahal sheet mapel menyediakan sampai 994 (`docs/PERBAIKAN_SPREADSHEET.md` bagian 3). | Penilaian setelah baris 100 hilang dari rata-rata tanpa pesan. | Lihat angka baris penutup di rumus J/K/L. | Ya: `selisih` |
| 7 | **Nama panggilan ganda.** Rumus mencocokkan siswa dengan nama panggilan (baris 6), bukan NIS. | Dua siswa berbagi satu kolom rata-rata; kolom pertama menang. | Cari nama panggilan kembar di baris 6 sheet mapel dan di kolom E `Rekap Kelas`. | Mungkin: `selisih` atau `master_kosong_padahal_ada_nilai` |
| 8 | **Sel nilai berisi teks.** Contoh: `90'` atau `` `100 ``. Rata-rata mengabaikan teks. | Nilai diam-diam keluar dari rata-rata. | Dilaporkan Cek Kesehatan Materi sebagai "Teks di sel nilai". Ketik ulang sebagai angka. | **Tidak** (Master dan pembaca sama-sama mengabaikannya); dilaporkan terpisah |
| 9 | **Kolom Bulan kosong.** Baris bernilai tetapi Bulan kosong. | Nilai tidak masuk rata-rata bulan mana pun. | Dilaporkan sebagai "Baris berisi tetapi kolom Bulan kosong". Isi bulannya. | **Tidak** (keduanya sama-sama mengabaikannya); dilaporkan terpisah |

Butir 8 dan 9 bukan rumus rusak, tetapi gejalanya mirip (nilai tidak masuk
rata-rata) dan sama-sama dilaporkan Cek Kesehatan Materi. Karena rumus sheet
dan pembaca materi sama-sama mengabaikannya, **rekonsiliasi tetap bersih**
untuk butir ini; jangan menyimpulkan data sehat hanya dari rekonsiliasi.

### 3.2 Menemukannya lewat rekonsiliasi

**Cek Kesehatan Materi** (menu Apps Script Master Rekap, tidak memakai
jaringan, hanya membaca) menghitung ulang rata-rata bulanan dari data materi
tiap siswa lalu membandingkannya dengan `Rata B. Indo`/`Rata MTK`/`Rata IPA`
di Master Rekap (toleransi 1e-6). Syarat: `FILE_KELAS` terisi untuk kelas
itu. Rekonsiliasi hanya membandingkan **rata-rata tiga mapel** dan **hanya
melapor**; tidak memperbaiki apa pun. Capaian Tahfidz/Tahsin tidak
termasuk, jadi butir 4 dan 5 harus diperiksa dengan mata.

| Golongan | Artinya | Kemungkinan penyebab (nomor di 3.1) |
|---|---|---|
| `cocok` | Rata-rata Master sama dengan hitungan ulang. | Tidak ada masalah. |
| `master_kosong_padahal_ada_nilai` | Nilai ada, tetapi rata-rata di Master kosong. | **1** (rujukan baris salah), **2**, **3**, **7** |
| `master_tanpa_nis` | Master terisi, tetapi barisnya tanpa NIS sehingga tidak bisa dicocokkan. | NIS siswa belum diisi |
| `nilai_hilang` | Master terisi, tetapi data materi tidak ada. | Sebab lain; periksa kelas yang gagal dibaca |
| `selisih` | Keduanya ada, tetapi berbeda. | **6**, **7** |

Cara kerja yang disarankan:

1. Jalankan Cek Kesehatan Materi, baca baris "Rekonsiliasi rata-rata bulanan
   vs Master: cocok ...".
2. Untuk tiap golongan non-`cocok`, laporan menyebut kelas, bulan, mapel, dan
   NIS. Buka sel `Rekap Kelas` bersangkutan dan cocokkan dengan daftar 3.1.
3. Betulkan di file kelas, tunggu IMPORTRANGE memuat ulang, jalankan ulang
   sampai rekonsiliasi bersih.

Sebagai patokan: pada data Juli sampai November 2026-2027, SD Juwana cocok
839 dari 839; SD Pati menyisakan 15 selisih, yaitu 6 dari rujukan baris
salah (butir 1) di dua kelas dan 9 dari siswa tanpa NIS (`master_tanpa_nis`).
Semua kelas lain harus **nol selisih**.

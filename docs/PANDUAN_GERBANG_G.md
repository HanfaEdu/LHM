# Panduan Gerbang G (uji di Google nyata)

Untuk: pemilik sistem (tidak perlu bisa memrogram).
Tujuan: membuktikan bahwa pembuat file kelas otomatis (`pemasangan.js`) bekerja
di Google sungguhan, bukan hanya di emulator. Semua uji berjalan di **folder
uji** berisi salinan template. **File kelas sungguhan, Master sungguhan, dan
template asli tidak disentuh.**

Waktu yang dibutuhkan: sekitar 30 menit menyiapkan, lalu 5–20 menit menunggu
skrip berjalan.

Yang dibuat skrip, per jenjang (SD, PG, dan TK bila disiapkan):

| File uji | Perkiraan siswa | Kapasitas | Yang dilakukan |
|---|---|---|---|
| `UJI - <jenjang> 10 siswa` | 10 | 15 | dibuat, diisi 10 siswa contoh |
| `UJI - <jenjang> 20 siswa` | 20 | 25 | dibuat, diisi 20 siswa contoh, **lalu diperbesar ke 29** |
| `UJI - <jenjang> 24 siswa` | 24 | 29 | dibuat, diisi 24 siswa contoh |

Data siswa adalah data buatan ("Siswa 01", "Siswa 02", dst.) dengan nilai acak
yang selalu sama (benih tetap), jadi hasilnya bisa dihitung ulang oleh manajer.
Setelah semua selesai, skrip memeriksa rumus tiap file terhadap cetak biru dan
menulis laporannya.

---

## Langkah 1. Siapkan folder uji

1. Buka Google Drive, buat folder baru, misalnya **Folder Uji Gerbang G**.
2. Salin **template SD**, **template PG**, dan (bila ada) **template TK** ke
   folder itu: klik kanan file template → **Buat salinan**, lalu pindahkan
   salinannya ke folder uji. Pakailah file template yang sama dengan yang nanti
   dipakai membuat kelas baru.
   - Template harus berupa Google Sheets (bukan `.xlsx`). Bila berekstensi
     `.xlsx`, buka lalu pilih **File → Simpan sebagai Google Sheets**.
   - Boleh diberi nama berawalan `UJI - ` supaya jelas itu file uji; tidak
     wajib.
   - **Jangan** memakai file template asli; selalu salinannya.
3. Catat **ID** folder dan ID tiap template:
   - ID folder: buka folder, lihat alamat di peramban
     `https://drive.google.com/drive/folders/<ID-FOLDER-UJI>`. Yang diambil
     adalah bagian setelah `folders/`.
   - ID template: buka salinan template, lihat alamatnya
     `https://docs.google.com/spreadsheets/d/<ID-TEMPLATE>/edit`. Yang diambil
     adalah bagian di antara `/d/` dan `/edit`.

   Tulis ketiganya di catatan sementara (jangan ditempel ke dokumen yang
   dibagikan ke publik).

## Langkah 2. Buat spreadsheet "UJI - Master" dan pasang kodenya

1. Di folder uji, buat **Google Sheets** baru dan beri nama persis
   **`UJI - Master`** (huruf besar, spasi, tanda minus, spasi). Skrip menolak
   berjalan bila nama spreadsheet-nya tidak berawalan `UJI - `; itu pengaman
   supaya tidak pernah terjalankan dari file sungguhan.
2. Di spreadsheet itu pilih **Ekstensi → Apps Script**. Editor kode terbuka di
   tab baru.
3. Hapus semua isi file `Code.gs` bawaan.
4. Buka file `pemasangan.js` dari kode proyek (pakai versi dari cabang/komit
   yang diminta manajer), salin **seluruh isinya**, tempel ke `Code.gs`.
   Klik ikon disket (**Simpan**).
   - Cukup `pemasangan.js` saja. **Jangan** menempel `sync.js` atau
     `sync-pg.js` ke proyek uji ini.

## Langkah 3. Isi Script Properties

Di editor Apps Script:

1. Klik ikon roda gigi **Setelan proyek** (di bilah kiri).
2. Gulir ke bagian **Properti skrip** → **Tambahkan properti skrip**.
3. Tambahkan empat properti berikut (nama harus persis, huruf besar semua).
   Isi nilai dengan ID dari Langkah 1:

   | Nama properti | Isi |
   |---|---|
   | `GERBANG_G_FOLDER` | ID folder uji |
   | `GERBANG_G_TEMPLATE_SD` | ID salinan template SD |
   | `GERBANG_G_TEMPLATE_PG` | ID salinan template PG |
   | `GERBANG_G_TEMPLATE_TK` | ID salinan template TK. **Kosongkan atau jangan dibuat** bila TK tidak diuji |

4. Klik **Simpan properti skrip**.

Salah satu dari tiga yang wajib (folder, template SD, template PG) belum
diisi, atau ID-nya salah, atau template SD ternyata isinya template PG: skrip
**menolak berjalan** dan menulis pesan yang menyebut apa yang salah. Tidak ada
file yang dibuat bila ditolak.

## Langkah 4. Jalankan `jalankanGerbangG` dan beri izin

1. Di editor, pada kotak pilihan fungsi (di atas kode) pilih
   **`jalankanGerbangG`**.
2. Klik **Jalankan**.
3. Pertama kali, Google meminta izin:
   - **Tinjau izin** → pilih akun Google Anda.
   - Bila muncul "Google belum memverifikasi aplikasi ini": klik
     **Lanjutan** → **Buka (nama proyek) (tidak aman)**. Itu normal untuk
     skrip buatan sendiri.
   - Klik **Izinkan**. Skrip butuh akses ke Drive (menyalin file),
     Spreadsheet (mengisi), dan properti skrip (menyimpan kemajuan).
4. Tunggu. **Log eksekusi** di bagian bawah menampilkan "Eksekusi dimulai"
   lalu "Eksekusi selesai". Satu putaran paling lama 6 menit (batas Google).

### Bila log menulis "Gerbang G BELUM selesai (jalankan lagi)"

Itu bukan kegagalan. Google membatasi satu putaran 6 menit, jadi skrip berhenti
sebelum batas dan mencatat kemajuannya. **Klik Jalankan sekali lagi.** Kelas
yang sudah selesai dilewati (tidak dibuat dua kali), yang belum dilanjutkan.
Ulangi sampai log menulis "Gerbang G selesai".

### Bila muncul tulisan merah "Gerbang G ditolak"

Baca pesannya: ia menyebut properti atau file mana yang salah. Betulkan, lalu
jalankan lagi. Tidak ada yang berubah sampai pemeriksaan awal lolos.

## Langkah 5. Baca sheet laporan

Buka kembali spreadsheet **UJI - Master**. Ada sheet baru bernama
**Laporan Gerbang G**.

Bagian atas:

| Baris | Isi | Yang diharapkan |
|---|---|---|
| Status | `SELESAI` atau `BELUM SELESAI: n tertunda, m gagal ...` | `SELESAI` |
| Ringkasan | `x dari y file sesuai cetak biru dan input guru utuh` | x sama dengan y |

Tabel di bawahnya, satu baris per file uji:

| Kolom | Arti | Yang diharapkan |
|---|---|---|
| Jenjang, Nama file | SD / PG / TK dan nama file | |
| ID file, Tautan | untuk membuka file | |
| Kapasitas awal / akhir | 15, 25, atau 29 | kelas "20 siswa": awal 25, akhir **29**; lainnya sama |
| Status | `SESUAI`, `PERLU DIPERIKSA`, `GAGAL`, atau `TERTUNDA` | semua `SESUAI` |
| Hasil audit | perbandingan rumus dengan cetak biru | `sesuai cetak biru (N=...)` |
| Input guru utuh | hanya diisi untuk kelas yang diperbesar | `ya` (bukan `TIDAK`) |
| ID cadangan | cadangan yang dibuat sebelum memperbesar | terisi pada kelas "20 siswa" |
| Peringatan | catatan tentang Master lama | hanya pada kapasitas 29: "Master yang masih memakai IMPORTRANGE A2:P301 akan memotongnya" |
| Galat | pesan kesalahan | kosong |

Arti status:

- **SESUAI**: rumus file sama dengan cetak biru dan data guru tetap utuh.
- **PERLU DIPERIKSA**: file berhasil dibuat tetapi ada yang menyimpang (kolom
  Hasil audit atau Input guru utuh menjelaskannya). **Jangan diperbaiki
  sendiri**; kirim ke manajer apa adanya.
- **GAGAL**: ada kesalahan di tengah jalan (lihat kolom Galat). Jalankan
  `jalankanGerbangG` sekali lagi; langkah yang gagal dicoba lagi pada file yang
  sama.
- **TERTUNDA**: belum sempat dikerjakan; jalankan lagi.

Peringatan pada kapasitas 29 itu **normal**: Master yang masih memakai cara
lama (IMPORTRANGE `A2:P301`) hanya membaca 300 baris, sedangkan kelas 29 siswa
memakai 348 baris di Rekap Kelas.

Yang harus dikirim ke manajer: tautan ke folder uji (Langkah 6) dan satu
tangkapan layar sheet **Laporan Gerbang G**.

## Langkah 6. Bagikan folder uji ke manajer

Cara yang disarankan (berbagi, bukan mengunduh):

1. Di Drive, klik kanan **Folder Uji Gerbang G** → **Bagikan**.
2. Pada kolom tambah orang, ketik alamat Google manajer, pilih peran
   **Pelihat** (cukup untuk memeriksa), lalu **Kirim**.
3. Folder ini berisi file uji, folder **Cadangan SiPaGi** (cadangan sebelum
   memperbesar), dan **UJI - Master** beserta laporannya, jadi manajer bisa
   melihat semuanya.

Cara lain, bila manajer meminta berkas: klik kanan folder → **Download**.
Drive mengirim berkas `.zip` berisi file Excel. Pada cara ini nilai yang
dihitung Google ikut terbawa, tetapi grafik dan validasi isian bisa berubah
bentuk. Karena itu berbagi lebih baik untuk Gerbang G.

## Yang diperiksa manajer sesudahnya

Pemilik tidak perlu melakukan ini, hanya sebagai gambaran:

- rumus tiap file sama dengan cetak biru;
- **nilai yang dihitung Google** (rata-rata Rekap Kelas, capaian Tahfidz dan
  Tahsin, sebaran) sama dengan hitungan ulang dari data contoh;
- rentang grafik benar;
- validasi menolak isian yang salah;
- pada kelas yang diperbesar, data guru tidak berubah.

## Setelah selesai

- Folder uji boleh dipertahankan sampai manajer menyatakan lolos.
- **Mengulang dari awal**: menjalankan `jalankanGerbangG` lagi setelah status
  `SELESAI` membuat salinan **baru** (nama sama, ID berbeda) di folder yang
  sama, dan laporan ditimpa dengan hasil terbaru. Agar folder tidak
  membingungkan, pindahkan atau hapus dulu file `UJI - ...` lama (jangan hapus
  template).
- Menghapus folder uji setelah lolos aman: tidak ada file sungguhan yang
  bergantung padanya.
- Bila Script Properties diubah (folder atau template berbeda) di tengah jalan,
  skrip menganggapnya putaran baru dan tidak melanjutkan yang lama.

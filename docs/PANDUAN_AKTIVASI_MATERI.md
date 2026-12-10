# Panduan aktivasi Catatan Materi (untuk pemilik)

Panduan ini berurutan dan bisa dicentang. Kerjakan **satu sekolah dulu
(Juwana)**, periksa hasilnya, tunggu satu minggu bersih, baru sekolah
berikutnya (Pati). Tidak ada langkah yang menghapus data sheet Anda: isi
tabel materi adalah turunan murni dari sheet, jadi selalu bisa dibangun
ulang.

Istilah singkat:

- **Sheet kelas**: file Google Sheets tiap kelas yang memuat sheet
  B. Indonesia, Matematika, dan IPA (tempat guru mengisi nilai per
  penilaian).
- **Master Rekap**: file Google Sheets induk tempat `sync.js` dipasang
  (Ekstensi → Apps Script).
- **Cek Kesehatan Materi**: menu yang HANYA membaca dan melapor. Tidak
  mengirim apa pun.

---

## 1. Prasyarat (jangan mulai sebelum semuanya benar)

- [ ] PR Fase 6 sudah digabung ke `main` dan Vercel sudah menerbitkannya.
- [ ] **Migrasi `011` sudah diterapkan** oleh manajer (atas izin Anda) dan
      pemeriksaan di akhir berkas migrasinya lolos. Tanpa migrasi 011
      aplikasi tetap jalan, tetapi nomor "ke-2", "ke-3" pada rapor orang
      tua bisa berbeda antar-anak (Anda tidak perlu melakukan apa pun;
      cukup tunggu migrasinya diterapkan).
- [ ] Migrasi `009` dan `010` sudah ada di produksi (sudah, per
      8 Desember 2026).

---

## 2. Memasang `sync.js` di Apps Script satu sekolah

Caranya sama dengan `docs/LAYANAN_WA.md` bagian 2: buka Master Rekap sekolah
itu → Ekstensi → Apps Script → tempel ulang **seluruh** isi `sync.js`
terbaru (menimpa yang lama).

Setelah ditempel, isi tiga hal di bagian konfigurasi:

- [ ] **`KELAS_DIHARAPKAN`**. **Bawaan berkas adalah daftar Kudus**
      (`['1', '2A', '2B', '3', '4', '5', '6']`). **Juwana dan Pati WAJIB
      diganti** dengan daftar kelas sekolah masing-masing, kalau tidak,
      Cek Kesehatan Data akan melapor kelas yang "tidak ditemukan"
      padahal datanya ada.
- [ ] **`FILE_KELAS`**: ID file kelas, satu per kelas, misalnya
      `{ '1': 'ID_FILE_KELAS_1', '5A': 'ID_FILE_KELAS_5A' }`. Kuncinya
      harus **sama persis** dengan isi kolom "Kelas" di Master Rekap.
- [ ] **`KAPASITAS_KELAS_KHUSUS`**: hanya bila ada kelas yang sheetnya
      sudah dilebarkan melebihi 25 siswa, misalnya `{ '6': 26 }`. Isi
      **hanya setelah** sheet kelas itu benar-benar dilebarkan
      (`docs/KELAS_LEBIH_25.md`).

> **PERINGATAN: ketiganya ditulis langsung di Apps Script milik sekolah
> dan TIDAK BOLEH dikomit ke GitHub.** Jangan salin isinya ke berkas di
> repositori, ke pesan, atau ke tangkapan layar yang dibagikan.

- [ ] Simpan. Pada menu SiPaGi sekarang ada tiga butir materi:
      **Sinkronkan Materi**, **Sinkronkan Materi (izinkan pengurangan
      besar)**, dan **Cek Kesehatan Materi (tanpa kirim)**.
- [ ] Biarkan `AKTIFKAN_MATERI = false` dulu.

---

## 3. Menjalankan Cek Kesehatan Materi

- [ ] Menu SiPaGi → **Cek Kesehatan Materi (tanpa kirim)**. Menunggu
      beberapa menit untuk satu sekolah adalah wajar.

Laporan yang **wajar** sebelum sheet dibetulkan (dari pemeriksaan data
nyata, `docs/RENCANA_CATATAN_MATERI.md` 12.1):

- **Juwana:** hanya satu temuan: *"Baris bernilai tetapi nama materi
  kosong: 4"* (Kelas 4 B. Indonesia baris 7–8, Kelas 3 B. Indonesia baris
  42–43). Rekonsiliasi: semua cocok, nol selisih.
- **Pati:** sekitar enam jenis temuan (teks di sel nilai 2, kolom Bulan
  kosong 5, sel nyasar 2, NIS kembar 3, kolom tanpa NIS 3, nama materi
  kosong 1) dan rekonsiliasi dengan beberapa catatan di Kelas 2, 3, 5A.

Arti tiap jenis temuan dan **yang dilakukan di sheet**:

| Temuan di laporan | Artinya | Tindakan di sheet |
|---|---|---|
| Baris bernilai tetapi nama materi kosong | Penilaian ada nilainya, kolom Materi kosong. Muncul di kartu sebagai "penilaian tgl …" atau "penilaian ke-N", tanpa nama. | Isi nama materinya. Tidak mendesak. |
| Kolom Bulan kosong (TIDAK masuk rata-rata bulan mana pun) | Baris itu tidak dihitung bulan apa pun. | Isi kolom Bulan. Mendesak: nilainya hilang dari rata-rata. |
| Sel nyasar | Satu isian di baris tanpa bulan dan tanpa nama. | Pindahkan atau hapus isian itu. |
| Teks di sel nilai | Misalnya `90'` atau `` `100``. Rata-rata di sheet mengabaikannya. | Ketik ulang sebagai angka. |
| NIS kembar | Dua kolom siswa dengan NIS sama. Kolom pertama dipakai. | Hapus kolom kembar. |
| NIS kosong | Kolom nilai tanpa NIS: tidak tersimpan, anak itu tak punya catatan materi. | Isi NIS-nya. |
| Siswa Master tanpa kolom di sheet mapel | Siswa ada di Master tetapi tak ada kolomnya. | Tambahkan kolom siswa itu. |
| Kelas Master tanpa file di `FILE_KELAS` | `FILE_KELAS` belum lengkap. | Tambahkan ID file kelasnya. |
| Kelas yang file-nya tidak bisa dibuka | ID salah, atau akun Apps Script tak punya akses. | Perbaiki ID atau bagikan file ke akun itu. |

- [ ] Betulkan sheet sesuai tabel; ulangi cek sampai bersih atau sisanya
      dipahami (lihat juga bagian 8 rencana: daftar perbaikan sheet
      yang sudah diketahui untuk Pati).

---

## 4. Mengaktifkan Juwana

- [ ] Di Apps Script Juwana ubah `AKTIFKAN_MATERI = true` → simpan.
- [ ] Menu SiPaGi → **Sinkronkan Materi**, **sekali**.
- [ ] Baca log/dialog hasilnya. Hasil yang benar, satu baris per kelas:

  ```
  [OK]   Materi kelas 4: 24 siswa, 330 baris.
  [OK]   Materi kelas 5: 25 siswa, 412 baris.
  ```

  (angkanya contoh: jumlah siswa dan baris mengikuti sheet Anda.)

Arti baris yang **bukan** `[OK]`, dan tindakannya:

| Di log | Artinya | Tindakan |
|---|---|---|
| `[OK] … (tidak ada baris: sapu dilewati)` | Sheet tak punya satu baris materi pun. Bukan galat. | Periksa sheet kelas itu bila seharusnya ada isi. |
| `(N NIS di luar roster Master dilewati: …)` | Siswa di sheet mapel yang tak ada di Master Rekap. Barisnya tidak dikirim. | Samakan roster Master dan sheet mapel. |
| `[GAGAL] Materi kelas X: … HTTP 409 …` / "Sapu ditolak" | Pengaman: jumlah baris baru kurang dari separuh yang sudah ada (mulai 20 baris), seolah sheet gagal terbaca. **Tidak ada yang dihapus.** | Periksa dulu apakah sheet memang benar-benar berkurang (mis. guru menghapus banyak baris, atau ID file salah). Hanya bila pengurangan itu benar, pakai menu **Sinkronkan Materi (izinkan pengurangan besar)**. |
| `[GAGAL] Materi kelas X: Kelas X ada di FILE_KELAS tetapi tidak ada di Master` | Nama kelas di `FILE_KELAS` tidak sama dengan kolom Kelas. | Samakan penulisannya. |
| `[GAGAL] Materi kelas X: sheet "IPA" tidak ditemukan` (atau header berubah) | Sheet mapel dihapus/diganti namanya. | Kembalikan nama sheet atau susunan header. |
| `[GAGAL] Batas waktu: belum diproses …` | Penjaga 270 detik berhenti rapi. | Jalankan **Sinkronkan Materi** lagi (setiap kali jalan, semua kelas diproses dari awal). Bila kelas yang sama selalu tertinggal, laporkan ke manajer. |
| `[GAGAL] Persiapan: …` | Akses ke basis data atau Master gagal. | Baca pesannya; biasanya kunci rahasia atau jaringan. Jalankan lagi. |

Kapan "izinkan pengurangan besar" boleh dipakai: **hanya** bila Anda
sudah memastikan sheet memang berkurang banyak dengan benar. Menu ini
mematikan pengaman, jadi jangan dipakai "supaya hijau".

---

## 5. Pemicu otomatis

- [ ] Apps Script → **Pemicu** (ikon jam) → Tambah Pemicu → fungsi
      `sinkronkanMateri` → Berbasis waktu. Pilih salah satu:
      - **Timer per jam, setiap 6 jam** (sama dengan `sinkronkanSemua`);
        data materi paling lambat 6 jam di belakang sheet; atau
      - **Timer harian** di jam sepi (cukup, karena nilai per materi tidak
        berubah tiap jam).
- [ ] **Urutan tidak wajib.** Bila Apps Script ternyata menjalankan
      `sinkronkanMateri` lebih dulu, atau keduanya berjalan bersamaan,
      tidak ada data yang rusak atau terhapus. Satu-satunya akibat:
      siswa yang **baru ditambahkan** di Master dan belum dikirim
      `sinkronkanSemua` belum ada di basis data, sehingga paket materi
      kelasnya ditolak. Log menulis `[GAGAL] Materi kelas X`, surel galat
      terkirim, data lama kelas itu tetap utuh (sapu tidak dijalankan),
      dan kelas itu beres sendiri pada jalan berikutnya sesudah
      `sinkronkanSemua`. Kelas lain tidak terpengaruh.
- [ ] Supaya surel galat semacam itu jarang muncul, buat pemicu materi
      **sekitar 1-2 jam sesudah** pemicu `sinkronkanSemua` dibuat. Apps
      Script memilih menit jalannya sendiri, jadi selang ini tidak
      dijamin, dan itu tidak apa-apa.
- [ ] Pastikan **Notifikasi kegagalan** pemicu ini disetel
      **"Beri tahu saya segera"** (sama seperti pemicu `sinkronkanSemua`),
      supaya galat dikirim ke surel Anda.
- [ ] Setelah beberapa hari, lihat **Eksekusi** di Apps Script: lama
      jalan `sinkronkanMateri` sebaiknya jauh di bawah 4,5 menit. Bila
      mendekati, atau muncul `[GAGAL] Batas waktu`, kabari manajer.

---

## 6. Pemeriksaan sesudah sinkron

- [ ] Di Supabase → SQL Editor jalankan
      `perawatan/periksa-nilai-materi.sql` (**hanya membaca**): ganti
      `ISI_KODE_SEKOLAH` di SATU baris bertanda GANTI dengan kode sekolah
      (sama dengan `KODE_SEKOLAH` di `sync.js` sekolah itu).
- [ ] Bandingkan dengan log: bagian **A** (baris per kelas) harus sama
      dengan angka `M baris` di log; **D** (siswa berbeda) sama dengan
      jumlah siswa; **E** menyatakan "segar"; **G** dan **H** harus 0;
      **F** idealnya 0.
- [ ] Buka **satu rapor orang tua nyata** (tautan anak yang Anda kenal):
      kartu "Catatan Materi" tepat di bawah Capaian Akademik; kalimat
      masuk akal; **tidak ada kata "sangat kurang"**; tidak ada nama
      teman.
- [ ] Buka **dasbor wali kelas** Juwana: Telusur Satu Siswa (kartu
      Catatan Materi), Perlu Pendampingan (alasan memuat materi), kartu
      "Materi yang Perlu Diperkuat Sekelas".
- [ ] Buka **dasbor kepala sekolah** Juwana: hal yang sama setelah
      memilih satu kelas.
- [ ] Periksa satu penilaian yang bernama sama di dua tempat: nomor
      "ke-1", "ke-2" pada kartu siswa **sama** dengan nomor pada kartu
      sekelas.

---

## 7. Cara mundur (dari yang paling ringan)

**(a) Hentikan pembaruan; tampilan tetap.**

- [ ] Apps Script: `AKTIFKAN_MATERI = false` → simpan.
- [ ] Hapus pemicu harian `sinkronkanMateri`.

  Data berhenti diperbarui, kartu tetap tampil dengan data terakhir.

**(b) Sembunyikan dari pengguna satu sekolah** (kerjakan SESUDAH (a),
supaya tabel tidak terisi lagi):

- [ ] Supabase → SQL Editor → `perawatan/pratinjau-hapus-nilai-materi-sekolah.sql`
      (hanya membaca). Ganti `ISI_KODE_SEKOLAH`, jalankan. Pastikan ada satu
      baris `akan_dihapus = true` dan jumlah `baris_materi`-nya masuk akal.
      Tidak ada baris `true` berarti kodenya salah: berhenti di sini.
- [ ] Supabase → SQL Editor → `perawatan/hapus-nilai-materi-sekolah.sql`.
      Ganti `ISI_KODE_SEKOLAH`, ganti `ROLLBACK;` di ujung menjadi
      `COMMIT;`, lalu jalankan. (Dijalankan apa adanya, berkas itu
      berakhir ROLLBACK dan tidak mengubah apa pun; SQL Editor juga tidak
      menampilkan angkanya, karena itulah pratinjau di atas.)
- [ ] Jalankan pratinjau sekali lagi: `baris_materi` sekolah itu harus 0.
- [ ] Hasil: seluruh kartu Catatan Materi sekolah itu hilang sendiri
      dan halaman kembali persis seperti sebelum fitur ada. Tidak ada
      pesan galat yang tampak. Sekolah lain tidak tersentuh.
- [ ] Menyalakan lagi nanti: `AKTIFKAN_MATERI = true` lalu
      **Sinkronkan Materi**; semuanya terbangun ulang dari sheet.

**(c) Pembatalan total** (jarang; oleh manajer): bagian PEMBATALAN di
`migrasi/011-kerangka-materi.sql`, lalu di `migrasi/010-nilai-materi.sql`.

---

## 8. Sesudah Juwana bersih satu minggu: Pati

- [ ] Satu minggu pemicu harian jalan, log `[OK]`, Cek Kesehatan Materi
      tidak menambah temuan baru.
- [ ] Kelas 6 Pati dilebarkan sesuai `docs/KELAS_LEBIH_25.md`, lalu
      `KAPASITAS_KELAS_KHUSUS` diisi.
- [ ] Temuan sheet Pati dibereskan (`docs/RENCANA_CATATAN_MATERI.md`
      bagian 8: rumus Kelas 2 dan 3, NIS kembar dan NIS kosong di 5A,
      kolom Bulan, teks di sel nilai, nama materi kosong).
- [ ] Ulangi bagian 2 sampai 6 untuk Pati.

---

## 9. Pemeriksaan rutin bulanan (5 menit)

- [ ] Pemicu `sinkronkanMateri` masih ada dan notifikasi kegagalannya
      menyala.
- [ ] Log terakhir menunjukkan `[OK]` untuk semua kelas.
- [ ] Menu **Cek Kesehatan Materi** tidak menambah temuan baru
      dibanding bulan lalu.
- [ ] (Opsional) `perawatan/periksa-nilai-materi.sql`: bagian **E**
      "segar", **G** dan **H** nol.

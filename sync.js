/**
 * ===================================================================
 * GOOGLE APPS SCRIPT — SINKRONISASI MASTER REKAP -> SUPABASE
 * Sistem Rapor Digital (SiPaGi) — SD Yaumi Fatimah Kudus
 * ===================================================================
 *
 * UNTUK JENJANG SD/TK. Master Rekap-nya menilai B. Indonesia/Matematika
 * sebagai rata-rata 0-100 (kolom "Rata B. Indo"/"Rata MTK"/"Rata IPA").
 *
 * Untuk sekolah berjenjang PG — Master Rekap-nya menilai B. Indonesia/
 * Matematika sebagai target/capaian modul, seperti Tahfidz/Tahsin —
 * pakai `sync-pg.js`, BUKAN file ini. Selebihnya kedua file identik.
 *
 * CARA PASANG
 * -----------
 * 1. Buka file Master Rekap di Google Sheets.
 * 2. Menu: Ekstensi > Apps Script.
 * 3. Hapus kode bawaan, tempel seluruh isi file ini.
 * 4. Isi SUPABASE_URL dan SUPABASE_KEY di bawah.
 * 5. Simpan, lalu jalankan sekali fungsi `sinkronkanSemua` untuk
 *    memberi izin akses (authorize).
 * 6. Atur Pemicu: Pemicu > Tambah Pemicu > `sinkronkanSemua` >
 *    Berbasis waktu > Timer harian > 00:00-01:00.
 *
 * CATATAN MATERI (OPSIONAL, TERPISAH)
 * ------------------------------------
 * sinkronkanMateri() membaca nilai per materi langsung dari file kelas
 * (FILE_KELAS) dan mengirimnya ke tabel nilai_materi. Mati secara bawaan
 * (AKTIFKAN_MATERI = false), punya menu dan pemicu sendiri -- pasang di
 * jam SESUDAH jendela sinkronkanSemua -- dan tidak pernah menyentuhnya.
 * Lihat bagian "CATATAN MATERI" di konfigurasi dan docs/RENCANA_CATATAN_MATERI.md.
 *
 * CATATAN ARSITEKTUR
 * ------------------
 * Script ini membaca SATU sheet saja: `Sheet1` di Master Rekap, yang
 * berisi 7 blok IMPORTRANGE (satu per kelas) yang sudah digabung wali
 * kelas. Ini lebih sederhana daripada membuka 7 file kelas satu per
 * satu — setiap baris sudah membawa kolom "Kelas" sendiri, sehingga
 * script ini tidak perlu tahu batas antar-blok sama sekali.
 *
 * Konsekuensinya: script ini bergantung pada IMPORTRANGE tetap hidup.
 * Untuk menjaga itu, `cekKesehatanData()` memvalidasi bahwa ketujuh
 * kelas di KELAS_DIHARAPKAN benar-benar muncul dengan jumlah siswa
 * yang wajar — kalau otorisasi salah satu file kelas putus, IMPORTRANGE
 * untuk kelas itu diam-diam kosong (bukan error keras), dan validasi
 * inilah yang menangkapnya sebelum data lompong ikut tersinkron.
 *
 * Sumber tiap blok (untuk keperluan investigasi bila IMPORTRANGE putus):
 * lihat rumus IMPORTRANGE di sel A2 tiap blok kelas pada Sheet1, atau kolom
 * "ID File" di sheet Pengaturan (menu SiPaGi > Pemasangan > Siapkan
 * Pengaturan). ID dan tautan file kelas yang nyata TIDAK ditulis di komentar
 * ini dan tidak dikomit ke repositori: simpan di Pengaturan atau di salinan
 * skrip milik sekolah sendiri.
 */

// ===================================================================
// KONFIGURASI — ISI BAGIAN INI
// ===================================================================

// Versi skrip ini; dinaikkan setiap rilis. Dibaca Cek Kesehatan Data.
const VERSI_SKRIP = '2027.1';

// Konfigurasi dari sheet Pengaturan + Script Properties (fungsinya di bagian
// "PEMUAT KONFIGURASI" di bawah). Tidak pernah melempar galat. Konstanta di
// bawah memakai pola KONFIG.ada ? <dari Pengaturan> : <nilai di kode>: bila
// sheet Pengaturan ADA, semua nilainya dari Pengaturan SAJA (sel kosong atau
// rusak = kosong, tidak pernah jatuh ke nilai di kode); nilai di kode hanya
// dipakai bila sheet Pengaturan belum ada. Pengaturan bermasalah menghentikan
// semua pengiriman (pastikanPengaturanSah_). Kode, nama, dan jenjang yang
// kosong/rusak di Pengaturan diisi kata "Pengaturan" (bukan nilai di kode),
// supaya setiap pesan galat dan ringkasan menunjuk ke sumbernya.
const KONFIG = muatKonfigurasi_();

// URL aplikasi Next.js Anda di Vercel (tanpa garis miring di akhir).
// GAS mengirim data ke SINI, bukan ke Supabase langsung -- lihat
// catatan "KENAPA LEWAT PROXY" di bawah.
const APP_URL = KONFIG.appUrl || 'https://ISI_DENGAN_DOMAIN_VERCEL_ANDA.vercel.app';

// Kunci rahasia antara GAS dan endpoint /api/sync di Vercel.
// KUNCI SINKRON BERSAMA (sudah dikonfirmasi pemilik): satu kunci yang sama
// untuk semua sekolah, SAMA PERSIS dengan env var SYNC_SHARED_SECRET di
// Vercel. Cara memasangnya: menu SiPaGi > Pemasangan > Pasang Kunci Sinkron
// (disimpan di Script Properties, tidak ditulis di kode). Server masih
// mendukung kunci per sekolah (env var SYNC_SECRETS, JSON {"KODE":"<kunci>"}),
// yang hanya boleh menulis baris milik sekolahnya -- dipakai bila suatu saat
// diperlukan. Ini BUKAN kunci Supabase -- buat sendiri, string acak panjang
// (>= 32 karakter).
const SYNC_SECRET = KONFIG.syncSecret || 'ISI_DENGAN_KUNCI_RAHASIA_YANG_SAMA_DENGAN_VERCEL';

/**
 * IDENTITAS SEKOLAH
 * -----------------
 * Satu Master Rekap melayani satu sekolah, jadi identitasnya cukup
 * ditulis sekali di sini -- tidak perlu diulang sebagai kolom di ribuan
 * baris spreadsheet, dan tidak bisa salah ketik di sebagian baris saja.
 *
 * Berlaku juga untuk sheet users_access: seluruh wali kelas dan kepala
 * sekolah di dalamnya otomatis menjadi milik sekolah ini, jadi sheet
 * itu pun tidak perlu kolom sekolah.
 *
 * (Kalau suatu saat satu Master Rekap harus melayani beberapa sekolah
 * sekaligus -- misalnya satu Tim Manajemen mengelola tiga SD dalam satu
 * berkas -- barulah dibutuhkan kolom "Sekolah" per baris. Belum dibuat,
 * karena sampai sekarang tiap sekolah punya Master Rekap sendiri.)
 *
 * KODE_SEKOLAH: singkat, huruf besar, dan TIDAK BOLEH DIUBAH setelah
 * ada siswa yang tersinkron. Kode inilah yang menjadi awalan nomor
 * induk global (SDYFK-281), memisahkan siswa 301 Kudus dari siswa
 * 301 Pati. Mengubahnya sesudah data masuk sama dengan mengganti
 * kunci seluruh siswa -- token orang tua akan kehilangan siswanya.
 *
 * Polanya <jenjang><singkatan sekolah>, karena TK dan SD di satu kota
 * adalah DUA sekolah berbeda dengan siswa dan wali kelas sendiri-sendiri:
 *
 *   SDYFK  -> 'SD Yaumi Fatimah Kudus'    area 'Pati Raya'
 *   SDYFP  -> 'SD Yaumi Fatimah Pati'     area 'Pati Raya'
 *   SDYFJ  -> 'SD Yaumi Fatimah Juwana'   area 'Pati Raya'
 *   TKYFJ  -> 'TK Yaumi Fatimah Juwana'   area 'Pati Raya'
 *   SDBK   -> 'SD BIAS Klaten'            area 'Klaten-Solo'
 *
 * Kodenya sendiri TIDAK diterjemahkan oleh sistem: yang tampil di kepala
 * dasbor adalah NAMA_SEKOLAH di bawah, apa adanya. Jadi sekolah baru
 * dengan penamaan seperti apa pun cukup mengisi dua baris ini -- tidak
 * ada daftar di dalam kode yang perlu ikut ditambah.
 */
const KODE_SEKOLAH = KONFIG.ada ? (KONFIG.kodeSekolah || 'Pengaturan') : 'SDYFK';
const NAMA_SEKOLAH = KONFIG.ada ? (KONFIG.namaSekolah || 'Sheet Pengaturan bermasalah') : 'SD Yaumi Fatimah Kudus';
const AREA_SEKOLAH = KONFIG.ada ? (KONFIG.areaSekolah || '') : 'Pati Raya';   // Tim Manajemen; boleh dikosongkan
const JENJANG_SEKOLAH = KONFIG.ada ? (KONFIG.jenjang || 'Pengaturan') : 'SD';       // PG | TK | SD | SMP | SMA

/**
 * Jenjang yang dikenal sistem.
 *
 * Bukan sekadar daftar isian: jenjang menentukan mata pelajaran mana
 * yang tampil (PG tidak menilai IPA) DAN menjadi dasar cakupan biro
 * akademik. Jenjang yang salah ketik -- 'SDIT' alih-alih 'SD' -- membuat
 * sekolahnya hilang dari pandangan biro yang bercakupan, tanpa satu pun
 * pesan galat. Karena itu isinya diperiksa, bukan dikirim apa adanya.
 *
 * Nama sekolah boleh apa saja ('SDIT Yaumi Fatimah'); yang harus salah
 * satu dari daftar ini hanya JENJANG_SEKOLAH.
 */
const JENJANG_VALID = ['PG', 'TK', 'SD', 'SMP', 'SMA'];

/** JENJANG_SEKOLAH yang sudah dirapikan, atau '' kalau tidak dikenal. */
function jenjangRapi() {
  const j = teks(JENJANG_SEKOLAH).toUpperCase();
  return JENJANG_VALID.indexOf(j) === -1 ? '' : j;
}

/**
 * Alamat tempat wali kelas sekolah INI mengisi dan menyunting nilai.
 *
 * Tiap sekolah punya aplikasi input LHM sendiri, jadi alamatnya ikut
 * dikirim bersama identitas sekolah -- bukan dipatok di dalam kode
 * dasbor. Tombol "Input/Edit LHM" di kepala dasbor wali kelas membaca
 * alamat inilah, sehingga wali kelas Pati menuju aplikasi Pati tanpa
 * ada satu baris pun yang perlu diubah di aplikasi dasbor.
 *
 * Boleh dikosongkan (''): tombolnya tidak akan muncul sama sekali,
 * yang jauh lebih baik daripada muncul lalu membawa wali kelas ke
 * aplikasi milik sekolah lain.
 *
 * Harus diawali https:// -- alamat http biasa ditolak oleh peramban HP
 * ketika dibuka dari halaman yang sudah https.
 */
const LINK_LHM = KONFIG.ada ? (KONFIG.linkLhm || '') : 'https://laporan-akademik.vercel.app/';

/**
 * KENAPA LEWAT PROXY, BUKAN LANGSUNG KE SUPABASE
 * -----------------------------------------------
 * Supabase menolak kunci sb_secret_... kalau permintaan terdeteksi
 * berasal dari browser ("Forbidden use of secret API key in browser").
 * UrlFetchApp Apps Script ikut ter-deteksi sebagai browser oleh
 * heuristik itu, walau GAS jelas berjalan di server Google -- menambah
 * header User-Agent kustom pun tidak menembusnya.
 *
 * Solusinya: GAS memanggil endpoint /api/sync di aplikasi Vercel kita
 * sendiri (pakai SYNC_SECRET di atas, bukan kunci Supabase). Endpoint
 * itu yang berjalan di server Vercel -- bukan browser -- barulah bicara
 * ke Supabase dengan kunci sb_secret_... yang sebenarnya.
 */

/**
 * Kelas yang seharusnya selalu ada di Master Rekap sekolah INI.
 *
 * Dipakai Cek Kesehatan Data untuk mendeteksi kalau IMPORTRANGE salah
 * satu kelas berhenti mengalir: kalau izin berbagi file sumber berubah,
 * blok kelas itu diam-diam kosong -- bukan galat keras -- dan tanpa
 * daftar ini, data lompong akan ikut tersinkron tanpa ada yang tahu.
 *
 * WAJIB DISESUAIKAN TIAP SEKOLAH. Tulis seperti di Master Rekap; besar-
 * kecil huruf dan awalan "Kelas " tidak berpengaruh, karena daftar ini
 * dirapikan dengan aturan yang sama seperti kolom Kelas (normalKelas():
 * "PG Kecil" dibaca "PG KECIL"). Nama kelas bebas -- sistem tidak pernah
 * menganggapnya angka:
 *
 *   SD  : ['1', '2A', '2B', '3', '4', '5', '6']
 *   PG  : ['Kumbang', 'Capung']   atau  ['PG Kecil', 'PG Besar']
 *
 * Batas 20 karakter per nama, mengikuti kolom kelas.nama_kelas di
 * database. Nama yang lebih panjang DITOLAK database dan menggagalkan
 * sinkronisasi -- Cek Kesehatan Data memperingatkannya lebih dulu.
 *
 * Boleh dikosongkan ([]) kalau daftar kelasnya belum tetap: pemeriksaan
 * IMPORTRANGE dilewati, pemeriksaan lain tetap berjalan.
 */
const KELAS_DIHARAPKAN = KONFIG.ada ? (KONFIG.kelasDiharapkan || []) : ['1', '2A', '2B', '3', '4', '5', '6'];

/**
 * KELAS_DIHARAPKAN yang sudah dirapikan seperti kolom Kelas.
 *
 * Tanpa ini, 'PG Kecil' di daftar tidak pernah cocok dengan 'PG KECIL'
 * hasil normalKelas(), dan Cek Kesehatan Data melaporkan seluruh kelas
 * "TIDAK ditemukan" padahal datanya ada -- peringatan palsu yang membuat
 * peringatan sungguhan ikut tidak dipercaya.
 */
function kelasDiharapkan() {
  return KELAS_DIHARAPKAN.map(normalKelas).filter(function (k) { return k; });
}

/**
 * Kapasitas siswa satu kelas: KAPASITAS_KELAS_KHUSUS bila ada dan masuk
 * akal (bilangan bulat >= 1), selain itu KAPASITAS_BAWAAN. Nilai ngawai
 * (teks, 0, desimal) tidak boleh mematikan pemeriksaan, jadi jatuh ke
 * bawaan yang paling ketat.
 */
function kapasitasKelas(kelas) {
  const nilai = KAPASITAS_KELAS_KHUSUS[kelas];
  return (typeof nilai === 'number' && isFinite(nilai) && nilai >= 1 && Math.floor(nilai) === nilai)
    ? nilai
    : KAPASITAS_BAWAAN;
}

/** Batas panjang nama kelas, mengikuti kolom kelas.nama_kelas. */
const MAKS_NAMA_KELAS = 20;

/**
 * Penyelamat untuk target yang terlanjur ditulis sebagai teks DAN
 * namanya ambigu (Tahsin saja — nama Tahfidz tidak pernah berulang,
 * jadi selalu bisa dikenali otomatis lewat NAMA_TAHFIDZ).
 *
 * "Mad Asli" ada di bab 7, 8, DAN 9 — jadi tidak bisa ditebak otomatis.
 * Kunci: '<nama kelas>|tahsin|<teks apa adanya, huruf kecil>'
 */
const OVERRIDE_TARGET_TEKS = {
  '2A|tahsin|mad ashli': 7,   // disamakan dengan Kelas 2B yang menulis "Bab 7"
  '2B|tahsin|bab 7': 7,
};

// ===================================================================
// PEMUAT KONFIGURASI (dari sheet Pengaturan + Script Properties)
// ===================================================================
// Isi fungsi di bawah IDENTIK di sync.js dan sync-pg.js (dijaga
// scripts/uji-konfigurasi.mjs). Rancangan: docs/RENCANA_OTOMASI_PEMASANGAN.md
// bagian 4.6 dan 4.7.
//
// ATURAN YANG TIDAK BOLEH DILANGGAR:
//  - tidak pernah melempar galat: kode tingkat atas yang melempar
//    mematikan semua menu, termasuk onOpen;
//  - berdiri sendiri: dipanggil saat KONFIG dibuat di baris paling atas
//    bagian konfigurasi, jadi tidak boleh memakai konstanta yang
//    dideklarasikan sesudahnya (const belum hidup -> ReferenceError).
//    Yang dipakai hanya deklarasi fungsi (di-hoist): normalKelas dan teks;
//  - tanpa sheet Pengaturan: semua nilai null, konstanta jatuh ke nilai
//    di kode, sekolah yang belum diperbarui berjalan seperti semula;
//  - Pengaturan rusak dicatat di KONFIG.galat (nilai yang rusak menjadi
//    null). Menu Pemasangan dan Cek Kesehatan menolak berjalan selama
//    KONFIG.galat tidak kosong; fungsi lama tidak berubah.
//
// Tata letak sheet Pengaturan: bagian A baris 2..16 (A label, B nilai),
// bagian B judul kolom di baris 19 dan kelas mulai baris 20 (A..H).
// APP_URL dan SYNC_SECRET dibaca dari Script Properties (menu Pemasangan >
// Pasang Kunci Sinkron); nilai kuncinya tidak pernah ditulis ke log.
function muatKonfigurasi_() {
  const k = {
    ada: false, galat: [],
    kodeSekolah: null, namaSekolah: null, areaSekolah: null, jenjang: null, linkLhm: null,
    tahunAjaran: null, idFolder: null, idTemplate: null, cadangan: null, aktifkanMateri: null,
    modeMaster: null, perbesarOtomatis: null, jamSinkron: null, jamMateri: null, masterDiperbarui: null,
    kelas: [], kelasDiharapkan: null, fileKelas: null, kapasitasKhusus: null,
    appUrl: null, syncSecret: null,
  };
  const t = function (v) { return (v === null || v === undefined) ? '' : String(v).trim().replace(/\s+/g, ' '); };
  const galat = function (pesan) { k.galat.push(pesan); };

  // 1. Script Properties: alamat aplikasi dan kunci sinkron.
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService &&
        typeof PropertiesService.getScriptProperties === 'function') {
      const prop = PropertiesService.getScriptProperties();
      if (prop && typeof prop.getProperty === 'function') {
        k.appUrl = t(prop.getProperty('APP_URL')) || null;
        k.syncSecret = String(prop.getProperty('SYNC_SECRET') || '').trim() || null;
      }
    }
  } catch (e) { /* tanpa Script Properties: nilai di kode dipakai */ }

  // 2. Sheet Pengaturan (bila ada dan tidak kosong).
  let lembar = null;
  try {
    if (typeof SpreadsheetApp !== 'undefined' && SpreadsheetApp &&
        typeof SpreadsheetApp.getActiveSpreadsheet === 'function') {
      const buku = SpreadsheetApp.getActiveSpreadsheet();
      if (buku && typeof buku.getSheetByName === 'function') lembar = buku.getSheetByName('Pengaturan') || null;
    }
  } catch (e) { lembar = null; }
  if (!lembar) return k;

  try {
    const terakhir = lembar.getLastRow();
    if (!(terakhir >= 1)) return k;          // sheet kosong sama dengan belum ada
    k.ada = true;
    const nilai = lembar.getRange(1, 1, Math.max(Math.min(terakhir, 219), 19), 8).getValues();

    const labelA = ['Kode Sekolah', 'Nama Sekolah', 'Area', 'Jenjang', 'Link LHM', 'Tahun Ajaran',
      'ID Folder Sekolah', 'ID Template Kelas', 'Cadangan Siswa', 'Aktifkan Catatan Materi',
      'Mode Master', 'Perbesar Otomatis', 'Jam Sinkron', 'Jam Materi', 'Master terakhir diperbarui'];
    let tataLetakRusak = false;
    labelA.forEach(function (lab, i) {
      const ada = t(nilai[1 + i][0]);
      if (ada.toLowerCase() !== lab.toLowerCase()) {
        tataLetakRusak = true;
        galat('Tata letak Pengaturan berubah: sel A' + (2 + i) + ' harus berisi "' + lab + '", ditemukan ' +
          (ada ? '"' + ada + '"' : 'kosong') + '. Jangan menyisipkan atau menghapus baris di sheet Pengaturan.');
      }
    });
    if (tataLetakRusak) return k;

    const b = function (baris) { return nilai[baris - 1][1]; };   // nilai kolom B pada baris sheet tertentu
    const yaTidak = function (baris, nama) {
      const v = t(b(baris)).toLowerCase();
      if (v === '') return null;
      if (v === 'ya') return true;
      if (v === 'tidak') return false;
      galat(nama + ' (B' + baris + ') harus "Ya" atau "Tidak", ditemukan "' + t(b(baris)) + '".');
      return null;
    };
    const daftarJam = function (baris, nama) {
      const v = t(b(baris));
      if (v === '') return null;
      const bagian = v.split(',').map(function (x) { return x.trim(); });
      const jam = [];
      let sah = true;
      bagian.forEach(function (x) {
        if (!/^\d{1,2}$/.test(x) || Number(x) > 23) { sah = false; } else { jam.push(Number(x)); }
      });
      if (!sah || !jam.length) {
        galat(nama + ' (B' + baris + ') harus daftar jam 0-23 dipisah koma (mis. 0,6,12,18), ditemukan "' + v + '".');
        return null;
      }
      return jam;
    };

    // Bagian A: identitas.
    const kode = t(b(2));
    if (kode === '') { galat('Kode Sekolah (B2) kosong.'); }
    else if (!/^[A-Z0-9]{3,12}$/.test(kode)) {
      galat('Kode Sekolah (B2) "' + kode + '" tidak sah: 3-12 karakter, hanya huruf besar A-Z dan angka.');
    } else { k.kodeSekolah = kode; }

    const nama = t(b(3));
    if (nama === '') { galat('Nama Sekolah (B3) kosong.'); } else { k.namaSekolah = nama; }

    k.areaSekolah = t(b(4));          // boleh kosong ('' bukan null: kosong disengaja)

    const jenjang = t(b(5)).toUpperCase();
    if (['PG', 'TK', 'SD', 'SMP', 'SMA'].indexOf(jenjang) === -1) {
      galat('Jenjang (B5) "' + t(b(5)) + '" tidak dikenal. Isi salah satu dari: PG, TK, SD, SMP, SMA.');
    } else { k.jenjang = jenjang; }

    const link = t(b(6));
    if (link !== '' && !/^https:\/\//i.test(link)) {
      galat('Link LHM (B6) harus kosong atau diawali https://.');
    } else { k.linkLhm = link; }      // '' = sengaja kosong (tombol Input LHM tidak tampil)

    const tahun = t(b(7));
    if (tahun !== '') {
      const m = /^(\d{4})-(\d{4})$/.exec(tahun);
      if (!m || Number(m[2]) !== Number(m[1]) + 1) {
        galat('Tahun Ajaran (B7) "' + tahun + '" tidak sah: bentuknya 2026-2027 (tahun kedua = tahun pertama + 1).');
      } else { k.tahunAjaran = tahun; }
    }

    k.idFolder = t(b(8)) || null;
    k.idTemplate = t(b(9)) || null;

    const cad = t(b(10));
    if (cad !== '') {
      const n = Number(cad.replace(',', '.'));
      if (!isFinite(n) || Math.floor(n) !== n || n < 3 || n > 5) {
        galat('Cadangan Siswa (B10) "' + cad + '" tidak sah: bilangan bulat 3 sampai 5.');
      } else { k.cadangan = n; }
    }

    k.aktifkanMateri = yaTidak(11, 'Aktifkan Catatan Materi');

    const mode = t(b(12)).toUpperCase();
    if (mode !== '') {
      if (mode === 'IMPORTRANGE' || mode === 'SALIN') { k.modeMaster = mode; }
      else { galat('Mode Master (B12) "' + t(b(12)) + '" tidak dikenal: IMPORTRANGE atau SALIN.'); }
    }

    k.perbesarOtomatis = yaTidak(13, 'Perbesar Otomatis');
    k.jamSinkron = daftarJam(14, 'Jam Sinkron');
    k.jamMateri = daftarJam(15, 'Jam Materi');
    const diperbarui = b(16);
    k.masterDiperbarui = (diperbarui === '' || diperbarui === null || diperbarui === undefined) ? null : diperbarui;

    // Bagian B: tabel kelas (judul di baris 19, kelas mulai baris 20).
    const judul = ['Nama Kelas', 'Wali Kelas', 'Perkiraan Siswa', 'Jumlah Siswa', 'Kapasitas', 'ID File', 'Status', 'Diperiksa'];
    let judulRusak = false;
    judul.forEach(function (j, i) {
      if (t(nilai[18][i]).toLowerCase().indexOf(j.toLowerCase()) !== 0) {
        judulRusak = true;
        galat('Tata letak bagian B berubah: sel ' + String.fromCharCode(65 + i) + '19 harus berjudul "' + j + '".');
      }
    });
    if (judulRusak) return k;

    const nilaiAngka = function (v) {
      if (v === '' || v === null || v === undefined) return null;
      const n = Number(String(v).replace(',', '.'));
      return isFinite(n) ? n : NaN;
    };
    const sudahNama = {};
    const sudahId = {};
    for (let r = 19; r < nilai.length; r++) {
      const baris = nilai[r];
      const nomor = r + 1;
      const kosong = baris.every(function (x) { return x === '' || x === null || x === undefined; });
      if (kosong) continue;
      const mentah = (baris[0] === null || baris[0] === undefined) ? '' : String(baris[0]);
      if (mentah.trim() === '') {
        galat('Baris ' + nomor + ': Nama Kelas kosong tetapi kolom lain terisi.');
        continue;
      }
      let sah = true;
      if (mentah !== mentah.trim()) { galat('Baris ' + nomor + ': nama kelas "' + mentah + '" berspasi di awal atau akhir.'); sah = false; }
      if (mentah.length > 20) {
        galat('Baris ' + nomor + ': nama kelas "' + mentah.trim() + '" ' + mentah.length + ' karakter, maksimal 20.');
        sah = false;
      }
      const kunci = normalKelas(mentah);
      if (sudahNama[kunci]) {
        galat('Baris ' + nomor + ': nama kelas "' + mentah.trim() + '" kembar dengan baris ' + sudahNama[kunci] + '.');
        sah = false;
      } else { sudahNama[kunci] = nomor; }
      const perkiraan = nilaiAngka(baris[2]);
      if (perkiraan !== null && (!isFinite(perkiraan) || Math.floor(perkiraan) !== perkiraan || perkiraan < 1)) {
        galat('Baris ' + nomor + ': Perkiraan Siswa "' + t(baris[2]) + '" harus bilangan bulat >= 1.');
        sah = false;
      }
      const idFile = t(baris[5]);
      if (idFile !== '') {
        if (sudahId[idFile]) {
          galat('Baris ' + nomor + ': ID File sama dengan baris ' + sudahId[idFile] + '. Satu file tidak boleh dipakai dua kelas.');
          sah = false;
        } else { sudahId[idFile] = nomor; }
      }
      const kap = nilaiAngka(baris[4]);
      const jumlah = nilaiAngka(baris[3]);
      k.kelas.push({
        baris: nomor, nama: mentah.trim(), kunci: kunci, wali: t(baris[1]), perkiraan: perkiraan,
        jumlah: (jumlah !== null && isFinite(jumlah)) ? jumlah : null,
        kapasitas: (kap !== null && isFinite(kap) && Math.floor(kap) === kap && kap >= 1) ? kap : null,
        idFile: idFile, status: t(baris[6]), diperiksa: t(baris[7]), sah: sah,
      });
    }
    if (k.kelas.length) {
      k.kelasDiharapkan = k.kelas.map(function (x) { return x.nama; });
      const berId = k.kelas.filter(function (x) { return x.idFile !== ''; });
      const berKap = k.kelas.filter(function (x) { return x.kapasitas !== null; });
      if (berId.length) {
        k.fileKelas = {};
        berId.forEach(function (x) { k.fileKelas[x.kunci] = x.idFile; });
      }
      if (berKap.length) {
        k.kapasitasKhusus = {};
        berKap.forEach(function (x) { k.kapasitasKhusus[x.kunci] = x.kapasitas; });
      }
    }
  } catch (e) {
    galat('Sheet Pengaturan tidak bisa dibaca: ' + (e && e.message ? e.message : e));
  }
  return k;
}

// Gagal-tertutup. Dipanggil di BARIS PERTAMA fungsi yang mengirim data
// ke server (kirim, kirimSapuMateri, kirimWaPengingat). Bila sheet
// Pengaturan ADA tetapi bermasalah, tidak ada yang boleh dikirim: nilai
// konstanta bisa salah (mis. kode sekolah) sehingga data masuk atas nama
// sekolah lain. Tanpa sheet Pengaturan (KONFIG.ada false) tidak berbuat apa-apa.
function pastikanPengaturanSah_() {
  if (KONFIG.ada && KONFIG.galat.length) {
    throw new Error('Sheet Pengaturan bermasalah (' + KONFIG.galat.length + '): ' +
      KONFIG.galat.join(' | ') + ' Tidak ada data yang dikirim.');
  }
}

/**
 * Baris kepala Cek Kesehatan Data: versi skrip, sumber konfigurasi, status kunci
 * sinkron, Mode Master. Hanya status; isi kunci TIDAK PERNAH ditulis.
 */
function kepalaKesehatan_() {
  const baris = [];
  baris.push('Versi skrip: ' + VERSI_SKRIP);
  baris.push('Konfigurasi: ' + (KONFIG.ada ? 'dari sheet Pengaturan' : 'dari kode (belum ada sheet Pengaturan)'));
  let kunci = 'BELUM';
  if (KONFIG.syncSecret) kunci = 'terpasang (Script Properties)';
  else if (typeof SYNC_SECRET === 'string' && SYNC_SECRET && SYNC_SECRET.indexOf('ISI_') !== 0) kunci = 'terpasang (di kode)';
  baris.push('Kunci sinkron: ' + kunci);
  baris.push('Mode Master: ' + (KONFIG.modeMaster ? KONFIG.modeMaster : 'IMPORTRANGE (bawaan)'));
  return baris.join('\n');
}

/**
 * Pembungkus cekKesehatanData() yang menambahkan kepala di atas laporannya, TANPA
 * mengubah isi cekKesehatanData/laporkanKesehatan/identitasSekolah: selama satu
 * pemanggilan, identitasSekolah (baris pertama laporan) dibungkus, lalu SELALU
 * dikembalikan (finally). Bila Pengaturan bermasalah, hanya kepala dan daftar galat
 * yang ditampilkan dan pemeriksaan data tidak dijalankan.
 */
function cekKesehatanDenganKepala() {
  const kepala = kepalaKesehatan_();
  if (KONFIG.galat.length) {
    const pesan = kepala + '\n\nSheet Pengaturan bermasalah (' + KONFIG.galat.length + '); Cek Kesehatan Data ' +
      'tidak dijalankan sebelum ini dibetulkan:\n- ' + KONFIG.galat.join('\n- ');
    Logger.log(pesan);
    try {
      SpreadsheetApp.getUi().alert('Cek Kesehatan Data', pesan, SpreadsheetApp.getUi().ButtonSet.OK);
    } catch (e) {
      // Dipanggil dari pemicu, bukan dari menu -- cukup ke Logger.
    }
    return pesan;
  }
  const asli = identitasSekolah;
  identitasSekolah = function () { return kepala + '\n\n' + asli(); };
  try {
    return cekKesehatanData();
  } finally {
    identitasSekolah = asli;
  }
}

// ===================================================================
// KONSTANTA
// ===================================================================

// Urutan bulan mengikuti TAHUN AJARAN, bukan kalender.
const BULAN_AJARAN = [
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
];

const SHEET_REKAP_MASTER = 'Sheet1';
const SHEET_USER = 'users_access';

/**
 * CATATAN MATERI (nilai per materi, jalur TERPISAH dari sinkronkanSemua)
 * -----------------------------------------------------------------------
 * Rancangan: docs/RENCANA_CATATAN_MATERI.md. Berlaku untuk SD saja
 * (B. Indonesia, Matematika, IPA); sync-pg.js sengaja tidak memuatnya.
 *
 * Nilai bawaan AMAN: fitur mati. Isian nyata (ID file kelas) ditulis
 * langsung di Apps Script milik tiap sekolah dan TIDAK PERNAH dikomit.
 */

// true hanya untuk SD yang sudah siap (migrasi 010 sudah dijalankan).
const AKTIFKAN_MATERI = KONFIG.ada ? KONFIG.aktifkanMateri === true : false;

// { '1': '<ID file Kelas 1>', '5A': '<ID file Kelas 5A>' ... }
// Kuncinya HARUS sama persis dengan nilai kolom "Kelas" di Master Rekap.
const FILE_KELAS = KONFIG.ada ? (KONFIG.fileKelas || {}) : {};

// { '6': 26 } -- kelas yang template-nya sudah dilebarkan melebihi 25 siswa.
// Kuncinya nama kelas seperti di Master Rekap (setelah normalKelas()).
// Dibaca Cek Kesehatan Data; kelas yang tidak tercantum memakai 25.
// Isi HANYA setelah template kelas itu benar-benar dilebarkan
// (docs/KELAS_LEBIH_25.md), kalau tidak kesalahan kapasitas akan menutupi
// kerusakan sungguhan di spreadsheet.
const KAPASITAS_KELAS_KHUSUS = KONFIG.ada ? (KONFIG.kapasitasKhusus || {}) : {};

/** Kapasitas bawaan blok bulan di template baku (siswa per kelas). */
const KAPASITAS_BAWAAN = 25;

// ===================================================================
// TITIK MASUK
// ===================================================================

/** Menu manual di Google Sheets, supaya tidak perlu menunggu tengah malam. */
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  const menu = ui
    .createMenu('SiPaGi')
    .addItem('Sinkronkan Sekarang', 'sinkronkanSemua')
    .addItem('Cek Kesehatan Data (tanpa kirim)', 'cekKesehatanDenganKepala')
    .addSeparator()
    .addItem('Sinkronkan Materi', 'sinkronkanMateri')
    .addItem('Sinkronkan Materi (izinkan pengurangan besar)', 'sinkronkanMateriPaksa')
    .addItem('Cek Kesehatan Materi (tanpa kirim)', 'cekKesehatanMateri')
    .addSeparator()
    .addItem('Pratinjau Pengingat Wali Kelas (tanpa kirim)', 'pratinjauPengingatWaliKelas')
    .addItem('Kirim Pengingat Wali Kelas Sekarang', 'kirimPengingatWaliKelasDariMenu');

  /* Submenu Pemasangan hanya ada bila pemasangan.js ikut ditempel di proyek
     ini (menuPemasangan_ ada di sana). Dibungkus try/catch: galat di sini
     tidak boleh mematikan menu SiPaGi yang lain. */
  try {
    if (typeof menuPemasangan_ === 'function') {
      const pemasangan = menuPemasangan_(ui);
      if (pemasangan) menu.addSeparator().addSubMenu(pemasangan);
    }
  } catch (e) {
    Logger.log('Submenu Pemasangan tidak dipasang: ' + e.message);
  }
  menu.addToUi();
}

/** Fungsi utama. Inilah yang dipasang sebagai pemicu tengah malam. */
function sinkronkanSemua() {
  const mulai = new Date();
  const catatan = [];

  try {
    const isi = bacaMasterRekap();
    const hasil = sinkronkanDariMaster(isi);
    catatan.push(
      '[OK]   Nilai: ' + hasil.kelas + ' kelas, ' + hasil.siswa +
      ' siswa, ' + hasil.nilai + ' baris nilai.'
    );
    if (isi.targetTeksBermasalah.length) {
      catatan.push('       (' + isi.targetTeksBermasalah.length +
                   ' peringatan target — lihat log untuk detail.)');
      Logger.log('Peringatan target:\n' + isi.targetTeksBermasalah.join('\n'));
    }
    const luarRentang = isi.nilaiDiLuarRentang || [];
    if (luarRentang.length) {
      catatan.push('       (' + luarRentang.length + ' nilai di luar 0–100 dilewati ' +
                   '(dikirim kosong) — lihat log untuk detail.)');
      Logger.log('Nilai di luar 0–100 yang dilewati:\n' + luarRentang.map(kalimatNilaiDiLuarRentang).join('\n'));
    }
  } catch (e) {
    catatan.push('[GAGAL] Nilai: ' + e.message);
  }

  try {
    const hasilUser = sinkronkanUserAccess();
    catatan.push(
      '[OK]   Hak akses: ' + hasilUser.terkirim + ' pengguna' +
      (hasilUser.dilewati ? ', ' + hasilUser.dilewati + ' baris dilewati (lihat log).' : '.')
    );
  } catch (e) {
    catatan.push('[GAGAL] Hak akses: ' + e.message);
  }

  const durasi = Math.round((new Date() - mulai) / 1000);
  const ringkasan =
    identitasSekolah() + '\n\n' +
    catatan.join('\n') + '\n\nSelesai dalam ' + durasi + ' detik.';
  Logger.log(ringkasan);
  tampilkanRingkasan(ringkasan);

  // Kedua bagian di atas sengaja memakai try/catch terpisah supaya
  // kegagalan yang satu tidak menjatuhkan yang lain. Efek sampingnya:
  // fungsi ini SELESAI DENGAN WAJAR walau seluruh isinya gagal -- dan
  // bagi pemicu tengah malam itu berarti Apps Script menganggapnya
  // sukses dan tidak mengirim pemberitahuan apa pun. Sinkronisasi bisa
  // mati berminggu-minggu tanpa ada yang tahu, sementara dasbor tetap
  // menampilkan angka lama seolah-olah masih segar.
  //
  // Karena itu kegagalan dilempar kembali di sini, sesudah ringkasannya
  // dicatat dan ditampilkan. Pesannya berisi ringkasan utuh, jadi surel
  // pemberitahuan bawaan Apps Script langsung memuat penyebabnya --
  // tanpa perlu MailApp, tanpa izin tambahan, dan tanpa alamat surel
  // yang harus ditulis di dalam skrip.
  //
  // Atur "Failure notification settings" pemicunya ke "Notify me
  // immediately" saat memasang pemicu.
  const adaGagal = catatan.some(function (baris) {
    return baris.indexOf('[GAGAL]') === 0;
  });
  if (adaGagal) throw new Error(ringkasan);

  return ringkasan;
}

/**
 * Menampilkan ringkasan sinkronisasi sebagai dialog.
 *
 * Sebelumnya ringkasan ini hanya masuk ke Logger, jadi orang yang
 * menekan "Sinkronkan Sekarang" dari menu tidak melihat apa-apa: tidak
 * tahu berapa siswa terkirim, tidak tahu kalau separuhnya gagal, dan
 * tidak membaca baris identitas sekolah yang justru ditaruh di paling
 * atas untuk dibaca.
 *
 * Saat dijalankan oleh pemicu tengah malam tidak ada antarmuka sama
 * sekali dan getUi() melempar galat; itu ditelan di sini, karena
 * ringkasannya toh sudah tercatat di Logger.
 */
function tampilkanRingkasan(ringkasan) {
  try {
    SpreadsheetApp.getUi().alert(
      'Sinkronisasi selesai', ringkasan, SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (e) {
    // Dipanggil dari pemicu, bukan dari menu.
  }
}

/**
 * Baris identitas sekolah, ditampilkan di ATAS setiap laporan.
 *
 * Bukan hiasan. Cara paling wajar menyiapkan sekolah baru adalah
 * menyalin Master Rekap yang sudah jadi, dan salinan itu ikut membawa
 * skrip ini lengkap dengan KODE_SEKOLAH sekolah asalnya. Kalau
 * penyalinnya lupa menggantinya, seluruh siswa sekolah baru akan
 * dikirim dengan awalan sekolah lama -- dan siswa bernomor sama di
 * kedua sekolah akan saling menimpa TANPA satu pun pesan galat.
 *
 * Justru karena kegagalannya senyap, satu-satunya penjaga yang masuk
 * akal adalah membuat identitasnya mustahil terlewat: ia baris pertama
 * yang terbaca, baik pada Cek Kesehatan Data maupun pada ringkasan
 * sinkronisasi.
 */
function identitasSekolah() {
  const link = linkLhmRapi();
  return (
    'SEKOLAH: ' + NAMA_SEKOLAH + '  (kode ' + kodeSekolahRapi() + ')\n' +
    'Input LHM: ' + (link || '(belum diisi — tombolnya tidak ditampilkan)') + '\n' +
    'Pastikan ketiganya benar sebelum melanjutkan. Kalau berkas ini\n' +
    'salinan dari sekolah lain, ubah dulu KODE_SEKOLAH, NAMA_SEKOLAH,\n' +
    'dan LINK_LHM di bagian konfigurasi paling atas skrip.'
  );
}

/**
 * Membaca Master Rekap dan melaporkan masalah TANPA mengirim apa pun ke
 * Supabase. Jalankan ini dulu sebelum sinkronisasi pertama, dan setiap
 * kali menambah kelas atau siswa baru.
 */
function cekKesehatanData() {
  const temuan = [];
  const diharapkan = kelasDiharapkan();
  let isi;

  try {
    isi = bacaMasterRekap();
  } catch (e) {
    temuan.push('Gagal membaca Master Rekap: ' + e.message);
    laporkanKesehatan(temuan);
    return temuan.join('\n');
  }

  // 1. Apakah ketujuh kelas yang diharapkan benar-benar muncul?
  const kelasDitemukan = {};
  isi.nilai.forEach(function (n) { kelasDitemukan[n.nama_kelas] = true; });

  diharapkan.forEach(function (k) {
    if (!kelasDitemukan[k]) {
      temuan.push(
        'Kelas ' + k + ' TIDAK ditemukan di Master Rekap. Kemungkinan ' +
        'IMPORTRANGE terputus (izin berbagi file sumber berubah) — ' +
        'buka file kelas ' + k + ' dan cek apakah formula IMPORTRANGE ' +
        'masih menampilkan data, bukan #REF!.'
      );
    }
  });

  // 2. Untuk kelas yang muncul, apakah jumlah siswanya wajar (bukan 0)?
  diharapkan.forEach(function (k) {
    if (!kelasDitemukan[k]) return;
    const siswaKelas = unik(
      isi.nilai.filter(function (n) { return n.nama_kelas === k && n.nis; })
               .map(function (n) { return n.nis; })
    );
    if (siswaKelas.length === 0) {
      temuan.push(
        'Kelas ' + k + ': ada baris di Master Rekap tapi 0 siswa punya ' +
        'NIS. Cek kolom NISN/NIS di file kelas ' + k + '.'
      );
    }
  });

  /* 2b. Nama kelas yang terlalu panjang.
     
     Kolom kelas.nama_kelas dibatasi 20 karakter, dan database MENOLAK
     nilai yang lebih panjang -- bukan memotongnya. Tanpa peringatan ini,
     sekolah yang memakai nama panjang ("Kelompok Bermain Kumbang", 24
     karakter) baru mengetahuinya sebagai galat mentah di tengah
     sinkronisasi, tanpa petunjuk kelas mana penyebabnya. */
  Object.keys(kelasDitemukan).forEach(function (k) {
    if (k && k.length > MAKS_NAMA_KELAS) {
      temuan.push(
        'Nama kelas "' + k + '" terlalu panjang (' + k.length + ' karakter, ' +
        'maksimal ' + MAKS_NAMA_KELAS + '). Sinkronisasi akan ditolak ' +
        'database. Persingkat namanya di Master Rekap.'
      );
    }
  });

  /* 2c. Kelas yang ADA di Master Rekap tapi tidak terdaftar di
     KELAS_DIHARAPKAN. Bukan kesalahan, tetapi hampir selalu berarti
     daftar di konfigurasi belum disesuaikan -- dan selama belum
     disesuaikan, pemeriksaan IMPORTRANGE tidak menjaga kelas itu sama
     sekali. */
  if (diharapkan.length) {
    const tidakTerdaftar = Object.keys(kelasDitemukan).filter(function (k) {
      return k && diharapkan.indexOf(k) === -1;
    });
    if (tidakTerdaftar.length) {
      temuan.push(
        'Kelas ini ada di Master Rekap tapi belum terdaftar di ' +
        'KELAS_DIHARAPKAN: ' + tidakTerdaftar.join(', ') + '. Tambahkan ' +
        'ke konfigurasi supaya ikut dijaga kalau IMPORTRANGE-nya putus.'
      );
    }
  }

  // 3. Siswa tanpa NIS (per kelas, supaya jelas kelas mana yang perlu dibenahi)
  const tanpaNisPerKelas = {};
  isi.nilai.forEach(function (n) {
    if (n.nama_lengkap && !n.nis) {
      tanpaNisPerKelas[n.nama_kelas] = (tanpaNisPerKelas[n.nama_kelas] || 0) + 1;
    }
  });
  Object.keys(tanpaNisPerKelas).forEach(function (k) {
    temuan.push('Kelas ' + k + ': ' + tanpaNisPerKelas[k] + ' baris siswa tanpa NIS.');
  });

  /* 3b. NIS yang dipakai lebih dari satu anak.

     NIS adalah identitas: seluruh sistem memakainya untuk mengenali
     siswa. Kalau dua anak memakai NIS yang sama -- salah ketik satu
     angka sudah cukup -- keduanya MELEBUR menjadi satu siswa di
     database. Namanya diambil dari baris yang terbaca lebih dulu, nilai
     keduanya bercampur di dasbor, dan satu tautan orang tua membuka
     data dua anak sekaligus.

     Tidak ada galat yang muncul untuk ini: bagi database keduanya
     memang satu siswa. Karena itu harus ditangkap di sini, di sisi
     spreadsheet, selagi kedua barisnya masih bisa dibedakan. */
  const kelasPerNis = {};
  const namaPerNis = {};
  isi.nilai.forEach(function (n) {
    if (!n.nis) return;
    const kunci = n.tahun_ajaran + '|' + n.nis;
    if (!kelasPerNis[kunci]) { kelasPerNis[kunci] = []; namaPerNis[kunci] = []; }
    if (kelasPerNis[kunci].indexOf(n.nama_kelas) === -1) {
      kelasPerNis[kunci].push(n.nama_kelas);
    }
    if (n.nama_lengkap && namaPerNis[kunci].indexOf(n.nama_lengkap) === -1) {
      namaPerNis[kunci].push(n.nama_lengkap);
    }
  });
  Object.keys(kelasPerNis).forEach(function (kunci) {
    const nis = kunci.split('|')[1];
    const kelas = kelasPerNis[kunci];
    const nama = namaPerNis[kunci];
    if (nama.length > 1) {
      temuan.push(
        'NIS ' + nis + ' dipakai lebih dari satu kali' +
        (kelas.length > 1 ? ' di kelas ' + kelas.join(' dan ') : ' di kelas ' + kelas[0]) +
        (nama.length > 1 ? ', atas nama: ' + nama.join(' / ') : '') +
        '. Kedua anak akan MELEBUR menjadi satu siswa dan nilainya ' +
        'bercampur. Perbaiki salah satu NIS-nya di Master Rekap.'
      );
    }
    /* Satu nama, banyak kelas: bukan dua anak yang melebur, melainkan
       siswa yang pindah kelas dan barisnya masih tertinggal di file kelas
       yang lama. Sinkronisasi hanya menambah, jadi penempatan lamanya ikut
       tersimpan dan ia terhitung di kedua kelas. Ditangkap di sini, di
       hulu; sisa yang sudah ada di database dibersihkan lewat
       perawatan/penempatan-ganda.sql, bukan otomatis. */
    else if (kelas.length > 1) {
      temuan.push(
        'NIS ' + nis + (nama[0] ? ' (' + nama[0] + ')' : '') +
        ' tercatat di lebih dari satu kelas pada tahun ajaran ' +
        kunci.split('|')[0] + ': ' + kelas.join(' dan ') + '. Kalau siswa ini ' +
        'pindah kelas, hapus barisnya dari file kelas yang lama. Selama ' +
        'dibiarkan, ia terhitung di kedua kelas dan rapor orang tuanya ' +
        'harus memilih salah satu. Sisa yang sudah terlanjur ada di ' +
        'database dibersihkan lewat perawatan/penempatan-ganda.sql.'
      );
    }
  });

  /* 3c. Nomor WA orang tua yang kosong atau jelas keliru.

     Nomor inilah yang dipakai layanan WhatsApp untuk mengenali pengirim
     pesan sebagai orang tua siswa tertentu (docs/LAYANAN_WA.md). Siswa
     tanpa nomor yang terbaca tidak akan pernah dikenali: orang tuanya
     menerima balasan "nomor belum terdaftar" dan mengira sekolah salah,
     padahal selnya memang kosong sejak awal.

     Pemeriksaan di sini SENGAJA longgar dan hanya menangkap yang jelas
     salah -- kosong, atau angkanya terlalu sedikit/terlalu banyak.
     Aturan yang sebenarnya ada di lib/nomor-wa.js di sisi aplikasi, dan
     dialah yang menentukan. Menyalin aturan lengkapnya ke sini hanya
     akan membuat dua salinan yang menyimpang diam-diam. */
  if (!isi.adaKolomNoWa) {
    temuan.push(
      'Kolom "No WA" tidak ditemukan di header Sheet1. Layanan WhatsApp ' +
      'tidak akan mengenali satu pun orang tua sampai kolom itu ada.'
    );
  } else {
    const tanpaWa = [];
    const waMeragukan = [];
    isi.roster.forEach(function (s) {
      /* Dipecah dulu per nomor, bukan dihitung angkanya sekaligus.

         Satu sel yang sah kerap memuat DUA nomor -- ayah dan ibu --
         dipisah koma atau ganti baris. Menghitung seluruh angkanya
         sekaligus menghasilkan 26 digit, dan pemeriksaan panjang lalu
         menuduh sel yang justru paling benar. Peringatan palsu yang
         muncul di setiap keluarga berorang tua lengkap akan membuat
         seluruh laporan Cek Kesehatan Data berhenti dipercaya. */
      const potongan = nomorDiSel(s.noWa);

      if (!potongan.length) {
        tanpaWa.push(s.namaLengkap);
      } else if (potongan.some(function (x) { return x.length < 10 || x.length > 15; })) {
        waMeragukan.push(s.namaLengkap + ' ("' + s.noWa + '")');
      }
    });

    if (tanpaWa.length) {
      temuan.push(
        tanpaWa.length + ' siswa belum punya isi kolom "No WA": ' +
        ringkasDaftar(tanpaWa) + '. Orang tuanya tidak akan bisa meminta ' +
        'tautan rapor lewat WhatsApp.'
      );
    }
    if (waMeragukan.length) {
      temuan.push(
        waMeragukan.length + ' nomor WA tidak berbentuk nomor HP yang wajar: ' +
        ringkasDaftar(waMeragukan) + '. Periksa kembali isinya.'
      );
    }
  }

  /* 3d. Nomor yang dipakai lebih dari satu siswa.

     Sistem menyimpulkan "kakak-adik" SEMATA-MATA dari kesamaan nomor --
     ia tidak punya data keluarga sama sekali. Kalau memang kakak-adik,
     inilah yang diinginkan: orang tuanya menerima seluruh tautan
     anaknya dalam satu pesan, dan tidak ada yang perlu diubah.

     Yang ditangkap pemeriksaan ini adalah kemungkinan yang satunya:
     nomor keluarga A tersalin ke baris siswa keluarga B. Nomornya sah,
     bentuknya benar, dan tidak ada satu pun galat yang muncul -- tetapi
     orang tua A akan menerima tautan rapor anak keluarga B, dan tidak
     ada yang memberi tahu siapa pun. Hanya manusia yang bisa
     membedakan kedua keadaan itu, jadi yang dilakukan di sini adalah
     menyodorkannya untuk dikonfirmasi, bukan menolaknya. */
  if (isi.adaKolomNoWa) {
    const kelasTiapSiswa = {};
    isi.nilai.forEach(function (n) {
      if (n.nis && !kelasTiapSiswa[n.nis]) kelasTiapSiswa[n.nis] = n.nama_kelas;
    });

    const pemakaiNomor = {};
    isi.roster.forEach(function (s) {
      nomorDiSel(s.noWa).forEach(function (angka) {
        const kunciNomor = ekorNomor(angka);
        if (!pemakaiNomor[kunciNomor]) {
          pemakaiNomor[kunciNomor] = { contoh: angka, siswa: [] };
        }
        // Satu siswa yang menulis nomor sama dua kali di selnya sendiri
        // bukan dua siswa yang berbagi nomor.
        const daftar = pemakaiNomor[kunciNomor].siswa;
        const sudahAda = daftar.filter(function (x) { return x.nis === s.nis; }).length > 0;
        if (!sudahAda) {
          daftar.push({ nis: s.nis, nama: s.namaLengkap });
        }
      });
    });

    const berbagiNomor = [];
    Object.keys(pemakaiNomor).forEach(function (kunciNomor) {
      const pakai = pemakaiNomor[kunciNomor];
      if (pakai.siswa.length < 2) return;
      berbagiNomor.push(
        pakai.contoh + ' (' +
        pakai.siswa.map(function (x) {
          const kelas = kelasTiapSiswa[x.nis];
          return x.nama + (kelas ? ' kelas ' + kelas : '');
        }).join(', ') + ')'
      );
    });

    if (berbagiNomor.length) {
      temuan.push(
        berbagiNomor.length + ' nomor WA dipakai lebih dari satu siswa: ' +
        ringkasDaftar(berbagiNomor) + '. Kalau mereka memang kakak-adik, ini ' +
        'BENAR dan tidak perlu diubah — orang tuanya akan menerima seluruh ' +
        'tautan anaknya dalam satu pesan. Kalau bukan, salah satu orang tua ' +
        'akan menerima tautan rapor anak orang lain.'
      );
    }
  }

  /* 4. Kapasitas blok baris/bulan.

     Kapasitas dibaca per kelas, karena kelas yang dilebarkan tangan
     (mis. 26 siswa) tidak boleh terus dikatai "dari kapasitas 25".
     Peringatan mulai K-2; lewat dari K adalah KESALAHAN: baris siswa
     ke-(K+1) menimpa blok bulan berikutnya di Rekap Kelas, jadi
     rata-ratanya salah atau kosong tanpa galat apa pun. */
  diharapkan.forEach(function (k) {
    const siswaKelas = unik(
      isi.nilai.filter(function (n) { return n.nama_kelas === k && n.nis; })
               .map(function (n) { return n.nis; })
    );
    const n = siswaKelas.length;
    const kapasitas = kapasitasKelas(k);
    if (n > kapasitas) {
      temuan.push(
        'KESALAHAN — Kelas ' + k + ': ' + n + ' dari kapasitas ' + kapasitas +
        ' siswa per blok bulan. Siswa melebihi kapasitas template, sehingga ' +
        'susunan blok bulan di sheet Rekap Kelas bergeser dan rata-rata ' +
        'bisa salah atau kosong. Lebarkan template mengikuti ' +
        'docs/KELAS_LEBIH_25.md, lalu isi KAPASITAS_KELAS_KHUSUS.'
      );
    } else if (n >= kapasitas - 2) {
      temuan.push(
        'Kelas ' + k + ': ' + n + ' dari kapasitas ' + kapasitas + ' siswa ' +
        'per blok bulan. Hampir penuh — tambah siswa lagi berisiko merusak ' +
        'susunan blok bulan berikutnya di sheet Rekap Kelas ' +
        '(prosedur melebarkan: docs/KELAS_LEBIH_25.md).'
      );
    }
  });

  // 5. Target/capaian Tahfidz-Tahsin yang tidak bisa dikenali otomatis
  isi.targetTeksBermasalah.forEach(function (t) { temuan.push(t); });

  /* 5b. Nilai mapel di luar 0-100.

     Salah ketik yang paling sering: 105 untuk 95, atau -- karena titik
     desimal -- 9400 untuk 94,00. Saat sinkronisasi, nilai seperti itu
     DIKIRIM KOSONG supaya tidak ikut dirata-ratakan; di sini ia dilaporkan
     supaya guru tahu sel mana yang harus dibetulkan. Setelah spreadsheet
     dibetulkan dan disinkron ulang, nilai yang benar masuk sendiri. */
  (isi.nilaiDiLuarRentang || []).forEach(function (n) {
    temuan.push(
      'Nilai di luar 0–100: ' + kalimatNilaiDiLuarRentang(n) + '. Nilai ini ' +
      'tidak dikirim (dikosongkan) sampai selnya dibetulkan di Master Rekap.'
    );
  });

  /* 6. Jenjang sekolah.

     Jenjang bukan sekadar label: ia menentukan mata pelajaran yang
     tampil (PG tidak menilai IPA) DAN menjadi dasar cakupan biro
     akademik. Jenjang yang salah ketik membuat sekolah ini lenyap dari
     dasbor biro yang bercakupan -- tanpa satu pun pesan galat, karena
     bagi database itu sekadar jenjang yang tidak cocok. */
  if (!jenjangRapi()) {
    temuan.push(
      'JENJANG_SEKOLAH "' + JENJANG_SEKOLAH + '" tidak dikenal. Isi salah ' +
      'satu dari: ' + JENJANG_VALID.join(', ') + '. Selama belum dibetulkan, ' +
      'sinkronisasi akan berhenti dan sekolah ini tidak akan terlihat oleh ' +
      'biro akademik.'
    );
  }

  /* 6c. Wali kelas di users_access yang kelasnya tidak ada di Master Rekap.

     Cara paling wajar menyiapkan sekolah baru adalah menyalin Master Rekap
     yang sudah jadi -- dan sheet users_access ikut tersalin berikut email
     guru sekolah ASAL. users_access.email adalah kunci unik lintas sekolah,
     jadi begitu salinan itu tersinkron, akun guru sekolah asal berpindah
     menjadi milik sekolah ini dan dasbor mereka sendiri mendadak kosong.
     Tidak ada satu pun galat -- bagi database itu sekadar pembaruan.

     Tanda yang paling bisa diandalkan: wali kelas yang kelasnya tidak ada
     di Master Rekap ini. Kepala sekolah dan direktur tidak bisa diperiksa
     dengan cara ini, jadi mereka disebut juga sebagai pengingat. */
  temuanUserAccess(isi).forEach(function (t) { temuan.push(t); });

  /* 7. Kolom "Cakupan Jenjang" di sheet users_access.

     Diperiksa di sini juga -- bukan hanya saat sinkronisasi -- supaya
     salah ketiknya terbaca sebagai salah ketik, bukan sebagai biro yang
     tiba-tiba tidak bisa melihat sekolah mana pun. */
  temuanCakupanJenjang().forEach(function (t) { temuan.push(t); });

  laporkanKesehatan(temuan);
  return temuan.join('\n');
}

/**
 * Memeriksa kolom "Cakupan Jenjang" di sheet users_access.
 *
 * Selain salah ketik, ikut menangkap dua kesalahpahaman yang wajar:
 * kolom diisi untuk wali kelas/kepala sekolah (tidak berpengaruh —
 * keduanya sudah terikat satu sekolah), dan biro yang cakupannya
 * dikosongkan (sah, tetapi berarti lintas jenjang; disebutkan supaya
 * tidak terjadi tanpa disadari).
 */
function temuanUserAccess(isi) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_USER);
  if (!sheet) return [];
  const tabel = sheet.getDataRange().getValues();

  const kelasAda = {};
  isi.nilai.forEach(function (n) { kelasAda[n.nama_kelas] = true; });

  const asing = [];
  const pimpinan = [];
  for (let i = 1; i < tabel.length; i++) {
    const email = teks(tabel[i][0]).toLowerCase();
    if (!email) continue;
    const role = teks(tabel[i][2]).toLowerCase();
    if (role === 'wali_kelas') {
      const k = normalKelas(tabel[i][3]);
      if (!kelasAda[k]) asing.push(email + ' (kelas "' + teks(tabel[i][3]) + '")');
    } else if (role === 'kepala_sekolah' || role === 'direktur_area') {
      pimpinan.push(email + ' (' + role + ')');
    }
  }

  const temuan = [];
  if (asing.length) {
    temuan.push(
      asing.length + ' wali kelas di sheet users_access mengampu kelas yang ' +
      'TIDAK ada di Master Rekap ini: ' + ringkasDaftar(asing) + '. Kalau ' +
      'sheet ini salinan dari sekolah lain, KOSONGKAN dulu dan isi dengan ' +
      'guru sekolah ini saja -- kalau tersinkron, akun-akun itu berpindah ' +
      'menjadi milik sekolah ini dan kehilangan akses ke sekolah asalnya.'
    );
    if (pimpinan.length) {
      temuan.push(
        'Periksa juga akun pimpinan di users_access, pastikan memang milik ' +
        'sekolah ini: ' + ringkasDaftar(pimpinan) + '. Satu email hanya bisa ' +
        'terdaftar di SATU Master Rekap.'
      );
    }
  }
  return temuan;
}

function temuanCakupanJenjang() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_USER);
  if (!sheet) return [];

  const tabel = sheet.getDataRange().getValues();
  if (tabel.length < 2) return [];

  const judul = (tabel[0] || []).map(function (h) { return teks(h).toLowerCase(); });
  const kol = judul.indexOf('cakupan jenjang');
  if (kol === -1) return [];          // sheet lama; sah, berarti kosong

  const temuan = [];
  for (let i = 1; i < tabel.length; i++) {
    const email = teks(tabel[i][0]).toLowerCase();
    if (!email) continue;

    const role = teks(tabel[i][2]).toLowerCase();
    const isiSel = teks(tabel[i][kol]);

    if (role !== 'direktur_area') {
      if (isiSel) {
        temuan.push(
          email + ': kolom Cakupan Jenjang diisi "' + isiSel + '" padahal ' +
          'perannya ' + (role || '(kosong)') + '. Kolom ini hanya berlaku ' +
          'untuk direktur_area dan akan diabaikan.'
        );
      }
      continue;
    }

    const hasil = cakupanJenjangRapi(isiSel);
    if (hasil.salah.length) {
      temuan.push(
        email + ': cakupan jenjang "' + hasil.salah.join(', ') + '" tidak ' +
        'dikenal. Isi salah satu dari: ' + JENJANG_VALID.join(', ') +
        ' (boleh lebih dari satu, dipisah koma). Barisnya tidak akan dikirim.'
      );
    } else if (!hasil.nilai) {
      temuan.push(
        email + ': cakupan jenjang dikosongkan, jadi biro ini melihat ' +
        'SELURUH jenjang di areanya. Sah untuk direktur area — isi kolomnya ' +
        '(misal "SD" atau "PG,TK") kalau seharusnya terbatas.'
      );
    }
  }
  return temuan;
}

function laporkanKesehatan(temuan) {
  const isi = temuan.length
    ? 'Ditemukan ' + temuan.length + ' hal yang perlu diperiksa:\n\n' + temuan.join('\n')
    : 'Tidak ada masalah terdeteksi. Data siap disinkronkan.';

  // Identitas sekolah di paling atas, sebelum apa pun yang lain: inilah
  // satu-satunya kesempatan menangkap Master Rekap salinan yang lupa
  // diganti kode sekolahnya, sebelum satu baris pun terkirim.
  const laporan = identitasSekolah() + '\n\n' + isi;
  Logger.log(laporan);
  try {
    SpreadsheetApp.getUi().alert('Cek Kesehatan Data', laporan, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    // Dipanggil dari pemicu, bukan dari menu — cukup ke Logger.
  }
}

// ===================================================================
// PEMBACAAN MASTER REKAP
// ===================================================================

/**
 * Membaca Sheet1 di Master Rekap menjadi objek terstruktur. Tidak
 * menyentuh jaringan sama sekali — murni baca + normalisasi.
 */
function bacaMasterRekap() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_REKAP_MASTER);
  if (!sheet) {
    throw new Error('Sheet "' + SHEET_REKAP_MASTER + '" tidak ditemukan di Master Rekap.');
  }

  const tabel = sheet.getDataRange().getValues();
  const header = tabel[0].map(teks);
  const kol = {
    tahunAjaran:    header.indexOf('Tahun Ajaran'),
    namaKelas:      header.indexOf('Kelas'),
    waliKelas:      header.indexOf('Wali Kelas'),
    namaLengkap:    header.indexOf('Nama Lengkap'),
    namaSiswa:      header.indexOf('Nama Siswa'),
    nis:            header.indexOf('NISN/NIS'),
    noWa:           header.indexOf('No WA'),
    bulan:          header.indexOf('Bulan'),
    targetAkademik: header.indexOf('Target 3 Mapel'),
    rataBIndo:      header.indexOf('Rata B. Indo'),
    rataMtk:        header.indexOf('Rata MTK'),
    rataIpa:        header.indexOf('Rata IPA'),
    targetTahfidz:  header.indexOf('Target Tahfidz'),
    capaianTahfidz: header.indexOf('Capaian Tahfidz'),
    targetTahsin:   header.indexOf('Target Tahsin'),
    capaianTahsin:  header.indexOf('Capaian Tahsin'),
  };
  if (kol.namaKelas === -1 || kol.bulan === -1 || kol.tahunAjaran === -1 || kol.namaLengkap === -1) {
    throw new Error(
      'Kolom krusial (Tahun Ajaran/Kelas/Bulan/Nama Lengkap) tidak ' +
      'ditemukan di header Sheet1. Header tidak boleh diubah namanya.'
    );
  }

  const roster = [];            // {nis, namaLengkap, namaPanggilan, noWa} — dedup per NIS
  const rosterTerlihat = {};
  const rosterPerNis = {};      // nis -> baris roster, untuk melengkapi No WA
  const kelasMap = {};          // 'tahunAjaran|namaKelas' -> {tahunAjaran, namaKelas, waliKelas, targetAkademik}
  const nilai = [];
  const targetTeksBermasalah = [];

  for (let i = 1; i < tabel.length; i++) {
    const r = tabel[i];
    const namaLengkap = teks(r[kol.namaLengkap]);
    const bulan = teks(r[kol.bulan]);
    const namaKelas = normalKelas(r[kol.namaKelas]);

    // Blok bulan menyisakan baris kosong sebagai cadangan siswa baru.
    if (!namaLengkap || !bulan || !namaKelas) continue;
    if (BULAN_AJARAN.indexOf(bulan) === -1) continue;

    const tahunAjaran = teks(r[kol.tahunAjaran]);
    const nis = normalNis(r[kol.nis]);
    const namaPanggilan = kol.namaSiswa !== -1 ? teks(r[kol.namaSiswa]) : '';

    /* Nomor WA orang tua ikut dibawa roster.

       Kolomnya sudah dibaca sejak versi pertama tetapi tidak pernah
       dikirim ke mana-mana. Sekarang ia menjadi tulang punggung layanan
       WhatsApp (docs/LAYANAN_WA.md): nomor pengirim pesan itulah yang
       dicocokkan untuk menemukan anaknya.

       Diambil dari baris terisi yang PERTAMA ditemui, lalu tidak ditimpa
       baris berikutnya -- kecuali yang tersimpan masih kosong. Satu siswa
       muncul 12 kali (sekali per bulan) dan sebagian besar guru hanya
       mengisi No WA di baris bulan pertama. */
    const noWaBaris = kol.noWa !== -1 ? teksNoWa(r[kol.noWa]) : '';

    if (nis && !rosterTerlihat[nis]) {
      rosterTerlihat[nis] = true;
      const baru = {
        nis: nis, namaLengkap: namaLengkap,
        namaPanggilan: namaPanggilan || namaLengkap,
        noWa: noWaBaris,
      };
      roster.push(baru);
      rosterPerNis[nis] = baru;
    } else if (nis && noWaBaris && !rosterPerNis[nis].noWa) {
      rosterPerNis[nis].noWa = noWaBaris;
    }

    const kunciKelas = tahunAjaran + '|' + namaKelas;
    if (!kelasMap[kunciKelas]) {
      kelasMap[kunciKelas] = {
        tahunAjaran: tahunAjaran, namaKelas: namaKelas,
        waliKelas: '', targetAkademik: null,
      };
    }
    const infoKelas = kelasMap[kunciKelas];
    if (!infoKelas.waliKelas) {
      const wk = kol.waliKelas !== -1 ? teks(r[kol.waliKelas]) : '';
      if (wk) infoKelas.waliKelas = wk;
    }
    if (infoKelas.targetAkademik === null) {
      const ta = kol.targetAkademik !== -1 ? angka(r[kol.targetAkademik]) : null;
      if (ta !== null) infoKelas.targetAkademik = ta;
    }

    nilai.push({
      nis:             nis,
      nama_lengkap:    namaLengkap,
      nama_panggilan:  namaPanggilan || namaLengkap,
      nama_kelas:      namaKelas,
      tahun_ajaran:    tahunAjaran,
      bulan:           bulan,
      urutan_bulan:    BULAN_AJARAN.indexOf(bulan) + 1,
      rata_b_indo:     angka(r[kol.rataBIndo]),
      rata_mtk:        angka(r[kol.rataMtk]),
      rata_ipa:        angka(r[kol.rataIpa]),
      target_tahfidz:  poinQuran(r[kol.targetTahfidz],  'tahfidz', namaKelas, targetTeksBermasalah),
      capaian_tahfidz: poinQuran(r[kol.capaianTahfidz], 'tahfidz', namaKelas, targetTeksBermasalah),
      target_tahsin:   poinQuran(r[kol.targetTahsin],   'tahsin',  namaKelas, targetTeksBermasalah),
      capaian_tahsin:  poinQuran(r[kol.capaianTahsin],  'tahsin',  namaKelas, targetTeksBermasalah),
    });
  }

  // Sebelum apa pun memakai nilainya: yang di luar 0-100 dikosongkan dan dicatat.
  const nilaiDiLuarRentang = kosongkanNilaiDiLuarRentang(nilai);

  isiTargetKeBulanBerikutnya(nilai);

  return {
    roster: roster,
    kelasMap: kelasMap,
    nilai: nilai,
    targetTeksBermasalah: unik(targetTeksBermasalah),
    nilaiDiLuarRentang: nilaiDiLuarRentang,
    // Cek Kesehatan Data perlu membedakan "seluruh sel No WA kosong"
    // dari "kolomnya memang tidak ada" -- dua masalah dengan dua
    // perbaikan yang sama sekali berbeda.
    adaKolomNoWa: kol.noWa !== -1,
  };
}

/**
 * Nilai mapel di luar 0-100 -> dikosongkan (null), dan dicatat.
 *
 * Nilai seperti 105 atau -3 hampir pasti salah ketik, dan kalau dibiarkan
 * masuk, ia ikut dirata-ratakan: satu sel salah menggeser rata-rata dan
 * ketuntasan seluruh kelas tanpa satu pun pesan galat. Dikosongkan, ia
 * tampak sebagai "belum dinilai" -- dan ketahuan, karena setiap nilai
 * yang dibuang dilaporkan (Cek Kesehatan Data, dan ringkasan sinkronisasi).
 *
 * Hanya mapel berskala 0-100. Target/capaian Al-Qur'an dan poin PG
 * memang bukan persen. Mengubah isi `nilai` di tempat, dan mengembalikan
 * daftar yang dibuang: {kelas, tahun_ajaran, bulan, nama, mapel, nilai}.
 */
function kosongkanNilaiDiLuarRentang(nilai) {
  const mapel = [['rata_b_indo', 'B. Indonesia'], ['rata_mtk', 'Matematika'], ['rata_ipa', 'IPA']];
  const luar = [];
  nilai.forEach(function (b) {
    mapel.forEach(function (m) {
      const v = b[m[0]];
      if (v !== null && v !== undefined && (v < 0 || v > 100)) {
        luar.push({
          kelas: b.nama_kelas, tahun_ajaran: b.tahun_ajaran, bulan: b.bulan,
          nama: b.nama_lengkap, mapel: m[1], nilai: v,
        });
        b[m[0]] = null;
      }
    });
  });
  return luar;
}

/** Satu nilai di luar rentang -> kalimat untuk laporan dan log. */
function kalimatNilaiDiLuarRentang(n) {
  return 'kelas ' + n.kelas + ', ' + n.bulan + ', ' + n.nama + ', ' + n.mapel +
         ' = ' + n.nilai;
}

/**
 * Meneruskan target ke bulan-bulan berikutnya yang kosong, per siswa
 * PER KELAS (satu siswa yang naik kelas antar tahun ajaran punya baris
 * target tersendiri untuk tiap kelasnya, tidak boleh tercampur).
 *
 * Sebagian guru mengisi target sekali di awal semester, sebagian lagi
 * mengisinya tiap bulan berjalan. Aturan "pakai target terakhir yang
 * pernah diisi" melayani kedua kebiasaan itu sekaligus.
 *
 * CAPAIAN sengaja TIDAK diteruskan — itu fakta bulan itu, bukan janji
 * yang berlaku sampai diubah. Bulan tanpa capaian harus tetap kosong.
 *
 * Penerusan BERHENTI di bulan terakhir yang benar-benar punya isi. Tanpa
 * batas ini, target bulan Juli merambat sampai Juni dan grafik menggambar
 * titik target untuk sebelas bulan yang belum dimulai — terbaca seolah
 * seluruh target setahun sudah ditetapkan wali kelas, padahal belum.
 */
function isiTargetKeBulanBerikutnya(nilai) {
  const perSiswaKelas = {};
  nilai.forEach(function (b) {
    const k = (b.nis || kunci(b.nama_lengkap)) + '|' + b.tahun_ajaran + '|' + b.nama_kelas;
    if (!perSiswaKelas[k]) perSiswaKelas[k] = [];
    perSiswaKelas[k].push(b);
  });

  Object.keys(perSiswaKelas).forEach(function (k) {
    const baris = perSiswaKelas[k].sort(function (a, b) {
      return a.urutan_bulan - b.urutan_bulan;
    });
    // Batas penerusan: indeks bulan terakhir yang punya isi apa pun selain
    // target. Bulan sesudahnya belum berjalan, jadi tidak berhak mewarisi
    // target bulan sebelumnya.
    let batas = -1;
    baris.forEach(function (b, i) {
      if (
        b.rata_b_indo !== null ||
        b.rata_mtk !== null ||
        b.rata_ipa !== null ||
        b.capaian_tahfidz !== null ||
        b.capaian_tahsin !== null
      ) {
        batas = i;
      }
    });

    let tahfidzTerakhir = null;
    let tahsinTerakhir = null;
    baris.forEach(function (b, i) {
      if (b.target_tahfidz !== null) tahfidzTerakhir = b.target_tahfidz;
      else if (tahfidzTerakhir !== null && i <= batas) b.target_tahfidz = tahfidzTerakhir;

      if (b.target_tahsin !== null) tahsinTerakhir = b.target_tahsin;
      else if (tahsinTerakhir !== null && i <= batas) b.target_tahsin = tahsinTerakhir;
    });
  });
}

// ===================================================================
// SINKRONISASI
// ===================================================================

/**
 * Nomor induk global: kode sekolah + nomor lokal, mis. "SDYFK-281".
 *
 * NIS di Master Rekap adalah nomor lokal tiga digit, bukan NISN
 * nasional -- Kudus, Pati, dan Juwana hampir pasti memakai deret angka
 * yang sama. Tanpa awalan ini, siswa 301 Kudus dan siswa 301 Pati
 * menjadi satu baris yang sama di database: namanya saling menimpa dan
 * nilainya tertukar, tanpa satu pun pesan galat.
 */
function nisGlobal(nisLokal) {
  return kodeSekolahRapi() + '-' + nisLokal;
}

/**
 * Kode sekolah yang sudah dirapikan: huruf besar, tanpa spasi, hanya
 * huruf dan angka.
 *
 * Kode ini menjadi bagian dari kunci setiap siswa, jadi 'sdyfk' dan
 * 'SDYFK' tidak boleh menghasilkan dua siswa yang berbeda hanya karena
 * beda cara mengetik saat memasang skrip di sekolah baru.
 */
function kodeSekolahRapi() {
  const rapi = String(KODE_SEKOLAH || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  /* Nilai contoh 'ISIKODE' lolos semua aturan bentuk di bawah -- tanpa
     pemeriksaan ini, sekolah yang lupa mengisinya tersinkron sebagai
     sekolah bernama "ISI_NAMA_..." dan kodenya terkunci selamanya. */
  if (rapi.indexOf('ISI') === 0 || /^ISI_/.test(String(NAMA_SEKOLAH || ''))) {
    throw new Error(
      'KODE_SEKOLAH/NAMA_SEKOLAH masih berisi contoh. Isi dengan kode dan ' +
      'nama sekolah ini di bagian konfigurasi paling atas skrip.'
    );
  }
  if (rapi.length < 2) {
    throw new Error(
      'KODE_SEKOLAH belum diisi dengan benar. Isi dengan huruf dan angka ' +
      'saja, minimal dua karakter — misalnya SDYFK untuk SD Yaumi Fatimah Kudus.'
    );
  }
  return rapi;
}

/**
 * Alamat input LHM yang sudah diperiksa.
 *
 * Diperiksa di sini, bukan di dasbor, karena di sinilah orang
 * mengetiknya -- dan kesalahan ketiknya ketahuan saat sinkronisasi,
 * bukan berminggu-minggu kemudian ketika seorang wali kelas menekan
 * tombol yang ternyata mati.
 *
 * Alamat kosong dikembalikan sebagai null, bukan galat: sekolah yang
 * belum punya aplikasi input LHM tetap boleh memakai dasbornya.
 */
function linkLhmRapi() {
  const rapi = String(LINK_LHM || '').trim();
  if (!rapi) return null;

  if (!/^https:\/\/\S+$/.test(rapi)) {
    throw new Error(
      'LINK_LHM harus berupa alamat lengkap yang diawali https:// dan ' +
      'tanpa spasi — misalnya https://laporan-akademik.vercel.app/. ' +
      'Kosongkan (\'\') kalau sekolah ini belum punya aplikasi input LHM.'
    );
  }
  return rapi;
}

/**
 * Menyimpan identitas sekolah dan mengembalikan id-nya.
 *
 * Dipanggil oleh kedua bagian sinkronisasi (nilai dan hak akses), bukan
 * dipanggil sekali lalu id-nya dioper. Keduanya sengaja berjalan dalam
 * blok try terpisah supaya kegagalan yang satu tidak menjatuhkan yang
 * lain; kalau id-nya dioper, bagian hak akses ikut mati begitu bagian
 * nilai gagal. Menyimpan satu baris yang sama dua kali tidak berbiaya.
 */
function pastikanSekolah() {
  const jenjang = jenjangRapi();
  if (!jenjang) {
    throw new Error(
      'JENJANG_SEKOLAH "' + JENJANG_SEKOLAH + '" tidak dikenal. Isi salah ' +
      'satu dari: ' + JENJANG_VALID.join(', ') + '. Jenjang menentukan ' +
      'mata pelajaran yang tampil dan cakupan biro akademik, jadi salah ' +
      'ketik di sini membuat sekolah ini hilang dari dasbor biro tanpa ' +
      'pesan galat.'
    );
  }

  const tersimpan = kirim('sekolah', [{
    kode: kodeSekolahRapi(),
    nama: NAMA_SEKOLAH,
    area: AREA_SEKOLAH || null,
    jenjang: jenjang,
    link_lhm: linkLhmRapi(),
  }], 'kode', true);

  if (!tersimpan.length || !tersimpan[0].id) {
    throw new Error(
      'Identitas sekolah gagal disimpan. Periksa KODE_SEKOLAH dan ' +
      'NAMA_SEKOLAH di bagian konfigurasi, lalu pastikan migrasi ' +
      'migrasi/001-multi-sekolah.sql sudah dijalankan di Supabase.'
    );
  }
  return tersimpan[0].id;
}

function sinkronkanDariMaster(isi) {
  // 0. Sekolah — identitasnya dulu, karena kelas merujuk ke id-nya.
  const sekolahId = pastikanSekolah();

  // 1. Kelas — dibuat/diperbarui dulu karena baris lain merujuk ke id-nya.
  const daftarKelas = Object.keys(isi.kelasMap).map(function (k) { return isi.kelasMap[k]; });
  const kelasTersimpan = kirim('kelas', daftarKelas.map(function (k) {
    return {
      sekolah_id: sekolahId,
      tahun_ajaran: k.tahunAjaran,
      nama_kelas: k.namaKelas,
      wali_kelas: k.waliKelas,
      target_akademik: k.targetAkademik !== null ? k.targetAkademik : 90,
      updated_at: new Date().toISOString(),
    };
  }), 'sekolah_id,tahun_ajaran,nama_kelas', true);

  const kelasIdMap = {};
  kelasTersimpan.forEach(function (row) {
    kelasIdMap[row.tahun_ajaran + '|' + row.nama_kelas] = row.id;
  });

  // 2. Siswa — identitas, disimpan sekali saja (bukan diulang tiap bulan).
  const siswaValid = isi.roster.filter(function (s) { return s.nis; });
  if (siswaValid.length) {
    kirim('siswa', siswaValid.map(function (s) {
      return {
        sekolah_id: sekolahId,
        nis: nisGlobal(s.nis),
        nis_lokal: s.nis,
        nama_lengkap: s.namaLengkap, nama_panggilan: s.namaPanggilan,
        // Dibakukan menjadi 62xxx oleh /api/sync, bukan di sini -- lihat
        // lib/nomor-wa.js. Yang dikirim adalah isi sel apa adanya.
        no_wa: s.noWa || null,
        updated_at: new Date().toISOString(),
      };
    }), 'nis');
  }
  const nisValid = {};
  siswaValid.forEach(function (s) { nisValid[s.nis] = true; });

  // 3. Penempatan siswa di kelasnya masing-masing (dedup nis+kelas_id).
  const penempatanTerlihat = {};
  const penempatan = [];
  isi.nilai.forEach(function (n) {
    if (!n.nis || !nisValid[n.nis]) return;
    const kelasId = kelasIdMap[n.tahun_ajaran + '|' + n.nama_kelas];
    if (!kelasId) return;
    const key = n.nis + '|' + kelasId;
    if (penempatanTerlihat[key]) return;
    penempatanTerlihat[key] = true;
    penempatan.push({ nis: nisGlobal(n.nis), kelas_id: kelasId });
  });
  if (penempatan.length) kirim('penempatan', penempatan, 'nis,kelas_id');

  // 4. Nilai bulanan — hanya angka.
  const nilaiKirim = isi.nilai
    .filter(function (n) {
      return n.nis && nisValid[n.nis] && kelasIdMap[n.tahun_ajaran + '|' + n.nama_kelas];
    })
    .map(function (n) {
      const kelasId = kelasIdMap[n.tahun_ajaran + '|' + n.nama_kelas];
      return {
        nis: nisGlobal(n.nis),
        kelas_id: kelasId,
        bulan: n.bulan,
        urutan_bulan: n.urutan_bulan,
        rata_b_indo: n.rata_b_indo,
        rata_mtk: n.rata_mtk,
        rata_ipa: n.rata_ipa,
        target_tahfidz: n.target_tahfidz,
        capaian_tahfidz: n.capaian_tahfidz,
        target_tahsin: n.target_tahsin,
        capaian_tahsin: n.capaian_tahsin,
        disinkron_pada: new Date().toISOString(),
      };
    });

  // Dikirim bertahap supaya satu payload tidak melebihi batas UrlFetchApp.
  for (let i = 0; i < nilaiKirim.length; i += 400) {
    kirim('nilai_bulanan', nilaiKirim.slice(i, i + 400), 'nis,kelas_id,bulan');
  }

  return { kelas: daftarKelas.length, siswa: siswaValid.length, nilai: nilaiKirim.length };
}

/**
 * Peran yang diterima tabel users_access. Sengaja hanya guru & kepala
 * sekolah — akses orang tua memakai jalur terpisah (lihat akses_ortu
 * dan docs/AKSES_ORANG_TUA.md), bukan baris di sheet ini.
 */
/**
 * Peran yang diterima database (CHECK constraint di users_access).
 *
 * 'direktur_area' untuk biro akademik yang membawahi beberapa sekolah
 * dalam satu Tim Manajemen. Emailnya cukup ditulis SEKALI, di sheet
 * users_access salah satu sekolah di wilayah itu -- bukan di semua
 * sekolah. users_access.email adalah PRIMARY KEY, jadi email yang sama
 * ditulis di dua Master Rekap akan saling menimpa: sekolah yang sinkron
 * paling akhir yang menang, dan karena tiap sekolah punya pemicu
 * sendiri, pemenangnya bisa berganti tiap malam tanpa satu pun pesan
 * galat. Cakupan bacanya ditentukan kolom `area` sekolah tempat
 * emailnya terdaftar, bukan oleh jumlah barisnya.
 */
const PERAN_VALID = ['kepala_sekolah', 'wali_kelas', 'direktur_area'];

/**
 * Merapikan isi kolom "Cakupan Jenjang" pada sheet users_access.
 *
 * KENAPA CAKUPAN JADI KOLOM, BUKAN PERAN TERSENDIRI
 * -------------------------------------------------
 * Biro SD dan biro PG-TK MELAKUKAN hal yang persis sama -- melihat
 * dasbor, mengelola tautan orang tua, mencetak laporan. Yang berbeda
 * hanya sekolah mana yang ia pegang. Itu perbedaan cakupan, bukan
 * perbedaan peran, dan menjadikannya peran (`direktur_sd`,
 * `direktur_pgtk`) berarti tiap kombinasi baru menuntut peran baru
 * beserta aturan RLS dan pengujiannya sendiri.
 *
 *   dikosongkan -> null  : seluruh jenjang dalam areanya (direktur area)
 *   'SD'        -> 'SD'  : hanya SD dalam areanya
 *   'pg, tk'    -> 'PG,TK': hanya PG dan TK dalam areanya
 *
 * Mengembalikan { nilai, salah }. `salah` berisi jenjang yang tidak
 * dikenal; barisnya lalu DILEWATI, tidak dikirim setengah benar --
 * cakupan yang salah ketik menghasilkan biro yang tidak melihat apa pun,
 * dan itu terbaca sebagai "sistemnya rusak", bukan sebagai salah ketik.
 */
function cakupanJenjangRapi(nilaiSel) {
  const mentah = teks(nilaiSel);
  if (!mentah) return { nilai: null, salah: [] };

  const bagian = mentah.toUpperCase().split(',');
  const bersih = [];
  const salah = [];

  for (let i = 0; i < bagian.length; i++) {
    const j = bagian[i].replace(/\s+/g, '');
    if (!j) continue;                                  // koma ganda
    if (JENJANG_VALID.indexOf(j) === -1) salah.push(j);
    else if (bersih.indexOf(j) === -1) bersih.push(j); // buang kembar
  }

  if (salah.length) return { nilai: null, salah: salah };
  return { nilai: bersih.length ? bersih.join(',') : null, salah: [] };
}

/** Membaca sheet 'users_access' di Master Rekap. */
function sinkronkanUserAccess() {
  const sekolahId = pastikanSekolah();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_USER);
  if (!sheet) {
    Logger.log('Sheet "' + SHEET_USER + '" tidak ada. Sinkronisasi hak akses dilewati.');
    return { terkirim: 0, dilewati: 0 };
  }

  const tabel = sheet.getDataRange().getValues();
  const daftar = [];
  const dilewati = [];

  /* Kolom "Cakupan Jenjang" dicari lewat NAMA judulnya, bukan posisi.
     Kolom ini menyusul belakangan, dan sheet users_access sekolah lama
     belum memilikinya -- dicari lewat nama, sheet lama tetap jalan
     (indexOf -> -1 -> dianggap kosong -> seluruh jenjang), sedangkan
     posisi tetap akan salah baca begitu ada yang menyisipkan kolom. */
  const judul = (tabel[0] || []).map(function (h) {
    return teks(h).toLowerCase();
  });
  const kolCakupan = judul.indexOf('cakupan jenjang');

  for (let i = 1; i < tabel.length; i++) {
    const email = teks(tabel[i][0]).toLowerCase();
    if (!email) continue;

    const role = teks(tabel[i][2]).toLowerCase();

    // Baris dengan peran di luar daftar dilewati, bukan ikut dikirim.
    // Database menolak peran yang tidak dikenal (CHECK constraint), dan
    // karena seluruh baris dikirim dalam satu paket, satu baris salah
    // akan menggagalkan sinkronisasi guru & kepsek yang sebenarnya benar.
    if (PERAN_VALID.indexOf(role) === -1) {
      dilewati.push(email + ' (peran "' + teks(tabel[i][2]) + '" tidak dikenal)');
      continue;
    }

    /* Cakupan jenjang hanya berlaku bagi biro/direktur. Kepala sekolah
       dan wali kelas sudah terikat satu sekolah lewat sekolah_id, jadi
       nilainya dikosongkan supaya tidak ada yang mengira kolom itu
       membatasi mereka juga. */
    let cakupan = null;
    if (role === 'direktur_area' && kolCakupan !== -1) {
      const hasil = cakupanJenjangRapi(tabel[i][kolCakupan]);
      if (hasil.salah.length) {
        dilewati.push(
          email + ' (cakupan jenjang "' + hasil.salah.join(', ') + '" tidak ' +
          'dikenal; isi salah satu dari: ' + JENJANG_VALID.join(', ') + ')'
        );
        continue;
      }
      cakupan = hasil.nilai;
    }

    daftar.push({
      email:           email,
      nama:            teks(tabel[i][1]),
      role:            role,
      nama_kelas:      role === 'wali_kelas' ? normalKelas(tabel[i][3]) : null,
      sekolah_id:      sekolahId,
      cakupan_jenjang: cakupan,
    });
  }

  if (dilewati.length) {
    Logger.log('Baris users_access dilewati:\n' + dilewati.join('\n'));
  }
  if (daftar.length) kirim('users_access', daftar, 'email');
  return { terkirim: daftar.length, dilewati: dilewati.length };
}

// ===================================================================
// HELPER
// ===================================================================

/**
 * Upsert lewat /api/sync di Vercel (lihat "KENAPA LEWAT PROXY" di atas).
 * Mengembalikan baris hasil bila diminta.
 */
function kirim(tabel, data, kolomKonflik, kembalikan) {
  pastikanPengaturanSah_();
  const respons = UrlFetchApp.fetch(APP_URL + '/api/sync', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-sync-secret': SYNC_SECRET },
    payload: JSON.stringify({ tabel: tabel, data: data, onConflict: kolomKonflik }),
    muteHttpExceptions: true,
  });

  const kode = respons.getResponseCode();
  if (kode < 200 || kode >= 300) {
    throw new Error('Proxy /api/sync menolak tabel [' + tabel + '] (HTTP ' + kode + '): ' +
                    respons.getContentText().slice(0, 300));
  }
  return kembalikan ? JSON.parse(respons.getContentText()).data : null;
}

/**
 * Daftar nama untuk pesan temuan: paling banyak lima, sisanya dihitung.
 *
 * Tanpa pembatas ini, satu Master Rekap yang kolom No WA-nya belum diisi
 * sama sekali akan memuntahkan 150 nama ke dalam satu kotak dialog --
 * dan seluruh temuan lain di bawahnya ikut tak terbaca.
 */
function ringkasDaftar(daftar) {
  if (daftar.length <= 5) return daftar.join(', ');
  return daftar.slice(0, 5).join(', ') + ', dan ' + (daftar.length - 5) + ' lainnya';
}

/** Sel -> teks bersih. */
function teks(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim().replace(/\s+/g, ' ');
}

/**
 * Sel "No WA" -> teks, dengan GANTI BARIS dipertahankan sebagai pemisah.
 *
 * teks() biasa meratakan setiap runtun spasi -- termasuk ganti baris --
 * menjadi satu spasi. Untuk kolom mana pun yang lain itu benar, tetapi
 * di sini ia justru menghapus satu-satunya tanda bahwa sel itu memuat
 * DUA nomor: Alt+Enter di dalam satu sel adalah cara yang sangat wajar
 * menulis nomor ayah di baris pertama dan nomor ibu di baris kedua.
 * Begitu ganti barisnya berubah menjadi spasi, kedua nomor melebur
 * menjadi satu deret 26 digit yang ditolak seluruhnya -- dan orang tua
 * yang nomornya sebenarnya sah tidak pernah dikenali.
 *
 * Ganti baris diubah menjadi koma, bukan sekadar dipertahankan, supaya
 * seluruh sisi sistem cukup mengenal satu bentuk pemisah.
 */
function teksNoWa(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[\r\n]+/g, ', ').trim().replace(/[ \t]+/g, ' ');
}

/**
 * Angka-angka yang berdiri sendiri di dalam satu sel "No WA".
 *
 * Pemisahnya sama dengan yang dikenali lib/nomor-wa.js di sisi aplikasi:
 * koma, titik koma, garis miring, ganti baris, dan kata "dan". Spasi
 * sengaja TIDAK memisahkan -- dua nomor berspasi tidak bisa dibedakan
 * dari satu nomor panjang yang salah ketik.
 */
function nomorDiSel(nilai) {
  return String(nilai || '')
    .split(/[,;\/\n]|\bdan\b/i)
    .map(function (x) { return x.replace(/\D/g, ''); })
    .filter(function (x) { return x; });
}

/**
 * Kunci pembanding antar-nomor: sembilan angka terakhir.
 *
 * 08123456789, 628123456789, dan 8123456789 adalah nomor yang SAMA
 * ditulis tiga cara; yang berbeda hanya awalannya. Membandingkan
 * ekornya membuat ketiganya bertemu tanpa perlu menyalin seluruh aturan
 * pembakuan dari lib/nomor-wa.js ke dalam berkas ini -- salinan aturan
 * yang menyimpang diam-diam justru bahaya yang lebih besar daripada
 * pembandingan yang sedikit longgar di sini.
 */
function ekorNomor(angka) {
  return angka.length > 9 ? angka.slice(-9) : angka;
}

/**
 * Kunci pembanding yang tahan beda spasi, kapital, dan tanda hubung.
 * "Al-Qiyamah" dan "Al Qiyamah" harus dikenali sebagai nama yang sama.
 */
function kunci(v) {
  return teks(v).toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * NIS selalu string.
 * Google Sheets menyimpan sebagian NIS sebagai angka dan sebagian sebagai
 * teks di file yang sama, sehingga 302 bisa terbaca "302" atau "302.0".
 * Tanpa normalisasi ini, satu siswa bisa terpecah jadi dua baris.
 */
function normalNis(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') return String(Math.round(v));
  return String(v).trim().replace(/\.0+$/, '');
}

/** Nama kelas: 1 -> "1", "2a" -> "2A", "2 (Dua)" -> "2". */
function normalKelas(v) {
  let s = teks(v).toUpperCase();
  if (!s) return '';
  s = s.replace(/\s*\(.*\)\s*/g, '');       // buang "(Dua)"
  s = s.replace(/^KELAS\s+/, '');           // buang awalan "Kelas "
  s = s.replace(/\.0+$/, '');               // 2.0 -> 2
  return s.trim();
}

/**
 * Sel -> angka atau null.
 *
 * "s" (sakit/izin) dan sel kosong sama-sama menjadi null, BUKAN 0.
 * Kalau ketidakhadiran dihitung sebagai nol, rata-rata anak yang sering
 * sakit akan anjlok padahal ia tidak pernah dinilai rendah.
 */
function angka(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;

  const s = String(v).trim();
  if (!s) return null;
  if (/^[a-zA-Z]+$/.test(s)) return null;   // "s", "i", "a", "-"

  // Terima format Indonesia (94,125) maupun Inggris (94.125).
  const n = Number(s.indexOf(',') !== -1 && s.indexOf('.') === -1
    ? s.replace(',', '.')
    : s);
  return isNaN(n) ? null : n;
}

/**
 * Sel target/capaian Al-Qur'an -> poin (angka).
 *
 * Angka dipakai apa adanya. Teks dicoba dicocokkan ke nama surah/materi
 * (tahan beda tanda hubung/spasi/kapital lewat kunci()). Nama Tahfidz
 * tidak pernah berulang sehingga selalu bisa dikenali otomatis; nama
 * Tahsin bisa ambigu (mis. "Mad Asli" ada di bab 7, 8, dan 9) — untuk
 * itu dicek dulu ke OVERRIDE_TARGET_TEKS sebelum menyerah.
 */
function poinQuran(v, jenis, namaKelas, catatan) {
  const langsung = angka(v);
  if (langsung !== null) return Math.round(langsung);

  const t = kunci(v);
  if (!t) return null;

  const override = OVERRIDE_TARGET_TEKS[namaKelas + '|' + jenis + '|' + t];
  if (override !== undefined) return override;

  const peta = jenis === 'tahfidz' ? NAMA_TAHFIDZ : NAMA_TAHSIN;
  const cocok = [];
  Object.keys(peta).forEach(function (poin) {
    if (kunci(peta[poin]) === t) cocok.push(Number(poin));
  });

  if (cocok.length === 1) return cocok[0];

  catatan.push(
    'Kelas ' + namaKelas + ': target/capaian ' + jenis + ' bertuliskan "' + teks(v) + '" ' +
    (cocok.length === 0
      ? 'tidak dikenali. Isi dengan angka, atau daftarkan di OVERRIDE_TARGET_TEKS.'
      : 'ambigu (cocok dengan bab ' + cocok.join(', ') + '). Isi dengan angka, ' +
        'atau daftarkan di OVERRIDE_TARGET_TEKS.')
  );
  return null;
}

function unik(arr) {
  const terlihat = {};
  return arr.filter(function (x) {
    if (terlihat[x]) return false;
    terlihat[x] = true;
    return true;
  });
}

// Salinan peta JENJANG SD untuk keperluan script ini (Apps Script tidak
// bisa meng-import lib/poin.js). Dipakai hanya untuk memulihkan target
// yang terlanjur ditulis sebagai teks, bukan untuk menampilkan apa pun.
//
// Yang dibaca rapor orang tua adalah lib/poin.js, dan di sana petanya
// BERBEDA PER JENJANG: poin 2 Tahfidz di SD "An Nass", di Playgroup
// "Al Fatihah"; Tahsin SD berupa bab tajwid, Tahsin PG berupa huruf
// hijaiyah. Kalau kurikulum berubah, lib/poin.js yang harus diubah --
// daftar di bawah ini dan tabel mapping_quran di Supabase keduanya
// arsip rujukan SD, bukan sumber kebenaran.
const NAMA_TAHFIDZ = {
  1: 'Al Faatihah', 2: 'An Nass', 3: 'Al Falaq', 4: 'Al Ikhlas',
  5: 'Al Lahab', 6: 'An Nashr', 7: 'Al Kaafiruun', 8: 'Al Kautsar',
  9: 'Al Maa’uun', 10: 'Al Quraisy', 11: 'Al Fiil', 12: 'Al Humazah',
  13: 'Al ‘Ashr', 14: 'At Takatsur', 15: 'Al Qaari’ah',
  16: 'Al ‘Aadiyaat', 17: 'Az Zalzalah', 18: 'Al Bayyinah',
  19: 'Al Qodr', 20: 'Al ‘Alaq', 21: 'At Tiin', 22: 'Al Insyirah',
  23: 'Adh Dhuha', 24: 'Al Lail', 25: 'Asy Syam', 26: 'Al Balad',
  27: 'Al Fajr', 28: 'Al Ghaasyiyah', 29: 'Al A’laa', 30: 'At Thoriq',
  31: 'Al Buruj', 32: 'Al- Insyiqoq', 33: 'Al Muthaffifin', 34: 'Al Infitar',
  35: 'At - Takwir', 36: 'Abasa', 37: 'An Naziat', 38: 'An Naba\'',
  39: 'Al Mursalat', 40: 'Al Insan', 41: 'Al Qiyamah', 42: 'Al Muddassir',
  43: 'Al Muzzammil', 44: 'Al Jinn', 45: 'Nuh', 46: 'Al Maarij',
  47: 'Al Haqqah', 48: 'Al Qalam', 49: 'Al Mulk',
  50: 'Al Baqarah',
};

const NAMA_TAHSIN = {
  1: 'Fathah', 2: 'Fathah', 3: 'Dhummah', 4: 'Tanwin', 5: 'Tanwin',
  6: 'Tanwin', 7: 'Mad Asli', 8: 'Mad Asli', 9: 'Mad Asli', 10: 'Gunnah',
  11: 'Gunnah', 12: 'Gunnah', 13: 'Mad Wajib', 14: 'Mad Wajib',
  15: 'Mad Wajib', 16: 'Mad Wajib', 17: 'Qolqolah', 18: 'Qolqolah',
  19: 'Qolqolah', 20: 'Qolqolah', 21: 'Qoidah', 22: 'Ikhfa\'',
  23: 'Idghom', 24: 'Idhar', 25: 'Juz Amma', 26: 'Juz 29', 27: 'Juz 1',
  28: 'Tadarus',
};

// ===================================================================
// PENGINGAT WALI KELAS LEWAT WHATSAPP
// ===================================================================

/**
 * Tiap tanggal 28, wali kelas yang nilai BULAN BERJALAN-nya belum
 * lengkap menerima pesan WhatsApp berisi apa saja yang masih kosong.
 * Kelas yang sudah lengkap tidak dikirimi apa-apa.
 *
 * Bagian ini tidak menyentuh Supabase maupun /api/sync sama sekali:
 * yang dibaca langsung Sheet1 dan users_access, jadi datanya sesegar
 * spreadsheet saat itu, bukan salinan semalam.
 *
 * CARA PASANG (sekali per Master Rekap)
 * -------------------------------------
 * 1. Sheet users_access: beri judul "No WA" di baris pertama kolom yang
 *    masih kosong (mis. F1), lalu isi nomor WhatsApp tiap wali kelas.
 *    Kolomnya dicari lewat judul, bukan posisi.
 * 2. Apps Script > Setelan Proyek (ikon roda gigi) > Properti skrip >
 *    Tambahkan properti skrip:
 *      Properti: FONNTE_TOKEN
 *      Nilai   : token perangkat Fonnte sekolah ini
 * 3. Muat ulang Master Rekap, lalu jalankan menu SiPaGi > Pratinjau
 *    Pengingat Wali Kelas. Tidak ada pesan yang terkirim.
 * 4. Pemicu > Tambah Pemicu > fungsi kirimPengingatWaliKelas >
 *    Berbasis waktu > Pemicu bulanan > tanggal 28 > pilih jamnya.
 *    Atur "Failure notification settings" ke "Notify me immediately".
 *
 * Token disimpan di Properti skrip, BUKAN sebagai konstanta seperti
 * SYNC_SECRET: skrip ini diperbarui dengan menimpa seluruh isinya dari
 * GitHub, dan konstanta ikut tertimpa kembali menjadi teks contoh --
 * pengingat bulan berikutnya lalu gagal. Properti skrip tidak ikut
 * tertimpa, dan tokennya tidak pernah ikut tersalin ke GitHub.
 */

/**
 * Kolom yang dianggap wajib terisi di akhir bulan. Kolom target tidak
 * diperiksa: target diteruskan otomatis dari bulan sebelumnya.
 */
const KOLOM_PENGINGAT = [
  // SD: B. Indonesia & Matematika berupa rata-rata 0-100.
  { judul: 'Rata B. Indo', nama: 'B. Indonesia', bukanJenjang: ['PG'] },
  { judul: 'Rata MTK', nama: 'Matematika', bukanJenjang: ['PG'] },
  // Playgroup tidak menilai IPA -- sama dengan MAPEL_PER_JENJANG di lib/statistik.js.
  { judul: 'Rata IPA', nama: 'IPA', bukanJenjang: ['PG'] },
  // PG: B. Indonesia & Matematika berupa poin tahapan (sync-pg.js).
  { judul: 'Capaian B. Indo', nama: 'B. Indonesia', hanyaJenjang: ['PG'] },
  { judul: 'Capaian MTK', nama: 'Matematika', hanyaJenjang: ['PG'] },
  { judul: 'Capaian Tahfidz', nama: 'Tahfidz' },
  { judul: 'Capaian Tahsin', nama: 'Tahsin' },
];

const PROPERTI_TOKEN_FONNTE = 'FONNTE_TOKEN';
const API_FONNTE = 'https://api.fonnte.com/send';

/** Jeda antar-pesan, supaya perangkat WhatsApp sekolah tidak terbaca sebagai pengirim massal. */
const JEDA_KIRIM_MS = 3000;

const BULAN_KALENDER = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** Titik masuk pemicu tanggal 28. */
function kirimPengingatWaliKelas() {
  const rencana = rencanaPengingat(new Date());
  const token = teks(PropertiesService.getScriptProperties().getProperty(PROPERTI_TOKEN_FONNTE));

  if (!token) {
    const laporan =
      laporanPengingat(rencana, false) + '\n\n' +
      '[GAGAL] Properti skrip ' + PROPERTI_TOKEN_FONNTE + ' belum diisi, jadi ' +
      'TIDAK ADA pesan yang terkirim. Isi lewat Setelan Proyek > Properti skrip.';
    Logger.log(laporan);
    tampilkanDialogPengingat('Pengingat Wali Kelas', laporan);
    throw new Error(laporan);
  }

  const link = linkLhmAman();
  let sudahAdaYangDikirim = false;
  rencana.kelas.forEach(function (k) {
    if (!k.kurang.length) return;
    k.penerima.forEach(function (p) {
      if (sudahAdaYangDikirim) Utilities.sleep(JEDA_KIRIM_MS);
      sudahAdaYangDikirim = true;
      const hasil = kirimWaPengingat(token, p.nomor.join(','), pesanPengingat(p.nama, k, rencana, link));
      p.hasil = hasil.ok ? 'terkirim' : 'GAGAL: ' + hasil.alasan;
    });
  });

  const laporan = laporanPengingat(rencana, true);
  Logger.log(laporan);
  tampilkanDialogPengingat('Pengingat Wali Kelas', laporan);

  // Dilempar supaya pemicu mengirim surel pemberitahuan -- alasannya sama
  // dengan di akhir sinkronkanSemua().
  if (perluPerhatianPengingat(rencana, true)) throw new Error(laporan);
  return laporan;
}

/** Menu: sama dengan pemicu, tetapi minta konfirmasi dulu. */
function kirimPengingatWaliKelasDariMenu() {
  const ui = SpreadsheetApp.getUi();
  const jawab = ui.alert(
    'Kirim Pengingat Wali Kelas',
    'Pesan WhatsApp akan LANGSUNG dikirim ke wali kelas yang nilai bulan ini ' +
    'belum lengkap. Kalau belum, jalankan "Pratinjau Pengingat" dulu.\n\nLanjutkan?',
    ui.ButtonSet.YES_NO
  );
  if (jawab !== ui.Button.YES) return;
  kirimPengingatWaliKelas();
}

/** Menampilkan siapa akan dikirimi apa, TANPA mengirim apa pun. */
function pratinjauPengingatWaliKelas() {
  const rencana = rencanaPengingat(new Date());
  let isi = laporanPengingat(rencana, false);

  if (!teks(PropertiesService.getScriptProperties().getProperty(PROPERTI_TOKEN_FONNTE))) {
    isi += '\n\nPERHATIAN: Properti skrip ' + PROPERTI_TOKEN_FONNTE + ' belum diisi. ' +
           'Tanpa itu pengingat tidak akan bisa terkirim.';
  }

  const contohKelas = rencana.kelas.filter(function (k) {
    return k.kurang.length && k.penerima.length;
  })[0];
  if (contohKelas) {
    const p = contohKelas.penerima[0];
    isi += '\n\n--- Contoh pesan untuk ' + p.nama + ' ---\n' +
           pesanPengingat(p.nama, contohKelas, rencana, linkLhmAman());
  }

  Logger.log(isi);
  tampilkanDialogPengingat('Pratinjau Pengingat Wali Kelas', isi);
  return isi;
}

function rencanaPengingat(sekarang) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetNilai = ss.getSheetByName(SHEET_REKAP_MASTER);
  if (!sheetNilai) {
    throw new Error('Sheet "' + SHEET_REKAP_MASTER + '" tidak ditemukan di Master Rekap.');
  }
  const sheetUser = ss.getSheetByName(SHEET_USER);
  return hitungPengingatWaliKelas(
    sheetNilai.getDataRange().getValues(),
    sheetUser ? sheetUser.getDataRange().getValues() : [],
    sekarang,
    jenjangRapi()
  );
}

/** Bulan dan tahun ajaran yang sedang berjalan pada tanggal itu. */
function bulanBerjalanPengingat(tanggal) {
  const th = tanggal.getFullYear();
  const bln = tanggal.getMonth();
  return {
    bulan: BULAN_KALENDER[bln],
    tahunAjaran: bln >= 6 ? th + '-' + (th + 1) : (th - 1) + '-' + th,
  };
}

/** "2026-2027" dan "2026/2027" dianggap sama. */
function kunciTahunAjaran(v) {
  return teks(v).replace(/\D/g, '');
}

/**
 * Apakah satu sel nilai sudah diisi.
 *
 * Membaca isi sel APA ADANYA, bukan lewat angka(): 0 adalah nilai yang
 * sah dan tidak boleh dianggap kosong. Sel galat (#REF!, #N/A) dianggap
 * kosong -- nilainya memang belum terbaca.
 */
function selTerisi(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === 'number') return isFinite(v);
  const s = String(v).trim();
  return s !== '' && s.charAt(0) !== '#';
}

/**
 * Nomor wali kelas dalam bentuk 62xxx untuk dikirimi Fonnte.
 *
 * Ini salinan kecil dari aturan lib/nomor-wa.js, dan di sini salinan itu
 * tidak berbahaya: nomor yang gagal terbaca muncul terang-terangan di
 * pratinjau dan laporan pengingat, tidak seperti pencocokan nomor orang
 * tua yang gagalnya senyap.
 */
function nomorWaliKelas(sel) {
  const hasil = [];
  nomorDiSel(teksNoWa(sel)).forEach(function (angkaNomor) {
    let n = angkaNomor;
    if (n.indexOf('62') === 0) {
      // sudah berkode negara
    } else if (n.charAt(0) === '0') {
      n = '62' + n.slice(1);
    } else if (n.charAt(0) === '8') {
      // Nol di depan hilang karena selnya terbaca sebagai angka oleh Sheets.
      n = '62' + n;
    } else {
      return;
    }
    if (/^628\d{7,12}$/.test(n) && hasil.indexOf(n) === -1) hasil.push(n);
  });
  return hasil;
}

/** Wali kelas per nama kelas, dari sheet users_access. */
function bacaWaliKelasPengingat(tabelUser, catatan) {
  const hasil = {};
  if (!tabelUser || tabelUser.length < 2) {
    catatan.push('Sheet "' + SHEET_USER + '" tidak ditemukan atau masih kosong.');
    return hasil;
  }

  const judul = tabelUser[0].map(function (h) { return teks(h).toLowerCase(); });
  const kolWa = judul.indexOf('no wa');
  if (kolWa === -1) {
    catatan.push(
      'Kolom "No WA" belum ada di sheet ' + SHEET_USER + '. Tulis judul "No WA" ' +
      'di baris pertama kolom yang kosong (mis. F1), lalu isi nomor wali kelas.'
    );
  }

  for (let i = 1; i < tabelUser.length; i++) {
    const baris = tabelUser[i];
    if (teks(baris[2]).toLowerCase() !== 'wali_kelas') continue;
    const namaKelas = normalKelas(baris[3]);
    if (!namaKelas) continue;

    const nama = teks(baris[1]) || 'Wali Kelas ' + namaKelas;
    if (!hasil[namaKelas]) hasil[namaKelas] = { penerima: [], tanpaNomor: [] };

    const isiSel = kolWa === -1 ? '' : teks(baris[kolWa]);
    const nomor = kolWa === -1 ? [] : nomorWaliKelas(baris[kolWa]);
    if (nomor.length) {
      hasil[namaKelas].penerima.push({ nama: nama, nomor: nomor });
    } else {
      hasil[namaKelas].tanpaNomor.push(
        nama + (isiSel ? ' (No WA "' + isiSel + '" tidak terbaca)' : ' (No WA kosong)')
      );
    }
  }
  return hasil;
}

/**
 * Murni: tabel masuk, rencana keluar. Tidak membaca spreadsheet dan
 * tidak mengirim apa pun, supaya bisa diuji tanpa Google.
 */
function hitungPengingatWaliKelas(tabelNilai, tabelUser, sekarang, jenjang) {
  const waktu = bulanBerjalanPengingat(sekarang);
  const catatan = [];

  const judul = (tabelNilai[0] || []).map(teks);
  const kolTahun = judul.indexOf('Tahun Ajaran');
  const kolKelas = judul.indexOf('Kelas');
  const kolNama = judul.indexOf('Nama Lengkap');
  const kolPanggilan = judul.indexOf('Nama Siswa');
  const kolBulan = judul.indexOf('Bulan');
  if (kolTahun === -1 || kolKelas === -1 || kolNama === -1 || kolBulan === -1) {
    throw new Error(
      'Kolom Tahun Ajaran/Kelas/Nama Lengkap/Bulan tidak ditemukan di header ' +
      SHEET_REKAP_MASTER + '. Header tidak boleh diubah namanya.'
    );
  }

  const kolomDicek = [];
  KOLOM_PENGINGAT.forEach(function (k) {
    if (k.bukanJenjang && k.bukanJenjang.indexOf(jenjang) !== -1) return;
    if (k.hanyaJenjang && k.hanyaJenjang.indexOf(jenjang) === -1) return;
    const i = judul.indexOf(k.judul);
    if (i === -1) {
      catatan.push('Kolom "' + k.judul + '" tidak ada di header ' + SHEET_REKAP_MASTER + ', jadi tidak diperiksa.');
    } else {
      kolomDicek.push({ nama: k.nama, i: i });
    }
  });

  const kunciTahun = kunciTahunAjaran(waktu.tahunAjaran);
  const siswaPerKelas = {};
  const urutanKelas = [];
  for (let r = 1; r < tabelNilai.length; r++) {
    const baris = tabelNilai[r];
    const namaLengkap = teks(baris[kolNama]);
    const namaKelas = normalKelas(baris[kolKelas]);
    if (!namaLengkap || !namaKelas) continue;       // baris cadangan blok bulan
    if (teks(baris[kolBulan]) !== waktu.bulan) continue;
    if (kunciTahunAjaran(baris[kolTahun]) !== kunciTahun) continue;

    if (!siswaPerKelas[namaKelas]) {
      siswaPerKelas[namaKelas] = [];
      urutanKelas.push(namaKelas);
    }
    siswaPerKelas[namaKelas].push({
      nama: (kolPanggilan !== -1 && teks(baris[kolPanggilan])) || namaLengkap,
      baris: baris,
    });
  }

  if (!urutanKelas.length) {
    catatan.push(
      'Tidak ada satu pun baris siswa bulan ' + waktu.bulan + ' tahun ajaran ' +
      waktu.tahunAjaran + ' di ' + SHEET_REKAP_MASTER + '.'
    );
  }

  const wali = bacaWaliKelasPengingat(tabelUser, catatan);

  const kelas = urutanKelas.map(function (namaKelas) {
    const siswa = siswaPerKelas[namaKelas];
    const kurang = [];
    kolomDicek.forEach(function (k) {
      const kosong = siswa
        .filter(function (s) { return !selTerisi(s.baris[k.i]); })
        .map(function (s) { return s.nama; });
      if (kosong.length) kurang.push({ nama: k.nama, kosong: kosong, total: siswa.length });
    });
    const w = wali[namaKelas] || { penerima: [], tanpaNomor: [] };
    return {
      namaKelas: namaKelas,
      jumlahSiswa: siswa.length,
      kurang: kurang,
      penerima: w.penerima,
      tanpaNomor: w.tanpaNomor,
    };
  });

  return { bulan: waktu.bulan, tahunAjaran: waktu.tahunAjaran, kelas: kelas, catatan: catatan };
}

function pesanPengingat(namaWali, k, waktu, linkLhm) {
  const rincian = k.kurang.map(function (x) {
    if (x.kosong.length === x.total) {
      return '• *' + x.nama + '*: belum ada nilai sama sekali';
    }
    return '• *' + x.nama + '*: ' + x.kosong.length + ' dari ' + x.total +
           ' siswa belum — ' + ringkasDaftar(x.kosong);
  });

  return (
    'Assalamu’alaikum Bapak/Ibu ' + namaWali + ' 🙏\n\n' +
    'Pengingat nilai *Kelas ' + k.namaKelas + '* bulan *' + waktu.bulan + '* ' +
    '(T.A. ' + waktu.tahunAjaran + '). Per hari ini yang belum terisi:\n\n' +
    rincian.join('\n') + '\n\n' +
    'Mohon dilengkapi sebelum akhir bulan supaya rapor yang dibaca orang tua ' +
    'ikut lengkap. Kalau bulan ini memang tidak ada penilaian untuk salah ' +
    'satunya, bagian itu boleh diabaikan.' +
    (linkLhm ? '\n\nInput/Edit LHM: ' + linkLhm : '') +
    '\n\n—\n' + NAMA_SEKOLAH + '\n' +
    '_Pesan otomatis, tidak perlu dibalas._'
  );
}

/** Mengirim satu pesan lewat Fonnte. Tidak pernah melempar. */
function kirimWaPengingat(token, target, pesan) {
  pastikanPengaturanSah_();
  let respons;
  try {
    respons = UrlFetchApp.fetch(API_FONNTE, {
      method: 'post',
      headers: { Authorization: token },
      payload: { target: target, message: pesan },
      muteHttpExceptions: true,
    });
  } catch (e) {
    return { ok: false, alasan: e.message };
  }

  const kode = respons.getResponseCode();
  if (kode < 200 || kode >= 300) return { ok: false, alasan: 'HTTP ' + kode };

  // Fonnte menjawab HTTP 200 juga untuk penolakan ("status": false),
  // mis. kuota habis atau perangkat terputus.
  let isi = null;
  try { isi = JSON.parse(respons.getContentText()); } catch (e) { /* bukan JSON */ }
  if (isi && isi.status === false) return { ok: false, alasan: isi.reason || 'ditolak Fonnte' };
  return { ok: true };
}

function laporanPengingat(rencana, sudahDikirim) {
  const baris = [
    'SEKOLAH: ' + NAMA_SEKOLAH,
    'Diperiksa: nilai bulan ' + rencana.bulan + ', tahun ajaran ' + rencana.tahunAjaran,
    '',
  ];

  rencana.kelas.forEach(function (k) {
    if (!k.kurang.length) {
      baris.push('Kelas ' + k.namaKelas + ': lengkap, tidak dikirimi pengingat.');
      return;
    }
    const bagian = k.kurang.map(function (x) {
      return x.nama + ' ' + (x.kosong.length === x.total ? 'kosong semua' : x.kosong.length + '/' + x.total);
    });
    baris.push('Kelas ' + k.namaKelas + ': belum lengkap (' + bagian.join(', ') + ')');
    k.penerima.forEach(function (p) {
      baris.push('   → ' + p.nama + ' ' + p.nomor.join(', ') + ': ' +
                 (sudahDikirim ? p.hasil : 'akan dikirimi'));
    });
    k.tanpaNomor.forEach(function (n) {
      baris.push('   ✗ ' + n + ': tidak bisa dikirimi');
    });
    if (!k.penerima.length && !k.tanpaNomor.length) {
      baris.push('   ✗ Kelas ini tidak punya wali kelas di sheet ' + SHEET_USER + '.');
    }
  });

  if (rencana.catatan.length) {
    baris.push('', 'PERLU DIPERIKSA:');
    rencana.catatan.forEach(function (c) { baris.push('- ' + c); });
  }
  return baris.join('\n');
}

/** Ada yang harus diketahui manusia: masalah data, kelas tanpa penerima, atau kiriman gagal. */
function perluPerhatianPengingat(rencana, sudahDikirim) {
  if (rencana.catatan.length) return true;
  return rencana.kelas.some(function (k) {
    if (!k.kurang.length) return false;
    if (!k.penerima.length) return true;
    return sudahDikirim && k.penerima.some(function (p) {
      return String(p.hasil).indexOf('GAGAL') === 0;
    });
  });
}

function linkLhmAman() {
  try {
    return linkLhmRapi();
  } catch (e) {
    return null;   // Salah ketik LINK_LHM sudah dilaporkan sinkronisasi; pengingat tetap jalan.
  }
}

function tampilkanDialogPengingat(judul, isi) {
  try {
    SpreadsheetApp.getUi().alert(judul, isi, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    // Dipanggil dari pemicu, bukan dari menu -- cukup ke Logger.
  }
}

// ===================================================================
// CATATAN MATERI — pembaca, rekonsiliasi, sinkron, Cek Kesehatan
// ===================================================================
// Seluruh bagian ini TERPISAH dari sinkronkanSemua(): fungsi, menu, dan
// pemicunya sendiri. Kegagalan di sini tidak boleh menggagalkan sinkron
// nilai, dan sebaliknya. Rancangan: docs/RENCANA_CATATAN_MATERI.md 4.3.
//
// Sengaja TIDAK ada di sync-pg.js: B. Indonesia dan Matematika di PG
// berbentuk poin tahapan, bukan nilai per materi.

const SHEET_MATERI = { b_indo: 'B. Indonesia', mtk: 'Matematika', ipa: 'IPA' };
const URUTAN_MAPEL_MATERI = ['b_indo', 'mtk', 'ipa'];
const KOLOM_RATA_MATERI = { b_indo: 'rata_b_indo', mtk: 'rata_mtk', ipa: 'rata_ipa' };

// Kolom siswa mulai F (indeks 4 = E "Materi", jadi siswa mulai indeks 5).
const KOLOM_SISWA_PERTAMA = 5;
// Bila judul penutup ("Jumlah Siswa") tak ditemukan: berhenti di kolom ke-60.
const KOLOM_SISWA_MAKS = 60;
// Sejajar CHECK baris_sheet >= 7 di migrasi 010. Judul "Materi" yang
// terbaca di atas baris 5 berarti susunan sheet-nya bukan yang dikenal;
// lebih baik berhenti bernama daripada mengirim baris yang ditolak database.
const BARIS_DATA_MATERI_PERTAMA = 7;
const MAKS_NAMA_MATERI = 200;
const UKURAN_PAKET_MATERI = 400;
// Apps Script dibatasi 6 menit; berhenti rapi sesudah 4,5 menit.
const BATAS_WAKTU_MATERI_MS = 270000;
const TOLERANSI_REKONSILIASI = 1e-6;
const MAKS_CONTOH_MATERI = 20;

/** Jam dinding dalam ms. Fungsi tersendiri supaya batas waktu bisa diuji. */
function sekarangMs() {
  return new Date().getTime();
}

/** Indeks kolom (0 = A) -> huruf kolom sheet (0 -> A, 31 -> AF). */
function hurufKolomMateri(indeks) {
  let n = indeks + 1;
  let huruf = '';
  while (n > 0) {
    const sisa = (n - 1) % 26;
    huruf = String.fromCharCode(65 + sisa) + huruf;
    n = Math.floor((n - 1) / 26);
  }
  return huruf;
}

/** Sel kosong: null, undefined, atau teks yang hanya spasi. */
function selKosongMateri(v) {
  return v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
}

/**
 * Sel NIS -> NIS baku, atau '' bila isinya bukan angka.
 *
 * Yang "bukan angka" justru penting: itulah cara pembaca mengenali judul
 * penutup ("Jumlah Siswa") di baris NIS yang sama, tanpa rentang kolom tetap.
 */
function nisDariSelMateri(v) {
  if (typeof v === 'number') return isFinite(v) ? normalNis(v) : '';
  if (typeof v === 'string' && /^\d+(\.0+)?$/.test(v.trim())) return normalNis(v);
  return '';
}

/** Memotong nama materi tanpa membelah pasangan pengganti (emoji). */
function potongNamaMateri(t) {
  if (t.length <= MAKS_NAMA_MATERI) return t;
  let p = t.slice(0, MAKS_NAMA_MATERI);
  const akhir = p.charCodeAt(p.length - 1);
  if (akhir >= 0xD800 && akhir <= 0xDBFF) p = p.slice(0, -1);
  return p;
}

/**
 * Satu sel nilai -> { nilai, status, teks }. KETAT, selaras dengan rata-rata
 * di sheet: rumus AVERAGE mengabaikan teks, jadi teks yang mirip angka
 * ("90'", "94,5") juga HARUS tak terbaca di sini. Rekonsiliasi hanya
 * konsisten bila pembaca ikut mengabaikannya.
 *
 * Sel kosong tidak dibahas di sini (lihat "mayoritas terisi" di pembaca).
 */
function klasifikasiSelMateri(v) {
  if (typeof v === 'number') {
    if (!isFinite(v)) return { nilai: null, status: 'tak_terbaca', teks: String(v) };
    if (v < 0 || v > 100) return { nilai: null, status: 'di_luar_rentang', teks: String(v) };
    return { nilai: v, status: null, teks: '' };
  }
  const t = teks(v);
  const k = t.toLowerCase();
  if (k === 'i' || k === 'izin') return { nilai: null, status: 'izin', teks: t };
  if (k === 's' || k === 'sakit') return { nilai: null, status: 'sakit', teks: t };
  return { nilai: null, status: 'tak_terbaca', teks: t };
}

/**
 * FUNGSI MURNI: tabel 2 dimensi satu sheet mapel -> baris nilai materi.
 *
 *   tabel      hasil getValues() sheet B. Indonesia / Matematika / IPA
 *   mapel      'b_indo' | 'mtk' | 'ipa'
 *   namaKelas  hanya untuk pesan galat dan laporan
 *
 * Tanpa SpreadsheetApp, tanpa jaringan: bisa dijalankan pada data nyata
 * yang diubah menjadi array. NIS di keluaran adalah NIS LOKAL; awalan
 * sekolah ditambahkan pembungkus saat mengirim.
 *
 * Kolom siswa dicari dari HEADER (baris NIS) sampai judul penutup, bukan
 * rentang tetap: letak "Jumlah Siswa" berpindah (AF, AG, ...) pada kelas
 * yang dilebarkan.
 */
function bacaMateriDariTabel(tabel, mapel, namaKelas) {
  const asal = 'kelas ' + namaKelas + ', sheet ' + (SHEET_MATERI[mapel] || mapel);
  if (!tabel || !tabel.length) {
    throw new Error('Sheet kosong (' + asal + ').');
  }

  // 1. Baris judul: kolom E bertuliskan "Materi" dalam 10 baris awal.
  let judul = -1;
  for (let i = 0; i < tabel.length && i < 10; i++) {
    if (teks((tabel[i] || [])[4]).toLowerCase() === 'materi') { judul = i; break; }
  }
  if (judul === -1) {
    throw new Error(
      'Judul kolom "Materi" (kolom E) tidak ditemukan dalam 10 baris awal (' + asal +
      '). Susunan sheet berubah? Pembaca berhenti di sini supaya tidak ' +
      'menghasilkan data kosong tanpa kabar.'
    );
  }
  if (judul + 3 < BARIS_DATA_MATERI_PERTAMA) {
    throw new Error(
      'Judul "Materi" ada di baris ' + (judul + 1) + ' (' + asal + '); susunan yang ' +
      'dikenal menaruhnya di baris 5 (data mulai baris 7). Pembaca berhenti.'
    );
  }

  const barisNis = tabel[judul] || [];
  const barisNama = tabel[judul + 1] || [];
  const laporan = {
    kolomTanpaNis: [], nisKembar: [], tanpaBulan: [], bulanTakDikenal: [],
    tanpaNama: [], takTerbaca: [], diLuarRentang: [],
    kolomSiswa: [], judulPenutup: null, jumlahKolom: 0,
  };

  // 2. Kolom siswa.
  const lebar = Math.min(KOLOM_SISWA_MAKS, Math.max(barisNis.length, barisNama.length));
  const kolom = [];
  for (let c = KOLOM_SISWA_PERTAMA; c < lebar; c++) {
    const selNis = barisNis[c];
    const nis = nisDariSelMateri(selNis);
    if (!selKosongMateri(selNis) && nis === '') {
      laporan.judulPenutup = { kolom: hurufKolomMateri(c), teks: teks(selNis) };
      break;
    }
    const nama = teks(barisNama[c]);
    if (nis === '' && nama === '') continue;   // kolom cadangan kosong
    kolom.push({ indeks: c, huruf: hurufKolomMateri(c), nis: nis, nama: nama, pakai: false });
  }

  const pertama = {};
  kolom.forEach(function (k) {
    if (k.nis === '') return;                  // nama tanpa NIS: ditangani di bawah
    if (pertama[k.nis]) {
      // Rumus sheet memakai kolom pertama; pembaca mengikutinya.
      laporan.nisKembar.push({ nis: k.nis, kolom: k.huruf, kolomPertama: pertama[k.nis] });
      return;
    }
    pertama[k.nis] = k.huruf;
    k.pakai = true;
    laporan.kolomSiswa.push({ nis: k.nis, kolom: k.huruf });
  });
  laporan.jumlahKolom = kolom.length;

  const hitungAngka = function (baris, k) {
    const v = baris[k.indeks];
    return typeof v === 'number' && isFinite(v);
  };

  // 3. Baris data.
  const hasil = [];
  const kolomTanpaNis = kolom.filter(function (k) { return k.nis === ''; });
  const jumlahNilaiTanpaNis = {};
  kolomTanpaNis.forEach(function (k) { jumlahNilaiTanpaNis[k.huruf] = 0; });

  for (let i = judul + 2; i < tabel.length; i++) {
    const baris = tabel[i] || [];
    const barisSheet = i + 1;

    let terisi = 0;
    let jumlahAngka = 0;
    kolom.forEach(function (k) {
      if (!selKosongMateri(baris[k.indeks])) terisi++;
      if (hitungAngka(baris, k)) jumlahAngka++;
    });
    kolomTanpaNis.forEach(function (k) {
      if (hitungAngka(baris, k)) jumlahNilaiTanpaNis[k.huruf]++;
    });

    const nama = teks(baris[4]);
    const namaMateri = nama ? potongNamaMateri(nama) : null;
    const bulan = teks(baris[1]);

    // Bulan kosong: TIDAK disimpan (bulannya tidak boleh ditebak). Yang
    // dilaporkan hanya baris yang memuat sel siswa terisi, karena hanya
    // itu yang nilainya "terbuang". Baris yang cuma bernama (daftar rencana
    // materi) tidak melaporkan apa pun. Sel nyasar tunggal (satu isian di
    // baris tanpa nama) ditandai terpisah.
    if (!bulan) {
      if (terisi > 0) {
        laporan.tanpaBulan.push({
          baris: barisSheet, nama: namaMateri, jumlahNilai: jumlahAngka,
          nyasar: !nama && terisi === 1,
        });
      }
      continue;
    }

    const urutan = BULAN_AJARAN.indexOf(bulan) + 1;
    if (urutan === 0) {
      laporan.bulanTakDikenal.push({ baris: barisSheet, bulan: bulan });
      continue;
    }

    const tgl = baris[0];
    const tanggal = (typeof tgl === 'number' && isFinite(tgl) && tgl === Math.floor(tgl) && tgl >= 1 && tgl <= 31)
      ? tgl
      : (typeof tgl === 'string' && /^\d{1,2}$/.test(tgl.trim()) && Number(tgl) >= 1 && Number(tgl) <= 31 ? Number(tgl) : null);

    // Sel kosong menjadi 'kosong' HANYA pada baris yang separuh kolom
    // siswanya terisi: itulah penilaian yang benar-benar diadakan. Di
    // luar itu, sel kosong adalah baris cadangan atau materi yang belum
    // dinilai sama sekali, dan tidak perlu satu baris database pun.
    const mayoritas = terisi > 0 && terisi * 2 >= kolom.length;

    let adaNilai = false;
    kolom.forEach(function (k) {
      if (!k.pakai) return;
      const sel = baris[k.indeks];
      let nilai = null;
      let status = null;
      if (selKosongMateri(sel)) {
        if (!mayoritas) return;
        status = 'kosong';
      } else {
        const kls = klasifikasiSelMateri(sel);
        nilai = kls.nilai;
        status = kls.status;
        if (status === 'tak_terbaca') {
          laporan.takTerbaca.push({ baris: barisSheet, kolom: k.huruf, nis: k.nis, teks: kls.teks });
        } else if (status === 'di_luar_rentang') {
          laporan.diLuarRentang.push({ baris: barisSheet, kolom: k.huruf, nis: k.nis, nilai: kls.teks });
        }
      }
      if (nilai !== null) adaNilai = true;
      hasil.push({
        nis: k.nis, mapel: mapel, baris_sheet: barisSheet,
        bulan: bulan, urutan_bulan: urutan, tanggal: tanggal,
        nama_materi: namaMateri, nilai: nilai, status: status,
      });
    });

    // Baris bernilai tetapi tanpa nama TETAP disimpan (rata-rata sheet
    // menghitungnya); guru perlu tahu supaya melengkapi namanya.
    if (adaNilai && !namaMateri) {
      laporan.tanpaNama.push({ baris: barisSheet, bulan: bulan, jumlahNilai: jumlahAngka });
    }
  }

  // Kolom bernama tetapi tanpa NIS: datanya tidak disimpan, namun TIDAK
  // boleh hilang diam-diam -- sinkron utama pun melewati siswa tanpa NIS,
  // sementara rumus sheet tetap menghitung rata-ratanya lewat nama.
  kolomTanpaNis.forEach(function (k) {
    laporan.kolomTanpaNis.push({ kolom: k.huruf, nama: k.nama, jumlahNilai: jumlahNilaiTanpaNis[k.huruf] });
  });

  return { baris: hasil, laporan: laporan };
}

/**
 * FUNGSI MURNI: rekonsiliasi rata-rata bulanan Master Rekap dengan rata-rata
 * yang dihitung ulang dari baris materi, per (NIS, bulan, mapel).
 *
 *   barisMateri  keluaran bacaMateriDariTabel (gabungan tiga mapel, satu kelas)
 *   nilaiMaster  baris bacaMasterRekap().nilai untuk kelas yang sama
 *
 * Hanya MELAPOR. Tidak memperbaiki nilai_bulanan dan tidak mengubah angka
 * yang tampil. Golongan:
 *   cocok                            selisih < TOLERANSI_REKONSILIASI
 *   master_kosong_padahal_ada_nilai  rumus rusak atau salah cocok nama
 *   master_tanpa_nis                 Master terisi tetapi barisnya tanpa NIS
 *   nilai_hilang                     Master terisi, data materi tidak ada
 *   selisih                          dua-duanya ada tetapi berbeda
 * Sel yang kosong di kedua sisi tidak dihitung.
 */
function rekonsiliasiMateri(barisMateri, nilaiMaster) {
  const rata = {};
  (barisMateri || []).forEach(function (b) {
    if (b.nilai === null || b.nilai === undefined) return;
    const k = b.nis + '|' + b.bulan + '|' + b.mapel;
    if (!rata[k]) rata[k] = { total: 0, jumlah: 0 };
    rata[k].total += b.nilai;
    rata[k].jumlah++;
  });

  const hasil = {
    cocok: 0,
    master_kosong_padahal_ada_nilai: [],
    master_tanpa_nis: [],
    nilai_hilang: [],
    selisih: [],
  };

  (nilaiMaster || []).forEach(function (m) {
    URUTAN_MAPEL_MATERI.forEach(function (mapel) {
      const nilaiM = m[KOLOM_RATA_MATERI[mapel]];
      const adaM = nilaiM !== null && nilaiM !== undefined;
      const contoh = function (materi) {
        return {
          kelas: m.nama_kelas, bulan: m.bulan, mapel: mapel,
          nis: m.nis || '', nama: m.nama_lengkap || '',
          master: adaM ? nilaiM : null, materi: materi,
        };
      };

      if (!m.nis) {
        if (adaM) hasil.master_tanpa_nis.push(contoh(null));
        return;
      }
      const r = rata[m.nis + '|' + m.bulan + '|' + mapel];
      const dariMateri = r ? r.total / r.jumlah : null;

      if (adaM && dariMateri !== null) {
        if (Math.abs(nilaiM - dariMateri) < TOLERANSI_REKONSILIASI) hasil.cocok++;
        else hasil.selisih.push(contoh(dariMateri));
      } else if (adaM) {
        hasil.nilai_hilang.push(contoh(null));
      } else if (dariMateri !== null) {
        hasil.master_kosong_padahal_ada_nilai.push(contoh(dariMateri));
      }
    });
  });
  return hasil;
}

/**
 * Membuka file satu kelas dan membaca tiga sheet mapelnya, SATU
 * getDataRange().getValues() per sheet. Satu sheet gagal = seluruh kelas
 * gagal: kelas yang terbaca separuh lalu disapu akan menghapus mapel yang
 * tidak terbaca.
 */
function bacaMateriKelas(namaKelas, idFile) {
  let ss;
  try {
    ss = SpreadsheetApp.openById(idFile);
  } catch (e) {
    throw new Error(
      'Kelas ' + namaKelas + ': file tidak bisa dibuka (' + e.message + '). ' +
      'Periksa ID di FILE_KELAS dan izin akses akun pemilik skrip.'
    );
  }

  const gabungan = { baris: [], laporan: {} };
  URUTAN_MAPEL_MATERI.forEach(function (mapel) {
    const sheet = ss.getSheetByName(SHEET_MATERI[mapel]);
    if (!sheet) {
      throw new Error('Kelas ' + namaKelas + ': sheet "' + SHEET_MATERI[mapel] + '" tidak ditemukan.');
    }
    const r = bacaMateriDariTabel(sheet.getDataRange().getValues(), mapel, namaKelas);
    r.baris.forEach(function (b) { gabungan.baris.push(b); });
    gabungan.laporan[mapel] = r.laporan;
  });
  return gabungan;
}

/** Kelas di Master Rekap (nama baku) -> info kelasnya; galat bila ambigu/hilang. */
function cariKelasMaster(isi, namaKelas) {
  const cocok = Object.keys(isi.kelasMap)
    .map(function (k) { return isi.kelasMap[k]; })
    .filter(function (k) { return k.namaKelas === namaKelas; });
  if (!cocok.length) {
    throw new Error(
      'Kelas ' + namaKelas + ' ada di FILE_KELAS tetapi tidak ada di Master Rekap. ' +
      'Kunci FILE_KELAS harus sama persis dengan kolom "Kelas" di Master Rekap.'
    );
  }
  if (cocok.length > 1) {
    throw new Error(
      'Kelas ' + namaKelas + ' muncul di lebih dari satu tahun ajaran di Master Rekap; ' +
      'jalur materi belum bisa memilih salah satunya.'
    );
  }
  return cocok[0];
}

/**
 * kelas.id tiap kelas Master. Mengulang kirim('kelas') milik
 * sinkronkanDariMaster (idempoten: nilai yang sama persis) alih-alih
 * membuat jalur baca baru -- dan alih-alih mengubah sinkronkanDariMaster.
 */
function petaKelasIdMateri(isi, sekolahId) {
  const daftar = Object.keys(isi.kelasMap).map(function (k) { return isi.kelasMap[k]; });
  const tersimpan = kirim('kelas', daftar.map(function (k) {
    return {
      sekolah_id: sekolahId,
      tahun_ajaran: k.tahunAjaran,
      nama_kelas: k.namaKelas,
      wali_kelas: k.waliKelas,
      target_akademik: k.targetAkademik !== null ? k.targetAkademik : 90,
      updated_at: new Date().toISOString(),
    };
  }), 'sekolah_id,tahun_ajaran,nama_kelas', true);

  const peta = {};
  tersimpan.forEach(function (row) { peta[row.tahun_ajaran + '|' + row.nama_kelas] = row.id; });
  return peta;
}

/** Aksi sapu: hapus baris kelas yang tidak tersentuh sinkron ini. */
function kirimSapuMateri(kelasId, sebelumIso, jumlahBaru, paksa) {
  pastikanPengaturanSah_();
  const respons = UrlFetchApp.fetch(APP_URL + '/api/sync', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-sync-secret': SYNC_SECRET },
    payload: JSON.stringify({
      aksi: 'sapu_materi', kelas_id: kelasId, sebelum: sebelumIso,
      jumlah_baru: jumlahBaru, paksa: paksa ? true : undefined,
    }),
    muteHttpExceptions: true,
  });
  const kode = respons.getResponseCode();
  if (kode < 200 || kode >= 300) {
    throw new Error('Sapu materi ditolak (HTTP ' + kode + '): ' + respons.getContentText().slice(0, 300));
  }
  return JSON.parse(respons.getContentText());
}

/** Membaca, menyaring, mengirim, lalu menyapu SATU kelas. Melempar bila gagal. */
function prosesMateriKelas(namaKelas, idFile, konteks) {
  const infoKelas = cariKelasMaster(konteks.isi, namaKelas);
  const kelasId = konteks.kelasIdMap[infoKelas.tahunAjaran + '|' + namaKelas];
  if (!kelasId) throw new Error('Kelas ' + namaKelas + ': id kelas dari database tidak ditemukan.');

  const bacaan = bacaMateriKelas(namaKelas, idFile);

  // Disaring seperti nilai_bulanan: NIS di luar roster Master akan
  // menimbulkan galat FK yang menggagalkan SELURUH paket.
  const nisDilewati = {};
  const kirimBaris = [];
  const waktu = konteks.mulaiIso;
  bacaan.baris.forEach(function (b) {
    if (!konteks.nisValid[b.nis]) { nisDilewati[b.nis] = true; return; }
    kirimBaris.push({
      nis: nisGlobal(b.nis), kelas_id: kelasId, mapel: b.mapel,
      baris_sheet: b.baris_sheet, bulan: b.bulan, urutan_bulan: b.urutan_bulan,
      tanggal: b.tanggal, nama_materi: b.nama_materi, nilai: b.nilai, status: b.status,
      disinkron_pada: waktu,
    });
  });

  for (let i = 0; i < kirimBaris.length; i += UKURAN_PAKET_MATERI) {
    kirim('nilai_materi', kirimBaris.slice(i, i + UKURAN_PAKET_MATERI), 'kelas_id,nis,mapel,baris_sheet');
  }

  // Sapu HANYA sesudah seluruh paket kelas ini berhasil (di atas melempar
  // bila satu paket gagal). Nol baris tanpa `paksa` tidak menyapu: server
  // menolaknya, jadi tidak perlu dicoba.
  let dihapus = 0;
  let sapuDilewati = false;
  if (kirimBaris.length === 0 && !konteks.paksa) {
    sapuDilewati = true;
  } else {
    dihapus = Number(kirimSapuMateri(kelasId, waktu, kirimBaris.length, konteks.paksa).dihapus) || 0;
  }

  return {
    terkirim: kirimBaris.length,
    siswa: bacaan.laporan.b_indo.kolomSiswa.length,
    dihapus: dihapus,
    sapuDilewati: sapuDilewati,
    nisDilewati: Object.keys(nisDilewati),
  };
}

/** Pemicu harian (jalan SESUDAH jendela sinkronkanSemua) dan menu manual. */
function sinkronkanMateri() {
  return jalankanSinkronMateri(false);
}

/** Menu manual saja: menyapu walau barisnya turun jauh (atau nol). */
function sinkronkanMateriPaksa() {
  return jalankanSinkronMateri(true);
}

function jalankanSinkronMateri(paksa) {
  if (!AKTIFKAN_MATERI) {
    throw new Error(
      'Sinkron materi belum diaktifkan: AKTIFKAN_MATERI masih false di bagian ' +
      'konfigurasi skrip. Tidak ada yang dibaca atau dikirim.'
    );
  }
  const kelasFile = Object.keys(FILE_KELAS).filter(function (k) { return teks(FILE_KELAS[k]) !== ''; });
  if (!kelasFile.length) {
    throw new Error('FILE_KELAS kosong: isi ID file kelas di bagian konfigurasi skrip.');
  }

  const mulaiMs = sekarangMs();
  const mulaiIso = new Date().toISOString();
  const catatan = [];
  let gagal = 0;
  const belum = [];

  let konteks = null;
  try {
    const isi = bacaMasterRekap();
    const nisValid = {};
    isi.roster.forEach(function (s) { if (s.nis) nisValid[s.nis] = true; });
    konteks = {
      isi: isi, nisValid: nisValid, mulaiIso: mulaiIso, paksa: !!paksa,
      kelasIdMap: petaKelasIdMateri(isi, pastikanSekolah()),
    };
  } catch (e) {
    catatan.push('[GAGAL] Persiapan: ' + e.message);
    gagal++;
  }

  if (konteks) {
    kelasFile.forEach(function (namaKelas) {
      if (sekarangMs() - mulaiMs > BATAS_WAKTU_MATERI_MS) { belum.push(namaKelas); return; }
      try {
        const h = prosesMateriKelas(namaKelas, FILE_KELAS[namaKelas], konteks);
        catatan.push(
          '[OK]   Materi kelas ' + namaKelas + ': ' + h.siswa + ' siswa, ' + h.terkirim +
          ' baris' + (h.dihapus ? ', ' + h.dihapus + ' baris lama disapu' : '') +
          (h.sapuDilewati ? ' (tidak ada baris: sapu dilewati)' : '') + '.'
        );
        if (h.nisDilewati.length) {
          catatan.push('       (' + h.nisDilewati.length + ' NIS di luar roster Master dilewati: ' +
                       ringkasDaftar(h.nisDilewati) + '.)');
        }
      } catch (e) {
        catatan.push('[GAGAL] Materi kelas ' + namaKelas + ': ' + e.message);
        gagal++;
      }
    });
  }

  if (belum.length) {
    catatan.push('[GAGAL] Batas waktu: belum diproses ' + belum.join(', ') + '. Jalankan lagi.');
    gagal++;
  }

  const durasi = Math.round((sekarangMs() - mulaiMs) / 1000);
  const ringkasan =
    identitasSekolah() + '\n\n' + catatan.join('\n') + '\n\nSelesai dalam ' + durasi + ' detik.';
  Logger.log(ringkasan);
  tampilkanRingkasan(ringkasan);

  // Seperti sinkronkanSemua: tanpa lemparan, pemicu dianggap sukses dan
  // tidak ada surel pemberitahuan.
  if (gagal) throw new Error(ringkasan);
  return ringkasan;
}

/**
 * Menyusun satu temuan: judul + total (rincian per kelas dan mapel) +
 * paling banyak MAKS_CONTOH_MATERI contoh.
 *   item: { kelas, mapel, teks }
 */
function temuanDaftarMateri(judul, item) {
  const rincian = {};
  item.forEach(function (x) {
    const k = 'kelas ' + x.kelas + (x.mapel ? ' ' + SHEET_MATERI[x.mapel] : '');
    rincian[k] = (rincian[k] || 0) + 1;
  });
  const baris = [judul + ': ' + item.length + ' (' +
    Object.keys(rincian).map(function (k) { return k + ' ' + rincian[k]; }).join('; ') + ')'];
  item.slice(0, MAKS_CONTOH_MATERI).forEach(function (x) { baris.push('   - ' + x.teks); });
  if (item.length > MAKS_CONTOH_MATERI) {
    baris.push('   ... dan ' + (item.length - MAKS_CONTOH_MATERI) + ' lainnya');
  }
  return baris.join('\n');
}

/**
 * FUNGSI MURNI: temuan Cek Kesehatan Materi dari hasil bacaan.
 *
 *   isi     bacaMasterRekap()
 *   bacaan  { '<kelas>': { galat: pesan | null, hasil: bacaMateriKelas(...) } }
 *
 * Mengembalikan { info: [...], temuan: [...] }. `info` (jumlah baris,
 * rekonsiliasi cocok) bukan masalah; `temuan` adalah hal yang perlu diperiksa.
 */
function temuanMateri(isi, bacaan, kelasFile) {
  const info = [];
  const temuan = [];
  const jenis = {};
  const catat = function (kunciJenis, judul, kelas, mapel, uraian) {
    if (!jenis[kunciJenis]) jenis[kunciJenis] = { judul: judul, item: [] };
    jenis[kunciJenis].item.push({ kelas: kelas, mapel: mapel, teks: uraian });
  };
  const urutan = [];
  const jenisBaru = function (k) { if (urutan.indexOf(k) === -1) urutan.push(k); };

  const kelasMaster = unik(Object.keys(isi.kelasMap).map(function (k) { return isi.kelasMap[k].namaKelas; }));
  const kelasBerkas = Object.keys(kelasFile || {}).filter(function (k) { return teks(kelasFile[k]) !== ''; });

  // Kelas tanpa file, dan file tanpa kelas.
  const tanpaFile = kelasMaster.filter(function (k) { return kelasBerkas.indexOf(k) === -1; });
  if (tanpaFile.length) {
    temuan.push('Kelas di Master Rekap tanpa file di FILE_KELAS: ' + tanpaFile.join(', ') + '.');
  }
  const tanpaMaster = kelasBerkas.filter(function (k) { return kelasMaster.indexOf(k) === -1; });
  if (tanpaMaster.length) {
    temuan.push('Kunci FILE_KELAS yang tidak ada di Master Rekap (harus sama persis): ' + tanpaMaster.join(', ') + '.');
  }

  const rekonTotal = {
    cocok: 0, master_kosong_padahal_ada_nilai: 0, master_tanpa_nis: 0, nilai_hilang: 0, selisih: 0,
  };

  kelasBerkas.forEach(function (kelas) {
    const b = bacaan[kelas];
    if (!b) return;
    if (b.galat) {
      catat('galat', 'Kelas yang gagal dibaca', kelas, null, 'kelas ' + kelas + ': ' + b.galat);
      jenisBaru('galat');
      return;
    }
    const hasil = b.hasil;
    const rosterKelas = {};
    isi.nilai.forEach(function (n) {
      if (n.nama_kelas === kelas && n.nis) rosterKelas[n.nis] = n.nama_lengkap;
    });
    const nisRoster = {};
    isi.roster.forEach(function (s) { if (s.nis) nisRoster[s.nis] = true; });

    const barisPerMapel = {};
    hasil.baris.forEach(function (x) { barisPerMapel[x.mapel] = (barisPerMapel[x.mapel] || 0) + 1; });
    info.push(
      'Kelas ' + kelas + ': ' + hasil.laporan.b_indo.kolomSiswa.length + ' siswa terbaca, ' +
      hasil.baris.length + ' baris materi (' + URUTAN_MAPEL_MATERI.map(function (m) {
        return SHEET_MATERI[m] + ' ' + (barisPerMapel[m] || 0);
      }).join(', ') + ').'
    );

    URUTAN_MAPEL_MATERI.forEach(function (mapel) {
      const l = hasil.laporan[mapel];
      const lab = SHEET_MATERI[mapel];

      l.tanpaNama.forEach(function (x) {
        catat('tanpaNama', 'Baris bernilai tetapi nama materi kosong', kelas, mapel,
          'kelas ' + kelas + ', ' + lab + ', baris ' + x.baris + ' (' + x.bulan + '), ' + x.jumlahNilai + ' nilai');
        jenisBaru('tanpaNama');
      });
      l.tanpaBulan.filter(function (x) { return !x.nyasar; }).forEach(function (x) {
        catat('tanpaBulan', 'Baris berisi tetapi kolom Bulan kosong (TIDAK masuk rata-rata bulan mana pun)', kelas, mapel,
          'kelas ' + kelas + ', ' + lab + ', baris ' + x.baris + (x.nama ? ' "' + x.nama + '"' : '') + ', ' + x.jumlahNilai + ' nilai');
        jenisBaru('tanpaBulan');
      });
      l.tanpaBulan.filter(function (x) { return x.nyasar; }).forEach(function (x) {
        catat('nyasar', 'Sel nyasar (satu isian di baris tanpa bulan dan tanpa nama)', kelas, mapel,
          'kelas ' + kelas + ', ' + lab + ', baris ' + x.baris);
        jenisBaru('nyasar');
      });
      l.takTerbaca.forEach(function (x) {
        catat('takTerbaca', 'Teks di sel nilai (diabaikan rata-rata sheet; ketik ulang sebagai angka)', kelas, mapel,
          'kelas ' + kelas + ', ' + lab + ', sel ' + x.kolom + x.baris + ': "' + x.teks + '"');
        jenisBaru('takTerbaca');
      });
      l.diLuarRentang.forEach(function (x) {
        catat('diLuarRentang', 'Nilai di luar 0-100 (tidak disimpan sebagai nilai)', kelas, mapel,
          'kelas ' + kelas + ', ' + lab + ', sel ' + x.kolom + x.baris + ' = ' + x.nilai);
        jenisBaru('diLuarRentang');
      });
      l.bulanTakDikenal.forEach(function (x) {
        catat('bulanTakDikenal', 'Bulan yang tidak dikenal (harus persis nama bulan tahun ajaran)', kelas, mapel,
          'kelas ' + kelas + ', ' + lab + ', baris ' + x.baris + ': "' + x.bulan + '"');
        jenisBaru('bulanTakDikenal');
      });
      l.nisKembar.forEach(function (x) {
        catat('nisKembar', 'NIS kembar di baris NIS (kolom pertama dipakai, sisanya diabaikan)', kelas, mapel,
          'kelas ' + kelas + ', ' + lab + ', NIS ' + x.nis + ' di kolom ' + x.kolomPertama + ' dan ' + x.kolom);
        jenisBaru('nisKembar');
      });
      l.kolomTanpaNis.forEach(function (x) {
        catat('kolomTanpaNis', 'Kolom bernama tetapi NIS kosong (datanya TIDAK disimpan)', kelas, mapel,
          'kelas ' + kelas + ', ' + lab + ', kolom ' + x.kolom + ' "' + x.nama + '", ' + x.jumlahNilai + ' nilai angka');
        jenisBaru('kolomTanpaNis');
      });
      if (l.judulPenutup) {
        if (!/jumlah/i.test(l.judulPenutup.teks)) {
          catat('judulAneh', 'Pembaca berhenti di judul yang bukan "Jumlah Siswa" (NIS bertulisan huruf?)', kelas, mapel,
            'kelas ' + kelas + ', ' + lab + ', kolom ' + l.judulPenutup.kolom + ': "' + l.judulPenutup.teks + '"');
          jenisBaru('judulAneh');
        }
      } else {
        catat('tanpaJudul', 'Judul penutup ("Jumlah Siswa") tidak ditemukan; pembaca berhenti di kolom ke-' + KOLOM_SISWA_MAKS, kelas, mapel,
          'kelas ' + kelas + ', ' + lab);
        jenisBaru('tanpaJudul');
      }

      // Siswa Master tanpa kolom, dan kolom yang NIS-nya tidak ada di roster.
      const nisKolom = {};
      l.kolomSiswa.forEach(function (x) { nisKolom[x.nis] = true; });
      Object.keys(rosterKelas).forEach(function (nis) {
        if (!nisKolom[nis]) {
          catat('tanpaKolom', 'Siswa di Master Rekap tanpa kolom di sheet mapel', kelas, mapel,
            'kelas ' + kelas + ', ' + lab + ', NIS ' + nis + ' (' + rosterKelas[nis] + ')');
          jenisBaru('tanpaKolom');
        }
      });
      l.kolomSiswa.forEach(function (x) {
        if (!nisRoster[x.nis]) {
          catat('diLuarRoster', 'Kolom dengan NIS yang tidak ada di roster Master (dilewati saat sinkron)', kelas, mapel,
            'kelas ' + kelas + ', ' + lab + ', kolom ' + x.kolom + ', NIS ' + x.nis);
          jenisBaru('diLuarRoster');
        }
      });
    });

    // Rekonsiliasi dengan Master Rekap.
    const rekon = rekonsiliasiMateri(hasil.baris, isi.nilai.filter(function (n) { return n.nama_kelas === kelas; }));
    rekonTotal.cocok += rekon.cocok;
    ['master_kosong_padahal_ada_nilai', 'master_tanpa_nis', 'nilai_hilang', 'selisih'].forEach(function (g) {
      rekonTotal[g] += rekon[g].length;
      rekon[g].forEach(function (x) {
        catat('rekon_' + g, 'Rekonsiliasi: ' + g, kelas, x.mapel,
          'kelas ' + kelas + ', ' + x.bulan + ', ' + SHEET_MATERI[x.mapel] + ', ' +
          (x.nis ? 'NIS ' + x.nis : 'tanpa NIS') + (x.nama ? ' (' + x.nama + ')' : '') +
          ': Master ' + (x.master === null ? 'kosong' : x.master) +
          ', dari materi ' + (x.materi === null ? 'tidak ada' : x.materi));
        jenisBaru('rekon_' + g);
      });
    });
  });

  info.push(
    'Rekonsiliasi rata-rata bulanan vs Master: cocok ' + rekonTotal.cocok +
    '; master_kosong_padahal_ada_nilai ' + rekonTotal.master_kosong_padahal_ada_nilai +
    '; master_tanpa_nis ' + rekonTotal.master_tanpa_nis +
    '; nilai_hilang ' + rekonTotal.nilai_hilang + '; selisih ' + rekonTotal.selisih + '.'
  );

  urutan.forEach(function (k) {
    temuan.push(temuanDaftarMateri(jenis[k].judul, jenis[k].item));
  });
  return { info: info, temuan: temuan };
}

/**
 * Cek Kesehatan Materi (menu). Hanya MEMBACA: membuka file kelas dan
 * Master, tanpa satu pun permintaan ke /api/sync. Boleh dijalankan sebelum
 * AKTIFKAN_MATERI dinyalakan -- itulah gunanya: melihat temuan lebih dulu.
 */
function cekKesehatanMateri() {
  const kelasFile = Object.keys(FILE_KELAS).filter(function (k) { return teks(FILE_KELAS[k]) !== ''; });
  if (!kelasFile.length) {
    const kosong = identitasSekolah() + '\n\nFILE_KELAS kosong: isi ID file kelas di bagian konfigurasi skrip.';
    Logger.log(kosong);
    try {
      SpreadsheetApp.getUi().alert('Cek Kesehatan Materi', kosong, SpreadsheetApp.getUi().ButtonSet.OK);
    } catch (e) {
      // Dipanggil dari pemicu, bukan dari menu.
    }
    return kosong;
  }

  let isi;
  let laporan;
  try {
    isi = bacaMasterRekap();
    const bacaan = {};
    kelasFile.forEach(function (k) {
      try {
        bacaan[k] = { galat: null, hasil: bacaMateriKelas(k, FILE_KELAS[k]) };
      } catch (e) {
        bacaan[k] = { galat: e.message, hasil: null };
      }
    });
    const t = temuanMateri(isi, bacaan, FILE_KELAS);
    laporan =
      (t.info.length ? 'Ringkasan:\n' + t.info.join('\n') + '\n\n' : '') +
      (t.temuan.length
        ? 'Ditemukan ' + t.temuan.length + ' hal yang perlu diperiksa:\n\n' + t.temuan.join('\n')
        : 'Tidak ada masalah terdeteksi.');
  } catch (e) {
    laporan = 'Gagal membaca: ' + e.message;
  }

  laporan = identitasSekolah() + '\n\n' + laporan;
  Logger.log(laporan);
  try {
    SpreadsheetApp.getUi().alert('Cek Kesehatan Materi', laporan, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    // Dipanggil dari pemicu, bukan dari menu.
  }
  return laporan;
}

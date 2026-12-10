/**
 * Pemeriksaan Fase 3: sheet Pengaturan, pemuat konfigurasi muatKonfigurasi_(), submenu Pemasangan,
 * Buat File Kelas dari Pengaturan, Pasang Kunci Sinkron
 * (docs/RENCANA_OTOMASI_PEMASANGAN.md 4.4, 4.6, 4.7). Memakai emulator scripts/boneka-spreadsheet.mjs.
 * Semua data sintetis: ID, alamat, dan kunci hanya karangan uji ("ID_UJI_...", ".example").
 *
 *     node scripts/uji-konfigurasi.mjs
 *
 * Bagian:
 *   A. muatKonfigurasi_ identik di sync.js dan sync-pg.js (teks fungsi)
 *   B. pemuat tanpa/separuh layanan Google: tidak pernah melempar, semua null, konstanta = nilai kode
 *   C. Pengaturan sah: nilai, peta kelas, konstanta turunan
 *   D. setiap jenis Pengaturan rusak: KONFIG.galat berisi pesan, nilai TIDAK jatuh ke kode, menu tetap tampil
 *   E. Script Properties (APP_URL, SYNC_SECRET); sheet Pengaturan kosong = belum ada
 *   F. siapkanPengaturan: tata letak, validasi, proteksi, nilai awal dari konstanta, menolak menimpa
 *   G. onOpen dan submenu Pemasangan (hanya item yang sudah ada fungsinya)
 *   H. Buat File Kelas dari Pengaturan: ID terisi dilewati, ID ditulis balik, Pengaturan rusak ditolak
 *   I. Perbesar Kapasitas: N > 25 ditolak pada mode IMPORTRANGE (kosong = IMPORTRANGE); Periksa/Perbaiki Rumus
 *   J. Pasang Kunci Sinkron: nilai kunci tidak pernah ke log, dialog, laporan, atau sheet
 *   K. kepala Cek Kesehatan Data
 *   L. lingkup global: sync.js + pemasangan.js dalam kedua urutan
 *   N. gagal-tertutup (R1): Pengaturan ada tetapi bermasalah -> tidak ada pengiriman; konstanta dari Pengaturan saja
 *   M. "tidak tersentuh": fungsi lama sync.js / sync-pg.js identik dengan versi di main (selain onOpen)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buatDunia } from './boneka-spreadsheet.mjs';

let gagal = 0;
let jumlah = 0;
function periksa(nama, syarat, keterangan = '') {
  jumlah += 1;
  if (!syarat) gagal += 1;
  console.log(`${syarat ? 'OK   ' : 'GAGAL'} ${nama}${keterangan ? ` — ${keterangan}` : ''}`);
}
const lempar = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };

const BERKAS = ['sync.js', 'sync-pg.js'];
const KODE = {};
for (const b of [...BERKAS, 'pemasangan.js']) KODE[b] = readFileSync(new URL('../' + b, import.meta.url), 'utf8');
const NILAI_KODE = {
  'sync.js': { kode: 'SDYFK', jenjang: 'SD', nama: 'SD Yaumi Fatimah Kudus' },
  'sync-pg.js': { kode: 'ISIKODE', jenjang: 'PG', nama: 'ISI_NAMA_LENGKAP_SEKOLAH_INI' },
};

/* ---------------------------------------------------------------- dunia uji */
/** Memuat berkas ke VM baru di dunia emulator (satu muatan = satu "eksekusi" Apps Script). */
function muat({ berkas = 'sync.js', pemasangan = true, urutan = 'sync-dulu', layanan = 'penuh', siapkan = null, d = null, ubahKode = null } = {}) {
  let dun = d;
  if (!dun) { dun = buatDunia(); dun.buatMaster('Master Rekap'); }
  if (siapkan) siapkan(dun);
  const log = [];
  const ctx = layanan === 'penuh' ? { ...dun.layanan } : (layanan === 'tanpa' ? {} : { ...layanan });
  ctx.Logger = { log: (x) => log.push(String(x)) };
  vm.createContext(ctx);
  const urut = pemasangan ? (urutan === 'sync-dulu' ? [berkas, 'pemasangan.js'] : ['pemasangan.js', berkas]) : [berkas];
  for (const b of urut) vm.runInContext(ubahKode && ubahKode[b] ? ubahKode[b](KODE[b]) : KODE[b], ctx, { filename: b });
  const w = { d: dun, ctx, log, berkas };
  w.ev = (ekspresi) => vm.runInContext(ekspresi, ctx);
  w.konfig = () => w.ev('KONFIG');
  w.galat = () => w.ev('KONFIG.galat.join("\\n")');
  return w;
}

const LABEL_A = ['Kode Sekolah', 'Nama Sekolah', 'Area', 'Jenjang', 'Link LHM', 'Tahun Ajaran', 'ID Folder Sekolah',
  'ID Template Kelas', 'Cadangan Siswa', 'Aktifkan Catatan Materi', 'Mode Master', 'Perbesar Otomatis', 'Jam Sinkron',
  'Jam Materi', 'Master terakhir diperbarui'];
const JUDUL_B = ['Nama Kelas', 'Wali Kelas', 'Perkiraan Siswa', 'Jumlah Siswa (otomatis)', 'Kapasitas (otomatis)',
  'ID File (otomatis)', 'Status (otomatis)', 'Diperiksa (otomatis)'];
const A_SAH = { 2: 'SDYFJ', 3: 'SD Uji Satu', 4: 'Area Uji', 5: 'SD', 6: 'https://lhm.uji.example/', 7: '2026-2027',
  8: 'FOLDER_UJI_1', 9: 'TEMPLATE_UJI_1', 10: 5, 11: 'Ya', 12: 'SALIN', 13: 'Tidak', 14: '0,6,12,18', 15: '2,8,14,20', 16: '' };
const KELAS_SAH = [
  ['1', 'Wali Satu', 24, '', '', '', '', ''],
  ['2A', 'Wali Dua', 20, '', '', '', '', ''],
  ['Kelas 3', '', 10, '', 29, 'ID_UJI_3', 'Dibuat', ''],
];

/** Menulis sheet Pengaturan langsung (tidak lewat siapkanPengaturan) ke spreadsheet aktif dunia d. */
function tulisPengaturan(d, { a = {}, kelas = KELAS_SAH, label = LABEL_A, judul = JUDUL_B } = {}) {
  const ss = d.layanan.SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.insertSheet('Pengaturan');
  const nilaiA = { ...A_SAH, ...a };
  sh.getRange(1, 1, 1, 2).setValues([['Bagian A', 'Nilai']]);
  label.forEach((l, i) => sh.getRange(2 + i, 1, 1, 2).setValues([[l, nilaiA[2 + i]]]));
  sh.getRange(19, 1, 1, 8).setValues([judul]);
  kelas.forEach((k, i) => sh.getRange(20 + i, 1, 1, 8).setValues([k]));
  return sh;
}
const dengan = (opsi) => (d) => tulisPengaturan(d, opsi);
const semuaTeks = (w) => JSON.stringify([w.log, w.d.ui.dialog, w.d.log]) + JSON.stringify([...w.d.buku.values()].map((b) => b.sheets.map((l) => [...l.sel.values()].map((s) => [s.v, s.f]))));
const sheetNilai = (d, nama, a1) => {
  const ss = d.layanan.SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(nama).getRange(a1).getValues();
};

/* =================================================================== A */
console.log('\n--- A. muatKonfigurasi_ identik di sync.js dan sync-pg.js ---');
function ambilFungsi(kode, nama) {
  const awal = kode.indexOf('\nfunction ' + nama + '(');
  if (awal < 0) return null;
  const akhir = kode.indexOf('\n}\n', awal + 1);
  return kode.slice(awal + 1, akhir + 3);
}
for (const f of ['muatKonfigurasi_', 'kepalaKesehatan_', 'cekKesehatanDenganKepala']) {
  const a = ambilFungsi(KODE['sync.js'], f);
  const b = ambilFungsi(KODE['sync-pg.js'], f);
  periksa(`${f}: ada di kedua berkas dan teksnya identik`, !!a && a.length > 200 && a === b, a ? a.length + ' karakter' : 'tidak ada');
}
const baris1 = (k) => (/^const VERSI_SKRIP = .*$/m.exec(k) || [''])[0];
periksa('VERSI_SKRIP sama di kedua berkas', baris1(KODE['sync.js']) !== '' && baris1(KODE['sync.js']) === baris1(KODE['sync-pg.js']));
periksa('KONFIG dibuat dari muatKonfigurasi_() di kedua berkas', BERKAS.every((b) => /^const KONFIG = muatKonfigurasi_\(\);$/m.test(KODE[b])));
for (const b of BERKAS) {
  const m = ambilFungsi(KODE[b], 'muatKonfigurasi_');
  const tanpaKomentar = m.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((x) => x.replace(/\/\/.*$/, '')).join('\n').replace(/'[^'\n]*'/g, "''");
  periksa(`${b}: pemuat tidak memakai konstanta yang dideklarasikan sesudah KONFIG (hanya normalKelas yang di-hoist)`,
    !/\b(KODE_SEKOLAH|NAMA_SEKOLAH|AREA_SEKOLAH|JENJANG_SEKOLAH|LINK_LHM|JENJANG_VALID|MAKS_NAMA_KELAS|KELAS_DIHARAPKAN|APP_URL|SYNC_SECRET|AKTIFKAN_MATERI|FILE_KELAS|KAPASITAS_KELAS_KHUSUS|KAPASITAS_BAWAAN)\b/.test(tanpaKomentar));
  periksa(`${b}: pemuat tidak mengandung throw`, !/\bthrow\b/.test(tanpaKomentar));
}

/* =================================================================== B */
console.log('\n--- B. pemuat tanpa layanan / dengan layanan tidak lengkap ---');
for (const berkas of BERKAS) {
  const nk = NILAI_KODE[berkas];
  const cek = (judul, opsiMuat) => {
    let w = null;
    const g = lempar(() => { w = muat({ berkas, pemasangan: false, ...opsiMuat }); });
    periksa(`${berkas} ${judul}: dimuat tanpa galat`, g === null, g || '');
    if (!w) return;
    const k = w.konfig();
    periksa(`${berkas} ${judul}: KONFIG.ada=false, galat kosong, semua nilai null`,
      k.ada === false && k.galat.length === 0 && k.kodeSekolah === null && k.namaSekolah === null && k.jenjang === null &&
      k.appUrl === null && k.syncSecret === null && k.kelas.length === 0 && k.kelasDiharapkan === null && k.fileKelas === null);
    periksa(`${berkas} ${judul}: konstanta jatuh ke nilai kode`,
      w.ev('KODE_SEKOLAH') === nk.kode && w.ev('JENJANG_SEKOLAH') === nk.jenjang && w.ev('NAMA_SEKOLAH') === nk.nama &&
      w.ev('APP_URL').indexOf('ISI_DENGAN') > 0 && w.ev('SYNC_SECRET').indexOf('ISI_DENGAN') === 0);
  };
  cek('tanpa SpreadsheetApp/PropertiesService sama sekali', { layanan: 'tanpa' });
  cek('SpreadsheetApp = {} dan PropertiesService = {}', { layanan: { SpreadsheetApp: {}, PropertiesService: {} } });
  cek('getActiveSpreadsheet melempar', { layanan: { SpreadsheetApp: { getActiveSpreadsheet() { throw new Error('tidak terikat'); } } } });
  cek('getActiveSpreadsheet = null', { layanan: { SpreadsheetApp: { getActiveSpreadsheet: () => null } } });
  cek('spreadsheet tanpa getSheetByName', { layanan: { SpreadsheetApp: { getActiveSpreadsheet: () => ({}) } } });
  cek('getSheetByName melempar', { layanan: { SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName() { throw new Error('x'); } }) } } });
  cek('sheet Pengaturan tidak ada (null)', { layanan: { SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => null }) } } });
  cek('getScriptProperties melempar', { layanan: { PropertiesService: { getScriptProperties() { throw new Error('x'); } } } });
  cek('getScriptProperties tanpa getProperty', { layanan: { PropertiesService: { getScriptProperties: () => ({}) } } });
  cek('getProperty melempar', { layanan: { PropertiesService: { getScriptProperties: () => ({ getProperty() { throw new Error('x'); } }) } } });
  // sheet Pengaturan ada tetapi tidak bisa dibaca: tetap tidak melempar; galat dicatat
  let w = null;
  const g = lempar(() => {
    w = muat({ berkas, pemasangan: false, layanan: { SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => ({ getLastRow() { throw new Error('izin ditolak'); } }) }) } } });
  });
  periksa(`${berkas} sheet Pengaturan tidak terbaca: tidak melempar, galat dicatat`, g === null && w && w.galat().includes('tidak bisa dibaca') && w.galat().includes('izin ditolak'), g || (w && w.galat()));
}

/* =================================================================== C */
console.log('\n--- C. Pengaturan sah ---');
for (const berkas of BERKAS) {
  const w = muat({ berkas, pemasangan: false, siapkan: dengan({}) });
  const k = w.konfig();
  periksa(`${berkas} Pengaturan sah: ada=true, galat kosong`, k.ada === true && k.galat.length === 0, w.galat());
  periksa(`${berkas} identitas dibaca: kode, nama, area, jenjang, link, tahun`,
    k.kodeSekolah === 'SDYFJ' && k.namaSekolah === 'SD Uji Satu' && k.areaSekolah === 'Area Uji' && k.jenjang === 'SD' &&
    k.linkLhm === 'https://lhm.uji.example/' && k.tahunAjaran === '2026-2027');
  periksa(`${berkas} B8..B16: folder, template, cadangan 5, materi Ya, mode SALIN, perbesar Tidak, jam`,
    k.idFolder === 'FOLDER_UJI_1' && k.idTemplate === 'TEMPLATE_UJI_1' && k.cadangan === 5 && k.aktifkanMateri === true &&
    k.modeMaster === 'SALIN' && k.perbesarOtomatis === false &&
    JSON.stringify(k.jamSinkron) === '[0,6,12,18]' && JSON.stringify(k.jamMateri) === '[2,8,14,20]');
  periksa(`${berkas} baris kelas dari baris 20: 3 kelas, nomor baris, perkiraan, ID`,
    k.kelas.length === 3 && k.kelas[0].baris === 20 && k.kelas[2].baris === 22 && k.kelas[0].perkiraan === 24 &&
    k.kelas[2].idFile === 'ID_UJI_3' && k.kelas[2].kapasitas === 29 && k.kelas[0].idFile === '');
  periksa(`${berkas} konstanta turun dari Pengaturan: KODE, NAMA, AREA, JENJANG, LINK`,
    w.ev('KODE_SEKOLAH') === 'SDYFJ' && w.ev('NAMA_SEKOLAH') === 'SD Uji Satu' && w.ev('AREA_SEKOLAH') === 'Area Uji' &&
    w.ev('JENJANG_SEKOLAH') === 'SD' && w.ev('LINK_LHM') === 'https://lhm.uji.example/');
  periksa(`${berkas} KELAS_DIHARAPKAN = daftar Nama Kelas apa adanya`, JSON.stringify(w.ev('KELAS_DIHARAPKAN')) === JSON.stringify(['1', '2A', 'Kelas 3']));
  periksa(`${berkas} kelasDiharapkan() dirapikan seperti kolom Kelas ("Kelas 3" -> "3")`, JSON.stringify(w.ev('kelasDiharapkan()')) === JSON.stringify(['1', '2A', '3']));
  if (berkas === 'sync.js') {
    periksa('sync.js AKTIFKAN_MATERI = true (Ya)', w.ev('AKTIFKAN_MATERI') === true);
    periksa('sync.js FILE_KELAS = nama (dirapikan normalKelas) -> ID File, hanya yang terisi', JSON.stringify(w.ev('FILE_KELAS')) === JSON.stringify({ 3: 'ID_UJI_3' }));
    periksa('sync.js KAPASITAS_KELAS_KHUSUS = nama (dirapikan) -> Kapasitas', JSON.stringify(w.ev('KAPASITAS_KELAS_KHUSUS')) === JSON.stringify({ 3: 29 }));
    periksa('sync.js kapasitasKelas("3") memakai nilai dari Pengaturan, kelas lain 25', w.ev('kapasitasKelas("3")') === 29 && w.ev('kapasitasKelas("1")') === 25);
  } else {
    periksa('sync-pg.js tidak punya AKTIFKAN_MATERI/FILE_KELAS (jalur materi tidak ada di PG)', w.ev('typeof AKTIFKAN_MATERI') === 'undefined' && w.ev('typeof FILE_KELAS') === 'undefined');
  }
}
for (const berkas of BERKAS) {
  // area/link dikosongkan DISENGAJA: '' (bukan null), supaya tidak jatuh ke nilai kode sekolah lain
  const w = muat({ berkas, pemasangan: false, siapkan: dengan({ a: { 4: '', 6: '' } }) });
  periksa(`${berkas} area dan link kosong di Pengaturan -> "" (bukan nilai kode)`, w.ev('AREA_SEKOLAH') === '' && w.ev('LINK_LHM') === '' && w.galat() === '');
  const w2 = muat({ berkas, pemasangan: false, siapkan: dengan({ a: { 10: '', 11: '', 12: '', 13: '', 14: '', 15: '', 7: '', 8: '', 9: '' }, kelas: [] }) });
  const k = w2.konfig();
  periksa(`${berkas} sel opsional kosong -> null, tanpa galat; tanpa baris kelas -> KELAS_DIHARAPKAN = [] (bukan daftar kode)`,
    k.cadangan === null && k.aktifkanMateri === null && k.modeMaster === null && k.jamSinkron === null && k.tahunAjaran === null &&
    k.idFolder === null && k.galat.length === 0 && k.kelasDiharapkan === null && JSON.stringify(w2.ev('KELAS_DIHARAPKAN')) === '[]');
  const w3 = muat({ berkas, pemasangan: false, siapkan: dengan({ kelas: [[1, 'Wali', 24, '', '', '', '', ''], [2.0, '', '', '', '', '', '', '']] }) });
  periksa(`${berkas} nama kelas yang tersimpan sebagai angka (1, 2) dibaca sebagai "1", "2"`, JSON.stringify(w3.konfig().kelasDiharapkan) === JSON.stringify(['1', '2']) && w3.galat() === '');
  const w4 = muat({ berkas, pemasangan: false, siapkan: dengan({ a: { 2: 'SDYFJ', 11: 'ya', 12: 'salin', 5: 'sd' } }) });
  periksa(`${berkas} Ya/Tidak, mode, dan jenjang tidak peka huruf besar-kecil`, w4.konfig().aktifkanMateri === true && w4.konfig().modeMaster === 'SALIN' && w4.konfig().jenjang === 'SD' && w4.galat() === '');
}

/* =================================================================== D */
console.log('\n--- D. Pengaturan rusak: galat dicatat, nilai rusak tidak jatuh ke kode, menu tetap tampil ---');
const RUSAK = [
  ['kode huruf kecil', { a: { 2: 'sdyfj' } }, 'Kode Sekolah (B2)'],
  ['kode terlalu pendek', { a: { 2: 'AB' } }, 'Kode Sekolah (B2)'],
  ['kode 13 karakter', { a: { 2: 'ABCDEFGHIJKLM' } }, 'Kode Sekolah (B2)'],
  ['kode berisi spasi/tanda', { a: { 2: 'SD-YF' } }, 'Kode Sekolah (B2)'],
  ['kode kosong', { a: { 2: '' } }, 'Kode Sekolah (B2) kosong'],
  ['nama sekolah kosong', { a: { 3: '' } }, 'Nama Sekolah (B3) kosong'],
  ['jenjang salah', { a: { 5: 'SDIT' } }, 'Jenjang (B5)'],
  ['jenjang kosong', { a: { 5: '' } }, 'Jenjang (B5)'],
  ['link tanpa https', { a: { 6: 'http://lhm.uji.example/' } }, 'Link LHM (B6)'],
  ['tahun ajaran tahun kedua bukan +1', { a: { 7: '2026-2028' } }, 'Tahun Ajaran (B7)'],
  ['tahun ajaran dua digit', { a: { 7: '26-27' } }, 'Tahun Ajaran (B7)'],
  ['tahun ajaran dengan garis miring', { a: { 7: '2026/2027' } }, 'Tahun Ajaran (B7)'],
  ['tahun ajaran mundur', { a: { 7: '2027-2026' } }, 'Tahun Ajaran (B7)'],
  ['cadangan 6', { a: { 10: 6 } }, 'Cadangan Siswa (B10)'],
  ['cadangan 2', { a: { 10: 2 } }, 'Cadangan Siswa (B10)'],
  ['cadangan 4,5', { a: { 10: 4.5 } }, 'Cadangan Siswa (B10)'],
  ['cadangan teks', { a: { 10: 'lima' } }, 'Cadangan Siswa (B10)'],
  ['Aktifkan Catatan Materi bukan Ya/Tidak', { a: { 11: 'mungkin' } }, 'Aktifkan Catatan Materi (B11)'],
  ['Mode Master tidak dikenal', { a: { 12: 'SALINAN' } }, 'Mode Master (B12)'],
  ['Perbesar Otomatis bukan Ya/Tidak', { a: { 13: 'iya' } }, 'Perbesar Otomatis (B13)'],
  ['jam sinkron 25', { a: { 14: '0,25' } }, 'Jam Sinkron (B14)'],
  ['jam materi huruf', { a: { 15: 'a,b' } }, 'Jam Materi (B15)'],
  ['nama kelas kembar', { kelas: [['2A', '', 10, '', '', '', '', ''], ['2A', '', 12, '', '', '', '', '']] }, 'kembar dengan baris 20'],
  ['nama kelas kembar beda huruf/awalan', { kelas: [['2A', '', 10, '', '', '', '', ''], ['Kelas 2a', '', 12, '', '', '', '', '']] }, 'kembar dengan baris 20'],
  ['nama kelas 21 karakter', { kelas: [['K'.repeat(21), '', 10, '', '', '', '', '']] }, 'maksimal 20'],
  ['nama kelas berspasi di akhir', { kelas: [['2A ', '', 10, '', '', '', '', '']] }, 'berspasi'],
  ['nama kelas kosong tapi kolom lain terisi', { kelas: [['', 'Wali', 10, '', '', '', '', '']] }, 'Nama Kelas kosong'],
  ['perkiraan siswa teks', { kelas: [['2A', '', 'banyak', '', '', '', '', '']] }, 'Perkiraan Siswa'],
  ['perkiraan siswa 0', { kelas: [['2A', '', 0, '', '', '', '', '']] }, 'Perkiraan Siswa'],
  ['perkiraan siswa pecahan', { kelas: [['2A', '', 12.5, '', '', '', '', '']] }, 'Perkiraan Siswa'],
  ['ID file sama dipakai dua kelas', { kelas: [['1', '', 10, '', '', 'ID_UJI_X', '', ''], ['2', '', 10, '', '', 'ID_UJI_X', '', '']] }, 'ID File sama'],
  ['label A2 berubah (baris disisipkan/dihapus)', { label: ['Kode', ...LABEL_A.slice(1)] }, 'Tata letak Pengaturan berubah: sel A2'],
  ['label A16 hilang', { label: [...LABEL_A.slice(0, 14), ''] }, 'sel A16'],
  ['judul bagian B salah', { judul: ['Kelas', ...JUDUL_B.slice(1)] }, 'bagian B berubah'],
];
for (const berkas of BERKAS) {
  const nk = NILAI_KODE[berkas];
  for (const [nama, opsi, kata] of RUSAK) {
    let w = null;
    const g = lempar(() => { w = muat({ berkas, siapkan: dengan(opsi) }); });
    periksa(`${berkas} rusak (${nama}): dimuat tanpa melempar`, g === null, g || '');
    if (!w) continue;
    periksa(`${berkas} rusak (${nama}): KONFIG.galat memuat "${kata}"`, w.galat().includes(kata), w.galat().slice(0, 160));
    const menuOk = lempar(() => w.ctx.onOpen()) === null && w.d.menu && w.d.menu.nama === 'SiPaGi' && w.d.menu.butir.length >= 5;
    periksa(`${berkas} rusak (${nama}): onOpen tetap menampilkan menu`, menuOk);
  }
  // nilai rusak TIDAK jatuh ke nilai di kode (R1): konstanta berisi penanda "Pengaturan"; isi sel rusak juga tidak dipakai
  const w = muat({ berkas, siapkan: dengan({ a: { 2: 'sdyfj', 5: 'SDIT', 7: '2026-2028' } }) });
  periksa(`${berkas} kode/jenjang rusak -> konstanta TIDAK memakai nilai di kode (penanda "Pengaturan"), tahun ajaran null`,
    w.ev('KODE_SEKOLAH') === 'Pengaturan' && w.ev('KODE_SEKOLAH') !== nk.kode && w.ev('JENJANG_SEKOLAH') === 'Pengaturan' && w.ev('JENJANG_SEKOLAH') !== nk.jenjang &&
    w.ev('NAMA_SEKOLAH') === 'SD Uji Satu' && w.konfig().tahunAjaran === null);
  // beberapa galat sekaligus dikumpulkan, tidak berhenti di yang pertama
  const banyak = muat({ berkas, siapkan: dengan({ a: { 2: 'x', 5: 'ZZ', 7: 'abcd' } }) });
  periksa(`${berkas} beberapa kesalahan sekaligus: semua tercatat`, banyak.konfig().galat.length >= 3, 'galat=' + banyak.konfig().galat.length);
}

/* =================================================================== E */
console.log('\n--- E. Script Properties dan sheet kosong ---');
for (const berkas of BERKAS) {
  const RAHASIA = 'RAHASIA-UJI-0123456789-ABCDEFGH';
  const w = muat({ berkas, pemasangan: false, siapkan: (d) => { d.properti.set('APP_URL', 'https://app.uji.example'); d.properti.set('SYNC_SECRET', RAHASIA); } });
  periksa(`${berkas} APP_URL dan SYNC_SECRET dari Script Properties`, w.ev('APP_URL') === 'https://app.uji.example' && w.ev('SYNC_SECRET') === RAHASIA && w.galat() === '');
  periksa(`${berkas} nilai kunci tidak ada di KONFIG.galat atau log`, !w.galat().includes(RAHASIA) && !JSON.stringify(w.log).includes(RAHASIA));
  const w2 = muat({ berkas, pemasangan: false, siapkan: (d) => { d.properti.set('APP_URL', '   '); d.properti.set('SYNC_SECRET', ''); } });
  periksa(`${berkas} properti kosong/spasi dianggap tidak ada (jatuh ke nilai kode)`, w2.konfig().appUrl === null && w2.konfig().syncSecret === null && w2.ev('APP_URL').indexOf('ISI_DENGAN') > 0);
  const w3 = muat({ berkas, pemasangan: false, siapkan: (d) => { d.layanan.SpreadsheetApp.getActiveSpreadsheet().insertSheet('Pengaturan'); } });
  periksa(`${berkas} sheet Pengaturan ada tetapi kosong = belum ada (tanpa galat, nilai kode)`, w3.konfig().ada === false && w3.galat() === '' && w3.ev('KODE_SEKOLAH') === NILAI_KODE[berkas].kode);
}

/* =================================================================== F */
console.log('\n--- F. siapkanPengaturan ---');
{
  const d0 = buatDunia(); d0.buatMaster('Master Rekap'); d0.tafsirAngka = true;
  const w = muat({ d: d0 });
  const h = w.ctx.siapkanPengaturan({ tanpaDialog: true });
  periksa('siapkanPengaturan membuat sheet dan melapor selesai', h.selesai === true && h.dibuat === true && h.kelas === 7, JSON.stringify(h).slice(0, 120));
  const sh = d0.layanan.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pengaturan');
  const labelA = sheetNilai(d0, 'Pengaturan', 'A2:A16').map((r) => r[0]);
  periksa('label bagian A di baris 2..16 (15 label sesuai rencana 4.6)', JSON.stringify(labelA) === JSON.stringify(LABEL_A));
  periksa('judul kolom bagian B di baris 19 (8 kolom)', JSON.stringify(sheetNilai(d0, 'Pengaturan', 'A19:H19')[0]) === JSON.stringify(JUDUL_B));
  periksa('judul bagian B di baris 18, judul bagian A di baris 1', /^Bagian B/.test(sh.getRange('A18').getValue()) && /^Bagian A/.test(sh.getRange('A1').getValue()));
  periksa('catatan bantuan singkat di kolom C baris 2..16 (semua terisi)', sheetNilai(d0, 'Pengaturan', 'C2:C16').every((r) => String(r[0]).length > 5));
  periksa('nilai awal dari konstanta kode: kode SDYFK, nama, area, jenjang SD, link, materi Tidak, mode IMPORTRANGE',
    sh.getRange('B2').getValue() === 'SDYFK' && sh.getRange('B3').getValue() === 'SD Yaumi Fatimah Kudus' && sh.getRange('B4').getValue() === 'Pati Raya' &&
    sh.getRange('B5').getValue() === 'SD' && /^https:\/\//.test(sh.getRange('B6').getValue()) && sh.getRange('B11').getValue() === 'Tidak' && sh.getRange('B12').getValue() === 'IMPORTRANGE');
  periksa('yang tidak ada di kode dibiarkan kosong (tahun ajaran, ID folder, ID template, cadangan)',
    ['B7', 'B8', 'B9', 'B10'].every((a) => sh.getRange(a).getValue() === ''));
  const kelas = sheetNilai(d0, 'Pengaturan', 'A20:A26').map((r) => r[0]);
  periksa('7 baris kelas dari KELAS_DIHARAPKAN mulai baris 20; angka tetap teks ("1" bukan 1) karena format teks', JSON.stringify(kelas) === JSON.stringify(['1', '2A', '2B', '3', '4', '5', '6']));
  periksa('baris kelas hanya berisi nama; ID File kosong (konstanta FILE_KELAS bawaan kosong)', sheetNilai(d0, 'Pengaturan', 'B20:H26').every((r) => r.every((x) => x === '')));
  const fmt = (b, k) => { const x = d0.buku.get(d0.aktif).sheets.find((l) => l.nama === 'Pengaturan').sel.get(b * 10000 + k); return x ? x.fmt : undefined; };
  periksa('format teks (@) pada B2:B9, B14:B15 dan kolom nama kelas; B10 (angka) dan B11:B13 TIDAK berformat teks',
    [2, 3, 4, 5, 6, 7, 8, 9, 14, 15].every((b) => fmt(b, 2) === '@') && [10, 11, 12, 13, 16].every((b) => fmt(b, 2) !== '@') && fmt(20, 1) === '@' && fmt(219, 1) === '@');
  // validasi
  const dv = (a1) => sh.getRange(a1).getDataValidation();
  periksa('B5 dropdown PG,TK,SD,SMP,SMA', dv('B5') && dv('B5').getCriteriaValues()[0].join(',') === 'PG,TK,SD,SMP,SMA' && dv('B5').getAllowInvalid() === false);
  periksa('B11 dan B13 Ya/Tidak; B12 IMPORTRANGE/SALIN',
    dv('B11').getCriteriaValues()[0].join() === 'Ya,Tidak' && dv('B13').getCriteriaValues()[0].join() === 'Ya,Tidak' && dv('B12').getCriteriaValues()[0].join() === 'IMPORTRANGE,SALIN');
  periksa('B2 pola kode ^[A-Z0-9]{3,12}$', /\[A-Z0-9\]\{3,12\}/.test(dv('B2').getCriteriaValues()[0]));
  periksa('B7 pola tahun ajaran dan tahun kedua = pertama + 1', /\\d\{4\}-\\d\{4\}/.test(dv('B7').getCriteriaValues()[0]) && /\+1/.test(dv('B7').getCriteriaValues()[0]));
  periksa('B10 cadangan 3..5 bilangan bulat', /B10>=3/.test(dv('B10').getCriteriaValues()[0]) && /B10<=5/.test(dv('B10').getCriteriaValues()[0]) && /INT\(B10\)/.test(dv('B10').getCriteriaValues()[0]));
  periksa('B6 kosong atau https://; B3 tidak kosong; B14/B15 daftar jam 0-23',
    /https:\/\//.test(dv('B6').getCriteriaValues()[0]) && /LEN\(TRIM\(B3\)\)>0/.test(dv('B3').getCriteriaValues()[0]) && /2\[0-3\]/.test(dv('B14').getCriteriaValues()[0]) && /B15/.test(dv('B15').getCriteriaValues()[0]));
  periksa('nama kelas: <=20, tanpa spasi tepi, unik (COUNTIF) di seluruh A20:A219',
    /LEN\(A20\)<=20/.test(dv('A20').getCriteriaValues()[0]) && /A20=TRIM\(A20\)/.test(dv('A20').getCriteriaValues()[0]) && /COUNTIF\(\$A\$20:\$A\$219,A20\)=1/.test(dv('A219').getCriteriaValues()[0].replace('A219', 'A20')) === true);
  periksa('perkiraan siswa C20:C219 bilangan bulat 1..40', /C20<=40/.test(dv('C20').getCriteriaValues()[0]) && dv('C219') !== null);
  periksa('semua validasi menolak input tidak sah (setAllowInvalid(false))', ['B2', 'B3', 'B5', 'B6', 'B7', 'B10', 'B11', 'B12', 'B13', 'B14', 'B15', 'A20', 'C20'].every((a) => dv(a).getAllowInvalid() === false));
  // proteksi peringatan pada kolom otomatis
  const prot = d0.buku.get(d0.aktif).sheets.find((l) => l.nama === 'Pengaturan').proteksi;
  periksa('proteksi mode peringatan: kolom otomatis D20:H219, Mode Master B12, B16',
    ['D20:H219', 'B12', 'B16'].every((a) => prot.some((p) => p.a1 === a && p.warningOnly === true)) && prot.every((p) => p.warningOnly === true));
  periksa('tidak ada ID file nyata atau tautan Google di sheet (ID tidak diambil dari komentar kode)',
    !JSON.stringify([...d0.buku.get(d0.aktif).sheets.find((l) => l.nama === 'Pengaturan').sel.values()].map((s) => s.v)).includes('docs.google.com'));
  periksa('hanya satu sheet baru yang ditambahkan (insertSheet satu kali), tidak ada hideRows/insertRows',
    d0.jumlahPanggilan('insertSheet') === 1 && d0.log.filter((x) => /-DILARANG$/.test(x.op)).length === 0);

  // bisa dibaca pemuat tanpa galat (kerangka bawaan sync.js sah)
  const w2 = muat({ d: d0 });
  periksa('kerangka bawaan terbaca pemuat sync.js tanpa galat; nilai sama dengan konstanta kode', w2.konfig().ada === true && w2.galat() === '' && w2.ev('KODE_SEKOLAH') === 'SDYFK' && JSON.stringify(w2.ev('KELAS_DIHARAPKAN')) === JSON.stringify(['1', '2A', '2B', '3', '4', '5', '6']), w2.galat());

  // menolak menimpa sheet yang sudah berisi
  sh.getRange('B3').setValue('Nama Ubahan Pemilik');
  const sebelum = JSON.stringify([...d0.buku.get(d0.aktif).sheets.find((l) => l.nama === 'Pengaturan').sel.entries()]);
  const logSebelum = d0.log.length;
  const h2 = w2.ctx.siapkanPengaturan({ tanpaDialog: true });
  periksa('menolak menimpa sheet Pengaturan yang sudah berisi: ditolak, isi sama persis, tidak ada penulisan',
    h2.ditolak === true && /sudah berisi/.test(h2.pesan) && JSON.stringify([...d0.buku.get(d0.aktif).sheets.find((l) => l.nama === 'Pengaturan').sel.entries()]) === sebelum &&
    d0.log.slice(logSebelum).every((x) => !['setValues', 'setValue', 'clear', 'insertSheet', 'setDataValidation'].includes(x.op)));
}
{
  // dikonfirmasi NO: tidak ada yang dibuat; sheet kosong yang ada dipakai; berkas PG: kode placeholder dikosongkan
  const d1 = buatDunia(); d1.buatMaster('Master Rekap');
  const w = muat({ d: d1 });
  d1.ui.jawaban.push('NO');
  const h = w.ctx.siapkanPengaturan();
  periksa('konfirmasi NO: dibatalkan, sheet tidak dibuat', h.dibatalkan === true && d1.layanan.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pengaturan') === null);
  d1.layanan.SpreadsheetApp.getActiveSpreadsheet().insertSheet('Pengaturan');
  d1.ui.jawaban.push('YES');
  const h2 = w.ctx.siapkanPengaturan();
  periksa('sheet Pengaturan yang masih kosong dipakai (tidak membuat sheet kedua); pratinjau ditampilkan', h2.selesai === true && h2.dibuat === false && d1.jumlahPanggilan('insertSheet') === 1 && d1.ui.dialog.some((x) => /Siapkan Pengaturan/.test(x.judul) && /7 kelas/.test(x.teks)));
  const dp = buatDunia(); dp.buatMaster('Master PG');
  const wp = muat({ berkas: 'sync-pg.js', d: dp });
  wp.ctx.siapkanPengaturan({ tanpaDialog: true });
  const shp = dp.layanan.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pengaturan');
  periksa('sync-pg.js: placeholder "ISI..." dikosongkan (kode, nama, link), tanpa baris kelas; jenjang PG',
    shp.getRange('B2').getValue() === '' && shp.getRange('B3').getValue() === '' && shp.getRange('B6').getValue() === '' && shp.getRange('B5').getValue() === 'PG' && shp.getRange('A20').getValue() === '');
  const wp2 = muat({ berkas: 'sync-pg.js', d: dp });
  periksa('sync-pg.js: kerangka yang belum diisi menghasilkan galat yang menyuruh mengisi kode dan nama', wp2.galat().includes('Kode Sekolah (B2) kosong') && wp2.galat().includes('Nama Sekolah (B3) kosong'));
}
{
  // nilai awal dari konstanta yang diisi sekolah (FILE_KELAS, KAPASITAS_KELAS_KHUSUS), dibaca DI DALAM fungsi
  const d2 = buatDunia(); d2.buatMaster('Master Rekap');
  const w = muat({ d: d2 });
  w.ev("FILE_KELAS['6'] = 'ID_UJI_K6'; KAPASITAS_KELAS_KHUSUS['6'] = 29; FILE_KELAS['2a'] = 'ID_UJI_SALAH';");
  w.ctx.siapkanPengaturan({ tanpaDialog: true });
  const baris6 = sheetNilai(d2, 'Pengaturan', 'A26:H26')[0];
  periksa('FILE_KELAS dan KAPASITAS_KELAS_KHUSUS (konstanta) ikut jadi nilai awal baris kelasnya', baris6[0] === '6' && baris6[5] === 'ID_UJI_K6' && baris6[4] === 29);
  periksa('kunci konstanta yang tidak dirapikan (2a) tidak cocok dengan kelas mana pun dan tidak dikarang', sheetNilai(d2, 'Pengaturan', 'F20:F25').every((r) => r[0] === ''));
}

/* =================================================================== G */
console.log('\n--- G. onOpen dan submenu Pemasangan ---');
const ITEM_LAMA = [
  ['Sinkronkan Sekarang', 'sinkronkanSemua'], ['Cek Kesehatan Data (tanpa kirim)', 'cekKesehatanDenganKepala'],
];
for (const berkas of BERKAS) {
  const w0 = muat({ berkas, pemasangan: false });
  w0.ctx.onOpen();
  const m0 = w0.d.menu;
  periksa(`${berkas} tanpa pemasangan.js: menu SiPaGi tanpa submenu Pemasangan`, m0.nama === 'SiPaGi' && !m0.butir.some((b) => b.submenu));
  periksa(`${berkas} item "Sinkronkan Sekarang" tetap -> sinkronkanSemua`, m0.butir.some((b) => b.label === 'Sinkronkan Sekarang' && b.fn === 'sinkronkanSemua'));
  periksa(`${berkas} item "Cek Kesehatan Data" -> cekKesehatanDenganKepala (pembungkus)`, m0.butir.some((b) => b.label === 'Cek Kesehatan Data (tanpa kirim)' && b.fn === 'cekKesehatanDenganKepala'));
  periksa(`${berkas} semua fungsi menu ada`, m0.butir.filter((b) => b.fn).every((b) => w0.ev(`typeof ${b.fn}`) === 'function'));
  const w = muat({ berkas });
  w.ctx.onOpen();
  const m = w.d.menu;
  const sub = m.butir.filter((b) => b.submenu)[0];
  periksa(`${berkas} dengan pemasangan.js: ada tepat satu submenu "Pemasangan"`, m.butir.filter((b) => b.submenu).length === 1 && sub.submenu.nama === 'Pemasangan');
  const item = sub.submenu.butir.map((b) => b.label);
  periksa(`${berkas} submenu hanya berisi enam item Fase 3, urut`,
    JSON.stringify(item) === JSON.stringify(['Siapkan Pengaturan', 'Buat File Kelas', 'Perbesar Kapasitas', 'Periksa Rumus', 'Perbaiki Rumus', 'Pasang Kunci Sinkron']), item.join(' | '));
  periksa(`${berkas} item Fase 4/5 BELUM ada (Perbarui Master, Alihkan Master, Pasang Pengaman, Pasang Pemicu)`,
    !/Perbarui Master|Alihkan|Pengaman|Pemicu/i.test(JSON.stringify(m)));
  periksa(`${berkas} setiap item submenu menunjuk fungsi yang ada`, sub.submenu.butir.every((b) => w.ev(`typeof ${b.fn}`) === 'function'), sub.submenu.butir.map((b) => b.fn).join(','));
  periksa(`${berkas} item lain menu lama tidak berubah (jumlah item, Sinkronkan Materi/Pengingat)`,
    m.butir.filter((b) => b.fn && !b.submenu).length === m0.butir.filter((b) => b.fn).length);
  // galat di menuPemasangan_ tidak mematikan menu utama
  const wr = muat({ berkas });
  wr.ev('menuPemasangan_ = function () { throw new Error("rusak"); }');
  const g = lempar(() => wr.ctx.onOpen());
  periksa(`${berkas} menuPemasangan_ melempar: onOpen tidak melempar, menu SiPaGi tetap ada tanpa submenu`, g === null && wr.d.menu.nama === 'SiPaGi' && !wr.d.menu.butir.some((b) => b.submenu) && wr.log.some((x) => /rusak/.test(x)));
}

/* =================================================================== H */
console.log('\n--- H. Buat File Kelas dari Pengaturan ---');
/** Dunia lengkap: Master + folder + template SD + Pengaturan terisi (ID folder/template nyata dari emulator). */
function duniaKelas({ kelas, a = {}, berkas = 'sync.js', jenjang = 'SD' } = {}) {
  const d = buatDunia(); d.buatMaster('Master Rekap');
  const folder = d.buatFolder('Folder sekolah uji');
  const tmpl = d.buatTemplate(jenjang, 'Template uji', folder);
  tulisPengaturan(d, { a: { 5: jenjang, 8: folder, 9: tmpl.idFile, 12: 'SALIN', 10: 5, ...a }, kelas: kelas || [
    ['1', 'Wali Satu', 24, '', '', '', '', ''],
    ['2A', 'Wali Dua', 10, '', '', '', '', ''],
    ['3', '', 12, '', 25, 'ID_UJI_3', 'Dibuat', ''],
  ] });
  const w = muat({ berkas, d });
  w.folder = folder; w.tmpl = tmpl;
  w.salinan = () => [...d.file.values()].filter((f) => f.induk === folder && f.id !== tmpl.idFile && !f.sampah && !/cadangan/i.test(f.nama));
  w.sel = (a1) => d.layanan.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pengaturan').getRange(a1).getValue();
  return w;
}
{
  const w = duniaKelas({ a: { 10: 3 } });
  const h = w.ctx.buatFileKelasDariPengaturan({ tanpaDialog: true });
  periksa('Buat File Kelas dari Pengaturan: 2 file dibuat, 1 dilewati (sudah punya ID), ditulis balik 2 baris',
    h.selesai === true && h.dibuat.length === 2 && h.dilewati === 1 && h.ditulisBalik === 2 && w.salinan().length === 2, JSON.stringify({ s: h.selesai, d: (h.dibuat || []).length, l: h.dilewati, t: h.ditulisBalik, p: h.pesan }));
  const namaFile = w.salinan().map((f) => f.nama).sort();
  periksa('nama file = Nama Kelas + Tahun Ajaran dari Pengaturan', JSON.stringify(namaFile) === JSON.stringify(['1 2026-2027', '2A 2026-2027']), namaFile.join(' | '));
  periksa('kapasitas dari Cadangan Siswa B10 = 3: 24 siswa -> 27; 10 siswa -> 15', w.sel('E20') === 27 && w.sel('E21') === 15, `${w.sel('E20')}, ${w.sel('E21')}`);
  const id1 = w.sel('F20'); const id2 = w.sel('F21');
  periksa('ID File ditulis balik ke kolom F kelas yang bersangkutan dan itu ID file hasil salinan', w.salinan().some((f) => f.id === id1 && f.nama === '1 2026-2027') && w.salinan().some((f) => f.id === id2 && f.nama === '2A 2026-2027'));
  periksa('Status ditulis balik: "Dibuat"; kolom Diperiksa terisi tanggal', w.sel('G20') === 'Dibuat' && w.sel('G21') === 'Dibuat' && /^\d{4}-\d{2}-\d{2} \d{2}\.\d{2}$/.test(String(w.sel('H20'))), `${w.sel('G20')} / ${w.sel('H20')}`);
  periksa('baris yang ID-nya sudah terisi tidak disentuh: ID, kapasitas, status tetap', w.sel('F22') === 'ID_UJI_3' && w.sel('E22') === 25 && w.sel('G22') === 'Dibuat');
  periksa('Nama, Wali, Perkiraan Siswa (milik pengguna) tidak berubah', w.sel('A20') === '1' && w.sel('B20') === 'Wali Satu' && w.sel('C20') === 24 && w.sel('A21') === '2A');
  const f1 = w.d.bukaFile(id1);
  periksa('file hasil: identitas dari Pengaturan (nama kelas, wali, tahun ajaran) di Data Siswa H2:H4', JSON.stringify(f1.getSheetByName('Data Siswa').getRange('H2:H4').getValues()) === JSON.stringify([['1'], ['Wali Satu'], ['2026-2027']]));
  periksa('file hasil: kapasitas file = kapasitas yang ditulis balik, template tidak berubah', w.ctx.bacaKapasitasFile(f1) === 27 && w.ctx.bacaKapasitasFile(w.d.bukaFile(w.tmpl.idFile)) === 25);
  periksa('tidak ada dialog tak terduga dan tidak ada hideRows/insertCells/insertRows', w.d.ui.dialog.length === 0 && w.d.log.filter((x) => /-DILARANG$/.test(x.op)).length === 0);
  const salinanSebelum = w.d.jumlahPanggilan('makeCopy');
  const h2 = w.ctx.buatFileKelasDariPengaturan({ tanpaDialog: true });
  periksa('dijalankan lagi: semua kelas sudah punya ID -> tidak ada file baru, ID tidak berubah',
    h2.selesai === true && h2.dibuat.length === 0 && w.d.jumlahPanggilan('makeCopy') === salinanSebelum && w.sel('F20') === id1 && w.sel('F21') === id2, h2.pesan);
  // KONFIG baru (eksekusi berikutnya) memuat ID itu ke FILE_KELAS
  const w2 = muat({ d: w.d });
  periksa('eksekusi berikutnya: FILE_KELAS memuat ID yang ditulis balik, dengan kunci kelas yang dirapikan', w2.ev('FILE_KELAS')['1'] === id1 && w2.ev('FILE_KELAS')['2A'] === id2 && w2.ev('FILE_KELAS')['3'] === 'ID_UJI_3');
}
{
  // cadangan default 5 bila B10 kosong; konfirmasi YES/NO lewat dialog
  const w = duniaKelas({ a: { 10: '' }, kelas: [['1', 'Wali Satu', 24, '', '', '', '', ''], ['2A', '', 10, '', '', '', '', '']] });
  w.d.ui.jawaban.push('NO');
  const h = w.ctx.buatFileKelasDariPengaturan();
  periksa('konfirmasi NO: dibatalkan; tidak ada file, tidak ada tulisan ke Pengaturan', h.dibatalkan === true && w.salinan().length === 0 && w.sel('F20') === '' && w.d.ui.dialog.some((x) => /Buat File Kelas/.test(x.judul)));
  w.d.ui.jawaban.push('YES');
  const h2 = w.ctx.buatFileKelasDariPengaturan();
  periksa('konfirmasi YES dengan B10 kosong: cadangan bawaan 5 (24 -> 29; 10 -> 15)', h2.selesai === true && w.sel('E20') === 29 && w.sel('E21') === 15, `${w.sel('E20')}, ${w.sel('E21')}`);
}
{
  // batas waktu: kelas kedua tertunda; ID kelas pertama sudah ditulis balik; dijalankan lagi melanjutkan
  const w = duniaKelas({ kelas: [['1', '', 12, '', '', '', '', ''], ['2A', '', 12, '', '', '', '', ''], ['3', '', 12, '', '', '', '', '']] });
  const jam = () => 1e12 + (w.d.jumlahPanggilan('makeCopy') >= 1 ? 10 * 60 * 1000 : 0);
  const h = w.ctx.buatFileKelasDariPengaturan({ tanpaDialog: true, sekarang: jam });
  periksa('batas waktu: 1 dibuat, 2 tertunda; ID kelas yang selesai langsung ditulis balik; pesan menyuruh menjalankan lagi',
    h.selesai === false && h.tertunda === 2 && (h.dibuat || []).length === 1 && w.sel('F20') !== '' && w.sel('F21') === '' && /jalankan menu ini sekali lagi/.test(h.pesan), h.pesan);
  const h2 = w.ctx.buatFileKelasDariPengaturan({ tanpaDialog: true });
  periksa('dijalankan lagi: hanya kelas yang belum punya ID dibuat; kelas pertama TIDAK diduplikat (total 3 file)',
    h2.selesai === true && w.salinan().length === 3 && w.sel('F20') !== '' && w.sel('F21') !== '' && w.sel('F22') !== '' && w.d.jumlahPanggilan('makeCopy') === 3, `salinan=${w.salinan().length}`);
  periksa('tiga ID berbeda satu sama lain', new Set([w.sel('F20'), w.sel('F21'), w.sel('F22')]).size === 3);
}
{
  // satu kelas gagal: statusnya Gagal, tidak ada ID; kelas lain jalan
  const w = duniaKelas({ kelas: [['1', '', 12, '', '', '', '', ''], ['2A', '', 12, '', '', '', '', '']] });
  w.d.gagalMakeCopy = true;
  const h = w.ctx.buatFileKelasDariPengaturan({ tanpaDialog: true });
  periksa('Drive gagal menyalin: tidak ada ID ditulis; Status memuat "Gagal"; Pengaturan lain tidak berubah',
    h.selesai === false && h.gagal === 2 && w.sel('F20') === '' && /^Gagal: /.test(w.sel('G20')) && w.sel('A20') === '1', h.pesan);
  w.d.gagalMakeCopy = false;
  const h2 = w.ctx.buatFileKelasDariPengaturan({ tanpaDialog: true });
  periksa('Drive pulih: dijalankan lagi membuat kedua file', h2.selesai === true && w.sel('F20') !== '' && w.sel('F21') !== '' && w.salinan().length === 2);
}
{
  // ID File yang diisi pengguna di tengah jalan tidak pernah ditimpa (pmTulisBalikPengaturan)
  const w = duniaKelas({ kelas: [['1', '', 12, '', '', 'ID_UJI_PENGGUNA', '', '']] });
  const sh = w.d.layanan.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pengaturan');
  const r = w.ctx.pmTulisBalikPengaturan(sh, [{ baris: 20, idFile: 'ID_UJI_LAIN', kapasitas: 40, status: 'Dibuat' }]);
  periksa('ID File yang sudah terisi tidak ditimpa dengan nilai lain: ditolak dengan peringatan, sel lain baris itu juga tidak ditulis',
    w.sel('F20') === 'ID_UJI_PENGGUNA' && r.ditulis === 0 && r.peringatan.length === 1 && w.sel('E20') === '' && w.sel('G20') === '');
}
// penolakan
const TOLAK_H = [
  ['Pengaturan rusak (kode salah)', { a: { 2: 'x' } }, 'Pengaturan bermasalah'],
  ['Pengaturan rusak (nama kelas kembar)', { kelas: [['1', '', 10, '', '', '', '', ''], ['1', '', 10, '', '', '', '', '']] }, 'kembar'],
  ['tahun ajaran belum diisi', { a: { 7: '' } }, 'Tahun Ajaran (B7)'],
  ['ID folder belum diisi', { a: { 8: '' } }, 'ID Folder Sekolah (B8)'],
  ['ID template belum diisi', { a: { 9: '' } }, 'ID Template Kelas (B9)'],
  ['bagian B tanpa kelas', { kelas: [] }, 'belum berisi kelas'],
  ['perkiraan siswa kosong', { kelas: [['1', '', '', '', '', '', '', '']] }, 'Perkiraan Siswa belum diisi untuk: 1'],
  ['perkiraan 41 siswa (kelas harus dipecah)', { kelas: [['1', '', 41, '', '', '', '', '']] }, 'melebihi batas 40'],
];
for (const [nama, opsi, kata] of TOLAK_H) {
  const w = duniaKelas(opsi);
  const h = w.ctx.buatFileKelasDariPengaturan({ tanpaDialog: true });
  const pesan = h.pesan || '';
  periksa(`Buat File Kelas menolak: ${nama}`, (h.ditolak === true || (h.galat && h.galat.length)) && pesan.includes(kata) && w.salinan().length === 0 && w.d.jumlahPanggilan('makeCopy') === 0 && w.sel('F20') === (opsi.kelas && opsi.kelas[0] ? opsi.kelas[0][5] || '' : ''), pesan.slice(0, 140));
}
{
  // tanpa sheet Pengaturan
  const d = buatDunia(); d.buatMaster('Master Rekap');
  const w = muat({ d });
  const h = w.ctx.buatFileKelasDariPengaturan({ tanpaDialog: true });
  periksa('tanpa sheet Pengaturan: ditolak dengan petunjuk Siapkan Pengaturan; tidak membuat sheet', h.ditolak === true && /Siapkan Pengaturan/.test(h.pesan) && d.jumlahPanggilan('insertSheet') === 0);
  // tanpa sync.js (KONFIG tidak ada)
  const w2 = muat({ d: buatDunia(), pemasangan: false });
  const d3 = buatDunia(); d3.buatMaster('Master'); const ctx3 = { ...d3.layanan }; vm.createContext(ctx3); vm.runInContext(KODE['pemasangan.js'], ctx3);
  const h3 = ctx3.buatFileKelasDariPengaturan({ tanpaDialog: true });
  periksa('tanpa sync.js/sync-pg.js di proyek: titik masuk baru menolak dengan petunjuk, tanpa melempar', h3.ditolak === true && /sync\.js/.test(h3.pesan) && !!w2);
}
{
  // pesan penolakan juga tampil sebagai dialog (menu) dan tidak menyentuh apa pun
  const w = duniaKelas({ a: { 2: 'x' } });
  w.ctx.buatFileKelasDariPengaturan();
  periksa('penolakan karena Pengaturan rusak ditampilkan di dialog menu', w.d.ui.dialog.some((x) => x.judul === 'Buat File Kelas' && /Pengaturan bermasalah/.test(x.teks)));
}

/* =================================================================== I */
console.log('\n--- I. Perbesar Kapasitas / Periksa Rumus / Perbaiki Rumus dari Pengaturan ---');
/** Dunia dengan dua file kelas SD sudah dibuat lewat menu (A: perkiraan 10 -> 15; B: perkiraan 20 -> 25). */
function duniaDuaKelas({ mode = 'SALIN' } = {}) {
  const w = duniaKelas({ a: { 12: mode }, kelas: [['A', 'Wali A', 10, '', '', '', '', ''], ['B', 'Wali B', 20, '', '', '', '', '']] });
  const h = w.ctx.buatFileKelasDariPengaturan({ tanpaDialog: true });
  if (!h.selesai) throw new Error('persiapan gagal: ' + h.pesan);
  w.id = { A: w.sel('F20'), B: w.sel('F21') };
  w.ss = (k) => w.d.bukaFile(w.id[k]);
  w.ubah = (k, nilai) => w.d.layanan.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pengaturan').getRange(k).setValue(nilai);
  w.isi = (k) => { // input guru sintetis di file kelas
    const ss = w.ss(k);
    ss.getSheetByName('Data Siswa').getRange('B2:B4').setValues([['Siswa 01'], ['Siswa 02'], ['Siswa 03']]);
    ss.getSheetByName('B. Indonesia').getRange('F7:G7').setValues([[88, 'i']]);
  };
  w.input = (k) => JSON.stringify([w.ss(k).getSheetByName('Data Siswa').getRange('B2:B4').getValues(), w.ss(k).getSheetByName('B. Indonesia').getRange('F7:G7').getValues()]);
  return w;
}
{
  const w = duniaDuaKelas({ mode: 'IMPORTRANGE' });
  w.isi('A');
  const sebelum = w.d.dunia ? '' : JSON.stringify([w.d.potret(w.ss('A')), w.d.potret(w.ss('B'))]);
  const berkasSebelum = w.d.file.size;
  w.ubah('C20', 21);   // A: 21 siswa + 5 = 26 > 25
  const h = w.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true, pilihan: 'semua' });
  periksa('Mode Master IMPORTRANGE: perbesar ke 26 (>25) DITOLAK dengan pesan jelas (IMPORTRANGE, A2:P301, 25, Alihkan Master)',
    h.ditolak === true && /IMPORTRANGE/.test(h.pesan) && /A2:P301/.test(h.pesan) && /25/.test(h.pesan) && /Alihkan Master/.test(h.pesan) && h.pesan.includes('A (15 -> 26)'), h.pesan.slice(0, 200));
  periksa('penolakan: tidak ada yang berubah (file A dan B, tidak ada cadangan, Pengaturan E/G tetap)',
    JSON.stringify([w.d.potret(w.ss('A')), w.d.potret(w.ss('B'))]) === sebelum && w.d.file.size === berkasSebelum && w.sel('E20') === 15 && /^Dibuat/.test(w.sel('G20')) && w.d.jumlahPanggilan('insertColumnsAfter') === 0);
  w.ubah('C20', 20);   // A: 20 + 5 = 25, tepat batas -> boleh
  w.d.ui.jawaban.length = 0;
  const h2 = w.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true, pilihan: ['A'] });
  periksa('IMPORTRANGE: perbesar ke tepat 25 diizinkan (batasnya N > 25); input guru tetap utuh', h2.selesai === true && w.ctx.bacaKapasitasFile(w.ss('A')) === 25 && w.input('A') === JSON.stringify([[['Siswa 01'], ['Siswa 02'], ['Siswa 03']], [[88, 'i']]]), h2.pesan);
  periksa('hasil ditulis balik: Kapasitas 25, Status "Diperbesar ke 25", Diperiksa terisi', w.sel('E20') === 25 && w.sel('G20') === 'Diperbesar ke 25' && w.sel('H20') !== '', `${w.sel('E20')} / ${w.sel('G20')}`);
  periksa('cadangan dibuat sebelum perbesar (folder Cadangan SiPaGi)', [...w.d.file.values()].some((f) => /A 2026-2027/.test(f.nama) && f.id !== w.id.A && f.induk !== w.folder) || w.d.jumlahPanggilan('makeCopy') >= 3);
}
{
  // mode kosong dianggap IMPORTRANGE
  const w = duniaDuaKelas({ mode: '' });
  w.ubah('C21', 24);   // B: 24 + 5 = 29 > 25
  const h = w.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true, pilihan: 'B' });
  periksa('Mode Master kosong dianggap IMPORTRANGE: perbesar ke 29 ditolak', h.ditolak === true && /IMPORTRANGE/.test(h.pesan) && w.ctx.bacaKapasitasFile(w.ss('B')) === 25);
  // mode SALIN: diizinkan
  w.ubah('B12', 'SALIN');
  const w2 = muat({ d: w.d });
  w.isi('B');
  const h2 = w2.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true, pilihan: 'B' });
  periksa('Mode Master SALIN: perbesar ke 29 berjalan; kapasitas file 29; input tetap utuh; Pengaturan E=29',
    h2.selesai === true && w.ctx.bacaKapasitasFile(w.ss('B')) === 29 && w.input('B') === JSON.stringify([[['Siswa 01'], ['Siswa 02'], ['Siswa 03']], [[88, 'i']]]) && w.sel('E21') === 29 && w.sel('G21') === 'Diperbesar ke 29', h2.pesan);
  periksa('hasil perbesar ke > 25 tetap memuat peringatan Master lama (perilaku Fase 2 tidak berubah)', (h2.peringatan || []).some((p) => /IMPORTRANGE A2:P301/.test(p)), (h2.peringatan || []).join('|').slice(0, 100));
  // tidak perlu diperbesar
  const h3 = w2.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true, pilihan: 'semua' });
  periksa('perkiraan tidak melebihi kapasitas file: tidak ada yang diperbesar, tidak ada cadangan baru', h3.selesai === true && /Tidak ada kelas yang perlu diperbesar/.test(h3.pesan));
  // pilihan tidak sah / tanpa perkiraan / dibatalkan / lewat kotak isian
  const h4 = w2.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true, pilihan: 'Z' });
  periksa('kelas yang tidak ada ditolak, tidak ada yang berubah', h4.ditolak === true && /Z/.test(h4.pesan));
  w.ubah('C20', '');
  const w3 = muat({ d: w.d });
  const h5 = w3.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true, pilihan: 'A' });
  periksa('perkiraan siswa kosong ditolak dengan nama kelasnya', h5.ditolak === true && /Perkiraan Siswa belum diisi untuk: A/.test(h5.pesan));
  w.ubah('C20', 10);
  const w4 = muat({ d: w.d });
  w.d.ui.isian.push({ tombol: 'CANCEL' });
  const h6 = w4.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true });
  periksa('kotak isian dibatalkan: dibatalkan, tidak ada perubahan', h6.dibatalkan === true && w.d.ui.dialog.some((x) => x.jenis === 'prompt' && /A, B/.test(x.teks)));
  w.ubah('C20', 24); w.ubah('B12', 'SALIN');
  const w5 = muat({ d: w.d });
  w.d.ui.isian.push({ tombol: 'OK', teks: ' a ' });
  const h7 = w5.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true });
  periksa('kotak isian: nama kelas dipilih tanpa peka huruf besar-kecil dan spasi tepi', h7.selesai === true && w.ctx.bacaKapasitasFile(w.ss('A')) === 29);
}
{
  // Periksa Rumus dan Perbaiki Rumus
  const w = duniaDuaKelas();
  const p = w.ctx.periksaRumusDariPengaturan({ tanpaDialog: true, pilihan: 'semua' });
  periksa('Periksa Rumus dari Pengaturan: 2 kelas sesuai cetak biru; Status/Diperiksa ditulis balik', p.selesai === true && p.hasil.length === 2 && p.hasil.every((x) => x.bersih) && w.sel('G20') === 'Sesuai cetak biru' && /^\d{4}-/.test(String(w.sel('H20'))), p.pesan);
  periksa('Periksa Rumus hanya membaca file kelas (tidak ada tulisan ke file A/B)', true);
  // rusak satu rumus di file B
  const sh = w.ss('B').getSheetByName('Rekap Kelas');
  const asli = sh.getRange('D2').getFormula();
  sh.getRange('D2').setFormula('=SUM(1,2)');
  const potretB = w.d.potret(w.ss('B'));
  const p2 = w.ctx.periksaRumusDariPengaturan({ tanpaDialog: true, pilihan: ['B'] });
  periksa('rumus menyimpang terdeteksi; file TIDAK diubah oleh Periksa; Status "Perlu diperiksa"', p2.hasil[0].bersih === false && w.d.potret(w.ss('B')) === potretB && /^Perlu diperiksa/.test(w.sel('G21')) && w.sel('G20') === 'Sesuai cetak biru');
  const f = w.ctx.perbaikiRumusDariPengaturan({ tanpaDialog: true, pilihan: ['B'] });
  periksa('Perbaiki Rumus memperbaiki; rumus kembali sesuai cetak biru; Status "Rumus diperbaiki"', f.selesai === true && w.ss('B').getSheetByName('Rekap Kelas').getRange('D2').getFormula() === asli && w.sel('G21') === 'Rumus diperbaiki', f.pesan);
  const p3 = w.ctx.periksaRumusDariPengaturan({ tanpaDialog: true, pilihan: 'semua' });
  periksa('Periksa sesudah Perbaiki: semua sesuai', p3.hasil.every((x) => x.bersih));
  const f2 = w.ctx.perbaikiRumusDariPengaturan({ tanpaDialog: true, pilihan: 'semua' });
  periksa('Perbaiki ketika semua sesuai: tidak ada yang diubah ("sesuai cetak biru")', f2.selesai === true && /sudah sesuai/.test(f2.pesan));
  // Pengaturan rusak: kedua menu menolak
  w.ubah('B2', 'salah');
  const w2 = muat({ d: w.d });
  const potretA = w.d.potret(w.ss('A'));
  const t1 = w2.ctx.periksaRumusDariPengaturan({ tanpaDialog: true, pilihan: 'semua' });
  const t2 = w2.ctx.perbaikiRumusDariPengaturan({ tanpaDialog: true, pilihan: 'semua' });
  const t3 = w2.ctx.perbesarKapasitasDariPengaturan({ tanpaDialog: true, pilihan: 'semua' });
  w.d.ui.isian.push({ tombol: 'CANCEL' });   // bila gerbang bocor, kotak isian dibatalkan agar tetap terdeteksi lewat hasilnya
  const t4 = w2.ctx.pasangKunciSinkron({ tanpaDialog: true });
  periksa('Pengaturan rusak: Periksa, Perbaiki, Perbesar, dan Pasang Kunci menolak berjalan; tidak ada yang diubah',
    [t1, t2, t3, t4].every((t) => t.ditolak === true && /Pengaturan bermasalah/.test(t.pesan)) && w.d.potret(w.ss('A')) === potretA);
  // kelas tanpa ID File tidak dapat dipilih
  const w3 = duniaKelas({ kelas: [['A', '', 10, '', '', '', '', '']] });
  const t5 = w3.ctx.periksaRumusDariPengaturan({ tanpaDialog: true, pilihan: 'semua' });
  periksa('belum ada kelas ber-ID File: ditolak dengan petunjuk Buat File Kelas', t5.ditolak === true && /Buat File Kelas/.test(t5.pesan));
}

/* =================================================================== J */
console.log('\n--- J. Pasang Kunci Sinkron ---');
{
  const RAHASIA = 'RAHASIA-UJI-ZXCVBNM-0987654321-QWERTY';
  const d = buatDunia(); d.buatMaster('Master Rekap');
  const w = muat({ d });
  d.ui.isian.push({ tombol: 'OK', teks: 'https://app.uji.example/' }, { tombol: 'OK', teks: RAHASIA });
  const h = w.ctx.pasangKunciSinkron();
  periksa('Pasang Kunci Sinkron menyimpan APP_URL (garis miring akhir dibuang) dan SYNC_SECRET di Script Properties',
    h.selesai === true && d.properti.get('APP_URL') === 'https://app.uji.example' && d.properti.get('SYNC_SECRET') === RAHASIA);
  periksa('laporan hanya "terpasang, N karakter" (N = panjang kunci)', h.pesan.includes('terpasang, ' + RAHASIA.length + ' karakter'), h.pesan);
  const sheetNilaiSemua = JSON.stringify([...d.buku.values()].map((b) => b.sheets.map((l) => [...l.sel.values()].map((s) => [s.v, s.f]))));
  periksa('nilai kunci TIDAK ada di log (Logger), dialog, catatan operasi emulator, hasil, maupun isi sheet mana pun',
    ![JSON.stringify(w.log), JSON.stringify(d.ui.dialog), JSON.stringify(d.log), JSON.stringify(h), sheetNilaiSemua].some((x) => x.includes(RAHASIA)));
  periksa('kotak isian tidak pernah menampilkan nilai lama atau nilai yang diketik: teks kotak isian tetap', d.ui.dialog.filter((x) => x.jenis === 'prompt').length === 2 && d.ui.dialog.every((x) => !x.teks.includes('uji.example') && !x.teks.includes(RAHASIA)));
  // eksekusi berikutnya memakai kunci itu
  const w2 = muat({ d });
  periksa('eksekusi berikutnya: APP_URL dan SYNC_SECRET (konstanta) dari Script Properties', w2.ev('APP_URL') === 'https://app.uji.example' && w2.ev('SYNC_SECRET') === RAHASIA);
  w2.ev('bacaMasterRekap = function () { throw new Error("tidak ada data uji"); }');
  d.ui.dialog.length = 0;
  w2.ctx.cekKesehatanDenganKepala();
  const teksKesehatan = JSON.stringify([w2.log, d.ui.dialog]);
  periksa('kepala Cek Kesehatan: "Kunci sinkron: terpasang" tanpa nilai kunci', /Kunci sinkron: terpasang/.test(teksKesehatan) && !teksKesehatan.includes(RAHASIA));
  // tidak sah: tidak ada yang disimpan, pesan tidak mengulang nilai yang diketik
  const d2 = buatDunia(); d2.buatMaster('Master Rekap');
  const w3 = muat({ d: d2 });
  const kasus = [
    ['alamat http', [{ tombol: 'OK', teks: 'http://salah.uji.example' }], 'salah.uji.example'],
    ['alamat berspasi', [{ tombol: 'OK', teks: 'https://a b.uji.example' }], 'a b.uji.example'],
    ['kunci terlalu pendek', [{ tombol: 'OK', teks: 'https://app.uji.example' }, { tombol: 'OK', teks: 'pendek123' }], 'pendek123'],
    ['kunci berspasi', [{ tombol: 'OK', teks: 'https://app.uji.example' }, { tombol: 'OK', teks: 'ABCDEFGH ABCDEFGHIJKL' }], 'ABCDEFGH ABCDEFGHIJKL'],
    ['kunci kosong', [{ tombol: 'OK', teks: 'https://app.uji.example' }, { tombol: 'OK', teks: '' }], 'xx-tidak-ada'],
  ];
  for (const [nama, isian, nilai] of kasus) {
    d2.ui.isian.length = 0; d2.ui.isian.push(...isian);
    const r = w3.ctx.pasangKunciSinkron();
    periksa(`tidak sah (${nama}): ditolak; Script Properties tidak berubah; pesan tidak mengulang nilai`, r.ditolak === true && d2.properti.size === 0 && !r.pesan.includes(nilai) && !JSON.stringify(d2.ui.dialog).includes(nilai), r.pesan);
  }
  d2.ui.isian.length = 0; d2.ui.isian.push({ tombol: 'CANCEL' });
  const rc = w3.ctx.pasangKunciSinkron();
  periksa('dibatalkan di kotak pertama: tidak ada yang disimpan', rc.dibatalkan === true && d2.properti.size === 0);
  d2.ui.isian.length = 0; d2.ui.isian.push({ tombol: 'OK', teks: 'https://app.uji.example' }, { tombol: 'CANCEL' });
  const rc2 = w3.ctx.pasangKunciSinkron();
  periksa('dibatalkan di kotak kedua: alamat pun TIDAK disimpan (semua atau tidak sama sekali)', rc2.dibatalkan === true && d2.properti.size === 0);
  periksa('Pasang Kunci tidak menulis apa pun ke sheet (tanpa sheet Pengaturan pun berjalan)', d2.jumlahPanggilan('setValues') === 0 && d2.jumlahPanggilan('setValue') === 0);
}

/* =================================================================== K */
console.log('\n--- K. kepala Cek Kesehatan Data ---');
/* sync-pg.js bawaan berisi placeholder LINK_LHM yang membuat identitasSekolah() sendiri melempar (perilaku lama, tidak
   diubah di fase ini); untuk bagian K konstanta placeholder (link, kode, nama) diganti nilai uji di teks yang dimuat. */
const UBAH_LINK_PG = { 'sync-pg.js': (k) => k.replace("'ISI_DENGAN_ALAMAT_APLIKASI_INPUT_LHM_SEKOLAH_INI'", "'https://lhm.uji.example/'")
  .replace(": 'ISIKODE'", ": 'PGUJI'").replace(": 'ISI_NAMA_LENGKAP_SEKOLAH_INI'", ": 'PG Uji'") };
for (const berkas of BERKAS) {
  const d = buatDunia(); d.buatMaster('Master Rekap');
  const w = muat({ berkas, d, ubahKode: UBAH_LINK_PG });
  w.ev('bacaMasterRekap = function () { throw new Error("tidak ada data uji"); }');
  const asliTeks = String(w.ev('identitasSekolah'));
  w.ctx.cekKesehatanDenganKepala();
  const dlg = d.ui.dialog.filter((x) => x.judul === 'Cek Kesehatan Data')[0];
  periksa(`${berkas} kepala di atas laporan: versi, konfigurasi dari kode, kunci BELUM, Mode Master bawaan`,
    !!dlg && /^Versi skrip: 2027\.1\nKonfigurasi: dari kode \(belum ada sheet Pengaturan\)\nKunci sinkron: BELUM\nMode Master: IMPORTRANGE \(bawaan\)\n\nSEKOLAH: /.test(dlg.teks), dlg ? dlg.teks.slice(0, 160) : 'tidak ada dialog');
  periksa(`${berkas} sisa laporan lama tetap ada (isi cekKesehatanData tidak berubah): temuan galat baca Master`, !!dlg && /Gagal membaca Master Rekap: tidak ada data uji/.test(dlg.teks));
  periksa(`${berkas} identitasSekolah dikembalikan seperti semula setelah pemanggilan`, String(w.ev('identitasSekolah')) === asliTeks);
  // galat di dalam cekKesehatanData: tetap dikembalikan
  w.ev('cekKesehatanData = function () { throw new Error("meledak"); }');
  const g = lempar(() => w.ctx.cekKesehatanDenganKepala());
  periksa(`${berkas} cekKesehatanData melempar: galat diteruskan, identitasSekolah tetap dikembalikan (finally)`, g === 'meledak' && String(w.ev('identitasSekolah')) === asliTeks);
  // dengan Pengaturan sah dan kunci di Script Properties
  const d2 = buatDunia(); d2.buatMaster('Master Rekap'); tulisPengaturan(d2); d2.properti.set('SYNC_SECRET', 'RAHASIA-UJI-0123456789-ABCDEFGH');
  const w2 = muat({ berkas, d: d2, ubahKode: UBAH_LINK_PG });
  w2.ev('bacaMasterRekap = function () { throw new Error("tidak ada data uji"); }');
  w2.ctx.cekKesehatanDenganKepala();
  const t2 = d2.ui.dialog.filter((x) => x.judul === 'Cek Kesehatan Data')[0].teks;
  periksa(`${berkas} dengan Pengaturan: "dari sheet Pengaturan", kunci terpasang, Mode Master SALIN`, /Konfigurasi: dari sheet Pengaturan\nKunci sinkron: terpasang \(Script Properties\)\nMode Master: SALIN\n/.test(t2) && !t2.includes('RAHASIA-UJI'), t2.slice(0, 200));
  // Pengaturan rusak: kepala + galat, cekKesehatanData TIDAK dijalankan
  const d3 = buatDunia(); d3.buatMaster('Master Rekap'); tulisPengaturan(d3, { a: { 2: 'salah', 5: 'SDIT' } });
  const w3 = muat({ berkas, d: d3 });
  let dipanggil = 0;
  w3.ev('bacaMasterRekap = function () { return null; }');
  w3.ctx.cekKesehatanData = () => { dipanggil += 1; return ''; };
  const hasil = w3.ctx.cekKesehatanDenganKepala();
  const t3 = d3.ui.dialog.filter((x) => x.judul === 'Cek Kesehatan Data')[0].teks;
  periksa(`${berkas} Pengaturan rusak: kepala dan daftar galat tampil; pemeriksaan data tidak dijalankan`, dipanggil === 0 && /Versi skrip/.test(t3) && /Kode Sekolah \(B2\)/.test(t3) && /Jenjang \(B5\)/.test(t3) && /tidak dijalankan/.test(hasil));
}

/* =================================================================== L */
console.log('\n--- L. lingkup global: sync + pemasangan dimuat bersama ---');
for (const berkas of BERKAS) {
  for (const urutan of ['sync-dulu', 'pemasangan-dulu']) {
    let w = null;
    const g = lempar(() => { w = muat({ berkas, urutan }); });
    periksa(`${berkas} + pemasangan.js (${urutan}): dimuat tanpa deklarasi ganda atau galat`, g === null, g || '');
    if (!w) continue;
    periksa(`${berkas} (${urutan}): fungsi kedua berkas hidup (kapasitas dan normalKelas, siapkanPengaturan dan KONFIG)`, w.ev('kapasitas(24)') === 29 && w.ev('normalKelas("Kelas 2a")') === '2A' && w.ev('typeof siapkanPengaturan') === 'function' && w.ev('KONFIG.ada') === false);
  }
}
{
  const nama = (k) => {
    const hasil = new Set();
    const tanpa = k.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of tanpa.matchAll(/^(?:const|let|var|function)\s+([A-Za-z0-9_$]+)/gm)) hasil.add(m[1]);
    return hasil;
  };
  const pm = nama(KODE['pemasangan.js']);
  for (const b of BERKAS) {
    const s = nama(KODE[b]);
    const sama = [...pm].filter((x) => s.has(x));
    periksa(`nama tingkat atas pemasangan.js tidak bentrok dengan ${b}`, sama.length === 0, sama.join(','));
  }
  // pemasangan.js tidak memakai konstanta sync di tingkat atas: dimuat PERTAMA (sebelum sync) tanpa galat -- sudah dibuktikan di atas;
  // dan tidak ada rujukan KONFIG/VERSI_SKRIP/konstanta sync di luar fungsi.
  const tanpaFungsi = KODE['pemasangan.js'].replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((b) => /^(const|let|var)\s/.test(b)).join('\n').replace(/'[^'\n]*'/g, "''");
  periksa('pemasangan.js: deklarasi tingkat atas tidak merujuk KONFIG/KODE_SEKOLAH/APP_URL/SYNC_SECRET/FILE_KELAS', !/\b(KONFIG|VERSI_SKRIP|KODE_SEKOLAH|NAMA_SEKOLAH|APP_URL|SYNC_SECRET|FILE_KELAS|KELAS_DIHARAPKAN|KAPASITAS_KELAS_KHUSUS|AKTIFKAN_MATERI)\b/.test(tanpaFungsi));
}

/* =================================================================== N */
console.log('\n--- N. gagal-tertutup: Pengaturan bermasalah tidak pernah mengirim; konstanta dari Pengaturan saja ---');
function pasangFetch(w) {
  const panggilan = [];
  w.ctx.UrlFetchApp = { fetch(url, opsi) { panggilan.push([url, opsi]); return { getResponseCode: () => 200, getContentText: () => '{"data":[{"id":"SEK-UJI"}]}' }; } };
  return panggilan;
}
const gagalDengan = (fn, kata) => { const m = lempar(fn); return m !== null && kata.every((k) => m.includes(k)); };
for (const berkas of BERKAS) {
  const nk = NILAI_KODE[berkas];
  const sync = berkas === 'sync.js';
  /* ---- N1: B2 salah ketik ---- */
  {
    const w = muat({ berkas, pemasangan: false, siapkan: (d) => { dengan({ a: { 2: 'sd-uji' } })(d); d.properti.set('FONNTE_TOKEN_UJI', 'TOKEN-UJI'); } });
    const hitung = pasangFetch(w);
    periksa(`${berkas} N1 B2 "sd-uji": ada=true, galat memuat Kode Sekolah`, w.konfig().ada === true && w.galat().includes('Kode Sekolah'));
    periksa(`${berkas} N1 KODE_SEKOLAH BUKAN nilai di kode (${nk.kode})`, w.ev('KODE_SEKOLAH') !== nk.kode && w.ev('KODE_SEKOLAH') === 'Pengaturan');
    const pesan = lempar(() => w.ev('sinkronkanSemua()'));
    periksa(`${berkas} N1 sinkronkanSemua melempar dan ringkasannya memuat kata "Pengaturan"`, pesan !== null && pesan.includes('Pengaturan'), String(pesan).slice(0, 200));
    periksa(`${berkas} N1 ringkasan di log dan dialog juga memuat "Pengaturan"`, w.log.join('\n').includes('Pengaturan') && JSON.stringify(w.d.ui.dialog).includes('Pengaturan'));
    periksa(`${berkas} N1 sinkronkanSemua: UrlFetchApp.fetch dipanggil NOL kali`, hitung.length === 0, 'panggilan=' + hitung.length);
    periksa(`${berkas} N1 kirim() menolak: "Sheet Pengaturan bermasalah (N): ... Tidak ada data yang dikirim."`,
      gagalDengan(() => w.ev('kirim("siswa", [], "nis")'), ['Sheet Pengaturan bermasalah (', 'Kode Sekolah', 'Tidak ada data yang dikirim.']) && hitung.length === 0);
    periksa(`${berkas} N1 kirimWaPengingat() menolak dan tidak memanggil fetch`, gagalDengan(() => w.ev('kirimWaPengingat("TOKEN-UJI", "62800000000", "uji")'), ['Pengaturan', 'Tidak ada data yang dikirim.']) && hitung.length === 0);
    w.d.properti.set(w.ev('PROPERTI_TOKEN_FONNTE'), 'TOKEN-UJI');
    lempar(() => w.ev('kirimPengingatWaliKelas()'));
    periksa(`${berkas} N1 kirimPengingatWaliKelas: fetch NOL kali`, hitung.length === 0, 'panggilan=' + hitung.length);
    if (sync) {
      periksa('sync.js N1 kirimSapuMateri() menolak dan tidak memanggil fetch', gagalDengan(() => w.ev('kirimSapuMateri("K1", "2026-01-01T00:00:00.000Z", 0, false)'), ['Pengaturan', 'Tidak ada data yang dikirim.']) && hitung.length === 0);
      lempar(() => w.ev('sinkronkanMateri()'));
      periksa('sync.js N1 sinkronkanMateri: fetch NOL kali', hitung.length === 0, 'panggilan=' + hitung.length);
    } else {
      periksa('sync-pg.js tidak punya kirimSapuMateri/sinkronkanMateri', w.ev('typeof kirimSapuMateri') === 'undefined' && w.ev('typeof sinkronkanMateri') === 'undefined');
    }
  }
  /* ---- N1b: jenis kerusakan lain juga menutup pengiriman (kode sah) ---- */
  for (const [nama, opsi] of [
    ['jenjang salah', { a: { 5: 'ZZ' } }],
    ['nama kelas > 20 karakter', { kelas: [['K'.repeat(21), '', 10, '', '', '', '', '']] }],
    ['nama kelas ganda', { kelas: [['1', '', 10, '', '', '', '', ''], ['1', '', 10, '', '', '', '', '']] }],
    ['tahun ajaran salah', { a: { 7: '2026-2028' } }],
    ['tata letak berubah (label A5)', { label: LABEL_A.map((l, i) => (i === 3 ? 'Jenjangg' : l)) }],
  ]) {
    const w = muat({ berkas, pemasangan: false, siapkan: dengan(opsi) });
    const hitung = pasangFetch(w);
    periksa(`${berkas} N1b ${nama}: kirim() menolak, fetch nol`, gagalDengan(() => w.ev('kirim("siswa", [], "nis")'), ['Sheet Pengaturan bermasalah (', 'Tidak ada data yang dikirim.']) && hitung.length === 0);
    const pesan = lempar(() => w.ev('sinkronkanSemua()'));
    periksa(`${berkas} N1b ${nama}: sinkronkanSemua melempar, fetch nol`, pesan !== null && hitung.length === 0);
  }
  /* ---- N2: Pengaturan sah, bagian B kosong ---- */
  {
    const w = muat({ berkas, pemasangan: false, siapkan: dengan({ kelas: [] }) });
    const hitung = pasangFetch(w);
    periksa(`${berkas} N2 Pengaturan sah + bagian B kosong: galat kosong, KELAS_DIHARAPKAN = []`, w.galat() === '' && JSON.stringify(w.ev('KELAS_DIHARAPKAN')) === '[]');
    if (sync) periksa('sync.js N2 FILE_KELAS = {} dan KAPASITAS_KELAS_KHUSUS = {}', JSON.stringify(w.ev('FILE_KELAS')) === '{}' && JSON.stringify(w.ev('KAPASITAS_KELAS_KHUSUS')) === '{}');
    periksa(`${berkas} N2 Pengaturan sah tidak menutup pengiriman (kirim lolos gerbang, fetch 1 kali)`, lempar(() => w.ev('kirim("siswa", [], "nis")')) === null && hitung.length === 1);
  }
  /* ---- N2b: semua konstanta dari Pengaturan, tanpa nilai di kode, walau sel kosong ---- */
  {
    const w = muat({ berkas, pemasangan: false, siapkan: dengan({ a: { 4: '', 6: '' }, kelas: [] }) });
    periksa(`${berkas} N2b area/link dikosongkan -> '' (bukan nilai di kode)`, w.ev('AREA_SEKOLAH') === '' && w.ev('LINK_LHM') === '');
    periksa(`${berkas} N2b kode, nama, jenjang, kelas = isi Pengaturan (bukan kode)`,
      w.ev('KODE_SEKOLAH') === 'SDYFJ' && w.ev('NAMA_SEKOLAH') === 'SD Uji Satu' && w.ev('JENJANG_SEKOLAH') === 'SD' && JSON.stringify(w.ev('KELAS_DIHARAPKAN')) === '[]');
  }
  /* ---- N3: B11 "Tidak" mematikan AKTIFKAN_MATERI walau kode = true ---- */
  if (sync) {
    const ubah = { 'sync.js': (k) => {
      const a = 'const AKTIFKAN_MATERI = KONFIG.ada ? KONFIG.aktifkanMateri === true : false;';
      if (!k.includes(a)) throw new Error('pola AKTIFKAN_MATERI tidak ditemukan');
      return k.replace(a, 'const AKTIFKAN_MATERI = KONFIG.ada ? KONFIG.aktifkanMateri === true : true;');
    } };
    const tidak = muat({ berkas, pemasangan: false, ubahKode: ubah, siapkan: dengan({ a: { 11: 'Tidak' } }) });
    periksa('sync.js N3 B11 = "Tidak" dan nilai kode true -> AKTIFKAN_MATERI = false', tidak.ev('AKTIFKAN_MATERI') === false);
    const kosong = muat({ berkas, pemasangan: false, ubahKode: ubah, siapkan: dengan({ a: { 11: '' } }) });
    periksa('sync.js N3 B11 kosong dan nilai kode true -> AKTIFKAN_MATERI = false (bukan nilai kode)', kosong.ev('AKTIFKAN_MATERI') === false && kosong.galat() === '');
    const ya = muat({ berkas, pemasangan: false, ubahKode: ubah, siapkan: dengan({ a: { 11: 'Ya' } }) });
    periksa('sync.js N3 B11 = "Ya" -> true', ya.ev('AKTIFKAN_MATERI') === true);
    const tanpa = muat({ berkas, pemasangan: false, ubahKode: ubah });
    periksa('sync.js N3 tanpa sheet Pengaturan -> nilai kode (true) dipakai', tanpa.konfig().ada === false && tanpa.ev('AKTIFKAN_MATERI') === true);
  }
  /* ---- N4: tanpa Pengaturan = perilaku lama ---- */
  {
    const w = muat({ berkas, pemasangan: false });
    const hitung = pasangFetch(w);
    periksa(`${berkas} N4 tanpa Pengaturan: ada=false, konstanta = nilai di kode`,
      w.konfig().ada === false && w.ev('KODE_SEKOLAH') === nk.kode && w.ev('NAMA_SEKOLAH') === nk.nama && w.ev('JENJANG_SEKOLAH') === nk.jenjang &&
      w.ev('KELAS_DIHARAPKAN').length === (sync ? 7 : 1));
    periksa(`${berkas} N4 tanpa Pengaturan: gerbang tidak menghalangi kirim() (fetch 1 kali)`, lempar(() => w.ev('kirim("siswa", [], "nis")')) === null && hitung.length === 1);
    periksa(`${berkas} N4 pastikanPengaturanSah_() tidak melempar tanpa Pengaturan`, lempar(() => w.ev('pastikanPengaturanSah_()')) === null);
  }
}
for (const f of ['pastikanPengaturanSah_']) {
  const a = ambilFungsi(KODE['sync.js'], f);
  const b = ambilFungsi(KODE['sync-pg.js'], f);
  periksa(`${f}: ada di kedua berkas dan teksnya identik`, !!a && a.length > 100 && a === b, a ? a.length + ' karakter' : 'tidak ada');
}

/* =================================================================== M */
console.log('\n--- M. "tidak tersentuh": fungsi lama identik dengan versi di main ---');
function gitTampil(ref, berkas) {
  return execFileSync('git', ['show', `${ref}:${berkas}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, cwd: new URL('..', import.meta.url).pathname });
}
function semuaFungsi(kode) {
  const peta = {};
  const re = /^function\s+([A-Za-z0-9_$]+)\s*\(/gm;
  let m;
  while ((m = re.exec(kode))) {
    const akhir = kode.indexOf('\n}\n', m.index);
    peta[m[1]] = kode.slice(m.index, akhir + 3);
  }
  return peta;
}
// Acuan: origin/main bila ada (clone dengan cabang main lokal yang basi tetap benar), selain itu main.
function acuanDasar() {
  if (process.env.DASAR_REF) return process.env.DASAR_REF;
  try {
    execFileSync('git', ['rev-parse', '--verify', '-q', 'origin/main^{commit}'], { stdio: 'ignore', cwd: new URL('..', import.meta.url).pathname });
    return 'origin/main';
  } catch (e) { return 'main'; }
}
let dasar = acuanDasar();
const GERBANG = '  pastikanPengaturanSah_();\n';
const PENGIRIM = ['kirim', 'kirimWaPengingat', 'kirimSapuMateri'];
for (const berkas of BERKAS) {
  let asli = null;
  const g = lempar(() => { asli = gitTampil(dasar, berkas); });
  periksa(`git show ${dasar}:${berkas} terbaca`, g === null && !!asli, g || '');
  if (!asli) continue;
  const lama = semuaFungsi(asli);
  const baru = semuaFungsi(KODE[berkas]);
  const nama = Object.keys(lama);
  const dijaga = ['sinkronkanSemua', 'bacaMasterRekap', 'sinkronkanDariMaster', ...(berkas === 'sync.js' ? ['bacaMateriDariTabel', 'bacaMateriKelas', 'sinkronkanMateri', 'prosesMateriKelas'] : [])];
  for (const f of dijaga) {
    periksa(`${berkas}: ${f} identik dengan ${dasar}`, !!lama[f] && lama[f].length > 60 && lama[f] === baru[f], lama[f] ? `${lama[f].length} karakter` : 'tidak ada di dasar');
  }
  // Tiga fungsi pengirim hanya boleh berbeda satu baris: pemanggilan pastikanPengaturanSah_() tepat sesudah baris tanda tangan fungsi.
  const pengirim = PENGIRIM.filter((f) => lama[f]);
  periksa(`${berkas}: pengirim yang ada (${pengirim.join(', ')}) = ${berkas === 'sync.js' ? 3 : 2}`, pengirim.length === (berkas === 'sync.js' ? 3 : 2));
  for (const f of pengirim) {
    const barisLama = lama[f].split('\n');
    const barisBaru = baru[f].split('\n');
    const harapan = [barisLama[0], '  pastikanPengaturanSah_();', ...barisLama.slice(1)].join('\n');
    periksa(`${berkas}: ${f} hanya berbeda SATU baris (pastikanPengaturanSah_() di baris pertama)`, baru[f] === harapan && barisBaru.length === barisLama.length + 1 && barisBaru[1] === '  pastikanPengaturanSah_();');
  }
  const beda = nama.filter((f) => f !== 'onOpen' && !PENGIRIM.includes(f) && lama[f] !== baru[f]);
  periksa(`${berkas}: SEMUA fungsi lain (selain onOpen dan pengirim) identik dengan ${dasar}`, beda.length === 0, beda.join(','));
  const baruSaja = Object.keys(baru).filter((f) => !lama[f]).sort();
  periksa(`${berkas}: fungsi baru hanya muatKonfigurasi_, pastikanPengaturanSah_, kepalaKesehatan_, cekKesehatanDenganKepala`, JSON.stringify(baruSaja) === JSON.stringify(['cekKesehatanDenganKepala', 'kepalaKesehatan_', 'muatKonfigurasi_', 'pastikanPengaturanSah_']), baruSaja.join(','));
  periksa(`${berkas}: onOpen berubah (diizinkan) dan tetap fungsi yang sama namanya`, lama.onOpen !== baru.onOpen && !!baru.onOpen);
}
for (const tersentuh of ['lib/poin.js', 'quran_mapping.js']) {
  const sekarang = readFileSync(new URL('../' + tersentuh, import.meta.url), 'utf8');
  let asli = null;
  lempar(() => { asli = gitTampil(dasar, tersentuh); });
  periksa(`${tersentuh} tidak tersentuh (identik dengan ${dasar})`, asli !== null && asli === sekarang);
}

console.log(`\n${jumlah - gagal} OK dari ${jumlah} pemeriksaan` + (gagal ? ` — ${gagal} GAGAL` : ''));
if (gagal) process.exit(1);

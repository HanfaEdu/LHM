/**
 * Pemeriksaan titik masuk sinkronisasi Apps Script.
 *
 *     node scripts/uji-sinkron.mjs
 *
 * Menjalankan sinkronkanSemua() APA ADANYA dari sync.js di dalam VM,
 * dengan layanan Google digantikan boneka. Yang diperiksa terutama satu
 * hal yang tidak terlihat dari membaca kode: apakah kegagalan benar-
 * benar dilempar keluar. Kalau tidak, pemicu tengah malam menganggap
 * sinkronisasi sukses dan tidak mengirim surel apa pun -- dasbor lalu
 * menampilkan angka lama seolah masih segar.
 *
 * Tidak menyentuh jaringan, spreadsheet, maupun basis data.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const kode = readFileSync(new URL('../sync.js', import.meta.url), 'utf8');

function jalankan({ nilaiGagal, userGagal }) {
  const dialog = [];
  const log = [];
  const ctx = {
    Logger: { log: (t) => log.push(String(t)) },
    SpreadsheetApp: {
      getUi: () => ({
        alert: (judul, isi) => dialog.push(judul + '\n' + isi),
        ButtonSet: { OK: 'OK' },
        createMenu: () => ({ addItem() { return this; }, addToUi() {} }),
      }),
      getActiveSpreadsheet: () => { throw new Error('tidak dipakai'); },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(kode, ctx);

  ctx.bacaMasterRekap = () => {
    if (nilaiGagal) throw new Error('IMPORTRANGE kelas 4 kosong');
    return { targetTeksBermasalah: [] };
  };
  ctx.sinkronkanDariMaster = () => ({ kelas: 7, siswa: 152, nilai: 1064 });
  ctx.sinkronkanUserAccess = () => {
    if (userGagal) throw new Error('sheet users_access tidak ditemukan');
    return { terkirim: 9, dilewati: 0 };
  };

  let lempar = null;
  try { ctx.sinkronkanSemua(); } catch (e) { lempar = e.message; }
  return { lempar, dialog };
}

let gagalUji = 0;
const periksa = (nama, syarat) => {
  if (!syarat) gagalUji += 1;
  console.log(`${syarat ? 'OK   ' : 'GAGAL'} ${nama}`);
};

const sukses = jalankan({});
periksa('sinkron berhasil: tidak melempar', sukses.lempar === null);
periksa('sinkron berhasil: dialog muncul', sukses.dialog.length === 1);
periksa('dialog memuat identitas sekolah',
  sukses.dialog[0].includes('SEKOLAH: SD Yaumi Fatimah Kudus'));
periksa('dialog memuat alamat input LHM',
  sukses.dialog[0].includes('Input LHM: https://laporan-akademik.vercel.app/'));
periksa('dialog memuat jumlah siswa', sukses.dialog[0].includes('152 siswa'));

const separuh = jalankan({ nilaiGagal: true });
periksa('separuh gagal: melempar', separuh.lempar !== null);
periksa('pesan lemparan memuat sebabnya',
  (separuh.lempar || '').includes('IMPORTRANGE kelas 4 kosong'));
periksa('pesan lemparan memuat bagian yang tetap berhasil',
  (separuh.lempar || '').includes('[OK]   Hak akses: 9 pengguna'));
periksa('separuh gagal: dialog tetap muncul lebih dulu', separuh.dialog.length === 1);

const semua = jalankan({ nilaiGagal: true, userGagal: true });
periksa('dua-duanya gagal: melempar', semua.lempar !== null);
periksa('dua-duanya gagal: kedua sebab tercatat',
  (semua.lempar || '').includes('[GAGAL] Nilai') &&
  (semua.lempar || '').includes('[GAGAL] Hak akses'));

/* ----------------------------------------------------------------
   Cek Kesehatan Data: NIS yang dipakai dua anak
   ----------------------------------------------------------------
   Ditemukan di data sungguhan: satu NIS terpakai di dua kelas
   sekaligus. Ini tidak pernah memunculkan galat -- bagi database
   keduanya memang satu siswa. Akibatnya kedua anak melebur, namanya
   diambil dari baris yang terbaca lebih dulu, nilainya bercampur di
   dasbor, dan satu tautan orang tua membuka data dua anak.

   Karena satu-satunya yang bisa menangkapnya adalah pemeriksaan ini,
   pemeriksaannya sendiri harus dijaga -- kalau ia diam, tidak ada
   lapis lain di belakangnya.
   ---------------------------------------------------------------- */
function temuanKesehatan(nilai, kapasitasKhusus = {}) {
  const ctx = {
    Logger: { log() {} },
    SpreadsheetApp: {
      getUi: () => ({ createMenu: () => ({ addItem() { return this; }, addToUi() {} }) }),
      getActiveSpreadsheet: () => ({ getSheetByName: () => null }),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(kode, ctx);
  // const tingkat-atas tidak menjadi properti ctx, tetapi objeknya bisa
  // diisi dari dalam VM -- persis cara pemilik mengisinya di skrip.
  Object.entries(kapasitasKhusus).forEach(([k, v]) => {
    vm.runInContext(`KAPASITAS_KELAS_KHUSUS[${JSON.stringify(k)}] = ${JSON.stringify(v)};`, ctx);
  });
  ctx.bacaMasterRekap = () => ({ nilai, targetTeksBermasalah: [] });

  let temuan = [];
  ctx.laporkanKesehatan = (t) => { temuan = t; };
  ctx.cekKesehatanData();
  return temuan.join('\n');
}

const bulanUji = ['Juli', 'Agustus'];
const barisUji = (nis, nama, kelas) => bulanUji.map((b) => ({
  nis, nama_lengkap: nama, nama_kelas: kelas,
  tahun_ajaran: '2026-2027', bulan: b,
}));

const kembar = temuanKesehatan([
  ...barisUji('SDYFK-301', 'Anak Satu', '2B'),
  ...barisUji('SDYFK-301', 'Anak Dua', '4'),
  ...barisUji('SDYFK-302', 'Anak Tiga', '4'),
]);
periksa('NIS kembar antar kelas terdeteksi', kembar.includes('NIS SDYFK-301 dipakai'));
periksa('kedua kelasnya disebut', kembar.includes('kelas 2B dan 4'));
periksa('kedua namanya disebut', kembar.includes('Anak Satu / Anak Dua'));
periksa('NIS yang sehat tidak ikut dilaporkan', !kembar.includes('SDYFK-302 dipakai'));

/* Satu NIS, satu kelas, tetapi dua nama berbeda -- salah ketik nama,
   atau dua anak sekelas yang NIS-nya kembar. Sama berbahayanya. */
const namaGanda = temuanKesehatan([
  ...barisUji('SDYFK-303', 'Anak Empat', '4'),
  ...barisUji('SDYFK-303', 'Anak Lima', '4'),
]);
periksa('NIS kembar dalam satu kelas ikut terdeteksi',
  namaGanda.includes('NIS SDYFK-303 dipakai'));

/* Baris tanpa NIS tidak boleh saling dianggap kembar: semuanya
   ber-NIS kosong, dan kalau ikut dikelompokkan, seluruh siswa yang
   NIS-nya belum terbit akan dilaporkan sebagai satu anak. */
const tanpaNis = temuanKesehatan([
  ...barisUji('', 'Belum Ber-NIS A', '2B'),
  ...barisUji('', 'Belum Ber-NIS B', '4'),
]);
periksa('baris tanpa NIS tidak dianggap kembar', !tanpaNis.includes('dipakai lebih dari satu'));
periksa('baris tanpa NIS tetap dilaporkan sebagai NIS kosong',
  tanpaNis.includes('baris siswa tanpa NIS'));

/* ----------------------------------------------------------------
   Kapasitas kelas (Fase 4)
   ----------------------------------------------------------------
   Template baku memuat 25 siswa per blok bulan. Kelas yang sudah
   dilebarkan tangan (KAPASITAS_KELAS_KHUSUS) tidak boleh terus dikatai
   "dari kapasitas 25", dan kelas yang MELEBIHI kapasitasnya harus
   dilaporkan sebagai KESALAHAN, bukan peringatan: spreadsheet-nya
   rusak diam-diam, dan hanya pemeriksaan ini yang akan menangkapnya.
   Siswa sintetis; tidak ada data nyata. */
const siswaKelas = (kelas, jumlah) => Array.from({ length: jumlah }, (_, i) =>
  barisUji(`SDYFK-9${String(i).padStart(2, '0')}`, `Siswa Uji ${i + 1}`, kelas)).flat();
const barisKapasitas = (nilai, kapasitasKhusus) => temuanKesehatan(nilai, kapasitasKhusus)
  .split('\n').filter((b) => b.includes('dari kapasitas')).join('\n');

{
  const k22 = barisKapasitas(siswaKelas('6', 22));
  periksa('baku, 22 siswa: tidak ada temuan kapasitas', k22 === '');

  const k23 = barisKapasitas(siswaKelas('6', 23));
  periksa('baku, 23 siswa (K-2): peringatan "23 dari kapasitas 25 siswa"',
    k23.includes('Kelas 6: 23 dari kapasitas 25 siswa'));
  periksa('baku, 23 siswa: peringatan, bukan kesalahan', !k23.includes('KESALAHAN'));

  const k25 = barisKapasitas(siswaKelas('6', 25));
  periksa('baku, 25 siswa (tepat penuh): masih peringatan, bukan kesalahan',
    k25.includes('Kelas 6: 25 dari kapasitas 25 siswa') && !k25.includes('KESALAHAN'));

  const k26 = barisKapasitas(siswaKelas('6', 26));
  periksa('baku, 26 siswa: KESALAHAN "26 dari kapasitas 25 siswa"',
    k26.includes('KESALAHAN') && k26.includes('Kelas 6: 26 dari kapasitas 25 siswa'));
  periksa('kesalahan menunjuk docs/KELAS_LEBIH_25.md', k26.includes('docs/KELAS_LEBIH_25.md'));

  // Kelas yang dilebarkan: kapasitas 26.
  const khusus = { '6': 26 };
  periksa('khusus 26, 23 siswa: tidak ada temuan (K-2 = 24)',
    barisKapasitas(siswaKelas('6', 23), khusus) === '');
  const s24 = barisKapasitas(siswaKelas('6', 24), khusus);
  periksa('khusus 26, 24 siswa (K-2): peringatan "dari kapasitas 26"',
    s24.includes('Kelas 6: 24 dari kapasitas 26 siswa') && !s24.includes('KESALAHAN'));
  const s26 = barisKapasitas(siswaKelas('6', 26), khusus);
  periksa('khusus 26, 26 siswa: peringatan, BUKAN kesalahan, dan tidak menyebut kapasitas 25',
    s26.includes('Kelas 6: 26 dari kapasitas 26 siswa') && !s26.includes('KESALAHAN') && !s26.includes('kapasitas 25'));
  const s27 = barisKapasitas(siswaKelas('6', 27), khusus);
  periksa('khusus 26, 27 siswa: KESALAHAN "27 dari kapasitas 26 siswa"',
    s27.includes('KESALAHAN') && s27.includes('Kelas 6: 27 dari kapasitas 26 siswa'));

  // Kapasitas khusus satu kelas tidak bocor ke kelas lain.
  const lain = barisKapasitas([...siswaKelas('4', 26), ...siswaKelas('6', 26)], khusus);
  periksa('kelas lain tetap 25: kelas 4 (26 siswa) KESALAHAN',
    lain.includes('KESALAHAN — Kelas 4: 26 dari kapasitas 25 siswa'));
  periksa('kelas 6 di pengujian yang sama tetap bukan kesalahan',
    !lain.includes('KESALAHAN — Kelas 6'));

  // Isian ngawur tidak boleh mematikan pemeriksaan.
  ['26', 0, -3, 25.5].forEach((ngawur) => {
    const t = barisKapasitas(siswaKelas('6', 26), { '6': ngawur });
    periksa(`isian ${JSON.stringify(ngawur)} jatuh ke 25 dan 26 siswa tetap kesalahan`,
      t.includes('KESALAHAN') && t.includes('dari kapasitas 25 siswa'));
  });
}

/* ----------------------------------------------------------------
   Jalur materi (Fase 2) TERPISAH dari sinkronkanSemua()
   ----------------------------------------------------------------
   Kegagalan materi tidak boleh menggagalkan sinkron nilai, dan
   sinkronkanSemua() tidak boleh ikut memanggil jalur materi. Kasus di
   atas tidak diubah; yang ditambahkan hanya penjagaan keterpisahan. */
{
  const ctx = {
    Logger: { log() {} },
    SpreadsheetApp: {
      getUi: () => ({
        alert() {}, ButtonSet: { OK: 'OK' },
        createMenu: () => ({ addItem() { return this; }, addToUi() {} }),
      }),
      getActiveSpreadsheet: () => { throw new Error('tidak dipakai'); },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(kode, ctx);
  const dipanggil = [];
  ['sinkronkanMateri', 'sinkronkanMateriPaksa', 'jalankanSinkronMateri', 'bacaMateriKelas',
    'bacaMateriDariTabel', 'kirimSapuMateri', 'cekKesehatanMateri'].forEach((n) => {
    ctx[n] = () => { dipanggil.push(n); throw new Error('jalur materi dipanggil dari sinkronkanSemua'); };
  });
  ctx.bacaMasterRekap = () => ({ targetTeksBermasalah: [] });
  ctx.sinkronkanDariMaster = () => ({ kelas: 1, siswa: 1, nilai: 1 });
  ctx.sinkronkanUserAccess = () => ({ terkirim: 1, dilewati: 0 });
  let lempar = null;
  try { ctx.sinkronkanSemua(); } catch (e) { lempar = e.message; }
  periksa('sinkronkanSemua tidak memanggil jalur materi sama sekali', dipanggil.length === 0 && lempar === null);
  periksa('teks sinkronkanSemua tidak menyebut materi',
    !/materi/i.test(String(ctx.sinkronkanSemua)));
  periksa('AKTIFKAN_MATERI bawaan false dan FILE_KELAS bawaan kosong (tidak dikomit isian nyata)',
    vm.runInContext('AKTIFKAN_MATERI === false && Object.keys(FILE_KELAS).length === 0', ctx));

  /* Kegagalan materi tidak mengganggu sinkron nilai: nilai tetap jalan walau
     jalur materi dinyalakan dan gagal total. */
  const aktif = kode.replace('const AKTIFKAN_MATERI = KONFIG.ada ? KONFIG.aktifkanMateri === true : false;', 'const AKTIFKAN_MATERI = true;');
  if (aktif === kode) throw new Error('baris AKTIFKAN_MATERI tidak ditemukan');
  const ctx2 = {
    Logger: { log() {} },
    SpreadsheetApp: {
      getUi: () => ({ alert() {}, ButtonSet: { OK: 'OK' }, createMenu: () => ({ addItem() { return this; }, addToUi() {} }) }),
      openById: () => { throw new Error('file materi tidak bisa dibuka'); },
    },
  };
  vm.createContext(ctx2);
  vm.runInContext(aktif, ctx2);
  vm.runInContext("FILE_KELAS['6'] = 'xx';", ctx2);
  ctx2.bacaMasterRekap = () => { throw new Error('Master gagal'); };
  let materiLempar = null;
  try { ctx2.sinkronkanMateri(); } catch (e) { materiLempar = e.message; }
  periksa('jalur materi yang gagal melempar sendiri, terpisah dari sinkron nilai', materiLempar !== null);
  const menu = [];
  ctx.SpreadsheetApp.getUi = () => ({ createMenu: () => ({ addItem(t, f) { menu.push([t, f]); return this; }, addSeparator() { return this; }, addToUi() {} }) });
  ctx.onOpen();
  periksa('menu lama tetap ada (Sinkronkan Sekarang -> sinkronkanSemua)',
    menu.some(([t, f]) => t === 'Sinkronkan Sekarang' && f === 'sinkronkanSemua'));
  periksa('menu materi ada dan berfungsi sendiri',
    menu.some(([, f]) => f === 'sinkronkanMateri') && menu.some(([, f]) => f === 'sinkronkanMateriPaksa') && menu.some(([, f]) => f === 'cekKesehatanMateri'));
}

console.log(gagalUji ? `\n${gagalUji} GAGAL\n` : '\nSemua lolos.\n');
console.log('--- contoh isi dialog ---\n' + sukses.dialog[0]);
process.exit(gagalUji ? 1 : 0);

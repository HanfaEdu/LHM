/**
 * Pemeriksaan jalur data Catatan Materi (Fase 2): pembaca sheet,
 * rekonsiliasi, sinkronkanMateri(), Cek Kesehatan Materi, dan migrasi 010.
 *
 *     node scripts/uji-sinkron-materi.mjs
 *
 * Memuat sync.js APA ADANYA di dalam VM (seperti uji-sinkron.mjs) dengan
 * layanan Google digantikan boneka, dan fixture tabel 2 dimensi SINTETIS:
 * tidak ada nama, NIS, atau nomor WA nyata di berkas ini. Pola fixture
 * meniru temuan di docs/RENCANA_CATATAN_MATERI.md bagian 2.
 *
 * Empat bagian:
 *   A. bacaMateriDariTabel (fungsi murni): kapasitas, kode sel, baris
 *      tanpa nama/bulan, NIS kembar, kolom tanpa NIS.
 *   B. rekonsiliasiMateri dan temuanMateri (Cek Kesehatan Materi).
 *   C. sinkronkanMateri() dengan /api/sync tiruan, lalu SEMUA permintaannya
 *      DIPUTAR ULANG ke rute /api/sync yang sungguhan (basis data di
 *      memori): menjaga agar bentuk paket klien dan server tidak berbeda.
 *   D. migrasi/010-nilai-materi.sql di Postgres sungguhan (dilewati dengan
 *      pemberitahuan bila Postgres tidak ada), dan batas sync-pg.js.
 *
 * Tidak menyentuh jaringan, Supabase, maupun spreadsheet sungguhan.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';

let gagal = 0;
function periksa(nama, syarat, keterangan = '') {
  if (!syarat) gagal += 1;
  console.log(`${syarat ? 'OK   ' : 'GAGAL'} ${nama}${keterangan ? ` — ${keterangan}` : ''}`);
}
const salin = (x) => JSON.parse(JSON.stringify(x));

const kodeAsli = readFileSync(new URL('../sync.js', import.meta.url), 'utf8');

/* ----------------------------------------------------------------
   Memuat sync.js di VM
   ---------------------------------------------------------------- */
function muat({ aktif = false, fileKelas = {}, jaringan = null, berkas = {} } = {}) {
  let kode = kodeAsli;
  if (aktif) {
    if (!kode.includes('const AKTIFKAN_MATERI = KONFIG.ada ? KONFIG.aktifkanMateri === true : false;')) throw new Error('baris AKTIFKAN_MATERI tidak ditemukan');
    kode = kode.replace('const AKTIFKAN_MATERI = KONFIG.ada ? KONFIG.aktifkanMateri === true : false;', 'const AKTIFKAN_MATERI = true;');
  }
  const dialog = [];
  const log = [];
  const dibuka = [];
  const ctx = {
    Logger: { log: (t) => log.push(String(t)) },
    SpreadsheetApp: {
      getUi: () => ({
        alert: (judul, isi) => dialog.push(judul + '\n' + isi),
        ButtonSet: { OK: 'OK' },
        createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }),
      }),
      openById: (id) => {
        dibuka.push(id);
        if (!(id in berkas)) throw new Error('tidak ada akses ke ' + id);
        return {
          getSheetByName: (nama) => (berkas[id][nama] === undefined ? null : {
            getDataRange: () => ({ getValues: () => berkas[id][nama] }),
          }),
        };
      },
    },
    UrlFetchApp: {
      fetch: (url, opsi) => {
        if (!jaringan) throw new Error('JARINGAN DIPANGGIL padahal tidak boleh: ' + url);
        return jaringan.fetch(url, opsi);
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(kode, ctx);
  Object.entries(fileKelas).forEach(([k, v]) => {
    vm.runInContext(`FILE_KELAS[${JSON.stringify(k)}] = ${JSON.stringify(v)};`, ctx);
  });
  return { ctx, dialog, log, dibuka };
}

/* ----------------------------------------------------------------
   Pembuat fixture sheet mapel
   ----------------------------------------------------------------
   Baris 5 = NIS (E5 "Materi"), baris 6 = nama panggilan, data baris 7.
   ---------------------------------------------------------------- */
const nisUji = (n, awal = 1001) => Array.from({ length: n }, (_, i) => awal + i);

function sheetMapel({
  nis, nama, judul = 'Jumlah Siswa', jeda = 1, baris = [], barisJudul = 5,
}) {
  const namaSiswa = nama || nis.map((x, i) => (x === '' ? '' : `Siswa${String(i + 1).padStart(2, '0')}`));
  const lebar = 5 + nis.length + jeda + 1 + 2;
  const pad = (r) => { const x = [...r]; while (x.length < lebar) x.push(''); return x; };
  const tabel = [];
  for (let i = 0; i < barisJudul - 1; i++) tabel.push(pad(i === 0 ? ['Sheet uji'] : []));
  tabel.push(pad(['Tgl', 'Bulan', 'Pengampu', 'No Modul', 'Materi', ...nis, ...Array(jeda).fill(''), judul]));
  tabel.push(pad(['', '', '', '', '', ...namaSiswa]));
  baris.forEach((b) => {
    tabel.push(pad([b.tgl ?? '', b.bulan ?? '', 'Guru', '', b.materi ?? '', ...b.sel]));
  });
  return tabel;
}

const baca = (ctx, tabel, mapel = 'b_indo', kelas = '6') =>
  salin(ctx.bacaMateriDariTabel(tabel, mapel, kelas));

/* ================================================================ A */
console.log('\n--- A. bacaMateriDariTabel: kapasitas dan kolom siswa ---');
{
  const { ctx } = muat();
  const kasus = [
    { n: 25, jeda: 1, huruf: 'AF' },
    { n: 26, jeda: 1, huruf: 'AG' },
    { n: 27, jeda: 0, huruf: 'AG' },
    { n: 30, jeda: 0, huruf: 'AJ' },
    { n: 30, jeda: 3, huruf: 'AM' },
  ];
  for (const k of kasus) {
    const nis = nisUji(k.n);
    const tabel = sheetMapel({
      nis, jeda: k.jeda,
      baris: [{ tgl: 3, bulan: 'Juli', materi: 'Penjumlahan', sel: nis.map((_, i) => 70 + (i % 25)) }],
    });
    const r = baca(ctx, tabel);
    const semua = new Set(r.baris.map((b) => b.nis));
    periksa(`${k.n} siswa, judul di ${k.huruf}, jeda ${k.jeda}: semua siswa terbaca`,
      semua.size === k.n && r.baris.length === k.n && r.laporan.jumlahKolom === k.n,
      `terbaca ${semua.size}`);
    periksa(`  judul penutup dikenali di kolom ${k.huruf}`,
      r.laporan.judulPenutup && r.laporan.judulPenutup.kolom === k.huruf && r.laporan.judulPenutup.teks === 'Jumlah Siswa');
    periksa('  siswa terakhir tidak hilang',
      semua.has(String(1001 + k.n - 1)));
  }

  /* Tanpa judul penutup: berhenti di kolom ke-60, tidak berputar tanpa henti. */
  const nis70 = nisUji(70);
  const r70 = baca(ctx, sheetMapel({ nis: nis70, baris: [{ bulan: 'Juli', materi: 'A', sel: nis70.map(() => 80) }] }));
  periksa('tanpa judul: berhenti di kolom ke-60 (54 siswa: F..BH)', r70.laporan.jumlahKolom === 55 && r70.laporan.judulPenutup === null,
    `kolom ${r70.laporan.jumlahKolom}`);

  /* NIS sebagai angka dan teks sama-sama dikenali, dibakukan. */
  const campur = baca(ctx, sheetMapel({
    nis: [1001, '1002', '1003.0', ' 1004 '],
    baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 81, 82, 83] }],
  }));
  periksa('NIS angka, teks, "1003.0", dan berspasi dibakukan',
    campur.baris.map((b) => b.nis).join() === '1001,1002,1003,1004');
}

console.log('\n--- A. header tidak ditemukan -> galat bernama ---');
{
  const { ctx } = muat();
  let pesan = '';
  try {
    ctx.bacaMateriDariTabel([['x', 'y'], ['a', 'b']], 'mtk', '6');
  } catch (e) { pesan = e.message; }
  periksa('tanpa judul "Materi": melempar, bukan hasil kosong', pesan !== '');
  periksa('pesan menyebut kelas dan mapel', pesan.includes('kelas 6') && pesan.includes('Matematika'), pesan.slice(0, 80));

  let pesanKosong = '';
  try { ctx.bacaMateriDariTabel([], 'ipa', '3'); } catch (e) { pesanKosong = e.message; }
  periksa('sheet kosong: melempar dengan kelas dan mapel', pesanKosong.includes('kelas 3') && pesanKosong.includes('IPA'));

  let pesanAtas = '';
  try {
    ctx.bacaMateriDariTabel(sheetMapel({ nis: nisUji(2), barisJudul: 3, baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 80] }] }), 'b_indo', '2A');
  } catch (e) { pesanAtas = e.message; }
  periksa('judul terlalu ke atas (baris 3): berhenti, bukan baris_sheet < 7',
    pesanAtas.includes('baris 3') && pesanAtas.includes('kelas 2A'));

  /* Judul sedikit lebih ke bawah (baris 8) masih dikenali, selama dalam 10 baris awal. */
  const bawah = baca(ctx, sheetMapel({ nis: nisUji(2), barisJudul: 8, baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 80] }] }));
  periksa('judul di baris 8 dikenali; baris data mengikuti', bawah.baris.length === 2 && bawah.baris[0].baris_sheet === 10);
  let pesanJauh = '';
  try { ctx.bacaMateriDariTabel(sheetMapel({ nis: nisUji(2), barisJudul: 11, baris: [] }), 'b_indo', '1'); } catch (e) { pesanJauh = e.message; }
  periksa('judul di baris 11 (di luar 10 baris awal) tidak dikenali', pesanJauh.includes('tidak ditemukan'));

  const kecil = baca(ctx, sheetMapel({
    nis: nisUji(1),
    baris: [{ bulan: 'Juli', materi: 'A', sel: [80] }],
  }));
  periksa('"MATERI" huruf besar pada judul juga dikenali',
    kecil.baris.length === 1 &&
    baca(ctx, (() => { const t = sheetMapel({ nis: nisUji(1), baris: [{ bulan: 'Juli', materi: 'A', sel: [80] }] }); t[4][4] = ' MATERI '; return t; })()).baris.length === 1);
}

console.log('\n--- A. kode sel dan klasifikasi ketat ---');
{
  const { ctx } = muat();
  const sel = ['i', 'I', 'izin', 'Izin', ' IZIN ', 's', 'S', 'sakit', 'Sakit', 'a', 'xyz', "90'", '`100', '94,5', '85', 105, -1, 100.5, 0, 100, 85.5, 'ijin'];
  const tabel = sheetMapel({
    nis: [1001],
    baris: sel.map((v, i) => ({ bulan: 'Juli', materi: `M${i}`, sel: [v] })),
  });
  const r = baca(ctx, tabel);
  const per = (i) => r.baris.find((b) => b.nama_materi === `M${i}`);
  const status = (i) => per(i).status;
  periksa('i, I, izin, Izin, " IZIN " -> izin', [0, 1, 2, 3, 4].every((i) => status(i) === 'izin' && per(i).nilai === null));
  periksa('s, S, sakit, Sakit -> sakit', [5, 6, 7, 8].every((i) => status(i) === 'sakit' && per(i).nilai === null));
  periksa('kode tak dikenal ("a", "xyz", "ijin") -> tak_terbaca', [9, 10, 21].every((i) => status(i) === 'tak_terbaca'));
  periksa('90\' , `100 , 94,5 , "85" (teks) -> tak_terbaca', [11, 12, 13, 14].every((i) => status(i) === 'tak_terbaca' && per(i).nilai === null));
  periksa('105, -1, 100.5 -> di_luar_rentang, nilai null', [15, 16, 17].every((i) => status(i) === 'di_luar_rentang' && per(i).nilai === null));
  periksa('0, 100, 85.5 -> nilai sejati (nol tetap nol)', per(18).nilai === 0 && per(19).nilai === 100 && per(20).nilai === 85.5 && status(18) === null);
  periksa('teks sampah dilaporkan dengan teks aslinya',
    ['90\'', '`100', '94,5', '85', 'xyz'].every((t) => r.laporan.takTerbaca.some((x) => x.teks === t)));
  periksa('di_luar_rentang dilaporkan dengan sel dan nilainya',
    r.laporan.diLuarRentang.length === 3 && r.laporan.diLuarRentang[0].kolom === 'F' && r.laporan.diLuarRentang[0].nilai === '105');
  periksa('izin dan sakit tidak masuk laporan teks aneh', !r.laporan.takTerbaca.some((x) => /^(i|s|izin|sakit)$/i.test(x.teks)));
  periksa('setiap baris bernilai XOR berstatus (selaras CHECK database)',
    r.baris.every((b) => (b.nilai !== null) !== (b.status !== null)));
}

console.log('\n--- A. baris tanpa nama, tanpa bulan, nyasar, bulan aneh ---');
{
  const { ctx } = muat();
  const nis = nisUji(2);
  const tabel = sheetMapel({
    nis,
    baris: [
      { tgl: 5, bulan: 'Juli', materi: 'Ada nama', sel: [80, 90] },
      { tgl: 7, bulan: 'Juli', materi: '', sel: [70, 75] },               // baris 8: nilai tanpa nama
      { tgl: '', bulan: '', materi: 'Bernama tanpa bulan', sel: [60, 65] }, // baris 9
      { tgl: '', bulan: '', materi: '', sel: [88, ''] },                  // baris 10: nyasar
      { tgl: '', bulan: 'Julyy', materi: 'Bulan salah', sel: [50, 50] },  // baris 11
      { tgl: 40, bulan: 'Agustus', materi: 'Tanggal ngawur', sel: [80, 80] },
      { tgl: 12.5, bulan: 'Agustus', materi: 'Tanggal pecahan', sel: [80, 80] },
      { tgl: '9', bulan: 'Agustus', materi: 'Tanggal teks', sel: [80, 80] },
      { tgl: '', bulan: '', materi: '', sel: ['', ''] },                  // baris kosong: tak dilaporkan
    ],
  });
  const r = baca(ctx, tabel);
  const adaBaris = (n) => r.baris.filter((b) => b.baris_sheet === n);
  periksa('baris tanpa nama tetap tersimpan lengkap dengan nilainya',
    adaBaris(8).length === 2 && adaBaris(8).every((b) => b.nama_materi === null && b.nilai !== null));
  periksa('baris tanpa nama dilaporkan (bulan dan jumlah nilai)',
    r.laporan.tanpaNama.length === 1 && r.laporan.tanpaNama[0].baris === 8 && r.laporan.tanpaNama[0].jumlahNilai === 2);
  periksa('baris tanpa bulan TIDAK tersimpan', adaBaris(9).length === 0 && adaBaris(10).length === 0);
  periksa('baris bernama tanpa bulan dilaporkan, bukan nyasar',
    r.laporan.tanpaBulan.some((x) => x.baris === 9 && x.nyasar === false && x.nama === 'Bernama tanpa bulan' && x.jumlahNilai === 2));
  periksa('sel nyasar tunggal dilaporkan dan ditandai nyasar',
    r.laporan.tanpaBulan.some((x) => x.baris === 10 && x.nyasar === true));
  /* R-F2-1: tiga keadaan baris tanpa Bulan. */
  const tanpaBulan3 = baca(ctx, sheetMapel({
    nis,
    baris: [
      { bulan: '', materi: 'Hanya rencana materi', sel: ['', ''] },        // baris 7: bernama, tanpa sel terisi
      { bulan: '', materi: '', sel: [88, ''] },                            // baris 8: satu sel, tanpa nama
      { bulan: '', materi: 'Bernama', sel: [88, ''] },                     // baris 9: satu sel, bernama
      { bulan: '', materi: '', sel: [88, 90] },                            // baris 10: dua sel, tanpa nama
    ],
  }));
  const lapor = (n) => tanpaBulan3.laporan.tanpaBulan.find((x) => x.baris === n);
  periksa('R-F2-1: baris tanpa Bulan, bernama, tanpa sel siswa terisi -> tidak dilaporkan sama sekali',
    lapor(7) === undefined);
  periksa('R-F2-1: tepat satu sel terisi dan tanpa nama -> nyasar', lapor(8) && lapor(8).nyasar === true);
  periksa('R-F2-1: satu sel terisi tetapi bernama, dan dua sel tanpa nama -> tanpaBulan (bukan nyasar)',
    lapor(9) && lapor(9).nyasar === false && lapor(10) && lapor(10).nyasar === false);
  periksa('R-F2-1: tidak ada yang tersimpan dari keempat baris tanpa Bulan', tanpaBulan3.baris.length === 0);
  periksa('R-F2-1: hanya tiga yang dilaporkan (baris 8, 9, 10)', tanpaBulan3.laporan.tanpaBulan.length === 3);

  periksa('baris kosong total tidak dilaporkan apa pun',
    !r.laporan.tanpaBulan.some((x) => x.baris === 15) && adaBaris(15).length === 0);
  periksa('bulan tak dikenal tidak tersimpan, dilaporkan dengan tulisannya',
    adaBaris(11).length === 0 && r.laporan.bulanTakDikenal.length === 1 && r.laporan.bulanTakDikenal[0].bulan === 'Julyy');
  periksa('urutan_bulan mengikuti tahun ajaran (Agustus = 2)', adaBaris(12)[0].urutan_bulan === 2);
  periksa('tanggal: 5 -> 5; 40, 12.5 -> null; "9" -> 9',
    adaBaris(7)[0].tanggal === 5 && adaBaris(12)[0].tanggal === null && adaBaris(13)[0].tanggal === null && adaBaris(14)[0].tanggal === 9);
  periksa('baris_sheet = nomor baris sheet (mulai 7, terurut)',
    r.baris[0].baris_sheet === 7 && r.baris.every((b, i, a) => i === 0 || b.baris_sheet >= a[i - 1].baris_sheet));

  /* Nama dirapikan dan dipotong tanpa membelah emoji. */
  const panjang = baca(ctx, sheetMapel({
    nis: [1001],
    baris: [
      { bulan: 'Juli', materi: '  Pecahan   senilai  ', sel: [80] },
      { bulan: 'Juli', materi: 'x'.repeat(250), sel: [80] },
      { bulan: 'Juli', materi: 'y'.repeat(199) + '\u{1F600}zzz', sel: [80] },
    ],
  }));
  periksa('nama dirapatkan spasinya', panjang.baris[0].nama_materi === 'Pecahan senilai');
  periksa('nama dipotong 200 karakter', panjang.baris[1].nama_materi.length === 200);
  periksa('pemotongan tidak membelah pasangan pengganti (emoji)',
    panjang.baris[2].nama_materi === 'y'.repeat(199));
}

console.log('\n--- A. sel kosong: hanya pada baris mayoritas terisi ---');
{
  const { ctx } = muat();
  const nis = nisUji(4);
  const r = baca(ctx, sheetMapel({
    nis,
    baris: [
      { bulan: 'Juli', materi: 'Setengah', sel: [80, 80, '', ''] },      // 2 dari 4: mayoritas
      { bulan: 'Juli', materi: 'Seperempat', sel: [80, '', '', ''] },    // 1 dari 4: bukan
      { bulan: 'Juli', materi: 'Tiga perempat', sel: [80, 80, 80, ''] },
      { bulan: 'Juli', materi: 'Belum dinilai', sel: ['', '', '', ''] },
    ],
  }));
  const dari = (m) => r.baris.filter((b) => b.nama_materi === m);
  periksa('2 dari 4 terisi: sel kosong menjadi status kosong', dari('Setengah').length === 4 && dari('Setengah').filter((b) => b.status === 'kosong').length === 2);
  periksa('1 dari 4 terisi: hanya sel terisi yang tersimpan', dari('Seperempat').length === 1);
  periksa('3 dari 4 terisi: satu kosong', dari('Tiga perempat').filter((b) => b.status === 'kosong').length === 1);
  periksa('baris tanpa isi sama sekali: tidak ada baris', dari('Belum dinilai').length === 0);
  periksa('baris kosong total tidak mengubah baris_sheet baris lain', dari('Tiga perempat')[0].baris_sheet === 9);

  /* Batas tepat: 3 dari 6 -> mayoritas; 2 dari 6 -> bukan. */
  const enam = baca(ctx, sheetMapel({
    nis: nisUji(6),
    baris: [
      { bulan: 'Juli', materi: 'Tiga', sel: [80, 80, 80, '', '', ''] },
      { bulan: 'Juli', materi: 'Dua', sel: [80, 80, '', '', '', ''] },
    ],
  }));
  periksa('3 dari 6 (tepat separuh) -> mayoritas; 2 dari 6 -> bukan',
    enam.baris.filter((b) => b.nama_materi === 'Tiga').length === 6 && enam.baris.filter((b) => b.nama_materi === 'Dua').length === 2);
}

console.log('\n--- A. NIS kembar dan kolom tanpa NIS ---');
{
  const { ctx } = muat();
  const kembar = baca(ctx, sheetMapel({
    nis: [1001, 1002, 1001],
    baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 85, 20] }],
  }));
  periksa('NIS kembar: kolom pertama menang (nilai 80, bukan 20)',
    kembar.baris.filter((b) => b.nis === '1001').length === 1 && kembar.baris.find((b) => b.nis === '1001').nilai === 80);
  periksa('NIS kembar dilaporkan dengan kedua kolomnya',
    kembar.laporan.nisKembar.length === 1 && kembar.laporan.nisKembar[0].kolom === 'H' && kembar.laporan.nisKembar[0].kolomPertama === 'F');

  const tanpaNis = baca(ctx, sheetMapel({
    nis: [1001, '', 1003],
    nama: ['Siswa A', 'Siswa Tanpa Nis', 'Siswa C'],
    baris: [
      { bulan: 'Juli', materi: 'A', sel: [80, 77, 90] },
      { bulan: 'Juli', materi: 'B', sel: [81, 78, 91] },
      { bulan: 'Agustus', materi: 'C', sel: [82, 'izin', 92] },
    ],
  }));
  periksa('kolom bernama tanpa NIS: datanya tidak disimpan',
    tanpaNis.baris.length === 6 && tanpaNis.baris.every((b) => b.nis !== ''));
  periksa('...tetapi muncul di kolomTanpaNis dengan jumlah nilai angkanya',
    tanpaNis.laporan.kolomTanpaNis.length === 1 && tanpaNis.laporan.kolomTanpaNis[0].kolom === 'G' &&
    tanpaNis.laporan.kolomTanpaNis[0].nama === 'Siswa Tanpa Nis' && tanpaNis.laporan.kolomTanpaNis[0].jumlahNilai === 2);
  periksa('...dan tidak menggagalkan siswa lain (kolom sesudahnya tetap terbaca)',
    tanpaNis.baris.some((b) => b.nis === '1003') && tanpaNis.baris.some((b) => b.nis === '1001'));

  /* Kolom benar-benar kosong (tanpa NIS dan tanpa nama) diabaikan tanpa laporan. */
  const cadangan = baca(ctx, sheetMapel({
    nis: [1001, '', ''], nama: ['A', '', ''],
    baris: [{ bulan: 'Juli', materi: 'A', sel: [80, '', ''] }],
  }));
  periksa('kolom cadangan kosong tidak dilaporkan', cadangan.laporan.kolomTanpaNis.length === 0 && cadangan.baris.length === 1);
}

/* ================================================================ B */
console.log('\n--- B. rekonsiliasi ---');
{
  const { ctx } = muat();
  const nis = nisUji(3);
  const tabel = sheetMapel({
    nis,
    baris: [
      { bulan: 'Juli', materi: 'A', sel: [80, 90, 70] },
      { bulan: 'Juli', materi: 'B', sel: [90, 90, 'izin'] },
      { bulan: 'Agustus', materi: 'C', sel: [50, 60, 70] },
    ],
  });
  const r = baca(ctx, tabel);
  const master = (nisSiswa, bulan, b, m, i) => ({
    nis: String(nisSiswa), nama_lengkap: 'Siswa ' + nisSiswa, nama_kelas: '6', bulan,
    rata_b_indo: b, rata_mtk: m, rata_ipa: i,
  });
  const bersih = [
    master(1001, 'Juli', 85, null, null), master(1002, 'Juli', 90, null, null), master(1003, 'Juli', 70, null, null),
    master(1001, 'Agustus', 50, null, null), master(1002, 'Agustus', 60, null, null), master(1003, 'Agustus', 70, null, null),
  ];
  const ok = salin(ctx.rekonsiliasiMateri(r.baris, bersih));
  periksa('data bersih: seluruh sel cocok (izin tidak dihitung nol)', ok.cocok === 6 &&
    ok.master_kosong_padahal_ada_nilai.length + ok.master_tanpa_nis.length + ok.nilai_hilang.length + ok.selisih.length === 0, JSON.stringify({ cocok: ok.cocok }));

  /* Rumus rusak (J100): Master kosong padahal materi punya nilai. */
  const rusak = bersih.map((m) => (m.nis === '1002' && m.bulan === 'Juli' ? { ...m, rata_b_indo: null } : m));
  const hRusak = salin(ctx.rekonsiliasiMateri(r.baris, rusak));
  periksa('rumus rusak -> master_kosong_padahal_ada_nilai (bukan selisih)',
    hRusak.master_kosong_padahal_ada_nilai.length === 1 && hRusak.cocok === 5 && hRusak.master_kosong_padahal_ada_nilai[0].materi === 90);

  /* Baris Master tanpa NIS tetapi terisi. */
  const tanpaNisMaster = [...bersih, { nis: '', nama_lengkap: 'Siswa Tanpa Nis', nama_kelas: '6', bulan: 'Juli', rata_b_indo: 77, rata_mtk: 66, rata_ipa: null }];
  const hTanpa = salin(ctx.rekonsiliasiMateri(r.baris, tanpaNisMaster));
  periksa('baris Master tanpa NIS tetapi terisi -> master_tanpa_nis (satu per sel terisi)',
    hTanpa.master_tanpa_nis.length === 2 && hTanpa.cocok === 6);
  periksa('baris Master tanpa NIS dan kosong tidak dihitung',
    salin(ctx.rekonsiliasiMateri(r.baris, [...bersih, { nis: '', nama_lengkap: 'X', nama_kelas: '6', bulan: 'Juli', rata_b_indo: null, rata_mtk: null, rata_ipa: null }])).master_tanpa_nis.length === 0);

  /* Selisih dan nilai hilang. */
  const selisih = bersih.map((m) => (m.nis === '1001' && m.bulan === 'Juli' ? { ...m, rata_b_indo: 86 } : m));
  periksa('rata-rata berbeda -> selisih', salin(ctx.rekonsiliasiMateri(r.baris, selisih)).selisih.length === 1);
  const hilang = [...bersih, master(1003, 'September', 75, null, null)];
  periksa('Master terisi, materi tak ada -> nilai_hilang', salin(ctx.rekonsiliasiMateri(r.baris, hilang)).nilai_hilang.length === 1);
  periksa('toleransi 1e-6: selisih 5e-7 masih cocok, 2e-6 tidak',
    salin(ctx.rekonsiliasiMateri(r.baris, bersih.map((m, i) => (i === 0 ? { ...m, rata_b_indo: 85 + 5e-7 } : m)))).cocok === 6 &&
    salin(ctx.rekonsiliasiMateri(r.baris, bersih.map((m, i) => (i === 0 ? { ...m, rata_b_indo: 85 + 2e-6 } : m)))).selisih.length === 1);
  periksa('tanpa baris materi dan Master kosong: tidak ada yang dihitung',
    salin(ctx.rekonsiliasiMateri([], [master(1001, 'Juli', null, null, null)])).cocok === 0);
}

console.log('\n--- B. Cek Kesehatan Materi (tanpa jaringan) ---');
{
  /* Kelas "6": satu contoh tiap jenis temuan. Kelas "3": bersih. */
  const nisKelas = nisUji(4);
  const tabel6 = (mapel) => sheetMapel({
    nis: [nisKelas[0], nisKelas[1], nisKelas[0], '', 1005],
    nama: ['A', 'B', 'A lagi', 'Tanpa Nis', 'Di luar roster'],
    baris: [
      { tgl: 1, bulan: 'Juli', materi: 'Ada', sel: [80, 85, 20, 70, 60] },
      { bulan: 'Juli', materi: '', sel: [80, 85, 20, 70, 60] },                    // tanpa nama
      { bulan: '', materi: 'Tanpa bulan', sel: [80, 85, 20, 70, 60] },             // tanpa bulan
      { bulan: '', materi: '', sel: [80, '', '', '', ''] },                         // nyasar
      { bulan: 'Juli', materi: 'Teks', sel: ["90'", 85, 20, 70, 60] },             // tak terbaca
      { bulan: 'Juli', materi: 'Luar', sel: [105, 85, 20, 70, 60] },               // di luar rentang
    ],
  });
  const tabel3 = (mapel) => sheetMapel({
    nis: [2001, 2002],
    baris: [{ tgl: 1, bulan: 'Juli', materi: 'Bersih', sel: [80, 90] }],
  });
  const berkas = {
    f6: { 'B. Indonesia': tabel6(), Matematika: tabel6(), IPA: tabel6() },
    f3: { 'B. Indonesia': tabel3(), Matematika: tabel3(), IPA: tabel3() },
  };
  const master = {
    roster: [{ nis: '1001' }, { nis: '1002' }, { nis: '2001' }, { nis: '2002' }, { nis: '1009' }],
    kelasMap: {
      '2026-2027|6': { tahunAjaran: '2026-2027', namaKelas: '6', waliKelas: '', targetAkademik: 90 },
      '2026-2027|3': { tahunAjaran: '2026-2027', namaKelas: '3', waliKelas: '', targetAkademik: 90 },
      '2026-2027|4': { tahunAjaran: '2026-2027', namaKelas: '4', waliKelas: '', targetAkademik: 90 },
    },
    nilai: [
      { nis: '1001', nama_lengkap: 'A', nama_kelas: '6', bulan: 'Juli', rata_b_indo: 80, rata_mtk: 80, rata_ipa: 80 },
      { nis: '1009', nama_lengkap: 'Siswa Master Tanpa Kolom', nama_kelas: '6', bulan: 'Juli', rata_b_indo: 70, rata_mtk: null, rata_ipa: null },
      { nis: '2001', nama_lengkap: 'C', nama_kelas: '3', bulan: 'Juli', rata_b_indo: 80, rata_mtk: 80, rata_ipa: 80 },
      { nis: '2002', nama_lengkap: 'D', nama_kelas: '3', bulan: 'Juli', rata_b_indo: 90, rata_mtk: 90, rata_ipa: 90 },
    ],
  };
  const { ctx, dialog } = muat({ fileKelas: { 6: 'f6', 3: 'f3', 9: 'f9' }, berkas });
  ctx.bacaMasterRekap = () => master;
  const laporan = ctx.cekKesehatanMateri();
  periksa('Cek Kesehatan Materi tidak memanggil jaringan (UrlFetchApp melempar bila dipanggil)', typeof laporan === 'string' && !laporan.startsWith('Gagal membaca'));
  periksa('hasilnya tampil sebagai dialog', dialog.length === 1 && dialog[0].startsWith('Cek Kesehatan Materi'));
  const ada = (potong) => laporan.includes(potong);
  periksa('baris tanpa nama dilaporkan per kelas dan mapel', ada('nama materi kosong: 3 (kelas 6 B. Indonesia 1; kelas 6 Matematika 1; kelas 6 IPA 1)'));
  periksa('baris tanpa bulan dilaporkan', ada('kolom Bulan kosong') && ada('"Tanpa bulan"'));
  periksa('sel nyasar dilaporkan terpisah dari tanpa bulan', ada('Sel nyasar') && ada('baris 10'));
  periksa('teks aneh dilaporkan dengan sel dan tulisannya', ada('sel F11: "90\'"'));
  periksa('di luar rentang dilaporkan', ada('sel F12 = 105'));
  periksa('NIS kembar dilaporkan', ada('NIS kembar') && ada('NIS 1001 di kolom F dan H'));
  periksa('kolom tanpa NIS dilaporkan dengan jumlah nilainya', ada('NIS kosong') && ada('"Tanpa Nis"'));
  periksa('siswa Master tanpa kolom dilaporkan', ada('tanpa kolom di sheet mapel') && ada('NIS 1009'));
  periksa('kolom ber-NIS di luar roster dilaporkan', ada('tidak ada di roster Master') && ada('NIS 1005'));
  periksa('kelas Master tanpa file dilaporkan', ada('tanpa file di FILE_KELAS: 4'));
  periksa('kunci FILE_KELAS tanpa kelas Master dilaporkan', ada('tidak ada di Master Rekap') && ada(': 9.'));
  periksa('kelas yang file-nya tak bisa dibuka dilaporkan bernama (bukan hilang)', ada('kelas 9') && ada('file tidak bisa dibuka'));
  periksa('ringkasan: jumlah baris materi per kelas', ada('Kelas 3: 2 siswa terbaca, 6 baris materi'));
  periksa('rekonsiliasi dilaporkan: kelas bersih tercatat cocok', /Rekonsiliasi rata-rata bulanan vs Master: cocok [1-9]/.test(laporan));
  periksa('rekonsiliasi: Master tanpa kolom -> nilai_hilang', ada('Rekonsiliasi: nilai_hilang'));
}

console.log('\n--- B. laporan dibatasi 20 contoh + total ---');
{
  const nis = nisUji(2);
  const banyak = sheetMapel({
    nis,
    baris: Array.from({ length: 45 }, (_, i) => ({ bulan: 'Juli', materi: '', sel: [80 + (i % 10), 70] })),
  });
  const berkas = { f1: { 'B. Indonesia': banyak, Matematika: banyak, IPA: banyak } };
  const master = {
    roster: [{ nis: '1001' }, { nis: '1002' }],
    kelasMap: { '2026-2027|1': { tahunAjaran: '2026-2027', namaKelas: '1', waliKelas: '', targetAkademik: 90 } },
    nilai: [],
  };
  const { ctx } = muat({ fileKelas: { 1: 'f1' }, berkas });
  ctx.bacaMasterRekap = () => master;
  const laporan = ctx.cekKesehatanMateri();
  const bagian = laporan.split('Baris bernilai tetapi nama materi kosong: ')[1].split('\n');
  periksa('total tepat 135 (45 baris x 3 mapel) disebut', bagian[0].startsWith('135 ('), bagian[0]);
  periksa('contoh paling banyak 20', bagian.slice(1).filter((x) => x.startsWith('   - ')).length === 20);
  periksa('sisanya dihitung ("dan 115 lainnya")', bagian.some((x) => x.includes('dan 115 lainnya')));
}

/* ================================================================ C */
console.log('\n--- C. sinkronkanMateri() ---');

/** Master tiruan satu sekolah: kelas, roster, dan rata-rata. */
function masterUji(kelasNis /* { '6': [1001,...] } */, { rata = null } = {}) {
  const roster = [];
  const kelasMap = {};
  const nilai = [];
  Object.entries(kelasNis).forEach(([kelas, daftar]) => {
    kelasMap[`2026-2027|${kelas}`] = { tahunAjaran: '2026-2027', namaKelas: kelas, waliKelas: '', targetAkademik: 90 };
    daftar.forEach((n) => {
      if (n === '') return;
      roster.push({ nis: String(n), namaLengkap: 'Siswa ' + n, namaPanggilan: 'S' + n, noWa: '' });
      nilai.push({ nis: String(n), nama_lengkap: 'Siswa ' + n, nama_kelas: kelas, tahun_ajaran: '2026-2027', bulan: 'Juli', rata_b_indo: rata, rata_mtk: rata, rata_ipa: rata });
    });
  });
  return { roster, kelasMap, nilai, targetTeksBermasalah: [], nilaiDiLuarRentang: [], adaKolomNoWa: true };
}

function serverSim(opsi = {}) {
  const log = [];
  let paketKe = 0;
  const balas = (kode, isi) => ({ getResponseCode: () => kode, getContentText: () => JSON.stringify(isi) });
  const idKelas = {};
  return {
    log,
    fetch(url, o) {
      const body = JSON.parse(o.payload);
      log.push({ url, secret: o.headers['x-sync-secret'], body });
      if (body.aksi === 'sapu_materi') {
        if (opsi.sapuStatus && opsi.sapuStatus !== 200) return balas(opsi.sapuStatus, { error: 'Sapu ditolak: simulasi' });
        return balas(200, { dihapus: opsi.dihapus ?? 0 });
      }
      if (body.tabel === 'sekolah') return balas(200, { data: [{ id: 1 }] });
      if (body.tabel === 'kelas') {
        return balas(200, { data: body.data.map((k) => {
          const kunci = k.nama_kelas;
          if (!(kunci in idKelas)) idKelas[kunci] = 100 + Object.keys(idKelas).length;
          return { id: idKelas[kunci], tahun_ajaran: k.tahun_ajaran, nama_kelas: k.nama_kelas };
        }) });
      }
      if (body.tabel === 'nilai_materi') {
        paketKe += 1;
        if (opsi.gagalPaket && opsi.gagalPaket(body, paketKe)) return balas(500, { error: 'paket gagal (simulasi)' });
        return balas(200, { data: [] });
      }
      return balas(200, { data: [] });
    },
  };
}

const sapuDipanggil = (sim) => sim.log.filter((x) => x.body.aksi === 'sapu_materi');
const paketMateri = (sim) => sim.log.filter((x) => x.body.tabel === 'nilai_materi');

function jalankanSinkron({ kelas, berkas, master, sim, aktif = true, paksa = false, ctxUbah } = {}) {
  const fileKelas = {};
  Object.keys(berkas).forEach((id) => { fileKelas[id.replace(/^f/, '')] = id; });
  const m = muat({ aktif, fileKelas: kelas ?? fileKelas, jaringan: sim, berkas });
  m.ctx.bacaMasterRekap = () => master;
  if (ctxUbah) ctxUbah(m.ctx);
  let lempar = null;
  let hasil = null;
  try { hasil = paksa ? m.ctx.sinkronkanMateriPaksa() : m.ctx.sinkronkanMateri(); } catch (e) { lempar = e.message; }
  return { ...m, lempar, hasil };
}

const tigaMapel = (t) => ({ 'B. Indonesia': t, Matematika: t, IPA: t });

{
  /* AKTIFKAN_MATERI = false: tidak membaca, tidak mengirim. */
  const berkas = { f6: tigaMapel(sheetMapel({ nis: nisUji(2), baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 80] }] })) };
  const sim = serverSim();
  const r = jalankanSinkron({ berkas, master: masterUji({ 6: nisUji(2) }), sim, aktif: false });
  periksa('AKTIFKAN_MATERI = false: melempar pesan jelas', r.lempar !== null && r.lempar.includes('AKTIFKAN_MATERI'));
  periksa('...tidak membuka satu pun file dan tidak mengirim apa pun', r.dibuka.length === 0 && sim.log.length === 0);
}
{
  /* Satu kelas utuh: semua terkirim, sapu sesudah paket. */
  const nis = nisUji(25);
  const berkas = { f6: tigaMapel(sheetMapel({ nis, baris: [
    { tgl: 1, bulan: 'Juli', materi: 'A', sel: nis.map(() => 80) },
    { tgl: 2, bulan: 'Juli', materi: 'B', sel: nis.map(() => 90) },
  ] })) };
  const sim = serverSim({ dihapus: 7 });
  const r = jalankanSinkron({ berkas, master: masterUji({ 6: nis }), sim });
  periksa('kelas bersih: tidak melempar', r.lempar === null, r.lempar || '');
  const paket = paketMateri(sim);
  const baris = paket.flatMap((p) => p.body.data);
  periksa('150 baris terkirim (25 siswa x 2 materi x 3 mapel)', baris.length === 150);
  periksa('NIS dikirim bergelar sekolah (SDYFK-1001), kelas_id dari database',
    baris.every((b) => /^SDYFK-\d+$/.test(b.nis) && b.kelas_id === 100));
  periksa('onConflict = kelas_id,nis,mapel,baris_sheet', paket.every((p) => p.body.onConflict === 'kelas_id,nis,mapel,baris_sheet'));
  periksa('semua baris membawa disinkron_pada yang SAMA (penanda sapu)', new Set(baris.map((b) => b.disinkron_pada)).size === 1);
  periksa('kunci rahasia dikirim di header', sim.log.every((x) => x.secret === 'ISI_DENGAN_KUNCI_RAHASIA_YANG_SAMA_DENGAN_VERCEL'));
  const sapu = sapuDipanggil(sim);
  periksa('sapu dipanggil sekali, SESUDAH semua paket',
    sapu.length === 1 && sim.log.indexOf(sapu[0]) > sim.log.indexOf(paket[paket.length - 1]));
  periksa('sapu membawa kelas_id, sebelum = penanda yang sama, jumlah_baru = 150, tanpa paksa',
    sapu[0].body.kelas_id === 100 && sapu[0].body.sebelum === baris[0].disinkron_pada &&
    sapu[0].body.jumlah_baru === 150 && !('paksa' in sapu[0].body));
  periksa('ringkasan menyebut baris yang disapu', r.dialog[0].includes('7 baris lama disapu'));
  periksa('tidak ada permintaan ke tabel lain selain sekolah, kelas, nilai_materi, dan sapu',
    sim.log.every((x) => x.body.aksi === 'sapu_materi' || ['sekolah', 'kelas', 'nilai_materi'].includes(x.body.tabel)));
}
{
  /* Paket 400 baris. */
  const nis = nisUji(25);
  const banyak = sheetMapel({ nis, baris: Array.from({ length: 12 }, (_, i) => ({ tgl: 1 + i, bulan: 'Juli', materi: 'M' + i, sel: nis.map(() => 80) })) });
  const sim = serverSim();
  jalankanSinkron({ berkas: { f6: tigaMapel(banyak) }, master: masterUji({ 6: nis }), sim });
  const ukuran = paketMateri(sim).map((p) => p.body.data.length);
  periksa('900 baris dikirim bertahap 400+400+100', ukuran.join() === '400,400,100', ukuran.join());
}
{
  /* Satu paket gagal: sapu TIDAK dipanggil untuk kelas itu; kelas lain jalan; melempar di akhir. */
  const nis = nisUji(3);
  const dua = (kelasNis) => sheetMapel({ nis: kelasNis, baris: [{ bulan: 'Juli', materi: 'A', sel: kelasNis.map(() => 80) }] });
  const berkas = { f1: tigaMapel(dua(nisUji(3, 1001))), f2: tigaMapel(dua(nisUji(3, 2001))) };
  const master = masterUji({ 1: nisUji(3, 1001), 2: nisUji(3, 2001) });
  const sim = serverSim({ gagalPaket: (body) => body.data[0].kelas_id === 100 });
  const r = jalankanSinkron({ berkas, master, sim });
  periksa('paket kelas 1 gagal: seluruh sinkron melempar di akhir', r.lempar !== null && r.lempar.includes('[GAGAL] Materi kelas 1'));
  periksa('...kelas 2 tetap diproses dan dilaporkan OK', r.lempar.includes('[OK]   Materi kelas 2'));
  const sapu = sapuDipanggil(sim);
  periksa('sapu TIDAK dipanggil untuk kelas yang paketnya gagal; hanya kelas 2',
    sapu.length === 1 && sapu[0].body.kelas_id === 101);
  periksa('pesan galat membawa sebab dari server', r.lempar.includes('paket gagal (simulasi)'));
}
{
  /* Batch kedua gagal (paket 400 baris): tidak ada sapu sama sekali. */
  const nis = nisUji(25);
  const banyak = sheetMapel({ nis, baris: Array.from({ length: 12 }, (_, i) => ({ tgl: 1 + i, bulan: 'Juli', materi: 'M' + i, sel: nis.map(() => 80) })) });
  const sim = serverSim({ gagalPaket: (_b, ke) => ke === 2 });
  const r = jalankanSinkron({ berkas: { f6: tigaMapel(banyak) }, master: masterUji({ 6: nis }), sim });
  periksa('batch ke-2 gagal: tidak ada sapu', r.lempar !== null && sapuDipanggil(sim).length === 0);
}
{
  /* Sapu ditolak server (409): kelas ditandai gagal, sinkron melempar. */
  const berkas = { f6: tigaMapel(sheetMapel({ nis: nisUji(2), baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 80] }] })) };
  const sim = serverSim({ sapuStatus: 409 });
  const r = jalankanSinkron({ berkas, master: masterUji({ 6: nisUji(2) }), sim });
  periksa('sapu ditolak (409): kelas gagal dan melempar dengan alasan server',
    r.lempar !== null && r.lempar.includes('HTTP 409') && r.lempar.includes('[GAGAL] Materi kelas 6'));
}
{
  /* Nol baris: sapu tidak dicoba tanpa paksa; dengan paksa dikirim. */
  const kosong = sheetMapel({ nis: nisUji(2), baris: [] });
  const sim1 = serverSim();
  const r1 = jalankanSinkron({ berkas: { f6: tigaMapel(kosong) }, master: masterUji({ 6: nisUji(2) }), sim: sim1 });
  periksa('0 baris tanpa paksa: sapu tidak dikirim, bukan galat', r1.lempar === null && sapuDipanggil(sim1).length === 0 && r1.dialog[0].includes('sapu dilewati'));
  const sim2 = serverSim();
  jalankanSinkron({ berkas: { f6: tigaMapel(kosong) }, master: masterUji({ 6: nisUji(2) }), sim: sim2, paksa: true });
  const sapu2 = sapuDipanggil(sim2);
  periksa('0 baris dengan menu paksa: sapu dikirim dengan paksa:true', sapu2.length === 1 && sapu2[0].body.paksa === true && sapu2[0].body.jumlah_baru === 0);
  const sim3 = serverSim();
  jalankanSinkron({ berkas: { f6: tigaMapel(sheetMapel({ nis: nisUji(2), baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 80] }] })) }, master: masterUji({ 6: nisUji(2) }), sim: sim3, paksa: true });
  periksa('menu paksa mengirim paksa:true juga pada sinkron biasa', sapuDipanggil(sim3)[0].body.paksa === true);
}
{
  /* NIS di luar roster dilewati; paket lain tetap terkirim. */
  const berkas = { f6: tigaMapel(sheetMapel({ nis: [1001, 1002, 1003], baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 81, 82] }] })) };
  const master = masterUji({ 6: [1001, 1003] });   // 1002 tidak ada di roster Master
  const sim = serverSim();
  const r = jalankanSinkron({ berkas, master, sim });
  const baris = paketMateri(sim).flatMap((p) => p.body.data);
  periksa('NIS di luar roster tidak dikirim (cegah galat FK satu paket)', !baris.some((b) => b.nis === 'SDYFK-1002') && baris.length === 6);
  periksa('...paket lain tetap terkirim dan sinkron tidak gagal', baris.some((b) => b.nis === 'SDYFK-1001') && r.lempar === null);
  periksa('...dan dilaporkan di ringkasan', r.dialog[0].includes('1 NIS di luar roster Master dilewati: 1002'));
}
{
  /* Kolom tanpa NIS tidak menggagalkan paket lain. */
  const berkas = { f6: tigaMapel(sheetMapel({ nis: [1001, '', 1003], nama: ['A', 'Tanpa NIS', 'C'], baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 77, 82] }] })) };
  const sim = serverSim();
  const r = jalankanSinkron({ berkas, master: masterUji({ 6: [1001, 1003] }), sim });
  const baris = paketMateri(sim).flatMap((p) => p.body.data);
  periksa('kolom tanpa NIS: paket lain terkirim dan tidak ada galat', baris.length === 6 && r.lempar === null);
}
{
  /* Kelas di FILE_KELAS yang tidak ada di Master: gagal bernama; file tak terbuka; sheet hilang. */
  const berkas = { f6: tigaMapel(sheetMapel({ nis: nisUji(2), baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 80] }] })) };
  const sim = serverSim();
  const r = jalankanSinkron({ berkas, master: masterUji({ 6: nisUji(2) }), sim, kelas: { 6: 'f6', 7: 'f7', 8: 'f6x' } });
  periksa('kelas tanpa Master dan file tak terbuka: gagal bernama, kelas sehat tetap OK',
    r.lempar.includes('Kelas 7 ada di FILE_KELAS tetapi tidak ada di Master') && r.lempar.includes('[OK]   Materi kelas 6'));
  const tanpaSheet = { f6: { 'B. Indonesia': sheetMapel({ nis: nisUji(1), baris: [] }), Matematika: sheetMapel({ nis: nisUji(1), baris: [] }) } };
  const sim2 = serverSim();
  const r2 = jalankanSinkron({ berkas: tanpaSheet, master: masterUji({ 6: nisUji(1) }), sim: sim2 });
  periksa('sheet IPA hilang: kelas gagal bernama, tidak ada paket dan tidak ada sapu',
    r2.lempar.includes('sheet "IPA" tidak ditemukan') && paketMateri(sim2).length === 0 && sapuDipanggil(sim2).length === 0);
  const sim3 = serverSim();
  const r3 = jalankanSinkron({ berkas: { f6: { 'B. Indonesia': sheetMapel({ nis: nisUji(1), baris: [] }), Matematika: [['rusak']], IPA: sheetMapel({ nis: nisUji(1), baris: [] }) } }, master: masterUji({ 6: nisUji(1) }), sim: sim3 });
  periksa('header Matematika berubah: kelas gagal bernama, tidak ada sapu',
    r3.lempar.includes('kelas 6') && r3.lempar.includes('Matematika') && sapuDipanggil(sim3).length === 0);
}
{
  /* Batas waktu 4,5 menit: berhenti rapi, melapor yang belum, dan melempar. */
  const dua = (a) => tigaMapel(sheetMapel({ nis: nisUji(2, a), baris: [{ bulan: 'Juli', materi: 'A', sel: [80, 80] }] }));
  const berkas = { f1: dua(1001), f2: dua(2001), f3: dua(3001) };
  const master = masterUji({ 1: nisUji(2, 1001), 2: nisUji(2, 2001), 3: nisUji(2, 3001) });
  const sim = serverSim();
  let jam = 0;
  const r = jalankanSinkron({
    berkas, master, sim,
    ctxUbah: (ctx) => {
      ctx.sekarangMs = () => jam;
      const asli = ctx.prosesMateriKelas;
      ctx.prosesMateriKelas = (...a) => { const h = asli(...a); jam += 200000; return h; };   // 200 dtk per kelas
    },
  });
  periksa('lewat 4,5 menit: kelas 3 tidak diproses dan disebut belum diproses',
    r.lempar !== null && r.lempar.includes('belum diproses 3') && !r.lempar.includes('Materi kelas 3'));
  periksa('...kelas 1 dan 2 selesai OK', r.lempar.includes('Materi kelas 1') && r.lempar.includes('Materi kelas 2'));
  periksa('...sinkron tidak mengirim apa pun untuk kelas yang belum', paketMateri(sim).every((p) => p.body.data[0].kelas_id !== 102));
}
{
  /* Kegagalan persiapan (Master tak terbaca): melempar, tidak membuka file. */
  const sim = serverSim();
  const r = jalankanSinkron({
    berkas: { f6: tigaMapel(sheetMapel({ nis: nisUji(1), baris: [] })) }, master: null, sim,
    ctxUbah: (ctx) => { ctx.bacaMasterRekap = () => { throw new Error('IMPORTRANGE putus'); }; },
  });
  periksa('Master tak terbaca: melempar dan menyebut sebabnya; tidak ada paket', r.lempar !== null && r.lempar.includes('IMPORTRANGE putus') && paketMateri(sim).length === 0);
}

/* --- Putar ulang seluruh permintaan klien ke rute /api/sync yang sungguhan --- */
console.log('\n--- C. permintaan klien diputar ulang ke rute /api/sync ---');
{
  const hook = `
export async function resolve(spesifier, konteks, lanjut) {
  if (spesifier === '@/lib/supabase-server') {
    return { url: 'data:text/javascript,export const supabaseServer = () => globalThis.__dbPalsu;', shortCircuit: true };
  }
  if (spesifier === 'next/server') {
    return { url: 'data:text/javascript,' + encodeURIComponent(
      'export const NextResponse = { json: (isi, opsi = {}) => ({ status: (opsi && opsi.status) || 200, isi }) };'), shortCircuit: true };
  }
  if (spesifier.startsWith('@/')) {
    return lanjut(new URL('../' + spesifier.slice(2) + '.js', ${JSON.stringify(import.meta.url)}).href, konteks);
  }
  return lanjut(spesifier, konteks);
}`;
  register('data:text/javascript,' + encodeURIComponent(hook));
  const { POST } = await import('../app/api/sync/route.js');

  /** Basis data di memori: cukup untuk upsert, hitung, hapus, dan pembacaan sederhana. */
  function dbMemori(tabel) {
    let urut = 5000;
    return {
      tabel,
      from(nama) {
        tabel[nama] = tabel[nama] || [];
        const q = { saring: [], op: 'select', head: false, hitung: false, isi: null, konflik: null };
        const lolos = (b) => q.saring.every((f) => f(b));
        const api = {
          select(_k, opsi) { if (q.op !== 'upsert') { q.head = !!(opsi && opsi.head); q.hitung = !!(opsi && opsi.count); } return api; },
          eq(k, v) { q.saring.push((b) => String(b[k]) === String(v)); return api; },
          in(k, l) { q.saring.push((b) => l.map(String).includes(String(b[k]))); return api; },
          lt(k, v) { q.saring.push((b) => new Date(b[k]).getTime() < new Date(v).getTime()); return api; },
          upsert(data, opsi) { q.op = 'upsert'; q.isi = data; q.konflik = opsi.onConflict.split(','); return api; },
          delete(opsi) { q.op = 'delete'; q.hitung = !!(opsi && opsi.count); return api; },
          maybeSingle() { return Promise.resolve({ data: tabel[nama].filter(lolos)[0] ?? null, error: null }); },
          then(selesai, tolak) {
            let hasil;
            if (q.op === 'upsert') {
              const kena = q.isi.map((baru) => {
                const ada = tabel[nama].find((b) => q.konflik.every((k) => String(b[k]) === String(baru[k])));
                if (ada) { Object.assign(ada, baru); return ada; }
                const b = { id: ++urut, ...baru };
                tabel[nama].push(b);
                return b;
              });
              hasil = { data: kena, error: null };
            } else if (q.op === 'delete') {
              const hapus = tabel[nama].filter(lolos);
              tabel[nama] = tabel[nama].filter((b) => !hapus.includes(b));
              hasil = { count: q.hitung ? hapus.length : null, error: null };
            } else {
              const baris = tabel[nama].filter(lolos);
              hasil = { data: q.head ? null : baris, count: q.hitung ? baris.length : null, error: null };
            }
            return Promise.resolve(hasil).then(selesai, tolak);
          },
        };
        return api;
      },
    };
  }

  process.env.SYNC_SECRETS = JSON.stringify({ SDYFK: 'kunci-sdyfk' });
  process.env.SYNC_SHARED_SECRET = '';
  const putar = async (permintaan, db) => {
    globalThis.__dbPalsu = db;
    const hasil = [];
    for (const p of permintaan) {
      hasil.push(await POST({
        headers: { get: (n) => (n === 'x-sync-secret' ? 'kunci-sdyfk' : null) },
        json: async () => p.body,
      }));
    }
    return hasil;
  };

  /* Sinkron biasa dua kali: yang kedua kehilangan satu materi; sheet berubah; sapu bekerja. */
  const nis = nisUji(25);
  const awal = [
    { tgl: 1, bulan: 'Juli', materi: 'A', sel: nis.map(() => 80) },
    { tgl: 2, bulan: 'Juli', materi: 'B', sel: nis.map(() => 90) },
    { tgl: 3, bulan: 'Juli', materi: 'C', sel: nis.map(() => 70) },
  ];
  const db = dbMemori({
    sekolah: [{ id: 1, kode: 'SDYFK' }],
    kelas: [{ id: 100, sekolah_id: 1, tahun_ajaran: '2026-2027', nama_kelas: '6' }],
  });
  const master = masterUji({ 6: nis });

  const sim1 = serverSim();
  const r1 = jalankanSinkron({ berkas: { f6: tigaMapel(sheetMapel({ nis, baris: awal })) }, master, sim: sim1 });
  const hasil1 = await putar(sim1.log, db);
  periksa('putaran 1: setiap permintaan klien diterima rute (tak ada 4xx/5xx)', hasil1.every((h) => h.status === 200), hasil1.map((h) => h.status).join());
  periksa('putaran 1: 225 baris materi tersimpan (25 x 3 materi x 3 mapel)', db.tabel.nilai_materi.length === 225, String(db.tabel.nilai_materi.length));
  periksa('putaran 1: tidak ada yang disapu', hasil1[hasil1.length - 1].isi.dihapus === 0);

  /* Tulis ulang: sama persis -> tidak menggandakan baris. */
  const sim1b = serverSim();
  jalankanSinkron({ berkas: { f6: tigaMapel(sheetMapel({ nis, baris: awal })) }, master, sim: sim1b });
  await putar(sim1b.log, db);
  periksa('sinkron ulang yang sama: tetap 225 baris (upsert, tidak menggandakan)', db.tabel.nilai_materi.length === 225);

  /* Guru menghapus materi C: 75 baris tidak tersentuh dan disapu (75/225 = di bawah separuh? tidak: 150 baru >= 50%). */
  const sim2 = serverSim();
  await new Promise((r) => setTimeout(r, 5));   // pastikan penanda waktu putaran 2 lebih baru
  jalankanSinkron({ berkas: { f6: tigaMapel(sheetMapel({ nis, baris: awal.slice(0, 2) })) }, master, sim: sim2 });
  const hasil2 = await putar(sim2.log, db);
  periksa('putaran 2 (materi C dihapus guru): sapu membuang 75 baris lama', hasil2[hasil2.length - 1].status === 200 && hasil2[hasil2.length - 1].isi.dihapus === 75, JSON.stringify(hasil2[hasil2.length - 1].isi));
  periksa('...sisa 150 baris, semuanya dari putaran terbaru', db.tabel.nilai_materi.length === 150 && db.tabel.nilai_materi.every((b) => b.baris_sheet <= 8));

  /* Sheet gagal terbaca separuh: baris baru 10 dari 150 -> sapu DITOLAK 409 dan tidak ada yang hilang. */
  const sim3 = serverSim();
  await new Promise((r) => setTimeout(r, 5));
  const nisSedikit = nis.slice(0, 5);
  jalankanSinkron({ berkas: { f6: tigaMapel(sheetMapel({ nis: nisSedikit, baris: [awal[0]].map((b) => ({ ...b, sel: nisSedikit.map(() => 80) })) })) }, master, sim: sim3 });
  const hasil3 = await putar(sim3.log, db);
  const sapu3 = hasil3[hasil3.length - 1];
  periksa('baris baru kurang dari separuh yang ada: sapu ditolak 409 oleh server sungguhan', sapu3.status === 409, sapu3.isi && sapu3.isi.error ? sapu3.isi.error.slice(0, 70) : '');
  periksa('...dan TIDAK ADA yang dihapus (datanya masih 150 + yang baru ditimpa)', db.tabel.nilai_materi.length === 150);

  /* Menu paksa melewati pengaman. */
  const sim4 = serverSim();
  await new Promise((r) => setTimeout(r, 5));
  jalankanSinkron({ berkas: { f6: tigaMapel(sheetMapel({ nis: nisSedikit, baris: [awal[0]].map((b) => ({ ...b, sel: nisSedikit.map(() => 80) })) })) }, master, sim: sim4, paksa: true });
  const hasil4 = await putar(sim4.log, db);
  periksa('menu paksa: sapu diterima server dan pengurangan besar terjadi',
    hasil4[hasil4.length - 1].status === 200 && db.tabel.nilai_materi.length === 15, String(db.tabel.nilai_materi.length));
}

/* ================================================================ D */
console.log('\n--- D. sync-pg.js tidak memuat pembaca materi ---');
{
  const pg = readFileSync(new URL('../sync-pg.js', import.meta.url), 'utf8');
  const ctx = {
    Logger: { log() {} },
    SpreadsheetApp: { getUi: () => ({ createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }) }) },
  };
  vm.createContext(ctx);
  vm.runInContext(pg, ctx);
  const nama = ['bacaMateriDariTabel', 'rekonsiliasiMateri', 'sinkronkanMateri', 'sinkronkanMateriPaksa',
    'cekKesehatanMateri', 'kirimSapuMateri', 'bacaMateriKelas', 'prosesMateriKelas'];
  periksa('sync-pg.js tidak mendefinisikan satu pun fungsi materi', nama.every((n) => typeof ctx[n] === 'undefined'));
  const peta = vm.runInContext("typeof AKTIFKAN_MATERI + typeof FILE_KELAS + typeof SHEET_MATERI", ctx);
  periksa('sync-pg.js tidak memuat konfigurasi materi', peta === 'undefinedundefinedundefined');
  periksa('sync-pg.js memuat komentar pengecualian tertulis', pg.includes('PENGECUALIAN TERTULIS') && pg.includes('nilai_materi'));
  const menu = [];
  vm.runInContext('onOpen()', Object.assign(ctx, {
    SpreadsheetApp: { getUi: () => ({ createMenu: () => ({ addItem(t) { menu.push(t); return this; }, addSeparator() { return this; }, addToUi() {} }) }) },
  }));
  periksa('menu sync-pg.js tidak menawarkan materi', !menu.some((t) => /materi/i.test(t)));
}

console.log('\n--- D. migrasi/010-nilai-materi.sql di Postgres sungguhan ---');
{
  const SQL = readFileSync(new URL('../migrasi/010-nilai-materi.sql', import.meta.url), 'utf8');
  const migrasi009 = readFileSync(new URL('../migrasi/009-pengerasan-keamanan.sql', import.meta.url), 'utf8');
  const migrasi001 = readFileSync(new URL('../migrasi/001-multi-sekolah.sql', import.meta.url), 'utf8');
  const migrasi002 = readFileSync(new URL('../migrasi/002-cakupan-jenjang.sql', import.meta.url), 'utf8');

  const potong = (berkas, awal, akhirTanda, tambah = 0) => {
    const a = berkas.indexOf(awal);
    if (a === -1) throw new Error('tidak ditemukan: ' + awal);
    const b = berkas.indexOf(akhirTanda, a);
    if (b === -1) throw new Error('akhir tidak ditemukan: ' + akhirTanda);
    return berkas.slice(a, b + tambah);
  };

  const cariBin = () => ['/usr/lib/postgresql/16/bin', '/usr/lib/postgresql/15/bin', '/usr/local/bin']
    .find((j) => existsSync(join(j, 'initdb'))) || null;

  const bin = cariBin();
  let pg = null;
  if (bin) {
    const akar = mkdtempSync(join(tmpdir(), 'pg-materi-'));
    const data = join(akar, 'data');
    const sebagai = process.getuid && process.getuid() === 0 ? 'postgres' : null;
    const jalan = (perintah) => {
      const h = sebagai
        ? spawnSync('su', [sebagai, '-s', '/bin/sh', '-c', `PATH=${bin}:$PATH ${perintah}`], { encoding: 'utf8' })
        : spawnSync('/bin/sh', ['-c', `PATH=${bin}:$PATH ${perintah}`], { encoding: 'utf8' });
      return h.status === 0;
    };
    if (sebagai) spawnSync('chown', ['-R', `${sebagai}:${sebagai}`, akar]);
    if (jalan(`initdb -D ${data} -U postgres --auth=trust`) &&
        jalan(`pg_ctl -D ${data} -o '-p 55433 -k ${akar} -c listen_addresses=' -l ${akar}/log start`)) {
      pg = {
        sql(teks, { galat = false } = {}) {
          const berkas = join(akar, 'perintah.sql');
          writeFileSync(berkas, teks);
          if (sebagai) spawnSync('chmod', ['644', berkas]);
          const h = spawnSync(join(bin, 'psql'),
            ['-h', akar, '-p', '55433', '-U', 'postgres', '-tAq', '-v', 'ON_ERROR_STOP=1', '-f', berkas], { encoding: 'utf8' });
          if (galat) return { ok: h.status === 0, keluar: (h.stdout || '') + (h.stderr || '') };
          if (h.status !== 0) throw new Error(h.stderr || h.stdout);
          return (h.stdout || '').trim();
        },
        matikan() { jalan(`pg_ctl -D ${data} -m immediate stop`); rmSync(akar, { recursive: true, force: true }); },
      };
    }
  }

  if (!pg) {
    console.log('LEWAT Postgres tidak tersedia, migrasi 010 tidak diuji.\n      Pasang paket "postgresql-16" untuk menjalankannya.');
  } else {
    try {
      /* Prasyarat minimal: tabel dan fungsi RLS dipotong LANGSUNG dari migrasi
         yang dikirim, bukan ditiru ulang. */
      pg.sql(`
        CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
        CREATE SCHEMA auth;
        CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $f$
          SELECT jsonb_build_object('email', current_setting('uji.email', true)); $f$;
        GRANT USAGE ON SCHEMA auth TO anon, authenticated;
        GRANT EXECUTE ON FUNCTION auth.jwt() TO anon, authenticated;
        CREATE TABLE sekolah (id BIGSERIAL PRIMARY KEY, kode TEXT, nama TEXT, area TEXT, jenjang TEXT);
        CREATE TABLE users_access (email TEXT PRIMARY KEY, role TEXT, sekolah_id BIGINT,
          nama_kelas TEXT, cakupan_jenjang VARCHAR(60));
        CREATE TABLE siswa (nis VARCHAR(50) PRIMARY KEY, sekolah_id BIGINT, nama_lengkap TEXT);
        CREATE TABLE kelas (id BIGSERIAL PRIMARY KEY, sekolah_id BIGINT, tahun_ajaran TEXT, nama_kelas TEXT);
        CREATE TABLE penempatan (nis VARCHAR(50), kelas_id BIGINT);
        ALTER TABLE kelas ENABLE ROW LEVEL SECURITY;
        ${potong(migrasi002, 'CREATE OR REPLACE FUNCTION sekolah_yang_boleh()', '\n$$;', 4)}
        ${potong(migrasi001, 'CREATE OR REPLACE FUNCTION is_kepala_sekolah()', '\n$$;', 4)}
        ${potong(migrasi001, 'CREATE OR REPLACE FUNCTION kelas_yang_diampu()', '\n$$;', 4)}
        ${potong(migrasi001, 'CREATE POLICY baca_kelas ON kelas', ');\n', 3)}
        ${potong(migrasi009, 'CREATE OR REPLACE FUNCTION tolak_lintas_sekolah()', '\nEND $$;', 8)}
        GRANT SELECT ON sekolah, users_access, siswa, kelas, penempatan TO anon, authenticated;
        INSERT INTO sekolah (id, kode, nama, area, jenjang) VALUES
          (1, 'SDA', 'SD A', 'Area', 'SD'), (2, 'SDB', 'SD B', 'Area', 'SD');
        INSERT INTO kelas (id, sekolah_id, tahun_ajaran, nama_kelas) VALUES
          (10, 1, '2026-2027', '1A'), (11, 1, '2026-2027', '1B'), (20, 2, '2026-2027', '1A');
        INSERT INTO siswa VALUES ('SDA-1', 1, 'Siswa Satu'), ('SDA-2', 1, 'Siswa Dua'), ('SDB-1', 2, 'Siswa Tiga');
        INSERT INTO users_access VALUES
          ('wali.a@x', 'wali_kelas', 1, '1A', NULL), ('wali.b@x', 'wali_kelas', 1, '1B', NULL),
          ('kepsek.a@x', 'kepala_sekolah', 1, NULL, NULL), ('kepsek.b@x', 'kepala_sekolah', 2, NULL, NULL);
      `);

      /* Migrasi dijalankan dua kali: harus aman diulang. */
      pg.sql(SQL);
      const ulang = pg.sql(SQL, { galat: true });
      periksa('migrasi 010 berhasil dijalankan', true);
      periksa('migrasi 010 aman diulang (kedua kali tanpa galat)', ulang.ok, ulang.ok ? '' : ulang.keluar.slice(0, 120));

      const cobaTulis = (sqlTulis) => pg.sql(sqlTulis, { galat: true });
      const masuk = (nis, kelas, mapel, baris, nilai, status) =>
        `INSERT INTO nilai_materi (nis, kelas_id, mapel, baris_sheet, bulan, urutan_bulan, nilai, status) VALUES ` +
        `('${nis}', ${kelas}, '${mapel}', ${baris}, 'Juli', 1, ${nilai}, ${status});`;

      periksa('baris bernilai sah diterima', cobaTulis(masuk('SDA-1', 10, 'b_indo', 7, 85, 'NULL')).ok);
      periksa('baris berstatus izin sah diterima', cobaTulis(masuk('SDA-1', 10, 'b_indo', 8, 'NULL', "'izin'")).ok);
      const nilaiDanStatus = cobaTulis(masuk('SDA-1', 10, 'b_indo', 9, 85, "'izin'"));
      periksa('CHECK ck_nilai_atau_status: nilai DAN status ditolak', !nilaiDanStatus.ok && nilaiDanStatus.keluar.includes('ck_nilai_atau_status'));
      const tanpaKeduanya = cobaTulis(masuk('SDA-1', 10, 'b_indo', 9, 'NULL', 'NULL'));
      periksa('CHECK ck_nilai_atau_status: tanpa nilai dan tanpa status ditolak', !tanpaKeduanya.ok && tanpaKeduanya.keluar.includes('ck_nilai_atau_status'));
      const kembar = cobaTulis(masuk('SDA-1', 10, 'b_indo', 7, 70, 'NULL'));
      periksa('UNIQUE uq_nilai_materi: (kelas, nis, mapel, baris) kembar ditolak', !kembar.ok && kembar.keluar.includes('uq_nilai_materi'));
      periksa('mapel yang sama di baris lain, atau mapel lain di baris sama: diterima',
        cobaTulis(masuk('SDA-1', 10, 'mtk', 7, 70, 'NULL')).ok && cobaTulis(masuk('SDA-1', 10, 'b_indo', 10, 70, 'NULL')).ok);
      periksa('CHECK: nilai 101 ditolak', !cobaTulis(masuk('SDA-2', 10, 'ipa', 7, 101, 'NULL')).ok);
      periksa('CHECK: baris_sheet 6 ditolak (data mulai baris 7)', !cobaTulis(masuk('SDA-2', 10, 'ipa', 6, 80, 'NULL')).ok);
      periksa('CHECK: mapel tak dikenal ditolak', !cobaTulis(masuk('SDA-2', 10, 'pai', 7, 80, 'NULL')).ok);
      periksa('CHECK: status tak dikenal ditolak', !cobaTulis(masuk('SDA-2', 10, 'ipa', 7, 'NULL', "'alpa'")).ok);
      periksa('CHECK: tanggal 32 ditolak', !cobaTulis(
        "INSERT INTO nilai_materi (nis,kelas_id,mapel,baris_sheet,bulan,urutan_bulan,tanggal,nilai) VALUES ('SDA-2',10,'ipa',7,'Juli',1,32,80);").ok);
      periksa('CHECK: urutan_bulan 13 ditolak', !cobaTulis(
        "INSERT INTO nilai_materi (nis,kelas_id,mapel,baris_sheet,bulan,urutan_bulan,nilai) VALUES ('SDA-2',10,'ipa',7,'Juli',13,80);").ok);
      periksa('nama_materi sangat panjang (TEXT) diterima, tidak ditolak', cobaTulis(
        `INSERT INTO nilai_materi (nis,kelas_id,mapel,baris_sheet,bulan,urutan_bulan,nama_materi,nilai) VALUES ('SDA-2',10,'ipa',20,'Juli',1,'${'x'.repeat(5000)}',80);`).ok);

      const lintas = cobaTulis(masuk('SDB-1', 10, 'b_indo', 30, 80, 'NULL'));
      periksa('pemicu lintas sekolah: siswa sekolah B di kelas sekolah A ditolak', !lintas.ok && lintas.keluar.includes('berbeda'), lintas.keluar.slice(0, 80));
      periksa('...siswa dan kelas satu sekolah tetap diterima', cobaTulis(masuk('SDB-1', 20, 'b_indo', 30, 80, 'NULL')).ok);

      /* RLS: tiap peran melihat baris sesuai kelasnya. */
      pg.sql(masuk('SDA-2', 11, 'mtk', 7, 66, 'NULL'));
      const lihat = (email, peran = 'authenticated') => pg.sql(
        `SET ROLE ${peran}; SET uji.email = '${email}';\n` +
        `SELECT coalesce(string_agg(DISTINCT kelas_id::text, ',' ORDER BY kelas_id::text), '') FROM nilai_materi;`
      ).split('\n').pop().trim();
      periksa('RLS: wali kelas 1A hanya melihat kelas 10 (bukan 1B, bukan sekolah lain)', lihat('wali.a@x') === '10', lihat('wali.a@x'));
      periksa('RLS: wali kelas 1B hanya melihat kelas 11', lihat('wali.b@x') === '11', lihat('wali.b@x'));
      periksa('RLS: kepala sekolah A melihat kelas 10 dan 11, bukan 20', lihat('kepsek.a@x') === '10,11', lihat('kepsek.a@x'));
      periksa('RLS: kepala sekolah B hanya kelas 20', lihat('kepsek.b@x') === '20', lihat('kepsek.b@x'));
      periksa('RLS: pengguna tak dikenal tidak melihat apa pun', lihat('orang.asing@x') === '');
      periksa('RLS: anon tanpa login tidak melihat apa pun', lihat('', 'anon') === '');

      for (const [peran, perintah] of [
        ['authenticated', `INSERT INTO nilai_materi (nis,kelas_id,mapel,baris_sheet,bulan,urutan_bulan,nilai) VALUES ('SDA-1',10,'ipa',99,'Juli',1,80)`],
        ['authenticated', `UPDATE nilai_materi SET nilai = 1`],
        ['authenticated', `DELETE FROM nilai_materi`],
        ['anon', `DELETE FROM nilai_materi`],
        ['authenticated', `TRUNCATE nilai_materi`],
      ]) {
        const h = pg.sql(`SET ROLE ${peran}; SET uji.email = 'kepsek.a@x'; ${perintah};`, { galat: true });
        periksa(`peramban (${peran}) tidak bisa menulis: ${perintah.split(' ').slice(0, 3).join(' ')}`, !h.ok && /permission denied/.test(h.keluar), h.keluar.slice(0, 60));
      }
      periksa('hapus kelas ikut menghapus baris (ON DELETE CASCADE)',
        pg.sql(`DELETE FROM kelas WHERE id = 11; SELECT count(*) FROM nilai_materi WHERE kelas_id = 11;`).split('\n').pop().trim() === '0');

      /* ---- migrasi 011: view kerangka_materi (F6-1) ----
         Ditambahkan di blok yang sama karena memakai tabel, peran, dan RLS
         yang sudah dibangun di atas. Kasus 010 di atas tidak diubah. */
      const SQL011 = readFileSync(new URL('../migrasi/011-kerangka-materi.sql', import.meta.url), 'utf8');
      pg.sql(SQL011);
      const ulang011 = pg.sql(SQL011, { galat: true });
      periksa('migrasi 011 berhasil dan aman diulang', ulang011.ok, ulang011.ok ? '' : ulang011.keluar.slice(0, 120));

      const kolomView = pg.sql(`SELECT string_agg(column_name, ',' ORDER BY ordinal_position)
        FROM information_schema.columns WHERE table_schema='public' AND table_name='kerangka_materi';`);
      periksa('view kerangka_materi: persis tujuh kolom, tanpa nis/nilai/status',
        kolomView === 'kelas_id,mapel,bulan,urutan_bulan,baris_sheet,nama_materi,tanggal', kolomView);
      periksa('view memakai security_invoker',
        pg.sql(`SELECT coalesce(reloptions::text,'') FROM pg_class WHERE oid='public.kerangka_materi'::regclass;`).includes('security_invoker=true'));
      periksa('tidak ada hak anon/authenticated/PUBLIC atas view (0 baris)',
        pg.sql(`SELECT count(*) FROM information_schema.role_table_grants
                 WHERE table_schema='public' AND table_name='kerangka_materi'
                   AND grantee IN ('anon','authenticated','PUBLIC');`) === '0');
      for (const peran of ['anon', 'authenticated']) {
        const h = pg.sql(`SET ROLE ${peran}; SET uji.email = 'kepsek.a@x'; SELECT * FROM kerangka_materi;`, { galat: true });
        periksa(`peramban (${peran}) tidak bisa membaca view`, !h.ok && /permission denied/.test(h.keluar), h.keluar.slice(0, 60));
      }

      /* Satu penilaian = satu baris view, berapa pun siswanya. */
      // Kelas 11 dihapus oleh uji CASCADE di atas; dibuat lagi untuk uji RLS view.
      pg.sql(`INSERT INTO kelas (id, sekolah_id, tahun_ajaran, nama_kelas) VALUES (11, 1, '2026-2027', '1B');
              INSERT INTO nilai_materi (nis,kelas_id,mapel,baris_sheet,bulan,urutan_bulan,nilai)
              VALUES ('SDA-2',10,'b_indo',7,'Juli',1,60), ('SDA-2',11,'mtk',8,'Juli',1,50);`);
      const hitung = (kelas, mapel, baris) => pg.sql(
        `SELECT count(*) FROM kerangka_materi WHERE kelas_id=${kelas} AND mapel='${mapel}' AND baris_sheet=${baris};`);
      periksa('dua siswa menilai baris yang sama: kerangka tetap SATU baris', hitung(10, 'b_indo', 7) === '1', hitung(10, 'b_indo', 7));
      pg.sql(`UPDATE nilai_materi SET nama_materi='Pecahan' WHERE nis='SDA-2' AND kelas_id=10 AND mapel='b_indo' AND baris_sheet=7;`);
      periksa('nama beda di satu sel: dua baris view (disatukan aplikasi, nama pertama menang)', hitung(10, 'b_indo', 7) === '2', hitung(10, 'b_indo', 7));

      /* Isi view tidak boleh memuat kolom lain apa pun yang bernilai. */
      const bentuk = pg.sql(`SELECT row_to_json(k)::text FROM kerangka_materi k WHERE kelas_id=10 AND mapel='b_indo' AND baris_sheet=7 LIMIT 1;`);
      periksa('baris view tidak membawa nis, nilai, status', !/"nis"|"nilai"|"status"/.test(bentuk), bentuk);

      /* Sabuk kedua: bila suatu hari view diberi GRANT, RLS tabel tetap
         berlaku atas nama pemanggil (security_invoker). */
      pg.sql(`GRANT SELECT ON kerangka_materi TO authenticated;`);
      const lihatKerangka = (email) => pg.sql(
        `SET ROLE authenticated; SET uji.email = '${email}';\n` +
        `SELECT coalesce(string_agg(DISTINCT kelas_id::text, ',' ORDER BY kelas_id::text), '') FROM kerangka_materi;`
      ).split('\n').pop().trim();
      periksa('security_invoker: wali kelas 1A hanya melihat kerangka kelas 10', lihatKerangka('wali.a@x') === '10', lihatKerangka('wali.a@x'));
      periksa('security_invoker: wali kelas 1B hanya melihat kerangka kelas 11', lihatKerangka('wali.b@x') === '11', lihatKerangka('wali.b@x'));
      periksa('security_invoker: kepala sekolah B tidak melihat kerangka sekolah A', lihatKerangka('kepsek.b@x') === '20', lihatKerangka('kepsek.b@x'));
      periksa('security_invoker: pengguna tak dikenal tidak melihat apa pun', lihatKerangka('orang.asing@x') === '');
      pg.sql(`REVOKE ALL ON kerangka_materi FROM authenticated;`);

      /* ---- F6-4: perawatan/periksa-nilai-materi.sql dan hapus-nilai-materi-sekolah.sql ----
         Dijalankan di Postgres sungguhan pada data uji yang dibangun di atas
         (dua sekolah, tiga kelas). Berkas dibaca apa adanya; hanya
         ISI_KODE_SEKOLAH yang diganti, seperti yang dilakukan pemilik. */
      const PERIKSA = readFileSync(new URL('../perawatan/periksa-nilai-materi.sql', import.meta.url), 'utf8');
      const HAPUS = readFileSync(new URL('../perawatan/hapus-nilai-materi-sekolah.sql', import.meta.url), 'utf8');
      const tanpaKomentar = (t) => t.split('\n').filter((l) => !/^\s*--/.test(l)).join('\n').replace(/--.*$/gm, '');
      const kata = (t) => tanpaKomentar(t).toLowerCase();
      periksa('periksa-nilai-materi.sql hanya SELECT (tanpa insert/update/delete/drop/create/alter/truncate/grant/revoke)',
        !/\b(insert|update|delete|drop|create|alter|truncate|grant|revoke|begin|commit)\b/.test(kata(PERIKSA)) && /^\s*with\b/.test(kata(PERIKSA)));
      periksa('periksa-nilai-materi.sql: kode sekolah di SATU tempat (satu penanda GANTI)', (PERIKSA.match(/<== GANTI/g) || []).length === 1);
      periksa('hapus-nilai-materi-sekolah.sql: berakhir ROLLBACK secara bawaan, COMMIT hanya ada di komentar',
        /\nROLLBACK;\s*$/.test(HAPUS) && !/^\s*COMMIT;/m.test(HAPUS) && !/^\s*TRUNCATE/im.test(HAPUS));
      periksa('hapus-nilai-materi-sekolah.sql: memuat peringatan "setelah AKTIFKAN_MATERI = false"', /AKTIFKAN_MATERI = false/.test(HAPUS));

      pg.sql(`CREATE TABLE nilai_bulanan (nis VARCHAR(50), kelas_id BIGINT, bulan TEXT, rata_b_indo NUMERIC, rata_mtk NUMERIC, rata_ipa NUMERIC);
              INSERT INTO nilai_bulanan VALUES
                ('SDA-1', 10, 'Juli', 85, 70, NULL),        -- materi b_indo/mtk Juli SDA-1 bernilai: cocok
                ('SDA-2', 10, 'Juli', NULL, NULL, NULL);    -- SDA-2: materi bernilai, rata-rata kosong: selisih`);
      const jalankanPeriksa = (kode) => pg.sql(PERIKSA.replaceAll('ISI_KODE_SEKOLAH', kode), { galat: true });
      const barisPeriksa = (keluar) => keluar.split('\n').filter((l) => l.includes('|')).map((l) => l.split('|'));
      const hitungLangsung = (sql) => Number(pg.sql(sql).split('\n').pop());

      const hasil = jalankanPeriksa('SDA');
      const br = barisPeriksa(hasil.keluar);
      periksa('periksa: berjalan tanpa galat pada Postgres sungguhan', hasil.ok, hasil.ok ? '' : hasil.keluar.slice(0, 200));
      periksa('periksa: bagian 0 menemukan kode sekolah', br.some((b) => b[0] === '0. sekolah' && b[3] === '1' && /ok/.test(b[4])));
      const barisA = br.filter((b) => b[0].startsWith('A.'));
      periksa('periksa A: hanya kelas milik sekolah itu (2 kelas, bukan kelas sekolah lain)', barisA.length === 2, String(barisA.length));
      periksa('periksa A: jumlah baris kelas 1A sama dengan hitungan langsung',
        Number(barisA.find((b) => b[1] === '1A')?.[3]) === hitungLangsung(`SELECT count(*) FROM nilai_materi WHERE kelas_id = 10;`));
      periksa('periksa C: sebaran status memuat "ada nilai" dan "izin"', br.some((b) => b[0].startsWith('C.') && b[2] === 'ada nilai') && br.some((b) => b[0].startsWith('C.') && b[2] === 'izin'));
      periksa('periksa D: siswa berbeda kelas 1A = 2', Number(br.find((b) => b[0].startsWith('D.') && b[1] === '1A')?.[3]) === hitungLangsung(`SELECT count(DISTINCT nis) FROM nilai_materi WHERE kelas_id = 10;`));
      periksa('periksa E: sinkron terbaru terisi dan segar (bukan basi)', br.some((b) => b[0].startsWith('E.') && b[1] === '1A' && /segar/.test(b[4])));
      periksa('periksa F: selisih rata-rata bulanan terdeteksi (SDA-2 b_indo Juli), siswa SDA-1 tidak',
        br.some((b) => b[0].startsWith('F.') && b[1] === '1A' && b[2] === 'b_indo / Juli' && b[3] === '1'), br.filter((b) => b[0].startsWith('F.')).map((b) => b.join('/')).join(' ; '));
      periksa('periksa G dan H: nol baris lintas sekolah', br.find((b) => b[0].startsWith('G.'))?.[3] === '0' && br.find((b) => b[0].startsWith('H.'))?.[3] === '0');
      periksa('periksa: keluaran tidak memuat NIS atau nama siswa', !/SDA-\d|SDB-\d|Siswa (Satu|Dua|Tiga)/.test(hasil.keluar));
      const salahKode = jalankanPeriksa('KODE_TAK_ADA');
      periksa('periksa: kode salah -> bagian 0 menyatakan TIDAK DITEMUKAN dan tidak ada baris kelas',
        salahKode.ok && /TIDAK DITEMUKAN/.test(salahKode.keluar) && !barisPeriksa(salahKode.keluar).some((b) => b[0].startsWith('A.')));
      periksa('periksa: penanda ISI_KODE_SEKOLAH yang belum diganti = tidak ditemukan', /TIDAK DITEMUKAN/.test(pg.sql(PERIKSA, { galat: true }).keluar));

      const jumlahSemua = () => hitungLangsung(`SELECT count(*) FROM nilai_materi;`);
      const jumlahKelas = (k) => hitungLangsung(`SELECT count(*) FROM nilai_materi WHERE kelas_id = ${k};`);
      const awalSemua = jumlahSemua(); const awal20 = jumlahKelas(20);
      const belumDiganti = pg.sql(HAPUS, { galat: true });
      periksa('hapus: kode belum diganti -> gagal dengan pesan jelas dan tidak ada yang terhapus',
        !belumDiganti.ok && /tidak ditemukan/.test(belumDiganti.keluar) && jumlahSemua() === awalSemua, belumDiganti.keluar.slice(0, 100));
      const kering = pg.sql(HAPUS.replaceAll('ISI_KODE_SEKOLAH', 'SDA'), { galat: true });
      periksa('hapus (apa adanya, ROLLBACK): tidak ada yang berubah di basis data', kering.ok && jumlahSemua() === awalSemua, kering.keluar.slice(0, 120));
      const bk = barisPeriksa(kering.keluar);
      periksa('hapus (ROLLBACK): melaporkan SEBELUM dan SESUDAH; sekolah ini 0 sesudahnya, sekolah lain tetap',
        bk.some((b) => b[0] === 'SEBELUM' && b[1] === 'SDA' && Number(b[2]) > 0) && bk.some((b) => b[0] === 'SESUDAH' && b[1] === 'SDA' && b[2] === '0') &&
        bk.some((b) => b[0] === 'SESUDAH' && b[1] === 'SDB' && Number(b[2]) === awal20), bk.map((b) => b.join('/')).join(' ; '));
      /* R-F6-1: pratinjau satu SELECT (tampil di SQL Editor), hanya membaca. */
      const PRATINJAU = readFileSync(new URL('../perawatan/pratinjau-hapus-nilai-materi-sekolah.sql', import.meta.url), 'utf8');
      periksa('pratinjau: hanya satu perintah dan hanya SELECT (tanpa DELETE/UPDATE/INSERT/BEGIN)',
        (PRATINJAU.replace(/--.*$/gm, '').match(/;/g) || []).length === 1 && !/\b(DELETE|UPDATE|INSERT|BEGIN|COMMIT|TRUNCATE|DROP)\b/i.test(PRATINJAU.replace(/--.*$/gm, '')));
      const prt = pg.sql(PRATINJAU.replaceAll('ISI_KODE_SEKOLAH', 'SDA'), { galat: true });
      const bp = barisPeriksa(prt.keluar);
      periksa('pratinjau: SDA ditandai akan_dihapus dengan jumlah benar, SDB tidak, dan tidak ada yang berubah',
        prt.ok && bp.some((b) => b[0] === 'SDA' && Number(b[1]) > 0 && b[2] === 't') && bp.some((b) => b[0] === 'SDB' && Number(b[1]) === awal20 && b[2] === 'f') &&
        jumlahSemua() === awalSemua, bp.map((b) => b.join('/')).join(' ; '));
      const prtSalah = barisPeriksa(pg.sql(PRATINJAU, { galat: true }).keluar);
      periksa('pratinjau: kode belum diganti -> tidak ada baris akan_dihapus = true', prtSalah.length > 0 && prtSalah.every((b) => b[2] === 'f'), prtSalah.map((b) => b.join('/')).join(' ; '));
      const nyata = pg.sql(HAPUS.replaceAll('ISI_KODE_SEKOLAH', 'SDA').replace(/\nROLLBACK;\s*$/, '\nCOMMIT;\n'), { galat: true });
      periksa('hapus (COMMIT): seluruh materi sekolah itu hilang', nyata.ok && jumlahKelas(10) === 0 && jumlahKelas(11) === 0, nyata.keluar.slice(0, 120));
      periksa('hapus (COMMIT): sekolah lain tidak tersentuh', jumlahKelas(20) === awal20);
      const sisaStruktur = pg.sql(`SELECT (SELECT count(*) FROM kelas WHERE sekolah_id = 1) || ',' || (SELECT count(*) FROM siswa WHERE sekolah_id = 1) || ',' || (SELECT count(*) FROM kerangka_materi WHERE kelas_id = 20);`);
      periksa('hapus (COMMIT): struktur tetap ada (2 kelas dan 2 siswa sekolah itu, kerangka sekolah lain masih terbaca)', sisaStruktur === '2,2,1', sisaStruktur);
    } finally {
      pg.matikan();
    }
  }
}

console.log(gagal ? `\n${gagal} pemeriksaan GAGAL\n` : '\nSeluruh pemeriksaan lolos.\n');
process.exit(gagal ? 1 : 0);

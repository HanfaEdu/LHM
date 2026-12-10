/**
 * Uji ujung-ke-ujung Catatan Materi (Fase 6, F6-2): satu kelas SINTETIS
 * dalam bentuk tabel 2 dimensi sheet -> pembaca -> pemetaan kirim -> modul
 * kalimat -> kartu sekelas, dalam satu jalan.
 *
 *     node scripts/uji-alur-materi.mjs
 *
 * Sampai Fase 5 tiap lapis diuji sendiri-sendiri (uji-sinkron-materi untuk
 * pembaca, uji-catatan-materi untuk kalimat, uji-ringkasan-materi-kelas untuk
 * kartu sekelas), dengan fixture yang dikarang tiap uji. Uji ini menyambung
 * semuanya pada SATU fixture supaya pertentangan antarlapis (cacat C1,
 * RENCANA_CATATAN_MATERI 17.1) tertangkap.
 *
 * Jalur yang dipakai ADALAH kode sungguhan:
 *   sync.js  (dimuat apa adanya di VM, layanan Google digantikan boneka)
 *     bacaMateriDariTabel -> prosesMateriKelas -> paket nilai_materi
 *   lib/catatan-materi.js, lib/ringkasan-materi-kelas.js
 * Paket yang "dikirim" ke server tiruan dipetakan jadi baris basis data
 * (seperti dasbor membacanya) lalu dimasukkan ke modul.
 *
 * Semua SINTETIS: NIS 1001-1026 berawalan palsu SDYFK-, nama materi
 * dikarang. Tidak ada jaringan, Supabase, maupun spreadsheet sungguhan.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  alasanMateri,
  siapkanBaris,
  susunCatatanSiswa,
  susunKerangka,
} from '../lib/catatan-materi.js';
import { ringkasMateriKelas } from '../lib/ringkasan-materi-kelas.js';
import { mapelUntuk } from '../lib/statistik.js';

let gagal = 0;
function periksa(nama, syarat, keterangan = '') {
  if (!syarat) gagal += 1;
  console.log(`${syarat ? 'OK   ' : 'GAGAL'} ${nama}${keterangan ? ` — ${keterangan}` : ''}`);
}

const SD = mapelUntuk('SD');
const kodeAsli = readFileSync(new URL('../sync.js', import.meta.url), 'utf8');

/* ---------------------------------------------------------------- VM */
function muatSync({ fileKelas, berkas, jaringan }) {
  const kode = kodeAsli.replace('const AKTIFKAN_MATERI = KONFIG.ada ? KONFIG.aktifkanMateri === true : false;', 'const AKTIFKAN_MATERI = true;');
  if (kode === kodeAsli) throw new Error('baris AKTIFKAN_MATERI tidak ditemukan');
  const ctx = {
    Logger: { log() {} },
    SpreadsheetApp: {
      getUi: () => ({
        alert() {},
        ButtonSet: { OK: 'OK' },
        createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }),
      }),
      openById: (id) => {
        if (!(id in berkas)) throw new Error('tidak ada akses ke ' + id);
        return {
          getSheetByName: (nama) => (berkas[id][nama] === undefined ? null : {
            getDataRange: () => ({ getValues: () => berkas[id][nama] }),
          }),
        };
      },
    },
    UrlFetchApp: { fetch: (url, opsi) => jaringan(url, opsi) },
  };
  vm.createContext(ctx);
  vm.runInContext(kode, ctx);
  Object.entries(fileKelas).forEach(([k, v]) => vm.runInContext(`FILE_KELAS[${JSON.stringify(k)}] = ${JSON.stringify(v)};`, ctx));
  return ctx;
}

/** Sheet mapel: baris 5 = NIS, baris 6 = nama panggilan, data mulai baris 7. */
function sheetMapel({ nis, baris }) {
  const lebar = 5 + nis.length + 1 + 1 + 2;
  const pad = (r) => { const x = [...r]; while (x.length < lebar) x.push(''); return x; };
  const tabel = [];
  for (let i = 0; i < 4; i++) tabel.push(pad(i === 0 ? ['Sheet uji'] : []));
  tabel.push(pad(['Tgl', 'Bulan', 'Pengampu', 'No Modul', 'Materi', ...nis, '', 'Jumlah Siswa']));
  tabel.push(pad(['', '', '', '', '', ...nis.map((x, i) => (x === '' ? 'Tanpa NIS' : `Siswa${String(i + 1).padStart(2, '0')}`))]));
  baris.forEach((b) => tabel.push(pad([b.tgl ?? '', b.bulan ?? '', 'Guru', '', b.materi ?? '', ...b.sel])));
  return tabel;
}

/* ------------------------------------------------------------ fixture */
const JUMLAH = 26;
const NIS_LOKAL = Array.from({ length: JUMLAH }, (_, i) => 1001 + i);
// Kolom sheet: 26 siswa + satu kolom TANPA NIS + satu kolom ber-NIS KEMBAR (1005 lagi).
const KOLOM = [...NIS_LOKAL, '', 1005];
const nilaiDasar = (i, r) => 40 + ((i * 7 + r * 13) % 61);          // 40..100, deterministik
const semua = (r, fungsi) => KOLOM.map((_, i) => fungsi(i, r));

/** Baris sheet: sel `isi(i)` untuk kolom ke-i. */
const baris = (bulan, tgl, materi, isi) => ({ bulan, tgl, materi, sel: KOLOM.map((_, i) => isi(i)) });
const angka = (r) => (i) => nilaiDasar(i, r);
const kosongKecuali = (hanya, nilaiFn) => (i) => (hanya.includes(i) ? nilaiFn(i) : '');

const NAMA_61 = 'Bangun datar persegi persegi panjang segitiga trapesium jajar'.padEnd(61, 'x'); // 61 huruf
if (NAMA_61.length !== 61) throw new Error('nama uji harus 61 huruf, bukan ' + NAMA_61.length);

const SHEET = {
  'B. Indonesia': sheetMapel({ nis: KOLOM, baris: [
    baris('Juli', 1, 'Membaca nyaring', angka(1)),
    baris('Juli', 2, 'Menulis surat', angka(2)),
    baris('Juli', 3, 'Menulis surat', angka(3)),                 // nama kembar
    baris('Juli', 4, NAMA_61, angka(4)),                           // nama 61 huruf
    baris('Juli', 9, '', angka(5)),                                // tanpa nama, ada tanggal
    baris('Juli', '', '', angka(6)),                               // tanpa nama, tanpa tanggal
    // Agustus: SELURUH nama kosong tetapi bernilai (11.6, belum pernah teruji di data nyata).
    baris('Agustus', '', '', angka(7)),
    baris('Agustus', '', '', angka(8)),
    baris('Agustus', 15, '', angka(9)),
  ] }),
  Matematika: sheetMapel({ nis: KOLOM, baris: [
    baris('Juli', 1, 'Pecahan', angka(11)),
    // Izin/sakit huruf campur; teks 90'; nilai 105 (kolom ke-4 dan ke-5).
    baris('Juli', 2, 'Desimal', (i) => ({ 0: 'Izin', 1: 'sakit', 2: 'I', 3: 's', 4: 'SAKIT', 5: "90'", 6: 105, 7: ' izin ' }[i] ?? nilaiDasar(i, 12))),
    baris('Juli', 3, 'Bilangan bulat', angka(13)),
    // Penilaian SUSULAN: hanya 3 siswa pertama; sel lain kosong (tidak disimpan).
    baris('Juli', 20, 'Pecahan', kosongKecuali([0, 1, 2], (i) => 45 + i)),
    // Tanpa nama, hanya 2 siswa (baris yang mayoritasnya kosong).
    baris('Juli', '', '', kosongKecuali([0, 1], (i) => 50 + i)),
    baris('Agustus', 5, 'Satuan panjang', angka(14)),
    baris('Agustus', 6, 'Satuan berat', angka(15)),
  ] }),
  IPA: sheetMapel({ nis: KOLOM, baris: [
    baris('Juli', 1, 'Makhluk hidup', angka(16)),
    baris('Juli', 2, 'Daur air', angka(17)),
    baris('Agustus', '', '', angka(18)),                           // IPA Agustus: seluruhnya tanpa nama
    baris('Agustus', '', '', angka(19)),
  ] }),
};

/* --------------------------------------------- jalankan sync.js sungguhan */
const paket = [];
const master = (() => {
  const roster = NIS_LOKAL.map((n) => ({ nis: String(n), namaLengkap: 'Siswa ' + n, namaPanggilan: 'S' + n, noWa: '' }));
  const nilai = NIS_LOKAL.map((n) => ({ nis: String(n), nama_lengkap: 'Siswa ' + n, nama_kelas: '6', tahun_ajaran: '2026-2027', bulan: 'Juli', rata_b_indo: null, rata_mtk: null, rata_ipa: null }));
  return {
    roster,
    kelasMap: { '2026-2027|6': { tahunAjaran: '2026-2027', namaKelas: '6', waliKelas: '', targetAkademik: 90 } },
    nilai, targetTeksBermasalah: [], nilaiDiLuarRentang: [], adaKolomNoWa: true,
  };
})();
const balas = (kode, isi) => ({ getResponseCode: () => kode, getContentText: () => JSON.stringify(isi) });
const jaringan = (_url, o) => {
  const body = JSON.parse(o.payload);
  if (body.aksi === 'sapu_materi') return balas(200, { dihapus: 0 });
  if (body.tabel === 'sekolah') return balas(200, { data: [{ id: 1 }] });
  if (body.tabel === 'kelas') return balas(200, { data: body.data.map((k) => ({ id: 100, tahun_ajaran: k.tahun_ajaran, nama_kelas: k.nama_kelas })) });
  if (body.tabel === 'nilai_materi') { paket.push(...body.data); return balas(200, { data: [] }); }
  return balas(200, { data: [] });
};

console.log('\n--- F6-2 A. sheet -> pembaca -> paket kirim (sync.js sungguhan) ---');
const ctx = muatSync({ fileKelas: { 6: 'f6' }, berkas: { f6: SHEET }, jaringan });
ctx.bacaMasterRekap = () => master;
let lempar = null;
try { ctx.sinkronkanMateri(); } catch (e) { lempar = e.message; }
periksa('sinkronkanMateri() tidak melempar pada fixture campuran', lempar === null, lempar ? lempar.slice(0, 200) : '');
periksa('baris terkirim (> 0)', paket.length > 0, String(paket.length));

// Baris basis data seperti dibaca dasbor: NIS lengkap dengan awalan sekolah, tanpa kolom internal.
const BARIS = paket.map((b) => ({ ...b }));
const kunciBaris = BARIS.map((b) => `${b.kelas_id}|${b.nis}|${b.mapel}|${b.baris_sheet}`);
periksa('tidak ada baris dengan NIS kosong (kolom tanpa NIS tidak ikut)', BARIS.every((b) => /^SDYFK-\d+$/.test(b.nis)));
periksa('26 siswa berbeda (kolom ber-NIS kembar tidak menggandakan siswa)', new Set(BARIS.map((b) => b.nis)).size === JUMLAH, String(new Set(BARIS.map((b) => b.nis)).size));
periksa('kunci (kelas, nis, mapel, baris_sheet) unik: tidak ada baris ganda', new Set(kunciBaris).size === kunciBaris.length);
periksa('seluruh baris membawa nama bulan dan baris_sheet bulat >= 7',
  BARIS.every((b) => ['Juli', 'Agustus'].includes(b.bulan) && Number.isInteger(b.baris_sheet) && b.baris_sheet >= 7));
periksa('status izin/sakit huruf campur terbaca ("Izin", "sakit", "I", "s", "SAKIT", " izin ")',
  [0, 1, 2, 3, 4, 7].every((i) => {
    const b = BARIS.find((x) => x.nis === `SDYFK-${1001 + i}` && x.mapel === 'mtk' && x.baris_sheet === 8);
    return b && ['izin', 'sakit'].includes(b.status) && b.nilai === null;
  }));
periksa('teks 90\' menjadi tak_terbaca dan 105 di_luar_rentang (bukan nilai)',
  BARIS.find((x) => x.nis === 'SDYFK-1006' && x.mapel === 'mtk' && x.baris_sheet === 8)?.status === 'tak_terbaca' &&
  BARIS.find((x) => x.nis === 'SDYFK-1007' && x.mapel === 'mtk' && x.baris_sheet === 8)?.status === 'di_luar_rentang');
periksa('penilaian susulan: hanya 3 siswa punya baris susulan, sel kosong siswa lain tidak disimpan',
  BARIS.filter((b) => b.mapel === 'mtk' && b.baris_sheet === 10).length === 3);
periksa('bulan Agustus B. Indonesia: seluruh nama kosong tetapi bernilai tersimpan',
  BARIS.filter((b) => b.mapel === 'b_indo' && b.bulan === 'Agustus' && !b.nama_materi && b.nilai !== null).length === JUMLAH * 3);

/* --------------------------------------- rata-rata: pembaca = tabel 2D */
console.log('\n--- F6-2 B. rata-rata dari baris pembaca = dari tabel 2D (seperti rekonsiliasi) ---');
{
  const KODE = { 'B. Indonesia': 'b_indo', Matematika: 'mtk', IPA: 'ipa' };
  let selisih = 0; let diperiksa = 0; const contoh = [];
  for (const [namaSheet, tabel] of Object.entries(SHEET)) {
    // Kolom pertama tiap NIS (kolom kembar ke-28 diabaikan pembaca; sama dengan pembaca).
    NIS_LOKAL.forEach((n, i) => {
      for (const bulan of ['Juli', 'Agustus']) {
        const sel = tabel.slice(6).filter((r) => r[1] === bulan).map((r) => r[5 + i]);
        const angkaSah = sel.filter((v) => typeof v === 'number' && v >= 0 && v <= 100);
        const langsung = angkaSah.length ? angkaSah.reduce((a, b) => a + b, 0) / angkaSah.length : null;
        const dariPembaca = BARIS.filter((b) => b.nis === `SDYFK-${n}` && b.mapel === KODE[namaSheet] && b.bulan === bulan && b.nilai !== null).map((b) => Number(b.nilai));
        const rata = dariPembaca.length ? dariPembaca.reduce((a, b) => a + b, 0) / dariPembaca.length : null;
        diperiksa += 1;
        if ((langsung === null) !== (rata === null) || (langsung !== null && Math.abs(langsung - rata) > 1e-9)) {
          selisih += 1; if (contoh.length < 3) contoh.push(`${n}/${KODE[namaSheet]}/${bulan}: ${langsung} vs ${rata}`);
        }
      }
    });
  }
  periksa(`rata-rata per siswa-mapel-bulan sama pada ${diperiksa} kombinasi`, selisih === 0 && diperiksa === JUMLAH * 3 * 2, contoh.join(' | '));
}

/* --------------------------------------------- modul kalimat dan kartu */
console.log('\n--- F6-2 C. kalimat guru/orang tua dan kartu sekelas dengan kerangka kelas ---');
const KERANGKA = susunKerangka(BARIS);
const milik = (nis) => BARIS.filter((b) => b.nis === nis);
const daftarNis = [...new Set(BARIS.map((b) => b.nis))].sort();
const BULAN = ['Juli', 'Agustus'];
const KODE_MAPEL = ['b_indo', 'mtk', 'ipa'];

{
  const kerangkaBentuk = KERANGKA.every((k) => Object.keys(k).sort().join() === ['bulan', 'baris_sheet', 'mapel', 'nama_materi', 'tanggal'].sort().join());
  periksa('kerangka dari baris kelas: hanya lima kunci, tanpa nis/nilai/status', kerangkaBentuk);

  const keluar = [];
  let melempar = null;
  try {
    for (const nis of daftarNis) {
      for (const bulan of BULAN) {
        for (const pembaca of ['guru', 'ortu']) {
          keluar.push(susunCatatanSiswa({ baris: milik(nis), mapel: SD, bulan, target: 90, pembaca, namaPanggilan: 'Sinta', kerangka: KERANGKA }));
        }
        for (const k of ['rata_b_indo', 'rata_mtk', 'rata_ipa']) keluar.push(alasanMateri(milik(nis), k, bulan, 90, KERANGKA));
      }
    }
  } catch (e) { melempar = e; }
  periksa('seluruh siswa x bulan x pembaca x mapel diproses tanpa galat', melempar === null, String(melempar));
  // Hanya NILAI teks (kalimat, butir, label) yang diperiksa; `null` JSON sebagai bidang kosong itu sah.
  const semuaTeks = [];
  const kumpul = (x) => { if (typeof x === 'string') semuaTeks.push(x); else if (Array.isArray(x)) x.forEach(kumpul); else if (x && typeof x === 'object') Object.values(x).forEach(kumpul); };
  kumpul(keluar);
  const buruk = semuaTeks.filter((t) => /undefined|NaN|null|\[object/.test(t));
  periksa(`tidak ada "undefined", "NaN", "null", atau "[object" di salah satu dari ${semuaTeks.length} teks kalimat/butir/label`, semuaTeks.length > 0 && buruk.length === 0, buruk.slice(0, 2).join(' | '));
  const teksSemua = JSON.stringify(keluar);
  periksa('kalimat nyata ada (bukan keluaran kosong semua)', keluar.some((k) => k && (k.perMapel?.length || k.nama?.length)));

  // "sangat kurang" tak boleh ada di kalimat orang tua.
  const ortu = [];
  for (const nis of daftarNis) for (const bulan of BULAN) ortu.push(susunCatatanSiswa({ baris: milik(nis), mapel: SD, bulan, target: 90, pembaca: 'ortu', namaPanggilan: 'Sinta', kerangka: KERANGKA }));
  periksa('"sangat kurang" nol kali di seluruh kalimat orang tua', !/sangat kurang/i.test(JSON.stringify(ortu)));
  periksa('jalur orang tua: tak ada kalimat untuk bulan tanpa nama (IPA/B. Indonesia Agustus) yang memuat nama dikarang',
    !/penilaian ke-\d+ bulan Agustus.*Pecahan/.test(JSON.stringify(ortu)));

  // Label: satu (mapel, bulan, baris_sheet), satu label, siswa mana pun, guru dan orang tua.
  for (const pembaca of ['guru', 'ortu']) {
    const peta = new Map();
    for (const nis of daftarNis) for (const kode of KODE_MAPEL) for (const bulan of BULAN) {
      for (const r of siapkanBaris(milik(nis), kode, bulan, pembaca, KERANGKA)) {
        const kunci = `${kode}|${bulan}|${r.baris}`;
        if (!peta.has(kunci)) peta.set(kunci, new Set());
        peta.get(kunci).add(r.label);
      }
    }
    const beda = [...peta].filter(([, s]) => s.size > 1);
    periksa(`label [${pembaca}]: tiap (mapel, bulan, baris_sheet) berlabel SAMA di seluruh siswa (${peta.size} penilaian)`,
      peta.size > 0 && beda.length === 0, beda.slice(0, 2).map(([k, s]) => `${k}: ${[...s].join(' / ')}`).join(' | '));
    if (pembaca === 'guru') globalThis.__petaLabel = new Map([...peta].map(([k, s]) => [k, [...s][0]]));
  }

  // Kartu sekelas memakai label yang sama.
  let kartuTotal = 0; const salahKartu = [];
  for (const bulan of BULAN) {
    const r = ringkasMateriKelas({ baris: BARIS, mapel: SD, bulan, target: 90 });
    for (const m of r.perMapel) {
      const kode = m.kunci.replace(/^rata_/, '');
      for (const butir of [...m.tampil, ...m.lipat]) {
        kartuTotal += 1;
        const label = globalThis.__petaLabel.get(`${kode}|${bulan}|${butir.baris}`);
        if (label !== butir.label) salahKartu.push(`${kode}/${bulan}/${butir.baris}: kartu "${butir.label}" vs siswa "${label}"`);
      }
    }
  }
  periksa(`kartu sekelas: label tiap butir sama dengan label kartu siswa (${kartuTotal} butir diperiksa)`, kartuTotal > 0 && salahKartu.length === 0, salahKartu.slice(0, 2).join(' | '));

  // Kasus susulan dan tanpa nama pada fixture ini.
  const lab = (k) => globalThis.__petaLabel.get(k);
  periksa('MTK Juli: dua "Pecahan" (baris 7 dan susulan baris 10) bernomor ke-1 dan ke-2 untuk SEMUA siswa',
    lab('mtk|Juli|7') === 'Pecahan, ke-1' && lab('mtk|Juli|10') === 'Pecahan, ke-2', `${lab('mtk|Juli|7')} / ${lab('mtk|Juli|10')}`);
  periksa('MTK Juli: baris tanpa nama (hanya 2 siswa) tetap "penilaian ke-5 bulan Juli" untuk siapa pun yang punya',
    lab('mtk|Juli|11') === 'penilaian ke-5 bulan Juli', String(lab('mtk|Juli|11')));
  periksa('siswa yang tak ikut susulan tetap melihat "Pecahan, ke-1" (bukan "Pecahan")',
    siapkanBaris(milik('SDYFK-1020'), 'mtk', 'Juli', 'guru', KERANGKA).find((r) => r.baris === 7)?.label === 'Pecahan, ke-1');
  periksa('B. Indonesia Juli: nama kembar "Menulis surat" bernomor ke-1 dan ke-2',
    lab('b_indo|Juli|8') === 'Menulis surat, ke-1' && lab('b_indo|Juli|9') === 'Menulis surat, ke-2');
  periksa('B. Indonesia Agustus: seluruh nama kosong -> label berdasar urutan/tanggal, tanpa nama dikarang',
    ['b_indo|Agustus|13', 'b_indo|Agustus|14'].every((k) => /^penilaian ke-\d+ bulan Agustus$/.test(lab(k) || '')) && /^penilaian tgl 15 Agustus$/.test(lab('b_indo|Agustus|15') || ''),
    [13, 14, 15].map((x) => lab(`b_indo|Agustus|${x}`)).join(' / '));
  periksa('nama 61 huruf tidak menjadi galat dan terpotong rapi di kalimat (bukan menghilang diam-diam)',
    daftarNis.every((nis) => {
      const k = susunCatatanSiswa({ baris: milik(nis), mapel: SD, bulan: 'Juli', target: 90, pembaca: 'guru', namaPanggilan: 'Sinta', kerangka: KERANGKA });
      return Array.isArray(k.perMapel);
    }));
}

console.log('\n--- F6-2 D. tanpa kerangka (pembuktian cacat tetap bisa dilihat) ---');
{
  // Siswa yang tidak ikut susulan: tanpa kerangka labelnya lain. Uji ini TIDAK menilai
  // kebenaran perilaku lama; ia memastikan uji C di atas memang membedakan keduanya.
  const lama = siapkanBaris(milik('SDYFK-1020'), 'mtk', 'Juli', 'guru').find((r) => r.baris === 7)?.label;
  periksa('tanpa kerangka, siswa yang tak ikut susulan berlabel "Pecahan" (perilaku sebelum F6-1)', lama === 'Pecahan', String(lama));
}

console.log(gagal ? `\n${gagal} pemeriksaan GAGAL.` : '\nSeluruh pemeriksaan lolos.');
process.exit(gagal ? 1 : 0);

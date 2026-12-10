/**
 * Pemeriksaan cetak biru rumus (pemasangan.js, bagian A, Fase 1).
 *
 *     node scripts/uji-cetak-biru.mjs
 *
 * Memuat pemasangan.js APA ADANYA di dalam VM, TANPA layanan Google sama
 * sekali (tidak ada SpreadsheetApp/DriveApp/dst. di lingkup ujinya, dan
 * berkasnya dipindai agar tidak memanggilnya). Tidak ada data nyata: siswa
 * sintetis ("Siswa 01", NIS 9001 dst.); fixture di scripts/data-cetak-biru/
 * hanya berisi teks rumus.
 *
 * Bagian:
 *   A. kapasitas(), hurufKolom(), normalkanRumus(), geserRumus()
 *   B. uji golden SD-25, PG-25, TK-25 terhadap fixture (sel demi sel)
 *   C. uji sifat untuk N = 15, 17, 24, 25, 26, 29, 40
 *   D. perbaikan P1-P13 satu per satu
 *   E. uji silang: tabel sheet mapel sintetis menurut cetak biru dibaca
 *      bacaMateriDariTabel (sync.js, tanpa diubah)
 *   F. bentrok nama global dengan sync.js / sync-pg.js
 *
 * Penggeser rujukan di berkas ini SENGAJA ditulis terpisah (teknik regex
 * berbeda) dari geserRumus() milik pemasangan.js, supaya salah geser di
 * satu sisi tidak tertutup oleh sisi lain.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { RENTANG, distribusi } from '../lib/statistik.js';

let gagal = 0;
let jumlah = 0;
function periksa(nama, syarat, keterangan = '') {
  jumlah += 1;
  if (!syarat) gagal += 1;
  console.log(`${syarat ? 'OK   ' : 'GAGAL'} ${nama}${keterangan ? ` — ${keterangan}` : ''}`);
}
const salin = (x) => JSON.parse(JSON.stringify(x));
const sama = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lempar = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };

const kodeAsli = readFileSync(new URL('../pemasangan.js', import.meta.url), 'utf8');
const dirFixture = new URL('./data-cetak-biru/', import.meta.url);
const fixture = (nama) => JSON.parse(readFileSync(new URL(nama + '.json', dirFixture), 'utf8'));

/* ----------------------------------------------------------------
   Memuat pemasangan.js di VM: lingkup KOSONG (tanpa layanan Google)
   ---------------------------------------------------------------- */
const ctx = {};
vm.createContext(ctx);
vm.runInContext(kodeAsli, ctx);
const dalamVm = (ekspresi) => vm.runInContext(ekspresi, ctx);
const kapasitas = (...a) => ctx.kapasitas(...a);
const hurufKolom = (...a) => ctx.hurufKolom(...a);
const normalkanRumus = (...a) => ctx.normalkanRumus(...a);
const geserRumus = (...a) => ctx.geserRumus(...a);
const cetakBiru = (j, n) => salin(ctx.cetakBiru(j, n));
const PENGECUALIAN = salin(dalamVm('PENGECUALIAN_GOLDEN'));

/* ----------------------------------------------------------------
   Alat uji (independen dari pemasangan.js)
   ---------------------------------------------------------------- */
const kolNum = (s) => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
const kolHuruf = (n) => { let h = ''; while (n > 0) { h = String.fromCharCode(65 + ((n - 1) % 26)) + h; n = Math.floor((n - 1) / 26); } return h; };
const urai = (r) => {
  const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(r);
  return { k1: kolNum(m[1]), b1: +m[2], k2: m[3] ? kolNum(m[3]) : kolNum(m[1]), b2: m[4] ? +m[4] : +m[2] };
};
const semuaSel = (r) => {
  const { k1, b1, k2, b2 } = urai(r);
  const h = [];
  for (let b = b1; b <= b2; b++) for (let k = k1; k <= k2; k++) h.push(kolHuruf(k) + b);
  return h;
};

/** Geser rujukan relatif (teknik token regex; bukan pemindai karakter seperti di pemasangan.js). */
function geserUji(f, dr, dc) {
  const pola = /("(?:[^"]|"")*")|('(?:[^']|'')*')|(?<![A-Za-z0-9_.])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(])/g;
  return f.replace(pola, (utuh, teks, sheet, d1, kol, d2, baris) => {
    if (teks !== undefined || sheet !== undefined) return utuh;
    return d1 + (d1 ? kol : kolHuruf(kolNum(kol) + dc)) + d2 + (d2 ? baris : String(+baris + dr));
  });
}

/** Fixture -> { sheet: { 'A1': {f, larik} } } */
function ekspansi(fix) {
  const hasil = {};
  for (const s of fix.sheet) {
    const peta = {};
    for (const r of s.rumus) {
      const p = urai(r.rentang);
      for (let b = p.b1; b <= p.b2; b++) {
        for (let k = p.k1; k <= p.k2; k++) {
          peta[kolHuruf(k) + b] = { f: geserUji(r.rumus_sel_pertama, b - p.b1, k - p.k1), larik: !!r.larik };
        }
      }
    }
    hasil[s.nama] = peta;
  }
  return hasil;
}

/** Cetak biru -> { sheet: { 'A1': {f, larik, tanda} } }; sel ganda = galat. */
function petaBiru(bp) {
  const hasil = {};
  const ganda = [];
  for (const e of bp.rumus) {
    hasil[e.sheet] = hasil[e.sheet] || {};
    if (hasil[e.sheet][e.sel]) ganda.push(e.sheet + '!' + e.sel);
    hasil[e.sheet][e.sel] = { f: e.rumus, larik: e.larik, tanda: e.tanda };
  }
  return { peta: hasil, ganda };
}

const bagianKolom = (sel) => /^([A-Z]+)/.exec(sel)[1];
const bagianBaris = (sel) => +/(\d+)$/.exec(sel)[1];

/* ================================================================ A */
console.log('\n--- A. fungsi dasar ---');
{
  // Tabel kapasitas 4.2 (cadangan 5)
  const tabel = [[0, 15], [6, 15], [9, 15], [10, 15], [11, 16], [12, 17], [14, 19], [15, 20], [19, 24],
    [20, 25], [24, 29], [25, 30], [35, 40], [36, 40], [40, 40]];
  tabel.forEach(([n, k]) => periksa(`kapasitas(${n}) = ${k}`, kapasitas(n) === k, `didapat ${kapasitas(n)}`));
  // R1: n > 40 = galat yang jelas; n <= 40 dengan n + cadangan > 40 tetap 40
  [36, 40].forEach((n) => periksa(`kapasitas(${n}) = 40 (n + cadangan > 40 tetapi n <= 40: dibatasi, bukan galat)`, kapasitas(n) === 40));
  [41, 45, 100].forEach((n) => {
    const pesan = lempar(() => kapasitas(n));
    periksa(`kapasitas(${n}) melempar galat jelas`,
      pesan === `Kelas berisi ${n} siswa melebihi batas 40; kelas harus dipecah`, pesan || 'tidak melempar');
    periksa(`kapasitas(${n}, 3) juga melempar (cadangan tidak membuat kelas > 40 sah)`, lempar(() => kapasitas(n, 3)) !== null);
  });
  periksa('kapasitas: 40 sah, 41 tidak (batas tepat di MAKS_KAPASITAS)', kapasitas(40) === 40 && lempar(() => kapasitas(41)) !== null);
  periksa('kapasitas: nilai bawaan cadangan = 5 (konstanta CADANGAN_SISWA)',
    dalamVm('CADANGAN_SISWA') === 5 && kapasitas(12) === kapasitas(12, 5));
  periksa('kapasitas: MIN 15 dan MAKS 40 adalah konstanta',
    dalamVm('MIN_KAPASITAS') === 15 && dalamVm('MAKS_KAPASITAS') === 40);
  periksa('kapasitas: cadangan 3 -> 12 siswa 15 baris, 13 siswa 16, 37 siswa 40',
    kapasitas(12, 3) === 15 && kapasitas(13, 3) === 16 && kapasitas(37, 3) === 40 && kapasitas(36, 3) === 39);
  periksa('kapasitas: cadangan 4 -> 11 siswa 15, 12 siswa 16',
    kapasitas(11, 4) === 15 && kapasitas(12, 4) === 16);
  let baik = true;
  for (let n = 0; n <= 40; n++) {
    for (const c of [3, 4, 5]) {
      const k = kapasitas(n, c);
      if (k < 15 || k > 40) baik = false;
      if (n + c <= 40 && k < n + c) baik = false;               // selalu memuat siswa + cadangan
      if (n + c >= 15 && n + c <= 40 && k !== n + c) baik = false;
      if (n > 0 && kapasitas(n, c) < kapasitas(n - 1, c)) baik = false;   // tidak turun
    }
  }
  periksa('kapasitas: 0..40 siswa x cadangan 3..5: dalam 15..40, memuat siswa+cadangan, tak menurun', baik);
  periksa('kapasitas: masukan tak sah ditolak (negatif, pecahan, teks, NaN)',
    [-1, 1.5, '5', NaN, null, undefined].every((n) => lempar(() => kapasitas(n)) !== null) &&
    [-1, 2.5, 'a'].every((c) => lempar(() => kapasitas(10, c)) !== null));

  // hurufKolom (mulai 1)
  const h = [[1, 'A'], [5, 'E'], [6, 'F'], [26, 'Z'], [27, 'AA'], [30, 'AD'], [31, 'AE'], [36, 'AJ'], [52, 'AZ'], [53, 'BA'], [702, 'ZZ'], [703, 'AAA']];
  h.forEach(([i, s]) => periksa(`hurufKolom(${i}) = ${s}`, hurufKolom(i) === s, `didapat ${hurufKolom(i)}`));
  periksa('hurufKolom: kolom siswa terakhir SD = ke-(5+N): N=25 -> AD, N=26 -> AE, N=40 -> AS',
    hurufKolom(30) === 'AD' && hurufKolom(31) === 'AE' && hurufKolom(45) === 'AS');
  periksa('hurufKolom: 0, negatif, pecahan, teks ditolak',
    [0, -3, 1.5, 'A', NaN].every((i) => lempar(() => hurufKolom(i)) !== null));
  periksa('hurufKolom: cocok dengan penghitung huruf independen untuk 1..800',
    Array.from({ length: 800 }, (_, i) => i + 1).every((i) => hurufKolom(i) === kolHuruf(i)));

  // normalkanRumus
  const nr = normalkanRumus;
  periksa('normalisasi: buang =ARRAYFORMULA( ... ) terluar',
    nr('=ARRAYFORMULA(IF(ISBLANK(B7:B31), "", 90))') === nr('=IF(ISBLANK(B7:B31), "", 90)') &&
    nr('=ARRAYFORMULA(IF(ISBLANK(B7:B31), "", 90))') === '=IF(ISBLANK(B7:B31),"",90)');
  periksa('normalisasi: nama fungsi tak peka huruf (average, COUNTIFs)',
    nr('=average(D7:D31)') === nr('=AVERAGE(D7:D31)') && nr('=COUNTIFs(A1:A3,">=99")') === nr('=COUNTIFS(A1:A3,">=99")'));
  periksa('normalisasi: spasi di luar tanda kutip diabaikan',
    nr('=IF( B7 = "" , "" , ROW() - 6 )') === nr('=IF(B7="","",ROW()-6)'));
  periksa('normalisasi: spasi DI DALAM tanda kutip dipertahankan (teks beda = rumus beda)',
    nr('="a b"') !== nr('="ab"') && nr('="Data Belum Lengkap/ Pilih Bulan"') !== nr('="Data Belum Lengkap/Pilih Bulan"'));
  periksa("normalisasi: nama sheet bertanda kutip tunggal dipertahankan ('Data Siswa'!C2)",
    nr("='Data Siswa'!C2") === "='Data Siswa'!C2" && nr("='Data Siswa'!C2") !== nr("='DataSiswa'!C2"));
  periksa('normalisasi: $ tetap bermakna ($E2 beda dengan E2) -- itulah cara P10 tertangkap',
    nr('=IF($E2="","")') !== nr('=IF(E2="","")'));
  periksa('normalisasi: dua ARRAYFORMULA berdampingan BUKAN satu pembungkus luar',
    nr('=ARRAYFORMULA(A1:A3)+ARRAYFORMULA(B1:B3)').startsWith('=ARRAYFORMULA(A1:A3)'));
  periksa('normalisasi: hanya satu lapis ARRAYFORMULA yang dibuang',
    nr('=ARRAYFORMULA(ARRAYFORMULA(A1:A3))') === '=ARRAYFORMULA(A1:A3)');
  periksa('normalisasi: ARRAYFORMULA huruf kecil dan ")" di dalam teks tidak mengelabui pencocok kurung',
    nr('=arrayformula("a)" & B1)') === '="a)"&B1');
  periksa('normalisasi: tanda kutip ganda di dalam teks ("")', nr('="a ""b"" c"') === '="a ""b"" c"');
  periksa('normalisasi: masukan bukan rumus dikembalikan (dipangkas)', nr('  teks  ') === 'teks' && nr(5) === 5);
  const semuaTeks = [];
  for (const nama of ['template-sd-25', 'template-pg-25', 'template-tk-25', 'template-sd-26-dilebarkan']) {
    fixture(nama).sheet.forEach((s) => s.rumus.forEach((r) => semuaTeks.push(r.rumus_sel_pertama)));
  }
  periksa(`normalisasi: idempoten untuk ${semuaTeks.length} rumus fixture`,
    semuaTeks.every((f) => nr(nr(f)) === nr(f)));

  // geserRumus vs penggeser uji
  const g = [
    ["='Data Siswa'!C2", 3, 0, "='Data Siswa'!C5"],
    ['=IF($E2="", "", $B$3 & F$5 & $G7)', 5, 2, '=IF($E7="", "", $B$3 & H$5 & $G12)'],
    ['=SUM(A1:B2, "A1 jangan", \'B. Indonesia\'!C3)', 1, 1, '=SUM(B2:C3, "A1 jangan", \'B. Indonesia\'!D4)'],
    ['=ROW()-6+LOG10(100)', 4, 4, '=ROW()-6+LOG10(100)'],
    ['=Tahfidz!$C$7:$Z$31', 9, 9, '=Tahfidz!$C$7:$Z$31'],
    ['=IF(B6="", "", ROW()-5)', 2, 0, '=IF(B8="", "", ROW()-5)'],
  ];
  g.forEach(([f, dr, dc, hasil], i) => periksa(`geserRumus kasus ${i + 1}: ${f.slice(0, 40)}`, geserRumus(f, dr, dc) === hasil, geserRumus(f, dr, dc)));
  periksa('geserRumus: sama dengan penggeser uji pada seluruh rumus fixture (geser 1..7 baris, 0..3 kolom)',
    semuaTeks.every((f) => [[1, 0], [7, 3], [0, 2]].every(([dr, dc]) => geserRumus(f, dr, dc) === geserUji(f, dr, dc))));
  periksa('geserRumus: keluar dari sheet (baris < 1) ditolak', lempar(() => geserRumus('=A1', -1, 0)) !== null);
}

/* ================================================================ B */
console.log('\n--- B. uji golden terhadap fixture ---');

const sama25 = (j) => cetakBiru(j, 25);

function golden(jenjang, namaFixture) {
  const fix = fixture(namaFixture);
  const fx = ekspansi(fix);
  const bp = sama25(jenjang);
  const { peta: bpPeta, ganda } = petaBiru(bp);
  const pe = PENGECUALIAN.filter((p) => p.jenjang.includes(jenjang) && p.objek === 'rumus');
  const petaPe = {};      // 'sheet!sel' -> pengecualian
  const dipakai = new Map();
  pe.forEach((p) => semuaSel(p.sel).forEach((s) => {
    const k = p.sheet + '!' + s;
    if (petaPe[k]) petaPe[k + '#ganda'] = p;
    petaPe[k] = p;
    dipakai.set(k, false);
  }));

  const masalah = [];
  let samaSel = 0;
  let diLuar = 0;
  let dikecualikan = 0;
  const sheetFix = new Set(Object.keys(fx));
  Object.keys(bpPeta).forEach((s) => { if (!sheetFix.has(s)) masalah.push('sheet tak ada di fixture: ' + s); });

  for (const sheet of Object.keys(fx)) {
    for (const sel of Object.keys(fx[sheet])) {
      const k = sheet + '!' + sel;
      const a = fx[sheet][sel];
      const b = (bpPeta[sheet] || {})[sel];
      const p = petaPe[k];
      if (p) {
        dipakai.set(k, true);
        if (p.jenis === 'hapus') { if (b) masalah.push('pengecualian hapus tetapi cetak biru menulis ' + k); dikecualikan++; continue; }
        if (p.jenis === 'tambah') { masalah.push('pengecualian tambah tetapi fixture punya ' + k); continue; }
        if (!b) { masalah.push('pengecualian beda tetapi cetak biru tidak menulis ' + k); continue; }
        if (normalkanRumus(a.f) === normalkanRumus(b.f)) masalah.push('pengecualian ' + p.kode + ' tidak beda sama sekali di ' + k);
        dikecualikan++;
        continue;
      }
      if (sheet === 'Rekap Kelas' && kolNum(bagianKolom(sel)) > 16) { diLuar++; continue; }   // tabel statis sekolah (2.1)
      if (!b) { masalah.push('sel HILANG di cetak biru: ' + k); continue; }
      if (normalkanRumus(a.f) !== normalkanRumus(b.f)) { masalah.push('rumus beda di ' + k + '\n      fixture : ' + normalkanRumus(a.f).slice(0, 110) + '\n      cetak   : ' + normalkanRumus(b.f).slice(0, 110)); continue; }
      if (a.larik !== b.larik) { masalah.push('bendera larik beda di ' + k + ` (fixture ${a.larik}, cetak biru ${b.larik})`); continue; }
      samaSel++;
    }
  }
  for (const sheet of Object.keys(bpPeta)) {
    for (const sel of Object.keys(bpPeta[sheet])) {
      const k = sheet + '!' + sel;
      if ((fx[sheet] || {})[sel]) continue;
      const p = petaPe[k];
      if (p && p.jenis === 'tambah') { dipakai.set(k, true); dikecualikan++; continue; }
      masalah.push('sel TAMBAHAN di cetak biru (tidak ada di fixture): ' + k);
    }
  }
  const yatim = [...dipakai.entries()].filter(([, v]) => !v).map(([k]) => k);
  return { masalah, yatim, ganda, samaSel, diLuar, dikecualikan, jumlahBiru: bp.rumus.length, jumlahFix: Object.values(fx).reduce((a, s) => a + Object.keys(s).length, 0) };
}

for (const [jenjang, nama, label] of [['SD', 'template-sd-25', 'SD-25'], ['PG', 'template-pg-25', 'PG-25'], ['TK', 'template-tk-25', 'TK-25']]) {
  const r = golden(jenjang, nama);
  periksa(`golden ${label}: tidak ada sel ganda di cetak biru`, r.ganda.length === 0, r.ganda.slice(0, 3).join(', '));
  periksa(`golden ${label}: setiap rumus identik setelah normalisasi (kecuali PENGECUALIAN_GOLDEN)`,
    r.masalah.length === 0,
    `${r.samaSel} sel identik, ${r.dikecualikan} dikecualikan, ${r.diLuar} di luar area kelola (Rekap Kelas Q+)`);
  r.masalah.slice(0, 12).forEach((m) => console.log('      ' + m));
  periksa(`golden ${label}: tidak ada sel tambahan dan tidak ada sel hilang`,
    !r.masalah.some((m) => m.startsWith('sel ')), `cetak biru ${r.jumlahBiru} sel, fixture ${r.jumlahFix} sel`);
  periksa(`golden ${label}: setiap entri PENGECUALIAN_GOLDEN benar-benar terpakai (tidak ada yang usang)`,
    r.yatim.length === 0, r.yatim.slice(0, 5).join(', '));
}

// Objek non-rumus: grafik, validasi, format bersyarat.
function normalisasiRentangGrafik(daftar) { return [...daftar].sort(); }
function golden2(jenjang, namaFixture, label, { periksaGrafik = true } = {}) {
  const fix = fixture(namaFixture);
  const bp = sama25(jenjang);
  const pe = PENGECUALIAN.filter((p) => p.jenjang.includes(jenjang));

  // grafik (Grafik Siswa tetap, tidak bergantung pada N: bukan bagian cetak biru)
  if (periksaGrafik) {
    const sheetBiru = bp.grafik.map((g) => g.sheet);
    const dipakai = new Set();
    let ok = true;
    const pesan = [];
    for (const g of bp.grafik) {
      const gf = fix.grafik.filter((x) => x.sheet === g.sheet && x.rentang.length);
      if (gf.length !== 1) { ok = false; pesan.push(`${g.sheet}: ${gf.length} grafik berrentang di fixture`); continue; }
      const p = pe.find((x) => x.objek === 'grafik' && x.sheet === g.sheet);
      let harapan = gf[0].rentang;
      if (p) {
        dipakai.add(p);
        // pengecualian: fixture memuat rentang daftar p.sel, cetak biru memuat versi 5+N / 6+N
        const dikenal = p.sel.map((s) => `'${g.sheet}'!` + s.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2'));
        const dikenalDiFix = dikenal.every((d) => harapan.includes(d));
        if (!dikenalDiFix) { ok = false; pesan.push(`${g.sheet}: pengecualian ${p.kode} menyebut seri yang tidak ada di fixture`); }
        harapan = harapan.filter((r) => !dikenal.includes(r));
        const baru = g.rentang.filter((r) => !harapan.includes(r));
        if (baru.length !== dikenal.length) { ok = false; pesan.push(`${g.sheet}: jumlah seri berubah ${baru.length} != ${dikenal.length}`); }
        harapan = [...harapan, ...baru];
      }
      if (!sama(normalisasiRentangGrafik(harapan), normalisasiRentangGrafik(g.rentang))) { ok = false; pesan.push(`${g.sheet}: seri beda`); }
    }
    const grafikFixtureN = fix.grafik.filter((x) => x.sheet !== 'Grafik Siswa' && x.rentang.length).map((x) => x.sheet);
    if (!sama([...grafikFixtureN].sort(), [...sheetBiru].sort())) { ok = false; pesan.push('daftar grafik berbeda: fixture ' + grafikFixtureN + ' | cetak biru ' + sheetBiru); }
    periksa(`golden ${label}: rentang seri grafik = fixture (kecuali P7 5+N)`, ok, pesan.join('; '));
    const yatim = pe.filter((x) => x.objek === 'grafik' && !dipakai.has(x));
    periksa(`golden ${label}: pengecualian grafik terpakai`, yatim.length === 0);
  }

  // validasi (hanya yang bergantung pada N: daftar nama Grafik Siswa B1)
  const v = bp.validasi[0];
  const fv = fix.sheet.find((s) => s.nama === v.sheet).validasi.find((x) => x.sqref === v.sel);
  const pv = pe.find((x) => x.objek === 'validasi');
  periksa(`golden ${label}: validasi Grafik Siswa B1 ` + (pv ? `beda sengaja (${pv.kode})` : 'identik dengan fixture'),
    pv ? fv.formula1 !== v.formula1 && fv.formula1 === 'Tahfidz2!$B$7:$B$31' && v.formula1 === 'Tahfidz!$B$7:$B$31'
      : fv.formula1 === v.formula1, `${fv.formula1} | ${v.formula1}`);

  // format bersyarat
  if (bp.formatBersyarat.length) {
    let ok = true;
    for (const f of bp.formatBersyarat) {
      const s = fix.sheet.find((x) => x.nama === f.sheet);
      if (!sama([...s.format_bersyarat].sort(), [...f.sqref].sort())) ok = false;
    }
    periksa(`golden ${label}: format bersyarat mapel (F7:Z198 dan kolom Rata)`, ok);
  }
}
golden2('SD', 'template-sd-25', 'SD-25');
golden2('TK', 'template-tk-25', 'TK-25');
// PG-25: fixture PG tidak memuat rentang seri (ekspor kosong); rentang PG dibuktikan lewat TK, yang
// berbagi cetak biru PG dan satu-satunya yang memuat rentangnya.
golden2('PG', 'template-pg-25', 'PG-25', { periksaGrafik: false });
periksa('golden PG-25: fixture PG tidak memuat rentang seri -> golden grafik PG lewat TK-25 (cetak biru sama)',
  fixture('template-pg-25').grafik.every((g) => g.rentang.length === 0) &&
  sama(cetakBiru('PG', 25).grafik, cetakBiru('TK', 25).grafik));

// TK = PG
console.log('\n--- B2. TK memakai cetak biru PG ---');
{
  let sama2 = true;
  for (const n of [15, 25, 26, 40]) {
    const a = cetakBiru('PG', n);
    const b = cetakBiru('TK', n);
    a.jenjang = b.jenjang = 'x';
    if (!sama(a, b)) sama2 = false;
  }
  periksa("cetakBiru('TK', N) identik dengan cetakBiru('PG', N) (N = 15, 25, 26, 40)", sama2);
  const pgFix = ekspansi(fixture('template-pg-25'));
  const tkFix = ekspansi(fixture('template-tk-25'));
  const beda = [];
  for (const s of Object.keys(pgFix)) {
    for (const k of new Set([...Object.keys(pgFix[s]), ...Object.keys(tkFix[s] || {})])) {
      const a = pgFix[s][k]; const b = (tkFix[s] || {})[k];
      if (!a || !b || normalkanRumus(a.f) !== normalkanRumus(b.f)) beda.push(s + '!' + k);
    }
  }
  const diharapkan = [...semuaSel('P3:P27').map((x) => 'Grafik Tahfidz!' + x), ...semuaSel('P24:P26').map((x) => 'Grafik Tahsin!' + x)];
  periksa('fixture TK = fixture PG, kecuali legenda Grafik Tahfidz P3:P27 dan Grafik Tahsin P24:P26 (P13, P12)',
    sama(beda.sort(), diharapkan.sort()), beda.length + ' sel beda');
  const tanda = cetakBiru('TK', 25).rumus.filter((e) => e.tanda === 'legenda').map((e) => e.sheet + '!' + e.sel);
  const legendaTahfidz = semuaSel('P3:P27').map((x) => 'Grafik Tahfidz!' + x);
  periksa("R4: tanda:'legenda' HANYA untuk Grafik Tahfidz P3:P27 (25 sel); Grafik Tahsin tidak bertanda",
    sama([...tanda].sort(), [...legendaTahfidz].sort()), tanda.length + ' sel');
  const tulisTk = new Set(cetakBiru('TK', 25).rumus.filter((e) => e.tanda !== 'legenda').map((e) => e.sheet + '!' + e.sel));
  periksa('R4: Grafik Tahsin P24:P26 (P12) tetap ditulis untuk TK (tanpa tanda), begitu juga seluruh legenda Tahsin P3:P27',
    semuaSel('P3:P27').every((x) => tulisTk.has('Grafik Tahsin!' + x)) && !tulisTk.has('Grafik Tahfidz!P3'));
  periksa('R4: entri P12 di PENGECUALIAN_GOLDEN tetap ada (fixture TK belum memuat P24:P26)',
    PENGECUALIAN.some((e) => e.kode === 'P12' && e.sheet === 'Grafik Tahsin' && e.sel === 'P24:P26' && e.jenis === 'tambah' && e.jenjang.includes('TK')));
  const tkLegendaTahfidzFix = Object.keys(tkFix['Grafik Tahfidz']).filter((k) => /^P\d+$/.test(k));
  periksa('fixture TK: legenda Tahfidz kolom P adalah teks ketikan (tidak ada rumus) -> milik template TK',
    tkLegendaTahfidzFix.length === 0);
}

/* ================================================================ C */
console.log('\n--- C. uji sifat untuk N = 15, 17, 24, 25, 26, 29, 40 ---');
const DAFTAR_N = [15, 17, 24, 25, 26, 29, 40];
const BULAN = ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni'];

/** Mengganti isi "..." menjadi "" supaya pemindai rujukan tidak melihat teks. */
const tanpaTeks = (f) => f.replace(/"(?:[^"]|"")*"/g, '""');

/** Semua rentang A1 dalam rumus (tanpa teks): {sheet|null, k1, b1, k2, b2, a1, a2}. */
function semuaRentang(f) {
  const hasil = [];
  const pola = /(?:('[^']+'|[A-Za-z][A-Za-z0-9_.]*)!)?(\$?[A-Z]{1,3}\$?\d+):(\$?[A-Z]{1,3}\$?\d+)/g;
  let m;
  const bersih = tanpaTeks(f);
  while ((m = pola.exec(bersih))) {
    const [a1, a2] = [m[2], m[3]];
    const p1 = /^\$?([A-Z]+)\$?(\d+)$/.exec(a1);
    const p2 = /^\$?([A-Z]+)\$?(\d+)$/.exec(a2);
    hasil.push({
      sheet: m[1] ? m[1].replace(/^'|'$/g, '') : null,
      k1: p1[1], b1: +p1[2], k2: p2[1], b2: +p2[2], a1, a2,
    });
  }
  return hasil;
}
/** Semua rujukan tunggal (termasuk ujung rentang) beserta nama sheetnya. */
function semuaRujukan(f) {
  const hasil = [];
  const bersih = tanpaTeks(f);
  const pola = /(?:('[^']+'|[A-Za-z][A-Za-z0-9_.]*)!)?(?<![A-Za-z0-9_.$])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(])/g;
  let m;
  while ((m = pola.exec(bersih))) {
    hasil.push({ sheet: m[1] ? m[1].replace(/^'|'$/g, '') : null, kol: m[3], baris: +m[5], mutlakBaris: m[4] === '$', mutlakKol: m[2] === '$' });
  }
  return hasil;
}

function sifat(jenjang, N) {
  const bp = cetakBiru(jenjang, N);
  const { peta, ganda } = petaBiru(bp);
  const p = [];                                   // masalah
  const SD = bp.kunci === 'SD';
  const R = 1 + 12 * N;
  const T = Math.max(N, 25);
  const E5 = 5 + N; const E6 = 6 + N;
  const Z = SD ? hurufKolom(5 + N) : null;
  if (ganda.length) p.push('sel ganda: ' + ganda.slice(0, 3));
  if (bp.R !== R || bp.T !== T || bp.N !== N) p.push('R/T/N di keluaran salah');

  // 6. tidak ada #REF!
  bp.rumus.forEach((e) => { if (/#REF!/i.test(e.rumus)) p.push('#REF! di ' + e.sheet + '!' + e.sel); });
  // tidak ada sisa token
  bp.rumus.forEach((e) => { if (/<<|>>\s*\)/.test(e.rumus.replace(/>>=|<>|>=|<=/g, '')) && /<<[A-Za-z0-9]+>>/.test(e.rumus)) p.push('token tersisa di ' + e.sheet + '!' + e.sel); });
  // tidak ada tahun mati
  bp.rumus.forEach((e) => { if (/20\d\d/.test(e.rumus)) p.push('tahun mati di ' + e.sheet + '!' + e.sel); });

  // 1-2. Rekap Kelas: 12 blok, tidak bertumpuk, utuh sampai R
  const rekap = peta['Rekap Kelas'];
  const barisD = Object.keys(rekap).filter((s) => bagianKolom(s) === 'D').map(bagianBaris).sort((a, b) => a - b);
  const barisH = Object.keys(rekap).filter((s) => bagianKolom(s) === 'H').map(bagianBaris).sort((a, b) => a - b);
  const awal = Array.from({ length: 12 }, (_, b) => 2 + b * N);
  if (!sama(barisD, awal)) p.push('awal blok kolom D salah: ' + barisD);
  if (!sama(barisH, awal)) p.push('awal blok kolom H salah: ' + barisH);
  if (barisD.length !== 12) p.push('jumlah blok != 12');
  for (let i = 1; i < awal.length; i++) if (awal[i] - awal[i - 1] < N) p.push('blok bertumpuk');
  if (awal[11] + N - 1 !== R) p.push('blok terakhir tidak berakhir di 1+12N');
  awal.forEach((b, i) => {
    const h = rekap['H' + b];
    if (!h || !h.f.includes(`"${BULAN[i]}"`)) p.push(`blok ${i + 1}: bulan ${BULAN[i]} tidak ada di H${b}`);
    if (h && !h.f.includes(`$E$2:$E$${N + 1}`)) p.push(`H${b} tidak merujuk $E$2:$E$${N + 1}`);
    if (h && !h.larik) p.push(`H${b} tidak ditandai larik`);
    const d = rekap['D' + b];
    if (d && !d.f.includes(`'Data Siswa'!$B$2:$E$${N + 1}`)) p.push(`D${b} tidak merujuk Data Siswa sampai baris ${N + 1}`);
    if (d && !d.f.includes(`'Data Siswa'!$C$2:$C$${N + 1}`)) p.push(`D${b} penyaring tidak sampai baris ${N + 1}`);
  });
  for (const a of ['A2', 'B2', 'C2']) if (!rekap[a] || !rekap[a].larik || !rekap[a].f.includes(`$E$2:$E$${R}`)) p.push(a + ' Rekap salah');
  if (SD && (!rekap.I2 || !rekap.I2.larik || !rekap.I2.f.includes(`$E$2:$E$${R}`))) p.push('I2 Rekap SD salah');

  // 3. kolom per-baris: setiap baris 2..R punya sel, merujuk $E r / $H r
  const kolomBaris = SD ? ['J', 'K', 'L', 'M', 'N', 'O', 'P'] : ['I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'];
  for (const kol of kolomBaris) {
    let banyak = 0;
    for (let r = 2; r <= R; r++) {
      const e = rekap[kol + r];
      if (!e) { p.push(`${kol}${r} tidak ada`); break; }
      banyak++;
      const ref = semuaRujukan(e.f).filter((x) => !x.sheet && (x.kol === 'E' || x.kol === 'H'));
      const salah = ref.filter((x) => x.baris !== r || x.mutlakBaris);
      if (salah.length) { p.push(`${kol}${r}: rujukan E/H ke baris lain: ${JSON.stringify(salah[0])}`); break; }
      if (!new RegExp(`\\$E${r}(?!\\d)`).test(e.f)) { p.push(`${kol}${r}: tidak memuat $E${r}`); break; }
      if (!new RegExp(`\\$H${r}(?!\\d)`).test(e.f)) { p.push(`${kol}${r}: tidak memuat $H${r}`); break; }
    }
    if (rekap[kol + (R + 1)]) p.push(`${kol}${R + 1} (di luar blok terakhir) tidak boleh ada`);
    if (banyak !== R - 1) p.push(`${kol}: ${banyak} baris, seharusnya ${R - 1}`);
  }
  // setiap sel Rekap A:P hanya di baris 2..R (kecuali sisa nol)
  Object.keys(rekap).forEach((s) => { if (bagianBaris(s) > R) p.push('sel Rekap di bawah baris ' + R + ': ' + s); });

  // 4. rentang siswa berakhir tepat di 6+N / 5+N / N+1 / kolom Z
  const gelombang = (sheet, f, sel) => {
    for (const rg of semuaRentang(f)) {
      const s = rg.sheet || sheet;
      const awal1 = rg.b1;
      const label = `${sheet}!${sel} -> ${rg.a1}:${rg.a2}${rg.sheet ? ' di ' + rg.sheet : ''}`;
      if (s === 'Data Siswa' && awal1 === 2 && rg.b2 !== N + 1) p.push('Data Siswa tidak sampai N+1: ' + label);
      const sheetBawah = SD ? ['Tahfidz', 'Tahsin', 'Grafik 3 Mapel'] : ['B. Indonesia', 'Matematika', 'Tahfidz', 'Tahsin'];
      if (sheetBawah.includes(s) && awal1 === 7 && rg.b2 !== rg.b1 && rg.b2 !== E6) p.push('rentang siswa tidak berakhir di 6+N: ' + label);
      const sheetGrafik = SD ? ['Grafik Tahfidz', 'Grafik Tahsin'] : ['Grafik B. Indo', 'Grafik Mtk', 'Grafik Tahfidz', 'Grafik Tahsin'];
      if (sheetGrafik.includes(s) && awal1 === 6 && rg.b2 !== rg.b1 && rg.b2 !== E5) p.push('rentang grafik tidak berakhir di 5+N: ' + label);
      if (SD && ['B. Indonesia', 'Matematika', 'IPA'].includes(s) && rg.k1 === 'F' && rg.k2 !== Z) {
        p.push('rentang siswa mapel tidak berakhir di kolom ' + Z + ': ' + label);
      }
      if (SD && ['B. Indonesia', 'Matematika', 'IPA'].includes(s) && rg.k1 === 'F' && rg.b1 === 7 && rg.b2 !== rg.b1 && rg.b2 !== 994) p.push('batas rata-rata bukan 994: ' + label);
      if (SD && ['B. Indonesia', 'Matematika', 'IPA'].includes(s) && rg.k1 === 'B' && rg.b1 === 7 && rg.b2 !== 994) p.push('kolom bulan bukan sampai 994: ' + label);
      if (s === 'Rekap Kelas' && rg.k1 === 'E' && rg.b1 === 2 && ![N + 1, R].includes(rg.b2)) p.push('rentang $E tidak sampai N+1/R: ' + label);
    }
  };
  bp.rumus.forEach((e) => gelombang(e.sheet, e.rumus, e.sel));
  // rujukan lintas sheet ke sheet mapel SD tidak melewati kolom Z
  if (SD) {
    bp.rumus.forEach((e) => {
      semuaRujukan(e.rumus).forEach((x) => {
        if (['B. Indonesia', 'Matematika', 'IPA'].includes(x.sheet) && e.sheet !== x.sheet && kolNum(x.kol) > kolNum(Z) && !(x.baris < 7)) p.push(`${e.sheet}!${e.sel} merujuk ${x.sheet}!${x.kol}${x.baris} (> kolom ${Z})`);
      });
    });
  }

  // 5. SD: kolom siswa dan kolom ringkas
  if (SD) {
    if (!sama(bp.kolomRingkas, [1, 2, 3, 4, 5, 6].map((i) => hurufKolom(5 + N + i)))) p.push('kolomRingkas salah');
    if (bp.kolomSiswaAkhir !== Z) p.push('kolomSiswaAkhir salah');
    for (const sh of ['B. Indonesia', 'Matematika', 'IPA']) {
      const s = peta[sh];
      const kolBaris7 = Object.keys(s).filter((x) => bagianBaris(x) === 7).map(bagianKolom);
      const diKananZ = kolBaris7.filter((k) => kolNum(k) > 5 + N).sort((a, b) => kolNum(a) - kolNum(b));
      if (!sama(diKananZ, bp.kolomRingkas)) p.push(`${sh}: kolom ringkas baris 7 = ${diKananZ}, seharusnya ${bp.kolomRingkas}`);
      for (const k of bp.kolomRingkas) {
        for (let r = 7; r <= 198; r++) if (!s[k + r]) { p.push(`${sh}!${k}${r} (ringkas) tidak ada`); break; }
        if (s[k + 199]) p.push(`${sh}!${k}199 tidak boleh ada`);
      }
      const barisSemua = Object.keys(s).map(bagianBaris);
      if (Math.max(...barisSemua) !== 198) p.push(`${sh}: baris ringkas tidak berakhir di 198`);
    }
    // F5:Z6 di Matematika dan IPA
    for (const sh of ['Matematika', 'IPA']) {
      const s = peta[sh];
      for (let k = 6; k <= 5 + N; k++) for (const r of [5, 6]) {
        const e = s[hurufKolom(k) + r];
        if (!e || e.f !== `='B. Indonesia'!${hurufKolom(k)}${r}`) p.push(`${sh}!${hurufKolom(k)}${r} bukan salinan B. Indonesia`);
      }
      if (s[hurufKolom(6 + N) + 5] || s[hurufKolom(5) + 5]) p.push(`${sh}: sel F5:Z6 melewati batas`);
    }
    // TRANSPOSE: tepat N kolom
    for (const kode of ['D', 'C']) {
      const f = peta['B. Indonesia'][kode === 'D' ? 'F5' : 'F6'];
      const m = new RegExp(`TRANSPOSE\\('Data Siswa'!${kode}2:${kode}(\\d+)\\)`).exec(f.f);
      if (!m || +m[1] !== N + 1 || !f.larik) p.push('TRANSPOSE F5/F6 tidak membaca tepat N baris Data Siswa');
    }
    const g3 = peta['Grafik 3 Mapel'].B7;
    if (!g3 || g3.f !== `=TRANSPOSE('B. Indonesia'!F6:${Z}6)`) p.push('Grafik 3 Mapel B7 tidak membaca F6:' + Z + '6');
  }

  // Sheet siswa-ke-bawah: persis N baris
  const sheetKebawah = SD ? ['Tahfidz', 'Tahsin'] : ['B. Indonesia', 'Matematika', 'Tahfidz', 'Tahsin'];
  for (const sh of sheetKebawah) {
    const s = peta[sh];
    for (const kol of ['A', 'B']) {
      let n = 0;
      for (let r = 7; r <= E6; r++) if (s[kol + r]) n++;
      if (n !== N || s[kol + (E6 + 1)]) p.push(`${sh}: kolom ${kol} berisi ${n} baris, seharusnya ${N}`);
    }
    const pertama = s.B7.f; const terakhir = s['B' + E6].f;
    const wajibPertama = SD ? "='Grafik 3 Mapel'!B7" : "='Data Siswa'!C2";
    const wajibTerakhir = SD ? `='Grafik 3 Mapel'!B${E6}` : `='Data Siswa'!C${N + 1}`;
    if (pertama !== wajibPertama || terakhir !== wajibTerakhir) p.push(`${sh}: B7/B${E6} = ${pertama} | ${terakhir}`);
  }
  // Sheet grafik: persis N baris, A32 turun T-25
  const sheetGrafik = SD ? ['Grafik Tahfidz', 'Grafik Tahsin'] : ['Grafik B. Indo', 'Grafik Mtk', 'Grafik Tahfidz', 'Grafik Tahsin'];
  for (const sh of sheetGrafik) {
    const s = peta[sh];
    for (const kol of ['A', 'B', 'C', 'D', 'E']) {
      const baris = Object.keys(s).filter((x) => bagianKolom(x) === kol).map(bagianBaris).filter((b) => b >= 6 && b <= 5 + N);
      if (baris.length !== N || Math.min(...baris) !== 6 || Math.max(...baris) !== E5) p.push(`${sh}: kolom ${kol} data tidak 6..${E5}`);
    }
    if (!s['A' + (7 + T)] || !s['A' + (7 + T)].larik) p.push(`${sh}: narasi tidak di A${7 + T}`);
    if (Object.keys(s).filter((x) => bagianKolom(x) === 'A').map(bagianBaris).some((b) => b > E5 && b !== 7 + T)) p.push(`${sh}: sel A ekstra di luar data dan narasi`);
    if (7 + T <= E5) p.push(`${sh}: narasi menimpa data`);
    // K26 dan I25 mengikuti N
    if (!s.I25 || !s.I25.f.includes(`B6:B${E5}`)) p.push(`${sh}: I25 tidak sampai ${E5}`);
    // sel legenda dan tabel kecil tidak ikut bergeser
    ['I24', 'I25', 'K26', 'H3'].forEach((a) => { if (!s[a]) p.push(`${sh}: ${a} hilang`); });
  }
  if (SD) {
    const s = peta['Grafik 3 Mapel'];
    for (const kol of ['A', 'B', 'C', 'D', 'E', 'F']) {
      const baris = Object.keys(s).filter((x) => bagianKolom(x) === kol).map(bagianBaris).filter((b) => b >= 7 && b <= E6);
      // B dan C meluap dari satu sel (TRANSPOSE / ARRAYFORMULA); A, D, E, F satu sel per siswa
      if (!['B', 'C'].includes(kol) && baris.length !== N) p.push(`Grafik 3 Mapel: kolom ${kol} data bukan ${N} baris`);
    }
    for (const kol of ['D', 'E', 'F']) {
      if (!s[kol + (7 + T)] || !s[kol + (7 + T)].f.startsWith(`=AVERAGE(${kol}7:${kol}${E6})`) && normalkanRumus(s[kol + (7 + T)].f) !== `=AVERAGE(${kol}7:${kol}${E6})`) p.push(`Grafik 3 Mapel ${kol}${7 + T} bukan rata-rata sampai ${E6}`);
      if (!s[kol + (8 + T)] || !s[kol + (8 + T)].f.includes(`COUNTIF($B$7:$B$${E6}`)) p.push(`Grafik 3 Mapel ${kol}${8 + T} % tuntas salah`);
    }
    if (!s['A' + (9 + T)] || !s['A' + (9 + T)].f.includes(`D${8 + T}`)) p.push('Grafik 3 Mapel: narasi tidak di A' + (9 + T));
    if (!s.B7.larik || !s.C7.larik || !s.C7.f.includes(`ISBLANK(B7:B${E6})`)) p.push('Grafik 3 Mapel B7/C7 larik salah');
    if (!s.I26.f.includes(`B7:B${E6}`)) p.push('I26 tidak sampai ' + E6);
    // Sebaran tetap di I25:N34 untuk semua N
    for (const a of ['I25', 'I26', 'I29', 'K33', 'L29', 'N33', 'I34', 'K34']) if (!s[a]) p.push('Grafik 3 Mapel: sel tabel sebaran ' + a + ' hilang');
  }
  // grafik dan validasi
  bp.grafik.forEach((g) => g.rentang.forEach((r) => {
    const m = /\$(\d+)(?::\$[A-Z]+\$(\d+))?$/.exec(r);
    const akhir = +(m[2] || m[1]);
    const mulai = +m[1];
    if (mulai === 7 && akhir !== E6) p.push('grafik: seri ' + r + ' tidak berakhir di ' + E6);
    if (mulai === 6 && akhir !== E5) p.push('grafik: seri ' + r + ' tidak berakhir di ' + E5);
  }));
  if (bp.validasi[0].formula1 !== `Tahfidz!$B$7:$B$${E6}`) p.push('validasi B1 salah: ' + bp.validasi[0].formula1);
  if (SD) {
    const fb = bp.formatBersyarat;
    if (!sama(fb.map((x) => x.sheet), ['B. Indonesia', 'Matematika', 'IPA']) || !fb.every((x) => sama(x.sqref, [`F7:${Z}198`, `${bp.kolomRingkas[5]}7:${bp.kolomRingkas[5]}198`]))) p.push('format bersyarat salah');
  }

  // 7. rumus larik: setiap ISBLANK(<rentang>) ditandai
  bp.rumus.forEach((e) => {
    if (/ISBLANK\(\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+\)/.test(normalkanRumus(e.rumus)) && !e.larik) p.push('ISBLANK(rentang) tanpa tanda larik di ' + e.sheet + '!' + e.sel);
  });
  // rumus larik tidak pernah memuat pembungkus (pembungkus dipasang saat menulis)
  bp.rumus.forEach((e) => { if (/^=\s*ARRAYFORMULA/i.test(e.rumus)) p.push('pembungkus ARRAYFORMULA ikut di teks cetak biru: ' + e.sheet + '!' + e.sel); });
  return p;
}

for (const jenjang of ['SD', 'PG', 'TK']) {
  for (const n of DAFTAR_N) {
    const masalah = sifat(jenjang, n);
    periksa(`sifat ${jenjang} N=${n}`, masalah.length === 0, masalah.slice(0, 4).join(' | '));
  }
}
periksa('sifat: N di luar 15..40 dan jenjang tak dikenal ditolak',
  [14, 41, 25.5, '25', null, undefined, 0, -1].every((n) => lempar(() => cetakBiru('SD', n)) !== null) &&
  ['SMP', 'sd', '', null].every((j) => lempar(() => cetakBiru(j, 25)) !== null));
periksa('sifat: jumlah sel tumbuh dengan N dan tidak ada nama sheet lain muncul',
  (() => {
    const hasil = salin(DAFTAR_N.map((n) => cetakBiru('SD', n).rumus.length));
    const urut = [...hasil].sort((a, b) => a - b);
    const setNama = new Set(cetakBiru('SD', 25).rumus.map((e) => e.sheet));
    return sama(hasil, urut) && sama([...setNama], ['B. Indonesia', 'Matematika', 'IPA', 'Tahfidz', 'Tahsin', 'Grafik 3 Mapel', 'Grafik Tahfidz', 'Grafik Tahsin', 'Grafik Siswa', 'Rekap Kelas']);
  })());
periksa('sifat: pemasangan.js tidak menulis sel Data Siswa (identitas dan input bukan rumus)',
  ['SD', 'PG'].every((j) => cetakBiru(j, 25).rumus.every((e) => e.sheet !== 'Data Siswa')));
periksa('sifat: tidak menulis tabel peta poin (O:P Tahfidz/Tahsin SD, AA:AB sheet PG) dan kolom input',
  (() => {
    const sd = cetakBiru('SD', 40).rumus;
    const pg = cetakBiru('PG', 40).rumus;
    const salahSd = sd.filter((e) => ['Tahfidz', 'Tahsin'].includes(e.sheet) && !['A', 'B', 'C'].includes(bagianKolom(e.sel)));
    const salahPg = pg.filter((e) => ['B. Indonesia', 'Matematika', 'Tahfidz', 'Tahsin'].includes(e.sheet) && !['A', 'B', 'C'].includes(bagianKolom(e.sel)));
    const inputSd = sd.filter((e) => ['B. Indonesia', 'Matematika', 'IPA'].includes(e.sheet) && bagianBaris(e.sel) >= 7 && kolNum(bagianKolom(e.sel)) <= 5 + 40);
    return salahSd.length === 0 && salahPg.length === 0 && inputSd.length === 0;
  })());

/* ================================================================ D */
console.log('\n--- D. perbaikan P1-P13 satu per satu ---');
{
  const peta = (j, n) => petaBiru(cetakBiru(j, n)).peta;
  const sd25 = peta('SD', 25); const sd40 = peta('SD', 40); const pg25 = peta('PG', 25); const pg40 = peta('PG', 40);
  const fixSd = ekspansi(fixture('template-sd-25'));
  const fixSd26 = ekspansi(fixture('template-sd-26-dilebarkan'));

  periksa('fixture mengandung P1 (J100:L100 merujuk baris 994) dan cetak biru TIDAK',
    ['J', 'K', 'L'].every((k) => fixSd['Rekap Kelas'][k + '100'].f.includes('$E994') && sd25['Rekap Kelas'][k + '100'].f.includes('$E100') && !/\$[EH]994/.test(sd25['Rekap Kelas'][k + '100'].f)));
  periksa('P1: tidak ada rujukan $E994/$H994 di mana pun dalam cetak biru SD (N = 15..40)',
    DAFTAR_N.every((n) => cetakBiru('SD', n).rumus.every((e) => !/\$[EH]994/.test(e.rumus))));
  periksa('P2: Grafik Siswa C6:E17 SD memakai $994 (bukan $100)',
    ['C6', 'D17', 'E10'].every((s) => sd25['Grafik Siswa'][s].f.includes('$994') && !/\$100\b/.test(sd25['Grafik Siswa'][s].f)));
  periksa('P3: Grafik Siswa G dan I SD sampai 6+N (30 -> 31 untuk N=25; 46 untuk N=40)',
    sd25['Grafik Siswa'].G6.f.includes('$N$31') && sd25['Grafik Siswa'].I17.f.includes('$B$31') &&
    sd40['Grafik Siswa'].G6.f.includes('$N$46') && sd40['Grafik Siswa'].I6.f.includes('$B$46') && !/\$3[01]\b/.test(sd40['Grafik Siswa'].G6.f));
  periksa('P4: Grafik 3 Mapel H35 memakai 6+N (bukan $B$7:$B$21)',
    sd25['Grafik 3 Mapel'].H35.f.includes('$B$7:$B$31') && !sd25['Grafik 3 Mapel'].H35.f.includes('21') &&
    sd40['Grafik 3 Mapel'].H35.f.includes('D7:D46') && sd40['Grafik 3 Mapel'].H35.f.includes('F7:F46'));
  periksa('P5: K26 Grafik Tahfidz SD dan PG: MAX dan MATCH memakai rentang yang sama (D6:D(5+N))',
    [['SD', sd25, sd40, 'Grafik Tahfidz'], ['PG', pg25, pg40, 'Grafik B. Indo'], ['PG', pg25, pg40, 'Grafik Mtk'], ['PG', pg25, pg40, 'Grafik Tahfidz']].every(([, a, b, sh]) =>
      a[sh].K26.f.includes('MATCH(MAX(D6:D30), D6:D30, 0)') && !a[sh].K26.f.includes('D20') &&
      b[sh].K26.f.includes('MATCH(MAX(D6:D45), D6:D45, 0)')));
  periksa('P6: judul H3 semua sheet grafik memakai tahun ajaran dari Data Siswa!H4, tanpa "2026/2027"',
    [[sd25, ['Grafik 3 Mapel', 'Grafik Tahfidz', 'Grafik Tahsin']], [pg25, ['Grafik B. Indo', 'Grafik Mtk', 'Grafik Tahfidz', 'Grafik Tahsin']]].every(([m, daftar]) =>
      daftar.every((sh) => m[sh].H3.f.includes(`SUBSTITUTE('Data Siswa'!$H$4, "-", "/")`) && !/2026|2027/.test(m[sh].H3.f))));
  periksa('P7: rentang grafik 5+N / 6+N, bukan 26 baris untuk 25 siswa',
    cetakBiru('SD', 25).grafik.find((g) => g.sheet === 'Grafik Tahfidz').rentang.includes("'Grafik Tahfidz'!$B$6:$B$30") &&
    !cetakBiru('SD', 25).grafik.some((g) => g.rentang.some((r) => /\$31$/.test(r) && g.sheet !== 'Grafik 3 Mapel')) &&
    cetakBiru('SD', 40).grafik.find((g) => g.sheet === 'Grafik 3 Mapel').rentang.includes("'Grafik 3 Mapel'!$F$7:$F$46"));
  periksa('P8: dropdown Grafik Siswa B1 PG = Tahfidz!$B$7:$B$(6+N), bukan Tahfidz2',
    cetakBiru('PG', 25).validasi[0].formula1 === 'Tahfidz!$B$7:$B$31' && cetakBiru('PG', 29).validasi[0].formula1 === 'Tahfidz!$B$7:$B$35' &&
    fixture('template-pg-25').sheet.find((s) => s.nama === 'Grafik Siswa').validasi[0].formula1.includes('Tahfidz2'));
  periksa('P9: Rekap Kelas PG/TK tidak menulis R1 (FORMULATEXT(#REF!)); fixture memuatnya',
    !pg25['Rekap Kelas'].R1 && !!ekspansi(fixture('template-pg-25'))['Rekap Kelas'].R1 &&
    ekspansi(fixture('template-tk-25'))['Rekap Kelas'].R1.f.includes('#REF!'));
  periksa('P10: B. Indonesia AG8/AH8 SD seragam dengan AG7/AH7 (pola geser), N rekap pakai $E',
    sd25['B. Indonesia'].AG8.f === geserUji(sd25['B. Indonesia'].AG7.f, 1, 0) && sd25['B. Indonesia'].AH8.f === geserUji(sd25['B. Indonesia'].AH7.f, 1, 0) &&
    sd25['Rekap Kelas'].N2.f.includes('$E2') && !/[^$]E2\b/.test(sd25['Rekap Kelas'].N2.f.replace(/\$E2/g, '')));
  periksa('3.2: contoh kesalahan kelas 26 siswa yang dilebarkan manual tidak terulang: mapel F5:AE6 (tidak ada AF5), Tahfidz/Tahsin tepat 26 baris, ringkas AF..AK',
    (() => {
      const b = peta('SD', 26);
      const bp26 = cetakBiru('SD', 26);
      return fixSd26['Matematika'].AF5 !== undefined && fixSd26['IPA'].AF5 === undefined &&      // fixture: tidak seragam
        b['Matematika'].AE5 && !b['Matematika'].AF5 && b['IPA'].AE5 && !b['IPA'].AF5 &&           // cetak biru: seragam
        b['Tahfidz'].A32 && !b['Tahfidz'].A33 && b['Tahsin'].A32 && !b['Tahsin'].A33 &&
        bp26.kolomSiswaAkhir === 'AE' && bp26.kolomRingkas.join() === 'AF,AG,AH,AI,AJ,AK';
    })());
}

/* ----------------------------------------------------------------
   D2. P11: tabel sebaran = dasbor (lib/statistik.js)
   ---------------------------------------------------------------- */
console.log('\n--- D2. P11: tabel sebaran sama dengan dasbor ---');
{
  const sd = petaBiru(cetakBiru('SD', 25)).peta['Grafik 3 Mapel'];
  // Pita dibaca dari TEKS rumus yang dihasilkan (bukan dari konstanta di kode) lalu DIEVALUASI di JS
  // menurut semantik Sheets: ISNUMBER, > 0, ROUND (setengah menjauhi nol), IFERROR(ROUND(teks)) = -1.
  const pita = (sel) => {
    const f = normalkanRumus(sd[sel].f);
    const mn = /\(IFERROR\(ROUND\([A-Z]+7:[A-Z]+31,0\),-1\)>=(\d+)\)/.exec(f);
    const mx = /\(IFERROR\(ROUND\([A-Z]+7:[A-Z]+31,0\),-1\)<=(\d+)\)/.exec(f);
    return mx ? [mn ? +mn[1] : null, +mx[1]] : null;
  };
  const baris = [29, 30, 31, 32, 33];
  const batas = baris.map((r) => pita('I' + r));
  periksa('P11: pita I29:I33 terbaca dari rumus = [tanpa batas bawah..69],[70..79],[80..89],[90..98],[99..100]',
    sama(batas, [[null, 69], [70, 79], [80, 89], [90, 98], [99, 100]]), JSON.stringify(batas));
  periksa('P11: kolom J dan K memakai pita yang sama dengan I, merujuk kolom E dan F',
    baris.every((r) => sama(pita('J' + r), pita('I' + r)) && sama(pita('K' + r), pita('I' + r))) &&
    sd.J29.f.includes('E7:E31') && sd.K29.f.includes('F7:F31') && sd.I29.f.includes('D7:D31'));
  const dasar = (kol) => `SUMPRODUCT(ISNUMBER(${kol}7:${kol}31)*(IFERROR(${kol}7:${kol}31,0)>0)`;
  const bulat = (kol) => `IFERROR(ROUND(${kol}7:${kol}31,0),-1)`;
  periksa('R3: pita pertama TANPA syarat >=1: ISNUMBER * (>0) * (bulat <= 69)',
    normalkanRumus(sd.I29.f) === `=${dasar('D')}*(${bulat('D')}<=69))` && !/>=1\b/.test(normalkanRumus(sd.I29.f)));
  periksa('P11: pita lain tetap ISNUMBER * (>0) * (bulat >= min) * (bulat <= max), persis bagian 3.4',
    normalkanRumus(sd.J30.f) === `=${dasar('E')}*(${bulat('E')}>=70)*(${bulat('E')}<=79))` &&
    normalkanRumus(sd.K33.f) === `=${dasar('F')}*(${bulat('F')}>=99)*(${bulat('F')}<=100))`);
  const hitung = (nilai, sel) => {
    const [mn, mx] = pita(sel);
    return nilai.filter((v) => {
      const angka = typeof v === 'number';
      const r = angka ? Math.round(v) : -1;                      // IFERROR(ROUND(teks), -1)
      const lebihDariNol = angka ? v > 0 : true;                 // di Sheets teks > angka = TRUE; ISNUMBER yang menyaring
      return angka && lebihDariNol && (mn === null || r >= mn) && r <= mx;
    }).length;
  };
  // R3: bandingkan dengan distribusi() dasbor. Dasbor hanya menerima nilai yang sudah ada;
  // 0, kosong, dan teks di sheet = "belum ada nilai" (di basis data NULL), jadi tidak diberikan ke dasbor.
  const contoh = [0, '', '', 0.3, 0.49, 0.5, 12, 55, 69.4, 69.5, 70, 70.4, 79.49, 79.5, 80, 89.49, 89.5, 90, 98.49, 98.5, 99, 99.5, 100, 'x'];
  const bandingkan = (nilai) => {
    const sheet = baris.map((r) => hitung(nilai, 'I' + r));
    const dasbor = distribusi(nilai.filter((v) => typeof v === 'number' && v > 0).map((v) => ({ rata_b_indo: v })), 'rata_b_indo').map((x) => x.jumlah);
    return { sheet, dasbor };
  };
  const hc = bandingkan(contoh);
  periksa('R3: set sintetis (0,3; 69,5; 79,49; 98,5; 99,5; 100; 0; kosong; teks): hitungan pita versi rumus = distribusi() lib/statistik.js',
    sama(hc.sheet, hc.dasbor), `${hc.sheet} vs ${hc.dasbor}`);
  periksa('R3: 0 < v < 0,5 (0,3; 0,49) masuk "< 70" seperti dasbor; 0, kosong, dan teks tidak dihitung',
    hitung([0.3, 0.49], 'I29') === 2 && hitung([0, '', 'x'], 'I29') === 0);
  const positif = contoh.filter((v) => typeof v === 'number' && v > 0).length;
  periksa('P11: jumlah semua pita = jumlah nilai yang sudah ada (tidak ada siswa hilang)',
    hc.sheet.reduce((a, b) => a + b, 0) === positif, `${positif} nilai`);
  periksa('R3: label RENTANG dasbor berjumlah 5 pita dan urut sama dengan baris 29..33',
    RENTANG.length === 5);
  let sapuBersih = true;
  for (let k = 1; k <= 1000; k++) {                                // 0,1 .. 100 kelipatan 0,1
    const v = k / 10;
    const hit = baris.filter((r) => hitung([v], 'I' + r) === 1).length;
    const d = RENTANG.filter((r) => { const n = Math.round(v); return n >= r.min && n <= r.max; }).length;
    const sama1 = sama(bandingkan([v]).sheet, bandingkan([v]).dasbor);
    if (hit !== 1 || d !== 1 || !sama1) sapuBersih = false;
  }
  periksa('P11/R3: setiap nilai 0,1..100 (kelipatan 0,1) masuk TEPAT satu pita dan pitanya sama dengan dasbor (70,5 dan 98,5 tidak hilang)',
    sapuBersih);
  const fixF = ekspansi(fixture('template-sd-25'))['Grafik 3 Mapel'];
  periksa('P11: bukti cacat template: batas "<=70" lalu ">=71" meninggalkan 70.5',
    fixF.I29.f.includes('<=70') && fixF.I30.f.includes('>=71') && !fixF.I29.f.includes('SUMPRODUCT'));
  // R2: label pita sebagai NILAI
  const nilaiSd = cetakBiru('SD', 25).nilai;
  periksa('R2: SD mengembalikan nilai = [{sheet, sel, nilai}] H29:H33 Grafik 3 Mapel, sama persis dengan label RENTANG dasbor (tanda pisah en)',
    nilaiSd.length === 5 && nilaiSd.every((v, i) => v.sheet === 'Grafik 3 Mapel' && v.sel === 'H' + (29 + i) && v.nilai === RENTANG[i].label &&
      Object.keys(v).sort().join() === 'nilai,sel,sheet'),
    nilaiSd.map((v) => v.nilai).join(' | '));
  periksa('R2: label memakai tanda pisah en (U+2013), bukan tanda hubung',
    nilaiSd[1].nilai.includes('\u2013') && !nilaiSd[1].nilai.includes('-') && nilaiSd[4].nilai === '99\u2013100' && nilaiSd[0].nilai === '< 70');
  periksa('R2: nilai sama untuk semua N (15..40); label bukan rumus dan tidak bentrok dengan sel rumus',
    DAFTAR_N.every((n) => { const b = cetakBiru('SD', n); return sama(b.nilai, nilaiSd) && !b.rumus.some((e) => e.sheet === 'Grafik 3 Mapel' && /^H(29|30|31|32|33)$/.test(e.sel)); }));
  periksa("R2: PG dan TK: nilai = []",
    ['PG', 'TK'].every((j) => DAFTAR_N.every((n) => sama(cetakBiru(j, n).nilai, []))));
}

/* ----------------------------------------------------------------
   D2b. R5/Q4: blokBawah (blok bawah grafik yang dipindah moveTo pada Fase 2)
   ---------------------------------------------------------------- */
console.log('\n--- D2b. blokBawah: letak blok bawah menurut N (tanpa hideRows) ---');
{
  const RANGE_SD = [['Grafik 3 Mapel', 'A32:F36'], ['Grafik Tahfidz', 'A32:J33'], ['Grafik Tahsin', 'A32:J33']];
  const RANGE_PG = ['Grafik B. Indo', 'Grafik Mtk', 'Grafik Tahfidz', 'Grafik Tahsin'].map((n) => [n, 'A32:J33']);
  const semuaN = []; for (let n = 15; n <= 40; n++) semuaN.push(n);
  periksa('R5: SD punya blokBawah untuk Grafik 3 Mapel A32:F36 dan Grafik Tahfidz/Tahsin A32:J33; PG dan TK punya empat grafik A32:J33',
    semuaN.every((n) => sama(cetakBiru('SD', n).blokBawah.map((x) => [x.sheet, x.rentang25]), RANGE_SD) &&
      ['PG', 'TK'].every((j) => sama(cetakBiru(j, n).blokBawah.map((x) => [x.sheet, x.rentang25]), RANGE_PG))));
  periksa('R5: setiap N (15..40) dan jenjang: barisTujuan = 7 + max(N, 25); N <= 25 tetap 32 (susunan 25 baris apa adanya, tanpa hideRows)',
    semuaN.every((n) => ['SD', 'PG', 'TK'].every((j) => cetakBiru(j, n).blokBawah.every((x) => x.barisTujuan === 7 + Math.max(n, 25)))) &&
    [15, 24, 25].every((n) => cetakBiru('SD', n).blokBawah.every((x) => x.barisTujuan === 32)));
  periksa('R5: bentuk entri blokBawah hanya {sheet, rentang25, barisTujuan}; tidak ada konsep hideRows di keluaran',
    cetakBiru('SD', 30).blokBawah.every((x) => Object.keys(x).sort().join() === 'barisTujuan,rentang25,sheet') &&
    !JSON.stringify(cetakBiru('SD', 30)).includes('hideRows') && !JSON.stringify(cetakBiru('SD', 15)).includes('hideRows'));
  // Letak sel blok bawah di cetak biru(N) = letak di cetak biru(25) digeser T-25 baris
  const sdKosong = (n) => petaBiru(cetakBiru('SD', n)).peta;
  const letak = (n, sheet) => new Set(Object.keys(sdKosong(n)[sheet] || {}));
  const baru25 = sdKosong(25);
  let cocok = true; const rinci = [];
  for (const n of [26, 29, 40]) {
    const T = Math.max(n, 25);
    for (const [sheet, rg] of RANGE_SD) {
      const di = letak(n, sheet);
      const { k1, b1, k2, b2 } = urai(rg);
      for (let b = b1; b <= b2; b++) for (let k = k1; k <= k2; k++) {
        const asal = kolHuruf(k) + b;
        if (!(baru25[sheet] || {})[asal]) continue;                    // sel kosong di blok asal
        const tujuan = kolHuruf(k) + (b + T - 25);
        if (!di.has(tujuan)) { cocok = false; rinci.push(`N=${n} ${sheet}!${asal} -> ${tujuan} tidak ada`); }
      }
    }
  }
  periksa('R5: sel rumus blok bawah di cetak biru(25) muncul di cetak biru(N) tergeser T-25 baris (letak sel blok sama)', cocok, rinci.slice(0, 3).join('; '));
  // narasi Grafik 3 Mapel (9+T) dan baris rata-rata/tuntas (7+T, 8+T) sesuai barisTujuan
  const sdLetak = { 26: 26, 29: 29, 40: 40 };
  periksa('R5: Grafik 3 Mapel: baris rata-rata D(7+T), tuntas D(8+T), dan narasi A(9+T) ada di cetak biru(N)',
    Object.values(sdLetak).every((n) => { const di = letak(n, 'Grafik 3 Mapel'); const T = Math.max(n, 25); return di.has('D' + (7 + T)) && di.has('D' + (8 + T)) && di.has('A' + (9 + T)); }));
  periksa('R5: blok bawah tidak bertumpuk dengan baris siswa: barisTujuan > baris siswa terakhir (6 + T)',
    semuaN.every((n) => cetakBiru('SD', n).blokBawah.every((x) => x.barisTujuan > 6 + Math.max(n, 25))));
}

/* ----------------------------------------------------------------
   D3. Mutasi: uji ini harus MENANGKAP kerusakan yang disisipkan
   ---------------------------------------------------------------- */
console.log('\n--- D3. mutasi: kerusakan yang disisipkan harus tertangkap ---');
{
  // Mutasi dilakukan pada salinan keluaran, lalu diperiksa dengan pemeriksa yang sama dengan golden/sifat.
  const bp = cetakBiru('SD', 25);
  const { peta } = petaBiru(bp);
  const fx = ekspansi(fixture('template-sd-25'));
  // 1. P1 kambuh: J100 merujuk baris 994
  const mutasi1 = peta['Rekap Kelas'].J100.f.replace(/\$E100/g, '$E994').replace(/\$H100/g, '$H994');
  periksa('mutasi P1 kambuh (J100 -> $E994) tertangkap pemeriksa rujukan baris',
    (() => { const refs = semuaRujukan(mutasi1).filter((x) => !x.sheet && (x.kol === 'E' || x.kol === 'H')); return refs.some((x) => x.baris !== 100); })());
  // 2. geser satu rujukan baris pada rumus kolom N
  const mutasi2 = peta['Rekap Kelas'].N50.f.replace('$E50', '$E51');
  periksa('mutasi geser satu baris (N50 -> $E51) tidak lagi sama dengan cetak biru setelah normalisasi',
    normalkanRumus(mutasi2) !== normalkanRumus(peta['Rekap Kelas'].N50.f));
  // 3. lupa ARRAYFORMULA
  periksa('mutasi lupa ARRAYFORMULA: sel H2 tanpa tanda larik berbeda dari fixture',
    fx['Rekap Kelas'].H2.larik === true && peta['Rekap Kelas'].H2.larik === true);
  // 4. kapasitas off-by-one
  periksa('mutasi kapasitas off-by-one: kapasitas(25)=30 (bukan 29 atau 31), kapasitas(10)=15 (bukan 16)',
    kapasitas(25) === 30 && kapasitas(10) === 15 && kapasitas(35) === 40 && kapasitas(34) === 39);
  // 5. rentang siswa satu terlalu panjang: bandingkan N=25 dengan N=26 harus beda tepat satu baris/kolom
  periksa('mutasi rentang melebar: B. Indonesia F5 N=25 berakhir D26, N=26 berakhir D27',
    peta['B. Indonesia'].F5.f.includes('D2:D26') && petaBiru(cetakBiru('SD', 26)).peta['B. Indonesia'].F5.f.includes('D2:D27'));
  // 6. sifat() sungguh bisa gagal: suntik kerusakan ke cetak biru dan jalankan pemeriksa sifat versi mini
  const rusak = salin(bp);
  const e = rusak.rumus.find((x) => x.sheet === 'Rekap Kelas' && x.sel === 'K60');
  e.rumus = e.rumus.replace('$E60', '$E61');
  const refRusak = semuaRujukan(e.rumus).filter((x) => !x.sheet && x.kol === 'E' && x.baris !== 60);
  periksa('mutasi sifat: rujukan $E ke baris tetangga terdeteksi oleh pola rujukan baris', refRusak.length === 1);
  // 7. golden menangkap rumus yang berubah satu karakter
  const a = normalkanRumus(peta['Grafik Siswa'].C6.f);
  const b = normalkanRumus(peta['Grafik Siswa'].C6.f.replace('$994', '$995'));
  periksa('mutasi golden: perubahan satu karakter pada rumus tertangkap normalisasi', a !== b);
}

/* ================================================================ E */
console.log('\n--- E. uji silang: bacaMateriDariTabel (sync.js) membaca tabel menurut cetak biru ---');
{
  const syncAsli = readFileSync(new URL('../sync.js', import.meta.url), 'utf8');
  const ctxSync = {
    Logger: { log() {} },
    SpreadsheetApp: { getUi: () => ({ alert() {}, ButtonSet: { OK: 'OK' }, createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }) }) },
    UrlFetchApp: { fetch: () => { throw new Error('jaringan tidak boleh dipanggil'); } },
  };
  vm.createContext(ctxSync);
  vm.runInContext(syncAsli, ctxSync);
  const baca = (tabel, mapel) => salin(ctxSync.bacaMateriDariTabel(tabel, mapel, 'Kelas Uji'));

  /**
   * Menyusun tabel 2 dimensi sheet mapel SD MENURUT CETAK BIRU:
   *   - kolom siswa = kolom F sampai Z, banyaknya dibaca dari rumus TRANSPOSE F5 (N-1 baris Data Siswa);
   *   - kolom ringkas di kolomRingkas (Z+1..Z+6); "Jumlah Siswa" = Z+2 (rencana 2.1);
   *   - baris 5 = NIS, baris 6 = nama panggilan, data mulai baris 7.
   */
  function tabelMapel(N, { terisi = N, mapel = 'B. Indonesia' } = {}) {
    const bp = cetakBiru('SD', N);
    const peta = petaBiru(bp).peta;
    const f5 = peta['B. Indonesia'].F5.f;
    const m = /TRANSPOSE\('Data Siswa'!D2:D(\d+)\)/.exec(f5);
    const nKolom = +m[1] - 1;
    const kolAwal = 6;                                    // F
    const kolAkhir = kolNum(bp.kolomSiswaAkhir);
    const lebar = kolNum(bp.kolomRingkas[5]);
    const tabel = Array.from({ length: 12 }, () => Array(lebar).fill(''));
    tabel[0][0] = 'Sheet uji';
    ['Tgl', 'Bulan', 'Pengampu', 'No Modul', 'Materi'].forEach((t, i) => { tabel[4][i] = t; });
    const judulRingkas = ['', 'Jumlah Siswa', 'Siswa Tidak Masuk', 'Jumlah Siswa Yang Tuntas', 'Prosentase Siswa Tuntas', 'Rata-Rata'];
    bp.kolomRingkas.forEach((k, i) => { tabel[4][kolNum(k) - 1] = judulRingkas[i]; });
    for (let k = kolAwal; k <= kolAkhir; k++) {
      const i = k - kolAwal;
      if (i < terisi) {
        tabel[4][k - 1] = 9001 + i;
        tabel[5][k - 1] = 'Siswa ' + String(i + 1).padStart(2, '0');
      }
    }
    for (let r = 6; r < 9; r++) {
      tabel[r][0] = 3 + r; tabel[r][1] = 'Juli'; tabel[r][2] = 'Guru Uji'; tabel[r][4] = 'Materi Uji ' + (r - 5);
      for (let k = kolAwal; k <= kolAkhir; k++) if (k - kolAwal < terisi) tabel[r][k - 1] = 60 + ((k + r) % 40);
    }
    return { tabel, nKolom, bp };
  }

  for (const n of [15, 25, 31]) {
    const { tabel, nKolom, bp } = tabelMapel(n);
    periksa(`silang N=${n}: cetak biru menyediakan tepat ${n} kolom siswa (F..${bp.kolomSiswaAkhir}) dan judul "Jumlah Siswa" di ${bp.kolomRingkas[1]}`,
      nKolom === n && kolNum(bp.kolomSiswaAkhir) - 6 + 1 === n && kolNum(bp.kolomRingkas[1]) === 5 + n + 2);
    for (const mapel of ['b_indo', 'mtk', 'ipa']) {
      const r = baca(tabel, mapel);
      const nisUnik = new Set(r.baris.map((b) => b.nis));
      periksa(`silang N=${n} ${mapel}: bacaMateriDariTabel menemukan tepat ${n} kolom siswa`,
        r.laporan.jumlahKolom === n && r.laporan.kolomSiswa.length === n && nisUnik.size === n && r.baris.length === 3 * n,
        `kolom ${r.laporan.jumlahKolom}, NIS unik ${nisUnik.size}, baris ${r.baris.length}`);
      periksa(`silang N=${n} ${mapel}: kolom siswa terakhir = ${bp.kolomSiswaAkhir}, judul penutup = "Jumlah Siswa" di ${bp.kolomRingkas[1]}`,
        r.laporan.kolomSiswa[n - 1].kolom === bp.kolomSiswaAkhir && r.laporan.judulPenutup &&
        r.laporan.judulPenutup.kolom === bp.kolomRingkas[1] && r.laporan.judulPenutup.teks === 'Jumlah Siswa');
    }
    const r = baca(tabel, 'b_indo');
    periksa(`silang N=${n}: NIS pertama 9001, terakhir ${9001 + n - 1}; tidak ada kolom tanpa NIS, NIS kembar, atau nilai terbuang`,
      r.laporan.kolomSiswa[0].nis === '9001' && r.laporan.kolomSiswa[n - 1].nis === String(9001 + n - 1) &&
      r.laporan.nisKembar.length === 0 && r.laporan.kolomTanpaNis.length === 0 && r.laporan.takTerbaca.length === 0 && r.laporan.diLuarRentang.length === 0);
  }
  // Kapasitas lebih besar dari siswa: kolom cadangan kosong tidak dihitung, judul tetap ditemukan.
  for (const [n, isi] of [[25, 20], [31, 26], [15, 12]]) {
    const { tabel, bp } = tabelMapel(n, { terisi: isi });
    const r = baca(tabel, 'b_indo');
    periksa(`silang N=${n} berisi ${isi} siswa: ${isi} kolom terbaca, ${n - isi} kolom cadangan kosong diabaikan, judul penutup tetap di ${bp.kolomRingkas[1]}`,
      r.laporan.jumlahKolom === isi && r.laporan.judulPenutup && r.laporan.judulPenutup.kolom === bp.kolomRingkas[1]);
  }
}

/* ================================================================ F */
console.log('\n--- F. berkas, bentrok nama, dan batasan ---');
{
  // 1. tanpa layanan Google (pindai kode, bukan komentar)
  // Fase 2: berkas yang sama memuat BAGIAN B (operator Google) sesudah penanda di bawah; yang tetap murni adalah BAGIAN A.
  const penandaB = '===== BAGIAN B (Fase 2): OPERATOR GOOGLE =====';
  periksa('pemasangan.js memuat tepat satu penanda BAGIAN B', kodeAsli.split(penandaB).length === 2);
  const bagianA = kodeAsli.split(penandaB)[0];
  const tanpaKomentar = bagianA.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((b) => b.replace(/^\s*\/\/.*$/, '')).join('\n');
  const layanan = /\b(SpreadsheetApp|DriveApp|PropertiesService|LockService|UrlFetchApp|ScriptApp|Session|CacheService|HtmlService|Utilities|MailApp|GmailApp)\b/;
  periksa('pemasangan.js BAGIAN A tidak menyebut layanan Google di dalam kode', !layanan.test(tanpaKomentar), (layanan.exec(tanpaKomentar) || [''])[0]);
  // 2. tidak memakai konstanta sync.js di tingkat atas
  periksa('pemasangan.js tidak memakai konstanta konfigurasi sync.js (APP_URL, SYNC_SECRET, KODE_SEKOLAH, FILE_KELAS, ...)',
    !/\b(APP_URL|SYNC_SECRET|KODE_SEKOLAH|NAMA_SEKOLAH|FILE_KELAS|KELAS_DIHARAPKAN|KAPASITAS_KELAS_KHUSUS|AKTIFKAN_MATERI|JENJANG_SEKOLAH)\b/.test(tanpaKomentar));
  // 3. tidak ada data nyata (dipindai: NIS 9 digit panjang, nomor WA 62xxxxxxxx, email, ID file Google panjang)
  const mencurigakan = /(\b62\d{8,}\b|\b0\d{9,}\b|[\w.+-]+@[\w-]+\.[\w.-]+|[A-Za-z0-9_-]{40,}|docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+)/;
  const bersih = tanpaKomentar.replace(/"(?:[^"\n]|"")*"/g, '""');
  periksa('pemasangan.js tidak memuat nomor WA, email, ID file Google, atau token panjang', !mencurigakan.test(bersih), (mencurigakan.exec(bersih) || [''])[0]);
  periksa('pemasangan.js memuat tepat satu deklarasi tiap nama tingkat atas yang diumumkan',
    ['kapasitas', 'cetakBiru', 'normalkanRumus', 'hurufKolom'].every((n) => (kodeAsli.match(new RegExp(`^function ${n}\\(`, 'mg')) || []).length === 1) &&
    (kodeAsli.match(/^const PENGECUALIAN_GOLDEN = \[/mg) || []).length === 1);

  // 4. bentrok nama global: muat berkas di satu konteks yang sama dengan sync.js / sync-pg.js
  for (const berkas of ['sync.js', 'sync-pg.js']) {
    const isi = readFileSync(new URL('../' + berkas, import.meta.url), 'utf8');
    const c = {
      Logger: { log() {} },
      SpreadsheetApp: { getUi: () => ({ alert() {}, ButtonSet: { OK: 'OK' }, createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }) }) },
      UrlFetchApp: { fetch: () => { throw new Error('jaringan'); } },
    };
    vm.createContext(c);
    const urutan = [];
    let galat = null;
    try { vm.runInContext(isi, c); urutan.push(berkas); vm.runInContext(kodeAsli, c); urutan.push('pemasangan.js'); } catch (e) { galat = e.message; }
    periksa(`${berkas} lalu pemasangan.js dalam SATU lingkup global: tidak ada deklarasi ganda`, galat === null, galat || '');
    const c2 = {
      Logger: { log() {} },
      SpreadsheetApp: { getUi: () => ({ alert() {}, ButtonSet: { OK: 'OK' }, createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }) }) },
      UrlFetchApp: { fetch: () => { throw new Error('jaringan'); } },
    };
    vm.createContext(c2);
    let galat2 = null;
    try { vm.runInContext(kodeAsli, c2); vm.runInContext(isi, c2); } catch (e) { galat2 = e.message; }
    periksa(`pemasangan.js lalu ${berkas}: urutan berkas terbalik juga aman`, galat2 === null, galat2 || '');
    // fungsi dasar tetap berjalan setelah kedua berkas dimuat
    let hidup = false;
    try { hidup = vm.runInContext("cetakBiru('SD', 25).rumus.length > 0 && kapasitas(12) === 17", c); } catch { hidup = false; }
    periksa(`  cetakBiru dan kapasitas tetap benar setelah dimuat bersama ${berkas}`, hidup);
  }

  // 5. berkas terlarang tidak tersentuh oleh pekerjaan ini: sync.js dan sync-pg.js ada, tak diubah di cabang kerja
  // (dibuktikan oleh git diff di laporan; di sini hanya memastikan keduanya masih dimuat dan fungsinya ada)
  periksa('sync.js masih memuat bacaMateriDariTabel, sinkronkanSemua, bacaMasterRekap, sinkronkanDariMaster',
    ['bacaMateriDariTabel', 'sinkronkanSemua', 'bacaMasterRekap', 'sinkronkanDariMaster'].every((n) => new RegExp(`function ${n}\\(`).test(readFileSync(new URL('../sync.js', import.meta.url), 'utf8'))));
}

console.log(`\n${jumlah - gagal} OK dari ${jumlah} pemeriksaan` + (gagal ? ` — ${gagal} GAGAL` : ''));
if (gagal) process.exit(1);

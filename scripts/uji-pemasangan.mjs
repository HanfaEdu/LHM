/**
 * Pemeriksaan operator Google (pemasangan.js bagian B, Fase 2) memakai emulator
 * scripts/boneka-spreadsheet.mjs. Template boneka dibangun dari fixture
 * scripts/data-cetak-biru/. Tidak ada data nyata: siswa sintetis ("Siswa 01",
 * NIS 9001 dst.), nama file dan ID hanya buatan emulator.
 *
 *     node scripts/uji-pemasangan.mjs
 *
 * Bagian:
 *   A. template boneka dan penyimpangannya terhadap cetak biru (hanya yang tercatat di PENGECUALIAN_GOLDEN)
 *   B. buatFileKelas N=15/25/29 (SD, PG, TK) dan N=40; kelas > 40; konfirmasi; kunci; kemajuan; batas waktu
 *   C. perbesarKapasitas pada file berisi input: input per sel, tabel peta, kolom Q+ Rekap, grafik, validasi, format
 *   D. blok bawah lembar grafik: moveTo, sel gabung, tujuan tidak kosong, N <= 25 tanpa pindah, label sebaran, legenda TK
 *   E. menyempitkan, cadangan, idempoten
 *   F. audit (periksaRumus), perbaikiRumus, isiDataContoh
 *   R. wilayah baru harus kosong (R1) dan peringatan Master lama (R2)
 *   G. larangan: hideRows/insertCells/insertRows/deleteRows tidak pernah dipanggil
 *
 * Setiap uji "input tetap utuh" membandingkan PER SEL (nilai di koordinat yang sama).
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { RENTANG } from '../lib/statistik.js';
import { buatDunia } from './boneka-spreadsheet.mjs';

let gagal = 0;
let jumlah = 0;
function periksa(nama, syarat, keterangan = '') {
  jumlah += 1;
  if (!syarat) gagal += 1;
  console.log(`${syarat ? 'OK   ' : 'GAGAL'} ${nama}${keterangan ? ` — ${keterangan}` : ''}`);
}
const salin = (x) => JSON.parse(JSON.stringify(x));
const lempar = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };

const kode = readFileSync(new URL('../pemasangan.js', import.meta.url), 'utf8');
const semuaDunia = [];

/* ---------------------------------------------------------------- dunia uji */
function dunia() {
  const d = buatDunia();
  const ctx = { ...d.layanan };
  vm.createContext(ctx);
  vm.runInContext(kode, ctx);
  const w = { d, ctx, templat: {}, hurufKolom: d.hurufKolom };
  w.tmpl = (j) => (w.templat[j] = w.templat[j] || d.buatTemplate(j));
  semuaDunia.push(d);
  return w;
}
const cb = (w, j, n) => salin(w.ctx.cetakBiru(j, n));
const tulisRumus = (e) => (e.larik ? '=ARRAYFORMULA(' + e.rumus.slice(1) + ')' : e.rumus);

/** Membuat satu file kelas lewat buatFileKelas; mengembalikan {id, ss, N, hasil}. */
function kelasBaru(w, jenjang, perkiraan, nama = 'Kelas A', opsi = {}) {
  const t = w.tmpl(jenjang);
  w.d.ui.jawaban.push('YES');
  const h = w.ctx.buatFileKelas([{ namaKelas: nama, tahunAjaran: '2026-2027', jenjang, perkiraanSiswa: perkiraan, idTemplate: t.idFile, idFolder: t.idFolder }], opsi);
  if (!h.dibuat || !h.dibuat.length) throw new Error('buatFileKelas gagal: ' + JSON.stringify(h));
  const b = h.dibuat[0];
  return { id: b.idFile, ss: w.d.bukaFile(b.idFile), N: b.kapasitas, jenjang, hasil: h, nama: b.nama };
}

/** Area input guru menurut rencana 2.1/2.2, ditulis ULANG di sini (tidak memakai pmAreaInput). */
function areaInput(jenjang, N) {
  const huruf = buatDunia().hurufKolom;
  const a = [['Data Siswa', 2, 2, N + 1, 5]];
  if (jenjang === 'SD') {
    for (const s of ['B. Indonesia', 'Matematika', 'IPA']) a.push([s, 7, 1, 198, 5 + N]);
    for (const s of ['Tahfidz', 'Tahsin']) a.push([s, 6, 3, 6 + N, 14]);
  } else {
    for (const s of ['B. Indonesia', 'Matematika', 'Tahfidz', 'Tahsin']) a.push([s, 7, 3, 6 + N, 26]);
  }
  return a.map(([sheet, b1, k1, b2, k2]) => ({ sheet, b1, k1, b2, k2, huruf }));
}
/** Potret nilai input per sel: {'Sheet!B7': v} untuk SEMUA sel di area (kosong = ''). */
function potretInput(w, ss, jenjang, N) {
  const hasil = {};
  for (const a of areaInput(jenjang, N)) {
    const peta = w.d.sel(ss, a.sheet);
    for (let b = a.b1; b <= a.b2; b++) for (let k = a.k1; k <= a.k2; k++) {
      const kunci = `${a.sheet}!${w.hurufKolom(k)}${b}`;
      const s = peta[w.hurufKolom(k) + b];
      hasil[kunci] = s ? (s.f !== '' ? s.f : s.v) : '';
    }
  }
  return hasil;
}
function bedaInput(a, b) {
  const beda = [];
  for (const k of Object.keys(a)) if (a[k] !== b[k]) beda.push(`${k}: ${JSON.stringify(a[k])} -> ${JSON.stringify(b[k])}`);
  return beda;
}
function banyakTerisi(p) { return Object.values(p).filter((v) => v !== '').length; }

/** Sel milik template/sekolah yang TIDAK boleh disentuh: ditanam, lalu diperiksa tetap di koordinat yang sama. */
function sentinel(jenjang) {
  const s = [];
  if (jenjang === 'SD') {
    for (const x of ['O4', 'P4', 'O54', 'P54']) s.push(['Tahfidz', x]);
    for (const x of ['O6', 'P6', 'O34', 'P34']) s.push(['Tahsin', x]);
    for (const x of ['U6', 'Z31']) s.push(['Rekap Kelas', x]);
  } else {
    for (const sh of ['B. Indonesia', 'Matematika', 'Tahfidz', 'Tahsin']) for (const x of ['AA4', 'AB4', 'AA54', 'AB54']) s.push([sh, x]);
  }
  for (const x of ['Q2', 'Q300', 'R5']) s.push(['Rekap Kelas', x]);
  return s;
}
function tanamSentinel(ss, jenjang) {
  const daftar = sentinel(jenjang).map(([sheet, sel]) => ({ sheet, sel, nilai: `milik-sekolah ${sheet} ${sel}` }));
  for (const x of daftar) ss.getSheetByName(x.sheet).getRange(x.sel).setValue(x.nilai);
  return daftar;
}
function sentinelUtuh(w, ss, daftar) {
  return daftar.filter((x) => (w.d.sel(ss, x.sheet)[x.sel] || {}).v !== x.nilai).map((x) => `${x.sheet}!${x.sel}`);
}

/** Rumus file = cetak biru, per sel; mengembalikan {salah[], ada}. TK: sel bertanda legenda dilewati. */
function cocokCetakBiru(w, ss, jenjang, N) {
  const bp = cb(w, jenjang, N);
  const salah = [];
  let ada = 0;
  const peta = {};
  for (const e of bp.rumus) {
    if (jenjang === 'TK' && e.tanda === 'legenda') continue;
    ada++;
    peta[e.sheet] = peta[e.sheet] || w.d.sel(ss, e.sheet);
    const s = peta[e.sheet][e.sel];
    if (!s || s.f !== tulisRumus(e)) salah.push(`${e.sheet}!${e.sel}`);
  }
  return { salah, ada };
}
const fbPeta = (ss, sheet) => ss.getSheetByName(sheet).getConditionalFormatRules().map((r) => [r.getCondition(), r.getRanges().map((x) => x.getA1Notation())]);
const grafikPeta = (ss, sheet) => ss.getSheetByName(sheet).getCharts().filter((c) => c.getRanges().length).map((c) => c.getRanges().map((r) => `'${r.getSheet().getName()}'!` + r.getA1Notation().replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')));
const mutasi = /^(setValues|setValue|setFormulas|setFormula|clearContent|insertColumnsAfter|deleteColumns|insertRowsAfter|moveTo|copyTo|merge|updateChart|setDataValidation|setConditionalFormatRules|makeCopy|createFolder|setTrashed|protect)$/;
const adaMutasi = (d, dari) => d.log.slice(dari).some((x) => mutasi.test(x.op));
const nomorGabung = (ss, sheet) => ss.getSheetByName(sheet).getRange(1, 1, ss.getSheetByName(sheet).getMaxRows(), ss.getSheetByName(sheet).getMaxColumns()).getMergedRanges().map((r) => r.getA1Notation()).sort();

/* ============================================================= A */
console.log('--- A. template boneka dari fixture ---');
{
  const fixDir = new URL('./data-cetak-biru/', import.meta.url);
  for (const [j, berkas] of [['SD', 'template-sd-25'], ['PG', 'template-pg-25'], ['TK', 'template-tk-25']]) {
    const w = dunia();
    const t = w.tmpl(j);
    const ss = w.d.bukaFile(t.idFile);
    const fx = JSON.parse(readFileSync(new URL(berkas + '.json', fixDir), 'utf8'));
    let diharapkan = 0;
    let ditemukan = 0;
    for (const s of fx.sheet) {
      for (const e of s.rumus) {
        const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(e.rentang);
        const nk = (h) => [...h].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
        const b1 = Number(m[2]); const b2 = m[4] ? Number(m[4]) : b1; const k1 = nk(m[1]); const k2 = m[3] ? nk(m[3]) : k1;
        diharapkan += (b2 - b1 + 1) * (k2 - k1 + 1);
      }
      ditemukan += Object.values(w.d.sel(ss, s.nama)).filter((x) => x.f !== '').length;
    }
    periksa(`template ${j}: jumlah sel berumus sama dengan fixture (${diharapkan})`, diharapkan === ditemukan, `${ditemukan}`);
    periksa(`template ${j}: bacaKapasitasFile = 25`, w.ctx.bacaKapasitasFile(ss) === 25);
    const dim = (n) => ss.getSheetByName(n);
    periksa(`template ${j}: dimensi sheet dari fixture (B. Indonesia ${dim('B. Indonesia').getMaxRows()}x${dim('B. Indonesia').getMaxColumns()})`,
      fx.sheet.every((s) => dim(s.nama).getMaxRows() === s.baris_maks && dim(s.nama).getMaxColumns() === s.kolom_maks));
    if (j === 'SD') periksa('template SD: sheet mapel sampai BD994 (56 kolom, 994 baris)', dim('B. Indonesia').getMaxRows() === 994 && dim('B. Indonesia').getMaxColumns() === 56);

    // audit template mentah: penyimpangan hanya di sel yang tercatat di PENGECUALIAN_GOLDEN
    const a = w.ctx.periksaRumusFile(ss, j);
    const png = salin(vm.runInContext('PENGECUALIAN_GOLDEN', w.ctx)).filter((p) => p.jenjang.includes(j) || (j === 'PG' && p.objek === 'grafik' && p.jenjang.includes('TK')));
    const nk2 = (h) => [...h].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
    const dalam = (p, sel) => {
      const m = /^([A-Z]+)(\d+)$/.exec(sel); const k = nk2(m[1]); const b = Number(m[2]);
      const r = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(p.sel); if (!r) return false;
      const k1 = nk2(r[1]); const b1 = Number(r[2]); const k2 = r[3] ? nk2(r[3]) : k1; const b2 = r[4] ? Number(r[4]) : b1;
      return p.sheet && k >= k1 && k <= k2 && b >= b1 && b <= b2;
    };
    const tidakTercatat = [...a.menyimpang, ...a.hilang, ...a.asing].filter((x) => !png.some((p) => p.objek === 'rumus' && p.sheet === x.sheet && dalam(p, x.sel)));
    periksa(`template ${j}: setiap sel berbeda dari cetak biru N=25 tercatat di PENGECUALIAN_GOLDEN (${a.menyimpang.length} menyimpang, ${a.hilang.length} hilang, ${a.asing.length} asing)`,
      tidakTercatat.length === 0, tidakTercatat.slice(0, 5).map((x) => x.sheet + '!' + x.sel).join(', '));
    const nilaiOk = a.nilai.every((x) => x.sheet === 'Grafik 3 Mapel' && /^H(29|3[0-3])$/.test(x.sel));
    periksa(`template ${j}: selisih nilai hanya label sebaran H29:H33 (R2)`, nilaiOk && (j !== 'SD' || a.nilai.length === 5));
    const grafikOk = a.grafik.every((g) => png.some((p) => p.objek === 'grafik' && p.sheet === g.sheet));
    periksa(`template ${j}: selisih rentang grafik hanya yang tercatat (P7)`, grafikOk, a.grafik.map((g) => g.sheet).join(','));
    const validOk = a.validasi.every((g) => png.some((p) => p.objek === 'validasi' && p.sheet === g.sheet));
    periksa(`template ${j}: selisih validasi hanya yang tercatat (P8)`, validOk, a.validasi.map((g) => g.sheet).join(','));
    periksa(`template ${j}: format bersyarat sama dengan cetak biru N=25`, a.formatBersyarat.length === 0);
    const tetap = lempar(() => w.ctx.cetakBiru(j, 25));
    periksa(`template ${j}: cetakBiru(${j}, 25) valid`, tetap === null);
  }
}

/* ============================================================= B */
console.log('\n--- B. buatFileKelas ---');
for (const j of ['SD', 'PG', 'TK']) {
  const w = dunia();
  for (const [perkiraan, N] of [[10, 15], [20, 25], [24, 29]]) {
    const dariAwal = w.d.log.length;
    const k = kelasBaru(w, j, perkiraan, `Kelas ${perkiraan}`);
    const c = cocokCetakBiru(w, k.ss, j, N);
    periksa(`${j} N=${N} (perkiraan ${perkiraan}): kapasitas ${k.N}, bacaKapasitasFile ${w.ctx.bacaKapasitasFile(k.ss)}`, k.N === N && w.ctx.bacaKapasitasFile(k.ss) === N);
    periksa(`${j} N=${N}: ${c.ada} sel rumus sama dengan cetakBiru('${j}', ${N}) per sel`, c.salah.length === 0 && c.ada > 1000, c.salah.slice(0, 3).join(','));
    const a = w.ctx.periksaRumusFile(k.ss, j, N);
    periksa(`${j} N=${N}: audit bersih (tidak ada rumus menyimpang/hilang/asing, grafik, validasi, nilai, format bersyarat)`, a.bersih, JSON.stringify({ m: a.menyimpang.length, h: a.hilang.length, as: a.asing.length, g: a.grafik.length, v: a.validasi.length, n: a.nilai.length, f: a.formatBersyarat.length, c: a.catatan }));
    const sd = w.d.sel(k.ss, 'Data Siswa');
    periksa(`${j} N=${N}: nama file "${k.nama}", identitas H2 dan H4, nomor A2:A${N + 1} = 1..${N}, A${N + 2} kosong`,
      k.ss.getName() === `Kelas ${perkiraan} 2026-2027` && sd.H2.v === `Kelas ${perkiraan}` && sd.H4.v === '2026-2027' &&
      Array.from({ length: N }, (_, i) => sd['A' + (i + 2)] && sd['A' + (i + 2)].v === i + 1).every(Boolean) && !sd['A' + (N + 2)]);
    periksa(`${j} N=${N}: file baru TIDAK dicadangkan (tidak ada data guru); satu salinan dari template`, w.d.log.slice(dariAwal).filter((x) => x.op === 'makeCopy').length === 1);
    const kosongAwal = banyakTerisi(potretInput(w, k.ss, j, N));
    periksa(`${j} N=${N}: area input masih kosong`, kosongAwal === 0, String(kosongAwal));
  }
}
{
  const w = dunia();
  for (const j of ['SD', 'PG']) {
    const k = kelasBaru(w, j, 40, 'Kelas Penuh');
    const c = cocokCetakBiru(w, k.ss, j, 40);
    periksa(`${j} N=40 (batas): rumus = cetak biru, audit bersih`, k.N === 40 && c.salah.length === 0 && w.ctx.periksaRumusFile(k.ss, j, 40).bersih, c.salah.slice(0, 3).join(','));
    periksa(`${j} N=40: Data Siswa punya >= 41 baris, lembar grafik cukup tinggi (ujung sheet diperpanjang, isi tidak digeser)`,
      k.ss.getSheetByName('Data Siswa').getMaxRows() >= 41 && k.ss.getSheetByName(j === 'SD' ? 'Grafik 3 Mapel' : 'Grafik B. Indo').getMaxRows() >= 51);
  }
  const ujung = w.d.log.filter((x) => x.op === 'insertRowsAfter');
  periksa('hanya insertRowsAfter di baris terakhir (memperpanjang ujung), tidak pernah di tengah', ujung.length > 0 && ujung.every((x) => x.ujung === true));
}

console.log('\n--- B2. kelas > 40, konfirmasi, kunci, kemajuan, batas waktu ---');
{
  const w = dunia();
  const t = w.tmpl('SD');
  const awal = w.d.file.size;
  const dariAwal = w.d.log.length;
  const h = w.ctx.buatFileKelas([{ namaKelas: 'Kelas Besar', tahunAjaran: '2026-2027', jenjang: 'SD', perkiraanSiswa: 41, idTemplate: t.idFile, idFolder: t.idFolder }], {});
  periksa('kelas 41 siswa: galat kapasitas() diteruskan sebagai pesan', h.galat.length === 1 && /Kelas berisi 41 siswa melebihi batas 40; kelas harus dipecah/.test(h.galat[0].pesan), h.pesan);
  periksa('kelas 41 siswa: tidak ada file dibuat, tidak ada dialog, tidak ada panggilan Drive', w.d.file.size === awal && w.d.ui.dialog.length === 0 && !adaMutasi(w.d, dariAwal));
  const campur = w.ctx.buatFileKelas([
    { namaKelas: 'Kelas Sah', tahunAjaran: '2026-2027', jenjang: 'SD', perkiraanSiswa: 20, idTemplate: t.idFile, idFolder: t.idFolder },
    { namaKelas: 'Kelas 45', tahunAjaran: '2026-2027', jenjang: 'SD', perkiraanSiswa: 45, idTemplate: t.idFile, idFolder: t.idFolder },
  ], {});
  periksa('satu kelas > 40 dalam daftar: SEMUA kelas ditahan, tidak ada file dibuat (diperiksa dulu sebelum menyentuh Drive)', campur.galat.length === 1 && w.d.file.size === awal);
  const kembar = w.ctx.buatFileKelas([
    { namaKelas: 'A', tahunAjaran: '2026-2027', jenjang: 'SD', perkiraanSiswa: 10, idTemplate: t.idFile, idFolder: t.idFolder },
    { namaKelas: 'A', tahunAjaran: '2026-2027', jenjang: 'SD', perkiraanSiswa: 10, idTemplate: t.idFile, idFolder: t.idFolder },
  ], {});
  periksa('nama kelas kembar di folder yang sama ditolak sebelum membuat apa pun', kembar.galat.length === 1 && w.d.file.size === awal);
  const dilewati = w.ctx.buatFileKelas([{ namaKelas: 'Sudah Ada', tahunAjaran: '2026-2027', jenjang: 'SD', perkiraanSiswa: 10, idTemplate: t.idFile, idFolder: t.idFolder, idFile: 'sudah-ada' }], {});
  periksa('kelas yang sudah punya idFile dilewati, tidak pernah ditimpa', dilewati.selesai && dilewati.dibuat.length === 0 && w.d.file.size === awal);
}
{
  const w = dunia();
  const t = w.tmpl('SD');
  const awal = w.d.file.size;
  const daftar = [{ namaKelas: 'K1', tahunAjaran: '2026-2027', jenjang: 'SD', perkiraanSiswa: 10, idTemplate: t.idFile, idFolder: t.idFolder }];
  w.d.ui.jawaban.push('NO');
  const h = w.ctx.buatFileKelas(daftar, {});
  periksa('konfirmasi NO: dibatalkan, tidak ada file dibuat; pratinjau menyebut kapasitas', h.dibatalkan === true && w.d.file.size === awal && /kapasitas 15/.test(w.d.ui.dialog[0].teks) && /YES|Lanjutkan/.test(w.d.ui.dialog[0].teks));
  const galatTerjadwal = lempar(() => w.ctx.buatFileKelas(daftar, { terjadwal: true }));
  periksa('pemicu terjadwal tanpa izin eksplisit: ditolak, tidak ada dialog', /tidak diizinkan/.test(galatTerjadwal || '') && w.d.file.size === awal);
  w.d.kunciPenuh = true;
  const galatKunci = lempar(() => w.ctx.buatFileKelas(daftar, { terjadwal: true, diizinkan: true }));
  periksa('kunci dokumen tidak didapat: operasi batal dengan pesan, tidak ada file dibuat', /kunci tidak didapat dalam 30 detik/.test(galatKunci || '') && w.d.file.size === awal, galatKunci);
  periksa('kunci diminta dengan tunggu 30000 ms', w.d.log.filter((x) => x.op === 'tryLock').length === 1 && w.d.log.filter((x) => x.op === 'tryLock').every((x) => x.ms === 30000));
  w.d.kunciPenuh = false;
  const h3 = w.ctx.buatFileKelas(daftar, { terjadwal: true, diizinkan: true });
  periksa('terjadwal dengan izin: berjalan tanpa dialog baru (hanya dialog NO tadi)', h3.dibuat.length === 1 && w.d.ui.dialog.length === 1);
  const kunci = w.d.log.filter((x) => x.op === 'tryLock').length;
  const lepas = w.d.jumlahPanggilan('releaseLock');
  periksa(`setiap kunci yang didapat dilepas lagi (${lepas} dilepas, ${kunci} diminta, 1 ditolak)`, lepas === kunci - 1);
}
{
  // batas waktu 6 menit + kemajuan di Script Properties
  const w = dunia();
  const t = w.tmpl('PG');
  const daftar = ['K1', 'K2', 'K3'].map((n) => ({ namaKelas: n, tahunAjaran: '2026-2027', jenjang: 'PG', perkiraanSiswa: 10, idTemplate: t.idFile, idFolder: t.idFolder }));
  const awal = w.d.file.size;
  let panggilan = 0;
  w.d.ui.jawaban.push('YES');
  const h1 = w.ctx.buatFileKelas(daftar, { sekarang: () => (panggilan++ >= 2 ? 10 * 60 * 1000 : 0) });
  periksa('melewati 5 menit: satu kelas selesai, dua ditunda, selesai=false', h1.selesai === false && h1.tertunda === 2 && w.d.file.size === awal + 1);
  periksa('kemajuan tersimpan di Script Properties (PEMASANGAN_PROGRES_buat)', w.d.properti.has('PEMASANGAN_PROGRES_buat') && /selesai/.test(w.d.properti.get('PEMASANGAN_PROGRES_buat')));
  w.d.ui.jawaban.push('YES');
  const h2 = w.ctx.buatFileKelas(daftar, {});
  const nama = [...w.d.file.values()].filter((f) => /^K\d 2026-2027$/.test(f.nama)).map((f) => f.nama).sort();
  periksa('dilanjutkan: kelas pertama TIDAK dibuat dua kali; ketiganya ada tepat satu', h2.selesai && h2.hasil.length === 3 && nama.join(',') === 'K1 2026-2027,K2 2026-2027,K3 2026-2027', nama.join(','));
  periksa('selesai semua: catatan kemajuan dihapus', !w.d.properti.has('PEMASANGAN_PROGRES_buat'));
}
{
  // kegagalan di tengah membangun: salinan setengah jadi dibuang; kegagalan makeCopy: tidak ada file
  const w = dunia();
  const tPG = w.tmpl('PG');
  const awal = [...w.d.file.values()].filter((f) => !f.sampah).length;
  w.d.ui.jawaban.push('YES');
  const h = w.ctx.buatFileKelas([{ namaKelas: 'Salah Jenjang', tahunAjaran: '2026-2027', jenjang: 'SD', perkiraanSiswa: 10, idTemplate: tPG.idFile, idFolder: tPG.idFolder }], {});
  const aktif = [...w.d.file.values()].filter((f) => !f.sampah).length;
  periksa('template tidak cocok jenjang: status gagal, salinan setengah jadi dibuang (tidak ada file aktif baru)', h.gagal === 1 && aktif === awal && /tidak cocok/.test(h.hasil[0].pesan), h.hasil[0].pesan);
  w.d.gagalMakeCopy = true;
  w.d.ui.jawaban.push('YES');
  const h2 = w.ctx.buatFileKelas([{ namaKelas: 'Gagal Salin', tahunAjaran: '2026-2027', jenjang: 'PG', perkiraanSiswa: 10, idTemplate: tPG.idFile, idFolder: tPG.idFolder }], {});
  periksa('Drive menolak menyalin: status gagal dengan pesan, tidak ada file', h2.gagal === 1 && /gagal menyalin/.test(h2.hasil[0].pesan) && [...w.d.file.values()].filter((f) => !f.sampah).length === awal);
}

/* ============================================================= C */
console.log('\n--- C. perbesarKapasitas pada file berisi input ---');
for (const j of ['SD', 'PG', 'TK']) {
  for (const [Nlama, perkiraanLama, Nbaru] of [[15, 10, 20], [25, 20, 29]]) {
    const w = dunia();
    const k = kelasBaru(w, j, perkiraanLama, `UJI - ${j} ${Nlama}`);
    const isi = w.ctx.isiDataContoh(k.ss, j, { jumlahSiswa: Nlama, benih: 7 });   // kolom/baris siswa TERAKHIR ikut berisi
    const sent = tanamSentinel(k.ss, j);
    const sebelum = potretInput(w, k.ss, j, Nlama);
    const potretLama = w.d.potret(k.ss);
    const dariAwal = w.d.log.length;
    w.d.ui.jawaban.push('YES');
    const h = w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: j, namaKelas: 'UJI', kapasitasBaru: Nbaru }], {});
    const setelah = potretInput(w, k.ss, j, Nlama);
    const beda = bedaInput(sebelum, setelah);
    const diAwal = `${j} ${Nlama}->${Nbaru}`;
    periksa(`${diAwal}: ${banyakTerisi(sebelum)} sel input terisi tetap utuh PER SEL (${Object.keys(sebelum).length} sel dibandingkan)`, banyakTerisi(sebelum) > 50 && beda.length === 0, beda.slice(0, 3).join(' | '));
    const baruSaja = areaInput(j, Nbaru).flatMap((a) => {
      const hasil = [];
      const peta = w.d.sel(k.ss, a.sheet);
      for (let b = a.b1; b <= a.b2; b++) for (let kk = a.k1; kk <= a.k2; kk++) {
        const lamaDalam = areaInput(j, Nlama).some((x) => x.sheet === a.sheet && b >= x.b1 && b <= x.b2 && kk >= x.k1 && kk <= x.k2);
        if (!lamaDalam && peta[w.hurufKolom(kk) + b] && (peta[w.hurufKolom(kk) + b].v !== '' || peta[w.hurufKolom(kk) + b].f !== '')) hasil.push(`${a.sheet}!${w.hurufKolom(kk)}${b}`);
      }
      return hasil;
    });
    periksa(`${diAwal}: baris/kolom siswa baru di area input masih kosong`, baruSaja.length === 0, baruSaja.slice(0, 3).join(','));
    const c = cocokCetakBiru(w, k.ss, j, Nbaru);
    periksa(`${diAwal}: seluruh rumus = cetak biru N=${Nbaru} (${c.ada} sel), kapasitas file ${w.ctx.bacaKapasitasFile(k.ss)}`, c.salah.length === 0 && w.ctx.bacaKapasitasFile(k.ss) === Nbaru, c.salah.slice(0, 3).join(','));
    periksa(`${diAwal}: audit bersih`, w.ctx.periksaRumusFile(k.ss, j, Nbaru).bersih);
    const rusak = sentinelUtuh(w, k.ss, sent);
    periksa(`${diAwal}: tabel peta O:P / AA:AB dan kolom Q+ Rekap Kelas tidak bergeser dan tidak tersentuh (${sent.length} sel penanda)`, rusak.length === 0, rusak.join(','));
    // cadangan dibuat SEBELUM perubahan pertama
    const log = w.d.log.slice(dariAwal);
    const iCad = log.findIndex((x) => x.op === 'makeCopy');
    const iUbah = log.findIndex((x) => /^(insertColumnsAfter|insertRowsAfter|moveTo|setFormulas|clearContent|setValues|setValue|updateChart)$/.test(x.op));
    periksa(`${diAwal}: cadangan dibuat sebelum perubahan pertama (makeCopy #${iCad}, perubahan #${iUbah})`, iCad >= 0 && iCad < iUbah);
    const salinan = [...w.d.file.values()].find((f) => /\(cadangan /.test(f.nama));
    const folderCad = salinan && w.d.folder.get(salinan.induk);
    periksa(`${diAwal}: cadangan memuat keadaan SEBELUM operasi, di "Cadangan SiPaGi/<yyyy-mm-dd>"`,
      !!salinan && w.d.potret(w.d.bukaFile(salinan.id)) === potretLama && /^\d{4}-\d{2}-\d{2}$/.test(folderCad.nama) && w.d.folder.get(folderCad.induk).nama === 'Cadangan SiPaGi');
    periksa(`${diAwal}: hasil perbesar berstatus diperbesar, cadangan tercatat`, h.hasil[0].status === 'diperbesar' && !!h.hasil[0].cadangan);
    // urutan: flush setelah operasi struktur dan sebelum tulis rumus
    const iTerakhirStruktur = log.map((x, i) => (/^(insertColumnsAfter|deleteColumns|insertRowsAfter|moveTo)$/.test(x.op) ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
    const iFlush = log.findIndex((x, i) => x.op === 'flush' && i > iTerakhirStruktur);
    const iRumus = log.findIndex((x) => x.op === 'setFormulas');
    periksa(`${diAwal}: flush() sesudah operasi struktur terakhir (#${iTerakhirStruktur}) dan sebelum setFormulas pertama (#${iRumus})`, iTerakhirStruktur < 0 || (iFlush > iTerakhirStruktur && iFlush < iRumus));
    const formulaTunggal = log.filter((x) => x.op === 'setFormula').length;
    const kelompok = log.filter((x) => x.op === 'setFormulas');
    const sel = kelompok.reduce((a, x) => a + x.sel, 0);
    periksa(`${diAwal}: rumus ditulis per rentang (${kelompok.length} setFormulas untuk ${sel} sel, 0 setFormula tunggal)`, formulaTunggal === 0 && sel / Math.max(1, kelompok.length) > 5);
  }
}

{
  // SD: kolom siswa dilebarkan dengan insertColumnsAfter; header ringkas dan sel gabung ikut bergeser
  const w = dunia();
  const k = kelasBaru(w, 'SD', 10, 'UJI - SD geser');
  const ringkas = (N, i) => w.hurufKolom(5 + N + i);
  const sheetSD = ['B. Indonesia', 'Matematika', 'IPA'];
  for (const s of sheetSD) k.ss.getSheetByName(s).getRange(`${ringkas(15, 2)}5`).setValue('penanda ringkas ' + s);
  const lamaGabung = nomorGabung(k.ss, 'B. Indonesia');
  w.d.ui.jawaban.push('YES');
  w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: 'SD', namaKelas: 'x', kapasitasBaru: 25 }], {});
  const peta = w.d.sel(k.ss, 'B. Indonesia');
  periksa('SD 15->25: penanda header kolom ringkas ikut bergeser 10 kolom (insertColumnsAfter, di semua sheet mapel)',
    sheetSD.every((s) => (w.d.sel(k.ss, s)[`${ringkas(25, 2)}5`] || {}).v === 'penanda ringkas ' + s && !(w.d.sel(k.ss, s)[`${ringkas(15, 2)}5`] || {}).v));
  const gabung = nomorGabung(k.ss, 'B. Indonesia');
  const diharapkan = lamaGabung.map((m) => m).filter((m) => /^[A-E]\d/.test(m) || /^[A-E]\d+:[A-E]\d+$/.test(m));
  periksa('SD 15->25: sel gabung kolom ringkas ikut bergeser (5 pasang baris 5:6 di Z+2..Z+6)',
    [2, 3, 4, 5, 6].every((i) => gabung.includes(`${ringkas(25, i)}5:${ringkas(25, i)}6`)) && !gabung.includes(`${ringkas(15, 2)}5:${ringkas(15, 2)}6`) && diharapkan.every((m) => gabung.includes(m)));
  periksa('SD 15->25: jumlah kolom Matematika kembali 37 (25 -> 15 saat file dibuat memotong 10 kolom, 15 -> 25 menambah 10)', k.ss.getSheetByName('Matematika').getMaxColumns() === 37);
  const sparkline = Object.keys(peta).filter((s) => /^[A-Z]+7$/.test(s) && peta[s].f.indexOf('SPARKLINE') >= 0);
  periksa(`SD 15->25: tepat satu SPARKLINE di baris 7 B. Indonesia, di kolom ringkas baru ${ringkas(25, 1)} (tidak ada rumus tertinggal di kolom lama)`, sparkline.length === 1 && sparkline[0] === ringkas(25, 1) + '7', sparkline.join(','));
}

/* ============================================================= D */
console.log('\n--- D. blok bawah lembar grafik (moveTo), N <= 25, label sebaran, legenda TK ---');
/** Sel di dalam kisi yang bukan milik cetak biru N=25/29 (jadi tidak ditulis ulang) dan bukan bagian sel gabung. */
function selBebas(w, j, sheet, calon, ss) {
  const milik = new Set([25, 29].flatMap((n) => cb(w, j, n).rumus.filter((e) => e.sheet === sheet).map((e) => e.sel)));
  const nilai = new Set([25, 29].flatMap((n) => cb(w, j, n).nilai.filter((e) => e.sheet === sheet).map((e) => e.sel)));
  const gabung = nomorGabung(ss, sheet);
  const dalamGabung = (sel, puncakBoleh) => gabung.some((m) => {
    const r = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(m); if (!r) return false;
    const k = w.d.nomorKolom(/^[A-Z]+/.exec(sel)[0]); const b = Number(sel.replace(/\D/g, ''));
    if (puncakBoleh && b === Number(r[2]) && k === w.d.nomorKolom(r[1])) return false;
    return b >= Number(r[2]) && b <= Number(r[4]) && k >= w.d.nomorKolom(r[1]) && k <= w.d.nomorKolom(r[3]);
  });
  const bebas = calon.filter((c) => !milik.has(c) && !nilai.has(c) && !dalamGabung(c, true));
  return bebas.length ? bebas : calon.filter((c) => !milik.has(c) && !nilai.has(c));   // cadangan: sel di dalam sel gabung (isi ikut pindah)
}
for (const j of ['SD', 'PG', 'TK']) {
  const w = dunia();
  const bp25 = cb(w, j, 25);
  const k = kelasBaru(w, j, 20, `UJI - ${j} blok`);
  const lembarBlok = bp25.blokBawah.map((b) => b.sheet);
  const rBlok = Object.fromEntries(bp25.blokBawah.map((b) => [b.sheet, b.rentang25]));
  // penanda milik template: di dalam blok (sel teks yang bukan rumus cetak biru) dan di kolom H+ (tidak boleh bergeser)
  const penandaBlok = {};
  const penandaH = {};
  for (const s of lembarBlok) {
    const sh = k.ss.getSheetByName(s);
    const r = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(rBlok[s]);
    const dalamBlok = [];
    for (let b = Number(r[2]); b <= Number(r[4]); b++) for (let kk = w.d.nomorKolom(r[1]); kk <= w.d.nomorKolom(r[3]); kk++) dalamBlok.push(w.hurufKolom(kk) + b);
    penandaBlok[s] = selBebas(w, j, s, dalamBlok.concat(dalamBlok.map((x) => x)), k.ss)[0] || null;
    if (penandaBlok[s]) sh.getRange(penandaBlok[s]).setValue('penanda blok ' + s);
    penandaH[s] = selBebas(w, j, s, ['H20', 'H21', 'M12', 'N14', 'K19', 'L21', 'O13'], k.ss).slice(0, 3);
    penandaH[s].forEach((x) => sh.getRange(x).setValue('penanda ' + x + ' ' + s));
  }
  const gabungLama = Object.fromEntries(lembarBlok.map((s) => [s, nomorGabung(k.ss, s)]));
  const dariAwal = w.d.log.length;
  w.d.ui.jawaban.push('YES');
  w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: j, namaKelas: 'x', kapasitasBaru: 29 }], {});
  const bp29 = cb(w, j, 29);
  const log = w.d.log.slice(dariAwal);
  const pindah = log.filter((x) => x.op === 'moveTo');
  periksa(`${j} 25->29: moveTo dipanggil untuk setiap blokBawah (${bp29.blokBawah.length})`, pindah.length === bp29.blokBawah.length);
  let semuaBlok = true;
  for (const b of bp29.blokBawah) {
    const a = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(b.rentang25);
    const k1 = w.d.nomorKolom(a[1]); const k2 = w.d.nomorKolom(a[3]);
    const tinggi = Number(a[4]) - Number(a[2]);
    const tujuan = `${a[1]}${b.barisTujuan}:${a[3]}${b.barisTujuan + tinggi}`;
    const catatan = pindah.find((x) => x.sheet === b.sheet);
    const sel = w.d.sel(k.ss, b.sheet);
    const pb = penandaBlok[b.sheet];
    const posBaru = pb ? pb.replace(/\d+/, (n) => String(Number(n) + 4)) : null;
    // sel gabung dalam blok lama (kolom di dalam lebar blok) bergeser +4 sebagai satu kesatuan
    const dalamLebar = (m) => { const r = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(m); return Number(r[2]) >= Number(a[2]) && Number(r[2]) <= Number(a[4]) && w.d.nomorKolom(r[1]) >= k1 && w.d.nomorKolom(r[3] || r[1]) <= k2; };
    const gabungBlok = (gabungLama[b.sheet] || []).filter(dalamLebar);
    const gabungBaru = nomorGabung(k.ss, b.sheet);
    const bergeser = gabungBlok.map((m) => m.replace(/\d+/g, (n) => String(Number(n) + 4)));
    const adaSemua = bergeser.every((m) => gabungBaru.includes(m));
    const lamaHilang = gabungBlok.every((m) => !gabungBaru.includes(m) || bergeser.includes(m));
    const hOk = penandaH[b.sheet].every((x) => (sel[x] || {}).v === 'penanda ' + x + ' ' + b.sheet);
    const penandaOk = !!pb && (sel[posBaru] || {}).v === 'penanda blok ' + b.sheet && !(sel[pb] && sel[pb].v === 'penanda blok ' + b.sheet);
    const ok = !!catatan && catatan.ke === tujuan && penandaOk && gabungBlok.length >= 1 && adaSemua && lamaHilang && hOk && b.barisTujuan === 36;
    if (!ok) semuaBlok = false;
    periksa(`${j} ${b.sheet}: blok ${b.rentang25} -> ${tujuan} (7+T); penanda ${pb}->${posBaru}, ${gabungBlok.length} sel gabung ikut pindah, kolom H+ (${penandaH[b.sheet].join(',')}) tetap`, ok,
      JSON.stringify({ catatan: catatan && catatan.ke, pb, posBaru, penandaOk, adaSemua, lamaHilang, hOk, gabungBlok, n: penandaH[b.sheet].length }));
  }
  const c = cocokCetakBiru(w, k.ss, j, 29);
  periksa(`${j} 25->29: seluruh rumus = cetak biru N=29 setelah pemindahan; audit bersih`, c.salah.length === 0 && w.ctx.periksaRumusFile(k.ss, j, 29).bersih && semuaBlok, c.salah.slice(0, 4).join(','));
}
for (const j of ['SD', 'PG']) {
  // tujuan tidak kosong => galat, file tidak berubah, tidak ada cadangan/Drive. Untuk SD dipakai Grafik Tahfidz
  // (Grafik 3 Mapel hanya 36 baris pada template: tujuannya di bawah kisi, jadi pasti kosong; diuji terpisah di bawah).
  const w = dunia();
  const k = kelasBaru(w, j, 20, `UJI - ${j} penuh`);
  const bp = cb(w, j, 29);
  const b = bp.blokBawah.find((x) => x.sheet !== 'Grafik 3 Mapel');
  const sh = k.ss.getSheetByName(b.sheet);
  const jalankan = (ket, tanam, bersihkan) => {
    tanam();
    const potret = w.d.potret(k.ss);
    const dariAwal = w.d.log.length;
    const filesAwal = w.d.file.size;
    w.d.ui.jawaban.push('YES');
    const h = w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: j, namaKelas: 'x', kapasitasBaru: 29 }], {});
    periksa(`${j} tujuan moveTo tidak kosong (${ket}): operasi gagal dengan pesan jelas`, h.gagal === 1 && /Wilayah tujuan pemindahan tidak kosong|sel gabung/.test(h.hasil[0].pesan), h.hasil[0].pesan);
    periksa(`${j} tujuan tidak kosong (${ket}): file persis sama, tidak ada perubahan apa pun, tidak ada cadangan`, w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariAwal) && w.d.file.size === filesAwal);
    bersihkan();
    w.d.properti.delete('PEMASANGAN_PROGRES_perbesar');
  };
  jalankan('sel berisi nilai', () => sh.getRange('J' + (b.barisTujuan + 1)).setValue('milik sekolah'), () => sh.getRange('J' + (b.barisTujuan + 1)).clearContent());
  jalankan('sel berumus', () => sh.getRange('B' + b.barisTujuan).setFormula('=1+1'), () => sh.getRange('B' + b.barisTujuan).clearContent());
  jalankan('sel gabung asing', () => sh.getRange(`D${b.barisTujuan + 1}:E${b.barisTujuan + 1}`).merge(), () => sh.getRange(`D${b.barisTujuan + 1}:E${b.barisTujuan + 1}`).breakApart());
  const ok = (() => { w.d.ui.jawaban.push('YES'); const h = w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: j, namaKelas: 'x', kapasitasBaru: 29 }], {}); return h.selesai && h.hasil[0].status === 'diperbesar'; })();
  periksa(`${j} setelah tujuan dibersihkan, perbesar berhasil (galat sebelumnya tidak merusak apa pun)`, ok && w.ctx.periksaRumusFile(k.ss, j, 29).bersih);
}
{
  // SD Grafik 3 Mapel: kisi diperpanjang lebih dulu supaya tujuan ada di dalam kisi
  const w = dunia();
  const k = kelasBaru(w, 'SD', 20, 'UJI - SD tiga mapel');
  const sh = k.ss.getSheetByName('Grafik 3 Mapel');
  sh.insertRowsAfter(sh.getMaxRows(), 20);
  sh.getRange('E39').setValue('milik sekolah');
  const potret = w.d.potret(k.ss);
  const dariAwal = w.d.log.length;
  w.d.ui.jawaban.push('YES');
  const h = w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: 'SD', namaKelas: 'x', kapasitasBaru: 29 }], {});
  periksa('SD Grafik 3 Mapel (A32:F36 -> A36:F40): tujuan berisi E39 => galat, file tidak berubah', h.gagal === 1 && /Grafik 3 Mapel!E39/.test(h.hasil[0].pesan) && w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariAwal + 1), h.hasil[0].pesan);
}
for (const j of ['SD', 'PG', 'TK']) {
  // N <= 25: tidak ada baris disembunyikan atau dipindah
  const w = dunia();
  const k = kelasBaru(w, j, 10, `UJI - ${j} kecil`);
  const dariAwal = w.d.log.length;
  w.ctx.isiDataContoh(k.ss, j, { jumlahSiswa: 10 });
  w.d.ui.jawaban.push('YES');
  w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: j, namaKelas: 'x', kapasitasBaru: 24 }], {});
  const log = w.d.log.slice(dariAwal);
  const bp = cb(w, j, 24);
  periksa(`${j} 15->24 (T tetap 25): tidak ada moveTo, tidak ada baris disembunyikan`, !log.some((x) => x.op === 'moveTo' || /hideRows|insertCells/.test(x.op)) && bp.blokBawah.every((b) => b.barisTujuan === 32));
  const blokTetap = bp.blokBawah.every((b) => {
    const a = /^([A-Z]+)(\d+)/.exec(b.rentang25);
    return nomorGabung(k.ss, b.sheet).some((m) => m.startsWith(a[1] + a[2]));
  });
  periksa(`${j} N=24: blok bawah tetap di baris 32 beserta sel gabungnya`, blokTetap);
  const lembarTabel = j === 'SD' ? 'Grafik 3 Mapel' : 'Grafik B. Indo';
  const akhirTabel = j === 'SD' ? 6 + 24 : 5 + 24;
  const petaT = w.d.sel(k.ss, lembarTabel);
  const sisa = Object.keys(petaT).filter((x) => /^[A-F]\d+$/.test(x) && Number(x.replace(/\D/g, '')) > akhirTabel && Number(x.replace(/\D/g, '')) <= 31);
  periksa(`${j} N=24: baris tabel ${lembarTabel} hanya sampai ${akhirTabel}; baris ${akhirTabel + 1}..31 dibiarkan kosong (tidak disembunyikan, tidak dihapus)`, sisa.length === 0 && petaT['A' + akhirTabel] && petaT['A' + akhirTabel].f !== '', sisa.join(','));
}
for (const j of ['SD', 'PG', 'TK']) {
  const w = dunia();
  const k = kelasBaru(w, j, 20, `UJI - ${j} label`);
  if (j === 'SD') {
    const peta = w.d.sel(k.ss, 'Grafik 3 Mapel');
    const label = ['H29', 'H30', 'H31', 'H32', 'H33'].map((s) => (peta[s] || {}).v);
    const dariLib = RENTANG.map((r) => r.label !== undefined ? r.label : r);
    periksa(`SD: label sebaran H29:H33 = ${JSON.stringify(label)}`, label.join('|') === ['< 70', '70–79', '80–89', '90–98', '99–100'].join('|'));
    periksa('SD: label sama persis dengan RENTANG di lib/statistik.js (tanda pisah en)', label.join('|') === dariLib.join('|'), JSON.stringify(dariLib));
    periksa('SD: label berupa nilai (bukan rumus)', ['H29', 'H30', 'H31', 'H32', 'H33'].every((s) => peta[s].f === ''));
  }
  if (j === 'SD') periksa('SD: judul tabel sebaran (H27 "Keterangan", I28:N28) bukan milik cetak biru: tidak ditulis', !w.d.sel(k.ss, 'Grafik 3 Mapel').H27 && !w.d.sel(k.ss, 'Grafik 3 Mapel').I28);
  else periksa(`${j}: tidak ada label sebaran (nilai = [])`, cb(w, j, 25).nilai.length === 0);
}
{
  // TK: legenda Tahfidz P3:P27 milik template tidak ditimpa; Tahsin P24:P26 ditulis; PG ditulis
  const w = dunia();
  const t = w.tmpl('TK');
  const templ = w.d.bukaFile(t.idFile);
  const legenda = [];
  for (let b = 3; b <= 27; b++) { legenda.push('teks milik template TK poin ' + (b - 2)); }
  templ.getSheetByName('Grafik Tahfidz').getRange('P3:P27').setValues(legenda.map((x) => [x]));
  const k = kelasBaru(w, 'TK', 20, 'UJI - TK legenda');
  const sel = w.d.sel(k.ss, 'Grafik Tahfidz');
  periksa('TK: legenda Grafik Tahfidz P3:P27 (teks template) tidak ditimpa saat buatFileKelas', legenda.every((x, i) => sel['P' + (3 + i)] && sel['P' + (3 + i)].v === x && sel['P' + (3 + i)].f === ''));
  const tahsin = w.d.sel(k.ss, 'Grafik Tahsin');
  periksa('TK: Grafik Tahsin P24:P26 DITULIS (P12)', ['P24', 'P25', 'P26'].every((s) => tahsin[s] && tahsin[s].f.startsWith('=')));
  w.d.ui.jawaban.push('YES');
  w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: 'TK', namaKelas: 'x', kapasitasBaru: 29 }], {});
  const sel2 = w.d.sel(k.ss, 'Grafik Tahfidz');
  periksa('TK: legenda tetap utuh setelah perbesar 25->29 (di kolom P, tidak ikut blok bawah)', legenda.every((x, i) => sel2['P' + (3 + i)] && sel2['P' + (3 + i)].v === x));
  periksa('TK: audit bersih (sel legenda tidak dianggap asing maupun menyimpang)', w.ctx.periksaRumusFile(k.ss, 'TK', 29).bersih);
  const w2 = dunia();
  const kPG = kelasBaru(w2, 'PG', 20, 'UJI - PG legenda');
  const selPG = w2.d.sel(kPG.ss, 'Grafik Tahfidz');
  periksa('PG: legenda Grafik Tahfidz P3:P27 ditulis sebagai rumus cetak biru', Array.from({ length: 25 }, (_, i) => selPG['P' + (3 + i)] && selPG['P' + (3 + i)].f.startsWith('=')).every(Boolean));
}

/* format baris siswa baru (N > 25) menyalin format baris data terakhir */
for (const j of ['SD', 'PG']) {
  for (const perkiraan of [20, 24]) {   // N lama 25 dan 29
    const w = dunia();
    const k = kelasBaru(w, j, perkiraan, `UJI - ${j} format ${perkiraan}`);
    const Nlama = k.N;
    const awal = Math.max(Nlama, 25);
    const baris = (n) => (j === 'SD' ? 6 + n : 6 + n);
    const targets = j === 'SD' ? [['Tahfidz', 1, 6], ['Tahsin', 14, 6], ['Data Siswa', 5, 1]] : [['B. Indonesia', 1, 6], ['Tahfidz', 26, 6], ['Data Siswa', 1, 1]];
    for (const [sheet, kolom, dasar] of targets) k.ss.getSheetByName(sheet).getRange(dasar + awal, kolom).setBackground('#abcdef');
    w.d.ui.jawaban.push('YES');
    w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: j, namaKelas: 'x', kapasitasBaru: 33 }], {});
    const ok = targets.every(([sheet, kolom, dasar]) => {
      const sh = k.ss.getSheetByName(sheet);
      return [1, 2, 3, 33 - awal].every((i) => sh.getRange(dasar + awal + i, kolom).getBackground() === '#abcdef') && (dasar + 34 > sh.getMaxRows() || sh.getRange(dasar + 34, kolom).getBackground() !== '#abcdef');
    });
    periksa(`${j} ${Nlama}->33: baris siswa baru ke-${awal + 1}..33 menyalin format baris ke-${awal} (Data Siswa dan sheet input), baris sesudah N tidak diwarnai`, ok);
    void baris;
  }
}

/* ============================================================= grafik, validasi, format bersyarat */
console.log('\n--- D2. rentang grafik, validasi, format bersyarat ---');
for (const j of ['SD', 'PG', 'TK']) {
  const w = dunia();
  const k = kelasBaru(w, j, 24, `UJI - ${j} grafik`);
  const bp = cb(w, j, 29);
  const grafikOk = bp.grafik.every((g) => JSON.stringify(grafikPeta(k.ss, g.sheet)) === JSON.stringify([g.rentang]));
  periksa(`${j} N=29: rentang grafik per sheet persis cetakBiru (${bp.grafik.length} grafik, urutan seri dipertahankan)`, grafikOk, JSON.stringify(grafikPeta(k.ss, bp.grafik[0].sheet)));
  const v = bp.validasi[0];
  const dv = k.ss.getSheetByName(v.sheet).getRange(v.sel).getDataValidation();
  const rv = dv.getCriteriaValues()[0];
  periksa(`${j} N=29: validasi ${v.sheet}!${v.sel} = daftar dari ${v.formula1}`, String(dv.getCriteriaType()) === 'VALUE_IN_RANGE' && `${rv.getSheet().getName()}!${rv.getA1Notation().replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}` === v.formula1);
  const grafikLain = k.ss.getSheetByName('Grafik Siswa').getCharts().map((c) => c.getRanges().length);
  const lain = w.d.buku.get(k.ss.getId()).sheets.find((s) => s.nama === 'Grafik Siswa').grafik.map((g) => g.rentang.length);
  periksa(`${j}: grafik yang tidak bergantung N (Grafik Siswa) tidak disentuh`, JSON.stringify(grafikLain) === JSON.stringify(lain) && !w.d.log.some((x) => x.op === 'updateChart' && x.sheet === 'Grafik Siswa'));
  if (j === 'SD') {
    const aturan = bp.formatBersyarat.map((f) => [f.sheet, fbPeta(k.ss, f.sheet)]);
    const ok = bp.formatBersyarat.every((f) => {
      const peta = fbPeta(k.ss, f.sheet);
      const rentang = peta.flatMap((x) => x[1]).sort();
      return rentang.join(',') === [...f.sqref].sort().join(',') && peta.length === 2;
    });
    periksa(`SD N=29: format bersyarat mapel: rentang siswa F7:${bp.kolomSiswaAkhir}198 dan kolom Rata ${bp.kolomRingkas[5]}7:${bp.kolomRingkas[5]}198`, ok, JSON.stringify(aturan[0]));
    const kondisi = fbPeta(k.ss, 'B. Indonesia').map((x) => x[0]).sort();
    periksa('SD: kondisi/warna aturan format bersyarat tidak berubah, hanya rentangnya', kondisi.join(',') === 'kondisi:AJ7:AJ198,kondisi:F7:AD198');
  }
}

/* ============================================================= E */
console.log('\n--- E. menyempitkan, cadangan, idempoten ---');
for (const j of ['SD', 'PG']) {
  // file berjalan: tidak boleh menyempit
  const w = dunia();
  const k = kelasBaru(w, j, 20, `UJI - ${j} sempit`);
  const potret = w.d.potret(k.ss);
  const dariAwal = w.d.log.length;
  const g1 = lempar(() => w.ctx.sesuaikanKapasitas(k.ss, j, 25, 15, {}));
  periksa(`${j} file berjalan 25->15 ditolak: hanya boleh naik`, /hanya boleh naik/.test(g1 || '') && w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariAwal), g1);
  w.ctx.isiDataContoh(k.ss, j, { jumlahSiswa: 5 });
  const potretIsi = w.d.potret(k.ss);
  const g2 = lempar(() => w.ctx.sesuaikanKapasitas(k.ss, j, 25, 15, { fileBaru: true }));
  periksa(`${j} fileBaru tetapi area input berisi: ditolak, menyebut sel yang terisi`, /area input tidak kosong \(/.test(g2 || '') && w.d.potret(k.ss) === potretIsi, g2);
  // satu sel saja di sudut area input sudah cukup untuk menolak
  const w2 = dunia();
  const k2 = kelasBaru(w2, j, 20, `UJI - ${j} satu sel`);
  const sudut = j === 'SD' ? ['IPA', 'Z198'] : ['Tahsin', 'Z' + (6 + 25)];
  k2.ss.getSheetByName(sudut[0]).getRange(sudut[1]).setValue('x');
  const g3 = lempar(() => w2.ctx.sesuaikanKapasitas(k2.ss, j, 25, 15, { fileBaru: true }));
  periksa(`${j} satu sel terisi di sudut (${sudut[0]}!${sudut[1]}) cukup untuk menolak (diperiksa sel demi sel)`, /area input tidak kosong/.test(g3 || ''), g3);
  k2.ss.getSheetByName(sudut[0]).getRange(sudut[1]).clearContent();
  const h = w2.ctx.sesuaikanKapasitas(k2.ss, j, 25, 15, { fileBaru: true });
  const c = cocokCetakBiru(w2, k2.ss, j, 15);
  periksa(`${j} fileBaru + area input kosong: 25->15 diizinkan; rumus = cetak biru N=15; audit bersih; tanpa cadangan`, h.diubah && c.salah.length === 0 && w2.ctx.periksaRumusFile(k2.ss, j, 15).bersih && h.cadangan === null, c.salah.slice(0, 3).join(','));
  const lembarT = j === 'SD' ? 'Grafik 3 Mapel' : 'Grafik B. Indo';
  const awalSisa = j === 'SD' ? 7 + 15 : 6 + 15;
  const petaT = w2.d.sel(k2.ss, lembarT);
  const sisaT = Object.keys(petaT).filter((x) => /^[A-F]\d+$/.test(x) && Number(x.replace(/\D/g, '')) >= awalSisa && Number(x.replace(/\D/g, '')) <= 31);
  periksa(`${j} 25->15: sisa rumus kapasitas lama di ${lembarT} baris ${awalSisa}..31 dibersihkan (blok bawah tetap di baris 32)`, sisaT.length === 0, sisaT.join(','));
  const mapel = j === 'SD' ? 'Tahfidz' : 'B. Indonesia';
  const petaM = w2.d.sel(k2.ss, mapel);
  const sisaM = Object.keys(petaM).filter((x) => /^[AB]\d+$/.test(x) && Number(x.replace(/\D/g, '')) > 21 && Number(x.replace(/\D/g, '')) <= 54);
  periksa(`${j} 25->15: rumus siswa ke-16 dst. di ${mapel} (A22:B31) dibersihkan, A7:B21 tetap`, sisaM.length === 0 && !!petaM.A21 && !!petaM.B21, sisaM.join(','));
  periksa(`${j} 25->15: Data Siswa A17..A26 (nomor kapasitas lama) dikosongkan`, !w2.d.sel(k2.ss, 'Data Siswa').A17 && !w2.d.sel(k2.ss, 'Data Siswa').A26 && w2.d.sel(k2.ss, 'Data Siswa').A16.v === 15);
}
{
  // blok bawah naik lagi saat menyempit dari 40 ke 25 (fileBaru, kosong)
  const w = dunia();
  const k = kelasBaru(w, 'SD', 40, 'UJI - SD turun');
  w.d.sel(k.ss, 'Grafik 3 Mapel');
  const h = w.ctx.sesuaikanKapasitas(k.ss, 'SD', 40, 25, { fileBaru: true });
  const peta = w.d.sel(k.ss, 'Grafik 3 Mapel');
  const gabung = nomorGabung(k.ss, 'Grafik 3 Mapel');
  periksa('SD 40->25 (fileBaru, kosong): blok bawah kembali ke baris 32 dengan sel gabungnya (moveTo ke atas, tujuan = baris tabel lama yang akan diganti)',
    h.diubah && ['A32:C32', 'A33:C33', 'A34:F36'].every((m) => gabung.includes(m)) && !gabung.some((m) => /^A4[7-9]|^A5\d/.test(m)) && cocokCetakBiru(w, k.ss, 'SD', 25).salah.length === 0 && w.ctx.periksaRumusFile(k.ss, 'SD', 25).bersih, JSON.stringify(gabung));
  periksa('SD 40->25: tidak ada isi tersisa di baris 37 ke bawah sheet Grafik 3 Mapel kolom A:F', Object.keys(peta).filter((s) => /^[A-F]\d+$/.test(s) && Number(s.replace(/\D/g, '')) > 36).length === 0);
}
{
  // cadangan gagal => operasi batal
  const w = dunia();
  const k = kelasBaru(w, 'SD', 10, 'UJI - SD cadangan');
  w.ctx.isiDataContoh(k.ss, 'SD', { jumlahSiswa: 8 });
  const potret = w.d.potret(k.ss);
  const dariAwal = w.d.log.length;
  w.d.gagalMakeCopy = true;
  w.d.ui.jawaban.push('YES');
  const h = w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: 'SD', namaKelas: 'x', kapasitasBaru: 25 }], {});
  periksa('cadangan gagal: operasi dibatalkan dengan pesan "Cadangan gagal"', h.gagal === 1 && /Cadangan gagal, operasi dibatalkan/.test(h.hasil[0].pesan), h.hasil[0].pesan);
  periksa('cadangan gagal: file kelas persis sama (tidak ada struktur, rumus, atau nilai yang diubah)', w.d.potret(k.ss) === potret && !w.d.log.slice(dariAwal).some((x) => /^(insertColumnsAfter|deleteColumns|insertRowsAfter|moveTo|setFormulas|clearContent|setValues|setValue|updateChart)$/.test(x.op)));
  w.d.gagalMakeCopy = false;
  w.d.ui.jawaban.push('YES');
  const h2 = w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: 'SD', namaKelas: 'x', kapasitasBaru: 25 }], {});
  periksa('cadangan gagal lalu pulih: percobaan berikutnya berhasil', h2.selesai && h2.hasil[0].status === 'diperbesar');
}
for (const j of ['SD', 'PG', 'TK']) {
  // idempoten
  const w = dunia();
  const k = kelasBaru(w, j, 24, `UJI - ${j} idempoten`);
  w.ctx.isiDataContoh(k.ss, j, { jumlahSiswa: 20 });
  const potret = w.d.potret(k.ss);
  const dariAwal = w.d.log.length;
  const filesAwalIdem = w.d.file.size;
  const h = w.ctx.sesuaikanKapasitas(k.ss, j, 29, 29, {});
  periksa(`${j} sesuaikanKapasitas 29->29 pada file yang sudah sesuai: tidak mengubah apa pun, tanpa tulisan, tanpa cadangan`, h.diubah === false && w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariAwal) && w.d.file.size === filesAwalIdem, JSON.stringify(h));
  // dua kali berturut-turut dengan N yang sama dari keadaan 25
  const w2 = dunia();
  const k2 = kelasBaru(w2, j, 20, `UJI - ${j} dua kali`);
  w2.ctx.isiDataContoh(k2.ss, j, { jumlahSiswa: 20 });
  const pertama = w2.ctx.sesuaikanKapasitas(k2.ss, j, 25, 29, {});
  const potret1 = w2.d.potret(k2.ss);
  const dariAwal2 = w2.d.log.length;
  const kedua = w2.ctx.sesuaikanKapasitas(k2.ss, j, 29, 29, {});
  periksa(`${j} 25->29 lalu 29->29: kali pertama mengubah, kali kedua tidak mengubah apa pun`, pertama.diubah === true && kedua.diubah === false && w2.d.potret(k2.ss) === potret1 && !adaMutasi(w2.d, dariAwal2));
  const ulang = lempar(() => w2.ctx.sesuaikanKapasitas(k2.ss, j, 25, 29, {}));
  periksa(`${j} mengulang 25->29 setelah file sudah 29: ditolak (kapasitas di file berbeda dari Nlama), file tetap`, /berbeda dari Nlama/.test(ulang || '') && w2.d.potret(k2.ss) === potret1);
  const dialogAwal = w2.d.ui.dialog.length;
  const pb = w2.ctx.perbesarKapasitas([{ idFile: k2.id, jenjang: j, namaKelas: 'x', kapasitasBaru: 29 }], {});
  periksa(`${j} perbesarKapasitas ke kapasitas yang sama: dilewati, tanpa dialog`, pb.selesai && pb.hasil[0].status === 'lewati' && w2.d.ui.dialog.length === dialogAwal && w2.d.potret(k2.ss) === potret1);
  const kunci = w2.d.log.filter((x) => x.op === 'tryLock').length;
  const lepas = w2.d.jumlahPanggilan('releaseLock');
  periksa(`${j} kunci selalu dilepas (${lepas}/${kunci})`, lepas === kunci);
}

/* ============================================================= F */
console.log('\n--- F. periksaRumus, perbaikiRumus, isiDataContoh ---');
for (const j of ['SD', 'PG']) {
  const w = dunia();
  const k = kelasBaru(w, j, 20, `UJI - ${j} audit`);
  w.ctx.isiDataContoh(k.ss, j, { jumlahSiswa: 18, benih: 3 });
  const N = 25;
  const bp = cb(w, j, N);
  // P1 sengaja: rujukan baris salah di Rekap Kelas (J100 memakai $E994, seperti cacat template)
  const asli = w.d.sel(k.ss, 'Rekap Kelas').J100.f;
  const salah = asli.replace(/\$E100/g, '$E994').replace(/\$H100/g, '$H994');
  k.ss.getSheetByName('Rekap Kelas').getRange('J100').setFormula(salah);
  // sel hilang
  const sheetHilang = j === 'SD' ? 'Grafik Tahfidz' : 'Grafik Mtk';
  const selHilang = 'B10';
  k.ss.getSheetByName(sheetHilang).getRange(selHilang).clearContent();
  // rumus asing: sel di dalam kotak pembatas yang bukan milik cetak biru dan bukan input
  const milik = new Set(bp.rumus.filter((e) => e.sheet === 'Grafik Siswa').map((e) => e.sel));
  const asing = ['H5', 'H6', 'H7', 'H8', 'I5', 'F3', 'F2'].find((s) => !milik.has(s));
  k.ss.getSheetByName('Grafik Siswa').getRange(asing).setFormula('=1+1');
  // input guru yang kebetulan berumus TIDAK dianggap asing
  const inputSel = j === 'SD' ? ['B. Indonesia', 'F8'] : ['Matematika', 'C8'];
  k.ss.getSheetByName(inputSel[0]).getRange(inputSel[1]).setFormula('=80+5');
  const potret = w.d.potret(k.ss);
  const dariAwal = w.d.log.length;
  const laporan = w.ctx.periksaRumus([{ idFile: k.id, jenjang: j, namaKelas: 'UJI', N }], {})[0];
  const a = laporan.audit;
  periksa(`${j} audit menemukan rumus P1 yang disisipkan: Rekap Kelas!J100 menyimpang`, a.menyimpang.some((x) => x.sheet === 'Rekap Kelas' && x.sel === 'J100' && x.ditemukan === salah && x.diharapkan === asli));
  periksa(`${j} audit menemukan sel hilang (${sheetHilang}!${selHilang})`, a.hilang.some((x) => x.sheet === sheetHilang && x.sel === selHilang));
  periksa(`${j} audit menemukan rumus asing (Grafik Siswa!${asing}), tetapi TIDAK menandai rumus di sel input guru`, a.asing.some((x) => x.sheet === 'Grafik Siswa' && x.sel === asing) && !a.asing.some((x) => x.sheet === inputSel[0] && x.sel === inputSel[1]));
  periksa(`${j} audit: tepat 1 menyimpang, 1 hilang, 1 asing; tidak bersih`, !laporan.bersih && a.menyimpang.length === 1 && a.hilang.length === 1 && a.asing.length === 1, laporan.ringkas);
  periksa(`${j} periksaRumus hanya membaca: file persis sama, tidak ada panggilan yang mengubah`, w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariAwal));
  // kapasitas tercatat berbeda dari file dilaporkan
  const beda = w.ctx.periksaRumus([{ idFile: k.id, jenjang: j, namaKelas: 'UJI', N: 29 }], {})[0].audit;
  periksa(`${j} audit melaporkan N tercatat (29) berbeda dari N file (25)`, beda.catatan.some((c) => /berbeda dari yang dicatat/.test(c)) && beda.kapasitasFile === 25);
  // perbaikan
  const inputSebelum = potretInput(w, k.ss, j, N);
  k.ss.getSheetByName('Grafik Siswa').getRange(asing).clearContent();
  const dariPerbaiki = w.d.log.length;
  w.d.ui.jawaban.push('YES');
  const p = w.ctx.perbaikiRumus([{ idFile: k.id, jenjang: j, namaKelas: 'UJI' }], {});
  const log = w.d.log.slice(dariPerbaiki);
  periksa(`${j} perbaikiRumus: status diperbaiki, audit bersih sesudahnya, cadangan dulu`, p.hasil[0].status === 'diperbaiki' && w.ctx.periksaRumusFile(k.ss, j, N).bersih && log.findIndex((x) => x.op === 'makeCopy') < log.findIndex((x) => x.op === 'setFormulas'), p.hasil[0].audit);
  periksa(`${j} perbaikiRumus: tidak mengubah struktur maupun input (per sel)`, bedaInput(inputSebelum, potretInput(w, k.ss, j, N)).length === 0 && !log.some((x) => /^(insertColumnsAfter|deleteColumns|insertRowsAfter|moveTo)$/.test(x.op)));
  periksa(`${j} perbaikiRumus: hanya menulis sel yang menyimpang (tepat 2 sel: J100 dan ${sheetHilang}!${selHilang})`, log.filter((x) => x.op === 'setFormulas').reduce((s, x) => s + x.sel, 0) === 2);
  const dialogAwal = w.d.ui.dialog.length;
  const lagi = w.ctx.perbaikiRumus([{ idFile: k.id, jenjang: j, namaKelas: 'UJI' }], {});
  periksa(`${j} perbaikiRumus pada file yang sudah sesuai: tidak ada yang dilakukan, tanpa dialog`, lagi.selesai && lagi.hasil[0].status === 'sesuai' && w.d.ui.dialog.length === dialogAwal);
}
for (const j of ['SD', 'PG']) {
  // Q3 (QC Fase 2): rumus asing di wilayah LAMA dilaporkan oleh periksaRumus; perbaikiRumus menimpanya
  // (menghapusnya) SETELAH cadangan dan konfirmasi; tanpa konfirmasi tidak ada yang berubah.
  const w = dunia();
  const k = kelasBaru(w, j, 20, `UJI - ${j} asing`);
  w.ctx.isiDataContoh(k.ss, j, { jumlahSiswa: 10 });
  const asing = 'F2';
  k.ss.getSheetByName('Grafik Siswa').getRange(asing).setFormula('=1+1');
  const cek = w.ctx.periksaRumusFile(k.ss, j);
  periksa(`${j} audit melaporkan rumus asing Grafik Siswa!${asing}`, cek.asing.length === 1 && cek.asing[0].sheet === 'Grafik Siswa' && cek.asing[0].sel === asing);
  const potret = w.d.potret(k.ss);
  const dariTolak = w.d.log.length;
  w.d.ui.jawaban.push('NO');
  const tolak = w.ctx.perbaikiRumus([{ idFile: k.id, jenjang: j, namaKelas: 'x' }], {});
  periksa(`${j} perbaikiRumus dijawab TIDAK: tidak ada yang berubah, tidak ada cadangan`, tolak.dibatalkan === true && w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariTolak));
  const inputSebelum = potretInput(w, k.ss, j, k.N);
  const dariYa = w.d.log.length;
  const dialogAwal = w.d.ui.dialog.length;
  w.d.ui.jawaban.push('YES');
  const p = w.ctx.perbaikiRumus([{ idFile: k.id, jenjang: j, namaKelas: 'x' }], {});
  const log = w.d.log.slice(dariYa);
  const sesudah = w.d.sel(k.ss, 'Grafik Siswa')[asing];
  periksa(`${j} perbaikiRumus dijawab YA: rumus asing dihapus, status diperbaiki, audit bersih`, p.hasil[0].status === 'diperbaiki' && (!sesudah || !sesudah.f) && w.ctx.periksaRumusFile(k.ss, j).bersih === true, JSON.stringify(p.hasil[0]).slice(0, 160));
  periksa(`${j} cadangan dibuat SEBELUM rumus asing dihapus`, log.findIndex((x) => x.op === 'makeCopy') >= 0 && log.findIndex((x) => x.op === 'makeCopy') < log.findIndex((x) => x.op === 'clearContent'));
  periksa(`${j} pratinjau konfirmasi menyebut rumus asing yang akan dihapus (Grafik Siswa!${asing})`, w.d.ui.dialog.slice(dialogAwal).some((x) => /asing/i.test(x.pesan || x.isi || JSON.stringify(x)) && new RegExp(asing).test(JSON.stringify(x))));
  periksa(`${j} perbaikiRumus tidak mengubah input guru (per sel) maupun struktur`, bedaInput(inputSebelum, potretInput(w, k.ss, j, k.N)).length === 0 && !log.some((x) => /^(insertColumnsAfter|deleteColumns|insertRowsAfter|moveTo)$/.test(x.op)));
  // rumus di sel input guru TIDAK dianggap asing dan tidak dihapus
  const inputSel = j === 'SD' ? ['B. Indonesia', 'F8'] : ['Matematika', 'C8'];
  k.ss.getSheetByName(inputSel[0]).getRange(inputSel[1]).setFormula('=80+5');
  w.d.ui.jawaban.push('YES');
  w.ctx.perbaikiRumus([{ idFile: k.id, jenjang: j, namaKelas: 'x' }], {});
  periksa(`${j} rumus di sel input guru (${inputSel[0]}!${inputSel[1]}) tidak disentuh perbaikiRumus`, w.d.sel(k.ss, inputSel[0])[inputSel[1]].f === '=80+5');
}
{
  const w = dunia();
  const t = w.tmpl('SD');
  const k = kelasBaru(w, 'SD', 20, 'Kelas Nyata');   // nama TANPA awalan UJI
  const potret = w.d.potret(k.ss);
  const dariAwal = w.d.log.length;
  const g = lempar(() => w.ctx.isiDataContoh(k.ss, 'SD'));
  periksa('isiDataContoh menolak file yang namanya tidak diawali "UJI - ", file tidak berubah', /UJI - /.test(g || '') && w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariAwal), g);
  const u = kelasBaru(w, 'SD', 20, 'UJI - Kelas contoh');
  const h = w.ctx.isiDataContoh(u.ss, 'SD', { benih: 5 });
  const sd = w.d.sel(u.ss, 'Data Siswa');
  periksa('isiDataContoh pada "UJI - ...": siswa sintetis "Siswa 01", NIS 9001 dst., tanpa nama/NIS/WA nyata',
    h.diisi && sd.B2.v === 'Siswa 01' && sd.C2.v === 'Siswa 01' && sd.D2.v === 9001 && sd.B21.v === 'Siswa 20' && /^0800000/.test(String(sd.E2.v)) && !sd.B22);
  const a = potretInput(w, u.ss, 'SD', 25);
  const u2 = kelasBaru(w, 'SD', 20, 'UJI - Kelas contoh 2');
  w.ctx.isiDataContoh(u2.ss, 'SD', { benih: 5 });
  periksa('isiDataContoh deterministik: benih sama menghasilkan isi sama sel demi sel', bedaInput(a, potretInput(w, u2.ss, 'SD', 25)).length === 0 && banyakTerisi(a) > 100);
  const g2 = lempar(() => w.ctx.isiDataContoh(u.ss, 'SD', { jumlahSiswa: 99 }));
  periksa('isiDataContoh: jumlahSiswa di atas kapasitas ditolak', /jumlahSiswa harus/.test(g2 || ''));
  void t;
}

/* ============================================================= R */
console.log('\n--- R1/R2. wilayah baru harus kosong; peringatan Master lama ---');
const sheetSel = (ss, sheet, sel) => ss.getSheetByName(sheet).getRange(sel);
/** Naikkan satu file kelas dari 25 ke 29 lewat perbesarKapasitas dan kembalikan ringkasannya. */
function coba25ke29(w, k, j) {
  w.d.ui.jawaban.push('YES');
  return w.ctx.perbesarKapasitas([{ idFile: k.id, jenjang: j, namaKelas: 'x', kapasitasBaru: 29 }], {});
}
{
  // empat sel contoh manajer + Data Siswa!A28
  const kasus = [
    ['SD', 'Tahfidz', 'B33'], ['SD', 'Tahfidz', 'A34'], ['SD', 'Data Siswa', 'A28'],
    ['PG', 'B. Indonesia', 'A33'], ['PG', 'Grafik B. Indo', 'B31'], ['PG', 'Data Siswa', 'A28'],
    ['TK', 'B. Indonesia', 'A33'], ['TK', 'Grafik B. Indo', 'B31'], ['TK', 'Data Siswa', 'A28'],
  ];
  for (const [j, sheet, sel] of kasus) {
    const w = dunia();
    const k = kelasBaru(w, j, 20, `UJI - ${j} wilayah baru`);
    w.ctx.isiDataContoh(k.ss, j, { jumlahSiswa: 10 });
    const lembar = k.ss.getSheetByName(sheet);
    const barisSel = Number(sel.replace(/\D/g, ''));
    if (lembar.getMaxRows() < barisSel) lembar.insertRowsAfter(lembar.getMaxRows(), barisSel - lembar.getMaxRows() + 5);   // kisi pendek: diperpanjang di ujung (tidak menggeser isi)
    const kosongAwal = sheetSel(k.ss, sheet, sel).getValue() === '' && sheetSel(k.ss, sheet, sel).getFormula() === '';
    sheetSel(k.ss, sheet, sel).setValue('catatan guru');
    const potret = w.d.potret(k.ss);
    const dariAwal = w.d.log.length;
    const filesAwal = w.d.file.size;
    const h = coba25ke29(w, k, j);
    const pesan = (h.hasil[0] || {}).pesan || '';
    periksa(`${j} ${sheet}!${sel} berisi teks di wilayah baru (sebelumnya kosong: ${kosongAwal}): perbesar 25->29 ditolak dengan galat yang menyebut sel itu`,
      kosongAwal && h.gagal === 1 && new RegExp(`${sheet}!${sel}\\b`).test(pesan) && /berisi data di luar tabel; pindahkan dulu\. Tidak ada yang diubah\./.test(pesan), pesan);
    periksa(`${j} ${sheet}!${sel}: file persis sama, tidak ada perubahan apa pun, tidak ada cadangan (tidak ada file baru)`, w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariAwal) && w.d.file.size === filesAwal);
    const langsung = lempar(() => w.ctx.sesuaikanKapasitas(k.ss, j, 25, 29, {}));
    periksa(`${j} ${sheet}!${sel}: sesuaikanKapasitas langsung melempar galat yang sama dan tidak mengubah apa pun`, /berisi data di luar tabel/.test(langsung || '') && w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariAwal));
    sheetSel(k.ss, sheet, sel).clearContent();
    const lagi = coba25ke29(w, k, j);
    periksa(`${j} ${sheet}!${sel} dikosongkan: perbesar berhasil`, lagi.selesai && lagi.hasil[0].status === 'diperbesar', JSON.stringify(lagi.hasil[0]).slice(0, 160));
  }
}
for (const j of ['SD', 'PG', 'TK']) {
  // rumus asing (bukan hanya teks) di wilayah baru juga menghentikan operasi; maksimal 5 sel disebut
  const w = dunia();
  const k = kelasBaru(w, j, 20, `UJI - ${j} wilayah baru rumus`);
  const sheet = j === 'SD' ? 'Tahfidz' : 'B. Indonesia';
  for (const x of ['A33', 'A34', 'A35', 'B33', 'B34', 'B35', 'C33']) sheetSel(k.ss, sheet, x).setFormula('=1+1');
  const potret = w.d.potret(k.ss);
  const dariAwal = w.d.log.length;
  const g = lempar(() => w.ctx.sesuaikanKapasitas(k.ss, j, 25, 29, {}));
  const disebut = (g || '').match(/[A-Za-z. ]+![A-Z]+\d+/g) || [];
  periksa(`${j} rumus asing di wilayah baru: galat, paling banyak 5 sel disebut (${disebut.length}), sisanya "dan N lainnya"`, /berisi data di luar tabel/.test(g || '') && disebut.length === 5 && /dan \d+ lainnya/.test(g || ''), g);
  periksa(`${j} rumus asing di wilayah baru: file persis sama, tanpa cadangan`, w.d.potret(k.ss) === potret && !adaMutasi(w.d, dariAwal));
}
for (const j of ['SD', 'PG']) {
  // di luar wilayah tidak menghalangi; sel yang sudah dikelola cetak biru lama boleh ditulis ulang
  const w = dunia();
  const k = kelasBaru(w, j, 20, `UJI - ${j} luar wilayah`);
  w.ctx.isiDataContoh(k.ss, j, { jumlahSiswa: 10 });
  const sheet = j === 'SD' ? 'Tahfidz' : 'B. Indonesia';
  const maksBaris = k.ss.getSheetByName(sheet).getMaxRows();
  const luar = `P${Math.min(40, maksBaris)}`;
  const milikBaru = cb(w, j, 29).rumus.some((e) => e.sheet === sheet && e.sel === luar);
  sheetSel(k.ss, sheet, luar).setValue('milik sekolah');
  sheetSel(k.ss, 'Rekap Kelas', 'Q40').setValue('milik sekolah');
  k.ss.getSheetByName('Rekap Kelas').getRange('J100').setFormula('=1+1');   // sel milik cetak biru lama: boleh ditimpa
  const h = coba25ke29(w, k, j);
  periksa(`${j} teks di luar wilayah (${sheet}!${luar}, Rekap Kelas!Q40) tidak menghalangi (sel itu bukan milik cetak biru: ${!milikBaru})`,
    !milikBaru && h.selesai && h.hasil[0].status === 'diperbesar' && w.d.sel(k.ss, sheet)[luar].v === 'milik sekolah' && w.d.sel(k.ss, 'Rekap Kelas').Q40.v === 'milik sekolah', JSON.stringify(h.hasil[0]).slice(0, 160));
  periksa(`${j} sel milik cetak biru lama yang menyimpang (Rekap Kelas!J100) ditulis ulang, bukan dianggap penghalang`, w.ctx.periksaRumusFile(k.ss, j, 29).menyimpang.length === 0);
}
for (const j of ['SD', 'PG', 'TK']) {
  // template baru (fileBaru) tetap lolos untuk SEMUA N = 15..40
  const w = dunia();
  const rusak = [];
  for (let N = 15; N <= 40; N++) {
    const k = kelasBaru(w, j, N - 5, `UJI - ${j} ${N}`);
    const c = cocokCetakBiru(w, k.ss, j, N);
    if (k.N !== N || c.salah.length || !w.ctx.periksaRumusFile(k.ss, j, N).bersih) rusak.push(`${N}:${c.salah.slice(0, 2).join('/')}`);
  }
  periksa(`${j} template baru lolos untuk N = 15..40 (26 file), rumus = cetak biru, audit bersih`, rusak.length === 0, rusak.join(' '));
}
for (const j of ['SD', 'PG', 'TK']) {
  // R2: peringatan Master lama (hanya peringatan, bukan galat)
  const w = dunia();
  const k = kelasBaru(w, j, 20, `UJI - ${j} peringatan`);
  periksa(`${j} N=25 (300 baris, muat di A2:P301): buatFileKelas tanpa peringatan`, k.hasil.peringatan.length === 0 && k.hasil.dibuat[0].peringatan.length === 0);
  const h = coba25ke29(w, k, j);
  const teks = 'Rekap Kelas berisi 348 baris; Master yang masih memakai IMPORTRANGE A2:P301 akan memotongnya.';
  periksa(`${j} perbesarKapasitas 25->29: peringatan Master lama ada, operasi tetap berhasil`, h.selesai && h.hasil[0].status === 'diperbesar' && h.hasil[0].peringatan.includes(teks) && h.peringatan.some((x) => x.includes(teks)), JSON.stringify(h.peringatan));
  const b = kelasBaru(w, j, 24, `UJI - ${j} peringatan baru`);
  periksa(`${j} buatFileKelas N=29: peringatan Master lama ada di hasil unit dan di ringkasan, file tetap dibuat`, b.N === 29 && b.hasil.dibuat[0].peringatan.includes(teks) && b.hasil.peringatan.some((x) => x.includes(teks)), JSON.stringify(b.hasil.peringatan));
  const c = kelasBaru(w, j, 35, `UJI - ${j} peringatan 40`);
  periksa(`${j} N=40: peringatan menyebut 480 baris`, c.N === 40 && c.hasil.dibuat[0].peringatan.some((x) => /^Rekap Kelas berisi 480 baris; /.test(x)));
  const n15 = kelasBaru(w, j, 10, `UJI - ${j} peringatan kecil`);
  periksa(`${j} N=15 dan N=25 dengan sesuaikanKapasitas langsung: peringatan kosong`, n15.hasil.dibuat[0].peringatan.length === 0 && w.ctx.sesuaikanKapasitas(n15.ss, j, 15, 25, {}).peringatan.length === 0);
}

/* ============================================================= G */
console.log('\n--- G. larangan rencana 2.4 / 4.2 ---');
{
  const semuaLog = semuaDunia.flatMap((d) => d.log);
  periksa(`sepanjang ${semuaLog.length} panggilan di ${semuaDunia.length} dunia uji: hideRows/insertCells/insertRows/deleteRows tidak pernah dipanggil`, !semuaLog.some((x) => /-DILARANG$/.test(x.op)));
  periksa('insertRowsAfter hanya memperpanjang ujung sheet', semuaLog.filter((x) => x.op === 'insertRowsAfter').every((x) => x.ujung === true));
  const perKolom = semuaLog.filter((x) => x.op === 'insertColumnsAfter' || x.op === 'deleteColumns');
  periksa(`insertColumnsAfter/deleteColumns hanya di tiga sheet mapel SD atau di ujung sheet`, perKolom.every((x) => ['B. Indonesia', 'Matematika', 'IPA'].includes(x.sheet) || x.op === 'insertColumnsAfter'));
  const proteksi = semuaLog.filter((x) => x.op === 'protect');
  periksa('pengaman sel (protect) belum dipakai di Fase 2 (itu Fase 5)', proteksi.length === 0);
}
{
  // satu lingkup global dengan sync.js / sync-pg.js, DENGAN layanan boneka
  for (const berkas of ['sync.js', 'sync-pg.js']) {
    const d = buatDunia();
    const c = { ...d.layanan, Logger: { log() {} }, UrlFetchApp: { fetch: () => { throw new Error('jaringan'); } } };
    c.SpreadsheetApp = { ...d.layanan.SpreadsheetApp, getUi: () => ({ alert() {}, ButtonSet: { OK: 'OK' }, createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }) }) };
    vm.createContext(c);
    let galat = null;
    try { vm.runInContext(readFileSync(new URL('../' + berkas, import.meta.url), 'utf8'), c); vm.runInContext(kode, c); } catch (e) { galat = e.message; }
    periksa(`${berkas} + pemasangan.js (bagian B) dalam satu lingkup global: tidak ada deklarasi ganda`, galat === null, galat || '');
    const hidup = galat === null && vm.runInContext("typeof sesuaikanKapasitas === 'function' && typeof bacaMasterRekap === 'function' && typeof buatFileKelas === 'function'", c);
    periksa(`  fungsi operator dan ${berkas} sama-sama hidup`, hidup === true);
  }
  const tanpaLayanan = {};
  vm.createContext(tanpaLayanan);
  periksa('memuat pemasangan.js tanpa layanan Google apa pun tidak menyentuh layanan saat dimuat', lempar(() => vm.runInContext(kode, tanpaLayanan)) === null);
  const tanpaKomentar = kode.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((b) => b.replace(/^\s*\/\/.*$/, '')).join('\n');
  periksa('operator tidak memanggil hideRows atau insertCells di kode', !/\.(hideRows|insertCells|insertRows|insertRowsBefore|deleteRows)\s*\(/.test(tanpaKomentar));
  periksa('operator memakai moveTo, insertColumnsAfter, flush, LockService, PropertiesService', /\.moveTo\(/.test(tanpaKomentar) && /\.insertColumnsAfter\(/.test(tanpaKomentar) && /\.flush\(\)/.test(tanpaKomentar) && /LockService/.test(tanpaKomentar) && /PropertiesService/.test(tanpaKomentar));
}

console.log(`\n${jumlah - gagal} OK dari ${jumlah} pemeriksaan` + (gagal ? ` — ${gagal} GAGAL` : ''));
if (gagal) process.exit(1);

/**
 * Pemeriksaan mesin aturan dan kalimat Catatan Materi (lib/catatan-materi.js).
 *
 *     node scripts/uji-catatan-materi.mjs
 *
 * Semua fixture SINTETIS -- tidak ada nama, NIS, atau nomor WA nyata.
 * Node murni, tanpa peramban, tanpa jaringan.
 */
import { createHash } from 'node:crypto';
import {
  alasanMateri,
  golongkanNilai,
  rapikanNamaMateri,
  siapkanBaris,
  susunCatatanSiswa,
  susunKerangka,
} from '../lib/catatan-materi.js';
import { mapelUntuk } from '../lib/statistik.js';

let gagal = 0;
function periksa(nama, syarat, keterangan = '') {
  if (!syarat) gagal += 1;
  console.log(`${syarat ? 'OK   ' : 'GAGAL'} ${nama}${keterangan ? ` — ${keterangan}` : ''}`);
}

const SD = mapelUntuk('SD');
const bI = (n, nilai, extra = {}) => ({
  mapel: 'b_indo', bulan: 'Juli', baris_sheet: 6 + n, tanggal: null,
  nama_materi: `Materi ${n}`, nilai, status: null, ...extra,
});
const izin = (n, extra = {}) => bI(n, null, { status: 'izin', ...extra });
const sakit = (n, extra = {}) => bI(n, null, { status: 'sakit', ...extra });
const kosong = (n, extra = {}) => bI(n, null, { status: 'kosong', ...extra });

const susun = (baris, o = {}) =>
  susunCatatanSiswa({ baris, mapel: SD, bulan: 'Juli', target: 90, pembaca: 'guru', namaPanggilan: 'Sinta', ...o });
const bIndo = (r) => r.perMapel.find((x) => x.kunci === 'rata_b_indo');

/* ----------------------------------------------------------- golongan */
console.log('\n--- batas golongan ---');
{
  const g = (n, t = 90) => golongkanNilai(n, t);
  periksa('59 sangat kurang', g(59) === 'sangat_kurang');
  periksa('60 cukup', g(60) === 'cukup');
  periksa('75 cukup', g(75) === 'cukup');
  periksa('76 baik', g(76) === 'baik');
  periksa('89 baik (target 90)', g(89) === 'baik');
  periksa('90 sangat baik (target 90)', g(90) === 'sangat_baik');
  periksa('74,5 dibulatkan 75 -> cukup', g(74.5) === 'cukup');
  periksa('75,5 dibulatkan 76 -> baik', g(75.5) === 'baik');
  periksa('89,5 dibulatkan 90 -> sangat baik', g(89.5) === 'sangat_baik');
  periksa('89,49 dibulatkan 89 -> baik', g(89.49) === 'baik');
  periksa('59,5 dibulatkan 60 -> cukup', g(59.5) === 'cukup');
  periksa('target 80: 79 baik, 80 sangat baik', g(79, 80) === 'baik' && g(80, 80) === 'sangat_baik');
  periksa('target 70: ambang 76, tak ada golongan baik', g(76, 70) === 'sangat_baik' && g(75, 70) === 'cukup');
  periksa('target kosong memakai 90', g(89, null) === 'baik' && g(90, undefined) === 'sangat_baik');
  periksa('nilai null/teks -> null', g(null) === null && g('abc') === null);
}

/* ------------------------------------------------- klaim "seluruh materi" */
console.log('\n--- klaim seluruh materi ---');
{
  const semua = [bI(1, 95), bI(2, 90), bI(3, 100)];
  const gr = bIndo(susun(semua));
  periksa('guru: klaim seluruh materi', gr.kalimat === 'B. Indonesia: seluruh materi (3 dari 3) sudah sangat baik.', gr.kalimat);
  const or = bIndo(susun(semua, { pembaca: 'ortu' }));
  periksa('ortu: klaim memahami seluruh materi (tanpa awalan)', or.kalimat === 'Sinta sudah memahami seluruh materi B. Indonesia bulan Juli.', or.kalimat);

  for (const [nama, tambah, alasan] of [
    ['izin', izin(4), 'izin'],
    ['sakit', sakit(4), 'sakit'],
    ['kosong', kosong(4), 'belum dinilai'],
  ]) {
    const g = bIndo(susun([...semua, tambah]));
    const o = bIndo(susun([...semua, tambah], { pembaca: 'ortu' }));
    periksa(`${nama} mencegah klaim "seluruh materi" (guru)`, !/seluruh materi \(/.test(g.kalimat) && /seluruh materi yang dinilai \(3 dari 4\)/.test(g.kalimat), g.kalimat);
    periksa(`${nama} menyebut alasannya (guru)`, g.kalimat.includes(alasan), g.kalimat);
    periksa(`${nama} mencegah "memahami seluruh materi" (ortu)`, !/memahami seluruh/.test(o.kalimat) && /seluruh materi yang dinilai \(3 dari 4\)/.test(o.kalimat), o.kalimat);
  }
  const k = bIndo(susun([...semua, izin(4), izin(5)]));
  periksa('contoh izin dua materi (guru)', k.kalimat === 'B. Indonesia: seluruh materi yang dinilai (3 dari 5) sudah sangat baik. Belum mengikuti 2 materi karena izin: Materi 4 dan Materi 5.', k.kalimat);
  const ko = bIndo(susun([...semua, izin(4), izin(5)], { pembaca: 'ortu' }));
  periksa('contoh izin dua materi (ortu)', ko.kalimat === 'B. Indonesia bulan Juli: Sinta sudah sangat baik pada seluruh materi yang dinilai (3 dari 5). Belum mengikuti penilaian karena izin: Materi 4 dan Materi 5; dapat dipelajari ulang di rumah.', ko.kalimat);
}

/* ------------------------------------------ izin/sakit bukan nilai */
console.log('\n--- izin dan sakit bukan nilai ---');
{
  const r = bIndo(susun([bI(1, 92), izin(2), sakit(3)]));
  periksa('hanya yang bernilai dihitung', r.dinilai === 1 && r.sangatBaik === 1);
  periksa('izin/sakit tidak pernah menjadi nol atau golongan lemah', r.kurang.length === 0 && r.dapatDitingkatkan.length === 0);
  periksa('izin dan sakit tercatat sebagai tidak ikut', r.tidakIkut.length === 2 && r.tidakIkut.map((t) => t.alasan).join() === 'izin,sakit');
  periksa('tanpa nilai sama sekali tetap tidak mengarang golongan', (() => {
    const s = bIndo(susun([izin(1), sakit(2)]));
    return s.dinilai === 0 && s.kurang.length === 0 && /karena izin/.test(s.kalimat) && /karena sakit/.test(s.kalimat);
  })());
}

/* ------------------------------------------------------ penyebutan nama */
console.log('\n--- nama: semua atau jumlah saja ---');
{
  const tiga = bIndo(susun([bI(1, 70), bI(2, 65), bI(3, 72), bI(4, 95)]));
  periksa('3 nama ditulis semua, urut nilai naik', tiga.kalimat.startsWith('B. Indonesia: perlu pendampingan pada Materi 2 (65, cukup), Materi 1 (70, cukup), dan Materi 3 (72, cukup).'), tiga.kalimat);
  periksa('3 nama: tanpa rincian', tiga.perluRincian === false);

  const empat = bIndo(susun([bI(1, 70), bI(2, 65), bI(3, 72), bI(4, 61), bI(5, 95), bI(6, 96)]));
  periksa('4 nama: hanya jumlah di kalimat', /perlu pendampingan pada 4 dari 6 materi/.test(empat.kalimat) && !/Materi 1/.test(empat.kalimat), empat.kalimat);
  periksa('4 nama: daftar lengkap di rincian', empat.perluRincian && empat.rincian[0].butir.length === 4 && empat.rincian[0].butir[0].startsWith('Materi 4 (61'), JSON.stringify(empat.rincian));
  periksa('tidak pernah sebagian (jumlah nama di kalimat 0 atau semua)', (() => {
    const sebut = (empat.kalimat.match(/Materi \d/g) || []).length;
    return sebut === 0;
  })());

  const baik4 = bIndo(susun([bI(1, 80), bI(2, 81), bI(3, 82), bI(4, 83)]));
  periksa('golongan baik >= 4 juga hanya jumlah + rincian', /dapat ditingkatkan pada 4 dari 4 materi/.test(baik4.kalimat) && baik4.perluRincian, baik4.kalimat);

  const campur = bIndo(susun([bI(1, 55), bI(2, 70)]));
  periksa('contoh sangat kurang + cukup (guru)', campur.kalimat === 'B. Indonesia: perlu pendampingan khusus pada Materi 1 (55, sangat kurang) dan pendampingan pada Materi 2 (70, cukup).', campur.kalimat);
}

/* --------------------------------------- contoh dari bagian 4.1 dokumen */
console.log('\n--- contoh kalimat bagian 4.1 ---');
{
  const enam = [bI(1, 95), bI(2, 92), bI(3, 70, { nama_materi: 'cara membuat buku' }), bI(4, 100), bI(5, 91), bI(6, 90)];
  const g = bIndo(susun(enam));
  periksa('guru: ada yang cukup', g.kalimat === 'B. Indonesia: perlu pendampingan pada Cara membuat buku (70, cukup). 5 dari 6 materi sangat baik.', g.kalimat);
  const o = bIndo(susun(enam, { pembaca: 'ortu' }));
  periksa('ortu: ada yang cukup', o.kalimat === 'B. Indonesia bulan Juli: Sinta sudah sangat baik pada 5 dari 6 materi. Perlu didampingi di rumah: Cara membuat buku (70).', o.kalimat);

  const mtk = (n, v, nama) => ({ mapel: 'mtk', bulan: 'Juli', baris_sheet: 6 + n, tanggal: null, nama_materi: nama, nilai: v, status: null });
  const gb = susun([mtk(1, 85, 'Desimal'), mtk(2, 88, 'Pecahan'), mtk(3, 95, 'Bilangan')]);
  const m = gb.perMapel.find((x) => x.kunci === 'rata_mtk');
  periksa('guru: hanya golongan baik', m.kalimat === 'Matematika: dapat ditingkatkan pada Desimal (85) dan Pecahan (88). 1 dari 3 materi sangat baik.', m.kalimat);
  const ob = susun([mtk(1, 85, 'Desimal'), mtk(2, 88, 'Pecahan')], { pembaca: 'ortu' }).perMapel[0];
  periksa('ortu: hanya golongan baik', ob.kalimat === 'Matematika bulan Juli: Masih bisa lebih tinggi: Desimal (85) dan Pecahan (88).', ob.kalimat);

  const sk = bIndo(susun([bI(1, 55, { nama_materi: 'Pecahan' }), bI(2, 95)]));
  periksa('guru: sangat kurang disebut', sk.kalimat.includes('perlu pendampingan khusus pada Pecahan (55, sangat kurang)'), sk.kalimat);
  const sko = bIndo(susun([bI(1, 55, { nama_materi: 'Pecahan' }), bI(2, 95)], { pembaca: 'ortu' }));
  periksa('ortu: sangat kurang dilembutkan', sko.kalimat === 'B. Indonesia bulan Juli: Sinta sudah sangat baik pada 1 dari 2 materi. Perlu pendampingan khusus: Pecahan (55).', sko.kalimat);
}

/* ------------------------------------------------- baris tanpa nama */
console.log('\n--- baris tanpa nama ---');
{
  const tgl = bIndo(susun([bI(1, 95), bI(2, 60, { nama_materi: null, tanggal: 14 })]));
  periksa('label tanggal; nilai rendah tetap disebut', tgl.kalimat.includes('penilaian tgl 14 Juli (60, cukup)'), tgl.kalimat);
  const urut = bIndo(susun([bI(1, 95), bI(2, 60, { nama_materi: '   ', tanggal: null })]));
  periksa('label urutan bila tanggal kosong', urut.kalimat.includes('penilaian ke-2 bulan Juli (60, cukup)'), urut.kalimat);
  periksa('nama tidak pernah dikarang', !/Materi 2/.test(urut.kalimat) && urut.tanpaNama === 1);
  periksa('sebagian tanpa nama tetap berstatus ok', urut.status === 'ok');
  const bersih = bIndo(susun([bI(1, 95), bI(2, 96, { nama_materi: null })]));
  periksa('baris tanpa nama bernilai tinggi tetap dihitung', bersih.dinilai === 2 && /\(2 dari 2\)/.test(bersih.kalimat), bersih.kalimat);

  const semua = [bI(1, 95, { nama_materi: null }), bI(2, 60, { nama_materi: '' })];
  const g = susun(semua);
  periksa('seluruh baris tanpa nama -> tanpa_nama, tanpa kalimat', bIndo(g).status === 'tanpa_nama' && bIndo(g).kalimat === null);
  periksa('guru diberi catatan "2 penilaian belum diberi nama materi"', bIndo(g).catatan.includes('2 penilaian belum diberi nama materi.'));
  const o = susun(semua, { pembaca: 'ortu' });
  periksa('ortu tidak melihat catatan itu sama sekali', o.adaData === false && o.perMapel.length === 0);
}

/* ------------------------------------------------------- data kosong */
console.log('\n--- tidak ada data ---');
{
  for (const [nama, v] of [['undefined', undefined], ['null', null], ['[]', []]]) {
    let r;
    let melempar = false;
    try { r = susun(v); } catch { melempar = true; }
    periksa(`baris ${nama}: adaData false, tidak melempar`, !melempar && r.adaData === false && r.perMapel.length === 0);
  }
  const lain = susun([bI(1, 95, { bulan: 'Agustus' })]);
  periksa('bulan lain tanpa data -> adaData false', lain.adaData === false);
  let melempar = false;
  try { susunCatatanSiswa(); susunCatatanSiswa({}); susunCatatanSiswa({ baris: [null, 5, 'x'], mapel: SD, bulan: 'Juli' }); } catch { melempar = true; }
  periksa('masukan rusak tidak melempar', !melempar);
}

/* ----------------------------------------------------- mapel PG / jenjang */
console.log('\n--- mapel poin dan jenjang tanpa mapel skor ---');
{
  const pg = susunCatatanSiswa({ baris: [bI(1, 95)], mapel: mapelUntuk('PG'), bulan: 'Juli', target: 90, pembaca: 'guru' });
  periksa('PG (mapel poin): tidak ada keluaran', pg.adaData === false && pg.perMapel.length === 0);
  const tanpa = susunCatatanSiswa({ baris: [bI(1, 95)], mapel: [], bulan: 'Juli', target: 90 });
  periksa('jenjang tanpa mapel: tidak ada keluaran', tanpa.adaData === false);
  const ipaSaja = susunCatatanSiswa({
    baris: [bI(1, 95), { ...bI(2, 70), mapel: 'ipa' }],
    mapel: SD.filter((m) => m.kunci === 'rata_ipa'), bulan: 'Juli', target: 90,
  });
  periksa('hanya mapel yang diminta yang muncul', ipaSaja.perMapel.length === 1 && ipaSaja.perMapel[0].kunci === 'rata_ipa');
}

/* ---------------------------------------------------- label per pembaca */
console.log('\n--- label "sangat kurang" ---');
{
  const kasus = [
    [bI(1, 40), bI(2, 95)],
    [bI(1, 40), bI(2, 50), bI(3, 30), bI(4, 20), bI(5, 95)],
    [bI(1, 40), izin(2), kosong(3)],
  ];
  const semuaOrtu = kasus.flatMap((k) => {
    const r = susun(k, { pembaca: 'ortu' });
    return r.perMapel.flatMap((p) => [p.kalimat, ...p.rincian.flatMap((x) => [x.judul, ...x.butir]), ...p.catatan]);
  });
  periksa('orang tua: "sangat kurang" tidak pernah muncul', semuaOrtu.length > 0 && semuaOrtu.every((t) => !/sangat kurang/i.test(t)));
  periksa('orang tua: tidak ada label golongan sama sekali', semuaOrtu.every((t) => !/, (cukup|baik|sangat kurang)\)/.test(t)));
  const guru = kasus.flatMap((k) => susun(k).perMapel.map((p) => p.kalimat));
  periksa('guru: "sangat kurang" muncul', guru.some((t) => /sangat kurang/.test(t)));
}

/* ------------------------------------------------------ rapikan nama */
console.log('\n--- merapikan nama materi ---');
{
  periksa('spasi ganda dan tepi dirapatkan, huruf awal kapital', rapikanNamaMateri('  cara   membuat  buku ') === 'Cara membuat buku');
  periksa('kosong/spasi -> null', rapikanNamaMateri('   ') === null && rapikanNamaMateri(null) === null);
  const masukan = [bI(1, 70, { nama_materi: '  bagian   buku ' })];
  const salinan = JSON.stringify(masukan);
  const r = bIndo(susun(masukan));
  periksa('tampil dirapikan', r.kalimat.includes('Bagian buku (70, cukup)'), r.kalimat);
  periksa('masukan tidak diubah', JSON.stringify(masukan) === salinan);
}

/* --------------------------------------------- status tak dihitung (guru) */
console.log('\n--- status tak dihitung ---');
{
  const r = bIndo(susun([bI(1, 95), bI(2, null, { status: 'tak_terbaca' }), bI(3, null, { status: 'di_luar_rentang' })]));
  periksa('tak_terbaca/di_luar_rentang tidak dihitung dan tidak mengubah klaim', r.dinilai === 1 && /\(1 dari 1\)/.test(r.kalimat), r.kalimat);
  periksa('guru diberi catatan keduanya', r.catatan.length === 2, r.catatan.join(' | '));
  const o = bIndo(susun([bI(1, 95), bI(2, null, { status: 'tak_terbaca' })], { pembaca: 'ortu' }));
  periksa('orang tua tidak diberi catatan', o.catatan.length === 0);
}

/* ------------------------------------------------------- alasanMateri */
console.log('\n--- alasanMateri (Perlu Pendampingan) ---');
{
  const mtk = (n, v, nama) => ({ mapel: 'mtk', bulan: 'Juli', baris_sheet: 6 + n, tanggal: null, nama_materi: nama, nilai: v, status: null });
  const a = alasanMateri([mtk(1, 88, 'Pecahan'), mtk(2, 85, 'Desimal'), mtk(3, 95, 'Bilangan')], 'rata_mtk', 'Juli', 90);
  periksa('maks 3 nama ditulis semua, urut nilai naik', a && a.teks === 'materi: Desimal, Pecahan', a && a.teks);
  const b = alasanMateri([mtk(1, 80, 'A'), mtk(2, 81, 'B'), mtk(3, 82, 'C'), mtk(4, 83, 'D')], { kunci: 'rata_mtk' }, 'Juli', 90);
  periksa('>= 4: hanya jumlah, tidak sebagian', b && b.teks === '4 materi belum sangat baik' && !/[A-D],/.test(b.teks), b && b.teks);
  periksa('tidak ada yang lemah -> null', alasanMateri([mtk(1, 95, 'A')], 'rata_mtk', 'Juli', 90) === null);
  periksa('izin tidak dianggap lemah', alasanMateri([{ ...mtk(1, null, 'A'), status: 'izin' }], 'rata_mtk', 'Juli', 90) === null);
  periksa('data kosong -> null tanpa melempar', alasanMateri(undefined, 'rata_mtk', 'Juli', 90) === null && alasanMateri([], 'rata_mtk', 'Juli', 90) === null);
  periksa('mapel lain tidak tercampur', alasanMateri([{ ...mtk(1, 50, 'A'), mapel: 'ipa' }], 'rata_mtk', 'Juli', 90) === null);
}

/* ============================================================ R1-R4 */
const rm = (mapel, n, nilai, nama, extra = {}) => ({
  mapel, bulan: 'Juli', baris_sheet: 6 + n, tanggal: null, nama_materi: nama, nilai, status: null, ...extra,
});
const mt = (n, nilai, nama = `Materi ${n}`, extra = {}) => rm('mtk', n, nilai, nama, extra);
const mtkOrtu = (baris) => susun(baris, { pembaca: 'ortu' }).perMapel.find((x) => x.kunci === 'rata_mtk');
const mtkGuru = (baris) => susun(baris).perMapel.find((x) => x.kunci === 'rata_mtk');
// Tepat n huruf, tanpa spasi di ujung (spasi tepi dibuang rapikanNamaMateri dan mengacaukan hitungan).
const huruf = (n) => `Materi ${'p'.repeat(n - 7)}`;

console.log('\n--- R1: label kembar diberi nomor ---');
{
  const tiga = mtkGuru([mt(1, 80, 'Penjumlahan rumpang'), mt(2, 80, 'Penjumlahan rumpang'), mt(3, 80, 'Penjumlahan rumpang')]);
  periksa('tiga nama sama: ke-1, ke-2, ke-3', tiga.kalimat === 'Matematika: dapat ditingkatkan pada Penjumlahan rumpang, ke-1 (80), Penjumlahan rumpang, ke-2 (80), dan Penjumlahan rumpang, ke-3 (80).', tiga.kalimat);
  const beda = mtkGuru([mt(1, 70, 'Penjumlahan rumpang tanpa menyimpan'), mt(2, 80, 'Penjumlahan rumpang tanpa menyimpan'), mt(3, 95, 'Unik')]);
  periksa('nama sama, golongan berbeda: nomor mengikuti urutan baris', beda.kalimat.includes('Penjumlahan rumpang tanpa menyimpan, ke-1 (70, cukup)') && beda.kalimat.includes('Penjumlahan rumpang tanpa menyimpan, ke-2 (80)'), beda.kalimat);
  periksa('label unik tidak diberi akhiran', !/Unik, ke-/.test(beda.kalimat));
  const huruf2 = mtkGuru([mt(1, 70, 'Pecahan Desimal'), mt(2, 70, '  pecahan desimal ')]);
  periksa('tanpa membedakan huruf besar-kecil', /Pecahan Desimal, ke-1 \(70, cukup\) dan Pecahan desimal, ke-2 \(70, cukup\)/.test(huruf2.kalimat), huruf2.kalimat);
  const tgl = mtkGuru([mt(1, 65, null, { tanggal: 5 }), mt(2, 66, null, { tanggal: 5 }), mt(3, 95, 'Bernama')]);
  periksa('dua baris tanpa nama bertanggal sama', tgl.kalimat.includes('penilaian tgl 5 Juli, ke-1 (65, cukup)') && tgl.kalimat.includes('penilaian tgl 5 Juli, ke-2 (66, cukup)'), tgl.kalimat);
  const al = alasanMateri([mt(1, 70, 'Pecahan'), mt(2, 80, 'Pecahan')], 'rata_mtk', 'Juli', 90);
  periksa('alasanMateri memakai penomoran yang sama', al && al.teks === 'materi: Pecahan, ke-1, Pecahan, ke-2', al && al.teks);
  const nomorBeda = mtkGuru([mt(1, 95, 'Pecahan'), mt(2, 70, 'Pecahan')]);
  periksa('nomor dihitung di antara semua baris label itu (bukan hanya yang disebut)', nomorBeda.kalimat.includes('Pecahan, ke-2 (70, cukup)'), nomorBeda.kalimat);
  const lain = mtkGuru([mt(1, 70, 'Pecahan'), { ...mt(2, 70, 'Pecahan'), bulan: 'Agustus' }]);
  periksa('label sama di bulan lain tidak dianggap kembar', lain.kalimat === 'Matematika: perlu pendampingan pada Pecahan (70, cukup).', lain.kalimat);
}

console.log('\n--- R2: nama panjang dan merapikan kurung ---');
{
  const n60 = huruf(60);
  const n61 = huruf(61);
  periksa('fixture panjang benar', n60.length === 60 && n61.length === 61);
  const a = mtkGuru([mt(1, 70, n60), mt(2, 95)]);
  periksa('nama tepat 60 huruf tetap disebut', a.kalimat.includes(n60) && !a.perluRincian, a.kalimat);
  const b = mtkGuru([mt(1, 70, n61), mt(2, 95)]);
  periksa('nama 61 huruf jatuh ke jumlah (guru)', !b.kalimat.includes(n61) && /perlu pendampingan pada 1 dari 2 materi/.test(b.kalimat), b.kalimat);
  periksa('nama 61 huruf masuk rincian lengkap (guru)', b.perluRincian && b.rincian[0].butir[0] === `${n61} (70, cukup)`, JSON.stringify(b.rincian));
  const c = mtkGuru([mt(1, 70, 'Pendek'), mt(2, 71, n61), mt(3, 72, 'Pendek lagi')]);
  periksa('satu nama panjang di antara tiga: tidak ada yang disebut sebagian', !/Pendek/.test(c.kalimat) && c.rincian[0].butir.length === 3, c.kalimat);
  const o = mtkOrtu([mt(1, 50, 'Pendek'), mt(2, 70, n61), mt(3, 95)]);
  periksa('ortu: nama panjang -> satu kalimat jumlah untuk seluruh golongan kurang', o.kalimat === 'Matematika bulan Juli: Sinta sudah sangat baik pada 1 dari 3 materi. Perlu didampingi di rumah pada 2 dari 3 materi, daftarnya di bawah.'.replace('Matematika bulan Juli: ', 'Matematika bulan Juli: '), o.kalimat);
  periksa('ortu: tidak dipecah per golongan', !/pendampingan khusus/.test(o.kalimat));
  const al = alasanMateri([mt(1, 80, n61), mt(2, 85, 'Pendek')], 'rata_mtk', 'Juli', 90);
  periksa('alasanMateri: nama panjang -> hanya jumlah', al && al.teks === '2 materi belum sangat baik' && al.nama.length === 2, al && al.teks);
  const al60 = alasanMateri([mt(1, 80, n60)], 'rata_mtk', 'Juli', 90);
  periksa('alasanMateri: 60 huruf tetap disebut', al60 && al60.teks === `materi: ${n60}`);
  const izinPanjang = mtkGuru([mt(1, 95), mt(2, null, n61, { status: 'izin' })]);
  periksa('daftar izin dengan nama panjang -> jumlah + rincian', /belum mengikuti 1 materi karena izin\./i.test(izinPanjang.kalimat) && izinPanjang.rincian.some((x) => x.butir.includes(n61)), izinPanjang.kalimat);
  periksa('rapikan: spasi dalam kurung', rapikanNamaMateri('Luas ( segitiga dan lingkaran )') === 'Luas (segitiga dan lingkaran)', rapikanNamaMateri('Luas ( segitiga dan lingkaran )'));
  const kurung = mtkGuru([mt(1, 70, 'luas  ( segitiga   dan lingkaran )'), mt(2, 95)]);
  periksa('kurung dirapikan di kalimat; panjang dihitung sesudah dirapikan', kurung.kalimat.includes('Luas (segitiga dan lingkaran) (70, cukup)'), kurung.kalimat);
}

console.log('\n--- R5: kurung buka tak berpasangan ditutup ---');
{
  periksa('satu kurung kurang ditutup', rapikanNamaMateri('Bangun ruang (balok, kubus') === 'Bangun ruang (balok, kubus)', rapikanNamaMateri('Bangun ruang (balok, kubus'));
  periksa('dua kurung kurang ditutup dua kali', rapikanNamaMateri('Luas (gabungan (persegi') === 'Luas (gabungan (persegi))');
  periksa('kurung seimbang tidak berubah', rapikanNamaMateri('Luas (persegi)') === 'Luas (persegi)');
  periksa('kurung tutup berlebih dibiarkan', rapikanNamaMateri('Luas persegi)') === 'Luas persegi)' && rapikanNamaMateri('A (b)) c)') === 'A (b)) c)');
  periksa('tanpa kurung tidak berubah', rapikanNamaMateri('Pecahan') === 'Pecahan');
  const kembar = mtkGuru([mt(1, 70, 'Bangun ruang (balok, kubus'), mt(2, 80, 'bangun ruang (balok, kubus')]);
  periksa('nama kembar berkurung tak seimbang: ditutup lalu dinomori', kembar.kalimat.includes('Bangun ruang (balok, kubus), ke-1 (70, cukup)') && kembar.kalimat.includes('Bangun ruang (balok, kubus), ke-2 (80)'), kembar.kalimat);
  const campur = mtkGuru([mt(1, 70, 'Bangun ruang (balok, kubus'), mt(2, 80, 'Bangun ruang (balok, kubus)')]);
  periksa('versi tak seimbang dan seimbang dianggap kembar', campur.kalimat.includes('kubus), ke-1 (70, cukup)') && campur.kalimat.includes('kubus), ke-2 (80)'), campur.kalimat);
  const al = alasanMateri([mt(1, 70, 'Bangun ruang (balok, kubus')], 'rata_mtk', 'Juli', 90);
  periksa('alasanMateri ikut menutup kurung', al && al.teks === 'materi: Bangun ruang (balok, kubus)', al && al.teks);
  const masukan = 'Bangun ruang (balok';
  rapikanNamaMateri(masukan);
  periksa('masukan tidak diubah', masukan === 'Bangun ruang (balok');
}

console.log('\n--- R3: "belum dinilai" tidak berdiri sendiri ---');
{
  const semuaKosong = [kosong(1), kosong(2), kosong(3)].map((r) => ({ ...r, mapel: 'mtk' }));
  for (const pembaca of ['guru', 'ortu']) {
    const r = susun(semuaKosong, { pembaca }).perMapel.find((x) => x.kunci === 'rata_mtk');
    periksa(`semua kosong: tanpa_nilai tanpa kalimat (${pembaca})`, pembaca === 'ortu' ? r === undefined : r.status === 'tanpa_nilai' && r.kalimat === null);
  }
  const takTerbaca = [kosong(1), bI(2, null, { status: 'tak_terbaca' })].map((r) => ({ ...r, mapel: 'mtk' }));
  for (const pembaca of ['guru', 'ortu']) {
    const r = susun(takTerbaca, { pembaca }).perMapel.find((x) => x.kunci === 'rata_mtk');
    periksa(`kosong + tak terbaca: tanpa kalimat (${pembaca})`, pembaca === 'ortu' ? r === undefined : r.status === 'tanpa_nilai' && r.kalimat === null);
  }
  const hanyaIzin = mtkOrtu([mt(1, null, 'Bab A', { status: 'izin' }), mt(2, null, 'Bab B', { status: 'izin' })]);
  periksa('hanya izin: tetap berkalimat', hanyaIzin && hanyaIzin.kalimat === 'Matematika bulan Juli: Belum mengikuti penilaian karena izin: Bab A dan Bab B; dapat dipelajari ulang di rumah.', hanyaIzin && hanyaIzin.kalimat);
  const satuNilai = [mt(1, 95), mt(2, null, 'Materi 2', { status: 'kosong' }), mt(3, null, 'Materi 3', { status: 'kosong' })];
  const g = mtkGuru(satuNilai);
  const o = mtkOrtu(satuNilai);
  periksa('satu nilai, sisanya kosong: berkalimat (guru)', g.status === 'ok' && g.kalimat.includes('2 materi belum dinilai'), g.kalimat);
  periksa('satu nilai, sisanya kosong: berkalimat (ortu)', o.status === 'ok' && o.kalimat === 'Matematika bulan Juli: Sinta sudah sangat baik pada seluruh materi yang dinilai (1 dari 3). 2 materi belum dinilai.', o.kalimat);
}

console.log('\n--- R4: kalimat orang tua versi ringkas (tabel 11.2, persis) ---');
{
  const K = (baris) => mtkOrtu(baris).kalimat;
  periksa('1. seluruh sangat baik, tanpa awalan', K([mt(1, 95), mt(2, 90)]) === 'Sinta sudah memahami seluruh materi Matematika bulan Juli.', K([mt(1, 95), mt(2, 90)]));
  periksa('2. seluruh yang dinilai sangat baik + izin', K([mt(1, 95), mt(2, 91), mt(3, null, 'Bab C', { status: 'izin' })]) === 'Matematika bulan Juli: Sinta sudah sangat baik pada seluruh materi yang dinilai (2 dari 3). Belum mengikuti penilaian karena izin: Bab C; dapat dipelajari ulang di rumah.');
  periksa('2b. seluruh yang dinilai sangat baik + kosong', K([mt(1, 95), mt(2, null, 'Bab C', { status: 'kosong' })]) === 'Matematika bulan Juli: Sinta sudah sangat baik pada seluruh materi yang dinilai (1 dari 2). 1 materi belum dinilai.');
  periksa('3. sebagian sangat baik', K([mt(1, 95), mt(2, 92), mt(3, 80, 'Bab C')]) === 'Matematika bulan Juli: Sinta sudah sangat baik pada 2 dari 3 materi. Masih bisa lebih tinggi: Bab C (80).');
  periksa('4. sangat kurang, <= 3 nama pendek', K([mt(1, 45, 'A'), mt(2, 50, 'B')]) === 'Matematika bulan Juli: Perlu pendampingan khusus: A (45) dan B (50).', K([mt(1, 45, 'A'), mt(2, 50, 'B')]));
  periksa('5. cukup, <= 3 nama pendek', K([mt(1, 70, 'A'), mt(2, 95, 'B')]) === 'Matematika bulan Juli: Sinta sudah sangat baik pada 1 dari 2 materi. Perlu didampingi di rumah: A (70).');
  periksa('4+5. sangat kurang dan cukup dipisah', K([mt(1, 45, 'A'), mt(2, 70, 'B')]) === 'Matematika bulan Juli: Perlu pendampingan khusus: A (45). Perlu didampingi di rumah: B (70).');
  const lima = [mt(1, 45, 'A'), mt(2, 50, 'B'), mt(3, 70, 'C'), mt(4, 71, 'D'), mt(5, 95, 'E')];
  const s6 = mtkOrtu(lima);
  periksa('6. golongan kurang > 3: kalimat jumlah', s6.kalimat === 'Matematika bulan Juli: Sinta sudah sangat baik pada 1 dari 5 materi. Perlu didampingi di rumah pada 4 dari 5 materi, daftarnya di bawah.', s6.kalimat);
  periksa('6. rincian terlihat true dan daftar lengkap', s6.rincian.length === 1 && s6.rincian[0].terlihat === true && s6.rincian[0].butir.join('|') === 'A (45)|B (50)|C (70)|D (71)', JSON.stringify(s6.rincian));
  periksa('7. golongan baik, <= 3 nama pendek', K([mt(1, 80, 'A'), mt(2, 88, 'B')]) === 'Matematika bulan Juli: Masih bisa lebih tinggi: A (80) dan B (88).');
  const baik4 = mtkOrtu([mt(1, 80, 'A'), mt(2, 81, 'B'), mt(3, 82, 'C'), mt(4, 83, 'D')]);
  periksa('8. golongan baik > 3: jumlah', baik4.kalimat === 'Matematika bulan Juli: Masih bisa lebih tinggi pada 4 materi.', baik4.kalimat);
  periksa('8. rincian terlihat false', baik4.rincian.length === 1 && baik4.rincian[0].terlihat === false && baik4.rincian[0].butir.length === 4);
  periksa('9. izin <= 3 nama pendek', K([mt(1, 95), mt(2, null, 'A', { status: 'izin' }), mt(3, null, 'B', { status: 'izin' })]) === 'Matematika bulan Juli: Sinta sudah sangat baik pada seluruh materi yang dinilai (1 dari 3). Belum mengikuti penilaian karena izin: A dan B; dapat dipelajari ulang di rumah.');
  periksa('9b. sakit memakai kata "sakit"', K([mt(1, 95), mt(2, null, 'A', { status: 'sakit' })]).endsWith('Belum mengikuti penilaian karena sakit: A; dapat dipelajari ulang di rumah.'));
  const izin4 = mtkOrtu([mt(1, 95), ...[2, 3, 4, 5].map((n) => mt(n, null, `Bab ${n}`, { status: 'izin' }))]);
  periksa('10. izin > 3: jumlah', izin4.kalimat === 'Matematika bulan Juli: Sinta sudah sangat baik pada seluruh materi yang dinilai (1 dari 5). Belum mengikuti penilaian 4 materi karena izin; dapat dipelajari ulang di rumah.', izin4.kalimat);
  periksa('10. rincian izin terlihat true', izin4.rincian.length === 1 && izin4.rincian[0].terlihat === true && izin4.rincian[0].butir.length === 4);
  periksa('11. kosong sebagai pelengkap', K([mt(1, 70, 'A'), mt(2, null, 'B', { status: 'kosong' })]) === 'Matematika bulan Juli: Perlu didampingi di rumah: A (70). 1 materi belum dinilai.');
  const izinSaja = mtkOrtu([mt(1, null, 'A', { status: 'izin' }), mt(2, null, 'B', { status: 'sakit' })]);
  periksa('izin dan sakit masing-masing satu kalimat', izinSaja.kalimat === 'Matematika bulan Juli: Belum mengikuti penilaian karena izin: A; dapat dipelajari ulang di rumah. Belum mengikuti penilaian karena sakit: B; dapat dipelajari ulang di rumah.', izinSaja.kalimat);
}

console.log('\n--- R4: sifat umum kalimat orang tua ---');
{
  const kasus = [
    [mt(1, 95), mt(2, 90)],
    [mt(1, 95), mt(2, 91), mt(3, null, 'Bab C', { status: 'izin' })],
    [mt(1, 95), mt(2, 92), mt(3, 80, 'Bab C')],
    [mt(1, 45, 'A'), mt(2, 50, 'B'), mt(3, 70, 'C'), mt(4, 71, 'D'), mt(5, 95, 'E')],
    [mt(1, 30, 'A'), mt(2, null, 'B', { status: 'sakit' }), mt(3, null, 'C', { status: 'kosong' })],
    [mt(1, 65, null, { tanggal: 12 }), mt(2, 95, 'Pecahan'), mt(3, 80, null)],
    [mt(1, 80, 'A'), mt(2, 81, 'B'), mt(3, 82, 'C'), mt(4, 83, 'D')],
  ];
  const hasil = kasus.map((k) => mtkOrtu(k));
  const teks = hasil.map((h) => [h.kalimat, ...h.rincian.flatMap((x) => x.butir)].join(' | '));
  periksa('bulan paling banyak sekali per mapel (kalimat dan rincian)', teks.every((t) => (t.match(/Juli/g) || []).length <= 1), teks.map((t) => (t.match(/Juli/g) || []).length).join(','));
  periksa('mapel disebut paling banyak sekali', hasil.every((h) => (h.kalimat.match(/Matematika/g) || []).length <= 1));
  periksa('nama anak tidak diulang (paling banyak sekali)', hasil.every((h) => (h.kalimat.match(/Sinta/g) || []).length <= 1));
  periksa('"sangat kurang" tak pernah muncul', teks.every((t) => !/sangat kurang/i.test(t)));
  periksa('label golongan dalam kurung tak pernah muncul', teks.every((t) => !/\(\d+, [a-z ]+\)/.test(t)));
  periksa('baris tanpa nama: label tanpa bulan di versi orang tua', hasil[5].kalimat.includes('penilaian tgl 12 (65)') && hasil[5].kalimat.includes('penilaian ke-3 (80)'), hasil[5].kalimat);
  periksa('kalimat orang tua lebih ringkas dari 300 huruf pada kasus padat', hasil.every((h) => h.kalimat.length < 300), hasil.map((h) => h.kalimat.length).join(','));

  // terlihat
  const tl = (baris, pembaca) => susun(baris, { pembaca }).perMapel.find((x) => x.kunci === 'rata_mtk').rincian;
  const semua = [mt(1, 45, 'A'), mt(2, 50, 'B'), mt(3, 70, 'C'), mt(4, 71, 'D'), mt(5, 80, 'E'), mt(6, 81, 'F'), mt(7, 82, 'G'), mt(8, 83, 'H'),
    ...[9, 10, 11, 12].map((n) => mt(n, null, `Bab ${n}`, { status: 'izin' }))];
  const ortuR = tl(semua, 'ortu');
  const guruR = tl(semua, 'guru');
  periksa('ortu: perlu didampingi dan izin terlihat true; masih bisa lebih tinggi false',
    ortuR.length === 3 && ortuR.every((x) => x.terlihat === (/didampingi|Belum mengikuti/.test(x.judul))),
    JSON.stringify(ortuR.map((x) => [x.judul, x.terlihat])));
  periksa('guru: semua terlihat false', guruR.length === 3 && guruR.every((x) => x.terlihat === false), JSON.stringify(guruR.map((x) => [x.judul, x.terlihat])));
}

console.log('\n--- kalimat guru tidak berubah selain R1-R3 ---');
{
  periksa('bidang label berisi "Matematika" (bukan "MTK")', mtkGuru([mt(1, 70, 'A')]).label === 'Matematika' && mtkOrtu([mt(1, 70, 'A')]).label === 'Matematika');
  periksa('kalimat orang tua memakai "Matematika", bukan "MTK"', !/MTK/.test(mtkOrtu([mt(1, 70, 'A')]).kalimat));
  periksa('guru memakai label lengkap "Matematika", bukan "MTK"', mtkGuru([mt(1, 70, 'A')]).kalimat === 'Matematika: perlu pendampingan pada A (70, cukup).');
  periksa('guru: label penuh B. Indonesia', bIndo(susun([bI(1, 70, { nama_materi: 'A' })])).kalimat === 'B. Indonesia: perlu pendampingan pada A (70, cukup).');
  periksa('guru: baris tanpa nama tetap memuat bulan', mtkGuru([mt(1, 65, null, { tanggal: 12 }), mt(2, 95, 'Bernama')]).kalimat === 'Matematika: perlu pendampingan pada penilaian tgl 12 Juli (65, cukup). 1 dari 2 materi sangat baik.');
}


/* ====================================================================
   FASE 6 / F6-1: kerangka kelas (cacat C1, docs/RENCANA_CATATAN_MATERI.md 17.1)
   ====================================================================
   Sebelum F6-1, label "…, ke-N" dan "penilaian ke-N" dihitung dari baris
   milik SATU siswa. Sel kosong hanya disimpan pada baris yang mayoritas
   terisi (4.3 langkah 4), jadi siswa yang tidak ikut penilaian susulan tidak
   punya baris itu dan nomornya bergeser: penilaian yang sama berlabel lain
   di kartu dua siswa. `kerangkaOracle` di bawah SENGAJA ditulis ulang di
   uji ini (bukan memanggil lib) supaya menjadi pembanding yang bebas dari
   kode yang diuji. */
const kerangkaOracle = (baris, mapel, bulan) => {
  const peta = new Map();
  for (const b of baris) {
    if (b.mapel !== mapel || String(b.bulan).trim().toLowerCase() !== bulan.toLowerCase()) continue;
    const e = peta.get(b.baris_sheet) || { mapel, bulan, baris_sheet: b.baris_sheet, nama_materi: null, tanggal: null };
    if (e.nama_materi === null && b.nama_materi) e.nama_materi = b.nama_materi;
    if (e.tanggal === null && b.tanggal) e.tanggal = b.tanggal;
    peta.set(b.baris_sheet, e);
  }
  return [...peta.values()].sort((a, b) => a.baris_sheet - b.baris_sheet);
};

/** Label tiap penilaian milik satu siswa (baris_sheet -> label), dibaca dari alasanMateri. */
const labelSiswa = (barisKelas, nis, kerangka) => {
  const milik = barisKelas.filter((b) => b.nis === nis).sort((a, b) => a.baris_sheet - b.baris_sheet);
  const nama = alasanMateri(milik, 'rata_mtk', 'Juli', 90, kerangka).nama;
  return new Map(milik.map((b, i) => [b.baris_sheet, nama[i]]));
};

console.log('\n--- F6-1 C1: satu penilaian, satu label, siswa mana pun ---');
{
  const m = (nis, bs, nama, extra = {}) => ({
    nis, mapel: 'mtk', bulan: 'Juli', baris_sheet: bs, tanggal: null, nama_materi: nama, nilai: 70, status: null, ...extra,
  });
  const nisAll = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `S${i}`);
  const kelas = [];
  for (const n of nisAll) { kelas.push(m(n, 10, 'Pecahan')); kelas.push(m(n, 31, null)); }
  for (const n of nisAll.slice(0, 3)) kelas.push(m(n, 20, 'Pecahan'));   // susulan: 3 siswa
  for (const n of nisAll.slice(0, 2)) kelas.push(m(n, 30, null));        // tanpa nama: 2 siswa
  const kerangka = kerangkaOracle(kelas, 'mtk', 'Juli');
  const harapan = new Map([
    [10, 'Pecahan, ke-1'], [20, 'Pecahan, ke-2'],
    [30, 'penilaian ke-3 bulan Juli'], [31, 'penilaian ke-4 bulan Juli'],
  ]);

  periksa('kerangka oracle: empat penilaian unik menurut baris_sheet', kerangka.map((k) => k.baris_sheet).join() === '10,20,30,31');
  const salah = [];
  for (const n of nisAll) {
    for (const [bs, label] of labelSiswa(kelas, n, kerangka)) {
      if (label !== harapan.get(bs)) salah.push(`${n}/${bs}: "${label}" != "${harapan.get(bs)}"`);
    }
  }
  periksa('guru: semua siswa melabeli tiap baris_sheet sama dengan label kelas', salah.length === 0, salah.slice(0, 4).join(' | '));

  // Siswa ke-8 (hanya baris 10 dan 31) adalah kasus yang dibuktikan 17.1.
  const s8 = labelSiswa(kelas, 'S8', kerangka);
  periksa('siswa ke-8: baris 10 = "Pecahan, ke-1" (bukan "Pecahan")', s8.get(10) === 'Pecahan, ke-1', String(s8.get(10)));
  periksa('siswa ke-8: baris 31 = "penilaian ke-4 bulan Juli" (bukan "ke-2")', s8.get(31) === 'penilaian ke-4 bulan Juli', String(s8.get(31)));

  // Versi orang tua: bulan tidak ikut label, penomoran sama.
  const ortu8 = susunCatatanSiswa({
    baris: kelas.filter((b) => b.nis === 'S8'), mapel: SD, bulan: 'Juli', target: 90, pembaca: 'ortu', namaPanggilan: 'Sinta', kerangka,
  }).perMapel[0];
  const teksOrtu = [ortu8.kalimat, ...ortu8.rincian.flatMap((r) => r.butir)].join(' | ');
  periksa('orang tua siswa ke-8: label bernomor dari kerangka kelas', /Pecahan, ke-1/.test(teksOrtu) && /penilaian ke-4/.test(teksOrtu) && !/Juli \(/.test(teksOrtu), teksOrtu);
}


console.log('\n--- F6-1: tanpa kerangka, keluaran lama byte demi byte (golden) ---');
{
  /* 80 kasus acak ber-seed. Sidik jari (sha256, 16 heks pertama) keluaran
     susunCatatanSiswa (guru dan orang tua) dan alasanMateri untuk tiga mapel
     dan dua bulan DIHITUNG PADA KODE SEBELUM F6-1 (main 1b450f3) lalu
     ditempel di sini. Fase 6 menyentuh lib/catatan-materi.js dengan izin
     khusus; tanpa kerangka, tidak boleh ada satu byte pun yang berubah. */
  const GOLDEN = ["13a7f6a1a16b94f2","82ec74c9e670d0d2","97d61ccd6e9d8928","9e8b0aba286e6133","e264e359749ce91f","bba93033e4bb6cdd","ef243d5efde3d302","2d24631a9c8f0042","7075470509ba9da8","331e146a8441b083","94af9e6a45331bac","b4ff1e182acaab10","692a7046bdc4c58f","a2093859cf3ff817","7eea2d5c9dff82a8","6f825389eb5aa670","f194a938d33718a7","ede1f8a58306ca3f","ae50303e544047ee","1b88619f4eb9ed46","5168b5a98074516e","fe691d562e024066","c96b475ae7741169","ead7602cee06b2bf","2d5cc901e59abda8","2753448a7f383be5","df8337a13208b16f","c88494b68ef9a024","2a7bd578131baaf4","634caa05e95b91ad","051159beac6441ec","61aee643104d3b25","17bb10dae7ed94a4","5562226d17620763","43aa077549a4ab7f","2bfde71455319a3d","7e6102c6c8545399","bb3bce3f2508a660","7cad33aa95067cf5","fa9cfe48f6c2b4e7","c4112691e49a2f22","748700d0f477f323","1a85837eb8281bc8","2e67ab0c67968e63","2a009ce600a2b886","7e2d55ad78150a33","006042f97dbb50ae","d7ecc82aa5e4b624","108626c54245caa0","5f82cfd6a57af86d","d88b8ad29848984c","0d1e1afdb92ed540","92a39152bd25429c","8feb9d1e2a1e410f","7266af3f2c9a60d4","c35d1f0a055ee3d4","9e95431376058ed5","078db0360d6b920c","5d0fd9b0c130a52f","d36e335d844cb399","f71f473a5d940207","de1820b9332f08ae","57c4bcb1859d0047","6e5f9d049ebcdd50","28703e925762d448","2199e4a02abf8d39","10901597473135cc","6e224cc7581c642d","515cf7cbc5f20b45","92e72ed0529be79f","42d169dab36d2153","333bdf5f07d3c470","835bdd129cb5ca17","01bb040ceb2255bd","e46cdbf232f0ff12","e706449dfb7f0f68","d0cfbc207f1380fb","f3b99bfafa61c6fc","504550fbb4218f9c","d67b09ed5bdf2437"];
  const kasus = (i) => {
    let s = (i * 2654435761 + 12345) >>> 0;
    const acak = (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % n; };
    const NAMA = [null, 'Pecahan', 'pecahan ', 'Desimal', '  Bangun   ruang ( datar )', 'Waktu', 'Membaca nyaring', 'Satuan panjang dan satuan berat yang dipakai sehari-hari di rumah dan sekolah'];
    const NILAI = [null, 40, 55, 59, 60, 75, 76, 88, 89, 90, 100, 105, 'abc'];
    const STATUS = ['izin', 'sakit', 'kosong'];
    const n = 3 + acak(8);
    let bs = 7;
    const baris = [];
    for (let k = 0; k < n; k++) {
      bs += 1 + acak(3);
      const nilai = NILAI[acak(NILAI.length)];
      baris.push({
        mapel: ['b_indo', 'mtk', 'ipa'][acak(3)], bulan: ['Juli', 'Agustus'][acak(2)], baris_sheet: bs,
        tanggal: [null, null, 5, 12, 45][acak(5)], nama_materi: NAMA[acak(NAMA.length)],
        nilai, status: nilai === null ? STATUS[acak(3)] : null,
      });
    }
    return baris;
  };
  const sidik = (baris, ...kerangka) => {
    const keluar = [];
    for (const bulan of ['Juli', 'Agustus']) {
      for (const pembaca of ['guru', 'ortu']) keluar.push(susunCatatanSiswa({ baris, mapel: SD, bulan, target: 90, pembaca, namaPanggilan: 'Sinta', ...(kerangka.length ? { kerangka: kerangka[0] } : {}) }));
      for (const k of ['rata_b_indo', 'rata_mtk', 'rata_ipa']) keluar.push(alasanMateri(baris, k, bulan, 90, ...kerangka));
    }
    return createHash('sha256').update(JSON.stringify(keluar)).digest('hex').slice(0, 16);
  };
  const cocok = [], beda = { nulos: [], kosong: [], bukanLarik: [], sendiri: [] };
  for (let i = 0; i < GOLDEN.length; i++) {
    const baris = kasus(i);
    if (sidik(baris) !== GOLDEN[i]) cocok.push(i);
    if (sidik(baris, null) !== GOLDEN[i]) beda.nulos.push(i);
    if (sidik(baris, []) !== GOLDEN[i]) beda.kosong.push(i);
    if (sidik(baris, 'rusak') !== GOLDEN[i]) beda.bukanLarik.push(i);
    if (sidik(baris, 42) !== GOLDEN[i]) beda.bukanLarik.push(i);
    // Kerangka yang persis sama dengan baris siswa itu sendiri = tanpa kerangka.
    if (sidik(baris, baris.map(({ nilai, status, nis, ...k }) => k)) !== GOLDEN[i]) beda.sendiri.push(i);
  }
  periksa('golden: 80 kasus tanpa kerangka sama persis dengan keluaran sebelum F6-1', GOLDEN.length === 80 && cocok.length === 0, `beda: ${cocok.slice(0, 8).join(',')}`);
  periksa('golden: kerangka null = keluaran lama', beda.nulos.length === 0, beda.nulos.slice(0, 8).join(','));
  periksa('golden: kerangka [] = keluaran lama', beda.kosong.length === 0, beda.kosong.slice(0, 8).join(','));
  periksa('golden: kerangka bukan larik ("rusak", 42) = keluaran lama', beda.bukanLarik.length === 0, beda.bukanLarik.slice(0, 8).join(','));
  periksa('golden: kerangka yang sama dengan baris siswa itu sendiri = keluaran lama', beda.sendiri.length === 0, beda.sendiri.slice(0, 8).join(','));
}

console.log('\n--- F6-1: susunKerangka dan pemakaian kerangka ---');
{
  const r = (bs, nama, extra = {}) => ({ mapel: 'mtk', bulan: 'Juli', baris_sheet: bs, tanggal: null, nama_materi: nama, ...extra });

  // susunKerangka murni dan tahan masukan buruk.
  periksa('susunKerangka: null / undefined / objek / teks / angka -> []',
    [null, undefined, {}, 'x', 7].every((v) => Array.isArray(susunKerangka(v)) && susunKerangka(v).length === 0));
  periksa('susunKerangka: butir null / bukan objek / tanpa mapel / tanpa baris sah / tanpa bulan dilewati tanpa melempar',
    susunKerangka([null, 5, 'x', r(7, 'A', { mapel: undefined }), r('abc', 'B'), r(0, 'C'), r(7.5, 'D'), r(8, 'E', { bulan: undefined }), r(9, 'F')]).map((e) => e.baris_sheet).join() === '9');
  const masuk = [r(8, 'Desimal', { nis: 'X', nilai: 90, status: null, catatan: 'rahasia' }), r(7, 'Pecahan', { nis: 'Y', nilai: 10 })];
  const salinan = JSON.stringify(masuk);
  const k = susunKerangka(masuk);
  periksa('susunKerangka: tidak mengubah masukan', JSON.stringify(masuk) === salinan);
  periksa('susunKerangka: urut baris_sheet naik, hanya lima kunci (tanpa nis/nilai/status/catatan)',
    k.map((e) => e.baris_sheet).join() === '7,8' && k.every((e) => Object.keys(e).sort().join() === 'bulan,baris_sheet,mapel,nama_materi,tanggal'.split(',').sort().join()),
    JSON.stringify(k));
  const urutAcak = susunKerangka([r(30, 'c'), r(7, 'a'), r(20, 'b'), r(7, 'a')]);
  periksa('susunKerangka: masukan acak / menurun tetap naik menurut baris_sheet dan unik', urutAcak.map((e) => e.baris_sheet).join() === '7,20,30');
  const nama = susunKerangka([r(7, null), r(7, '   '), r(7, 'Pecahan', { tanggal: 12 }), r(7, 'Desimal', { tanggal: 3 })]);
  periksa('susunKerangka: nama pertama yang tidak kosong menang, tanggal sah pertama menang', nama.length === 1 && nama[0].nama_materi === 'Pecahan' && nama[0].tanggal === 12, JSON.stringify(nama));
  const tgl = susunKerangka([r(7, 'A', { tanggal: 45 }), r(7, 'A', { tanggal: 0 }), r(7, 'A', { tanggal: 9 })]);
  periksa('susunKerangka: tanggal tak sah (45, 0) dilewati', tgl[0].tanggal === 9, String(tgl[0].tanggal));
  const bulanBeda = susunKerangka([r(7, 'A', { bulan: 'Juli' }), r(7, 'A', { bulan: ' juli ' }), r(7, 'A', { bulan: 'Agustus' })]);
  periksa('susunKerangka: bulan dibakukan (huruf besar/kecil, spasi) -> satu butir; bulan lain terpisah',
    bulanBeda.length === 2, bulanBeda.map((e) => e.bulan).join());

  // Kerangka mengalahkan baris siswa: nama konflik -> nama pertama kerangka.
  const siswa = [r(7, 'Pecahan', { nis: 'A', nilai: 55, status: null }), r(8, 'Desimal', { nis: 'A', nilai: 50, status: null })];
  const kerangkaKonflik = [r(7, 'Pecahan'), r(7, 'Bilangan'), r(8, 'Desimal'), r(9, 'Waktu')];
  const a = alasanMateri(siswa, 'rata_mtk', 'Juli', 90, kerangkaKonflik);
  periksa('kerangka dengan dua nama untuk baris_sheet sama: nama pertama dipakai', a.nama.join() === 'Desimal,Pecahan', a.nama.join());

  // Baris siswa yang tidak ada di kerangka: tidak melempar, tetap bernomor sendiri.
  let melempar = null; let hasilLuar = null;
  try {
    hasilLuar = alasanMateri([...siswa, r(99, 'Pecahan', { nis: 'A', nilai: 45, status: null })], 'rata_mtk', 'Juli', 90, [r(7, 'Pecahan'), r(8, 'Desimal')]);
  } catch (e) { melempar = e; }
  periksa('baris siswa yang tidak ada di kerangka: tidak melempar', melempar === null, String(melempar));
  periksa('...dan barisnya tetap muncul, bernama, tanpa undefined/NaN (nama kembar bernomor; urutan daftar = dari nilai terendah)',
    hasilLuar && hasilLuar.nama.join('|') === 'Pecahan, ke-2|Desimal|Pecahan, ke-1', hasilLuar?.nama.join('|'));

  // Sel siswa bernama LAIN daripada kerangka untuk baris_sheet yang sama: nama miliknya tidak ditimpa.
  const bentrok = alasanMateri([r(7, 'Pecahan', { nis: 'A', nilai: 50, status: null })], 'rata_mtk', 'Juli', 90, [r(7, 'Bilangan'), r(8, 'Pecahan')]);
  periksa('sel siswa bernama lain daripada kerangka: nama miliknya dipakai, bukan nama kerangka',
    bentrok.nama.length === 1 && /^Pecahan/.test(bentrok.nama[0]) && !/Bilangan/.test(bentrok.nama[0]), bentrok.nama.join('|'));
  periksa('sel siswa tanpa nama, kerangka bernama: nama kerangka mengisi',
    alasanMateri([r(7, null, { nis: 'A', nilai: 50, status: null })], 'rata_mtk', 'Juli', 90, [r(7, 'Bilangan')]).nama.join() === 'Bilangan');

  // Kerangka mapel/bulan lain diabaikan.
  const lain = [r(7, 'Lain Mapel', { mapel: 'ipa' }), r(7, 'Lain Bulan', { bulan: 'Agustus' }), r(20, 'Susulan Lain', { mapel: 'ipa' })];
  const tanpa = alasanMateri(siswa, 'rata_mtk', 'Juli', 90);
  const dgnLain = alasanMateri(siswa, 'rata_mtk', 'Juli', 90, lain);
  periksa('kerangka hanya berisi mapel/bulan lain: keluaran = tanpa kerangka', JSON.stringify(tanpa) === JSON.stringify(dgnLain));

  // Kerangka yang membawa nis/nilai/status: tidak dipakai sebagai nilai.
  const kotor = [r(7, 'Pecahan', { nis: 'B', nilai: 5, status: null }), r(8, 'Desimal', { nis: 'B', nilai: 1, status: 'izin' })];
  periksa('kerangka yang membawa nilai/status/nis: nilai siswa tidak tertimpa',
    JSON.stringify(alasanMateri(siswa, 'rata_mtk', 'Juli', 90, kotor)) === JSON.stringify(alasanMateri(siswa, 'rata_mtk', 'Juli', 90, kerangkaKonflik.slice(0, 1).concat(r(8, 'Desimal')))));

  // siapkanBaris langsung.
  const sb = siapkanBaris(siswa, 'mtk', 'Juli', 'guru', kerangkaKonflik);
  periksa('siapkanBaris dengan kerangka: tiap baris siswa berlabel dari kerangka (urutan menurut baris_sheet)',
    sb.length === 2 && sb.every((x) => typeof x.label === 'string' && x.label.length > 0), sb.map((x) => x.label).join());
  periksa('siapkanBaris tanpa kerangka = pemanggilan dengan kerangka null / []',
    JSON.stringify(siapkanBaris(siswa, 'mtk', 'Juli', 'guru')) === JSON.stringify(siapkanBaris(siswa, 'mtk', 'Juli', 'guru', null)) &&
    JSON.stringify(siapkanBaris(siswa, 'mtk', 'Juli', 'guru')) === JSON.stringify(siapkanBaris(siswa, 'mtk', 'Juli', 'guru', [])));

  // Urutan kerangka tidak boleh memengaruhi label (menurun, acak).
  const kelasAcak = [r(30, 'Waktu'), r(10, 'Pecahan'), r(20, 'Pecahan'), r(31, null)];
  const naik = [...kelasAcak].sort((x, y) => x.baris_sheet - y.baris_sheet);
  const turun = [...naik].reverse();
  const sis = [r(10, 'Pecahan', { nis: 'A', nilai: 50, status: null }), r(31, null, { nis: 'A', nilai: 60, status: null })];
  const jNaik = JSON.stringify(alasanMateri(sis, 'rata_mtk', 'Juli', 90, naik));
  periksa('urutan kerangka menurun / acak menghasilkan label sama dengan urutan naik',
    jNaik === JSON.stringify(alasanMateri(sis, 'rata_mtk', 'Juli', 90, turun)) && jNaik === JSON.stringify(alasanMateri(sis, 'rata_mtk', 'Juli', 90, kelasAcak)));
  periksa('...dan baris 10 = "Pecahan, ke-1", baris 31 = "penilaian ke-4 bulan Juli"',
    alasanMateri(sis, 'rata_mtk', 'Juli', 90, naik).nama.join('|') === 'Pecahan, ke-1|penilaian ke-4 bulan Juli',
    alasanMateri(sis, 'rata_mtk', 'Juli', 90, naik).nama.join('|'));

  // Kerangka lintas bulan: bulan lain tidak boleh ikut menomori.
  const lintas = [r(10, 'Pecahan'), r(20, 'Pecahan', { bulan: 'Agustus' }), r(25, 'Pecahan', { bulan: 'Agustus' })];
  periksa('kerangka lintas bulan: penilaian bulan lain tidak ikut menomori (Juli tetap "Pecahan")',
    alasanMateri([r(10, 'Pecahan', { nis: 'A', nilai: 50, status: null })], 'rata_mtk', 'Juli', 90, lintas).nama.join() === 'Pecahan');
}

console.log(gagal ? `\n${gagal} pemeriksaan GAGAL.` : '\nSeluruh pemeriksaan lolos.');
process.exit(gagal ? 1 : 0);

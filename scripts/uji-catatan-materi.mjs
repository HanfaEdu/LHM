/**
 * Pemeriksaan mesin aturan dan kalimat Catatan Materi (lib/catatan-materi.js).
 *
 *     node scripts/uji-catatan-materi.mjs
 *
 * Semua fixture SINTETIS -- tidak ada nama, NIS, atau nomor WA nyata.
 * Node murni, tanpa peramban, tanpa jaringan.
 */
import {
  alasanMateri,
  golongkanNilai,
  rapikanNamaMateri,
  susunCatatanSiswa,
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


console.log(gagal ? `\n${gagal} pemeriksaan GAGAL.` : '\nSeluruh pemeriksaan lolos.');
process.exit(gagal ? 1 : 0);

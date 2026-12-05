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
  periksa('ortu: klaim memahami seluruh materi', or.kalimat === 'Sinta sudah memahami seluruh materi B. Indonesia bulan Juli.', or.kalimat);

  for (const [nama, tambah, alasan] of [
    ['izin', izin(4), 'izin'],
    ['sakit', sakit(4), 'sakit'],
    ['kosong', kosong(4), 'belum dinilai'],
  ]) {
    const g = bIndo(susun([...semua, tambah]));
    const o = bIndo(susun([...semua, tambah], { pembaca: 'ortu' }));
    periksa(`${nama} mencegah klaim "seluruh materi" (guru)`, !/seluruh materi \(/.test(g.kalimat) && /seluruh materi yang dinilai \(3 dari 4\)/.test(g.kalimat), g.kalimat);
    periksa(`${nama} menyebut alasannya (guru)`, g.kalimat.includes(alasan), g.kalimat);
    periksa(`${nama} mencegah "memahami seluruh materi" (ortu)`, !/memahami seluruh/.test(o.kalimat) && /yang dinilai/.test(o.kalimat), o.kalimat);
  }
  const k = bIndo(susun([...semua, izin(4), izin(5)]));
  periksa('contoh izin dua materi (guru)', k.kalimat === 'B. Indonesia: seluruh materi yang dinilai (3 dari 5) sudah sangat baik. Belum mengikuti 2 materi karena izin: Materi 4 dan Materi 5.', k.kalimat);
  const ko = bIndo(susun([...semua, izin(4), izin(5)], { pembaca: 'ortu' }));
  periksa('contoh izin dua materi (ortu)', ko.kalimat.endsWith('Sinta belum mengikuti penilaian 2 materi karena izin; materi ini dapat dipelajari ulang di rumah.'), ko.kalimat);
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
  periksa('ortu: ada yang cukup', o.kalimat === 'Sinta sudah sangat baik pada 5 dari 6 materi B. Indonesia bulan Juli. Materi yang perlu didampingi di rumah: Cara membuat buku (70).', o.kalimat);

  const mtk = (n, v, nama) => ({ mapel: 'mtk', bulan: 'Juli', baris_sheet: 6 + n, tanggal: null, nama_materi: nama, nilai: v, status: null });
  const gb = susun([mtk(1, 85, 'Desimal'), mtk(2, 88, 'Pecahan'), mtk(3, 95, 'Bilangan')]);
  const m = gb.perMapel.find((x) => x.kunci === 'rata_mtk');
  periksa('guru: hanya golongan baik', m.kalimat === 'Matematika: dapat ditingkatkan pada Desimal (85) dan Pecahan (88). 1 dari 3 materi sangat baik.', m.kalimat);
  const ob = susun([mtk(1, 85, 'Desimal'), mtk(2, 88, 'Pecahan')], { pembaca: 'ortu' }).perMapel[0];
  periksa('ortu: hanya golongan baik', ob.kalimat.includes('Materi yang masih bisa lebih tinggi: Desimal (85) dan Pecahan (88).'), ob.kalimat);

  const sk = bIndo(susun([bI(1, 55, { nama_materi: 'Pecahan' }), bI(2, 95)]));
  periksa('guru: sangat kurang disebut', sk.kalimat.includes('perlu pendampingan khusus pada Pecahan (55, sangat kurang)'), sk.kalimat);
  const sko = bIndo(susun([bI(1, 55, { nama_materi: 'Pecahan' }), bI(2, 95)], { pembaca: 'ortu' }));
  periksa('ortu: sangat kurang dilembutkan', sko.kalimat.includes('Materi yang perlu pendampingan khusus: Pecahan (55).'), sko.kalimat);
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

console.log(gagal ? `\n${gagal} pemeriksaan GAGAL.` : '\nSeluruh pemeriksaan lolos.');
process.exit(gagal ? 1 : 0);

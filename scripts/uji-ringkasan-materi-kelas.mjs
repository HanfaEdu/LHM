/**
 * Pemeriksaan fungsi murni ringkasan materi sekelas (lib/ringkasan-materi-kelas.js,
 * RENCANA_CATATAN_MATERI 14.2 dan 14.4 butir 1).
 *
 *     node scripts/uji-ringkasan-materi-kelas.mjs
 *
 * Semua fixture SINTETIS -- tidak ada nama, NIS, atau nomor WA nyata. Node
 * murni, tanpa peramban, tanpa jaringan.
 */
import {
  AMBANG_SULIT_PERSEN,
  MAKS_TAMPIL,
  MIN_DINILAI,
  ringkasMateriKelas,
} from '../lib/ringkasan-materi-kelas.js';
import { alasanMateri, susunCatatanSiswa, susunKerangka } from '../lib/catatan-materi.js';
import { mapelUntuk } from '../lib/statistik.js';

let gagal = 0;
function periksa(nama, syarat, keterangan = '') {
  if (!syarat) gagal += 1;
  console.log(`${syarat ? 'OK   ' : 'GAGAL'} ${nama}${keterangan ? ` — ${keterangan}` : ''}`);
}

const SD = mapelUntuk('SD');
const PG = mapelUntuk('PG');

/** NIS sintetis ke-i (1..). */
const nis = (i) => `SDX-${String(i).padStart(3, '0')}`;

/**
 * Satu penilaian (satu baris_sheet) untuk sekelas: `isi[i]` = isi sel siswa
 * ke-(i+1): angka, 'izin' | 'sakit' | 'kosong' | 'tak_terbaca' | 'di_luar_rentang',
 * atau undefined = siswa tak punya baris sama sekali.
 */
function penilaian(isi, { mapel = 'mtk', bulan = 'Juli', baris = 7, nama = 'Pecahan', tanggal = 3 } = {}) {
  return isi.flatMap((v, i) => {
    if (v === undefined) return [];
    const angka = typeof v === 'number';
    return [{
      nis: nis(i + 1), mapel, bulan, baris_sheet: baris, tanggal, nama_materi: nama,
      nilai: angka ? v : null, status: angka ? null : v,
    }];
  });
}
/** n siswa bernilai `nilai`. */
const ulang = (n, nilai) => Array.from({ length: n }, () => nilai);
/** `lemah` siswa bernilai 50 dan `baik` siswa bernilai 95. */
const campur = (lemah, baik) => [...ulang(lemah, 50), ...ulang(baik, 95)];

const ringkas = (baris, o = {}) => ringkasMateriKelas({ baris, mapel: SD, bulan: 'Juli', target: 90, ...o });
const mtk = (r) => r.perMapel.find((m) => m.kunci === 'rata_mtk');
const semuaButir = (m) => (m ? [...m.tampil, ...m.lipat] : []);

console.log('\n--- konstanta ---');
periksa('MIN_DINILAI = 5', MIN_DINILAI === 5);
periksa('AMBANG_SULIT_PERSEN = 40', AMBANG_SULIT_PERSEN === 40);
periksa('MAKS_TAMPIL = 5', MAKS_TAMPIL === 5);

/* ----------------------------------------------------------- dinilai */
console.log('\n--- batas jumlah dinilai: 4 lawan 5 ---');
{
  periksa('4 dinilai, semuanya lemah -> tidak dilaporkan', !ringkas(penilaian(ulang(4, 50))).adaData);
  const lima = ringkas(penilaian(ulang(5, 50)));
  periksa('5 dinilai, semuanya lemah -> dilaporkan', lima.adaData && semuaButir(mtk(lima)).length === 1);
  periksa('5 dinilai: dinilai = 5, belum = 5, persen = 100',
    semuaButir(mtk(lima))[0].dinilai === 5 && semuaButir(mtk(lima))[0].belum === 5 && semuaButir(mtk(lima))[0].persen === 100);
  periksa('4 dinilai + 6 kosong -> tetap tidak dilaporkan (kosong bukan dinilai)', !ringkas(penilaian([...ulang(4, 50), ...ulang(6, 'kosong')])).adaData);
  periksa('5 dinilai + 6 kosong -> dilaporkan, dinilai tetap 5',
    semuaButir(mtk(ringkas(penilaian([...ulang(5, 50), ...ulang(6, 'kosong')]))))[0]?.dinilai === 5);
}

/* ----------------------------------------------------------- 40% */
console.log('\n--- batas 40% (perkalian bulat) ---');
{
  periksa('39 dari 100 dinilai -> tidak dilaporkan', !ringkas(penilaian(campur(39, 61))).adaData);
  const empatPuluh = ringkas(penilaian(campur(40, 60)));
  periksa('40 dari 100 dinilai -> dilaporkan (>= 40%)', empatPuluh.adaData && semuaButir(mtk(empatPuluh))[0].belum === 40);
  periksa('2 dari 5 (tepat 40%) -> dilaporkan', ringkas(penilaian(campur(2, 3))).adaData);
  periksa('1 dari 5 (20%) -> tidak dilaporkan', !ringkas(penilaian(campur(1, 4))).adaData);
  periksa('0 dari 10 -> tidak dilaporkan', !ringkas(penilaian(campur(0, 10))).adaData);
  /* Pecahan biner: 0,4 * 7 dan semacamnya rawan galat pembulatan; perkalian bulat tidak. */
  periksa('14 dari 35 (tepat 40%) -> dilaporkan', ringkas(penilaian(campur(14, 21))).adaData);
  periksa('13 dari 35 (37,1%) -> tidak dilaporkan', !ringkas(penilaian(campur(13, 22))).adaData);
}

/* ------------------------------------------------- status bukan nilai */
console.log('\n--- izin, sakit, kosong, tak_terbaca, di_luar_rentang ---');
{
  for (const status of ['izin', 'sakit', 'kosong', 'tak_terbaca', 'di_luar_rentang']) {
    /* 1 lemah + 4 baik = 20%; bila status dihitung lemah, 1 + 6 dari 11 = 64% dan materi muncul. */
    const r1 = ringkas(penilaian([...campur(1, 4), ...ulang(6, status)]));
    periksa(`${status}: tidak dihitung lemah (1 dari 5 tetap 20%)`, !r1.adaData);
    /* 4 lemah dinilai + 6 status: dinilai tetap 4 (< 5). Bila dihitung dinilai, 10 dari 10 lolos. */
    const r2 = ringkas(penilaian([...ulang(4, 50), ...ulang(6, status)]));
    periksa(`${status}: tidak dihitung dinilai (4 dinilai + 6 ${status} tetap tidak memenuhi syarat)`, !r2.adaData);
    /* 3 lemah + 2 baik + 4 status = 3 dari 5, bukan 3 dari 9 atau 7 dari 9. */
    const b = semuaButir(mtk(ringkas(penilaian([...campur(3, 2), ...ulang(4, status)]))))[0];
    periksa(`${status}: penyebut hanya yang dinilai (3 dari 5)`, b && b.dinilai === 5 && b.belum === 3 && b.persen === 60, JSON.stringify(b && [b.belum, b.dinilai]));
  }
  /* Isi sel mentah tanpa status tertulis: teks, di luar 0-100, dan status asing. */
  const mentah = (n, nilai, status = null) => ({ nis: nis(n), mapel: 'mtk', bulan: 'Juli', baris_sheet: 7, nama_materi: 'Pecahan', nilai, status });
  const baris = [
    ...penilaian(campur(3, 2)),
    mentah(6, 'abc'), mentah(7, 120), mentah(8, -5), mentah(9, null, 'entah'),
  ];
  const bm = semuaButir(mtk(ringkas(baris)))[0];
  periksa('teks, di luar 0-100, dan status asing tidak dihitung dinilai', bm && bm.dinilai === 5 && bm.belum === 3, JSON.stringify(bm && [bm.belum, bm.dinilai]));
  periksa('nilai 0 sah dan dihitung dinilai (lemah, sangat kurang)',
    (() => { const b0 = semuaButir(mtk(ringkas(penilaian(ulang(5, 0)))))[0]; return b0 && b0.dinilai === 5 && b0.sangatKurang === 5; })());
}

/* ------------------------------------------------------------ target */
console.log('\n--- target 90 dan target 70 (ambang tetap 76) ---');
{
  const delapanPuluh = penilaian(ulang(5, 80));
  const t90 = ringkas(delapanPuluh, { target: 90 });
  periksa('target 90: nilai 80 belum sangat baik (5 dari 5)', t90.adaData && semuaButir(mtk(t90))[0].belum === 5);
  periksa('target 70: ambang tetap 76, nilai 80 sudah sangat baik -> tidak dilaporkan', !ringkas(delapanPuluh, { target: 70 }).adaData);
  periksa('target 70: nilai 75 belum sangat baik (ambang 76, bukan 70)', ringkas(penilaian(ulang(5, 75)), { target: 70 }).adaData);
  periksa('target 70: nilai 76 sudah sangat baik', !ringkas(penilaian(ulang(5, 76)), { target: 70 }).adaData);
  periksa('target 80: nilai 79 belum, 80 sudah',
    ringkas(penilaian(ulang(5, 79)), { target: 80 }).adaData && !ringkas(penilaian(ulang(5, 80)), { target: 80 }).adaData);
  periksa('target tak diberikan (undefined/null) -> bawaan 90',
    ringkas(penilaian(ulang(5, 85)), { target: undefined }).adaData && ringkas(penilaian(ulang(5, 85)), { target: null }).adaData &&
    !ringkas(penilaian(ulang(5, 90)), { target: null }).adaData);
}

/* ------------------------------------------------------- pembulatan */
console.log('\n--- pembulatan (nilaiTampil) ---');
{
  periksa('89,5 dibulatkan 90 -> sangat baik pada target 90, tidak dihitung belum', !ringkas(penilaian(ulang(5, 89.5))).adaData);
  periksa('89,4 dibulatkan 89 -> belum', ringkas(penilaian(ulang(5, 89.4))).adaData);
  periksa('75,5 dibulatkan 76 -> sangat baik pada target 70', !ringkas(penilaian(ulang(5, 75.5)), { target: 70 }).adaData);
  periksa('75,4 dibulatkan 75 -> belum pada target 70', ringkas(penilaian(ulang(5, 75.4)), { target: 70 }).adaData);
  const sk = (n) => semuaButir(mtk(ringkas(penilaian(ulang(5, n)))))[0];
  periksa('59,5 dibulatkan 60 -> belum, tetapi BUKAN di bawah 60', sk(59.5).belum === 5 && sk(59.5).sangatKurang === 0);
  periksa('59,4 dibulatkan 59 -> di bawah 60', sk(59.4).sangatKurang === 5);
  periksa('60 -> bukan di bawah 60', sk(60).sangatKurang === 0);
}

/* ------------------------------------------------------------ urutan */
console.log('\n--- urutan dan seri ---');
{
  const susun = (daftar) => ringkas(daftar.flatMap(([baris, isi, nama]) => penilaian(isi, { baris, nama })));
  /* Persentase menurun. */
  const a = susun([[7, campur(3, 7), 'Tiga dari sepuluh+'], [8, campur(9, 1), 'Sembilan dari sepuluh'], [9, campur(6, 4), 'Enam dari sepuluh']]);
  periksa('persentase belum menurun', semuaButir(mtk(a)).map((b) => b.label).join('|') === 'Sembilan dari sepuluh|Enam dari sepuluh', semuaButir(mtk(a)).map((b) => b.label).join('|'));
  /* Perkalian silang, bukan persen dibulatkan: 4 dari 7 (57,14 -> 57) mengalahkan 17 dari 30 (56,67 -> 57). */
  const benar = [
    [7, [...ulang(17, 50), ...ulang(13, 95)], 'Tujuh belas dari tiga puluh'],
    [8, [...ulang(4, 50), ...ulang(3, 95), ...ulang(23, 'kosong')], 'Empat dari tujuh'],
  ];
  const b = susun(benar);
  periksa('perkalian silang: 4/7 (57,14%) di atas 17/30 (56,67%) walau keduanya dibulatkan 57',
    semuaButir(mtk(b)).map((x) => x.persen).join() === '57,57' && semuaButir(mtk(b))[0].label === 'Empat dari tujuh', semuaButir(mtk(b)).map((x) => `${x.label}:${x.persen}`).join('|'));
  /* Seri persen (6/10 = 3/5 = 60%) -> sangatKurang menurun. */
  const seri1 = susun([
    [7, [...ulang(6, 55), ...ulang(4, 95)], 'Cukup lemah'],        // 6/10, sangatKurang 6
    [8, [...ulang(3, 70), ...ulang(2, 95), ...ulang(5, 'kosong')], 'Cukup'], // 3/5, sangatKurang 0
    [9, [...ulang(3, 50), ...ulang(2, 95), ...ulang(5, 'kosong')], 'Sangat kurang'], // 3/5, sangatKurang 3
  ]);
  periksa('seri persen -> sangatKurang menurun, lalu baris menaik',
    semuaButir(mtk(seri1)).map((x) => x.label).join('|') === 'Cukup lemah|Sangat kurang|Cukup', semuaButir(mtk(seri1)).map((x) => x.label).join('|'));
  /* Seri penuh (persen dan sangatKurang sama) -> baris menaik, apa pun urutan masukan. */
  const dataSeri = [[12, campur(3, 2), 'Dua belas'], [8, campur(3, 2), 'Delapan'], [10, campur(3, 2), 'Sepuluh']];
  const dari = (d) => semuaButir(mtk(susun(d))).map((x) => x.baris).join();
  periksa('seri penuh -> baris_sheet menaik', dari(dataSeri) === '8,10,12', dari(dataSeri));
  periksa('urutan tidak bergantung pada urutan masukan', dari([...dataSeri].reverse()) === '8,10,12');
}

/* ------------------------------------------------------ 5 teratas */
console.log('\n--- batas 5 teratas dan lipatan ---');
{
  const banyak = (n) => ringkas(Array.from({ length: n }, (_, i) =>
    penilaian(campur(5 - (i % 2), i % 2), { baris: 7 + i, nama: `Materi ${i + 1}` })).flat());
  const b5 = mtk(banyak(5));
  periksa('5 butir: semua tampil, lipatan kosong', b5.tampil.length === 5 && b5.lipat.length === 0 && b5.jumlah === 5);
  const b6 = mtk(banyak(6));
  periksa('6 butir: 5 tampil, 1 di lipatan', b6.tampil.length === 5 && b6.lipat.length === 1 && b6.jumlah === 6);
  const b9 = mtk(banyak(9));
  periksa('9 butir: 5 tampil, 4 di lipatan, jumlah 9', b9.tampil.length === 5 && b9.lipat.length === 4 && b9.jumlah === 9);
  periksa('lipatan melanjutkan urutan (tidak ada yang hilang atau ganda)',
    new Set(semuaButir(b9).map((x) => x.baris)).size === 9 &&
    semuaButir(b9).every((x, i, l) => i === 0 || urut(l[i - 1], x)), semuaButir(b9).map((x) => x.baris).join());
  function urut(p, q) { return p.belum * q.dinilai > q.belum * p.dinilai || (p.belum * q.dinilai === q.belum * p.dinilai && (p.sangatKurang > q.sangatKurang || (p.sangatKurang === q.sangatKurang && p.baris < q.baris))); }
}

/* ----------------------------------------------------------- label */
console.log('\n--- label: kembar ", ke-N", tanpa nama, identik dengan modul ---');
{
  /* Enam siswa, empat penilaian MTK semuanya lemah (50): dua bernama sama,
     satu tanpa nama bertanggal, satu tanpa nama dan tanpa tanggal. */
  const baris = [
    ...penilaian(ulang(6, 50), { baris: 7, nama: 'Pecahan', tanggal: 2 }),
    ...penilaian(ulang(6, 50), { baris: 8, nama: null, tanggal: 5 }),
    ...penilaian(ulang(6, 50), { baris: 9, nama: '  pecahan ', tanggal: 9 }),
    ...penilaian(ulang(6, 50), { baris: 10, nama: '   ', tanggal: null }),
  ];
  const labelKelas = semuaButir(mtk(ringkas(baris))).sort((x, y) => x.baris - y.baris).map((x) => x.label);
  periksa('label kembar bernomor ", ke-N" (tanpa membedakan huruf besar-kecil)', labelKelas[0] === 'Pecahan, ke-1' && labelKelas[2] === 'Pecahan, ke-2', labelKelas.join('|'));
  periksa('tanpa nama bertanggal -> "penilaian tgl 5 Juli"', labelKelas[1] === 'penilaian tgl 5 Juli', labelKelas[1]);
  periksa('tanpa nama dan tanpa tanggal -> "penilaian ke-N bulan Juli"', labelKelas[3] === 'penilaian ke-4 bulan Juli', labelKelas[3]);
  periksa('baris tanpa nama IKUT dilaporkan (14.2, bukan disaring)', labelKelas.length === 4);

  /* Identik dengan modul per siswa: alasanMateri dan susunCatatanSiswa. */
  const milik = baris.filter((r) => r.nis === nis(1));
  const lewatAlasan = alasanMateri(milik, 'rata_mtk', 'Juli', 90).nama.slice().sort();
  periksa('identik dengan alasanMateri (Perlu Pendampingan)', JSON.stringify(lewatAlasan) === JSON.stringify(labelKelas.slice().sort()), lewatAlasan.join('|'));
  const kartu = susunCatatanSiswa({ baris: milik, mapel: SD, bulan: 'Juli', target: 90, pembaca: 'guru' });
  const lewatKartu = kartu.perMapel.find((m) => m.kunci === 'rata_mtk').kurang.map((i) => i.nama).sort();
  periksa('identik dengan kalimat per siswa (Catatan Materi)', JSON.stringify(lewatKartu) === JSON.stringify(labelKelas.slice().sort()), lewatKartu.join('|'));

  /* Penomoran dari gabungan baris KELAS, bukan per siswa: siswa ke-1 tidak
     punya baris 7, tetapi "Pecahan" kedua tetap ", ke-2" bagi semua orang. */
  const tanpaBaris7 = [
    ...penilaian([undefined, ...ulang(5, 50)], { baris: 7, nama: 'Pecahan' }),
    ...penilaian(ulang(6, 50), { baris: 9, nama: 'Pecahan' }),
  ];
  const l2 = semuaButir(mtk(ringkas(tanpaBaris7))).sort((x, y) => x.baris - y.baris);
  periksa('penomoran dari gabungan baris kelas (bukan per siswa)', l2.map((x) => x.label).join('|') === 'Pecahan, ke-1|Pecahan, ke-2', l2.map((x) => x.label).join('|'));
  periksa('baris tanpa siswa pertama tetap dihitung dari siswa yang punya (5 dinilai)', l2[0].dinilai === 5 && l2[1].dinilai === 6);

  /* Nama dirapikan seperti modul; nama beda di baris sama -> yang pertama berisi. */
  const rapi = ringkas(penilaian(ulang(5, 50), { nama: '  pecahan (  senilai )  ' }));
  periksa('nama dirapikan (rapikanNamaMateri)', semuaButir(mtk(rapi))[0].label === 'Pecahan (senilai)', semuaButir(mtk(rapi))[0].label);
  const campurNama = [...penilaian([50, 50, 50], { nama: null }), ...penilaian([undefined, undefined, undefined, 50, 50], { nama: 'Diisi belakangan' })];
  periksa('nama diambil dari siswa mana pun yang punya nama pada baris itu', semuaButir(mtk(ringkas(campurNama)))[0]?.label === 'Diisi belakangan');
}

/* ---------------------------------------------------------- kalimat */
console.log('\n--- kalimat butir ---');
{
  const k = (isi, o) => semuaButir(mtk(ringkas(penilaian(isi, o))))[0].kalimat;
  periksa('tanpa yang di bawah 60: "{label}: {belum} dari {dinilai} siswa ({persen}%) belum sangat baik"',
    k([...ulang(4, 80), ...ulang(6, 95)]) === 'Pecahan: 4 dari 10 siswa (40%) belum sangat baik', k([...ulang(4, 80), ...ulang(6, 95)]));
  periksa('dengan yang di bawah 60: ditambah ", {n} di antaranya di bawah 60"',
    k([50, 55, 80, 80, 95, 95]) === 'Pecahan: 4 dari 6 siswa (67%) belum sangat baik, 2 di antaranya di bawah 60', k([50, 55, 80, 80, 95, 95]));
  periksa('persen dibulatkan Math.round (5 dari 8 = 62,5 -> 63)', k([...ulang(5, 80), ...ulang(3, 95)]) === 'Pecahan: 5 dari 8 siswa (63%) belum sangat baik', k([...ulang(5, 80), ...ulang(3, 95)]));
  periksa('7 dari 12 = 58,33 -> 58', /\(58%\)/.test(k([...ulang(7, 80), ...ulang(5, 95)])));
  periksa('tanpa "di antaranya" bila tak ada yang di bawah 60', !/di antaranya/.test(k([...ulang(5, 70), ...ulang(5, 95)])));
}

/* ------------------------------------------- pemisahan mapel dan bulan */
console.log('\n--- mapel dan bulan terpisah ---');
{
  const baris = [
    ...penilaian(ulang(6, 50), { mapel: 'mtk', baris: 7, nama: 'Pecahan' }),
    ...penilaian(ulang(6, 50), { mapel: 'ipa', baris: 7, nama: 'Daur air' }),
    ...penilaian(ulang(6, 95), { mapel: 'b_indo', baris: 7, nama: 'Dongeng' }),
    ...penilaian(ulang(6, 50), { mapel: 'mtk', bulan: 'Agustus', baris: 7, nama: 'Desimal' }),
    ...penilaian(ulang(6, 50), { mapel: 'mtk', bulan: 'Agustus', baris: 8, nama: 'Pecahan' }),
  ];
  const r = ringkas(baris);
  periksa('mapel tanpa materi sulit (B. Indonesia) tidak muncul', r.perMapel.map((m) => m.kunci).join() === 'rata_mtk,rata_ipa', r.perMapel.map((m) => m.kunci).join());
  periksa('urutan mapel mengikuti daftar mapel; label mapel penuh', r.perMapel[0].label === 'Matematika' && r.perMapel[1].label === 'IPA');
  periksa('hanya bulan yang diminta (Juli); Agustus tidak ikut', semuaButir(mtk(r)).length === 1 && semuaButir(mtk(r))[0].label === 'Pecahan');
  const ag = ringkas(baris, { bulan: 'Agustus' });
  periksa('bulan Agustus: dua penilaian, tidak digabung dengan Juli', semuaButir(mtk(ag)).map((x) => x.label).join() === 'Desimal,Pecahan', semuaButir(mtk(ag)).map((x) => x.label).join());
  periksa('nama bulan tak peka huruf besar-kecil dan spasi', ringkas(baris, { bulan: ' juli ' }).adaData);
  periksa('bulan tanpa data -> adaData false', !ringkas(baris, { bulan: 'September' }).adaData);
  periksa('nama materi sama di bulan berbeda diperlakukan terpisah (14.1)',
    semuaButir(mtk(ag))[1].label === 'Pecahan' && semuaButir(mtk(r))[0].label === 'Pecahan' && semuaButir(mtk(ag))[1].baris === 8 && semuaButir(mtk(r))[0].baris === 7);
}

/* ----------------------------------------------------- penjagaan data */
console.log('\n--- data kotor ---');
{
  periksa('satu siswa pada baris yang sama hanya dihitung sekali (ganda diabaikan)',
    !ringkas([...penilaian(ulang(4, 50)), ...penilaian(ulang(4, 50))]).adaData);
  periksa('baris tanpa NIS tidak dihitung', !ringkas(penilaian(ulang(4, 50)).concat([{ nis: null, mapel: 'mtk', bulan: 'Juli', baris_sheet: 7, nama_materi: 'Pecahan', nilai: 50, status: null }, { mapel: 'mtk', bulan: 'Juli', baris_sheet: 7, nama_materi: 'Pecahan', nilai: 50, status: null }])).adaData);
  periksa('baris_sheet tak sah (null, 0, teks) dilewati tanpa galat',
    !ringkas([{ nis: nis(1), mapel: 'mtk', bulan: 'Juli', baris_sheet: null, nilai: 50 }, { nis: nis(2), mapel: 'mtk', bulan: 'Juli', baris_sheet: 0, nilai: 50 }, { nis: nis(3), mapel: 'mtk', bulan: 'Juli', baris_sheet: 'x', nilai: 50 }]).adaData);
  periksa('elemen larik bukan objek (null, angka, teks) dilewati', ringkas([null, 5, 'x', undefined, ...penilaian(ulang(5, 50))]).adaData);
  periksa('mapel tak dikenal (mapel kosong/null) dilewati', !ringkas([{ nis: nis(1), mapel: null, bulan: 'Juli', baris_sheet: 7, nilai: 50 }]).adaData);
  const beku = penilaian(ulang(6, 50));
  const salinan = JSON.stringify(beku);
  ringkas(beku);
  periksa('masukan tidak diubah', JSON.stringify(beku) === salinan);
}

/* ----------------------------------------------------------- kosong */
console.log('\n--- masukan kosong ---');
{
  const kosong = (r) => r && r.adaData === false && Array.isArray(r.perMapel) && r.perMapel.length === 0;
  periksa('[] -> kosong', kosong(ringkas([])));
  periksa('null -> kosong', kosong(ringkas(null)));
  periksa('undefined -> kosong', kosong(ringkas(undefined)));
  periksa('objek / teks / angka bukan larik -> kosong', kosong(ringkas({})) && kosong(ringkas('abc')) && kosong(ringkas(42)) && kosong(ringkas({ length: 5 })));
  periksa('tanpa argumen sama sekali -> kosong', kosong(ringkasMateriKelas()));
  periksa('mapel null / bukan larik -> kosong', kosong(ringkas(penilaian(ulang(6, 50)), { mapel: null })) && kosong(ringkas(penilaian(ulang(6, 50)), { mapel: 'SD' })));
  periksa('bulan kosong -> kosong', kosong(ringkas(penilaian(ulang(6, 50)), { bulan: '' })) && kosong(ringkas(penilaian(ulang(6, 50)), { bulan: null })));
  periksa('Playgroup (mapel berbentuk poin) -> kosong', kosong(ringkas(penilaian(ulang(6, 50)), { mapel: PG })));
  periksa('tidak pernah melempar pada masukan aneh',
    (() => { try { ringkas([{}, { nis: 1 }, { nis: 'a', mapel: 'mtk', bulan: 'Juli', baris_sheet: 7, nilai: {} }]); return true; } catch { return false; } })());
}

/* ------------------------------------------------- kelas besar (>= 26) */
console.log('\n--- kelas dengan >= 26 siswa ---');
{
  for (const n of [26, 27, 30, 40]) {
    const ambangBelum = Math.ceil((AMBANG_SULIT_PERSEN * n) / 100);
    const tepat = semuaButir(mtk(ringkas(penilaian(campur(ambangBelum, n - ambangBelum)))))[0];
    periksa(`${n} siswa: ${ambangBelum} lemah (>= 40%) -> dilaporkan, dinilai = ${n}`, tepat && tepat.dinilai === n && tepat.belum === ambangBelum, JSON.stringify(tepat && [tepat.belum, tepat.dinilai]));
    periksa(`${n} siswa: ${ambangBelum - 1} lemah (< 40%) -> tidak dilaporkan`, !ringkas(penilaian(campur(ambangBelum - 1, n - ambangBelum + 1))).adaData);
  }
  const besar = semuaButir(mtk(ringkas(penilaian([...ulang(11, 50), ...ulang(15, 95)]))))[0];
  periksa('26 siswa, 11 lemah: 42% (kalimat memuat 11 dari 26)', besar.kalimat === 'Pecahan: 11 dari 26 siswa (42%) belum sangat baik, 11 di antaranya di bawah 60', besar.kalimat);
}

/* ---------------------------------------- F6-1: kasus C1 (RENCANA 17.1) */
console.log('\n--- F6-1 C1: label kartu sekelas = label kartu siswa mana pun ---');
{
  /* Kelas 12 siswa, semua bernilai 50 supaya tiap penilaian "sulit" dan masuk
     kartu. Baris 10 "Pecahan" dan baris 31 tanpa nama: seluruh kelas. Susulan
     "Pecahan" baris 20: 6 siswa. Baris 30 tanpa nama: 5 siswa (batas
     MIN_DINILAI). Siswa ke-12 hanya punya baris 10 dan 31: sebelum F6-1 ia
     melihat "Pecahan" dan "penilaian ke-2" untuk penilaian yang di kartu
     sekelas berlabel "Pecahan, ke-1" dan "penilaian ke-4". */
  const baris = [];
  const tambah = (bs, nama, jumlah) => {
    for (let i = 1; i <= jumlah; i++) baris.push({ nis: nis(i), mapel: 'mtk', bulan: 'Juli', baris_sheet: bs, tanggal: null, nama_materi: nama, nilai: 50, status: null });
  };
  tambah(10, 'Pecahan', 12); tambah(31, null, 12); tambah(20, 'Pecahan', 6); tambah(30, null, 5);
  const harapan = { 10: 'Pecahan, ke-1', 20: 'Pecahan, ke-2', 30: 'penilaian ke-3 bulan Juli', 31: 'penilaian ke-4 bulan Juli' };

  const kartu = (b) => Object.fromEntries(semuaButir(mtk(ringkas(b))).map((x) => [x.baris, x.label]));
  periksa('kartu sekelas memuat keempat penilaian dengan label dari kerangka kelas',
    JSON.stringify(kartu(baris)) === JSON.stringify(harapan) || Object.keys(harapan).every((k) => kartu(baris)[k] === harapan[k]), JSON.stringify(kartu(baris)));

  // Urutan baris masukan (menurun, acak) tidak mengubah label.
  const turun = [...baris].sort((a, b) => b.baris_sheet - a.baris_sheet);
  const acak = [...baris].sort((a, b) => ((a.nis + a.baris_sheet).length * 7 + a.baris_sheet % 3) - ((b.nis + b.baris_sheet).length * 7 + b.baris_sheet % 3) || a.nis.localeCompare(b.nis));
  periksa('urutan baris masukan menurun / acak: label kartu sama',
    Object.keys(harapan).every((k) => kartu(turun)[k] === harapan[k] && kartu(acak)[k] === harapan[k]));

  // Kerangka dari baris kelas yang sama dipakai tiap siswa (seperti dasbor): label siswa = label kartu.
  const kerangka = susunKerangka(baris);
  const salah = [];
  for (let i = 1; i <= 12; i++) {
    const milik = baris.filter((b) => b.nis === nis(i)).sort((a, b) => a.baris_sheet - b.baris_sheet);
    const nama = alasanMateri(milik, 'rata_mtk', 'Juli', 90, kerangka).nama;
    // Semua penilaian bernilai sama (50), jadi alasanMateri mendaftar semuanya urut baris_sheet.
    milik.forEach((b, j) => { if (nama[j] !== harapan[b.baris_sheet]) salah.push(`${nis(i)}/${b.baris_sheet}: ${nama[j]}`); });
  }
  periksa('seluruh 12 siswa: label tiap baris_sheet = label kartu sekelas', salah.length === 0, salah.slice(0, 3).join(' | '));
  const s12 = alasanMateri(baris.filter((b) => b.nis === nis(12)), 'rata_mtk', 'Juli', 90, kerangka).nama;
  periksa('siswa ke-12 (hanya baris 10 dan 31): "Pecahan, ke-1" dan "penilaian ke-4 bulan Juli"', s12.join('|') === 'Pecahan, ke-1|penilaian ke-4 bulan Juli', s12.join('|'));
  const lama = alasanMateri(baris.filter((b) => b.nis === nis(12)), 'rata_mtk', 'Juli', 90).nama;
  periksa('tanpa kerangka (perilaku lama) siswa ke-12 melihat label lain: pembuktian cacat tetap terdokumentasi', lama.join('|') === 'Pecahan|penilaian ke-2 bulan Juli', lama.join('|'));
}

console.log(gagal ? `\n${gagal} pemeriksaan GAGAL.` : '\nSeluruh pemeriksaan lolos.');
process.exit(gagal ? 1 : 0);

/**
 * Pemeriksaan privasi teman sekelas pada rapor orang tua.
 *
 *     node scripts/uji-privasi-rapor.mjs      (butuh: next build lebih dulu)
 *
 * Aturannya: di grafik perbandingan kelas, HANYA anak itu sendiri yang
 * punya nama. Teman sekelas tampil sebagai batang TANPA nama, TANPA inisial,
 * dan TANPA NIS -- sehingga nilainya tidak bisa ditebak milik siapa.
 *
 *   A. Rute /api/rapor yang SEBENARNYA dijalankan dengan basis data palsu,
 *      dan respons mentahnya diperiksa: tidak ada nama, inisial, atau NIS
 *      teman; urutannya tidak menurut NIS atau abjad; tetap sama antar-
 *      pembukaan.
 *   B. Respons itu disajikan ke halaman di peramban: tiap grafik
 *      diurutkan menurut nilainya sendiri, sumbu hanya memuat nama anak,
 *      dan keterangan batang teman tidak memuat judul.
 *
 *   C. Catatan Materi (Fase 3, RENCANA_CATATAN_MATERI 13.4 dan 13.7):
 *      /api/rapor hanya memuat baris nilai_materi MILIK ANAK ITU pada kelas
 *      terpilih, hanya kolom yang dibutuhkan modul; dua siswa sekelas tidak
 *      saling melihat; token tidak membuka kelas lain; tabel belum ada /
 *      galat / [] membuat rapor identik; halaman orang tua tidak pernah
 *      memuat "sangat kurang", catatan guru, atau nama materi teman.
 *
 *   D. Ringkasan materi sekelas (Fase 5, RENCANA_CATATAN_MATERI 14.1 dan
 *      14.4 butir 3): rapor orang tua TIDAK memuat kartu "Materi yang Perlu
 *      Diperkuat Sekelas" maupun agregat kelas; respons /api/rapor identik
 *      dengan sebelum Fase 5 (sidik jari respons dipatok dari keadaan
 *      main sebelum Fase 5); tak satu pun berkas rapor merujuk kartu itu.
 *
 * Tidak menyentuh Supabase.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { register } from 'node:module';
import { createRequire } from 'node:module';

let gagal = 0;
const periksa = (nama, ok, ket = '') => {
  if (!ok) gagal += 1;
  console.log(`${ok ? 'OK   ' : 'GAGAL'} ${nama}${ket ? ` — ${ket}` : ''}`);
};

/* ================================================================ A */
console.log('\n--- A. rute /api/rapor (basis data palsu) ---');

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

const KELAS = { id: 7, tahun_ajaran: '2026-2027', nama_kelas: '2A', wali_kelas: 'Siti Masruroh', target_akademik: 90 };
const NAMA = {
  'SDYFK-281': 'Aisyah Nur', 'SDYFK-282': 'Aira Putri', 'SDYFK-283': 'Budi Santoso', 'SDYFK-284': 'Citra Lestari',
  'SDYFK-285': 'Dewi Anggraini', 'SDYFK-286': 'Eko Prasetyo', 'SDYFK-287': 'Farhan Hakim', 'SDYFK-288': 'Gita Maharani',
};
const NIS_ANAK = 'SDYFK-281';
const daftarNis = Object.keys(NAMA);

/* Nilai sengaja BERBEDA tiap siswa dan tiap mapel, supaya urutan menurut
   nilai pun berbeda antar-grafik. Urutan nilai B. Indo kebetulan tidak
   sama dengan urutan NIS. */
const NILAI_BINDO = { 'SDYFK-281': 85, 'SDYFK-282': 92, 'SDYFK-283': 70, 'SDYFK-284': 99, 'SDYFK-285': 60, 'SDYFK-286': 88, 'SDYFK-287': 75, 'SDYFK-288': 95 };
const NILAI_MTK = { 'SDYFK-281': 80, 'SDYFK-282': 62, 'SDYFK-283': 97, 'SDYFK-284': 71, 'SDYFK-285': 90, 'SDYFK-286': 65, 'SDYFK-287': 99, 'SDYFK-288': 84 };
const baris = [];
['Juli', 'Agustus'].forEach((bulan, b) => daftarNis.forEach((nis) => baris.push({
  id: baris.length + 1, nis, kelas_id: 7, bulan, urutan_bulan: b + 1,
  rata_b_indo: NILAI_BINDO[nis] + b, rata_mtk: NILAI_MTK[nis], rata_ipa: 80 + (daftarNis.indexOf(nis) * 3) % 17,
  target_tahfidz: 5, capaian_tahfidz: 4 + (daftarNis.indexOf(nis) % 3), target_tahsin: 4, capaian_tahsin: 3 + (daftarNis.indexOf(nis) % 2),
})));

/* ---- Catatan Materi: data sintetis, nama materi teman SENGAJA unik dan
   mudah dicari di respons mentah ---- */
const ROT = (nis, kelas, mapel, barisSheet, bulan, nama, nilai, extra = {}) => ({
  id: 0, nis, kelas_id: kelas, mapel, baris_sheet: barisSheet, bulan, urutan_bulan: bulan === 'Juli' ? 1 : 2,
  tanggal: 3, nama_materi: nama, nilai, status: nilai === null ? 'izin' : null, ...extra,
});
const MATERI = [
  // Anak (A) -- kelas 7, Juli: satu sangat kurang (55), satu cukup (70).
  ROT(NIS_ANAK, 7, 'mtk', 7, 'Juli', 'Pecahan', 55, { catatan: 'CATATAN-GURU-RAHASIA' }),
  ROT(NIS_ANAK, 7, 'mtk', 8, 'Juli', 'Desimal', 70),
  ROT(NIS_ANAK, 7, 'mtk', 9, 'Juli', 'Bilangan bulat', 95),
  ROT(NIS_ANAK, 7, 'b_indo', 7, 'Juli', 'Membaca nyaring', 95),
  ROT(NIS_ANAK, 7, 'b_indo', 8, 'Juli', 'Menulis surat', 92),
  // Anak (A) -- kelas 7, Agustus: lebih dari 3 materi lemah (rincian terlihat) + golongan baik (rincian terlipat).
  ...['Satuan volume', 'Satuan luas', 'Bangun ruang', 'Bangun datar'].map((n, i) => ROT(NIS_ANAK, 7, 'mtk', 7 + i, 'Agustus', n, 45 + i * 8)),
  ...['Waktu', 'Uang', 'Jarak', 'Suhu'].map((n, i) => ROT(NIS_ANAK, 7, 'mtk', 11 + i, 'Agustus', n, 80 + i * 2)),
  ROT(NIS_ANAK, 7, 'mtk', 15, 'Agustus', 'Penjumlahan', 95),
  // Anak (A) -- IPA Juli seluruhnya TANPA nama: tidak boleh ada kalimat/catatan untuk orang tua.
  ROT(NIS_ANAK, 7, 'ipa', 7, 'Juli', null, 90),
  ROT(NIS_ANAK, 7, 'ipa', 8, 'Juli', null, 85),
  // Anak (A) -- kelas LAMA (6): tidak boleh ikut saat kelas 7 terpilih.
  ROT(NIS_ANAK, 6, 'mtk', 7, 'Juli', 'Materi Tahun Lalu Milik A', 60),
  // Teman sekelas (B, C) di kelas 7 -- nama dan nilainya tidak boleh bocor.
  ROT('SDYFK-282', 7, 'mtk', 7, 'Juli', 'Pecahan', 99),
  ROT('SDYFK-282', 7, 'mtk', 8, 'Juli', 'Materi Rahasia Teman B', 12),
  ROT('SDYFK-283', 7, 'b_indo', 7, 'Juli', 'Materi Rahasia Teman C', 31, { catatan: 'CATATAN-TEMAN' }),
  ROT('SDYFK-284', 7, 'ipa', 7, 'Agustus', 'Materi Rahasia Teman D', 44),
  // Kelas lain (8), tempat A TIDAK ditempatkan.
  ROT('SDYFK-299', 8, 'mtk', 7, 'Juli', 'Materi Rahasia Kelas Lain', 20),
].map((r, i) => ({ ...r, id: i + 1 }));
const KOLOM_MATERI = ['mapel', 'baris_sheet', 'bulan', 'tanggal', 'nama_materi', 'nilai', 'status'];
const RAHASIA = ['Materi Rahasia Teman B', 'Materi Rahasia Teman C', 'Materi Rahasia Teman D', 'Materi Rahasia Kelas Lain',
  'CATATAN-GURU-RAHASIA', 'CATATAN-TEMAN', 'Tahun Lalu'];

/* ---- Kerangka penilaian kelas (F6-1): isi view kerangka_materi (migrasi
   011). Daftar PENILAIAN, bukan nilai: satu baris per (kelas, mapel, bulan,
   baris_sheet). Diturunkan dari barisan anak itu (supaya kalimat uji lama
   tidak berubah) ditambah satu penilaian susulan yang anak itu TIDAK punya,
   ditambah penilaian kelas lain dan kelas lama yang tidak boleh ikut.
   Baris view sengaja membawa kolom `nis`, `nilai`, `status` pada
   BERKAS fixture ini; yang membuktikan privasi adalah select rute (lima
   kolom) dan saringan bentuk susunKerangka, bukan kerapian fixture. */
const KERANGKA_VIEW = [
  ...MATERI.filter((r) => r.kelas_id === 7 && r.nis === NIS_ANAK).map((r) => ({
    kelas_id: 7, mapel: r.mapel, bulan: r.bulan, urutan_bulan: r.urutan_bulan,
    baris_sheet: r.baris_sheet, nama_materi: r.nama_materi, tanggal: r.tanggal,
    nis: 'SDYFK-282', nilai: 12, status: null,
  })),
  { kelas_id: 7, mapel: 'mtk', bulan: 'Agustus', urutan_bulan: 2, baris_sheet: 30, nama_materi: 'Penilaian susulan kelas', tanggal: 21, nis: 'SDYFK-283', nilai: 31, status: null },
  { kelas_id: 8, mapel: 'mtk', bulan: 'Juli', urutan_bulan: 1, baris_sheet: 7, nama_materi: 'Kerangka Kelas Lain', tanggal: 5, nis: 'SDYFK-299', nilai: 20, status: null },
  { kelas_id: 6, mapel: 'mtk', bulan: 'Juli', urutan_bulan: 1, baris_sheet: 7, nama_materi: 'Kerangka Tahun Lalu', tanggal: 5, nis: 'SDYFK-281', nilai: 60, status: null },
];
const LIMA_KOLOM = ['mapel', 'bulan', 'baris_sheet', 'nama_materi', 'tanggal'];

const tabel = {
  nilai_materi: MATERI,
  kerangka_materi: KERANGKA_VIEW,
  akses_ortu: [{ nis: NIS_ANAK, token: 'tokenUjiPrivasi', pin_hash: null, aktif: true }],
  siswa: daftarNis.map((nis) => ({ nis, nama_lengkap: NAMA[nis], nama_panggilan: NAMA[nis].split(' ')[0] })),
  penempatan: [
    { nis: NIS_ANAK, kelas_id: 7, kelas: KELAS },
    { nis: NIS_ANAK, kelas_id: 6, kelas: { id: 6, tahun_ajaran: '2025-2026', nama_kelas: '1A', wali_kelas: 'Siti Masruroh', target_akademik: 90 } },
    { nis: 'SDYFK-299', kelas_id: 8, kelas: { id: 8, tahun_ajaran: '2027-2028', nama_kelas: '3A', wali_kelas: 'Guru Lain', target_akademik: 90 } },
  ],
  kelas: [{ id: 7, sekolah: { nama: 'SD Yaumi Fatimah Kudus', jenjang: 'SD' } }],
  nilai_bulanan: baris,
  akses_dibuka: [],
};

function buatDbPalsu() {
  const dibaca = [];                       // {tabel, eq} tiap pembacaan
  return {
    dibaca,
    from(nama) {
      const catatan = { tabel: nama, eq: [] };
      dibaca.push(catatan);
      const saring = [];
      let dari = null; let sampai = null; let tulis = false;
      let kolom = '*';
      /* Seperti PostgREST: hanya kolom yang diminta yang dikembalikan
         (relasi bersarang ber-tanda kurung dibiarkan utuh). Tanpa ini uji
         tidak bisa menangkap kolom yang bocor karena select terlalu lebar. */
      const proyeksi = (r) => {
        if (globalThis.__tanpaProyeksi?.has(nama)) return r;
        if (!kolom || kolom === '*' || /[()]/.test(kolom)) return r;
        const ambil = kolom.split(',').map((k) => k.trim());
        return Object.fromEntries(ambil.filter((k) => k in r).map((k) => [k, r[k]]));
      };
      const galat = () => (globalThis.__tabelGalat || new Set()).has(nama)
        ? { data: null, error: { code: '42P01', message: `relation "public.${nama}" does not exist` } } : null;
      const api = {
        select(k) { kolom = k ?? '*'; catatan.select = kolom; return api; },
        eq(k, v) { catatan.eq.push([k, String(v)]); saring.push((b) => String(b[k]) === String(v)); return api; },
        in(k, d) { saring.push((b) => d.map(String).includes(String(b[k]))); return api; },
        order(k) { (catatan.order ||= []).push(k); return api; },
        range(a, z) { dari = a; sampai = z; return api; },
        update() { tulis = true; return api; },
        insert() { tulis = true; return api; },
        maybeSingle() {
          const g = galat(); if (g) return Promise.resolve(g);
          const r = (tabel[nama] || []).filter((b) => saring.every((f) => f(b)));
          return Promise.resolve({ data: r[0] ? proyeksi(r[0]) : null, error: null });
        },
        then(selesai, tolak) {
          if (tulis) return Promise.resolve({ data: null, error: null }).then(selesai, tolak);
          const g = galat(); if (g) return Promise.resolve(g).then(selesai, tolak);
          let r = (tabel[nama] || []).filter((b) => saring.every((f) => f(b)));
          if (dari !== null) r = r.slice(dari, sampai + 1);
          return Promise.resolve({ data: r.map(proyeksi), error: null }).then(selesai, tolak);
        },
      };
      return api;
    },
  };
}

const { POST } = await import('../app/api/rapor/route.js');
async function panggil(token) {
  globalThis.__dbPalsu = buatDbPalsu();
  const hasil = await POST({ json: async () => ({ token, tahunAjaran: '2026-2027' }) });
  return { ...hasil, db: globalThis.__dbPalsu };
}

const h1 = await panggil('tokenUjiPrivasi');
const mentah = JSON.stringify(h1.isi);
periksa('respons 200', h1.status === 200, `status ${h1.status}`);

const semuaNamaTeman = daftarNis.filter((n) => n !== NIS_ANAK).flatMap((n) => NAMA[n].split(' '));
periksa('tidak ada NAMA teman sekelas di respons mentah', semuaNamaTeman.every((nm) => !mentah.includes(nm)),
  semuaNamaTeman.filter((nm) => mentah.includes(nm)).join(','));
periksa('tidak ada NIS siapa pun di respons (SDYFK-)', !mentah.includes('SDYFK-'));
periksa('nama anak itu sendiri ada (Aisyah)', mentah.includes('Aisyah'));

const bulanIni = h1.isi.perbandingan.Juli;
const temanSaja = bulanIni.filter((r) => !r.anak);
const anakSaja = bulanIni.filter((r) => r.anak);
periksa('semua siswa ikut dalam perbandingan (8 baris)', bulanIni.length === 8, `${bulanIni.length} baris`);
periksa('tepat satu baris bertanda anak, dan hanya ia yang bernama', anakSaja.length === 1 && anakSaja[0].label === 'Aisyah');
periksa('seluruh teman sekelas berlabel KOSONG (bukan inisial, bukan "Siswa")', temanSaja.length === 7 && temanSaja.every((r) => r.label === ''),
  JSON.stringify([...new Set(temanSaja.map((r) => r.label))]));
periksa('baris teman tidak memuat kolom pengenal apa pun (nis/nama)',
  temanSaja.every((r) => !('nis' in r) && !('nama' in r) && !('nama_lengkap' in r)), Object.keys(temanSaja[0]).join(','));
periksa('nilai teman tetap dikirim (batang tetap tergambar)', temanSaja.every((r) => typeof r.rata_b_indo === 'number'));

// Urutan dari server.
const nilaiBindo = bulanIni.map((r) => r.rata_b_indo);
const urutanNis = daftarNis.map((n) => NILAI_BINDO[n]);                 // urutan menurut NIS
const urutanNilaiNaik = [...nilaiBindo].sort((a, b) => a - b);
const urutanNilaiTurun = [...nilaiBindo].sort((a, b) => b - a);
periksa('urutan dari server BUKAN menurut NIS (nomor absen)', JSON.stringify(nilaiBindo) !== JSON.stringify(urutanNis));
periksa('urutan dari server bukan menurut nilai (tidak membocorkan peringkat)',
  JSON.stringify(nilaiBindo) !== JSON.stringify(urutanNilaiNaik) && JSON.stringify(nilaiBindo) !== JSON.stringify(urutanNilaiTurun));
const h2 = await panggil('tokenUjiPrivasi');
periksa('urutan tetap sama antar-pembukaan (grafik tidak melompat)', JSON.stringify(h2.isi.perbandingan) === JSON.stringify(h1.isi.perbandingan));
const bacaSiswa = h1.db.dibaca.filter((q) => q.tabel === 'siswa');
periksa('tabel siswa hanya dibaca untuk anak itu sendiri (bukan seluruh kelas)',
  bacaSiswa.length >= 1 && bacaSiswa.every((q) => q.eq.some(([k, v]) => k === 'nis' && v === NIS_ANAK)),
  JSON.stringify(bacaSiswa.map((q) => q.eq)));
periksa('daftar penempatan SELURUH kelas (sumber nama teman) tidak lagi dibaca',
  !h1.db.dibaca.some((q) => q.tabel === 'penempatan' && q.eq.some(([k]) => k === 'kelas_id')),
  [...new Set(h1.db.dibaca.map((q) => q.tabel))].join(', '));

const h3 = await panggil('tokenSalah');
periksa('token salah tetap ditolak 401', h3.status === 401);


/* ================================================================ C */
console.log('\n--- C. Catatan Materi di /api/rapor ---');
{
  const materi = h1.isi.materi;
  periksa('respons memuat larik materi', Array.isArray(materi), typeof materi);
  const milikA = MATERI.filter((r) => r.nis === NIS_ANAK && r.kelas_id === 7);
  periksa('materi = TEPAT baris anak itu pada kelas terpilih (jumlah sama, kelas lama tidak ikut)',
    materi.length === milikA.length, `${materi.length} dari ${milikA.length}`);
  periksa('hanya kolom yang dibutuhkan modul (tanpa nis, id, kelas_id, catatan)',
    materi.every((r) => Object.keys(r).every((k) => KOLOM_MATERI.includes(k))) && materi.every((r) => !('nis' in r) && !('catatan' in r) && !('id' in r) && !('kelas_id' in r)),
    [...new Set(materi.flatMap((r) => Object.keys(r)))].join(','));
  const mentahM = JSON.stringify(h1.isi);
  periksa('tidak ada nama materi, nilai, atau catatan milik teman sekelas, kelas lain, atau kelas lama di respons mentah',
    RAHASIA.every((k) => !mentahM.includes(k)), RAHASIA.filter((k) => mentahM.includes(k)).join(','));
  const pecahan = materi.filter((r) => r.nama_materi === 'Pecahan');
  periksa('materi bernama sama milik teman ("Pecahan" 99) tidak tercampur: hanya milik anak (55)',
    pecahan.length === 1 && pecahan[0].nilai === 55, JSON.stringify(pecahan));
  const bacaMateri = h1.db.dibaca.filter((q) => q.tabel === 'nilai_materi');
  periksa('nilai_materi dibaca ditapis kelas_id terpilih DAN nis anak itu (bukan seluruh kelas)',
    bacaMateri.length >= 1 && bacaMateri.every((q) => q.eq.some(([k, v]) => k === 'kelas_id' && v === '7') && q.eq.some(([k, v]) => k === 'nis' && v === NIS_ANAK)),
    JSON.stringify(bacaMateri.map((q) => q.eq)));
  periksa('select hanya memuat kolom modul', bacaMateri.every((q) => q.select === KOLOM_MATERI.join(', ')), bacaMateri[0]?.select);

  // Token A tidak bisa membaca kelas lain: tahun ajaran kelas 8 (milik siswa lain) jatuh kembali ke kelas A sendiri.
  globalThis.__dbPalsu = buatDbPalsu();
  const lain = await POST({ json: async () => ({ token: 'tokenUjiPrivasi', tahunAjaran: '2027-2028' }) });
  periksa('minta tahun ajaran kelas lain (8): kelas yang dilayani tetap milik A, tanpa materi kelas itu',
    lain.status === 200 && lain.isi.kelas.nama_kelas === '2A' && !JSON.stringify(lain.isi).includes('Kelas Lain') && lain.isi.materi.length === milikA.length);
  globalThis.__dbPalsu = buatDbPalsu();
  const lama = await POST({ json: async () => ({ token: 'tokenUjiPrivasi', tahunAjaran: '2025-2026' }) });
  periksa('minta tahun ajaran lama milik A sendiri (kelas 6): hanya materi A di kelas 6',
    lama.isi.kelas.nama_kelas === '1A' && lama.isi.materi.length === 1 && lama.isi.materi[0].nama_materi === 'Materi Tahun Lalu Milik A' &&
    !JSON.stringify(lama.isi).includes('Rahasia'));

  // Tabel belum ada / galat basis data / [] -> rapor identik, tanpa pesan galat.
  const tanpaMateri = (isi) => { const { materi: _, ...sisa } = isi; return JSON.stringify(sisa); };
  globalThis.__tabelGalat = new Set(['nilai_materi']);
  const galat = await panggil('tokenUjiPrivasi');
  globalThis.__tabelGalat = new Set();
  const asliMateri = tabel.nilai_materi;
  tabel.nilai_materi = [];
  const kosong = await panggil('tokenUjiPrivasi');
  tabel.nilai_materi = asliMateri;
  periksa('tabel belum ada (galat 42P01): rapor tetap 200 dengan materi []',
    galat.status === 200 && Array.isArray(galat.isi.materi) && galat.isi.materi.length === 0, `status ${galat.status}`);
  periksa('tabel kosong: materi []', kosong.status === 200 && kosong.isi.materi.length === 0);
  periksa('selain materi, isi rapor IDENTIK dengan keadaan bertabel (galat / kosong)',
    tanpaMateri(galat.isi) === tanpaMateri(h1.isi) && tanpaMateri(kosong.isi) === tanpaMateri(h1.isi));
  periksa('tidak ada pesan galat di respons saat tabel belum ada', !/relation|42P01|nilai_materi|error/i.test(JSON.stringify(galat.isi)));
  globalThis.__materiAsli = h1.isi;
  globalThis.__materiGalat = galat.isi;
}


/* ================================================================ D */
console.log('\n--- D. Fase 5: rapor tidak memuat ringkasan sekelas ---');
{
  /* Sidik jari respons /api/rapor untuk fixture di atas, diukur pada main
     SEBELUM Fase 5 (route.js tidak disentuh Fase 5). Berubahnya satu huruf
     di respons -- kolom baru, agregat kelas, urutan lain -- mengubah sidik
     jari ini. Bila perubahan itu disengaja (fase lain), perbarui angka ini
     bersama keputusan manajernya; di Fase 5 ia TIDAK BOLEH berubah. */
  const SIDIK_JARI_RESPONS = 'b50a1ad7349a0ef04855f8030d7292d0c00b44de6d1b22f2d2b17d46ebd8e28b';
  const sidik = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex');
  /* Fase 6 (F6-1) menambah SATU bidang, `kerangkaMateri`. Uji Fase 5 semula
     meminta respons identik mutlak; kini yang diminta identik KECUALI bidang
     itu. Alasannya: label materi harus dinomori dari daftar penilaian kelas,
     dan hanya server yang boleh membacanya (rapor tidak boleh membaca baris
     teman). Isi bidang baru diperiksa ketat di bagian E, jadi pelonggaran ini
     tidak membuka apa pun yang tidak diuji. Sidik jari di atas tidak berubah:
     tanpa bidang itu respons tetap byte demi byte sama dengan sebelum Fase 5. */
  const tanpaKerangka = (isi) => { const { kerangkaMateri: _, ...sisa } = isi; return sisa; };
  periksa('respons /api/rapor IDENTIK dengan sebelum Fase 5 kecuali bidang kerangkaMateri (sidik jari sha256)', sidik(tanpaKerangka(h1.isi)) === SIDIK_JARI_RESPONS, sidik(tanpaKerangka(h1.isi)));
  periksa('kunci tingkat atas respons: yang lama + kerangkaMateri, tidak ada lagi',
    Object.keys(h1.isi).sort().join() === 'anak,bulanan,kelas,kerangkaMateri,materi,perbandingan,sekolah,tahunAjaranTersedia', Object.keys(h1.isi).sort().join());
  const mentahD = JSON.stringify(h1.isi);
  periksa('respons tidak memuat agregat kelas ("dari N siswa", persentase kelas, ringkasan, sulit)',
    !/\d+ dari \d+ siswa|belum sangat baik|diperkuat|ringkasan|sekelas|sulit/i.test(mentahD), mentahD.match(/\d+ dari \d+ siswa|belum sangat baik|diperkuat|ringkasan|sekelas|sulit/i)?.[0]);
  periksa('pembacaan nilai_materi oleh rute selalu menyaring nis anak itu (tidak ada pembacaan sekelas)',
    h1.db.dibaca.filter((q) => q.tabel === 'nilai_materi').every((q) => q.eq.some(([k]) => k === 'nis')));

  /* Tak satu berkas pun di sisi orang tua merujuk kartu atau fungsinya. */
  const akar = new URL('..', import.meta.url).pathname;
  const kumpul = (dir) => readdirSync(dir).flatMap((n) => {
    const j = join(dir, n);
    return statSync(j).isDirectory() ? kumpul(j) : [j];
  });
  const berkasOrtu = [...kumpul(join(akar, 'app/rapor')), ...kumpul(join(akar, 'app/api/rapor')), join(akar, 'app/dashboard/orang-tua/page.jsx')]
    .filter((f) => /\.(jsx?|css)$/.test(f));
  const rujukan = berkasOrtu.filter((f) => /ringkasan-materi-kelas|MateriPerluDiperkuat|ringkasMateriKelas|Diperkuat Sekelas|kartuMateriKelas/.test(readFileSync(f, 'utf8')));
  periksa(`tak satu berkas rapor orang tua merujuk kartu/fungsi ringkasan sekelas (${berkasOrtu.length} berkas diperiksa)`, berkasOrtu.length >= 3 && rujukan.length === 0, rujukan.join(','));
  const modulRapor = readFileSync(join(akar, 'lib/tampil-catatan-materi.js'), 'utf8') + readFileSync(join(akar, 'lib/catatan-materi.js'), 'utf8').split('\n').filter((l) => /^import/.test(l)).join('\n');
  periksa('modul Catatan Materi yang dipakai rapor tidak mengimpor ringkasan sekelas', !/ringkasan-materi-kelas/.test(modulRapor));
}

/* ================================================================ E */
console.log('\n--- E. F6-1: kerangkaMateri di /api/rapor ---');
{
  const k = h1.isi.kerangkaMateri;
  const mentahK = JSON.stringify(k);
  periksa('kerangkaMateri berupa larik tak kosong', Array.isArray(k) && k.length > 0, typeof k);
  periksa('tiap butir HANYA berisi lima kolom: mapel, bulan, baris_sheet, nama_materi, tanggal',
    k.every((r) => Object.keys(r).sort().join() === [...LIMA_KOLOM].sort().join()),
    [...new Set(k.flatMap((r) => Object.keys(r)))].join(','));
  periksa('tidak ada nis, nilai, status, kelas_id, urutan_bulan, id, catatan di kerangka',
    k.every((r) => ['nis', 'nilai', 'status', 'kelas_id', 'urutan_bulan', 'id', 'catatan'].every((x) => !(x in r))));
  periksa('tidak ada NIS siapa pun dan tidak ada nilai teman di kerangka mentah (SDYFK-, 12, 31 sebagai nilai)',
    !mentahK.includes('SDYFK-') && !/"nilai"/.test(mentahK));
  periksa('tidak ada penghitung kelas di kerangka (kunci jumlah/siswa/persen/dinilai/hadir, "dari N siswa")',
    !k.some((r) => Object.keys(r).some((x) => /jumlah|siswa|persen|dinilai|hadir/i.test(x))) && !/\d+ dari \d+ siswa/.test(mentahK));
  periksa('kerangka memuat penilaian susulan yang anak itu TIDAK punya (dasar nomor label)',
    k.some((r) => r.nama_materi === 'Penilaian susulan kelas' && r.baris_sheet === 30 && r.mapel === 'mtk' && r.bulan === 'Agustus'));
  periksa('kerangka memuat penilaian milik anak (Pecahan, baris 7, Juli)',
    k.some((r) => r.nama_materi === 'Pecahan' && r.baris_sheet === 7 && r.mapel === 'mtk' && r.bulan === 'Juli'));
  periksa('kerangka kelas LAIN dan kelas LAMA tidak ikut (anak ditempatkan di kelas 7)',
    !mentahK.includes('Kerangka Kelas Lain') && !mentahK.includes('Kerangka Tahun Lalu'));
  periksa('tidak ada duplikat (mapel, bulan, baris_sheet) di kerangka',
    new Set(k.map((r) => `${r.mapel}|${r.bulan}|${r.baris_sheet}`)).size === k.length);

  const bacaK = h1.db.dibaca.filter((q) => q.tabel === 'kerangka_materi');
  periksa('rute membaca view kerangka_materi, bukan nilai_materi sekelas', bacaK.length === 1 &&
    h1.db.dibaca.filter((q) => q.tabel === 'nilai_materi').every((q) => q.eq.some(([kk]) => kk === 'nis')), String(bacaK.length));
  periksa('view dibaca ditapis kelas_id kelas anak itu (7)', bacaK.length === 1 && bacaK[0].eq.some(([kk, v]) => kk === 'kelas_id' && v === '7'), JSON.stringify(bacaK.map((q) => q.eq)));
  periksa('select view PERSIS lima kolom (tanpa nis/nilai/status)',
    bacaK.length === 1 && bacaK[0].select.split(',').map((x) => x.trim()).sort().join() === [...LIMA_KOLOM].sort().join(), bacaK[0]?.select);
  periksa('urutan pembacaan view menentukan (urutan_bulan, mapel, baris_sheet, ...)',
    JSON.stringify(bacaK[0]?.order?.slice(0, 3)) === JSON.stringify(['urutan_bulan', 'mapel', 'baris_sheet']), JSON.stringify(bacaK[0]?.order));

  // Pertahanan lapis dua: bila view kelak membawa kolom lain, rute tetap hanya mengirim lima.
  globalThis.__tanpaProyeksi = new Set(['kerangka_materi']);
  const bocor = await panggil('tokenUjiPrivasi');
  globalThis.__tanpaProyeksi = new Set();
  const kb = bocor.isi.kerangkaMateri;
  periksa('view yang (hipotetis) membawa nis/nilai/status: respons tetap hanya lima kolom',
    kb.length > 0 && kb.every((r) => Object.keys(r).sort().join() === [...LIMA_KOLOM].sort().join()) && !JSON.stringify(kb).includes('SDYFK-'),
    [...new Set(kb.flatMap((r) => Object.keys(r)))].join(','));

  // Minta tahun ajaran kelas lain: kerangka tetap milik kelas yang dilayani, bukan kelas 8.
  const lainK = await (async () => {
    globalThis.__dbPalsu = buatDbPalsu();
    const h = await POST({ json: async () => ({ token: 'tokenUjiPrivasi', tahunAjaran: '2027-2028' }) });
    return { ...h, db: globalThis.__dbPalsu };
  })();
  periksa('minta tahun ajaran kelas lain: kerangka kelas itu tidak terkirim',
    lainK.status === 200 && !JSON.stringify(lainK.isi.kerangkaMateri).includes('Kerangka Kelas Lain'));
  const lamaK = await (async () => {
    globalThis.__dbPalsu = buatDbPalsu();
    const h = await POST({ json: async () => ({ token: 'tokenUjiPrivasi', tahunAjaran: '2025-2026' }) });
    return { ...h, db: globalThis.__dbPalsu };
  })();
  periksa('tahun ajaran lama milik anak: kerangka kelas lama saja (kelas 6)',
    lamaK.isi.kerangkaMateri.length === 1 && lamaK.isi.kerangkaMateri[0].nama_materi === 'Kerangka Tahun Lalu', JSON.stringify(lamaK.isi.kerangkaMateri));

  // View belum ada (migrasi 011 belum dijalankan) / kosong: rapor 200, kerangkaMateri [], sisanya IDENTIK.
  globalThis.__tabelGalat = new Set(['kerangka_materi']);
  const tanpaView = await panggil('tokenUjiPrivasi');
  globalThis.__tabelGalat = new Set();
  const asliK = tabel.kerangka_materi;
  tabel.kerangka_materi = [];
  const viewKosong = await panggil('tokenUjiPrivasi');
  tabel.kerangka_materi = asliK;
  const tanpaKerangka = (isi) => { const { kerangkaMateri: _, ...sisa } = isi; return JSON.stringify(sisa); };
  periksa('view belum ada (42P01): rapor tetap 200 dengan kerangkaMateri []',
    tanpaView.status === 200 && Array.isArray(tanpaView.isi.kerangkaMateri) && tanpaView.isi.kerangkaMateri.length === 0, `status ${tanpaView.status}`);
  periksa('view kosong: kerangkaMateri []', viewKosong.status === 200 && viewKosong.isi.kerangkaMateri.length === 0);
  periksa('selain kerangkaMateri, isi rapor IDENTIK (view ada / tidak ada / kosong)',
    tanpaKerangka(tanpaView.isi) === tanpaKerangka(h1.isi) && tanpaKerangka(viewKosong.isi) === tanpaKerangka(h1.isi));
  periksa('tidak ada pesan galat di respons saat view belum ada', !/relation|42P01|kerangka_materi|error/i.test(JSON.stringify(tanpaView.isi)));
  globalThis.__tanpaView = tanpaView.isi;
}

/* ================================================================ B */
console.log('\n--- B. halaman rapor di peramban ---');
const require_ = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require_('playwright')); } catch {
  try { ({ chromium } = require_('/opt/node22/lib/node_modules/playwright')); } catch {
    console.error('Playwright tidak ditemukan.'); process.exit(2);
  }
}
const PORT = 3997;
const server = spawn('./node_modules/.bin/next', ['start', '-p', String(PORT)], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes('Ready') && r()));

try {
  const peramban = await chromium.launch();
  const konteks = await peramban.newContext({ viewport: { width: 1000, height: 1000 } });
  const page = await konteks.newPage();
  page.on('pageerror', (e) => console.log('  [pageerror]', String(e).slice(0, 200)));
  // Yang disajikan adalah respons rute sungguhan dari bagian A.
  await page.route('**/api/rapor', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(h1.isi) }));
  await page.goto(`http://127.0.0.1:${PORT}/rapor/tokenUjiPrivasi`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  const teks = await page.locator('body').innerText();
  periksa('halaman termuat tanpa galat', !teks.includes('Application error') && teks.includes('Aisyah'));
  periksa('tidak ada nama teman di halaman', semuaNamaTeman.every((nm) => !teks.includes(nm)));

  const grafik = await page.evaluate(() => {
    return [...document.querySelectorAll('.recharts-wrapper')].map((w) => {
      const batang = [...w.querySelectorAll('.recharts-bar-rectangle')].map((b) => {
        const el = b.querySelector('path, rect');
        return el ? Math.round(el.getBoundingClientRect().height) : 0;
      });
      const tikSumbu = [...w.querySelectorAll('.recharts-xAxis .recharts-cartesian-axis-tick-value')].map((t) => t.textContent.trim());
      return { batang, tikSumbu };
    }).filter((g) => g.batang.length > 0);
  });
  periksa('ada grafik perbandingan yang tergambar', grafik.length >= 3, `${grafik.length} grafik`);
  const grafikKelas = grafik.filter((g) => g.batang.length === 8);
  periksa('tiap grafik kelas menggambar 8 batang (semua teman tetap terlihat)', grafikKelas.length >= 3, grafikKelas.map((g) => g.batang.length).join(','));
  periksa('sumbu bawah hanya memuat nama anak; teman tanpa tulisan',
    grafikKelas.every((g) => g.tikSumbu.filter(Boolean).length === 1 && g.tikSumbu.filter(Boolean)[0] === 'Aisyah'),
    JSON.stringify(grafikKelas[0]?.tikSumbu));
  periksa('tiap grafik diurutkan menurut nilainya sendiri (terendah di kiri, naik ke kanan)',
    grafikKelas.every((g) => g.batang.every((t, i, a) => i === 0 || a[i - 1] <= t + 1)), JSON.stringify(grafikKelas.map((g) => g.batang)));
  periksa('urutan antar-grafik BERBEDA (satu batang tidak bisa dilacak lintas mapel)',
    new Set(grafikKelas.map((g) => g.tikSumbu.indexOf('Aisyah'))).size > 1 ||
    new Set(grafikKelas.map((g) => JSON.stringify(g.batang))).size > 1);

  // Keterangan saat batang teman disentuh: tanpa judul.
  const handles = await page.locator('.recharts-wrapper').elementHandles();
  let wadah = null;
  for (const hnd of handles) {
    const jumlah = (await hnd.$$('.recharts-bar-rectangle')).length;
    if (jumlah === 8) { wadah = hnd; break; }
  }
  periksa('grafik kelas ditemukan untuk uji keterangan batang', Boolean(wadah));
  if (wadah) {
    await wadah.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    if (process.env.SIMPAN_GAMBAR) {
      await page.screenshot({ path: `${process.env.SIMPAN_GAMBAR}/rapor-teman-kosong.png` });
    }
    const daftarBatang = await wadah.$$('.recharts-bar-rectangle');
    // Batang PERTAMA (nilai terendah, milik teman) -- bukan batang anak.
    const kotak = await daftarBatang[0].boundingBox();
    await page.mouse.move(kotak.x + kotak.width / 2 - 20, kotak.y + kotak.height / 2);
    await page.mouse.move(kotak.x + kotak.width / 2, kotak.y + kotak.height / 2, { steps: 5 });
    await page.waitForTimeout(800);
    const tip = await (await wadah.$('.recharts-tooltip-wrapper')).innerText();
    periksa('keterangan batang teman: ada nilai, tanpa nama/judul/inisial',
      /\d/.test(tip) && semuaNamaTeman.every((nm) => !tip.includes(nm)) && !tip.includes('Aisyah') && !/\b[A-Z]-\d\b/.test(tip),
      JSON.stringify(tip));
    const elJudul = await wadah.$('.recharts-tooltip-label');
    const judul = elJudul ? await elJudul.innerText() : '';
    periksa('judul keterangan batang teman kosong', judul.trim() === '', JSON.stringify(judul));
  }

  /* ---------------- C. kartu Catatan Materi di halaman orang tua ---------------- */
  console.log('\n--- C. halaman: kartu Catatan Materi ---');
  {
    const buka = async (isi, lebar = 390) => {
      const ktx = await peramban.newContext({ viewport: { width: lebar, height: 1000 } });
      const pg = await ktx.newPage();
      const salah = [];
      pg.on('pageerror', (e) => salah.push(String(e).slice(0, 160)));
      await pg.route('**/api/rapor', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(isi) }));
      await pg.goto(`http://127.0.0.1:${PORT}/rapor/tokenUjiPrivasi`, { waitUntil: 'networkidle' });
      await pg.waitForTimeout(1200);
      return { ktx, pg, salah };
    };
    const kartuMateri = (pg) => pg.locator('section').filter({ has: pg.locator('h2', { hasText: 'Catatan Materi' }) });

    const { ktx, pg, salah } = await buka(h1.isi);
    const kartu = kartuMateri(pg);
    periksa('kartu "Catatan Materi" ada (tepat satu)', (await kartu.count()) === 1);
    const urutan = await pg.evaluate(() => {
      const h = [...document.querySelectorAll('section h2')].map((e) => e.textContent.trim());
      return { akademik: h.indexOf('Capaian Akademik'), materi: h.indexOf('Catatan Materi') };
    });
    periksa('kartu tepat di bawah Capaian Akademik', urutan.akademik >= 0 && urutan.materi === urutan.akademik + 1, JSON.stringify(urutan));
    const opsi = await kartu.locator('select option').allInnerTexts();
    periksa('pilihan bulan hanya bulan berdata materi dan nilai bulanan (Juli, Agustus), bawaan = terakhir',
      opsi.join() === 'Juli,Agustus' && (await kartu.locator('select').inputValue()) === 'Agustus', opsi.join());

    // Agustus (bawaan): > 3 materi lemah -> daftar terlihat langsung; golongan baik terlipat.
    let teks = await kartu.innerText();
    const langsung = await kartu.locator('ul li').allInnerTexts();
    periksa('Agustus: butir "terlihat: true" tampil langsung sebagai daftar (4 butir lemah)',
      langsung.length >= 4 && langsung.some((t) => t.includes('Satuan volume (45)')) && teks.includes('daftarnya di bawah'), langsung.join(' | '));
    const lipat = kartu.locator('details');
    periksa('butir "terlihat: false" dalam <details> "Lihat daftar materi", tertutup',
      (await lipat.count()) === 1 && (await lipat.first().evaluate((d) => !d.open)) && (await lipat.first().locator('summary').innerText()) === 'Lihat daftar materi');
    periksa('butir terlipat (golongan baik) tidak tampak sebelum dibuka', !(await lipat.first().evaluate((d) => d.innerText.includes('Waktu (80)') && d.open)));

    // Juli: kalimat, tanpa kata "sangat kurang".
    await kartu.locator('select').selectOption('Juli');
    await pg.waitForTimeout(300);
    teks = await kartu.innerText();
    periksa('Juli: kalimat orang tua memuat materi dan angkanya ("Pecahan (55)")',
      teks.includes('Perlu pendampingan khusus: Pecahan (55)') && teks.includes('Perlu didampingi di rumah: Desimal (70)'), teks.replace(/\n+/g, ' | ').slice(0, 400));
    periksa('Juli: IPA seluruhnya tanpa nama -> tak ada kalimat IPA dan tak ada catatan guru untuk orang tua',
      !teks.includes('IPA') && !/belum diberi nama/i.test(await pg.locator('body').innerHTML()));

    const badan = await pg.locator('body').innerText();
    const html = await pg.content();
    periksa('kata "sangat kurang" TIDAK ada di halaman orang tua (teks terlihat, lipatan, maupun HTML)',
      !/sangat kurang/i.test(badan) && !/sangat kurang/i.test(html));
    periksa('"sangat kurang" tidak ada pula di respons /api/rapor yang disajikan', !/sangat kurang/i.test(JSON.stringify(h1.isi)));
    periksa('tidak ada nama/nilai materi teman, kelas lain, atau catatan guru di halaman',
      RAHASIA.every((k) => !badan.includes(k) && !html.includes(k)), RAHASIA.filter((k) => badan.includes(k) || html.includes(k)).join(','));
    periksa('Fase 5: halaman rapor TIDAK memuat kartu "Materi yang Perlu Diperkuat Sekelas" ataupun kalimat agregat kelas',
      !/Diperkuat Sekelas/i.test(badan) && !/\d+ dari \d+ siswa/.test(badan) && !/Diperkuat Sekelas|kartuMateriKelas/.test(html) &&
      (await pg.locator('section[class*="kartuMateriKelas"]').count()) === 0);
    periksa('tidak ada galat halaman', salah.length === 0, salah.join(' | '));
    await ktx.close();

    // Lebar desktop: tidak meluber.
    const d = await buka(h1.isi, 1280);
    const luap = await d.pg.evaluate(() => {
      const k = [...document.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent.trim() === 'Catatan Materi');
      const batas = k.getBoundingClientRect().right;
      return { halaman: document.documentElement.scrollWidth - window.innerWidth, dalam: [...k.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > batas + 1).length };
    });
    periksa('desktop 1280: kartu tidak meluber', luap.halaman <= 0 && luap.dalam === 0, JSON.stringify(luap));
    await d.ktx.close();
    const hp = await buka(h1.isi, 390);
    const luapHp = await hp.pg.evaluate(() => {
      const k = [...document.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent.trim() === 'Catatan Materi');
      const batas = k.getBoundingClientRect().right;
      return { halaman: document.documentElement.scrollWidth - window.innerWidth, dalam: [...k.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > batas + 1).length };
    });
    periksa('ponsel 390: kartu tidak meluber', luapHp.halaman <= 0 && luapHp.dalam === 0, JSON.stringify(luapHp));
    if (process.env.SIMPAN_GAMBAR) {
      await kartuMateri(hp.pg).scrollIntoViewIfNeeded();
      await hp.pg.screenshot({ path: `${process.env.SIMPAN_GAMBAR}/rapor-materi-390.png` });
    }
    await hp.ktx.close();

    /* F6-1: label memakai kerangka kelas. Kerangka dengan "Pecahan" susulan
       (baris 20) yang anak itu tidak punya membuat "Pecahan" miliknya
       bernomor ke-1, sama seperti di kartu teman yang ikut keduanya. Tanpa
       kerangka (view belum ada / salinan luring lama) halaman kembali
       seperti sebelum Fase 6. */
    {
      const dengan = { ...h1.isi, kerangkaMateri: [...h1.isi.kerangkaMateri,
        { mapel: 'mtk', bulan: 'Juli', baris_sheet: 20, nama_materi: 'Pecahan', tanggal: 17 }] };
      const a = await buka(dengan);
      await kartuMateri(a.pg).locator('select').selectOption('Juli');
      await a.pg.waitForTimeout(300);
      const tA = await kartuMateri(a.pg).innerText();
      periksa('kerangka dengan "Pecahan" susulan: kalimat Juli memakai "Pecahan, ke-1 (55)"',
        tA.includes('Pecahan, ke-1 (55)') && !tA.includes('Pecahan (55)'), tA.replace(/\n+/g, ' | ').slice(0, 300));
      periksa('...dan tidak ada nama atau nilai teman di halaman itu',
        RAHASIA.every((x) => !tA.includes(x)) && a.salah.length === 0);
      await a.ktx.close();
      for (const [nama, isi] of Object.entries({
        'view belum ada': globalThis.__tanpaView,
        'salinan lama tanpa kunci': (() => { const { kerangkaMateri: _, ...sisa } = h1.isi; return sisa; })(),
        'kerangka bukan larik': { ...h1.isi, kerangkaMateri: 'rusak' },
      })) {
        const b = await buka(isi);
        await kartuMateri(b.pg).locator('select').selectOption('Juli');
        await b.pg.waitForTimeout(300);
        const tB = await kartuMateri(b.pg).innerText();
        periksa(`tanpa kerangka [${nama}]: label lama ("Pecahan (55)"), kartu tetap tampil, tanpa galat`,
          tB.includes('Perlu pendampingan khusus: Pecahan (55)') && b.salah.length === 0, tB.replace(/\n+/g, ' | ').slice(0, 200));
        await b.ktx.close();
      }
    }

    // Tidak ada materi: tabel belum ada / [] / salinan lama tanpa kunci materi -> halaman identik.
    const potret = {};
    const variasi = {
      tabelBelumAda: globalThis.__materiGalat,
      kosong: { ...globalThis.__materiAsli, materi: [] },
      tanpaKunci: (() => { const { materi: _, ...sisa } = globalThis.__materiAsli; return sisa; })(),
    };
    for (const [nama, isi] of Object.entries(variasi)) {
      const v = await buka(isi);
      potret[nama] = {
        teks: await v.pg.locator('body').innerText(),
        elemen: await v.pg.evaluate(() => document.querySelectorAll('body *:not(svg *)').length),
        kartu: await kartuMateri(v.pg).count(),
        salah: v.salah,
      };
      periksa(`tanpa materi [${nama}]: tidak ada kartu, tidak ada pesan galat, tidak ada galat halaman`,
        potret[nama].kartu === 0 && !/Catatan Materi|galat|relation|nilai_materi|42P01/i.test(potret[nama].teks) && potret[nama].salah.length === 0);
      await v.ktx.close();
    }
    periksa('halaman IDENTIK antara tabel belum ada / [] / tanpa kunci materi (teks dan jumlah elemen)',
      potret.tabelBelumAda.teks === potret.kosong.teks && potret.kosong.teks === potret.tanpaKunci.teks &&
      potret.tabelBelumAda.elemen === potret.kosong.elemen && potret.kosong.elemen === potret.tanpaKunci.elemen,
      `${potret.tabelBelumAda.elemen}/${potret.kosong.elemen}/${potret.tanpaKunci.elemen} elemen`);

    // Materi ada tetapi nilai bulanan mapel itu kosong -> kartu mapel itu tidak muncul; mapel lain tetap.
    const tanpaRata = JSON.parse(JSON.stringify(globalThis.__materiAsli));
    tanpaRata.bulanan.forEach((b) => { if (b.bulan === 'Juli') b.rata_mtk = null; });
    const tr = await buka(tanpaRata);
    await kartuMateri(tr.pg).locator('select').selectOption('Juli');
    await tr.pg.waitForTimeout(300);
    const teksTr = await kartuMateri(tr.pg).innerText();
    periksa('Juli: nilai bulanan Matematika kosong -> kalimat Matematika hilang, B. Indonesia tetap',
      teksTr.includes('B. Indonesia bulan Juli') && !teksTr.includes('Matematika'), teksTr.replace(/\n+/g, ' | ').slice(0, 300));
    await tr.ktx.close();
    const semuaKosong = JSON.parse(JSON.stringify(globalThis.__materiAsli));
    semuaKosong.bulanan.forEach((b) => { b.rata_b_indo = null; b.rata_mtk = null; b.rata_ipa = null; });
    const sk = await buka(semuaKosong);
    periksa('seluruh nilai bulanan kosong -> seluruh kartu tidak dirender', (await kartuMateri(sk.pg).count()) === 0);
    await sk.ktx.close();
  }
  await peramban.close();
} finally {
  server.kill();
}

console.log(gagal ? `\n${gagal} pemeriksaan GAGAL` : '\nSeluruh pemeriksaan lolos.');
process.exit(gagal ? 1 : 0);

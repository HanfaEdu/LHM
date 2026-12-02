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
 * Tidak menyentuh Supabase.
 */
import { spawn } from 'node:child_process';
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

const tabel = {
  akses_ortu: [{ nis: NIS_ANAK, token: 'tokenUjiPrivasi', pin_hash: null, aktif: true }],
  siswa: daftarNis.map((nis) => ({ nis, nama_lengkap: NAMA[nis], nama_panggilan: NAMA[nis].split(' ')[0] })),
  penempatan: [{ nis: NIS_ANAK, kelas_id: 7, kelas: KELAS }],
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
      const api = {
        select() { return api; },
        eq(k, v) { catatan.eq.push([k, String(v)]); saring.push((b) => String(b[k]) === String(v)); return api; },
        in(k, d) { saring.push((b) => d.map(String).includes(String(b[k]))); return api; },
        order() { return api; },
        range(a, z) { dari = a; sampai = z; return api; },
        update() { tulis = true; return api; },
        insert() { tulis = true; return api; },
        maybeSingle() {
          const r = (tabel[nama] || []).filter((b) => saring.every((f) => f(b)));
          return Promise.resolve({ data: r[0] ?? null, error: null });
        },
        then(selesai, tolak) {
          if (tulis) return Promise.resolve({ data: null, error: null }).then(selesai, tolak);
          let r = (tabel[nama] || []).filter((b) => saring.every((f) => f(b)));
          if (dari !== null) r = r.slice(dari, sampai + 1);
          return Promise.resolve({ data: r, error: null }).then(selesai, tolak);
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
  periksa('tiap grafik diurutkan menurut nilainya sendiri (tertinggi di kiri)',
    grafikKelas.every((g) => g.batang.every((t, i, a) => i === 0 || a[i - 1] >= t - 1)), JSON.stringify(grafikKelas.map((g) => g.batang)));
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
    // Batang TERAKHIR (nilai terendah, milik teman) -- bukan batang anak.
    const kotak = await daftarBatang[daftarBatang.length - 1].boundingBox();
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
  await peramban.close();
} finally {
  server.kill();
}

console.log(gagal ? `\n${gagal} pemeriksaan GAGAL` : '\nSeluruh pemeriksaan lolos.');
process.exit(gagal ? 1 : 0);

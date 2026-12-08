/**
 * Pembuat tangkapan layar Catatan Materi untuk Gerbang C
 * (RENCANA_CATATAN_MATERI 13.8).
 *
 *     node scripts/buat-tangkapan-catatan-materi.mjs [folder-keluaran]
 *     (butuh: next build lebih dulu; bawaan folder: docs/tangkapan-fase3)
 *
 * Halaman JADI (next start) dijalankan dengan fixture sintetis dari
 * fixture-catatan-materi.mjs: siswa bersih (Aisyah), materi lemah (Bilal),
 * izin (Citra), dan lebih dari 3 materi lemah (Danish). Supabase dan
 * /api/rapor dicegat dan dijawab data contoh; tidak ada data nyata.
 *
 * Yang dihasilkan, pada ponsel 390 dan desktop 1280, skala 2:
 *   rapor-{siswa}-{lebar}.png        kartu Catatan Materi di rapor orang tua
 *   rapor-penuh-danish-390.png       halaman rapor utuh (letak kartu)
 *   telusur-{peran}-{siswa}-{lebar}.png   kartu di Telusur Satu Siswa
 *   pendampingan-{peran}-{lebar}.png      daftar Perlu Pendampingan
 *   cetak-rapor-danish-halaman-N.png      hasil cetak rapor (PDF -> PNG)
 *   cetak-siswa-danish-halaman-N.png      hasil cetak Telusur siswa
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { KELAS_ID, NIS, barisMateriDasar, beriId, rataBulanan } from './fixture-catatan-materi.mjs';

const require_ = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require_('playwright')); } catch {
  try { ({ chromium } = require_('/opt/node22/lib/node_modules/playwright')); } catch {
    console.error('Playwright tidak ditemukan.'); process.exit(2);
  }
}

const KELUAR = resolve(process.argv[2] || 'docs/tangkapan-fase3');
mkdirSync(KELUAR, { recursive: true });
const PORT = 3981;
const ASAL = `http://127.0.0.1:${PORT}`;

const NAMA = [
  ['Aisyah Nur Fadhilah', 'Aisyah'], ['Bilal Arkan Pratama', 'Bilal'], ['Citra Ayu Lestari', 'Citra'],
  ['Danish Fahri Ramadhan', 'Danish'], ['Elvira Zahra Putri', 'Elvira'], ['Faiz Abdurrahman', 'Faiz'],
  ['Ghina Salsabila', 'Ghina'], ['Hafizh Nur Iman', 'Hafizh'], ['Ilham Maulana Yusuf', 'Ilham'],
  ['Jasmine Aulia Rahma', 'Jasmine'],
];
const siswa = NAMA.map(([lengkap, panggilan], i) => ({ nis: `SDYFK-${281 + i}`, nama_lengkap: lengkap, nama_panggilan: panggilan }));
const BULAN3 = ['Juli', 'Agustus', 'September'];
const BULAN12 = ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni'];
const materiSemua = beriId(barisMateriDasar());
const KOLOM = ['mapel', 'baris_sheet', 'bulan', 'tanggal', 'nama_materi', 'nilai', 'status'];

const nilaiBulanan = siswa.flatMap((s, i) => BULAN3.map((bulan, b) => ({
  id: i * 3 + b + 1, nis: s.nis, kelas_id: KELAS_ID, bulan, urutan_bulan: b + 1,
  ...rataBulanan(s.nis, bulan),
  target_tahfidz: 4 + b, capaian_tahfidz: 4 + b + (i % 3), target_tahsin: 3 + b, capaian_tahsin: 3 + b + (i % 4),
})));

const TABEL = {
  users_access: { email: 'guru@contoh.sch.id', nama: 'Siti Masruroh, S.Pd.', role: null, nama_kelas: '2A' },
  sekolah: [{ id: 1, kode: 'SDYFK', nama: 'SD Contoh Sintetis', area: 'Area Uji', jenjang: 'SD', link_lhm: 'https://contoh.invalid/' }],
  kelas: [{ id: KELAS_ID, tahun_ajaran: '2026-2027', nama_kelas: '2A', wali_kelas: 'Siti Masruroh, S.Pd.', target_akademik: 90 }],
  penempatan: siswa.map((s) => ({ nis: s.nis, siswa: s })),
  nilai_bulanan: nilaiBulanan,
};

/** Jawaban /api/rapor untuk satu anak: hanya baris materi anak itu, kolom modul saja. */
function jawabanRapor(nis) {
  const anak = siswa.find((s) => s.nis === nis);
  return {
    anak: { nama_lengkap: anak.nama_lengkap, nama_panggilan: anak.nama_panggilan },
    sekolah: { nama: 'SD Contoh Sintetis', jenjang: 'SD' },
    kelas: { nama_kelas: '2A', wali_kelas: 'Siti Masruroh, S.Pd.', tahun_ajaran: '2026-2027', target_akademik: 90 },
    tahunAjaranTersedia: ['2026-2027'],
    bulanan: BULAN12.map((bulan, i) => (i < 3
      ? { bulan, ...rataBulanan(nis, bulan), target_akademik: 90, target_tahfidz: 4 + i, capaian_tahfidz: 4 + i, nama_tahfidz: 'Al Falaq', target_tahsin: 3 + i, capaian_tahsin: 3 + i, nama_tahsin: 'Fathah' }
      : { bulan, rata_b_indo: null, rata_mtk: null, rata_ipa: null, target_akademik: 90, target_tahfidz: null, capaian_tahfidz: null, nama_tahfidz: null, target_tahsin: null, capaian_tahsin: null, nama_tahsin: null })),
    perbandingan: Object.fromEntries(BULAN3.map((bulan, i) => [bulan,
      siswa.slice(0, 6).map((s, j) => ({
        label: s.nis === nis ? anak.nama_panggilan : '', anak: s.nis === nis,
        ...rataBulanan(s.nis, bulan),
        target_tahfidz: 4 + i, capaian_tahfidz: 4 + i + (j % 3), target_tahsin: 3 + i, capaian_tahsin: 3 + i + (j % 2),
      }))])),
    materi: materiSemua.filter((r) => r.nis === nis).map((r) => Object.fromEntries(KOLOM.map((k) => [k, r[k]]))),
  };
}

function jalankanServer() {
  const anak = spawn('./node_modules/.bin/next', ['start', '-p', String(PORT)], { cwd: process.cwd(), env: { ...process.env, NODE_ENV: 'production' }, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((selesai, gagal) => {
    const batas = setTimeout(() => gagal(new Error('server tidak siap')), 30000);
    anak.stdout.on('data', (d) => { if (/Ready|started server/.test(String(d))) { clearTimeout(batas); selesai(anak); } });
    anak.stderr.on('data', (d) => process.stderr.write(String(d)));
  });
}

async function halamanDasbor(konteks, peran) {
  const page = await konteks.newPage();
  await page.route('**/*.supabase.co/**', async (rute) => {
    const url = new URL(rute.request().url());
    const tabel = url.pathname.split('/').pop();
    let isi = tabel === 'nilai_materi' ? materiSemua : TABEL[tabel];
    if (tabel === 'users_access') isi = { ...TABEL.users_access, role: peran };
    if (isi === undefined) isi = [];
    if (tabel === 'nilai_materi') {
      for (const [k, v] of url.searchParams.entries()) if (v.startsWith('eq.')) isi = isi.filter((r) => String(r[k]) === v.slice(3));
      const dari = Number(url.searchParams.get('offset') || 0);
      isi = isi.slice(dari, dari + Number(url.searchParams.get('limit') || isi.length));
    }
    const tunggal = (rute.request().headers().accept || '').includes('pgrst.object');
    await rute.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-99/*' }, body: JSON.stringify(tunggal && Array.isArray(isi) ? isi[0] ?? null : isi) });
  });
  await page.addInitScript(() => {
    localStorage.setItem('sb-placeholder-project-auth-token', JSON.stringify({
      access_token: 'uji', token_type: 'bearer', refresh_token: 'uji', expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 365,
      user: { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'guru@contoh.sch.id', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
    }));
  });
  return page;
}

const pdfKePng = (pdf, awalan) => {
  execFileSync('pdftoppm', ['-r', '70', '-png', pdf, join(KELUAR, awalan)]);
  // pdftoppm menamai awalan-N.png (atau awalan-0N.png); seragamkan menjadi "-halaman-N".
  for (const f of readdirSync(KELUAR).filter((x) => x.startsWith(`${awalan}-`) && !x.includes('halaman'))) {
    const n = Number(/-(\d+)\.png$/.exec(f)[1]);
    execFileSync('mv', [join(KELUAR, f), join(KELUAR, `${awalan}-halaman-${n}.png`)]);
  }
};

for (const f of readdirSync(KELUAR)) if (/\.png$/.test(f)) rmSync(join(KELUAR, f));
const server = await jalankanServer();
const peramban = await chromium.launch();
const dir = join(tmpdir(), `tangkapan-${process.pid}`);
mkdirSync(dir, { recursive: true });

try {
  for (const lebar of [390, 1280]) {
    const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 }, deviceScaleFactor: 2 });

    /* ---- Rapor orang tua ---- */
    for (const [kunci, nis] of [['aisyah', NIS.aisyah], ['bilal', NIS.bilal], ['citra', NIS.citra], ['danish', NIS.danish]]) {
      const page = await konteks.newPage();
      await page.route('**/api/rapor', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(jawabanRapor(nis)) }));
      await page.goto(`${ASAL}/rapor/token-sintetis`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      const kartu = page.locator('section').filter({ has: page.locator('h2', { hasText: 'Catatan Materi' }) });
      await kartu.locator('select').selectOption('Juli');
      await page.waitForTimeout(400);
      await kartu.screenshot({ path: join(KELUAR, `rapor-${kunci}-${lebar}.png`) });
      if (kunci === 'danish') {
        await kartu.locator('select').selectOption('Juli');
        await page.screenshot({ path: join(KELUAR, `rapor-penuh-danish-${lebar}.png`), fullPage: false });
        if (lebar === 390) {
          // Cetak rapor: Danish, Juli.
          await page.emulateMedia({ media: 'print' });
          await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
          const pdf = join(dir, 'rapor-danish.pdf');
          await page.pdf({ path: pdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
          pdfKePng(pdf, 'cetak-rapor-danish');
        }
      }
      await page.close();
    }

    /* ---- Telusur dan Perlu Pendampingan (wali kelas dan kepala sekolah) ---- */
    for (const [peran, jalur] of [['wali_kelas', '/dashboard/wali-kelas'], ['kepala_sekolah', '/dashboard/kepala-sekolah']]) {
      const berkas = peran.replace('_', '-');
      const page = await halamanDasbor(konteks, peran);
      await page.goto(`${ASAL}${jalur}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      await page.locator('[class*="barisPenyaring"] select').filter({ has: page.locator('option', { hasText: 'Juli' }) }).first().selectOption('Juli');
      await page.waitForTimeout(700);
      if (peran === 'kepala_sekolah') { await page.locator('table button').first().click(); await page.waitForTimeout(500); }
      await page.locator('section[class*="kartuTindak"]').screenshot({ path: join(KELUAR, `pendampingan-${berkas}-${lebar}.png`) });
      const bagian = page.locator('section[class*="bagianTelusur"]');
      if (peran === 'kepala_sekolah') { await bagian.locator('select').first().selectOption(String(KELAS_ID)); await page.waitForTimeout(300); }
      const sel = bagian.locator('select').filter({ has: page.locator('option', { hasText: 'pilih siswa' }) }).first();
      for (const [kunci, nis] of [['bilal', NIS.bilal], ['citra', NIS.citra], ['danish', NIS.danish]]) {
        await sel.selectOption(nis);
        await page.waitForTimeout(900);
        const kartu = bagian.locator('[class*="catatanMateri"]');
        if (kunci === 'danish') await kartu.locator('summary').first().click();
        await kartu.screenshot({ path: join(KELUAR, `telusur-${berkas}-${kunci}-${lebar}.png`) });
      }
      if (peran === 'wali_kelas' && lebar === 390) {
        // Cetak Telusur siswa (Danish): tombol "Cetak Laporan Siswa".
        await sel.selectOption(NIS.danish);
        await page.waitForTimeout(900);
        await page.evaluate(() => { window.__p = false; window.print = () => { window.__p = true; }; });
        await page.getByRole('button', { name: 'Cetak Laporan Siswa' }).click();
        await page.waitForFunction(() => window.__p === true);
        await page.emulateMedia({ media: 'print' });
        const pdf = join(dir, 'siswa-danish.pdf');
        await page.pdf({ path: pdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
        pdfKePng(pdf, 'cetak-siswa-danish');
      }
      await page.close();
    }
    await konteks.close();
  }
} finally {
  await peramban.close();
  server.kill('SIGTERM');
}
console.log(`Tangkapan layar ditulis ke ${KELUAR}:`);
console.log(readdirSync(KELUAR).filter((f) => f.endsWith('.png')).sort().map((f) => `  ${f}`).join('\n'));

/**
 * Pembuat tangkapan layar "Materi yang Perlu Diperkuat Sekelas" (Fase 5)
 * untuk Gerbang D (RENCANA_CATATAN_MATERI 14.5).
 *
 *     node scripts/buat-tangkapan-materi-sekelas.mjs [folder-keluaran]
 *     (butuh: next build lebih dulu; bawaan folder: docs/tangkapan-fase5)
 *
 * Halaman JADI (next start) dijalankan dengan fixture sintetis kelas 24
 * siswa (fixture-catatan-materi.mjs, barisMateriSekelas). Supabase dicegat
 * dan dijawab data contoh; tidak ada data nyata, tidak ada permintaan keluar.
 *
 * Yang dihasilkan, pada ponsel 390 dan desktop 1280, skala 2:
 *   sekelas-{peran}-{lebar}.png          kartu saja, lipatan tertutup
 *   sekelas-{peran}-{lebar}-terbuka.png  kartu saja, "Lihat 4 lainnya" dibuka
 *   sekelas-{peran}-{lebar}-konteks.png  Perlu Pendampingan dan kartu tepat di bawahnya
 *   sekelas-{peran}-{lebar}-agustus.png  bulan Agustus (isi lain, tanpa sisa Juli)
 *   cetak-bulanan-wali-kelas-halaman-N.png  hasil cetak laporan bulanan (kartu tidak ada)
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { KELAS_ID, barisMateriSekelas, beriId, nisKelas, rataBulanan } from './fixture-catatan-materi.mjs';

const require_ = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require_('playwright')); } catch {
  try { ({ chromium } = require_('/opt/node22/lib/node_modules/playwright')); } catch {
    console.error('Playwright tidak ditemukan.'); process.exit(2);
  }
}

const KELUAR = resolve(process.argv[2] || 'docs/tangkapan-fase5');
mkdirSync(KELUAR, { recursive: true });
const PORT = 3983;
const ASAL = `http://127.0.0.1:${PORT}`;

const PANGGILAN = ['Aisyah', 'Bilal', 'Citra', 'Danish', 'Elvira', 'Faiz', 'Ghina', 'Hafizh', 'Ilham', 'Jasmine', 'Kaisar', 'Laila',
  'Malika', 'Naufal', 'Olivia', 'Putra', 'Qonita', 'Rasyid', 'Salma', 'Taufik', 'Ulya', 'Vino', 'Wardah', 'Yusuf'];
const siswa = PANGGILAN.map((p, i) => ({ nis: nisKelas(i), nama_lengkap: `${p} Sintetis`, nama_panggilan: p }));
const BULAN3 = ['Juli', 'Agustus', 'September'];
const materi = beriId(barisMateriSekelas());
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
    let isi = tabel === 'nilai_materi' ? materi : TABEL[tabel];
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

const pilihBulan = async (page, bulan) => {
  await page.locator('[class*="barisPenyaring"] select').filter({ has: page.locator('option', { hasText: 'Juli' }) }).first().selectOption(bulan);
  await page.waitForTimeout(800);
};

for (const f of readdirSync(KELUAR)) if (/\.png$/.test(f)) rmSync(join(KELUAR, f));
const server = await jalankanServer();
const peramban = await chromium.launch();
const dir = join(tmpdir(), `tangkapan-sekelas-${process.pid}`);
mkdirSync(dir, { recursive: true });

try {
  for (const lebar of [390, 1280]) {
    const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 }, deviceScaleFactor: 2 });
    for (const [peran, jalur] of [['wali_kelas', '/dashboard/wali-kelas'], ['kepala_sekolah', '/dashboard/kepala-sekolah']]) {
      const berkas = peran.replace('_', '-');
      const page = await halamanDasbor(konteks, peran);
      await page.goto(`${ASAL}${jalur}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      await pilihBulan(page, 'Juli');
      if (peran === 'kepala_sekolah') { await page.locator('table button').first().click(); await page.waitForTimeout(600); }
      const kartu = page.locator('section[class*="kartuMateriKelas"]');
      const tindak = page.locator('section[class*="kartuTindak"]');

      // Perlu Pendampingan + kartu di bawahnya, dipotret satu bingkai.
      await tindak.scrollIntoViewIfNeeded();
      const kt = await tindak.boundingBox();
      const kk = await kartu.boundingBox();
      await page.screenshot({
        path: join(KELUAR, `sekelas-${berkas}-${lebar}-konteks.png`), fullPage: true,
        clip: { x: 0, y: kt.y + (await page.evaluate(() => window.scrollY)), width: lebar, height: kk.y + kk.height - kt.y + 8 },
      });
      await kartu.screenshot({ path: join(KELUAR, `sekelas-${berkas}-${lebar}.png`) });
      await kartu.locator('details summary').click();
      await page.waitForTimeout(250);
      await kartu.screenshot({ path: join(KELUAR, `sekelas-${berkas}-${lebar}-terbuka.png`) });
      await pilihBulan(page, 'Agustus');
      await kartu.screenshot({ path: join(KELUAR, `sekelas-${berkas}-${lebar}-agustus.png`) });

      if (peran === 'wali_kelas' && lebar === 390) {
        await pilihBulan(page, 'Juli');
        await page.emulateMedia({ media: 'print' });
        await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
        const pdf = join(dir, 'bulanan.pdf');
        await page.pdf({ path: pdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
        execFileSync('pdftoppm', ['-r', '60', '-png', pdf, join(KELUAR, 'cetak-bulanan-wali-kelas')]);
        for (const f of readdirSync(KELUAR).filter((x) => x.startsWith('cetak-bulanan-wali-kelas-') && !x.includes('halaman'))) {
          const n = Number(/-(\d+)\.png$/.exec(f)[1]);
          execFileSync('mv', [join(KELUAR, f), join(KELUAR, `cetak-bulanan-wali-kelas-halaman-${n}.png`)]);
        }
        const teks = execFileSync('pdftotext', [pdf, '-'], { encoding: 'utf8' });
        console.log(`Cetak bulanan: "Diperkuat Sekelas" ada di PDF? ${teks.includes('Diperkuat Sekelas')} · "Perlu Pendampingan" ada? ${teks.includes('Perlu Pendampingan')}`);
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

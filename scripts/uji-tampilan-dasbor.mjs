/**
 * Pemeriksaan Fase 6 -- tampilan dasbor yang lebih profesional dan dinamis.
 *
 *     node scripts/uji-tampilan-dasbor.mjs      (butuh: next build lebih dulu)
 *
 *   A. Fungsi murni di lib/statistik.js: tingkat status, selisih angka
 *      kunci, ringkasan, tren ketuntasan lintas kelas.
 *   B. Dasbor kepala sekolah dan wali kelas di peramban (SD): angka kunci
 *      dan selisihnya, titik status, baris fokus, kepala kolom lengket,
 *      tren, kerangka memuat, layar galat dengan "Coba lagi".
 *   C. Playgroup: tren dan ubin TIDAK memuat mapel yang tidak dinilai di PG.
 *   D. Kertas: kartu baru tercetak di laporan bulanan, tidak di laporan
 *      siswa, dan titik status tidak dibuang peramban.
 *   E. Fon dimuat dari domain sendiri (next/font), bukan Google Fonts.
 *   H. Materi yang Perlu Diperkuat Sekelas (Fase 5): kartu di dasbor wali
 *      kelas dan kepala sekolah (390 dan 1280), tepat di bawah Perlu
 *      Pendampingan; tidak tampil sama sekali pada [] / tabel belum ada /
 *      koneksi putus / PG / kurang dari 5 siswa dinilai / bulan tanpa materi
 *      sulit; ganti bulan tanpa sisa bulan lama (jawaban ditahan).
 *   G. Catatan Materi (Fase 3): fungsi murni lib/tampil-catatan-materi.js,
 *      kartu di Telusur Satu Siswa, alasan materi di Perlu Pendampingan,
 *      syarat tampil, tabel belum ada / galat / [] = halaman identik,
 *      muat malas, pembacaan > 1.000 baris, ponsel 390 dan desktop 1280.
 *
 * Supabase digantikan tanggapan tiruan; tidak ada permintaan yang keluar.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import {
  KELAS_ID, NIS as NIS_M, NAMA_PANJANG, barisMateriDasar, barisMateriSekelas, beriId, penilaianKelas, rataBulanan,
} from './fixture-catatan-materi.mjs';

/* Playwright bukan kebergantungan proyek ini -- ia hanya alat uji, dan
   memasukkannya ke package.json akan menyeret unduhan peramban ke tiap
   pemasangan. Diambil dari pemasangan global kalau ada. */
const require_ = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require_('playwright'));
} catch {
  try {
    ({ chromium } = require_('/opt/node22/lib/node_modules/playwright'));
  } catch {
    console.error('Playwright tidak ditemukan. Pasang dengan: npm i -g playwright');
    process.exit(2);
  }
}

const PORT = 3989;
const ASAL = `http://127.0.0.1:${PORT}`;
const keluaran = mkdtempSync(join(tmpdir(), 'tampilan-'));

/* ----------------------------------------------------------------
   Data contoh
   ---------------------------------------------------------------- */
const NAMA = [
  ['Aisyah Nur Fadhilah', 'Aisyah'], ['Bilal Arkan Pratama', 'Bilal'],
  ['Citra Ayu Lestari', 'Citra'], ['Danish Fahri Ramadhan', 'Danish'],
  ['Elvira Zahra Putri', 'Elvira'], ['Faiz Abdurrahman', 'Faiz'],
  ['Ghina Salsabila', 'Ghina'], ['Hafizh Nur Iman', 'Hafizh'],
  ['Ilham Maulana Yusuf', 'Ilham'], ['Jasmine Aulia Rahma', 'Jasmine'],
  ['Kaisar Rizky Pratama', 'Kaisar'], ['Laila Khairunnisa', 'Laila'],
  ['Malika Syifa Ramadhani', 'Malika'], ['Naufal Adi Wijaya', 'Naufal'],
  ['Olivia Nadhira Putri', 'Olivia'], ['Putra Bagas Nugroho', 'Putra'],
  ['Qonita Hasna Amira', 'Qonita'], ['Rasyid Hamzah Alfarizi', 'Rasyid'],
  ['Salma Kirana Dewi', 'Salma'], ['Taufik Hidayat Nugraha', 'Taufik'],
  ['Ulya Nabila Rahmadani', 'Ulya'], ['Vino Aditya Pramana', 'Vino'],
  ['Wardah Aisyah Zahrani', 'Wardah'], ['Yusuf Ibrahim Alkhalifi', 'Yusuf'],
];
const BULAN = ['Juli', 'Agustus', 'September'];

const siswa = NAMA.map(([lengkap, panggilan], i) => ({
  nis: `SDYFK-${281 + i}`,
  nama_lengkap: lengkap,
  nama_panggilan: panggilan,
}));

// Angka dibuat dari rumus, bukan acak: dua jalannya harus menghasilkan
// halaman yang sama persis, kalau tidak perbandingan antar-jalan tidak
// berarti apa-apa.
const nilai = [];
siswa.forEach((s, i) => {
  BULAN.forEach((bulan, b) => {
    nilai.push({
      id: nilai.length + 1,
      nis: s.nis,
      kelas_id: 1,
      bulan,
      urutan_bulan: b + 1,
      rata_b_indo: 74 + ((i * 7 + b * 3) % 26),
      rata_mtk: 70 + ((i * 11 + b * 5) % 30),
      rata_ipa: i % 9 === 4 && b === 2 ? null : 78 + ((i * 5 + b * 2) % 22),
      target_tahfidz: 4 + b,
      capaian_tahfidz: 3 + b + (i % 3),
      target_tahsin: 3 + b,
      capaian_tahsin: 2 + b + (i % 4),
    });
  });
});

const TABEL = {
  users_access: {
    email: 'guru@contoh.sch.id',
    nama: 'Siti Masruroh, S.Pd.',
    role: null, // diisi per halaman di bawah
    nama_kelas: '2A',
  },
  sekolah: [{
    id: 1, kode: 'SDYFK', nama: 'SD Yaumi Fatimah Kudus',
    area: 'Pati Raya', jenjang: 'SD',
    link_lhm: 'https://laporan-akademik.vercel.app/',
  }],
  kelas: [{
    id: 1, tahun_ajaran: '2026-2027', nama_kelas: '2A',
    wali_kelas: 'Siti Masruroh, S.Pd.', target_akademik: 90,
  }],
  penempatan: siswa.map((s) => ({ nis: s.nis, siswa: s })),
  nilai_bulanan: nilai,
};

/* ----------------------------------------------------------------
   Server
   ---------------------------------------------------------------- */
function jalankanServer() {
  const anak = spawn('./node_modules/.bin/next', ['start', '-p', String(PORT)], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((selesai, gagal) => {
    const batas = setTimeout(() => gagal(new Error('server tidak siap')), 30000);
    anak.stdout.on('data', (d) => {
      if (String(d).includes('Ready') || String(d).includes('started server')) {
        clearTimeout(batas);
        selesai(anak);
      }
    });
    anak.stderr.on('data', (d) => process.stderr.write(String(d)));
  });
}

/* ----------------------------------------------------------------
   Pemeriksaan
   ---------------------------------------------------------------- */
let gagal = 0;
function periksa(nama, syarat, keterangan = '') {
  if (!syarat) gagal += 1;
  console.log(`${syarat ? 'OK   ' : 'GAGAL'} ${nama}${keterangan ? ` — ${keterangan}` : ''}`);
}

/* Tiruan tabel nilai_materi. Mode (globalThis.__modeMateri):
     'kosong'  -> []                      (tabel ada, belum terisi)
     'galat'   -> 404 "relation ... does not exist" (migrasi 010 belum jalan)
     'putus'   -> koneksi diputus
     'data'    -> globalThis.__dataMateri, ditapis eq.* dan offset/limit seperti PostgREST
   Setiap permintaan dicatat di globalThis.__logMateri untuk uji muat-malas. */
globalThis.__logMateri = [];
async function jawabMateri(rute, url) {
  const q = url.searchParams;
  globalThis.__logMateri.push(Object.fromEntries(q.entries()));
  const mode = globalThis.__modeMateri || 'kosong';
  /* Penahan jawaban (uji jawaban terlambat): permintaan yang cocok dengan
     globalThis.__tahan = { cocok: (q) => boolean, gerbang: Promise } baru
     dijawab setelah `gerbang` dilepas. Permintaan yang ditahan dicatat di
     __tahan.tertahan supaya uji tahu bahwa penahannya sungguh terjadi. */
  const tahan = globalThis.__tahan;
  if (tahan && tahan.cocok(Object.fromEntries(q.entries()))) {
    tahan.tertahan = (tahan.tertahan || 0) + 1;
    await tahan.gerbang;
  }
  /* F6-1: permintaan KERANGKA (lima kolom, tanpa nilai/status) bisa digagalkan
     tersendiri, supaya uji dapat membuktikan kartu tetap tampil dan memakai
     label lama bila hanya kerangkanya yang gagal dimuat. */
  const kerangka = !String(q.get('select') || '').includes('nilai');
  if (kerangka && globalThis.__gagalKerangka) { await rute.abort(); return; }
  if (mode === 'putus') { await rute.abort(); return; }
  if (mode === 'galat') {
    await rute.fulfill({ status: 404, contentType: 'application/json',
      body: JSON.stringify({ code: '42P01', message: 'relation "public.nilai_materi" does not exist' }) });
    return;
  }
  let data = mode === 'data' ? (globalThis.__dataMateri || []) : [];
  for (const [k, v] of q.entries()) {
    if (v.startsWith('eq.')) data = data.filter((r) => String(r[k]) === v.slice(3));
  }
  const dari = Number(q.get('offset') || 0);
  const batas = q.get('limit') ? Number(q.get('limit')) : data.length;
  await rute.fulfill({ status: 200, contentType: 'application/json',
    headers: { 'content-range': '0-99/*' }, body: JSON.stringify(data.slice(dari, dari + batas)) });
}

async function siapkanHalaman(konteks, peran) {
  const page = await konteks.newPage();

  // Seluruh lalu lintas Supabase dicegat. Tidak ada satu permintaan pun
  // yang benar-benar keluar.
  await page.route('**/*.supabase.co/**', async (rute) => {
    const url = new URL(rute.request().url());
    const tabel = url.pathname.split('/').pop();
    if (tabel === 'nilai_materi') { await jawabMateri(rute, url); return; }
    let isi = TABEL[tabel];
    if (tabel === 'users_access') isi = { ...TABEL.users_access, role: peran };
    if (isi === undefined) isi = [];
    // maybeSingle()/single() meminta objek tunggal, bukan larik.
    // Untuk menguji kerangka memuat dan layar galat.
    if (tabel === 'nilai_bulanan' && globalThis.__tunda) await new Promise((r) => setTimeout(r, globalThis.__tunda));
    if (tabel === 'kelas' && globalThis.__gagal) {
      await rute.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Koneksi putus' }) });
      return;
    }
    const tunggal = (rute.request().headers()['accept'] || '').includes('pgrst.object');
    const badan = tunggal && Array.isArray(isi) ? isi[0] ?? null : isi;
    await rute.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'content-range': '0-99/*' },
      body: JSON.stringify(badan),
    });
  });

  await page.addInitScript(() => {
    const sesi = {
      access_token: 'uji', token_type: 'bearer', refresh_token: 'uji',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 365,
      user: {
        id: '00000000-0000-0000-0000-000000000001',
        aud: 'authenticated', role: 'authenticated',
        email: 'guru@contoh.sch.id',
        app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z',
      },
    };
    localStorage.setItem('sb-placeholder-project-auth-token', JSON.stringify(sesi));
  });

  return page;
}


import {
  TINGKAT_KETUNTASAN,
  angkaKunci,
  selisihAngka,
  susunRingkasan,
  tingkatKetuntasan,
  trenKetuntasan,
  mapelUntuk,
  peringatanDini,
} from '../lib/statistik.js';
import { ringkasMateriKelas } from '../lib/ringkasan-materi-kelas.js';
import {
  KARTU_KOSONG,
  alasanDenganMateri,
  bulanKartuMateri,
  susunKartuMateri,
} from '../lib/tampil-catatan-materi.js';

/* ================================================================ A */
console.log('\n--- A. fungsi murni ---');
{
  periksa('90 -> Baik', tingkatKetuntasan(90).kunci === 'baik');
  periksa('89 -> Perlu dipantau', tingkatKetuntasan(89).kunci === 'dipantau');
  periksa('75 -> Perlu dipantau; 74 -> Perlu perhatian', tingkatKetuntasan(75).kunci === 'dipantau' && tingkatKetuntasan(74).kunci === 'perhatian');
  periksa('60 -> Perlu perhatian; 59 -> Perlu tindakan', tingkatKetuntasan(60).kunci === 'perhatian' && tingkatKetuntasan(59).kunci === 'tindakan');
  periksa('0 dan 100 punya tingkat', tingkatKetuntasan(0).kunci === 'tindakan' && tingkatKetuntasan(100).kunci === 'baik');
  periksa('89,6 digolongkan dari angka bulat (90 -> Baik)', tingkatKetuntasan(89.6).kunci === 'baik');
  periksa('empat tingkat, urut dari batas tertinggi', TINGKAT_KETUNTASAN.length === 4 && TINGKAT_KETUNTASAN.every((t, i, a) => i === 0 || a[i - 1].batas > t.batas));

  const naik = selisihAngka(5, 3);
  periksa('naik: arah, besar, membaik', naik.arah === 'naik' && naik.besar === 2 && naik.membaik === true);
  const turun = selisihAngka(2, 3);
  periksa('turun: memburuk', turun.arah === 'turun' && turun.besar === 1 && turun.membaik === false);
  periksa('sama: tanpa penilaian', selisihAngka(4, 4).arah === 'sama' && selisihAngka(4, 4).membaik === null);
  periksa('turunMembaik: turun = membaik', selisihAngka(1, 3, true).membaik === true);
  periksa('turunMembaik: naik = memburuk', selisihAngka(4, 3, true).membaik === false);
  periksa('bulan sebelumnya kosong -> tanpa selisih', selisihAngka(5, null) === null && selisihAngka(null, 5) === null && selisihAngka(5, undefined) === null);

  const mapel = mapelUntuk('SD');
  const baris = (n, bi, mtk, ipa) => Array.from({ length: n }, (_, i) => ({ nis: `X${i}`, nama_panggilan: `S${i}`, rata_b_indo: bi, rata_mtk: mtk, rata_ipa: ipa }));
  const kelasA = { id: 1, nama_kelas: '1A', target_akademik: 90 };
  const kelasB = { id: 2, nama_kelas: '1B', target_akademik: 80 };
  const dataKelas = {
    1: { Agustus: baris(10, 95, 95, 95), September: [...baris(8, 95, 95, 95), ...baris(2, 50, 95, 95)] },
    2: { Agustus: baris(10, 85, 85, 85), September: baris(10, 85, 85, 85) },
  };
  const ring = susunRingkasan([kelasA, kelasB], dataKelas, 'September', mapel);
  periksa('ringkasan: jumlah siswa dinilai per kelas', ring[0].jumlah === 10 && ring[1].jumlah === 10);
  const kunci = angkaKunci(ring, mapel);
  periksa('angkaKunci: siswa dinilai = 20 dari 20', kunci.dinilai === 20 && kunci.terdaftar === 20);
  periksa('angkaKunci: kelas di bawah ambang = 1A (B. Indo 80% < 90%)', kunci.kelasDiBawah.length === 1 && kunci.kelasDiBawah[0].nama_kelas === '1A', JSON.stringify(kunci.kelasDiBawah.map((k) => k.nama_kelas)));
  periksa('angkaKunci: pendampingan = 2 siswa (nilai 50)', kunci.pendampingan === 2, `${kunci.pendampingan}`);
  const ringAgu = susunRingkasan([kelasA, kelasB], dataKelas, 'Agustus', mapel);
  const kunciAgu = angkaKunci(ringAgu, mapel);
  periksa('Agustus: tidak ada kelas di bawah ambang', kunciAgu.kelasDiBawah.length === 0 && kunciAgu.pendampingan === 0);
  periksa('selisih pendampingan Agustus->September = naik 2 (memburuk)',
    JSON.stringify(selisihAngka(kunci.pendampingan, kunciAgu.pendampingan, true)) === JSON.stringify({ arah: 'naik', besar: 2, membaik: false }));
  const tuntasS = Math.round(kunci.ketuntasan);
  const tuntasA = Math.round(kunciAgu.ketuntasan);
  periksa('ketuntasan rata-rata antar kelas turun dari Agustus ke September', tuntasS < tuntasA, `${tuntasA}% -> ${tuntasS}%`);

  const tren = trenKetuntasan(
    [{ perBulan: dataKelas[1], target: 90 }, { perBulan: dataKelas[2], target: 80 }],
    ['Agustus', 'September'], mapel);
  periksa('tren: dua bulan', tren.length === 2 && tren[0].bulan === 'Agustus');
  periksa('tren: target BERBEDA per kelas dihormati (1B target 80, nilai 85 = tuntas)', tren[0].rata_b_indo === 100 && tren[0].rata_mtk === 100, JSON.stringify(tren[0]));
  periksa('tren: persen gabungan = seluruh tuntas / seluruh dinilai (18/20 = 90)', tren[1].rata_b_indo === 90, JSON.stringify(tren[1]));
  periksa('tren: bulan tanpa data -> null, bukan 0', trenKetuntasan([{ perBulan: dataKelas[1], target: 90 }], ['Maret'], mapel)[0].rata_mtk === null);
  periksa('tren: persen berupa bilangan bulat', tren.every((r) => mapel.every((m) => r[m.kunci] === null || Number.isInteger(r[m.kunci]))));
}

/* ================================================================ B */
const server = await jalankanServer();
const peramban = await chromium.launch();
const HALAMAN_UJI = [
  ['kepala_sekolah', '/dashboard/kepala-sekolah', 'kepala sekolah'],
  ['wali_kelas', '/dashboard/wali-kelas', 'wali kelas'],
];

try {
  console.log('\n--- B. peramban, SD ---');
  for (const [lebar, tag] of [[390, 'HP 390px'], [1100, 'desktop 1100px']]) {
    const konteks = await peramban.newContext({ viewport: { width: lebar, height: 800 } });
    for (const [peran, jalur, label] of HALAMAN_UJI) {
      globalThis.__tunda = 0; globalThis.__gagal = false;
      const page = await siapkanHalaman(konteks, peran);
      await page.goto(`${ASAL}${jalur}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      const teks = await page.locator('body').innerText();
      const awal = `${label} (${tag})`;
      periksa(`${awal}: kartu Tren Ketuntasan tampil (3 bulan berdata)`, teks.includes('Tren Ketuntasan'));
      const tren = page.locator('section').filter({ hasText: 'Tren Ketuntasan' }).first();
      periksa(`${awal}: tren menggambar tiga garis mapel`, (await tren.locator('.recharts-line').count()) === 3);
      periksa(`${awal}: tren memuat garis ambang 90%`, (await tren.locator('.recharts-reference-line').count()) === 1);
      /* 6.5: baris penyaring di luar kartu kepala, tepat di bawahnya, dan
         menempel di puncak layar saat halaman digulir jauh. */
      {
        const bar = page.locator('[class*="barisPenyaring"]').first();
        periksa(`${awal}: baris penyaring ada, dengan dropdown`, (await bar.locator('select').count()) >= 1);
        periksa(`${awal}: tidak ada dropdown lagi di dalam kartu kepala`, (await page.locator('header select').count()) === 0);
        const urutan = await page.evaluate(() => {
          const h = document.querySelector('header');
          const b = document.querySelector('[class*="barisPenyaring"]');
          return { sesudah: h.nextElementSibling === b, saudara: h.parentElement === b.parentElement };
        });
        periksa(`${awal}: baris penyaring tepat di bawah kartu kepala`, urutan.sesudah && urutan.saudara, JSON.stringify(urutan));
        const pos = await bar.evaluate((e) => { const c = getComputedStyle(e); return [c.position, c.top, c.zIndex, c.backgroundColor].join(' '); });
        periksa(`${awal}: sticky, top 0, z-index 5, latar kartu`, /^sticky 0px 5 rgb\(255, 255, 255\)$/.test(pos), pos);
        const awalY = await bar.evaluate((e) => Math.round(e.getBoundingClientRect().top));
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(250);
        const y = await bar.evaluate((e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), tinggi: Math.round(r.height) }; });
        periksa(`${awal}: setelah digulir ke dasar halaman, baris menempel di puncak layar`, y.top === 0 && awalY > 0, `awal ${awalY}px -> ${y.top}px (tinggi ${y.tinggi}px)`);
        periksa(`${awal}: tinggi baris lengket wajar (<= 45% layar)`, y.tinggi <= 800 * 0.45, `${y.tinggi}px`);
        const dropdownTerlihat = await bar.locator('select').first().evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; });
        periksa(`${awal}: dropdown masih terlihat dan bisa dipakai saat digulir`, dropdownTerlihat);
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      /* Desain kontrol: dropdown tidak lagi tampil bawaan peramban --
         termasuk "Pilih Kelas" yang dulu luput dari gaya. */
      {
        const semuaSelect = page.locator('select');
        const n = await semuaSelect.count();
        const gayaSelect = await semuaSelect.evaluateAll((els) => els.map((e) => {
          const c = getComputedStyle(e);
          return { app: c.appearance, tinggi: parseFloat(c.minHeight), radius: c.borderTopLeftRadius,
                   gambar: c.backgroundImage.includes('svg'),
                   // dropdown nonaktif sengaja datar (tanpa bayang dan denyut)
                   bayang: e.disabled || c.boxShadow !== 'none' };
        }));
        periksa(`${awal}: seluruh ${n} dropdown tanpa tampilan bawaan peramban (appearance: none)`, gayaSelect.every((g) => g.app === 'none'), JSON.stringify(gayaSelect[0]));
        periksa(`${awal}: seluruh dropdown setinggi >= 44px, sudut 12px, berpanah ikon`, gayaSelect.every((g) => g.tinggi >= 44 && g.radius === '12px' && g.gambar));
        periksa(`${awal}: seluruh dropdown punya bayang kedalaman`, gayaSelect.every((g) => g.bayang));
        if (peran === 'kepala_sekolah') {
          const rincian = page.locator('section').filter({ hasText: 'Rincian Per Kelas' }).first().locator('select').first();
          const tampil = await rincian.evaluate((e) => ({ app: getComputedStyle(e).appearance, label: getComputedStyle(e.parentElement).flexDirection }));
          periksa(`${awal}: "Pilih Kelas" bergaya sama dan labelnya di atas kontrol`, tampil.app === 'none' && tampil.label === 'column', JSON.stringify(tampil));
        }
        const tombol = await page.locator('a[class*="tombolAksi"], button[class*="tombolAksi"]').first().evaluate((e) => getComputedStyle(e).boxShadow !== 'none').catch(() => true);
        periksa(`${awal}: tombol utama punya bayang kedalaman`, tombol);
        if (lebar === 1100) {
          const pertama = page.locator('select').first();
          await pertama.hover();
          await page.waitForTimeout(350);
          const t = await pertama.evaluate((e) => getComputedStyle(e).transform);
          periksa(`${awal}: dropdown terangkat sedikit saat disorot tetikus`, t !== 'none' && t.startsWith('matrix'), t);
        }
        if (process.env.SIMPAN_GAMBAR) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: `${process.env.SIMPAN_GAMBAR}/${peran}-${lebar}.png`, fullPage: false });
          if (peran === 'kepala_sekolah') {
            const sek = page.locator('section').filter({ hasText: 'Rincian Per Kelas' }).first();
            await sek.scrollIntoViewIfNeeded();
            await sek.locator('h2').first().scrollIntoViewIfNeeded();
            await sek.screenshot({ path: `${process.env.SIMPAN_GAMBAR}/rincian-${lebar}.png`, clip: undefined }).catch(() => {});
            await page.emulateMedia({ colorScheme: 'dark' });
            await page.waitForTimeout(300);
            await sek.screenshot({ path: `${process.env.SIMPAN_GAMBAR}/rincian-gelap-${lebar}.png` }).catch(() => {});
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.screenshot({ path: `${process.env.SIMPAN_GAMBAR}/atas-gelap-${lebar}.png` });
            await page.emulateMedia({ colorScheme: 'light' });
          }
        }
      }
      if (peran === 'kepala_sekolah') {
        periksa(`${awal}: Angka Kunci dengan empat ubin`,
          ['Siswa dinilai', 'Ketuntasan akademik', 'Kelas di bawah ambang', 'Perlu pendampingan'].every((t) => teks.includes(t)));
        periksa(`${awal}: Angka Kunci di ATAS "Ketuntasan Antar Kelas"`,
          teks.indexOf('Angka Kunci') > 0 && teks.indexOf('Angka Kunci') < teks.indexOf('Ketuntasan Antar Kelas'));
        periksa(`${awal}: ubin memuat selisih terhadap bulan sebelumnya`, /dari Agustus/.test(teks));
        const titik = await page.locator('[class*="titikStatus"]').count();
        periksa(`${awal}: titik status di sel persen tabel rekap`, titik >= 3, `${titik} titik`);
        const warna = await page.locator('[class*="titikStatus"]').evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
        periksa(`${awal}: titik berwarna (bukan transparan)`, warna.every((w) => w && w !== 'rgba(0, 0, 0, 0)'), warna.join(' | '));
        await page.locator('table button').first().click();
        await page.waitForTimeout(300);
        const bg = await page.locator('tr[class*="barisFokus"]').first().evaluate((e) => getComputedStyle(e).backgroundColor);
        periksa(`${awal}: baris yang difokuskan diberi latar`, bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent', bg);
        const th = await page.locator('table thead th').first().evaluate((e) => getComputedStyle(e).position);
        periksa(`${awal}: kepala kolom tabel rekap lengket`, th === 'sticky', th);
        const tabular = await page.locator('[class*="ubinAngka"]').first().evaluate((e) => getComputedStyle(e).fontVariantNumeric);
        periksa(`${awal}: angka ubin tabular-nums`, /tabular-nums/.test(tabular), tabular);
      }
      await page.close();
    }
    await konteks.close();
  }

  console.log('\n--- B. keadaan memuat dan gagal ---');
  {
    const konteks = await peramban.newContext({ viewport: { width: 390, height: 800 } });
    for (const [peran, jalur, label] of HALAMAN_UJI) {
      globalThis.__tunda = 2500; globalThis.__gagal = false;
      const page = await siapkanHalaman(konteks, peran);
      await page.goto(`${ASAL}${jalur}`, { waitUntil: 'commit' });
      await page.waitForTimeout(1500);
      periksa(`${label}: kerangka tampil selagi nilai dimuat`, (await page.locator('[class*="kerangka"]').count()) >= 3);
      const teksMuat = await page.locator('body').innerText();
      periksa(`${label}: tidak ada tulisan "Belum ada nilai" yang menyesatkan saat memuat`, !teksMuat.includes('Belum ada nilai'));
      await page.waitForTimeout(3500);
      periksa(`${label}: kerangka hilang setelah data tiba`,
        (await page.locator('[class*="kerangka"]').count()) === 0 && (await page.locator('body').innerText()).includes('Ketuntasan'));
      await page.close();

      globalThis.__tunda = 0; globalThis.__gagal = true;
      const p2 = await siapkanHalaman(konteks, peran);
      await p2.goto(`${ASAL}${jalur}`, { waitUntil: 'networkidle' });
      await p2.waitForTimeout(1200);
      periksa(`${label}: layar galat punya tombol "Coba lagi"`, await p2.getByRole('button', { name: 'Coba lagi' }).isVisible());
      await p2.close();
    }
    globalThis.__tunda = 0; globalThis.__gagal = false;

    // Animasi kerangka dihormati oleh pengguna "kurangi gerak".
    const hemat = await peramban.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
    globalThis.__tunda = 2500;
    const ph = await siapkanHalaman(hemat, 'kepala_sekolah');
    await ph.goto(`${ASAL}/dashboard/kepala-sekolah`, { waitUntil: 'commit' });
    await ph.waitForTimeout(1500);
    const anim = await ph.locator('[class*="kerangka"]').first().evaluate((e) => getComputedStyle(e).animationName);
    periksa('kerangka tidak beranimasi bila pengguna memilih gerak dikurangi', anim === 'none', anim);
    globalThis.__tunda = 0;
    await ph.close(); await hemat.close(); await konteks.close();
  }

  console.log('\n--- C. Playgroup: tidak ada IPA ---');
  {
    // PG: B. Indonesia dan Matematika berbentuk poin; IPA tidak dinilai.
    TABEL.sekolah[0].jenjang = 'PG';
    nilai.length = 0;
    siswa.forEach((s, i) => {
      BULAN.forEach((bulan, b) => {
        nilai.push({
          id: nilai.length + 1, nis: s.nis, kelas_id: 1, bulan, urutan_bulan: b + 1,
          rata_b_indo: null, rata_mtk: null, rata_ipa: null,
          target_tahfidz: 4, capaian_tahfidz: 3 + (i % 3), target_tahsin: 3, capaian_tahsin: 2 + (i % 4),
          target_peng_bindo: 3 + b, capaian_peng_bindo: 2 + b + (i % 3),
          target_peng_mtk: 3 + b, capaian_peng_mtk: 2 + b + (i % 4),
        });
      });
    });
    const konteks = await peramban.newContext({ viewport: { width: 1100, height: 800 } });
    for (const [peran, jalur, label] of HALAMAN_UJI) {
      const page = await siapkanHalaman(konteks, peran);
      await page.goto(`${ASAL}${jalur}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      const tren = page.locator('section').filter({ hasText: 'Tren Ketuntasan' }).first();
      periksa(`PG ${label}: kartu tren tampil`, (await tren.count()) > 0);
      periksa(`PG ${label}: tren hanya dua garis (B. Indonesia, Matematika)`, (await tren.locator('.recharts-line').count()) === 2);
      const teksTren = await tren.innerText();
      periksa(`PG ${label}: tren tidak menyebut IPA`, !/IPA/.test(teksTren), teksTren.replace(/\n+/g, ' ').slice(0, 120));
      if (peran === 'kepala_sekolah') {
        const kartuAngka = page.locator('section').filter({ hasText: 'Angka Kunci' }).first();
        periksa('PG kepala sekolah: ubin angka tidak menyebut IPA', !/IPA/.test(await kartuAngka.innerText()));
        const rekap = page.locator('section').filter({ hasText: 'Rekap Seluruh Kelas' }).first();
        periksa('PG kepala sekolah: tabel rekap tanpa kolom IPA', !/IPA/.test(await rekap.innerText()));
      }
      await page.close();
    }
    await konteks.close();
    TABEL.sekolah[0].jenjang = 'SD';
  }

  console.log('\n--- D. kertas ---');
  {
    // Dikembalikan ke data SD (nilai diisi ulang di bawah).
    nilai.length = 0;
    siswa.forEach((s, i) => {
      BULAN.forEach((bulan, b) => {
        nilai.push({
          id: nilai.length + 1, nis: s.nis, kelas_id: 1, bulan, urutan_bulan: b + 1,
          rata_b_indo: 74 + ((i * 7 + b * 3) % 26), rata_mtk: 70 + ((i * 11 + b * 5) % 30),
          rata_ipa: i % 9 === 4 && b === 2 ? null : 78 + ((i * 5 + b * 2) % 22),
          target_tahfidz: 4 + b, capaian_tahfidz: 3 + b + (i % 3), target_tahsin: 3 + b, capaian_tahsin: 2 + b + (i % 4),
        });
      });
    });
    const konteks = await peramban.newContext({ viewport: { width: 390, height: 780 } });
    for (const [peran, jalur, label] of HALAMAN_UJI) {
      const page = await siapkanHalaman(konteks, peran);
      await page.goto(`${ASAL}${jalur}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      await page.emulateMedia({ media: 'print' });
      const hasil = await page.evaluate(() => {
        window.dispatchEvent(new Event('beforeprint'));
        const kartu = (judul) => [...document.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent.trim().startsWith(judul));
        const terlihat = (el) => Boolean(el) && el.checkVisibility();
        const titik = document.querySelector('[class*="titikStatus"]');
        return {
          tren: terlihat(kartu('Tren Ketuntasan')),
          angka: terlihat(kartu('Angka Kunci')),
          titikCetak: titik ? getComputedStyle(titik).printColorAdjust || getComputedStyle(titik).webkitPrintColorAdjust : null,
          gulir: (() => { const g = document.querySelector('[class*="gulirTinggi"]'); return g ? getComputedStyle(g).maxHeight : null; })(),
          kerangka: document.querySelectorAll('[class*="kerangka"]').length,
          barisPenyaring: terlihat(document.querySelector('[class*="barisPenyaring"]')),
        };
      });
      periksa(`${label}: kartu Tren Ketuntasan ikut tercetak`, hasil.tren === true);
      periksa(`${label}: baris penyaring (6.5) tidak tercetak, bingkainya pun tidak`, hasil.barisPenyaring === false);
      if (peran === 'kepala_sekolah') {
        periksa('kepala sekolah: kartu Angka Kunci ikut tercetak', hasil.angka === true);
        periksa('kepala sekolah: titik status tidak dibuang peramban (print-color-adjust: exact)', hasil.titikCetak === 'exact', String(hasil.titikCetak));
        periksa('kepala sekolah: tabel rekap tidak digulir di kertas (max-height: none)', hasil.gulir === 'none', String(hasil.gulir));
      }
      // Laporan siswa: kartu bulanan disembunyikan.
      const siswaMode = await page.evaluate(() => {
        document.querySelector('[data-cetak]').setAttribute('data-cetak', 'siswa');
        const kartu = (judul) => [...document.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent.trim().startsWith(judul));
        return { tren: kartu('Tren Ketuntasan')?.checkVisibility(), angka: kartu('Angka Kunci')?.checkVisibility() };
      });
      periksa(`${label}: laporan siswa TIDAK memuat kartu Tren`, siswaMode.tren === false);
      if (peran === 'kepala_sekolah') periksa('kepala sekolah: laporan siswa TIDAK memuat Angka Kunci', siswaMode.angka === false);
      await page.close();
    }
    await konteks.close();
  }

  console.log('\n--- F. cincin fokus ---');
  {
    const konteks = await peramban.newContext({ viewport: { width: 1100, height: 800 } });
    const page = await siapkanHalaman(konteks, 'kepala_sekolah');
    await page.goto(`${ASAL}/dashboard/kepala-sekolah`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    /* Tombol nama kelas di tabel rekap tidak punya gaya fokus sendiri,
       jadi memakai aturan global. (Tombol aksi di kepala dan dropdown
       penyaring punya sorot bayangan sendiri sejak dulu; itu dibiarkan.) */
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement.tagName === 'BUTTON' && document.activeElement.closest('table'))) break;
    }
    const f = await page.evaluate(() => {
      const e = document.activeElement; const c = getComputedStyle(e);
      const seri1 = getComputedStyle(document.querySelector('[class*="halaman"]')).getPropertyValue('--seri-1').trim();
      return { tag: e.tagName, warna: c.outlineColor, gaya: c.outlineStyle, lebar: c.outlineWidth, seri1 };
    });
    periksa('papan ketik: elemen berfokus adalah tombol/dropdown', ['BUTTON', 'SELECT'].includes(f.tag), f.tag);
    {
      periksa('cincin fokus berwarna --seri-1 PEKAT (alfa 1), bukan 35%', f.warna === 'rgb(42, 120, 214)' && f.seri1.toLowerCase() === '#2a78d6', `${f.warna} / ${f.seri1}`);
      periksa('cincin fokus 2px solid', f.gaya === 'solid' && f.lebar === '2px', `${f.gaya} ${f.lebar}`);
    }
    await konteks.close();
  }

  console.log('\n--- E. fon ---');
  {
    const konteks = await peramban.newContext({ viewport: { width: 390, height: 800 } });
    const page = await siapkanHalaman(konteks, 'kepala_sekolah');
    const luar = [];
    page.on('request', (r) => { const u = r.url(); if (!u.startsWith(ASAL) && !u.includes('supabase.co')) luar.push(u); });
    await page.goto(`${ASAL}/dashboard/kepala-sekolah`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    periksa('tidak ada permintaan ke Google Fonts (fon disajikan dari domain sendiri)', !luar.some((u) => /fonts\.g/.test(u)), luar.slice(0, 2).join(' '));
    const info = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        judul: getComputedStyle(document.querySelector('h1')).fontFamily,
        isi: getComputedStyle(document.body).fontFamily,
        dimuat: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
      };
    });
    periksa('judul memakai Outfit dari next/font dan fonnya termuat', /__Outfit/.test(info.judul) && info.dimuat.some((f) => /Outfit/.test(f)), info.judul.slice(0, 50));
    periksa('isi memakai Inter dari next/font dan fonnya termuat', /__Inter/.test(info.isi) && info.dimuat.some((f) => /Inter/.test(f)), info.isi.slice(0, 50));
    await konteks.close();
  }

  console.log('\n--- G. Catatan Materi (Fase 3) ---');
  {
    const BULAN12 = ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni'];
    const bulananDari = (nis) => BULAN12.map((b) => ({
      bulan: b,
      ...(['Juli', 'Agustus', 'September'].includes(b) ? rataBulanan(nis, b) : { rata_b_indo: null, rata_mtk: null, rata_ipa: null }),
    }));
    const SD = mapelUntuk('SD');
    const materiDasar = beriId(barisMateriDasar());
    const milik = (nis) => materiDasar.filter((r) => r.nis === nis);
    const dasar = (nis, extra = {}) => ({ baris: milik(nis), bulanan: bulananDari(nis), mapel: SD, bulan: 'Juli', target: 90, pembaca: 'guru', namaPanggilan: 'Anak', ...extra });

    console.log('  G1. fungsi murni lib/tampil-catatan-materi.js');
    {
      const bilal = susunKartuMateri(dasar(NIS_M.bilal));
      const mtk = bilal.perMapel.find((m) => m.kunci === 'rata_mtk');
      periksa('G1 guru: kartu Bilal ada dan memuat Matematika berkalimat',
        bilal.adaData && mtk && mtk.kalimat.includes('Pecahan (55, sangat kurang)') && mtk.kalimat.includes('Desimal (70, cukup)'), mtk?.kalimat);
      const ortu = susunKartuMateri(dasar(NIS_M.bilal, { pembaca: 'ortu', namaPanggilan: 'Bilal' }));
      const kalimatOrtu = ortu.perMapel.map((m) => m.kalimat).join(' ');
      periksa('G1 ortu: tidak pernah ada "sangat kurang", angka materinya tetap ada',
        ortu.adaData && !/sangat kurang/i.test(JSON.stringify(ortu)) && kalimatOrtu.includes('Pecahan (55)'), kalimatOrtu);

      const ghina = susunKartuMateri(dasar(NIS_M.ghina, { bulan: 'Agustus' }));
      periksa('G1 materi ada tetapi rata-rata mapel itu kosong -> mapel itu tidak ada, mapel lain tetap',
        ghina.adaData && ghina.perMapel.map((m) => m.kunci).join() === 'rata_mtk', ghina.perMapel.map((m) => m.kunci).join());
      const tanpaRata = susunKartuMateri({ ...dasar(NIS_M.ghina, { bulan: 'Agustus' }), bulanan: bulananDari(NIS_M.ghina).map((b) => (b.bulan === 'Agustus' ? { ...b, rata_mtk: null } : b)) });
      periksa('G1 semua rata-rata bulan itu kosong -> KOSONG (kartu tidak dirender)', tanpaRata === KARTU_KOSONG || (!tanpaRata.adaData && tanpaRata.perMapel.length === 0));
      periksa('G1 rata-rata bulanan 0 (angka sah) dianggap terisi',
        susunKartuMateri({ ...dasar(NIS_M.ghina), bulanan: bulananDari(NIS_M.ghina).map((b) => (b.bulan === 'Juli' ? { ...b, rata_b_indo: 0, rata_mtk: 0, rata_ipa: 0 } : b)) }).adaData === true);
      periksa('G1 bulan tanpa baris rata-rata sama sekali -> KOSONG', !susunKartuMateri(dasar(NIS_M.bilal, { bulan: 'Maret' })).adaData);

      periksa('G1 baris undefined/null/[] -> KOSONG, tanpa lemparan',
        [undefined, null, []].every((b) => !susunKartuMateri({ ...dasar(NIS_M.bilal), baris: b }).adaData) && !susunKartuMateri().adaData);
      periksa('G1 jenjang PG (mapel poin) -> KOSONG tanpa kasus khusus PG',
        !susunKartuMateri({ ...dasar(NIS_M.bilal), mapel: mapelUntuk('PG') }).adaData);

      const faizGuru = susunKartuMateri(dasar(NIS_M.faiz));
      periksa('G1 guru: B. Indonesia seluruhnya tanpa nama -> tanpa kalimat, catatan tetap dibawa',
        faizGuru.perMapel.find((m) => m.kunci === 'rata_b_indo')?.kalimat === null &&
        faizGuru.perMapel.find((m) => m.kunci === 'rata_b_indo')?.catatan.some((c) => c.includes('belum diberi nama materi')));
      const faizOrtu = susunKartuMateri(dasar(NIS_M.faiz, { pembaca: 'ortu', namaPanggilan: 'Faiz' }));
      periksa('G1 ortu: mapel tanpa nama hilang, tak ada catatan guru, MTK tetap',
        faizOrtu.perMapel.map((m) => m.kunci).join() === 'rata_mtk' && !/belum diberi nama/.test(JSON.stringify(faizOrtu)));
      const hanyaTanpaNama = susunKartuMateri({ ...dasar(NIS_M.faiz), baris: milik(NIS_M.faiz).filter((r) => r.mapel === 'b_indo') });
      periksa('G1 guru: bila SATU-SATUNYA mapel tanpa nama -> kartu tidak dirender', !hanyaTanpaNama.adaData);

      const opsi = bulanKartuMateri({ ...dasar(NIS_M.ghina), baris: milik(NIS_M.ghina) });
      periksa('G1 pilihan bulan: hanya bulan yang menghasilkan kartu, urut tahun ajaran, bawaan = terakhir',
        opsi.join() === 'Juli,Agustus', opsi.join());
      periksa('G1 pilihan bulan kosong bila tak ada data', bulanKartuMateri({ ...dasar(NIS_M.elvira) }).length === 0);

      const perluAsli = peringatanDini(
        [{ nis: NIS_M.bilal, rata_b_indo: 93, rata_mtk: 78, rata_ipa: 95, capaian_tahfidz: 3, target_tahfidz: 5 }], 90, SD);
      const perluBaru = alasanDenganMateri(perluAsli, materiDasar, SD, 'Juli', 90);
      periksa('G1 alasan: "MTK 78 (target 90)" ditambah " — materi: Pecahan, Desimal"; Tahfidz tidak berubah',
        perluBaru[0].alasan[0] === 'MTK 78 (target 90) — materi: Pecahan, Desimal' && perluBaru[0].alasan[1] === perluAsli[0].alasan[1],
        JSON.stringify(perluBaru[0].alasan));
      periksa('G1 alasan: data materi [] / null / undefined -> daftar PERSIS sama (identik)',
        [[], null, undefined].every((m) => alasanDenganMateri(perluAsli, m, SD, 'Juli', 90) === perluAsli));
      periksa('G1 alasan: siswa tanpa materi tidak berubah', alasanDenganMateri(perluAsli, materiDasar.filter((r) => r.nis !== NIS_M.bilal), SD, 'Juli', 90)[0].alasan.join() === perluAsli[0].alasan.join());
      const perluDanish = alasanDenganMateri(
        peringatanDini([{ nis: NIS_M.danish, rata_b_indo: 95, rata_mtk: 72, rata_ipa: 95 }], 90, SD), materiDasar, SD, 'Juli', 90);
      periksa('G1 alasan: pemisah antaralasan tetap " · " (hanya sambungan materi memakai " — ")',
        perluBaru[0].alasan.join(' · ').includes(`Desimal · ${perluAsli[0].alasan[1]}`) && !perluBaru[0].alasan[0].includes(' · '), perluBaru[0].alasan.join(' · '));
      periksa('G1 alasan: > 3 nama -> hanya jumlah, tidak sebagian', perluDanish[0].alasan[0] === 'MTK 72 (target 90) — 8 materi belum sangat baik', perluDanish[0].alasan[0]);
      const perluAmbilCukup = alasanDenganMateri(
        peringatanDini([{ nis: NIS_M.aisyah, rata_b_indo: 89, rata_mtk: 95, rata_ipa: 95 }], 90, SD), materiDasar, SD, 'Juli', 90);
      periksa('G1 alasan: alasanMateri null (semua materi sangat baik) -> alasan tidak berubah',
        perluAmbilCukup[0].alasan[0] === 'B. Indo 89 (target 90)', perluAmbilCukup[0].alasan[0]);
    }

    /* ---- Data browser ---- */
    nilai.length = 0;
    siswa.forEach((s, i) => {
      BULAN.forEach((bulan, b) => {
        nilai.push({
          id: nilai.length + 1, nis: s.nis, kelas_id: KELAS_ID, bulan, urutan_bulan: b + 1,
          ...rataBulanan(s.nis, bulan),
          target_tahfidz: 4 + b, capaian_tahfidz: 4 + b + (i % 3), target_tahsin: 3 + b, capaian_tahsin: 3 + b + (i % 4),
        });
      });
    });
    globalThis.__dataMateri = materiDasar;

    const pilihBulan = async (page, bulan) => {
      const sel = page.locator('[class*="barisPenyaring"] select').filter({ has: page.locator('option', { hasText: 'Juli' }) }).first();
      await sel.selectOption(bulan);
      await page.waitForTimeout(700);
    };
    const bukaDasbor = async (konteks, peran, jalur, bulan = 'Juli') => {
      globalThis.__logMateri.length = 0;
      const page = await siapkanHalaman(konteks, peran);
      const salah = [];
      page.on('pageerror', (e) => salah.push(String(e).slice(0, 160)));
      await page.goto(`${ASAL}${jalur}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      return { page, salah };
    };
    const fokusKelas = async (page, peran) => {
      if (peran === 'kepala_sekolah') {
        await page.locator('table button').first().click();
        await page.waitForTimeout(500);
      }
    };
    const pilihSiswa = async (page, peran, nis) => {
      const bagian = page.locator('section[class*="bagianTelusur"]');
      if (peran === 'kepala_sekolah') {
        await bagian.locator('select').first().selectOption(String(KELAS_ID));
        await page.waitForTimeout(300);
      }
      const sel = bagian.locator('select').filter({ has: page.locator('option', { hasText: 'pilih siswa' }) }).first();
      await sel.selectOption(nis);
      await page.waitForTimeout(800);
      return bagian;
    };
    const tindak = (page) => page.locator('section[class*="kartuTindak"]');

    for (const lebar of [390, 1280]) {
      for (const [peran, jalur, label] of HALAMAN_UJI) {
        const awal = `G ${label} (${lebar}px)`;
        const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 } });
        globalThis.__modeMateri = 'data';
        const { page, salah } = await bukaDasbor(konteks, peran, jalur);
        await fokusKelas(page, peran);
        await pilihBulan(page, 'Juli');

        /* Perlu Pendampingan */
        const teksTindak = await tindak(page).innerText();
        periksa(`${awal}: Perlu Pendampingan Bilal: alasan MTK ditambah "— materi: Pecahan, Desimal"`,
          teksTindak.includes('MTK 78 (target 90) — materi: Pecahan, Desimal'), teksTindak.replace(/\n+/g, ' | ').slice(0, 300));
        periksa(`${awal}: Perlu Pendampingan Danish: lebih dari 3 materi -> hanya jumlah`,
          teksTindak.includes('MTK 72 (target 90) — 8 materi belum sangat baik'));
        /* F6-1: fixture per-siswa ini memberi nama sama ("Penjumlahan",
           "Pengurangan") pada DUA baris_sheet berbeda di kelas (7 dan 15;
           8 dan 16), jadi kerangka kelas menomorinya ke-1 dan ke-2 untuk
           siapa pun yang punya salah satunya. Nama dan angkanya tidak
           berubah; hanya nomor yang kini berasal dari kerangka (satu
           penilaian, satu label). Bentuk lama tanpa nomor tetap diuji di G1
           (fungsi murni tanpa kerangka). */
        periksa(`${awal}: Perlu Pendampingan Citra: golongan baik tetap disebut`,
          teksTindak.includes('MTK 86 (target 90) — materi: Penjumlahan, ke-1, Pengurangan, ke-1'), teksTindak.replace(/\n+/g, ' | ').slice(0, 300));
        const luapTindak = await tindak(page).evaluate((el) => [...el.querySelectorAll('li')].filter((li) => li.scrollWidth > li.clientWidth + 1).length);
        periksa(`${awal}: baris Perlu Pendampingan tidak meluber`, luapTindak === 0, `${luapTindak} baris`);

        /* Telusur: tiap peran siswa */
        let bagian = await pilihSiswa(page, peran, NIS_M.bilal);
        let teks = await bagian.innerText();
        periksa(`${awal}: Telusur Bilal memuat kartu "Catatan Materi · Juli"`, teks.includes('Catatan Materi · Juli'));
        periksa(`${awal}: bahasa guru apa adanya (sangat kurang disebut, dengan angkanya)`,
          teks.includes('Matematika: perlu pendampingan khusus pada Pecahan (55, sangat kurang)') && teks.includes('Desimal (70, cukup)'), teks.slice(teks.indexOf('Catatan Materi'), teks.indexOf('Catatan Materi') + 400).replace(/\n+/g, ' | '));
        periksa(`${awal}: B. Indonesia Bilal bersih ("seluruh materi (2 dari 2) sudah sangat baik")`, teks.includes('B. Indonesia: seluruh materi (2 dari 2) sudah sangat baik.'));
        const urutan = await bagian.evaluate((el) => {
          const h = [...el.querySelectorAll('h3')].map((x) => x.textContent.trim());
          return { akademik: h.findIndex((t) => t.startsWith('Capaian Akademik')), materi: h.findIndex((t) => t.startsWith('Catatan Materi')), rincian: h.findIndex((t) => t.startsWith('Rincian Bulanan')) };
        });
        periksa(`${awal}: kartu tepat di bawah grafik Capaian Akademik, di atas Rincian Bulanan`,
          urutan.akademik >= 0 && urutan.materi === urutan.akademik + 1 && urutan.rincian > urutan.materi, JSON.stringify(urutan));

        bagian = await pilihSiswa(page, peran, NIS_M.aisyah);
        teks = await bagian.innerText();
        periksa(`${awal}: Aisyah (bersih): seluruh materi sangat baik, tanpa daftar`,
          teks.includes('B. Indonesia: seluruh materi (3 dari 3) sudah sangat baik.') && (await bagian.locator('details[class*="rincianMateri"]').count()) === 0);

        bagian = await pilihSiswa(page, peran, NIS_M.citra);
        teks = await bagian.innerText();
        periksa(`${awal}: Citra (izin): kalimat izin guru`, /belum mengikuti 2 materi karena izin: Membaca nyaring dan Menulis surat/i.test(teks), teks.slice(teks.indexOf('Catatan Materi'), teks.indexOf('Catatan Materi') + 400).replace(/\n+/g, ' | '));

        bagian = await pilihSiswa(page, peran, NIS_M.danish);
        teks = await bagian.innerText();
        periksa(`${awal}: Danish (> 3 lemah): hanya jumlah di kalimat`, teks.includes('perlu pendampingan pada 4 dari 10 materi'));
        const lipat = bagian.locator('details[class*="rincianMateri"]');
        periksa(`${awal}: daftar lengkap dalam <details> TERTUTUP "Lihat daftar"`,
          (await lipat.count()) >= 1 && (await lipat.first().evaluate((d) => !d.open)) && (await lipat.first().locator('summary').innerText()).includes('Lihat daftar'));
        periksa(`${awal}: nama panjang tidak tampak sebelum lipatan dibuka`, !teks.includes('belah ketupat'));
        await lipat.first().locator('summary').click();
        await page.waitForTimeout(200);
        const teksTerbuka = await bagian.innerText();
        periksa(`${awal}: lipatan dibuka -> daftar lengkap (4 butir, nama panjang utuh)`,
          teksTerbuka.includes(NAMA_PANJANG) && teksTerbuka.includes('Perlu pendampingan'));
        const luap = await page.evaluate(() => {
          const kartu = document.querySelector('[class*="catatanMateri"]');
          const batas = kartu.getBoundingClientRect().right;
          const dalam = [...kartu.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > batas + 1).length;
          return { halaman: document.documentElement.scrollWidth - window.innerWidth, dalam, kartuMeluber: kartu.scrollWidth - kartu.clientWidth };
        });
        periksa(`${awal}: tidak ada teks meluber (halaman, kartu, dan butir)`, luap.halaman <= 0 && luap.dalam === 0 && luap.kartuMeluber <= 0, JSON.stringify(luap));
        if (process.env.SIMPAN_GAMBAR) {
          await bagian.scrollIntoViewIfNeeded();
          await page.screenshot({ path: `${process.env.SIMPAN_GAMBAR}/materi-${peran}-${lebar}.png`, fullPage: false });
        }

        bagian = await pilihSiswa(page, peran, NIS_M.elvira);
        teks = await bagian.innerText();
        periksa(`${awal}: Elvira (tanpa data materi): tidak ada kartu sama sekali`, !/catatan\s*materi/i.test(teks) && (await page.locator('[class*="catatanMateri"]').count()) === 0);

        bagian = await pilihSiswa(page, peran, NIS_M.faiz);
        teks = await bagian.innerText();
        /* F6-1: di fixture per-siswa ini baris_sheet 7-9 B. Indonesia Juli
           bernama pada siswa lain (Aisyah), jadi kerangka kelas mengisi
           nama ketiga baris Faiz yang kosong ("satu sumber": satu penilaian
           tidak boleh bernama di satu siswa dan tanpa nama di siswa lain).
           Keadaan "seluruhnya tanpa nama" tetap diuji pada fungsi murni
           (G1, tanpa kerangka) dan pada kerangka yang memang tanpa nama
           (G6, baris 31 dan 30). */
        periksa(`${awal}: Faiz: baris B. Indonesia tanpa nama diberi nama dari kerangka kelas (bukan "belum diberi nama")`,
          !teks.includes('B. Indonesia: seluruh') && !teks.includes('belum diberi nama materi') &&
          teks.includes('B. Indonesia: dapat ditingkatkan pada Menulis surat (85)') && teks.includes('Matematika: '), teks.slice(teks.indexOf('Catatan Materi'), teks.indexOf('Catatan Materi') + 400).replace(/\n+/g, ' | '));
        periksa(`${awal}: grafik Capaian Akademik tetap tergambar`, (await bagian.locator('.recharts-wrapper').count()) >= 1);

        bagian = await pilihSiswa(page, peran, NIS_M.ghina);
        teks = await bagian.innerText();
        periksa(`${awal}: Ghina Juli: B. Indonesia dan Matematika`, teks.includes('B. Indonesia: seluruh materi (2 dari 2)') && teks.includes('Matematika: seluruh materi (2 dari 2)'));
        await pilihBulan(page, 'Agustus');
        teks = await bagian.innerText();
        periksa(`${awal}: Ghina Agustus: rata-rata B. Indonesia kosong -> kartu B. Indonesia tidak muncul, Matematika tetap`,
          teks.includes('Catatan Materi · Agustus') && teks.includes('Matematika: perlu pendampingan pada Pecahan (72, cukup)') && !/B\. Indonesia: (perlu|seluruh|dapat)/.test(teks.slice(teks.indexOf('Catatan Materi'))), teks.slice(teks.indexOf('Catatan Materi'), teks.indexOf('Catatan Materi') + 300).replace(/\n+/g, ' | '));
        await pilihBulan(page, 'September');
        teks = await bagian.innerText();
        periksa(`${awal}: bulan tanpa baris materi (September) -> kartu hilang`, !teks.includes('Catatan Materi'));

        periksa(`${awal}: tidak ada galat halaman`, salah.length === 0, salah.join(' | '));
        await page.close();
        await konteks.close();
      }
    }

    console.log('  G2. tabel belum ada / galat / [] -> halaman identik, tanpa pesan galat');
    for (const [peran, jalur, label] of HALAMAN_UJI) {
      const potret = {};
      for (const mode of ['kosong', 'galat', 'putus']) {
        const konteks = await peramban.newContext({ viewport: { width: 390, height: 900 } });
        globalThis.__modeMateri = mode;
        const { page, salah } = await bukaDasbor(konteks, peran, jalur);
        await fokusKelas(page, peran);
        await pilihBulan(page, 'Juli');
        const bagian = await pilihSiswa(page, peran, NIS_M.bilal);
        const teksSemua = await page.locator('body').innerText();
        potret[mode] = {
          teks: teksSemua,
          elemen: await page.evaluate(() => document.querySelectorAll('body *:not(svg *)').length),
          tindak: await tindak(page).innerText(),
          kartu: await page.locator('[class*="catatanMateri"], [class*="catatanMapel"], [class*="rincianMateri"]').count(),
          salah,
        };
        periksa(`G2 ${label} [${mode}]: kartu Catatan Materi tidak ada (juga tanpa kalimat "belum tersedia")`, !/catatan\s*materi/i.test(teksSemua) && potret[mode].kartu === 0);
        periksa(`G2 ${label} [${mode}]: alasan tidak berubah (hanya "MTK 78 (target 90)")`,
          potret[mode].tindak.includes('MTK 78 (target 90)') && !potret[mode].tindak.includes('materi'));
        periksa(`G2 ${label} [${mode}]: tidak ada pesan galat untuk pengguna`,
          !/galat|gagal memuat|error|relation|nilai_materi|42P01|tidak dapat/i.test(teksSemua.replace(/Coba lagi/g, '')), teksSemua.match(/galat|gagal memuat|error|relation|nilai_materi|42P01|tidak dapat/i)?.[0]);
        periksa(`G2 ${label} [${mode}]: tidak ada galat halaman`, salah.length === 0, salah.join(' | '));
        await page.close();
        await konteks.close();
      }
      periksa(`G2 ${label}: halaman IDENTIK antara [] / tabel belum ada / koneksi putus (teks dan jumlah elemen)`,
        potret.kosong.teks === potret.galat.teks && potret.kosong.teks === potret.putus.teks &&
        potret.kosong.elemen === potret.galat.elemen && potret.kosong.elemen === potret.putus.elemen,
        `${potret.kosong.elemen}/${potret.galat.elemen}/${potret.putus.elemen} elemen`);
    }

    console.log('  G3. dimuat malas (hanya kelas, bulan, dan siswa yang dibuka)');
    for (const [peran, jalur, label] of HALAMAN_UJI) {
      const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
      globalThis.__modeMateri = 'data';
      const { page } = await bukaDasbor(konteks, peran, jalur);
      const sebelumFokus = globalThis.__logMateri.length;
      if (peran === 'kepala_sekolah') {
        periksa(`G3 ${label}: sebelum satu kelas dibuka, TIDAK ada permintaan materi (bukan semua kelas)`, sebelumFokus === 0, `${sebelumFokus} permintaan`);
        await fokusKelas(page, peran);
      }
      await pilihBulan(page, 'Juli');
      /* Bulan bawaan halaman (yang sedang dibuka sebelum dipilih) ikut
         dimuat; yang penting setiap permintaan ditapis SATU kelas dan SATU
         bulan, dan bulan yang dipilih ada di antaranya. */
      const kelas = globalThis.__logMateri.filter((q) => q.bulan);
      periksa(`G3 ${label}: materi kelas diminta ditapis kelas_id dan satu bulan`,
        kelas.length >= 1 && kelas.some((q) => q.bulan === 'eq.Juli') &&
        kelas.every((q) => q.kelas_id === `eq.${KELAS_ID}` && /^eq\.[A-Za-z]+$/.test(q.bulan)), JSON.stringify(kelas.slice(0, 3)));
      periksa(`G3 ${label}: belum ada permintaan per siswa sebelum siswanya dibuka`, globalThis.__logMateri.every((q) => !q.nis));
      await pilihSiswa(page, peran, NIS_M.bilal);
      const siswaReq = globalThis.__logMateri.filter((q) => q.nis);
      periksa(`G3 ${label}: materi siswa diminta ditapis kelas_id dan nis siswa itu saja`,
        siswaReq.length === 1 && siswaReq[0].kelas_id === `eq.${KELAS_ID}` && siswaReq[0].nis === `eq.${NIS_M.bilal}`, JSON.stringify(siswaReq));
      periksa(`G3 ${label}: setiap permintaan berurutan .order(id) dengan halaman 1.000 (ambilSemua)`,
        globalThis.__logMateri.every((q) => q.order === 'id.asc' && q.limit === '1000' && q.offset === '0'), JSON.stringify(globalThis.__logMateri[0]));
      const jumlahSebelum = globalThis.__logMateri.length;
      await pilihBulan(page, 'Agustus');
      const bulanBaru = globalThis.__logMateri.slice(jumlahSebelum);
      periksa(`G3 ${label}: ganti bulan -> memuat materi bulan itu saja`, bulanBaru.length === 1 && bulanBaru[0].bulan === 'eq.Agustus', JSON.stringify(bulanBaru));
      await page.close();
      await konteks.close();
    }

    console.log('  G3b. jawaban terlambat tidak pernah tampil di bawah judul siswa/bulan lain');
    {
      const tunda = () => { let lepas; const gerbang = new Promise((r) => { lepas = r; }); return { gerbang, lepas }; };
      const tungguTertahan = async (page, tahan) => {
        for (let i = 0; i < 40 && !tahan.tertahan; i += 1) await page.waitForTimeout(100);
      };
      const KALIMAT_BILAL = ['Pecahan (55', 'Desimal (70', 'sangat kurang'];
      for (const [peran, jalur, label] of HALAMAN_UJI) {
        globalThis.__modeMateri = 'data';
        const pilih = async (page, nis) => {
          const bagian = page.locator('section[class*="bagianTelusur"]');
          await bagian.locator('select').filter({ has: page.locator('option', { hasText: 'pilih siswa' }) }).first().selectOption(nis);
          return bagian;
        };

        /* (a) Pindah Bilal -> Danish, jawaban Danish DITAHAN. Selama itu
           Telusur Danish tidak boleh memuat kalimat/nama materi Bilal (data
           milik kunci lain); sesudah jawaban datang, kartu Danish tampil. */
        {
          const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
          const { page } = await bukaDasbor(konteks, peran, jalur);
          await fokusKelas(page, peran);
          await pilihBulan(page, 'Juli');
          let bagian = await pilihSiswa(page, peran, NIS_M.bilal);
          const awal = await bagian.innerText();
          periksa(`G3b ${label}: prasyarat, kartu Bilal tampil sebelum pindah`, KALIMAT_BILAL.every((k) => awal.includes(k)));
          const tahan = { ...tunda(), cocok: (q) => q.nis === `eq.${NIS_M.danish}`, tertahan: 0 };
          globalThis.__tahan = tahan;
          bagian = await pilih(page, NIS_M.danish);
          await tungguTertahan(page, tahan);
          await page.waitForTimeout(500);
          const selama = await bagian.innerText();
          periksa(`G3b ${label}: permintaan Danish benar-benar tertahan (uji tidak kosong)`, tahan.tertahan === 1, `${tahan.tertahan}`);
          periksa(`G3b ${label}: selama jawaban Danish ditahan, tidak ada kalimat/nama materi Bilal di bawah judul Danish`,
            KALIMAT_BILAL.every((k) => !selama.includes(k)) && !selama.includes('Catatan Materi'),
            selama.slice(selama.indexOf('Catatan Materi'), selama.indexOf('Catatan Materi') + 200).replace(/\n+/g, ' | '));
          tahan.lepas();
          await page.waitForTimeout(700);
          const sesudah = await bagian.innerText();
          periksa(`G3b ${label}: sesudah jawaban Danish datang, kartu Danish tampil (tanpa sisa Bilal)`,
            sesudah.includes('perlu pendampingan pada 4 dari 10 materi') && KALIMAT_BILAL.every((k) => !sesudah.includes(k)));
          globalThis.__tahan = null;
          await page.close();
          await konteks.close();
        }

        /* (b) Jawaban LAMA datang terlambat: Danish diminta (ditahan),
           pengguna pindah ke Bilal (dijawab segera), baru jawaban Danish
           dilepas. Kartu Bilal harus tetap tampil, tanpa tertimpa Danish. */
        {
          const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
          const { page } = await bukaDasbor(konteks, peran, jalur);
          await fokusKelas(page, peran);
          await pilihBulan(page, 'Juli');
          const tahan = { ...tunda(), cocok: (q) => q.nis === `eq.${NIS_M.danish}`, tertahan: 0 };
          globalThis.__tahan = tahan;
          await pilihSiswa(page, peran, NIS_M.danish);   // memilih kelas (kepala sekolah) lalu siswa
          await tungguTertahan(page, tahan);
          const bagian = await pilih(page, NIS_M.bilal);
          await page.waitForTimeout(700);
          tahan.lepas();
          await page.waitForTimeout(700);
          const teks = await bagian.innerText();
          periksa(`G3b ${label}: jawaban Danish yang terlambat tidak menimpa kartu Bilal`,
            tahan.tertahan === 1 && KALIMAT_BILAL.every((k) => teks.includes(k)) && !teks.includes('4 dari 10 materi'),
            teks.slice(teks.indexOf('Catatan Materi'), teks.indexOf('Catatan Materi') + 200).replace(/\n+/g, ' | '));
          globalThis.__tahan = null;
          await page.close();
          await konteks.close();
        }

        /* (c) Perlu Pendampingan, bulan lama -> baru dengan materi kelas
           bulan baru ditahan: alasan tidak boleh memuat nama materi bulan
           lama; sesudah jawaban datang, alasan bulan baru tampil. */
        {
          const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
          const { page } = await bukaDasbor(konteks, peran, jalur);
          await fokusKelas(page, peran);
          await pilihBulan(page, 'Juli');
          const awal = await tindak(page).innerText();
          periksa(`G3b ${label}: prasyarat, alasan materi Juli tampil`, awal.includes('— materi: Pecahan, Desimal'));
          const tahan = { ...tunda(), cocok: (q) => q.bulan === 'eq.Agustus' && !q.nis, tertahan: 0 };
          globalThis.__tahan = tahan;
          await pilihBulan(page, 'Agustus');
          await tungguTertahan(page, tahan);
          const selama = await tindak(page).innerText();
          periksa(`G3b ${label}: selama materi Agustus ditahan, alasan tanpa nama/jumlah materi bulan Juli`,
            tahan.tertahan >= 1 && !selama.includes('Pecahan, Desimal') && !selama.includes('materi belum sangat baik') && !selama.includes('Penjumlahan'),
            selama.replace(/\n+/g, ' | ').slice(0, 240));
          tahan.lepas();
          await page.waitForTimeout(700);
          const sesudah = await tindak(page).innerText();
          periksa(`G3b ${label}: sesudah materi Agustus datang, alasan Agustus tampil ("— materi: Pecahan")`,
            sesudah.includes('MTK 72 (target 90) — materi: Pecahan'), sesudah.replace(/\n+/g, ' | ').slice(0, 240));
          globalThis.__tahan = null;
          await page.close();
          await konteks.close();
        }
      }
    }

    console.log('  G4. kelas dengan > 1.000 baris materi terbaca utuh');
    {
      const pengisi = (nis, mapel, bulan, jumlah, mulai) => Array.from({ length: jumlah }, (_, i) => ({
        nis, kelas_id: KELAS_ID, mapel, baris_sheet: mulai + i, bulan, urutan_bulan: 2, tanggal: 1,
        nama_materi: `Pengisi ${nis}-${i}`, nilai: 95, status: null,
      }));
      /* Baris yang menentukan sengaja diletakkan SESUDAH 1.100 baris
         pengisi: bila hanya halaman pertama (1.000 baris) yang terbaca,
         Danish tidak punya alasan materi dan kartunya tidak ada. */
      globalThis.__dataMateri = beriId([
        ...pengisi(NIS_M.danish, 'mtk', 'Agustus', 1100, 100),
        ...pengisi('SDYFK-290', 'ipa', 'Juli', 1100, 100),
        ...barisMateriDasar(),
      ]);
      for (const [peran, jalur, label] of HALAMAN_UJI) {
        const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
        globalThis.__modeMateri = 'data';
        const { page } = await bukaDasbor(konteks, peran, jalur);
        await fokusKelas(page, peran);
        await pilihBulan(page, 'Juli');
        const teksTindak = await tindak(page).innerText();
        periksa(`G4 ${label}: Perlu Pendampingan membaca halaman kedua (Danish: 8 materi)`, teksTindak.includes('MTK 72 (target 90) — 8 materi belum sangat baik'));
        const offsetKelas = globalThis.__logMateri.filter((q) => q.bulan === 'eq.Juli').map((q) => q.offset);
        periksa(`G4 ${label}: materi kelas dibaca dua halaman (offset 0 lalu 1000)`, offsetKelas.join() === '0,1000', offsetKelas.join());
        const bagian = await pilihSiswa(page, peran, NIS_M.danish);
        const teks = await bagian.innerText();
        periksa(`G4 ${label}: Telusur Danish membaca >1.000 baris (kartu utuh dari halaman kedua)`, teks.includes('perlu pendampingan pada 4 dari 10 materi'));
        const offsetSiswa = globalThis.__logMateri.filter((q) => q.nis).map((q) => q.offset);
        periksa(`G4 ${label}: materi siswa dibaca dua halaman`, offsetSiswa.join() === '0,1000', offsetSiswa.join());
        await page.close();
        await konteks.close();
      }
      globalThis.__dataMateri = materiDasar;
    }

    console.log('  G5. Playgroup: tidak memuat dan tidak menampilkan materi');
    {
      TABEL.sekolah[0].jenjang = 'PG';
      for (const [peran, jalur, label] of HALAMAN_UJI) {
        const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
        globalThis.__modeMateri = 'data';
        const { page } = await bukaDasbor(konteks, peran, jalur);
        await fokusKelas(page, peran);
        const sel = page.locator('section[class*="bagianTelusur"] select').filter({ has: page.locator('option', { hasText: 'pilih siswa' }) }).first();
        if (peran === 'kepala_sekolah') await page.locator('section[class*="bagianTelusur"] select').first().selectOption(String(KELAS_ID));
        await sel.selectOption(NIS_M.bilal);
        await page.waitForTimeout(800);
        periksa(`G5 PG ${label}: tidak ada kartu Catatan Materi`, !(await page.locator('body').innerText()).includes('Catatan Materi'));
        periksa(`G5 PG ${label}: tidak ada permintaan nilai_materi sama sekali`, globalThis.__logMateri.length === 0, `${globalThis.__logMateri.length} permintaan`);
        await page.close();
        await konteks.close();
      }
      TABEL.sekolah[0].jenjang = 'SD';
    }

    /* ================================================================ G6 */
    console.log('\n--- G6. F6-1: kerangka kelas, label sama di semua kartu (cacat C1) ---');
    {
      /* Kasus 17.1 dalam bentuk basis data: 8 siswa (281-288), Matematika Juli.
         Baris 10 "Pecahan" dan baris 31 tanpa nama: semua. Susulan "Pecahan"
         baris 20: 3 siswa pertama. Baris 30 tanpa nama: 2 siswa pertama.
         Siswa ke-8 (288) hanya punya baris 10 dan 31. Label yang benar:
         10 "Pecahan, ke-1", 20 "Pecahan, ke-2", 30 "penilaian ke-3 bulan
         Juli", 31 "penilaian ke-4 bulan Juli". Sebelum F6-1 kartu 288
         berbunyi "Pecahan" dan "penilaian ke-2 bulan Juli". Tanpa tanggal,
         supaya jalur "penilaian ke-N" ikut teruji. */
      const NIS_C1 = Array.from({ length: 8 }, (_, i) => `SDYFK-${281 + i}`);
      const rowsC1 = (kelasId) => {
        const r = [];
        const tambah = (bs, nama, daftar) => daftar.forEach((nis) => r.push({
          nis, kelas_id: kelasId, mapel: 'mtk', baris_sheet: bs, bulan: 'Juli', urutan_bulan: 1,
          tanggal: null, nama_materi: nama, nilai: 50, status: null,
        }));
        tambah(10, 'Pecahan', NIS_C1);
        tambah(31, null, NIS_C1);
        tambah(20, 'Pecahan', NIS_C1.slice(0, 3));
        tambah(30, null, NIS_C1.slice(0, 2));
        return r.map((x, i) => ({ ...x, id: i + 1 }));
      };
      const LAMA_288 = ['Pecahan (50', 'penilaian ke-2 bulan Juli (50'];   // "(50, sangat kurang)"
      const BARU_288 = ['Pecahan, ke-1 (50', 'penilaian ke-4 bulan Juli (50'];
      const KARTU_KELAS = ['Pecahan, ke-1', 'penilaian ke-4 bulan Juli'];
      const kartuSiswa = (page) => page.locator('div[class*="catatanMateri"]').first();
      const permintaanKerangka = () => globalThis.__logMateri.filter((q) => !String(q.select || '').includes('nilai'));
      const teksPenuh = (loc) => loc.evaluate((e) => e.textContent.replace(/\s+/g, ' '));

      for (const [peran, jalur, label] of HALAMAN_UJI) {
        // --- kelas siswa = kelas fokus (wali kelas selalu begini): tanpa permintaan baru ---
        globalThis.__modeMateri = 'data';
        globalThis.__dataMateri = rowsC1(KELAS_ID);
        globalThis.__gagalKerangka = false;
        let konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
        let { page, salah } = await bukaDasbor(konteks, peran, jalur);
        await fokusKelas(page, peran);
        await pilihBulan(page, 'Juli');
        await pilihSiswa(page, peran, NIS_C1[7]);
        let kartu = await teksPenuh(kartuSiswa(page));
        periksa(`G6 ${label}: Telusur siswa ke-8: label dari kerangka kelas ("Pecahan, ke-1", "penilaian ke-4 bulan Juli")`,
          BARU_288.every((t) => kartu.includes(t)), kartu.slice(0, 400));
        periksa(`G6 ${label}: Telusur siswa ke-8 tidak memakai label lama ("Pecahan (50)", "penilaian ke-2")`,
          !kartu.includes('Pecahan (50') && !kartu.includes('penilaian ke-2'));
        periksa(`G6 ${label}: kelas siswa = kelas fokus -> tidak ada permintaan kerangka tersendiri (diturunkan dari materiKelas)`,
          permintaanKerangka().length === 0, JSON.stringify(permintaanKerangka().slice(0, 2)));
        const sekelas = await teksPenuh(page.locator('section[class*="kartuMateriKelas"]'));
        periksa(`G6 ${label}: kartu sekelas memakai label yang sama (${KARTU_KELAS.join(', ')})`, KARTU_KELAS.every((t) => sekelas.includes(t)), sekelas.slice(0, 300));
        const tindakTeks = await teksPenuh(tindak(page));
        periksa(`G6 ${label}: Perlu Pendampingan tidak memuat label tanpa nomor ("Pecahan" polos / "penilaian ke-2 bulan Juli")`,
          !/Pecahan(?!, ke-)/.test(tindakTeks) && !tindakTeks.includes('penilaian ke-2 bulan Juli'), tindakTeks.slice(0, 300));
        await pilihSiswa(page, peran, NIS_C1[0]);
        kartu = await teksPenuh(kartuSiswa(page));
        periksa(`G6 ${label}: Telusur siswa ke-1 (empat penilaian): keempat label bernomor dari kerangka`,
          ['Pecahan, ke-1', 'Pecahan, ke-2', 'penilaian ke-3 bulan Juli', 'penilaian ke-4 bulan Juli'].every((t) => kartu.includes(t)), kartu.slice(0, 500));
        periksa(`G6 ${label}: tidak ada galat halaman`, salah.length === 0, salah.join(' | '));
        await page.close(); await konteks.close();

        // --- kerangka tak bisa dimuat (hanya kerangkanya): label lama, kartu tetap tampil ---
        // Untuk wali kelas, kerangka berasal dari materiKelas sehingga tak ada yang bisa gagal tersendiri;
        // kasus ini hanya bermakna pada kelas lain milik kepala sekolah (di bawah).
      }

      // --- Kepala sekolah: kelas siswa BERBEDA dari kelas fokus -> kerangka dimuat malas ---
      {
        const KELAS_LAIN = 2;
        const kelasAsli = TABEL.kelas;
        TABEL.kelas = [...kelasAsli, { id: KELAS_LAIN, tahun_ajaran: '2026-2027', nama_kelas: '2B', wali_kelas: 'Guru Lain', target_akademik: 90 }];
        try {
          const jalur = '/dashboard/kepala-sekolah';
          const bukaLain = async (mod) => {
            globalThis.__modeMateri = 'data';
            globalThis.__dataMateri = [...rowsC1(KELAS_ID), ...rowsC1(KELAS_LAIN).map((x) => ({ ...x, id: x.id + 1000 }))];
            globalThis.__gagalKerangka = false;
            const ktx = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
            const hasil = await bukaDasbor(ktx, 'kepala_sekolah', jalur);
            await fokusKelas(hasil.page, 'kepala_sekolah');           // fokus = kelas 1
            await pilihBulan(hasil.page, 'Juli');
            globalThis.__logMateri.length = 0;
            if (mod) await mod(hasil.page);
            const bagian = hasil.page.locator('section[class*="bagianTelusur"]');
            await bagian.locator('select').first().selectOption(String(KELAS_LAIN));
            await hasil.page.waitForTimeout(300);
            const sel = bagian.locator('select').filter({ has: hasil.page.locator('option', { hasText: 'pilih siswa' }) }).first();
            await sel.selectOption(NIS_C1[7]);
            await hasil.page.waitForTimeout(900);
            return { ...hasil, ktx };
          };

          // (a) kerangka dimuat dan label menyesuaikan
          let h = await bukaLain();
          let kartu = await teksPenuh(kartuSiswa(h.page));
          periksa('G6 kepala sekolah, kelas ≠ fokus: label siswa ke-8 dari kerangka kelas itu ("Pecahan, ke-1", "penilaian ke-4")',
            BARU_288.every((t) => kartu.includes(t)), kartu.slice(0, 400));
          const reqK = permintaanKerangka();
          periksa('G6 kepala sekolah, kelas ≠ fokus: tepat SATU permintaan kerangka, ditapis kelas_id kelas siswa dan satu bulan, tanpa nis',
            reqK.length === 1 && reqK[0].kelas_id === `eq.${KELAS_LAIN}` && reqK[0].bulan === 'eq.Juli' && !('nis' in reqK[0]), JSON.stringify(reqK));
          periksa('G6 kepala sekolah, kelas ≠ fokus: permintaan kerangka hanya lima kolom, tanpa nis/nilai/status',
            reqK.length === 1 && reqK[0].select.split(',').map((x) => x.trim()).sort().join() === 'baris_sheet,bulan,mapel,nama_materi,tanggal', reqK[0]?.select);
          periksa('G6 kepala sekolah, kelas ≠ fokus: permintaan kerangka berurutan .order(id) dengan halaman 1.000',
            reqK.length === 1 && reqK[0].order === 'id.asc' && reqK[0].limit === '1000' && reqK[0].offset === '0', JSON.stringify(reqK[0]));
          periksa('G6 kepala sekolah, kelas ≠ fokus: tidak ada galat halaman', h.salah.length === 0, h.salah.join(' | '));
          await h.page.close(); await h.ktx.close();

          // (b) kerangka GAGAL dimuat -> label lama, kartu tampil, tanpa pesan galat
          globalThis.__gagalKerangka = true;
          const ktxB = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
          globalThis.__modeMateri = 'data';
          globalThis.__dataMateri = [...rowsC1(KELAS_ID), ...rowsC1(KELAS_LAIN).map((x) => ({ ...x, id: x.id + 1000 }))];
          const hb = await bukaDasbor(ktxB, 'kepala_sekolah', jalur);
          await fokusKelas(hb.page, 'kepala_sekolah');
          await pilihBulan(hb.page, 'Juli');
          const bagianB = hb.page.locator('section[class*="bagianTelusur"]');
          await bagianB.locator('select').first().selectOption(String(KELAS_LAIN));
          await hb.page.waitForTimeout(300);
          await bagianB.locator('select').filter({ has: hb.page.locator('option', { hasText: 'pilih siswa' }) }).first().selectOption(NIS_C1[7]);
          await hb.page.waitForTimeout(900);
          const kartuB = await teksPenuh(kartuSiswa(hb.page));
          const badanB = await hb.page.locator('body').innerText();
          periksa('G6 kepala sekolah, kerangka gagal dimuat: kartu tetap tampil dengan label lama (per siswa)',
            LAMA_288.every((t) => kartuB.includes(t)), kartuB.slice(0, 300));
          periksa('G6 kepala sekolah, kerangka gagal dimuat: tidak ada pesan galat dan tidak ada galat halaman',
            !/galat|gagal memuat|error|relation|nilai_materi|42P01|tidak dapat/i.test(badanB.replace(/Coba lagi/g, '')) && hb.salah.length === 0);
          await hb.page.close(); await ktxB.close();
          globalThis.__gagalKerangka = false;

          // (c) kartu TIDAK menunggu kerangka; begitu kerangka datang, label menyesuaikan
          let lepas; const gerbang = new Promise((r) => { lepas = r; });
          globalThis.__tahan = { cocok: (q) => !String(q.select || '').includes('nilai') && q.kelas_id === `eq.${KELAS_LAIN}`, gerbang, tertahan: 0 };
          const hc = await bukaLain();
          const kartuSelama = await teksPenuh(kartuSiswa(hc.page));
          const tertahan = globalThis.__tahan.tertahan;
          periksa('G6 kepala sekolah: selama kerangka ditahan, kartu SUDAH tampil dengan label lama',
            tertahan >= 1 && LAMA_288.every((t) => kartuSelama.includes(t)), `tertahan ${tertahan}; ${kartuSelama.slice(0, 200)}`);
          lepas();
          await hc.page.waitForTimeout(900);
          const kartuSesudah = await teksPenuh(kartuSiswa(hc.page));
          periksa('G6 kepala sekolah: sesudah kerangka datang, label menyesuaikan ke label kelas',
            BARU_288.every((t) => kartuSesudah.includes(t)) && !kartuSesudah.includes('penilaian ke-2'), kartuSesudah.slice(0, 300));
          globalThis.__tahan = null;
          await hc.page.close(); await hc.ktx.close();
        } finally {
          TABEL.kelas = kelasAsli;
          globalThis.__gagalKerangka = false;
          globalThis.__tahan = null;
        }
      }

      // --- Kerangka kosong / salah di wali kelas: kartu tampil seperti sebelum Fase 6 ---
      for (const mode of ['kosong', 'galat', 'putus']) {
        globalThis.__modeMateri = mode;
        const ktx = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
        const hh = await bukaDasbor(ktx, 'wali_kelas', '/dashboard/wali-kelas');
        await pilihBulan(hh.page, 'Juli');
        await pilihSiswa(hh.page, 'wali_kelas', NIS_C1[7]);
        const badan = await hh.page.locator('body').innerText();
        periksa(`G6 wali kelas [${mode}]: tanpa data materi tidak ada kartu, tidak ada pesan galat, tidak ada galat halaman`,
          !/catatan\s*materi/i.test(badan) && !/galat|relation|nilai_materi|42P01/i.test(badan.replace(/Coba lagi/g, '')) && hh.salah.length === 0);
        await hh.page.close(); await ktx.close();
      }
      globalThis.__dataMateri = materiDasar;
      globalThis.__modeMateri = 'data';
    }

    /* ================================================================ H */
    console.log('\n--- H. Materi yang Perlu Diperkuat Sekelas (Fase 5) ---');
    {
      const SEKELAS = beriId(barisMateriSekelas());
      const kartuKelas = (page) => page.locator('section[class*="kartuMateriKelas"]');
      const JUDUL = (bulan) => `Materi yang Perlu Diperkuat Sekelas · ${bulan}`;
      const MTK_TAMPIL = [
        'Bangun ruang: 15 dari 24 siswa (63%) belum sangat baik, 3 di antaranya di bawah 60',
        'Pecahan, ke-1: 14 dari 24 siswa (58%) belum sangat baik, 6 di antaranya di bawah 60',
        'Waktu: 14 dari 24 siswa (58%) belum sangat baik, 1 di antaranya di bawah 60',
        `${NAMA_PANJANG}: 12 dari 24 siswa (50%) belum sangat baik, 4 di antaranya di bawah 60`,
        'Pecahan, ke-2: 12 dari 24 siswa (50%) belum sangat baik',
      ];
      const MTK_LIPAT = [
        'penilaian tgl 20 Juli: 12 dari 24 siswa (50%) belum sangat baik',
        'Desimal: 11 dari 24 siswa (46%) belum sangat baik, 2 di antaranya di bawah 60',
        'Satuan berat: 10 dari 22 siswa (45%) belum sangat baik',
        'Satuan panjang: 10 dari 24 siswa (42%) belum sangat baik',
      ];
      const BINDO = [
        'Membaca nyaring: 11 dari 24 siswa (46%) belum sangat baik',
        'Puisi anak: 10 dari 24 siswa (42%) belum sangat baik, 5 di antaranya di bawah 60',
      ];

      console.log('  H1. fungsi murni pada fixture sekelas (urutan, lipatan, mapel tanpa materi sulit)');
      {
        const r = ringkasMateriKelas({ baris: SEKELAS, mapel: SD, bulan: 'Juli', target: 90 });
        const mtk = r.perMapel.find((m) => m.kunci === 'rata_mtk');
        const bi = r.perMapel.find((m) => m.kunci === 'rata_b_indo');
        periksa('H1 Juli: hanya B. Indonesia dan Matematika (IPA tanpa materi sulit tidak tampil)', r.perMapel.map((m) => m.label).join() === 'B. Indonesia,Matematika');
        periksa('H1 Juli MTK: 9 materi sulit, 5 tampil dan 4 di lipatan', mtk.jumlah === 9 && mtk.tampil.length === 5 && mtk.lipat.length === 4);
        periksa('H1 Juli MTK: kalimat dan urutan tampil persis', JSON.stringify(mtk.tampil.map((b) => b.kalimat)) === JSON.stringify(MTK_TAMPIL), mtk.tampil.map((b) => b.kalimat).join(' | '));
        periksa('H1 Juli MTK: kalimat dan urutan lipatan persis (izin tidak dihitung: 10 dari 22)', JSON.stringify(mtk.lipat.map((b) => b.kalimat)) === JSON.stringify(MTK_LIPAT), mtk.lipat.map((b) => b.kalimat).join(' | '));
        periksa('H1 Juli B. Indonesia: dua butir, tanpa lipatan', JSON.stringify(bi.tampil.map((b) => b.kalimat)) === JSON.stringify(BINDO) && bi.lipat.length === 0);
        const semua = r.perMapel.flatMap((m) => [...m.tampil, ...m.lipat]).map((b) => b.label).join('|');
        periksa('H1 materi di bawah syarat tidak masuk (4 dinilai, 37,5%, 12,5%)', !/Uang|Pengukuran|Penjumlahan|Makhluk hidup|Daur air/.test(semua), semua);
        const ag = ringkasMateriKelas({ baris: SEKELAS, mapel: SD, bulan: 'Agustus', target: 90 });
        periksa('H1 Agustus: hanya Matematika, dua butir, tanpa sisa Juli',
          ag.perMapel.map((m) => m.kunci).join() === 'rata_mtk' && ag.perMapel[0].tampil.map((b) => b.label).join('|') === 'Pecahan campuran|Persen');
        periksa('H1 September: tidak ada materi sulit -> adaData false', ringkasMateriKelas({ baris: SEKELAS, mapel: SD, bulan: 'September', target: 90 }).adaData === false);
      }

      /* Potret halaman tanpa isi Perlu Pendampingan: alasan di sana ikut
         berubah ("— materi: ...") ketika data materi ada, jadi untuk
         perbandingan "tanpa kartu" bagian itu dikeluarkan. */
      const potret = (page) => page.evaluate(() => {
        const salinan = document.body.cloneNode(true);
        salinan.querySelectorAll('section[class*="kartuTindak"]').forEach((e) => e.remove());
        return {
          teks: salinan.textContent,
          elemen: salinan.querySelectorAll('*:not(svg *)').length,
          bagian: [...document.querySelectorAll('section')].map((e) => e.className.split(' ').slice(1).join('.')).join(','),
          kartu: document.querySelectorAll('section[class*="kartuMateriKelas"]').length,
          perluTeks: (document.querySelector('section[class*="kartuTindak"]') || { textContent: '' }).textContent,
        };
      });

      console.log('  H2. kartu tampil (wali kelas dan kepala sekolah; 390 dan 1280)');
      for (const lebar of [390, 1280]) {
        for (const [peran, jalur, label] of HALAMAN_UJI) {
          const awal = `H ${label} (${lebar}px)`;
          const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 } });
          globalThis.__modeMateri = 'data';
          globalThis.__dataMateri = SEKELAS;
          const { page, salah } = await bukaDasbor(konteks, peran, jalur);
          await fokusKelas(page, peran);
          await pilihBulan(page, 'Juli');
          const kartu = kartuKelas(page);
          periksa(`${awal}: tepat satu kartu "Materi yang Perlu Diperkuat Sekelas"`, (await kartu.count()) === 1);
          periksa(`${awal}: judul memuat bulan yang sedang dibuka`, (await kartu.locator('h2').innerText()).trim() === JUDUL('Juli'), await kartu.locator('h2').innerText());
          periksa(`${awal}: kartu TEPAT di bawah Perlu Pendampingan`,
            await tindak(page).evaluate((el) => !!el.nextElementSibling && el.nextElementSibling.className.includes('kartuMateriKelas') && el.nextElementSibling.tagName === 'SECTION'));
          const mapelJudul = await kartu.locator('h3').allInnerTexts();
          periksa(`${awal}: mapel B. Indonesia lalu Matematika; IPA tidak ada`, mapelJudul.join() === 'B. Indonesia,Matematika', mapelJudul.join());
          const langsung = await kartu.evaluate((el) => [...el.querySelectorAll(':scope > div')].map((d) => ({
            judul: d.querySelector('h3').textContent.trim(),
            butir: [...d.querySelectorAll(':scope > ul > li')].map((li) => li.textContent.trim()),
            lipat: [...d.querySelectorAll(':scope > details > ul > li')].map((li) => li.textContent.trim()),
            ringkasan: d.querySelector(':scope > details > summary')?.textContent.trim() ?? null,
            terbuka: d.querySelector(':scope > details')?.open ?? null,
          })));
          const mtk = langsung.find((d) => d.judul === 'Matematika');
          const bi = langsung.find((d) => d.judul === 'B. Indonesia');
          periksa(`${awal}: Matematika menampilkan 5 teratas, persis`, JSON.stringify(mtk.butir) === JSON.stringify(MTK_TAMPIL), mtk.butir.join(' | '));
          periksa(`${awal}: Matematika: sisanya dalam <details> "Lihat 4 lainnya", TERTUTUP`, mtk.ringkasan === 'Lihat 4 lainnya' && mtk.terbuka === false, `${mtk.ringkasan} ${mtk.terbuka}`);
          periksa(`${awal}: isi lipatan persis 4 butir sisanya`, JSON.stringify(mtk.lipat) === JSON.stringify(MTK_LIPAT), mtk.lipat.join(' | '));
          periksa(`${awal}: B. Indonesia dua butir tanpa lipatan`, JSON.stringify(bi.butir) === JSON.stringify(BINDO) && bi.ringkasan === null);
          const teksKartu = await kartu.innerText();
          periksa(`${awal}: tidak ada daftar nama siswa dan tidak ada istilah orang tua (bahasa guru apa adanya)`,
            !/Aisyah|Bilal|Citra|Danish|Elvira|Faiz|Ghina|Ananda/.test(teksKartu) && !/didampingi di rumah/.test(teksKartu));
          periksa(`${awal}: materi di bawah syarat tidak tampil`, !/Uang|Pengukuran|Penjumlahan|Makhluk hidup/.test(teksKartu));
          await kartu.locator('details summary').click();
          await page.waitForTimeout(200);
          const luap = await page.evaluate(() => {
            const k = document.querySelector('section[class*="kartuMateriKelas"]');
            const batas = k.getBoundingClientRect().right;
            return {
              halaman: document.documentElement.scrollWidth - window.innerWidth,
              dalam: [...k.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > batas + 1).length,
              kartu: k.scrollWidth - k.clientWidth,
              potong: [...k.querySelectorAll('li')].filter((li) => li.scrollWidth > li.clientWidth + 1).length,
            };
          });
          periksa(`${awal}: lipatan dibuka, tidak ada yang terpotong atau meluber (halaman, kartu, butir)`,
            luap.halaman <= 0 && luap.dalam === 0 && luap.kartu <= 0 && luap.potong === 0, JSON.stringify(luap));
          periksa(`${awal}: tidak ada galat halaman`, salah.length === 0, salah.join(' | '));
          if (process.env.SIMPAN_GAMBAR) {
            await kartu.scrollIntoViewIfNeeded();
            await page.screenshot({ path: `${process.env.SIMPAN_GAMBAR}/materi-sekelas-${peran}-${lebar}.png`, fullPage: false });
          }
          await page.close();
          await konteks.close();
        }
      }

      console.log('  H3. kartu TIDAK ADA sama sekali: [] / tabel belum ada / koneksi putus / PG / kurang dari 5 dinilai / bulan tanpa materi sulit');
      {
        const KURANG_DARI_5 = beriId([
          ...penilaianKelas('mtk', 'Juli', 7, 'Pecahan', 2, { sk: 4, kosong: 20 }),
          ...penilaianKelas('mtk', 'Juli', 8, 'Desimal', 3, { sk: 4, izin: 20 }),
          ...penilaianKelas('b_indo', 'Juli', 7, 'Dongeng', 2, { lemah: 4, sakit: 20 }),
        ]);
        for (const [peran, jalur, label] of HALAMAN_UJI) {
          const ambil = async (mode, data, bulan = 'Juli', jenjang = 'SD') => {
            const konteks = await peramban.newContext({ viewport: { width: 390, height: 900 } });
            globalThis.__modeMateri = mode;
            globalThis.__dataMateri = data;
            TABEL.sekolah[0].jenjang = jenjang;
            const { page, salah } = await bukaDasbor(konteks, peran, jalur);
            await fokusKelas(page, peran);
            await pilihBulan(page, bulan);
            const hasil = { ...(await potret(page)), salah, badan: await page.locator('body').innerText() };
            await page.close();
            await konteks.close();
            TABEL.sekolah[0].jenjang = 'SD';
            return hasil;
          };
          const kosong = await ambil('kosong', []);
          periksa(`H3 ${label} [] : tidak ada kartu dan tidak ada kalimat "tidak ada"`, kosong.kartu === 0 && !/Diperkuat Sekelas/.test(kosong.badan));
          for (const mode of ['galat', 'putus']) {
            const p = await ambil(mode, SEKELAS);
            periksa(`H3 ${label} [${mode}]: halaman IDENTIK dengan []: teks, jumlah elemen, urutan bagian (tanpa pesan galat)`,
              p.kartu === 0 && p.teks === kosong.teks && p.elemen === kosong.elemen && p.bagian === kosong.bagian && p.perluTeks === kosong.perluTeks && p.salah.length === 0,
              `${p.elemen}/${kosong.elemen} elemen`);
          }
          const pg = await ambil('data', SEKELAS, 'Juli', 'PG');
          const pgKosong = await ambil('kosong', [], 'Juli', 'PG');
          periksa(`H3 ${label} [PG]: tidak ada kartu dan halaman IDENTIK dengan PG tanpa materi`,
            pg.kartu === 0 && pg.teks === pgKosong.teks && pg.elemen === pgKosong.elemen && pg.bagian === pgKosong.bagian && pg.perluTeks === pgKosong.perluTeks);
          const sedikit = await ambil('data', KURANG_DARI_5);
          periksa(`H3 ${label} [4 siswa dinilai]: tidak ada kartu (walau semuanya lemah)`, sedikit.kartu === 0 && !/Diperkuat Sekelas/.test(sedikit.badan));
          periksa(`H3 ${label} [4 siswa dinilai]: seluruh halaman selain Perlu Pendampingan IDENTIK dengan []`,
            sedikit.teks === kosong.teks && sedikit.elemen === kosong.elemen && sedikit.bagian === kosong.bagian);
          const bulanBaik = await ambil('data', SEKELAS, 'September');
          const kosongSep = await ambil('kosong', [], 'September');
          periksa(`H3 ${label} [September: tanpa materi sulit]: tidak ada kartu`, bulanBaik.kartu === 0 && !/Diperkuat Sekelas/.test(bulanBaik.badan));
          periksa(`H3 ${label} [September]: seluruh halaman selain Perlu Pendampingan IDENTIK dengan []`,
            bulanBaik.teks === kosongSep.teks && bulanBaik.elemen === kosongSep.elemen && bulanBaik.bagian === kosongSep.bagian);
          periksa(`H3 ${label}: tak satu pun keadaan memuat pesan galat atau nama tabel`,
            [kosong, sedikit, bulanBaik, pg].every((p) => !/galat|gagal memuat|relation|nilai_materi|42P01/i.test(p.badan.replace(/Coba lagi/g, ''))));
        }
        globalThis.__dataMateri = materiDasar;
      }

      console.log('  H4. ganti bulan: isi diganti tanpa sisa bulan lama (jawaban ditahan)');
      {
        const tunda = () => { let lepas; const gerbang = new Promise((r) => { lepas = r; }); return { gerbang, lepas }; };
        const tungguTertahan = async (page, tahan) => {
          for (let i = 0; i < 40 && !tahan.tertahan; i += 1) await page.waitForTimeout(100);
        };
        const SISA_JULI = ['Bangun ruang', 'Pecahan, ke-1', 'Waktu', 'Membaca nyaring', 'Lihat 4 lainnya', 'penilaian tgl 20'];
        for (const [peran, jalur, label] of HALAMAN_UJI) {
          globalThis.__modeMateri = 'data';
          globalThis.__dataMateri = SEKELAS;

          /* (a) Juli -> Agustus, materi Agustus DITAHAN. Selama itu kartu
             tidak boleh memuat apa pun dari Juli, juga tidak boleh berjudul
             Agustus berisi butir Juli; sesudah jawaban datang, hanya Agustus. */
          {
            const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
            const { page } = await bukaDasbor(konteks, peran, jalur);
            await fokusKelas(page, peran);
            await pilihBulan(page, 'Juli');
            periksa(`H4 ${label}: prasyarat, kartu Juli tampil`, (await kartuKelas(page).count()) === 1 && (await kartuKelas(page).innerText()).includes('Bangun ruang: 15 dari 24'));
            const tahan = { ...tunda(), cocok: (q) => q.bulan === 'eq.Agustus' && !q.nis, tertahan: 0 };
            globalThis.__tahan = tahan;
            await pilihBulan(page, 'Agustus');
            await tungguTertahan(page, tahan);
            await page.waitForTimeout(400);
            const selama = await page.locator('body').innerText();
            periksa(`H4 ${label}: permintaan Agustus benar-benar tertahan (uji tidak kosong)`, tahan.tertahan >= 1, `${tahan.tertahan}`);
            periksa(`H4 ${label}: selama Agustus ditahan, tak ada kartu dan tak ada sisa Juli di halaman`,
              (await kartuKelas(page).count()) === 0 && SISA_JULI.every((k) => !selama.includes(k)) && !selama.includes('Diperkuat Sekelas · Juli'),
              SISA_JULI.filter((k) => selama.includes(k)).join(','));
            tahan.lepas();
            await page.waitForTimeout(700);
            const sesudah = await kartuKelas(page).innerText();
            periksa(`H4 ${label}: sesudah Agustus datang, kartu berjudul Agustus berisi Agustus saja`,
              sesudah.includes(JUDUL('Agustus')) && sesudah.includes('Pecahan campuran: 14 dari 24 siswa (58%) belum sangat baik, 8 di antaranya di bawah 60') &&
              sesudah.includes('Persen: 9 dari 18 siswa (50%) belum sangat baik') && SISA_JULI.every((k) => !sesudah.includes(k)) && !/B\. Indonesia/.test(sesudah),
              sesudah.replace(/\n+/g, ' | ').slice(0, 300));
            globalThis.__tahan = null;
            await page.close();
            await konteks.close();
          }

          /* (b) Jawaban LAMA datang terlambat: Agustus diminta (ditahan),
             pengguna kembali ke Juli (dijawab segera), baru Agustus dilepas.
             Kartu Juli harus tetap utuh, tanpa tertimpa Agustus. */
          {
            const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
            const { page } = await bukaDasbor(konteks, peran, jalur);
            await fokusKelas(page, peran);
            await pilihBulan(page, 'Juli');
            const tahan = { ...tunda(), cocok: (q) => q.bulan === 'eq.Agustus' && !q.nis, tertahan: 0 };
            globalThis.__tahan = tahan;
            await pilihBulan(page, 'Agustus');
            await tungguTertahan(page, tahan);
            await pilihBulan(page, 'Juli');
            await page.waitForTimeout(500);
            tahan.lepas();
            await page.waitForTimeout(700);
            const teks = await kartuKelas(page).innerText();
            periksa(`H4 ${label}: jawaban Agustus yang terlambat tidak menimpa kartu Juli`,
              tahan.tertahan >= 1 && teks.includes(JUDUL('Juli')) && teks.includes('Bangun ruang: 15 dari 24') && !teks.includes('Pecahan campuran') && !teks.includes('Persen:'),
              teks.replace(/\n+/g, ' | ').slice(0, 200));
            globalThis.__tahan = null;
            await page.close();
            await konteks.close();
          }

          /* (c) Berganti bulan bolak-balik tanpa penahan: tidak ada sisa. */
          {
            const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
            const { page } = await bukaDasbor(konteks, peran, jalur);
            await fokusKelas(page, peran);
            await pilihBulan(page, 'Juli');
            await pilihBulan(page, 'September');
            periksa(`H4 ${label}: Juli -> September (tanpa materi sulit): kartu hilang seluruhnya`, (await kartuKelas(page).count()) === 0 && !(await page.locator('body').innerText()).includes('Diperkuat Sekelas'));
            await pilihBulan(page, 'Agustus');
            const t = await kartuKelas(page).innerText();
            periksa(`H4 ${label}: September -> Agustus: kartu Agustus, tanpa sisa Juli`, t.includes(JUDUL('Agustus')) && SISA_JULI.every((k) => !t.includes(k)));
            await page.close();
            await konteks.close();
          }
        }
        globalThis.__dataMateri = materiDasar;
      }

      console.log('  H5. kartu memakai data yang sudah dimuat: tidak ada permintaan baru');
      for (const [peran, jalur, label] of HALAMAN_UJI) {
        const konteks = await peramban.newContext({ viewport: { width: 1280, height: 900 } });
        globalThis.__modeMateri = 'data';
        globalThis.__dataMateri = SEKELAS;
        const { page } = await bukaDasbor(konteks, peran, jalur);
        await fokusKelas(page, peran);
        await pilihBulan(page, 'Juli');
        const kelas = globalThis.__logMateri.filter((q) => q.bulan === 'eq.Juli');
        periksa(`H5 ${label}: materi bulan Juli diminta SEKALI (kartu dan Perlu Pendampingan berbagi satu pembacaan)`, kelas.length === 1, JSON.stringify(kelas));
        periksa(`H5 ${label}: tidak ada permintaan per siswa`, globalThis.__logMateri.every((q) => !q.nis));
        await page.close();
        await konteks.close();
      }
      globalThis.__dataMateri = materiDasar;
    }
    globalThis.__modeMateri = 'kosong';
  }
} finally {
  await peramban.close();
  server.kill();
}

console.log(gagal ? `\n${gagal} pemeriksaan GAGAL\n` : '\nSeluruh pemeriksaan lolos.\n');
process.exit(gagal ? 1 : 0);

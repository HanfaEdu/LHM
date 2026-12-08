import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase-server';
import { BULAN_AJARAN } from '@/quran_mapping';
import { namaPoin } from '@/lib/poin';
import { adaIsiBulan, bulanBerdata, potongTargetBulanKosong } from '@/lib/statistik';
import { ambilSemua } from '@/lib/ambil-semua';
import { susunKerangka } from '@/lib/catatan-materi';

export const dynamic = 'force-dynamic';

/**
 * Endpoint data rapor untuk orang tua.
 *
 * Seluruh pekerjaan dilakukan di server dengan alasan yang tidak bisa
 * ditawar: grafik perbandingan kelas mengharuskan browser menerima nilai
 * teman-teman sekelas. Kalau halaman ini query Supabase langsung dari
 * browser, nama lengkap dan NIS teman sekelas ikut terkirim dan tinggal
 * dibaca di tab Network — menyamarkannya di komponen grafik tidak
 * menyembunyikan apa pun. Di sini penyamaran terjadi SEBELUM data
 * meninggalkan server, sehingga nama teman sekelas memang tidak pernah
 * ada di dalam respons. Sejak perubahan privasi, teman sekelas bahkan
 * tidak diberi inisial: baris mereka tanpa label sama sekali.
 */
export async function POST(request) {
  let token, pin, tahunAjaran;
  try {
    ({ token, pin, tahunAjaran } = await request.json());
  } catch {
    return NextResponse.json({ error: 'Permintaan tidak dikenali.' }, { status: 400 });
  }

  if (!token) {
    return NextResponse.json({ error: 'Tautan tidak lengkap.' }, { status: 400 });
  }

  const db = supabaseServer();

  const { data: akses, error: errAkses } = await db
    .from('akses_ortu')
    .select('nis, pin_hash, aktif')
    .eq('token', token)
    .maybeSingle();

  // Pesan sengaja disamakan untuk token tidak ada, token nonaktif, dan
  // PIN salah, supaya respons tidak bisa dipakai menebak token yang valid.
  const ditolak = () =>
    NextResponse.json(
      { error: 'Tautan atau PIN tidak cocok. Silakan hubungi wali kelas.' },
      { status: 401 }
    );

  if (errAkses) {
    return NextResponse.json({ error: 'Gangguan pada server.' }, { status: 500 });
  }
  if (!akses || !akses.aktif) return ditolak();

  if (akses.pin_hash) {
    if (!pin) {
      return NextResponse.json({ butuhPin: true }, { status: 200 });
    }
    const hash = createHash('sha256').update(`${pin}:${token}`).digest('hex');
    if (hash !== akses.pin_hash) return ditolak();
  }

  const nis = akses.nis;

  // --- Identitas anak ---
  const { data: anak } = await db
    .from('siswa')
    .select('nis, nama_lengkap, nama_panggilan')
    .eq('nis', nis)
    .maybeSingle();

  if (!anak) return ditolak();

  // --- Seluruh kelas yang pernah ditempati (untuk dropdown tahun ajaran) ---
  const { data: penempatan } = await db
    .from('penempatan')
    .select('kelas_id, kelas:kelas_id (id, tahun_ajaran, nama_kelas, wali_kelas, target_akademik)')
    .eq('nis', nis);

  const daftarKelas = (penempatan || [])
    .map((p) => p.kelas)
    .filter(Boolean)
    .sort((a, b) => b.tahun_ajaran.localeCompare(a.tahun_ajaran));

  if (!daftarKelas.length) {
    return NextResponse.json({ error: 'Data kelas belum tersedia.' }, { status: 404 });
  }

  /* Satu tahun ajaran bisa punya lebih dari satu kelas untuk anak yang
     sama: siswa yang pindah kelas meninggalkan penempatan lama, karena
     sinkronisasi hanya menambah dan tidak pernah menghapus. Memilih kelas
     pertama yang cocok bisa mendarat di kelas yang KOSONG -- rapor yang
     dibuka orang tua lalu tidak berisi apa-apa. Maka yang dipilih kelas
     yang punya nilai terisi paling banyak; kalau seri, yang paling baru
     dibuat (id terbesar). */
  const tahunDipilih = daftarKelas.some((k) => k.tahun_ajaran === tahunAjaran)
    ? tahunAjaran
    : daftarKelas[0].tahun_ajaran;
  const calon = daftarKelas.filter((k) => k.tahun_ajaran === tahunDipilih);
  let kelas = calon[0];
  if (calon.length > 1) {
    const { data: isiCalon } = await db
      .from('nilai_bulanan')
      .select(
        'kelas_id, rata_b_indo, rata_mtk, rata_ipa, capaian_tahfidz, capaian_tahsin, ' +
          'capaian_peng_bindo, capaian_peng_mtk'
      )
      .eq('nis', nis)
      .in('kelas_id', calon.map((k) => k.id));

    const terisi = new Map(calon.map((k) => [k.id, 0]));
    (isiCalon || []).forEach((b) => {
      if (bulanBerdata(b)) terisi.set(b.kelas_id, (terisi.get(b.kelas_id) || 0) + 1);
    });

    kelas = calon.reduce((terbaik, k) => {
      const a = terisi.get(k.id);
      const b = terisi.get(terbaik.id);
      return a > b || (a === b && k.id > terbaik.id) ? k : terbaik;
    });
  }

  /* Nama sekolah untuk kepala halaman rapor.
     Query terpisah dan kegagalannya ditelan: pada database yang belum
     menjalankan migrasi multi-sekolah, kolom kelas.sekolah_id memang
     belum ada, dan PostgREST menjawabnya dengan galat -- bukan null.
     Menyisipkannya sebagai relasi ke query kelas di atas berarti seluruh
     rapor gagal dimuat hanya karena kolom yang belum sempat dibuat. */
  let namaSekolah = null;
  /* Jenjang menentukan mata pelajaran mana yang ditampilkan: Playgroup
     tidak menilai IPA sama sekali. Dibiarkan null kalau belum terbaca --
     mapelUntuk() menjawab null dengan SELURUH mapel, dan menampilkan
     lebih banyak jauh lebih aman daripada diam-diam menyembunyikan nilai
     yang sudah diisi guru. */
  let jenjangSekolah = null;
  try {
    const { data: sek } = await db
      .from('kelas')
      .select('sekolah:sekolah_id (nama, jenjang)')
      .eq('id', kelas.id)
      .maybeSingle();
    namaSekolah = sek?.sekolah?.nama ?? null;
    jenjangSekolah = sek?.sekolah?.jenjang ?? null;
  } catch {
    // Belum dimigrasi. Halaman rapor memakai nama cadangannya.
  }

  // --- Nilai anak sepanjang tahun ajaran terpilih ---
  const { data: nilaiAnak } = await db
    .from('nilai_bulanan')
    .select('*')
    .eq('nis', nis)
    .eq('kelas_id', kelas.id);

  /* --- Nilai seluruh kelas, untuk grafik perbandingan ---
     Target ikut diambil: grafik perbandingan perlu menggambar garis target
     pada bulan yang sedang dilihat, dan target Tahfidz/Tahsin berbeda tiap
     bulan (tidak bisa diambil dari target_akademik yang tetap).

     Dibaca halaman demi halaman (lib/ambil-semua.js): satu kelas x dua
     belas bulan x puluhan siswa mudah melewati batas 1.000 baris per
     query, dan terpotongnya tidak bersuara -- siswa terakhir hilang dari
     perbandingan. Galatnya dilempar, bukan ditelan: perbandingan yang
     tampak lengkap padahal terpotong lebih buruk daripada gagal. */
  let nilaiKelas;
  try {
    nilaiKelas = await ambilSemua(() =>
      db
        .from('nilai_bulanan')
        .select(
          'nis, bulan, urutan_bulan, rata_b_indo, rata_mtk, rata_ipa, ' +
            'target_tahfidz, capaian_tahfidz, target_tahsin, capaian_tahsin, ' +
            'target_peng_bindo, capaian_peng_bindo, target_peng_mtk, capaian_peng_mtk'
        )
        .eq('kelas_id', kelas.id)
        .order('id', { ascending: true })
    );
  } catch {
    return NextResponse.json({ error: 'Gangguan pada server.' }, { status: 500 });
  }

  /* Privasi teman sekelas: yang dikirim ke peramban hanyalah nilainya,
     TANPA nama, TANPA inisial, TANPA NIS. Nama teman bahkan tidak lagi
     dibaca dari database (dulu dipakai untuk membuat inisial). Satu-satunya
     penanda adalah `anak: true` pada baris anak itu sendiri.

     Urutan baris sengaja tidak menurut NIS atau abjad: nomor absen mudah
     dihafal orang tua, dan urutan yang sama di tiap grafik membuat satu
     batang bisa dikenali lintas mapel dan lintas bulan. Di server urutannya
     diacak secara TETAP (hash dari token + NIS: tidak berubah antar
     pembukaan, tetapi tidak berhubungan dengan nomor absen), dan halaman
     mengurutkan ulang tiap grafik menurut nilainya sendiri. */
  const acakTetap = (n) => createHash('sha256').update(`${token}:${n}`).digest('hex');

  // --- Rangkai 12 bulan tahun ajaran, termasuk yang belum terisi ---
  const perBulan = new Map((nilaiAnak || []).map((b) => [b.bulan, b]));
  const bulanan = potongTargetBulanKosong(BULAN_AJARAN.map((bulan, i) => {
    const b = perBulan.get(bulan) || {};
    return {
      bulan,
      urutan_bulan: i + 1,
      rata_b_indo: angka(b.rata_b_indo),
      rata_mtk: angka(b.rata_mtk),
      rata_ipa: angka(b.rata_ipa),
      target_akademik: angka(kelas.target_akademik) ?? 90,
      target_tahfidz: angka(b.target_tahfidz),
      capaian_tahfidz: angka(b.capaian_tahfidz),
      // Nama poin mengikuti jenjang: poin 2 Tahfidz di PG "Al Fatihah",
      // di SD "An Nass" (lib/poin.js).
      nama_tahfidz: namaPoin('tahfidz', b.capaian_tahfidz, jenjangSekolah),
      target_tahsin: angka(b.target_tahsin),
      capaian_tahsin: angka(b.capaian_tahsin),
      nama_tahsin: namaPoin('tahsin', b.capaian_tahsin, jenjangSekolah),
      // Playgroup: B. Indonesia & Matematika berbentuk poin.
      target_peng_bindo: angka(b.target_peng_bindo),
      capaian_peng_bindo: angka(b.capaian_peng_bindo),
      target_peng_mtk: angka(b.target_peng_mtk),
      capaian_peng_mtk: angka(b.capaian_peng_mtk),
    };
  }));

  /* --- Catatan Materi (nilai per materi) anak ini saja ---
     Privasi: query ditapis kelas_id DAN nis anak itu di basis data, jadi
     baris teman sekelas tidak pernah sampai ke server ini, apalagi ke
     respons -- berbeda dari nilaiKelas di atas yang memang berisi satu
     kelas dan disamarkan sesudahnya. Nama materi bersama nilai teman
     adalah kebocoran yang tidak bisa disamarkan belakangan. `nis` sengaja
     tidak ikut dipilih: modul tidak membutuhkannya, dan tiap baris di sini
     sudah pasti milik anak ini. Kolomnya hanya yang dibaca
     lib/catatan-materi.js; `catatan` guru dan kolom internal tidak ada.

     Tabel belum ada (migrasi 010 belum dijalankan), galat apa pun, atau
     hasil kosong semuanya menjadi []: kartu tidak tampil, rapor tidak
     berubah, dan galatnya tidak sampai ke orang tua. Ini TIDAK boleh
     menggagalkan rapor, jadi berbeda dari nilaiKelas yang melempar. */
  let materi = [];
  try {
    materi = await ambilSemua(() =>
      db
        .from('nilai_materi')
        .select('mapel, baris_sheet, bulan, tanggal, nama_materi, nilai, status')
        .eq('kelas_id', kelas.id)
        .eq('nis', nis)
        .order('id', { ascending: true })
    );
  } catch {
    materi = [];
  }

  /* --- Kerangka penilaian kelas (F6-1): hanya untuk menomori label ---
     Label "..., ke-N" / "penilaian ke-N" harus sama untuk satu penilaian,
     siswa mana pun yang membukanya. Siswa yang tak ikut penilaian susulan
     tidak punya barisnya (sel kosong hanya disimpan pada baris yang
     mayoritas terisi), jadi nomornya hanya bisa dihitung dari DAFTAR
     PENILAIAN kelas.

     Privasi, ketat: kerangka hanya berisi lima kolom (mapel, bulan,
     baris_sheet, nama_materi, tanggal) dari view kerangka_materi
     (migrasi 011) -- tanpa nis, nilai, status, ataupun jumlah siswa.
     Satu penilaian bernilai sama di sheet semua siswa, sehingga daftar ini
     tidak membocorkan nilai maupun kehadiran siapa pun. susunKerangka
     dipakai di sini sebagai SARINGAN BENTUK, bukan hanya penyusun: apa pun
     kolom lain yang kelak muncul di view tidak ikut terkirim.

     View belum ada (migrasi 011 belum dijalankan) atau galat apa pun = []:
     rapor berperilaku persis seperti sebelum Fase 6 dan galatnya tidak
     sampai ke orang tua. Hanya kelas anak ini yang dibaca (kelas_id). */
  let kerangkaMateri = [];
  try {
    kerangkaMateri = susunKerangka(
      await ambilSemua(() =>
        db
          .from('kerangka_materi')
          .select('mapel, bulan, baris_sheet, nama_materi, tanggal')
          .eq('kelas_id', kelas.id)
          .order('urutan_bulan', { ascending: true })
          .order('mapel', { ascending: true })
          .order('baris_sheet', { ascending: true })
          .order('nama_materi', { ascending: true })
          .order('tanggal', { ascending: true })
      )
    );
  } catch {
    kerangkaMateri = [];
  }

  // --- Perbandingan kelas per bulan: teman sekelas tanpa identitas ---
  const perbandingan = {};
  BULAN_AJARAN.forEach((bulan) => {
    const baris = (nilaiKelas || [])
      .filter((r) => r.bulan === bulan)
      .sort((a, b) => acakTetap(a.nis).localeCompare(acakTetap(b.nis)))
      .map((r) => ({
        // Hanya anak itu sendiri yang bernama; teman sekelas dikosongkan.
        label: r.nis === nis ? anak.nama_panggilan : '',
        anak: r.nis === nis,
        rata_b_indo: angka(r.rata_b_indo),
        rata_mtk: angka(r.rata_mtk),
        rata_ipa: angka(r.rata_ipa),
        target_tahfidz: angka(r.target_tahfidz),
        capaian_tahfidz: angka(r.capaian_tahfidz),
        target_tahsin: angka(r.target_tahsin),
        capaian_tahsin: angka(r.capaian_tahsin),
        target_peng_bindo: angka(r.target_peng_bindo),
        capaian_peng_bindo: angka(r.capaian_peng_bindo),
        target_peng_mtk: angka(r.target_peng_mtk),
        capaian_peng_mtk: angka(r.capaian_peng_mtk),
      }));

    // Bulan tanpa satu pun nilai terisi sengaja tidak dimasukkan: baris
    // memang selalu ada untuk kedua belas bulan (sinkronisasi membuatnya
    // sekaligus), sehingga menyertakan semuanya membuat pemilih bulan
    // menawarkan Juni dan mendarat di sana sepanjang tahun ajaran.
    if (adaIsiBulan(baris)) perbandingan[bulan] = baris;
  });

  db.from('akses_ortu')
    .update({ terakhir_dibuka: new Date().toISOString() })
    .eq('token', token)
    .then(() => {}, () => {});

  // Riwayatnya (migrasi 006) -- akses_ortu.terakhir_dibuka di atas cuma
  // menyimpan yang TERBARU. Gagal diam-diam kalau migrasinya belum
  // dijalankan, sama seperti update di atas.
  db.from('akses_dibuka')
    .insert({ nis })
    .then(() => {}, () => {});

  return NextResponse.json({
    anak: { nama_lengkap: anak.nama_lengkap, nama_panggilan: anak.nama_panggilan },
    sekolah: { nama: namaSekolah, jenjang: jenjangSekolah },
    kelas: {
      nama_kelas: kelas.nama_kelas,
      wali_kelas: kelas.wali_kelas,
      tahun_ajaran: kelas.tahun_ajaran,
      target_akademik: angka(kelas.target_akademik) ?? 90,
    },
    tahunAjaranTersedia: [...new Set(daftarKelas.map((k) => k.tahun_ajaran))],
    bulanan,
    perbandingan,
    materi,
    kerangkaMateri,
  });
}

/** Menjaga NULL tetap NULL. Nilai 0 yang sah tidak boleh berubah jadi null. */
function angka(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

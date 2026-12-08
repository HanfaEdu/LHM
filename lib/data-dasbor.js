import { supabase } from '@/lib/supabase';
import { BULAN_AJARAN } from '@/quran_mapping';
import { adaIsiBulan, potongTargetBulanKosong } from '@/lib/statistik';
import { tampilKelas } from '@/lib/kelas';
import { ambilSemua } from '@/lib/ambil-semua';

/**
 * Pengambilan data untuk dasbor guru & kepala sekolah.
 *
 * Query dilakukan dari browser memakai anon key, jadi seluruh pembatasan
 * akses ditegakkan oleh RLS di Postgres — bukan oleh kode di halaman ini.
 * Wali kelas yang mencoba memuat kelas lain akan menerima nol baris dari
 * database, bukan sekadar tampilan yang disembunyikan.
 */

/** Profil pengguna yang sedang login (kepala sekolah / wali kelas). */
export async function muatProfil(email) {
  const { data, error } = await supabase
    .from('users_access')
    .select('email, nama, role, nama_kelas')
    .eq('email', email.toLowerCase().trim())
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Semua kelas yang boleh dilihat pengguna ini (RLS yang menyaring). */
export async function muatDaftarKelas() {
  /* Diambil halaman demi halaman: biro akademik melihat kelas seluruh
     sekolah di areanya, dan jumlahnya akan melewati batas 1.000 baris
     per query. `id` ditambahkan sebagai pembeda terakhir supaya urutan
     antarhalaman tetap (urutan tahun/nama saja tidak unik). */
  return ambilSemua(() =>
    supabase
      .from('kelas')
      .select('id, sekolah_id, tahun_ajaran, nama_kelas, wali_kelas, target_akademik')
      .order('tahun_ajaran', { ascending: false })
      .order('nama_kelas', { ascending: true })
      .order('id', { ascending: true })
  );
}

/**
 * Nama sekolah tempat pengguna ini bertugas.
 *
 * Query TERPISAH, bukan disisipkan ke dalam muatDaftarKelas(). Kalau
 * disisipkan sebagai relasi (`sekolah:sekolah_id (nama)`), PostgREST
 * menjawab GALAT -- bukan null -- pada database yang belum menjalankan
 * migrasi multi-sekolah, dan galat itu akan menjatuhkan seluruh dasbor.
 * Dipisahkan begini, kegagalannya tertelan di sini dan kepala halaman
 * cukup memakai nama cadangannya.
 *
 * RLS yang menentukan barisnya: tiap pengguna hanya melihat sekolahnya
 * sendiri, kecuali direktur area yang melihat seluruh sekolah di
 * areanya.
 */
export async function muatDaftarSekolah() {
  try {
    const { data, error } = await supabase
      .from('sekolah')
      .select('id, kode, nama, area, jenjang, link_lhm')
      .order('nama', { ascending: true });

    if (error) return [];
    return data || [];
  } catch {
    // Tabelnya belum ada (migrasi belum dijalankan). Bukan kegagalan
    // yang perlu diteruskan -- dasbor tetap berjalan tanpa ini.
    return [];
  }
}

/**
 * Satu sekolah saja -- dipakai dasbor wali kelas, yang menurut RLS
 * memang tidak pernah melihat lebih dari satu.
 */
export async function muatSekolah() {
  const daftar = await muatDaftarSekolah();
  return daftar.length ? daftar[0] : null;
}

/**
 * Nilai satu kelas untuk seluruh tahun ajaran, sudah digabung dengan
 * identitas siswa dan dikelompokkan per bulan.
 */
export async function muatNilaiKelas(kelasId) {
  // Halaman demi halaman (lib/ambil-semua.js), diurutkan menurut kunci
  // utama supaya tidak ada baris yang terbaca dua kali atau terlewat.
  const [nilai, penempatan] = await Promise.all([
    ambilSemua(() =>
      supabase
        .from('nilai_bulanan')
        .select('*')
        .eq('kelas_id', kelasId)
        .order('id', { ascending: true })
    ),
    ambilSemua(() =>
      supabase
        .from('penempatan')
        .select('nis, siswa:nis (nis, nama_lengkap, nama_panggilan)')
        .eq('kelas_id', kelasId)
        .order('id', { ascending: true })
    ),
  ]);

  const identitas = new Map(
    (penempatan || [])
      .map((p) => p.siswa)
      .filter(Boolean)
      .map((s) => [s.nis, s])
  );

  const perBulan = {};
  BULAN_AJARAN.forEach((bulan) => {
    const baris = (nilai || [])
      .filter((n) => n.bulan === bulan)
      .map((n) => {
        const s = identitas.get(n.nis);
        return {
          ...n,
          nama_lengkap: s?.nama_lengkap || n.nis,
          nama_panggilan: s?.nama_panggilan || n.nis,
        };
      })
      .sort((a, b) => a.nama_panggilan.localeCompare(b.nama_panggilan, 'id'));

    if (baris.length) perBulan[bulan] = baris;
  });

  return { perBulan, jumlahSiswa: identitas.size };
}

/* Kolom nilai_materi yang dibutuhkan lib/catatan-materi.js. `nis` hanya
   untuk pembacaan satu kelas (dikelompokkan per siswa di sisi peramban). */
const KOLOM_MATERI = 'mapel, baris_sheet, bulan, tanggal, nama_materi, nilai, status';

/**
 * Catatan Materi satu siswa pada satu kelas, seluruh bulan -- dimuat MALAS,
 * hanya ketika siswanya dibuka di Telusur Satu Siswa.
 *
 * Kegagalan APA PUN (tabel belum ada karena migrasi 010 belum dijalankan,
 * galat jaringan, RLS) menjadi larik kosong, bukan lemparan: kartu Catatan
 * Materi cuma tambahan, dan halaman harus tampil persis seperti sebelum
 * fitur ini ada, tanpa pesan galat (RENCANA_CATATAN_MATERI 13.1). Hasil
 * separuh jalan tidak pernah dikembalikan: ambilSemua melempar pada galat
 * halaman mana pun, dan lemparan itu di sini menjadi [] utuh.
 */
export async function muatMateriSiswa(kelasId, nis) {
  if (!kelasId || !nis) return [];
  try {
    return await ambilSemua(() =>
      supabase
        .from('nilai_materi')
        .select(KOLOM_MATERI)
        .eq('kelas_id', kelasId)
        .eq('nis', nis)
        .order('id', { ascending: true })
    );
  } catch {
    return [];
  }
}

/**
 * Catatan Materi SELURUH siswa satu kelas pada SATU bulan -- untuk alasan
 * materi di daftar Perlu Pendampingan. Dimuat malas: hanya kelas dan bulan
 * yang sedang dibuka, bukan semua kelas. Aturan galat sama dengan
 * muatMateriSiswa: gagal = [] dan alasan tidak berubah.
 */
export async function muatMateriKelas(kelasId, bulan) {
  if (!kelasId || !bulan) return [];
  try {
    return await ambilSemua(() =>
      supabase
        .from('nilai_materi')
        .select(`nis, ${KOLOM_MATERI}`)
        .eq('kelas_id', kelasId)
        .eq('bulan', bulan)
        .order('id', { ascending: true })
    );
  } catch {
    return [];
  }
}

/**
 * Kerangka penilaian SATU kelas pada SATU bulan (F6-1), hanya untuk
 * menomori label materi: kolomnya cuma mapel, bulan, baris_sheet,
 * nama_materi, tanggal -- tanpa nis, nilai, status. Dimuat malas, hanya
 * ketika Telusur kepala sekolah membuka siswa dari kelas yang BERBEDA dari
 * kelas fokus (kelas fokus sudah punya `materiKelas`, dan kerangkanya
 * diturunkan dari sana tanpa permintaan baru).
 *
 * Dibaca dari tabel nilai_materi (RLS yang sama dengan muatMateriKelas),
 * bukan dari view kerangka_materi: dasbor tidak boleh bergantung pada
 * migrasi 011, yang hanya melayani rapor orang tua lewat service_role.
 * Aturan galat sama dengan pemuat lain: gagal APA PUN = [] dan label
 * kembali dihitung dari baris siswa itu sendiri, tanpa pesan galat.
 */
export async function muatKerangkaMateri(kelasId, bulan) {
  if (!kelasId || !bulan) return [];
  try {
    return await ambilSemua(() =>
      supabase
        .from('nilai_materi')
        .select('mapel, bulan, baris_sheet, nama_materi, tanggal')
        .eq('kelas_id', kelasId)
        .eq('bulan', bulan)
        .order('id', { ascending: true })
    );
  } catch {
    return [];
  }
}

/**
 * Bulan-bulan yang sudah benar-benar dinilai, urut menurut tahun ajaran.
 *
 * Diukur dari isi barisnya, bukan dari ada-tidaknya baris: sinkronisasi
 * membuat baris untuk kedua belas bulan sekaligus, sehingga menghitung
 * baris saja membuat seluruh tahun tampak sudah terisi.
 */
export function bulanTerisi(perBulan) {
  return BULAN_AJARAN.filter((b) => adaIsiBulan(perBulan[b]));
}

/**
 * Kumpulan siswa yang pernah muncul di perBulan satu kelas.
 *
 * Diambil dari gabungan seluruh bulan, bukan hanya satu bulan tertentu --
 * siswa yang bulan ini belum dinilai tetap harus muncul di daftar pilihan,
 * bukan hilang begitu saja.
 */
export function siswaDalamKelas(perBulan) {
  const map = new Map();
  Object.values(perBulan).forEach((baris) => {
    baris.forEach((b) => {
      if (!map.has(b.nis)) map.set(b.nis, b);
    });
  });
  return [...map.values()].sort((a, b) =>
    a.nama_panggilan.localeCompare(b.nama_panggilan, 'id')
  );
}

/**
 * Menyusun ulang perBulan satu kelas (per bulan -> banyak siswa) menjadi
 * satu siswa -> 12 bulan, format yang dipakai grafik tahunan per siswa
 * (sama seperti yang dilihat orang tua di /rapor/[token]).
 */
export function susunBulananSiswa(perBulan, nis) {
  return potongTargetBulanKosong(BULAN_AJARAN.map((bulan) => {
    const baris = (perBulan[bulan] || []).find((b) => b.nis === nis) || {};
    return {
      bulan,
      rata_b_indo: nilaiAtauNull(baris.rata_b_indo),
      rata_mtk: nilaiAtauNull(baris.rata_mtk),
      rata_ipa: nilaiAtauNull(baris.rata_ipa),
      target_tahfidz: nilaiAtauNull(baris.target_tahfidz),
      capaian_tahfidz: nilaiAtauNull(baris.capaian_tahfidz),
      target_tahsin: nilaiAtauNull(baris.target_tahsin),
      capaian_tahsin: nilaiAtauNull(baris.capaian_tahsin),
      // Playgroup: B. Indonesia & Matematika berbentuk poin (lib/poin.js).
      target_peng_bindo: nilaiAtauNull(baris.target_peng_bindo),
      capaian_peng_bindo: nilaiAtauNull(baris.capaian_peng_bindo),
      target_peng_mtk: nilaiAtauNull(baris.target_peng_mtk),
      capaian_peng_mtk: nilaiAtauNull(baris.capaian_peng_mtk),
    };
  }));
}

function nilaiAtauNull(v) {
  return v === null || v === undefined || v === '' ? null : v;
}

/**
 * Log layanan WhatsApp orang tua (lihat app/api/wa/route.js), digabung
 * dengan nama anak di sisi browser -- sama seperti muatNilaiKelas()
 * menggabung nilai dengan identitas siswa.
 *
 * TIDAK bisa digabung lewat satu query PostgREST: pengirim dicocokkan ke
 * siswa.wa_normal lewat operator larik (@>), bukan lewat kunci asing,
 * dan PostgREST hanya bisa menyisipkan (embed) relasi yang bertumpu pada
 * foreign key. wa_pesan sengaja tidak menyimpan nis siswa -- satu nomor
 * bisa menjawab untuk lebih dari satu anak (kakak-adik), dan sebaliknya.
 *
 * Baris yang tampil sudah dibatasi RLS (migrasi 005): kepala sekolah
 * hanya menerima wa_pesan yang pengirimnya cocok siswa di sekolah yang
 * boleh ia lihat, jadi penyaringan sekolah di sini tidak diperlukan lagi.
 */
export async function muatLogWa() {
  const [{ data: pesan, error: e1 }, siswa] = await Promise.all([
    // 500 pesan terbaru adalah daftar yang DITAMPILKAN, bukan hitungan
    // -- batasnya memang disengaja dan tidak diganti ambilSemua.
    supabase
      .from('wa_pesan')
      .select('id, pengirim, hasil, jumlah_anak, dibuat_pada')
      .order('dibuat_pada', { ascending: false })
      .limit(500),
    // Seluruh siswa yang boleh dilihat: dipakai mencocokkan nomor ke
    // nama anak, jadi siswa yang terpotong di 1.000 membuat pengirimnya
    // tampil tanpa nama anak.
    ambilSemua(() =>
      supabase
        .from('siswa')
        .select('nama_lengkap, nama_panggilan, wa_normal')
        .order('nis', { ascending: true })
    ),
  ]);

  if (e1) throw e1;

  // Larik siswa per nomor, bukan Map nomor->satu siswa: nomor yang sama
  // wajar menjawab untuk beberapa anak sekaligus (kakak-adik).
  const siswaPerNomor = new Map();
  for (const s of siswa || []) {
    for (const nomor of s.wa_normal || []) {
      if (!siswaPerNomor.has(nomor)) siswaPerNomor.set(nomor, []);
      siswaPerNomor.get(nomor).push(s);
    }
  }

  return (pesan || []).map((p) => ({
    ...p,
    anak: siswaPerNomor.get(p.pengirim) || [],
  }));
}

/**
 * Log setiap kali rapor dibuka orang tua (migrasi 006), plus ringkasan
 * per anak -- untuk menjawab "siapa yang sering buka" dan "siapa yang
 * belum pernah buka", bukan cuma "kapan terakhir".
 *
 * status/aktif/terakhir_dibuka WAJIB lewat /api/tautan, BUKAN query
 * langsung ke akses_ortu: tabel itu sengaja tidak punya satu pun policy
 * SELECT (lihat app/api/tautan/route.js) karena menyimpan token, jadi
 * query langsung dari sini akan selalu kembali KOSONG -- bukan galat,
 * cuma nol baris -- dan seluruh anak akan salah tampil "belum
 * diterbitkan" walau tautannya sudah aktif. /api/tautan sudah menghitung
 * ulang aksi 'daftar' persis untuk halaman Tautan Orang Tua; dipakai lagi
 * di sini alih-alih membuat jalur server baru.
 *
 * akses_dibuka beda ceritanya: nis di sana BENAR-BENAR kunci asing ke
 * siswa dan sudah punya policy SELECT sendiri (migrasi 006), jadi bisa
 * dibaca langsung dan disisipkan (embed) lewat satu query PostgREST.
 */
export async function muatLogAksesRapor() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('Sesi berakhir. Silakan masuk kembali.');

  // Tahun ajaran TERKINI: muatDaftarKelas() sudah mengurutkannya menurun,
  // sama seperti nilai bawaan di dasbor kepala sekolah.
  const kelas = await muatDaftarKelas();
  const tahunAjaran = kelas[0]?.tahun_ajaran;
  if (!tahunAjaran) return { ringkasan: [], riwayat: [] };

  const [daftarRespons, { data: riwayat, error: eRiwayat }, semuaBuka] = await Promise.all([
    fetch('/api/tautan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ aksi: 'daftar', tahunAjaran }),
    }),
    supabase
      .from('akses_dibuka')
      .select('id, nis, dibuka_pada, siswa:nis (nama_lengkap, nama_panggilan)')
      .order('dibuka_pada', { ascending: false })
      .limit(2000),
    /* Hitungan per anak diambil dari SELURUH riwayat, hanya dua kolom
       (tanpa menyisipkan siswa). Daftar tampil di atas dibatasi 2.000
       baris terbaru; menghitung dari daftar itu membuat "berapa kali
       dibuka" salah begitu riwayat melewati 2.000. */
    ambilSemua(() =>
      supabase
        .from('akses_dibuka')
        .select('nis, dibuka_pada')
        .order('id', { ascending: true })
    ),
  ]);

  const isiDaftar = await daftarRespons.json();
  if (!daftarRespons.ok) throw new Error(isiDaftar.error || 'Gagal memuat daftar siswa.');
  if (eRiwayat) throw eRiwayat;

  const jumlahPer = new Map();
  const terakhirLogPer = new Map();
  for (const r of semuaBuka) {
    jumlahPer.set(r.nis, (jumlahPer.get(r.nis) || 0) + 1);
    // Urutannya menurut id, bukan waktu: yang terbaru dicari lewat
    // perbandingan waktu, bukan lewat posisi.
    const sebelumnya = terakhirLogPer.get(r.nis);
    if (!sebelumnya || Date.parse(r.dibuka_pada) > Date.parse(sebelumnya)) {
      terakhirLogPer.set(r.nis, r.dibuka_pada);
    }
  }

  const ringkasan = (isiDaftar.daftar || []).map((d) => {
    const jumlahDibuka = jumlahPer.get(d.nis) || 0;
    // d.terakhir_dibuka dipakai sebagai cadangan: rapor yang dibuka
    // SEBELUM migrasi 006 tidak akan pernah muncul di akses_dibuka, dan
    // tanpa ini anak itu tampak seolah belum pernah dibuka sama sekali.
    const terakhirDibuka = terakhirLogPer.get(d.nis) || d.terakhir_dibuka || null;

    let status;
    if (!d.token || !d.aktif) status = 'belum_terbit';
    else if (!terakhirDibuka) status = 'belum_dibuka';
    else status = 'sudah_dibuka';

    return {
      nis: d.nis,
      nama_lengkap: d.nama_lengkap,
      nama_panggilan: d.nama_panggilan,
      // Hanya tampilan: PG "PLAYGROUP" -> "Playgroup" (lib/kelas.js).
      kelas: d.nama_kelas ? tampilKelas(d.nama_kelas, d.jenjang) : null,
      status,
      jumlahDibuka,
      terakhirDibuka,
    };
  });

  return { ringkasan, riwayat: riwayat || [] };
}

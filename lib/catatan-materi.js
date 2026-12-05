/**
 * Catatan Materi: aturan penggolongan dan penyusunan kalimat.
 *
 * Fungsi di sini MURNI -- masuk data nilai per materi satu siswa, keluar
 * struktur data dan kalimat. Tidak menyentuh database, jaringan, maupun
 * React; komponen tampilan hanya merender hasilnya dan tidak boleh
 * menghitung ulang. Alasannya: kalimat inilah yang disetujui pemilik
 * (Gerbang A), jadi seluruh aturannya harus terkumpul di satu tempat yang
 * bisa diuji tanpa menjalankan aplikasi.
 *
 * Aturan pokok (docs/RENCANA_CATATAN_MATERI.md bagian 3.2 dan 4.1):
 *  - Penggolongan PER MATERI, dari nilai yang sudah dibulatkan
 *    (nilaiTampil), supaya angka yang tertulis dan golongannya tidak
 *    pernah bertentangan.
 *  - izin/sakit bukan nol dan bukan nilai lemah; kosong berarti belum
 *    dinilai. Ketiganya mencegah klaim "memahami seluruh materi".
 *  - Nama disebut SEMUA atau hanya jumlahnya, tidak pernah sebagian
 *    (RENCANA_OPTIMASI 1.2). Daftar lengkap untuk >= 4 nama dikembalikan di
 *    `rincian` agar tampilan menaruhnya di <details>.
 *  - Data kosong tidak pernah menjadi galat maupun kotak kosong.
 *  - Label "sangat kurang" hanya untuk guru/kepala sekolah; orang tua tidak
 *    pernah membacanya.
 */
import { gabung, mapelSkor, nilaiTampil } from './statistik.js';

/** Nilai terendah golongan "baik"; di bawahnya "cukup" (K7). */
const BATAS_BAIK = 76;
/** Nilai terendah golongan "cukup"; di bawahnya "sangat kurang" (K7). */
const BATAS_CUKUP = 60;
/** Target kelas bila tidak diberikan -- sama dengan bawaan seluruh dasbor. */
const TARGET_BAWAAN = 90;
/** Paling banyak nama yang disebut di kalimat; lebih dari itu hanya jumlah. */
const MAKS_NAMA = 3;

/**
 * Ambang "sangat baik" = target kelas, tetapi tidak pernah di bawah 76.
 * Contoh: target 90 -> baik 76-89; target 80 -> baik 76-79; target 70 ->
 * sangat baik mulai 76 (golongan baik tidak ada).
 */
export function ambangSangatBaik(target) {
  // Number(null) adalah 0, jadi target yang tak diberikan harus dicegat lebih dulu.
  const t = target === null || target === undefined || target === '' ? NaN : Number(target);
  return Math.max(Number.isFinite(t) ? t : TARGET_BAWAAN, BATAS_BAIK);
}

/**
 * Golongan satu nilai: 'sangat_baik' | 'baik' | 'cukup' | 'sangat_kurang'.
 * Nilai dibulatkan lebih dulu; null bila bukan angka.
 */
export function golongkanNilai(nilai, target) {
  if (nilai === null || nilai === undefined || nilai === '') return null;
  if (!Number.isFinite(Number(nilai))) return null;
  const n = nilaiTampil(nilai);
  if (n >= ambangSangatBaik(target)) return 'sangat_baik';
  if (n >= BATAS_BAIK) return 'baik';
  if (n >= BATAS_CUKUP) return 'cukup';
  return 'sangat_kurang';
}

/**
 * Merapikan nama materi UNTUK TAMPILAN SAJA: potong spasi tepi, rapatkan
 * spasi ganda, huruf pertama kapital. Masukan tidak diubah; kosong -> null.
 */
export function rapikanNamaMateri(nama) {
  if (nama === null || nama === undefined) return null;
  const bersih = String(nama).replace(/\s+/g, ' ').trim();
  if (!bersih) return null;
  return bersih.charAt(0).toUpperCase() + bersih.slice(1);
}

const kapital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Kunci baris di database ('b_indo') dari kunci mapel aplikasi ('rata_b_indo'). */
const kodeMapel = (m) => String(m.kunci).replace(/^rata_/, '');

const samaBulan = (a, b) =>
  String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

/**
 * Menormalkan satu baris masukan. Status yang tidak dikenal dan nilai yang
 * bukan angka diperlakukan sebagai 'tak_terbaca' -- tidak dihitung, tetapi
 * tidak pernah menjatuhkan fungsi.
 */
function normalkan(b, urutan) {
  const nama = rapikanNamaMateri(b.nama_materi);
  const tanggal = Number.isInteger(Number(b.tanggal)) && Number(b.tanggal) >= 1 && Number(b.tanggal) <= 31 && b.tanggal !== null && b.tanggal !== ''
    ? Number(b.tanggal)
    : null;
  let status = b.status ?? null;
  let nilai = null;
  const adaNilai = b.nilai !== null && b.nilai !== undefined && b.nilai !== '';
  if (status === null && adaNilai) {
    const n = Number(b.nilai);
    if (!Number.isFinite(n)) status = 'tak_terbaca';
    else if (n < 0 || n > 100) status = 'di_luar_rentang';
    else nilai = n;
  } else if (status === null) {
    status = 'kosong';
  } else if (!['izin', 'sakit', 'kosong', 'tak_terbaca', 'di_luar_rentang'].includes(status)) {
    status = 'tak_terbaca';
  }
  return { nama, tanggal, bulan: b.bulan, baris: Number(b.baris_sheet) || 0, urutan, nilai, status };
}

/**
 * Nama yang ditampilkan untuk satu baris. Baris tanpa nama dilabeli dari
 * tanggal atau urutannya -- nama materi TIDAK PERNAH dikarang, dan nilai
 * rendah pada baris tanpa nama tetap disebut.
 */
function labelBaris(r) {
  if (r.nama) return r.nama;
  if (r.tanggal !== null) return `penilaian tgl ${r.tanggal} ${r.bulan}`;
  return `penilaian ke-${r.urutan} bulan ${r.bulan}`;
}

/** Urutan nama: nilai (yang tampil) naik, lalu urutan baris di sheet. */
const urutNilai = (a, b) => a.tampil - b.tampil || a.baris - b.baris;

const GOLONGAN_GURU = { baik: 'baik', cukup: 'cukup', sangat_kurang: 'sangat kurang' };

/** "Pecahan (55, sangat kurang)" untuk guru; "Pecahan (55)" untuk orang tua. */
function butir(item, pembaca) {
  if (pembaca === 'guru' && item.golongan !== 'baik') {
    return `${item.nama} (${item.tampil}, ${GOLONGAN_GURU[item.golongan]})`;
  }
  return `${item.nama} (${item.tampil})`;
}

/** Satu ayat yang menyebut semua nama bila <= MAKS_NAMA, jika tidak hanya jumlah. */
function sebutDaftar(items, pembaca) {
  return gabung(items.map((i) => butir(i, pembaca)));
}

const ALASAN = { izin: 'izin', sakit: 'sakit' };

/**
 * Menyusun satu mapel. Mengembalikan null bila mapel itu tidak punya baris
 * pada bulan tersebut (tidak ada yang bisa ditampilkan).
 */
function susunMapel(m, semuaBaris, bulan, target, pembaca, nama) {
  const kode = kodeMapel(m);
  const baris = semuaBaris
    .filter((b) => b && typeof b === 'object' && b.mapel === kode && samaBulan(b.bulan, bulan))
    .sort((a, b) => (Number(a.baris_sheet) || 0) - (Number(b.baris_sheet) || 0))
    .map((b, i) => normalkan({ ...b, bulan: String(b.bulan ?? bulan).trim() }, i + 1));
  if (!baris.length) return null;

  const ambang = ambangSangatBaik(target);
  const tanpaNama = baris.filter((r) => !r.nama).length;
  const dinilaiBaris = baris.filter((r) => r.nilai !== null);
  const izinBaris = baris.filter((r) => r.status === 'izin' || r.status === 'sakit');
  const kosongBaris = baris.filter((r) => r.status === 'kosong');
  const takTerbaca = baris.filter((r) => r.status === 'tak_terbaca').length;
  const luarRentang = baris.filter((r) => r.status === 'di_luar_rentang').length;

  const item = (r) => ({
    nama: labelBaris(r),
    namaAsli: r.nama,
    nilai: r.nilai,
    tampil: r.nilai === null ? null : nilaiTampil(r.nilai),
    golongan: r.nilai === null ? null : golongkanNilai(r.nilai, target),
    baris: r.baris,
  });
  const nilaiItems = dinilaiBaris.map(item);
  const kurang = nilaiItems.filter((i) => i.golongan === 'cukup' || i.golongan === 'sangat_kurang').sort(urutNilai);
  const sangatKurang = kurang.filter((i) => i.golongan === 'sangat_kurang');
  const cukup = kurang.filter((i) => i.golongan === 'cukup');
  const dapatDitingkatkan = nilaiItems.filter((i) => i.golongan === 'baik').sort(urutNilai);
  const sangatBaik = nilaiItems.filter((i) => i.golongan === 'sangat_baik').length;
  const tidakIkut = izinBaris.map((r) => ({ nama: labelBaris(r), alasan: ALASAN[r.status], baris: r.baris }));
  const belumDinilai = kosongBaris.map((r) => ({ nama: labelBaris(r), baris: r.baris }));

  const dasar = {
    kunci: m.kunci,
    label: m.label,
    kurang,
    dapatDitingkatkan,
    sangatBaik,
    dinilai: dinilaiBaris.length,
    tidakIkut,
    belumDinilai,
    tanpaNama,
    perluRincian: false,
    rincian: [],
    catatan: [],
  };

  /* Seluruh baris sebulan tanpa nama: kartu materi mapel ini tidak tampil;
     tampilan memakai kalimat angka yang sudah ada. Hanya guru diberi tahu. */
  if (tanpaNama === baris.length) {
    return {
      ...dasar,
      status: 'tanpa_nama',
      kalimat: null,
      catatan: pembaca === 'guru'
        ? [`${tanpaNama} penilaian belum diberi nama materi.`, ...catatanTakDihitung(takTerbaca, luarRentang)]
        : [],
    };
  }

  const total = dinilaiBaris.length + izinBaris.length + kosongBaris.length;
  const adaTakIkut = izinBaris.length + kosongBaris.length > 0;
  const rincian = [];
  const bagian = []; // ayat berhuruf kecil di awal; yang pertama diberi awalan label.

  /** Menyebut daftar sekaligus mencatat rincian bila kolaps ke jumlah. */
  const daftarAtauJumlah = (items, judul, jumlahTeks) => {
    if (items.length <= MAKS_NAMA) return null;
    rincian.push({ judul, butir: items.map((i) => butir(i, pembaca)) });
    return jumlahTeks;
  };

  if (pembaca === 'guru') {
    const masalah = kurang;
    if (masalah.length) {
      const kolaps = daftarAtauJumlah(
        masalah,
        'Perlu pendampingan',
        `perlu pendampingan pada ${masalah.length} dari ${total} materi`,
      );
      if (kolaps) {
        bagian.push(kolaps);
      } else {
        const potong = [];
        if (sangatKurang.length) potong.push(`pendampingan khusus pada ${sebutDaftar(sangatKurang, pembaca)}`);
        if (cukup.length) potong.push(`pendampingan pada ${sebutDaftar(cukup, pembaca)}`);
        bagian.push(`perlu ${gabung(potong)}`);
      }
    }
    if (dapatDitingkatkan.length) {
      const kolaps = daftarAtauJumlah(
        dapatDitingkatkan,
        'Dapat ditingkatkan',
        `dapat ditingkatkan pada ${dapatDitingkatkan.length} dari ${total} materi`,
      );
      bagian.push(kolaps || `dapat ditingkatkan pada ${sebutDaftar(dapatDitingkatkan, pembaca)}`);
    }
    // Hitungan sangat baik menutup bagian masalah, supaya ayat pertama selalu yang perlu ditindak.
    if (sangatBaik > 0 && (masalah.length || dapatDitingkatkan.length)) {
      bagian.push(
        adaTakIkut
          ? `${sangatBaik} dari ${dinilaiBaris.length} materi yang dinilai sangat baik`
          : `${sangatBaik} dari ${dinilaiBaris.length} materi sangat baik`,
      );
    }
    /* Klaim bersih hanya bila tak ada izin/sakit/kosong; kalau ada, varian "yang dinilai". */
    if (dinilaiBaris.length && !masalah.length && !dapatDitingkatkan.length) {
      bagian.unshift(
        adaTakIkut
          ? `seluruh materi yang dinilai (${dinilaiBaris.length} dari ${total}) sudah sangat baik`
          : `seluruh materi (${dinilaiBaris.length} dari ${dinilaiBaris.length}) sudah sangat baik`,
      );
    }
    for (const alasan of ['izin', 'sakit']) {
      const daftar = tidakIkut.filter((t) => t.alasan === alasan);
      if (!daftar.length) continue;
      const kolaps = daftarAtauJumlah(
        daftar,
        `Belum mengikuti karena ${alasan}`,
        `belum mengikuti ${daftar.length} materi karena ${alasan}`,
      );
      if (kolaps) {
        // butir() menambah "(nilai)" -- untuk materi tanpa nilai cukup nama saja.
        rincian[rincian.length - 1].butir = daftar.map((d) => d.nama);
        bagian.push(kolaps);
      } else {
        bagian.push(`belum mengikuti ${daftar.length} materi karena ${alasan}: ${gabung(daftar.map((d) => d.nama))}`);
      }
    }
    if (belumDinilai.length) bagian.push(`${belumDinilai.length} materi belum dinilai`);
  } else {
    const nm = nama;
    const bulanTeks = String(baris[0].bulan);
    if (dinilaiBaris.length && !kurang.length && !dapatDitingkatkan.length) {
      bagian.push(
        adaTakIkut
          ? `${nm} sudah sangat baik pada seluruh materi ${m.label} yang dinilai bulan ${bulanTeks} (${dinilaiBaris.length} dari ${total})`
          : `${nm} sudah memahami seluruh materi ${m.label} bulan ${bulanTeks}`,
      );
    } else if (sangatBaik > 0) {
      bagian.push(`${nm} sudah sangat baik pada ${sangatBaik} dari ${dinilaiBaris.length} materi ${m.label} bulan ${bulanTeks}`);
    }
    const lembut = (items, judul, awalan, jumlahKalimat) => {
      if (!items.length) return;
      const kolaps = daftarAtauJumlah(items, judul, jumlahKalimat);
      bagian.push(kolaps || `${awalan}: ${sebutDaftar(items, pembaca)}`);
    };
    if (kurang.length > MAKS_NAMA) {
      // Satu ayat jumlah untuk seluruh materi yang perlu didampingi.
      rincian.push({ judul: 'Perlu didampingi di rumah', butir: kurang.map((i) => butir(i, pembaca)) });
      bagian.push(`${nm} perlu didampingi di rumah pada ${kurang.length} dari ${total} materi ${m.label} bulan ${bulanTeks}`);
    } else {
      lembut(sangatKurang, '', 'Materi yang perlu pendampingan khusus');
      lembut(cukup, '', 'Materi yang perlu didampingi di rumah');
    }
    lembut(
      dapatDitingkatkan,
      'Masih bisa lebih tinggi',
      'Materi yang masih bisa lebih tinggi',
      `${nm} masih bisa meningkat pada ${dapatDitingkatkan.length} dari ${total} materi ${m.label} bulan ${bulanTeks}`,
    );
    for (const alasan of ['izin', 'sakit']) {
      const jumlah = tidakIkut.filter((t) => t.alasan === alasan).length;
      if (jumlah) bagian.push(`${nm} belum mengikuti penilaian ${jumlah} materi karena ${alasan}; materi ini dapat dipelajari ulang di rumah`);
    }
    if (belumDinilai.length) bagian.push(`${belumDinilai.length} materi belum dinilai`);
  }

  if (!bagian.length) {
    // Hanya teks tak terbaca / di luar rentang: tidak ada kalimat yang jujur untuk dibuat.
    return {
      ...dasar,
      status: 'tanpa_nilai',
      kalimat: null,
      catatan: pembaca === 'guru' ? catatanTakDihitung(takTerbaca, luarRentang) : [],
    };
  }

  const kalimat = pembaca === 'guru'
    ? bagian.map((b, i) => (i === 0 ? `${m.label}: ${b}.` : `${kapital(b)}.`)).join(' ')
    : bagian.map((b) => `${kapital(b)}.`).join(' ');

  return {
    ...dasar,
    status: 'ok',
    kalimat,
    perluRincian: rincian.length > 0,
    rincian,
    catatan: pembaca === 'guru' ? catatanTakDihitung(takTerbaca, luarRentang) : [],
  };
}

function catatanTakDihitung(takTerbaca, luarRentang) {
  const catatan = [];
  if (takTerbaca) catatan.push(`${takTerbaca} sel nilai berisi teks yang tidak terbaca sebagai angka dan tidak dihitung.`);
  if (luarRentang) catatan.push(`${luarRentang} sel nilai di luar 0-100 dan tidak dihitung.`);
  return catatan;
}

/**
 * Catatan Materi satu siswa untuk satu bulan.
 *
 * @param {object} p
 * @param {Array}  p.baris          nilai_materi satu siswa (semua mapel/bulan boleh); null/undefined/[] aman.
 * @param {Array}  p.mapel          daftar mapel dari mapelUntuk(jenjang); hanya mapel bernilai 0-100 dipakai.
 * @param {string} p.bulan          nama bulan seperti di data ("Juli").
 * @param {number} p.target         target kelas pada bulan itu.
 * @param {string} p.pembaca        'guru' (apa adanya) atau 'ortu' (dilembutkan).
 * @param {string} p.namaPanggilan  dipakai pada kalimat orang tua.
 * @returns {{ adaData: boolean, perMapel: Array }}
 */
export function susunCatatanSiswa({ baris, mapel, bulan, target, pembaca = 'guru', namaPanggilan } = {}) {
  const kosong = { adaData: false, perMapel: [] };
  if (!Array.isArray(baris) || !baris.length) return kosong;
  if (!Array.isArray(mapel)) return kosong;
  const daftarSkor = mapelSkor(mapel);
  if (!daftarSkor.length) return kosong; // mis. PG: mapel berbentuk poin

  const jenis = pembaca === 'ortu' ? 'ortu' : 'guru';
  const nama = String(namaPanggilan ?? '').trim() || 'Ananda';
  const perMapel = daftarSkor
    .map((m) => susunMapel(m, baris, bulan, target, jenis, nama))
    .filter(Boolean)
    // Orang tua hanya melihat yang berkalimat; catatan "belum diberi nama" itu urusan guru.
    .filter((x) => jenis === 'guru' || x.kalimat);
  return { adaData: perMapel.length > 0, perMapel };
}

/**
 * Alasan tambahan untuk daftar Perlu Pendampingan: nama materi yang belum
 * sangat baik pada satu mapel dan bulan. `mapel` boleh objek mapel atau
 * kuncinya ('rata_mtk'). Mengembalikan null bila tak ada yang perlu disebut.
 *
 * Sampai 3 nama ditulis semua; lebih dari itu hanya jumlahnya -- tidak
 * pernah sebagian.
 */
export function alasanMateri(baris, mapel, bulan, target) {
  if (!Array.isArray(baris) || !baris.length || !mapel) return null;
  const kunci = typeof mapel === 'string' ? mapel : mapel.kunci;
  const kode = String(kunci).replace(/^rata_/, '');
  const ambang = ambangSangatBaik(target);
  const lemah = baris
    .filter((b) => b && typeof b === 'object' && b.mapel === kode && samaBulan(b.bulan, bulan))
    .sort((a, b) => (Number(a.baris_sheet) || 0) - (Number(b.baris_sheet) || 0))
    .map((b, i) => normalkan({ ...b, bulan: String(b.bulan ?? bulan).trim() }, i + 1))
    .filter((r) => r.nilai !== null && nilaiTampil(r.nilai) < ambang)
    .map((r) => ({ nama: labelBaris(r), tampil: nilaiTampil(r.nilai), baris: r.baris }))
    .sort(urutNilai);
  if (!lemah.length) return null;
  if (lemah.length > MAKS_NAMA) {
    return { teks: `${lemah.length} materi belum sangat baik`, nama: lemah.map((l) => l.nama), jumlah: lemah.length };
  }
  return { teks: `materi: ${lemah.map((l) => l.nama).join(', ')}`, nama: lemah.map((l) => l.nama), jumlah: lemah.length };
}

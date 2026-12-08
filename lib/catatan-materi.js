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
 * spasi ganda (juga di dalam kurung: "( segitiga" -> "(segitiga",
 * "lingkaran )" -> "lingkaran)"), huruf pertama kapital. Masukan tidak
 * diubah; kosong -> null.
 */
export function rapikanNamaMateri(nama) {
  if (nama === null || nama === undefined) return null;
  const bersih = String(nama)
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
  if (!bersih) return null;
  // Kurung buka tak berpasangan (nama terpotong di sheet) ditutup di ujung;
  // kurung tutup yang berlebih dibiarkan.
  const kurang = (bersih.match(/\(/g) || []).length - (bersih.match(/\)/g) || []).length;
  const utuh = kurang > 0 ? bersih + ')'.repeat(kurang) : bersih;
  return utuh.charAt(0).toUpperCase() + utuh.slice(1);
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
export function normalkan(b, urutan) {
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
 * Label dasar satu baris, sebelum penomoran label kembar. Baris tanpa nama
 * dilabeli dari tanggal atau urutannya -- nama materi TIDAK PERNAH
 * dikarang, dan nilai rendah pada baris tanpa nama tetap disebut.
 *
 * Untuk orang tua bulan dibuang dari label: awalan kalimat sudah menyebut
 * "{Mapel} bulan {Bulan}" satu kali, dan R4 melarang mengulangnya.
 */
function labelDasar(r, pembaca) {
  if (r.nama) return r.nama;
  if (pembaca === 'ortu') {
    return r.tanggal !== null ? `penilaian tgl ${r.tanggal}` : `penilaian ke-${r.urutan}`;
  }
  if (r.tanggal !== null) return `penilaian tgl ${r.tanggal} ${r.bulan}`;
  return `penilaian ke-${r.urutan} bulan ${r.bulan}`;
}

/**
 * Menyiapkan baris satu mapel pada satu bulan: disaring, diurutkan menurut
 * baris_sheet, dinormalkan, dan diberi label. SATU fungsi untuk
 * susunCatatanSiswa dan alasanMateri, supaya penomoran label kembar
 * (R1) tidak pernah berbeda antara kartu dan daftar Perlu Pendampingan.
 *
 * Label kembar (tanpa membedakan huruf besar-kecil, baik nama materi maupun
 * "penilaian tgl ...") diberi akhiran ", ke-N" menurut urutan baris_sheet;
 * label yang unik tidak diberi akhiran. `namaDasar` menyimpan nama sebelum
 * akhiran, dipakai untuk batas panjang nama (R2).
 */
export function siapkanBaris(semuaBaris, kode, bulan, pembaca) {
  const baris = semuaBaris
    .filter((b) => b && typeof b === 'object' && b.mapel === kode && samaBulan(b.bulan, bulan))
    .sort((a, b) => (Number(a.baris_sheet) || 0) - (Number(b.baris_sheet) || 0))
    .map((b, i) => normalkan({ ...b, bulan: String(b.bulan ?? bulan).trim() }, i + 1));
  const kunci = (r) => labelDasar(r, pembaca).toLowerCase();
  const jumlah = new Map();
  for (const r of baris) jumlah.set(kunci(r), (jumlah.get(kunci(r)) || 0) + 1);
  const urutan = new Map();
  for (const r of baris) {
    const k = kunci(r);
    const n = (urutan.get(k) || 0) + 1;
    urutan.set(k, n);
    r.namaDasar = labelDasar(r, pembaca);
    r.label = jumlah.get(k) > 1 ? `${r.namaDasar}, ke-${n}` : r.namaDasar;
  }
  return baris;
}

/** Urutan nama: nilai (yang tampil) naik, lalu urutan baris di sheet. */
const urutNilai = (a, b) => a.tampil - b.tampil || a.baris - b.baris;

/** Nama lebih panjang dari ini tidak dimasukkan ke kalimat (R2). */
const MAKS_HURUF_NAMA = 60;

/**
 * Apakah semua nama dalam daftar boleh disebut di dalam kalimat: paling
 * banyak 3 DAN tidak ada yang lebih dari 60 huruf. Satu aturan untuk guru,
 * orang tua, dan alasanMateri. Bila tidak boleh, kalimat hanya memuat
 * jumlah dan daftar lengkap masuk `rincian` -- tidak pernah sebagian.
 */
function bolehSebut(items) {
  return items.length <= MAKS_NAMA && items.every((i) => i.namaDasar.length <= MAKS_HURUF_NAMA);
}

const GOLONGAN_GURU = { baik: 'baik', cukup: 'cukup', sangat_kurang: 'sangat kurang' };

/** "Pecahan (55, sangat kurang)" untuk guru; "Pecahan (55)" untuk orang tua. */
function butir(item, pembaca) {
  if (pembaca === 'guru' && item.golongan !== 'baik') {
    return `${item.nama} (${item.tampil}, ${GOLONGAN_GURU[item.golongan]})`;
  }
  return `${item.nama} (${item.tampil})`;
}

/** Satu ayat yang menyebut semua nama (bolehSebut sudah diperiksa pemanggil). */
function sebutDaftar(items, pembaca) {
  return gabung(items.map((i) => butir(i, pembaca)));
}

const ALASAN = { izin: 'izin', sakit: 'sakit' };

function catatanTakDihitung(takTerbaca, luarRentang) {
  const catatan = [];
  if (takTerbaca) catatan.push(`${takTerbaca} sel nilai berisi teks yang tidak terbaca sebagai angka dan tidak dihitung.`);
  if (luarRentang) catatan.push(`${luarRentang} sel nilai di luar 0-100 dan tidak dihitung.`);
  return catatan;
}

/**
 * Menyusun satu mapel. Mengembalikan null bila mapel itu tidak punya baris
 * pada bulan tersebut (tidak ada yang bisa ditampilkan).
 */
function susunMapel(m, semuaBaris, bulan, target, pembaca, nama) {
  const baris = siapkanBaris(semuaBaris, kodeMapel(m), bulan, pembaca);
  if (!baris.length) return null;

  const tanpaNama = baris.filter((r) => !r.nama).length;
  const dinilaiBaris = baris.filter((r) => r.nilai !== null);
  const izinBaris = baris.filter((r) => r.status === 'izin' || r.status === 'sakit');
  const kosongBaris = baris.filter((r) => r.status === 'kosong');
  const takTerbaca = baris.filter((r) => r.status === 'tak_terbaca').length;
  const luarRentang = baris.filter((r) => r.status === 'di_luar_rentang').length;

  const item = (r) => ({
    nama: r.label,
    namaDasar: r.namaDasar,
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
  const tidakIkut = izinBaris.map((r) => ({ nama: r.label, namaDasar: r.namaDasar, alasan: ALASAN[r.status], baris: r.baris }));
  const belumDinilai = kosongBaris.map((r) => ({ nama: r.label, baris: r.baris }));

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
  const catatanGuru = pembaca === 'guru' ? catatanTakDihitung(takTerbaca, luarRentang) : [];

  /* R3: tanpa nilai DAN tanpa izin/sakit (semua kosong, atau kosong ditambah
     teks tak terbaca). Bulan seperti itu juga tak punya rata-rata bulanan,
     jadi "N materi belum dinilai" sendirian hanya kebisingan. */
  if (!dinilaiBaris.length && !izinBaris.length) {
    return { ...dasar, status: 'tanpa_nilai', kalimat: null, catatan: catatanGuru };
  }

  /* Seluruh baris sebulan tanpa nama: kartu materi mapel ini tidak tampil;
     tampilan memakai kalimat angka yang sudah ada. Hanya guru diberi tahu. */
  if (tanpaNama === baris.length) {
    return {
      ...dasar,
      status: 'tanpa_nama',
      kalimat: null,
      catatan: pembaca === 'guru' ? [`${tanpaNama} penilaian belum diberi nama materi.`, ...catatanGuru] : [],
    };
  }

  const total = dinilaiBaris.length + izinBaris.length + kosongBaris.length;
  const adaTakIkut = izinBaris.length + kosongBaris.length > 0;
  const bersih = dinilaiBaris.length > 0 && !kurang.length && !dapatDitingkatkan.length;
  const rincian = [];
  const bagian = []; // ayat; yang pertama diberi awalan.
  let awalanSudahAda = false; // true bila ayat pertama sudah memuat mapel dan bulan.
  const bulanTeks = String(baris[0].bulan);

  const simpanRincian = (judul, items, terlihat, tampilkan) =>
    rincian.push({ judul, butir: items.map(tampilkan), terlihat });

  if (pembaca === 'guru') {
    if (kurang.length) {
      if (bolehSebut(kurang)) {
        const potong = [];
        if (sangatKurang.length) potong.push(`pendampingan khusus pada ${sebutDaftar(sangatKurang, pembaca)}`);
        if (cukup.length) potong.push(`pendampingan pada ${sebutDaftar(cukup, pembaca)}`);
        bagian.push(`perlu ${gabung(potong)}`);
      } else {
        simpanRincian('Perlu pendampingan', kurang, false, (i) => butir(i, pembaca));
        bagian.push(`perlu pendampingan pada ${kurang.length} dari ${total} materi`);
      }
    }
    if (dapatDitingkatkan.length) {
      if (bolehSebut(dapatDitingkatkan)) {
        bagian.push(`dapat ditingkatkan pada ${sebutDaftar(dapatDitingkatkan, pembaca)}`);
      } else {
        simpanRincian('Dapat ditingkatkan', dapatDitingkatkan, false, (i) => butir(i, pembaca));
        bagian.push(`dapat ditingkatkan pada ${dapatDitingkatkan.length} dari ${total} materi`);
      }
    }
    // Hitungan sangat baik menutup bagian masalah, supaya ayat pertama selalu yang perlu ditindak.
    if (sangatBaik > 0 && (kurang.length || dapatDitingkatkan.length)) {
      bagian.push(
        adaTakIkut
          ? `${sangatBaik} dari ${dinilaiBaris.length} materi yang dinilai sangat baik`
          : `${sangatBaik} dari ${dinilaiBaris.length} materi sangat baik`,
      );
    }
    /* Klaim bersih hanya bila tak ada izin/sakit/kosong; kalau ada, varian "yang dinilai". */
    if (bersih) {
      bagian.unshift(
        adaTakIkut
          ? `seluruh materi yang dinilai (${dinilaiBaris.length} dari ${total}) sudah sangat baik`
          : `seluruh materi (${dinilaiBaris.length} dari ${dinilaiBaris.length}) sudah sangat baik`,
      );
    }
    for (const alasan of ['izin', 'sakit']) {
      const daftar = tidakIkut.filter((t) => t.alasan === alasan);
      if (!daftar.length) continue;
      if (bolehSebut(daftar)) {
        bagian.push(`belum mengikuti ${daftar.length} materi karena ${alasan}: ${gabung(daftar.map((d) => d.nama))}`);
      } else {
        simpanRincian(`Belum mengikuti karena ${alasan}`, daftar, false, (d) => d.nama);
        bagian.push(`belum mengikuti ${daftar.length} materi karena ${alasan}`);
      }
    }
    if (belumDinilai.length) bagian.push(`${belumDinilai.length} materi belum dinilai`);
  } else {
    /* Gaya ringkas (R4): mapel dan bulan disebut SEKALI sebagai awalan ayat
       pertama; ayat berikutnya tidak mengulang nama anak, mapel, maupun bulan. */
    if (bersih && !adaTakIkut) {
      bagian.push(`${nama} sudah memahami seluruh materi ${m.label} bulan ${bulanTeks}`);
      awalanSudahAda = true;
    } else if (bersih) {
      bagian.push(`${nama} sudah sangat baik pada seluruh materi yang dinilai (${dinilaiBaris.length} dari ${total})`);
    } else if (sangatBaik > 0) {
      bagian.push(`${nama} sudah sangat baik pada ${sangatBaik} dari ${dinilaiBaris.length} materi`);
    }
    if (kurang.length) {
      if (bolehSebut(kurang)) {
        if (sangatKurang.length) bagian.push(`Perlu pendampingan khusus: ${sebutDaftar(sangatKurang, pembaca)}`);
        if (cukup.length) bagian.push(`Perlu didampingi di rumah: ${sebutDaftar(cukup, pembaca)}`);
      } else {
        simpanRincian('Perlu didampingi di rumah', kurang, true, (i) => butir(i, pembaca));
        bagian.push(`Perlu didampingi di rumah pada ${kurang.length} dari ${total} materi, daftarnya di bawah`);
      }
    }
    if (dapatDitingkatkan.length) {
      if (bolehSebut(dapatDitingkatkan)) {
        bagian.push(`Masih bisa lebih tinggi: ${sebutDaftar(dapatDitingkatkan, pembaca)}`);
      } else {
        simpanRincian('Masih bisa lebih tinggi', dapatDitingkatkan, false, (i) => butir(i, pembaca));
        bagian.push(`Masih bisa lebih tinggi pada ${dapatDitingkatkan.length} materi`);
      }
    }
    for (const alasan of ['izin', 'sakit']) {
      const daftar = tidakIkut.filter((t) => t.alasan === alasan);
      if (!daftar.length) continue;
      if (bolehSebut(daftar)) {
        bagian.push(`Belum mengikuti penilaian karena ${alasan}: ${gabung(daftar.map((d) => d.nama))}; dapat dipelajari ulang di rumah`);
      } else {
        simpanRincian(`Belum mengikuti karena ${alasan}`, daftar, true, (d) => d.nama);
        bagian.push(`Belum mengikuti penilaian ${daftar.length} materi karena ${alasan}; dapat dipelajari ulang di rumah`);
      }
    }
    if (belumDinilai.length) bagian.push(`${belumDinilai.length} materi belum dinilai`);
  }

  if (!bagian.length) {
    // Hanya teks tak terbaca / di luar rentang: tidak ada kalimat yang jujur untuk dibuat.
    return { ...dasar, status: 'tanpa_nilai', kalimat: null, catatan: catatanGuru };
  }

  const ayat = bagian.map(kapital);
  if (pembaca === 'guru') ayat[0] = `${m.label}: ${bagian[0]}`;
  else if (!awalanSudahAda) ayat[0] = `${m.label} bulan ${bulanTeks}: ${ayat[0]}`;
  const kalimat = ayat.map((a) => `${a}.`).join(' ');

  return {
    ...dasar,
    status: 'ok',
    kalimat,
    perluRincian: rincian.length > 0,
    rincian,
    catatan: catatanGuru,
  };
}

/**
 * Catatan Materi satu siswa untuk satu bulan.
 *
 * @param {object} p
 * @param {Array}  p.baris          nilai_materi satu siswa (semua mapel/bulan boleh); null/undefined/[] aman.
 * @param {Array}  p.mapel          daftar mapel dari mapelUntuk(jenjang); hanya mapel bernilai 0-100 dipakai.
 * @param {string} p.bulan          nama bulan seperti di data ("Juli").
 * @param {number} p.target         target kelas pada bulan itu.
 * @param {string} p.pembaca        'guru' (apa adanya) atau 'ortu' (dilembutkan, ringkas).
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
 * Aturan penyebutan sama dengan kalimat (bolehSebut): paling banyak 3 nama
 * dan tidak ada yang lebih dari 60 huruf; jika tidak, hanya jumlahnya --
 * tidak pernah sebagian. Label kembar bernomor lewat siapkanBaris.
 */
export function alasanMateri(baris, mapel, bulan, target) {
  if (!Array.isArray(baris) || !baris.length || !mapel) return null;
  const kunci = typeof mapel === 'string' ? mapel : mapel.kunci;
  const kode = String(kunci).replace(/^rata_/, '');
  const ambang = ambangSangatBaik(target);
  const lemah = siapkanBaris(baris, kode, bulan, 'guru')
    .filter((r) => r.nilai !== null && nilaiTampil(r.nilai) < ambang)
    .map((r) => ({ nama: r.label, namaDasar: r.namaDasar, tampil: nilaiTampil(r.nilai), baris: r.baris }))
    .sort(urutNilai);
  if (!lemah.length) return null;
  const nama = lemah.map((l) => l.nama);
  if (!bolehSebut(lemah)) {
    return { teks: `${lemah.length} materi belum sangat baik`, nama, jumlah: lemah.length };
  }
  return { teks: `materi: ${nama.join(', ')}`, nama, jumlah: lemah.length };
}

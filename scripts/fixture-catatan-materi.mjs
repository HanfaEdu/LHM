/**
 * Fixture SINTETIS untuk Catatan Materi (Fase 3). Dipakai bersama oleh
 * skrip uji tampilan/cetak dan oleh pembuat tangkapan layar.
 *
 * Tidak ada data nyata siswa: seluruh nama, NIS, dan nama materi di sini
 * dikarang, mengikuti pola bagian 2 RENCANA_CATATAN_MATERI.md. NIS memakai
 * awalan palsu "SDYFK-" yang sama dengan skrip uji lain.
 *
 * Peran tiap siswa (indeks sama dengan daftar NAMA di uji-tampilan-dasbor):
 *   281 Aisyah   bersih             semua materi >= target
 *   282 Bilal    materi lemah       MTK: Pecahan 55 (sangat kurang), Desimal 70 (cukup)
 *   283 Citra    izin               B. Indonesia: 2 materi izin; MTK golongan baik
 *   284 Danish   > 3 materi lemah   MTK: 4 lemah + 4 baik + 2 sangat baik (rincian terpakai)
 *   285 Elvira   tanpa data materi  kontrol: halaman tidak boleh berubah
 *   286 Faiz     B. Indonesia seluruhnya TANPA NAMA materi; MTK normal
 *   287 Ghina    Agustus: materi ada, tetapi rata-rata B. Indonesia bulan itu kosong
 */
export const KELAS_ID = 1;
export const NIS = {
  aisyah: 'SDYFK-281', bilal: 'SDYFK-282', citra: 'SDYFK-283', danish: 'SDYFK-284',
  elvira: 'SDYFK-285', faiz: 'SDYFK-286', ghina: 'SDYFK-287',
};

/** Nama panjang (> 60 huruf) untuk menguji meluber di ponsel 390px. */
export const NAMA_PANJANG =
  'Bangun datar: persegi, persegi panjang, segitiga, trapesium, jajargenjang, belah ketupat';

const BULAN_URUT = { Juli: 1, Agustus: 2, September: 3 };

/** daftar: [nama|null, nilai angka | 'izin' | 'sakit' | null(kosong)] */
function baris(nis, mapel, bulan, daftar, mulai = 7) {
  return daftar.map(([nama, isi], i) => {
    const angka = typeof isi === 'number';
    return {
      nis,
      kelas_id: KELAS_ID,
      mapel,
      baris_sheet: mulai + i,
      bulan,
      urutan_bulan: BULAN_URUT[bulan],
      tanggal: 2 + i,
      nama_materi: nama,
      nilai: angka ? isi : null,
      status: angka ? null : (isi ?? 'kosong'),
    };
  });
}

/** Seluruh baris nilai_materi fixture (belum diberi id). */
export function barisMateriDasar() {
  return [
    // Aisyah: bersih.
    ...baris(NIS.aisyah, 'b_indo', 'Juli', [['Membaca nyaring', 95], ['Menulis surat', 92], ['Puisi anak', 100]]),
    ...baris(NIS.aisyah, 'mtk', 'Juli', [['Penjumlahan', 95], ['Pengurangan', 91], ['Perkalian', 98]]),
    ...baris(NIS.aisyah, 'ipa', 'Juli', [['Makhluk hidup', 93]]),
    // Bilal: materi lemah.
    ...baris(NIS.bilal, 'mtk', 'Juli', [['Pecahan', 55], ['Desimal', 70], ['Bilangan bulat', 95], ['Pengukuran', 92]]),
    ...baris(NIS.bilal, 'b_indo', 'Juli', [['Membaca nyaring', 91], ['Menulis surat', 93]]),
    // Citra: izin.
    ...baris(NIS.citra, 'b_indo', 'Juli', [
      ['Membaca nyaring', 'izin'], ['Menulis surat', 'izin'], ['Puisi anak', 95], ['Dongeng', 92], ['Pantun', 96],
    ]),
    ...baris(NIS.citra, 'mtk', 'Juli', [['Penjumlahan', 85], ['Pengurangan', 88]]),
    // Danish: lebih dari 3 materi lemah.
    ...baris(NIS.danish, 'mtk', 'Juli', [
      [NAMA_PANJANG, 45], ['Bangun ruang', 58], ['Pecahan senilai', 66], ['Pecahan desimal', 72],
      ['Satuan panjang', 80], ['Satuan berat', 82], ['Waktu', 85], ['Uang', 88],
      ['Penjumlahan', 95], ['Pengurangan', 98],
    ]),
    ...baris(NIS.danish, 'b_indo', 'Juli', [['Membaca nyaring', 94], ['Menulis surat', 96]]),
    // Faiz: B. Indonesia seluruhnya tanpa nama materi; MTK normal.
    ...baris(NIS.faiz, 'b_indo', 'Juli', [[null, 90], [null, 85], [null, 95]]),
    ...baris(NIS.faiz, 'mtk', 'Juli', [['Penjumlahan', 95], ['Pecahan', 60]]),
    // Ghina: Juli normal; Agustus materi ada, rata-rata B. Indonesia kosong.
    ...baris(NIS.ghina, 'b_indo', 'Juli', [['Membaca nyaring', 94], ['Menulis surat', 93]]),
    ...baris(NIS.ghina, 'mtk', 'Juli', [['Penjumlahan', 95], ['Pengurangan', 93]]),
    ...baris(NIS.ghina, 'b_indo', 'Agustus', [['Membaca puisi', 70], ['Menulis cerita', 65]]),
    ...baris(NIS.ghina, 'mtk', 'Agustus', [['Pecahan', 72], ['Desimal', 91]]),
  ];
}

/**
 * Rata-rata bulanan yang sesuai: semua siswa 93/94/95 kecuali yang
 * disebut. Bilal, Danish, dan Citra sengaja di bawah target 90 pada
 * MTK supaya masuk "Perlu Pendampingan"; Ghina Agustus tanpa B. Indonesia.
 */
export function rataBulanan(nis, bulan) {
  const dasar = { rata_b_indo: 93, rata_mtk: 94, rata_ipa: 95 };
  const khusus = {
    [`${NIS.bilal}|Juli`]: { rata_mtk: 78 },
    [`${NIS.danish}|Juli`]: { rata_mtk: 72 },
    [`${NIS.citra}|Juli`]: { rata_mtk: 86 },
    [`${NIS.ghina}|Agustus`]: { rata_b_indo: null, rata_mtk: 72 },
  };
  return { ...dasar, ...(khusus[`${nis}|${bulan}`] || {}) };
}

/** Pemberi id berurutan; `awal` > 0 bila ada baris pengisi sebelumnya. */
export function beriId(daftar, awal = 0) {
  return daftar.map((r, i) => ({ id: awal + i + 1, ...r }));
}

/* ================================================================
   Fase 5: ringkasan materi sekelas
   ================================================================
   Fixture di atas memberi tiap siswa nama materi yang berbeda pada
   baris_sheet yang sama -- cocok untuk kalimat PER SISWA, tetapi bukan
   gambaran satu kelas: di sheet sungguhan satu baris_sheet berarti satu
   penilaian yang sama bagi semua siswa. Ringkasan sekelas butuh yang
   terakhir ini, jadi di sini ada fixture kelas yang runtut: 24 siswa
   (SDYFK-281 sampai SDYFK-304; angka >= 6 supaya `dinilai >= 5` dapat
   terpenuhi), satu baris_sheet = satu penilaian yang sama bagi semuanya.
   Tetap sintetis seluruhnya. */
export const JUMLAH_SISWA_KELAS = 24;
export const nisKelas = (i) => `SDYFK-${281 + i}`;

/**
 * Isi sel satu penilaian untuk sekelas dari takaran:
 *   sk      siswa bernilai 50  (di bawah 60: sangat kurang)
 *   lemah   siswa bernilai 80  (belum sangat baik pada target 90, tetapi >= 60)
 *   izin / sakit / kosong      bukan nilai
 * Sisanya bernilai 95 (sangat baik). Urutannya tetap, supaya hasilnya sama
 * setiap dijalankan.
 */
export function polaKelas({ sk = 0, lemah = 0, izin = 0, sakit = 0, kosong = 0 } = {}, jumlah = JUMLAH_SISWA_KELAS) {
  const isi = [
    ...Array(sk).fill(50), ...Array(lemah).fill(80),
    ...Array(izin).fill('izin'), ...Array(sakit).fill('sakit'), ...Array(kosong).fill('kosong'),
  ];
  if (isi.length > jumlah) throw new Error('takaran melebihi jumlah siswa');
  return [...isi, ...Array(jumlah - isi.length).fill(95)];
}

/** Satu penilaian untuk sekelas: satu baris nilai_materi per siswa. */
export function penilaianKelas(mapel, bulan, barisSheet, nama, tanggal, takaran, jumlah = JUMLAH_SISWA_KELAS) {
  return polaKelas(takaran, jumlah).map((isi, i) => {
    const angka = typeof isi === 'number';
    return {
      nis: nisKelas(i), kelas_id: KELAS_ID, mapel, baris_sheet: barisSheet, bulan,
      urutan_bulan: BULAN_URUT[bulan], tanggal, nama_materi: nama,
      nilai: angka ? isi : null, status: angka ? null : isi,
    };
  });
}

/**
 * Kelas lengkap, target 90. Yang disengaja ada di sini:
 *  Juli, Matematika: 9 materi sulit (5 tampil + 4 di lipatan), seri persen
 *    (Pecahan ke-1 dan Waktu sama-sama 58%, beda yang di bawah 60), nama
 *    kembar ("Pecahan" dua kali -> ke-1 dan ke-2), baris tanpa nama
 *    ("penilaian tgl 20 Juli"), nama panjang, materi dengan izin (yang izin
 *    tidak dihitung), materi dengan hanya 4 dinilai (tidak dilaporkan), dan
 *    materi 37,5% (tepat di bawah ambang).
 *  Juli, B. Indonesia: 2 materi sulit tanpa lipatan.
 *  Juli, IPA: tak satu pun (mapel tidak tampil).
 *  Agustus: hanya Matematika, isinya berbeda dari Juli (uji ganti bulan).
 *  September: tak ada materi sulit.
 */
export function barisMateriSekelas() {
  const J = (mapel, baris, nama, tanggal, takaran) => penilaianKelas(mapel, 'Juli', baris, nama, tanggal, takaran);
  const A = (mapel, baris, nama, tanggal, takaran) => penilaianKelas(mapel, 'Agustus', baris, nama, tanggal, takaran);
  const S = (mapel, baris, nama, tanggal, takaran) => penilaianKelas(mapel, 'September', baris, nama, tanggal, takaran);
  return [
    ...J('mtk', 7, 'Penjumlahan', 2, { lemah: 3 }),
    ...J('mtk', 8, 'Pecahan', 3, { sk: 6, lemah: 8 }),
    ...J('mtk', 9, 'Desimal', 4, { sk: 2, lemah: 9 }),
    ...J('mtk', 10, 'Bangun ruang', 5, { sk: 3, lemah: 12 }),
    ...J('mtk', 11, 'Satuan panjang', 6, { lemah: 10 }),
    ...J('mtk', 12, 'Satuan berat', 7, { lemah: 10, izin: 2 }),
    ...J('mtk', 13, 'Waktu', 8, { sk: 1, lemah: 13 }),
    ...J('mtk', 14, NAMA_PANJANG, 9, { sk: 4, lemah: 8 }),
    ...J('mtk', 15, 'Pecahan', 10, { lemah: 12 }),
    ...J('mtk', 16, null, 20, { lemah: 12 }),
    ...J('mtk', 17, 'Uang', 12, { sk: 4, kosong: 20 }),
    ...J('mtk', 18, 'Pengukuran', 13, { lemah: 9 }),
    ...J('b_indo', 7, 'Membaca nyaring', 2, { lemah: 11 }),
    ...J('b_indo', 8, 'Menulis surat', 3, { lemah: 2 }),
    ...J('b_indo', 9, 'Puisi anak', 4, { sk: 5, lemah: 5 }),
    ...J('ipa', 7, 'Makhluk hidup', 2, { lemah: 3, kosong: 21 }),
    ...J('ipa', 8, 'Daur air', 3, {}),
    ...A('mtk', 7, 'Pecahan campuran', 2, { sk: 8, lemah: 6 }),
    ...A('mtk', 8, 'Persen', 3, { lemah: 9, izin: 6 }),
    ...A('b_indo', 7, 'Dongeng', 2, { lemah: 2 }),
    ...S('mtk', 7, 'Penjumlahan', 2, { lemah: 4 }),
    ...S('b_indo', 7, 'Dongeng', 2, {}),
  ];
}

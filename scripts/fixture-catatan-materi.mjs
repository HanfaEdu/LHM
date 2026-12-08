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

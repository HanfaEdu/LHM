/**
 * Perekat antara lib/catatan-materi.js (aturan dan kalimat) dan halaman:
 * keputusan "kapan kartu Catatan Materi boleh tampil" dan "bagaimana alasan
 * materi disambung ke daftar Perlu Pendampingan".
 *
 * Fungsi MURNI, sengaja dipisah dari komponen supaya bisa diuji di Node dan
 * supaya rapor orang tua serta dasbor guru memakai satu aturan yang sama.
 * Modul catatan-materi sendiri TIDAK diubah dan tidak tahu apa-apa soal
 * nilai_bulanan; penyaringan terhadap rata-rata bulanan dilakukan di sini
 * (docs/RENCANA_CATATAN_MATERI.md 11.4 dan 13.3).
 *
 * Prinsip yang dijaga di sini:
 *  - Tampil hanya bila ada isinya. Data materi kosong, tak terbaca, atau
 *    belum ada tabelnya menghasilkan KOSONG, dan halaman tidak berubah.
 *  - Kartu mapel hanya muncul bila siswa itu punya rata-rata bulanan TERISI
 *    untuk mapel dan bulan yang sama, supaya kartu tidak pernah muncul di
 *    bulan yang di grafiknya masih kosong.
 */
import { alasanMateri, susunCatatanSiswa, susunKerangka } from './catatan-materi.js';
import { mapelSkor } from './statistik.js';

export const KARTU_KOSONG = Object.freeze({ adaData: false, perMapel: [] });

/** Rata-rata bulanan dianggap terisi bila angka hingga (0 sah, null/''/teks tidak). */
function terisi(v) {
  return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
}

const samaBulan = (a, b) =>
  String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

/**
 * Kartu Catatan Materi satu siswa pada satu bulan.
 *
 * @param {object} p
 * @param {Array}  p.baris          baris nilai_materi MILIK SATU SISWA (apa adanya; modul yang menyaring mapel dan bulan).
 * @param {Array}  p.bulanan        12 bulan siswa itu (susunBulananSiswa / data.bulanan rapor) -- sumber rata-rata bulanan.
 * @param {Array}  p.mapel          mapelUntuk(jenjang).
 * @param {string} p.bulan
 * @param {number} p.target         target kelas.
 * @param {string} p.pembaca        'guru' | 'ortu'
 * @param {string} p.namaPanggilan  untuk kalimat orang tua.
 * @param {Array}  p.kerangka       (F6-1, opsional) kerangka penilaian kelas (susunKerangka); membuat label penilaian yang sama
 *                                  identik di kartu siswa mana pun. Kosong/null: label dihitung dari baris siswa itu sendiri.
 * @returns {{ adaData: boolean, perMapel: Array }}  perMapel sudah disaring; adaData false = JANGAN render kartu.
 */
export function susunKartuMateri({ baris, bulanan, mapel, bulan, target, pembaca, namaPanggilan, kerangka } = {}) {
  if (!Array.isArray(baris) || !baris.length || !Array.isArray(bulanan) || !bulan) return KARTU_KOSONG;
  const rataBulan = bulanan.find((b) => b && samaBulan(b.bulan, bulan));
  if (!rataBulan) return KARTU_KOSONG;

  const hasil = susunCatatanSiswa({ baris, mapel, bulan, target, pembaca, namaPanggilan, kerangka });
  if (!hasil.adaData) return KARTU_KOSONG;

  const perMapel = hasil.perMapel.filter((m) => terisi(rataBulan[m.kunci]));
  /* Kartu hanya berdiri bila ada paling sedikit satu mapel berkalimat.
     Mapel yang seluruh barisnya tanpa nama (kalimat null) hanya menyisakan
     catatan untuk guru; sendirian ia tidak membentuk kartu -- kalimat
     angka di grafik Capaian Akademik yang tetap berbicara. */
  if (!perMapel.some((m) => m.kalimat)) return KARTU_KOSONG;
  return { adaData: true, perMapel };
}

/**
 * Bulan yang boleh dipilih untuk kartu: urut menurut `bulanan`
 * (urutan tahun ajaran), hanya yang benar-benar menghasilkan kartu --
 * jadi memilih bulan mana pun tidak pernah mendarat di kartu kosong.
 * Elemen terakhir adalah bawaan ("bulan terakhir berdata", 13.4).
 */
export function bulanKartuMateri({ baris, bulanan, mapel, target, pembaca, namaPanggilan, kerangka } = {}) {
  if (!Array.isArray(baris) || !baris.length || !Array.isArray(bulanan)) return [];
  return bulanan
    .map((b) => b && b.bulan)
    .filter(Boolean)
    .filter((bulan) => susunKartuMateri({ baris, bulanan, mapel, bulan, target, pembaca, namaPanggilan, kerangka }).adaData);
}

/**
 * Menyambung alasan materi ke daftar Perlu Pendampingan.
 *
 * `perlu` = keluaran peringatanDini(). Tiap alasan mapel ("MTK 85 (target
 * 90)") ditambah " — " (spasi, tanda pisah panjang, spasi; BUKAN " · ", yang
 * dipakai halaman untuk memisahkan antaralasan) dan teks alasanMateri
 * ("materi: Pecahan, Desimal")
 * bila siswa itu punya materi yang belum sangat baik pada mapel dan bulan
 * tersebut. Bila alasanMateri mengembalikan null, atau data materi kosong,
 * alasan TIDAK berubah satu huruf pun. Siapa yang masuk daftar, urutannya,
 * dan alasan non-mapel (Tahfidz, Tahsin) tidak disentuh.
 *
 * @param {Array}  perlu       hasil peringatanDini (baris + alasan[])
 * @param {Array}  barisMateri baris nilai_materi SATU KELAS pada bulan itu (memuat nis)
 * @param {Array}  mapel       mapelUntuk(jenjang)
 *
 * Penomoran label memakai kerangka penilaian KELAS yang disusun dari
 * `barisMateri` sendiri (F6-1): satu penilaian berlabel sama di sini, di
 * kartu siswa, dan di kartu sekelas.
 */
export function alasanDenganMateri(perlu, barisMateri, mapel, bulan, target) {
  if (!Array.isArray(perlu) || !Array.isArray(barisMateri) || !barisMateri.length) return perlu;
  const kerangka = susunKerangka(barisMateri);

  const perNis = new Map();
  for (const r of barisMateri) {
    if (!r || r.nis === null || r.nis === undefined) continue;
    if (!perNis.has(r.nis)) perNis.set(r.nis, []);
    perNis.get(r.nis).push(r);
  }
  if (!perNis.size) return perlu;

  const daftarMapel = mapelSkor(mapel || []);
  return perlu.map((b) => {
    const milik = perNis.get(b.nis);
    if (!milik) return b;
    const alasan = b.alasan.map((teks) => {
      // Alasan mapel diawali singkatan mapel (peringatanDini: `${pendek} ${nilai} (target ${t})`).
      const m = daftarMapel.find((x) => teks.startsWith(`${x.pendek} `));
      if (!m) return teks;
      const tambahan = alasanMateri(milik, m, bulan, target, kerangka);
      return tambahan ? `${teks} — ${tambahan.teks}` : teks;
    });
    return { ...b, alasan };
  });
}

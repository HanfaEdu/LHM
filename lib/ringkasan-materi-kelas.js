/**
 * Ringkasan materi sekelas (Fase 5): untuk satu kelas pada satu bulan, materi
 * mana di tiap mapel yang paling banyak belum sangat baik.
 *
 * Fungsi MURNI -- masuk baris nilai_materi SELURUH siswa satu kelas pada satu
 * bulan (hasil muatMateriKelas, tanpa permintaan data baru), keluar struktur
 * dan kalimat. Tidak menyentuh basis data, jaringan, maupun React. Aturan
 * hitung mengikat ada di docs/RENCANA_CATATAN_MATERI.md bagian 14.2.
 *
 * Prinsip yang dijaga:
 *  - Satuan = satu penilaian = satu baris_sheet pada (mapel, bulan). Materi
 *    dengan nama sama di bulan lain TIDAK digabung (14.1).
 *  - Hanya yang punya NILAI ANGKA dihitung dinilai. izin, sakit, kosong,
 *    tak_terbaca, dan di_luar_rentang tidak dihitung dinilai dan tidak pula
 *    dihitung lemah: tidak hadir bukan berarti tidak paham.
 *  - Golongan memakai nilai yang sudah dibulatkan (nilaiTampil) dan ambang
 *    yang sama dengan Perlu Pendampingan dan kalimat per siswa, supaya angka
 *    dan penggolongan tidak pernah bertentangan antarkartu.
 *  - Label materi IDENTIK dengan modul catatan-materi: dibentuk oleh
 *    siapkanBaris yang sama, tetapi dari gabungan baris_sheet SELURUH kelas
 *    (bukan per siswa), sehingga penomoran ", ke-N" sama untuk semua siswa.
 *  - Kecil, jarang, atau samar tidak dilaporkan: kurang dari MIN_DINILAI
 *    siswa dinilai berarti tidak ada kesimpulan sekelas yang jujur.
 *  - Data kosong atau bukan larik tidak pernah menjadi galat; hasilnya
 *    `adaData: false` dan halaman tidak merender apa pun.
 */
import { mapelSkor, nilaiTampil } from './statistik.js';
import {
  ambangSangatBaik,
  golongkanNilai,
  normalkan,
  rapikanNamaMateri,
  siapkanBaris,
} from './catatan-materi.js';

/** Paling sedikit siswa yang dinilai pada satu materi agar boleh disimpulkan. */
export const MIN_DINILAI = 5;
/** Materi dianggap sulit bila persentase `belum` mencapai angka ini (>=). */
export const AMBANG_SULIT_PERSEN = 40;
/** Paling banyak butir yang langsung terlihat per mapel; sisanya di lipatan. */
export const MAKS_TAMPIL = 5;

const samaBulan = (a, b) =>
  String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

/** baris_sheet yang sah: bilangan bulat positif. Selain itu tak bisa dikenali sebagai satu penilaian. */
const barisSah = (v) => {
  const n = Number(v);
  return v !== null && v !== undefined && v !== '' && Number.isInteger(n) && n >= 1 ? n : null;
};

/** Tanggal yang sah untuk label "penilaian tgl ..."; selain itu null (sama dengan normalkan). */
const tanggalSah = (v) => {
  const n = Number(v);
  return v !== null && v !== undefined && v !== '' && Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
};

/**
 * Urutan butir: persentase `belum` menurun (perkalian silang, tanpa
 * pecahan), lalu `sangatKurang` menurun, lalu baris_sheet menaik.
 */
const urutSulit = (a, b) =>
  b.belum * a.dinilai - a.belum * b.dinilai || b.sangatKurang - a.sangatKurang || a.baris - b.baris;

/** "Pecahan: 6 dari 8 siswa (75%) belum sangat baik, 2 di antaranya di bawah 60". */
function kalimatButir(b) {
  const dasar = `${b.label}: ${b.belum} dari ${b.dinilai} siswa (${b.persen}%) belum sangat baik`;
  return b.sangatKurang > 0 ? `${dasar}, ${b.sangatKurang} di antaranya di bawah 60` : dasar;
}

/**
 * Butir sulit satu mapel pada satu bulan, urut menurut urutSulit.
 * Mengembalikan [] bila tak ada materi yang memenuhi syarat.
 */
function butirMapel(semuaBaris, kode, bulan, target) {
  const ambang = ambangSangatBaik(target);

  // Kelompokkan per baris_sheet; satu siswa dihitung SEKALI per penilaian.
  const kelompok = new Map();
  for (const b of semuaBaris) {
    if (!b || typeof b !== 'object' || b.mapel !== kode || !samaBulan(b.bulan, bulan)) continue;
    const baris = barisSah(b.baris_sheet);
    // Tanpa NIS siswa tak dapat dibedakan (dan tak ada di basis data sinkron utama): sama dengan alasanDenganMateri.
    if (baris === null || b.nis === null || b.nis === undefined || b.nis === '') continue;
    if (!kelompok.has(baris)) kelompok.set(baris, { baris, nama: null, tanggal: null, perNis: new Map() });
    const k = kelompok.get(baris);
    if (!k.nama) k.nama = rapikanNamaMateri(b.nama_materi);
    if (k.tanggal === null) k.tanggal = tanggalSah(b.tanggal);
    if (!k.perNis.has(b.nis)) k.perNis.set(b.nis, b);
  }
  if (!kelompok.size) return [];

  // Label dari gabungan baris_sheet KELAS lewat siapkanBaris yang sama dengan modul.
  const gabungan = [...kelompok.values()].map((k) => ({
    mapel: kode,
    bulan,
    baris_sheet: k.baris,
    nama_materi: k.nama,
    tanggal: k.tanggal,
    nilai: null,
    status: 'kosong',
  }));
  const labelPer = new Map(siapkanBaris(gabungan, kode, bulan, 'guru').map((r) => [r.baris, r.label]));

  const butir = [];
  for (const k of kelompok.values()) {
    let dinilai = 0;
    let belum = 0;
    let sangatKurang = 0;
    for (const b of k.perNis.values()) {
      const r = normalkan({ ...b, bulan }, 0);
      if (r.nilai === null) continue; // izin, sakit, kosong, tak terbaca, di luar rentang
      dinilai += 1;
      if (nilaiTampil(r.nilai) < ambang) belum += 1;
      if (golongkanNilai(r.nilai, target) === 'sangat_kurang') sangatKurang += 1;
    }
    // Perkalian bulat, bukan pecahan: 2 dari 5 harus tepat 40%.
    if (dinilai < MIN_DINILAI || belum * 100 < AMBANG_SULIT_PERSEN * dinilai) continue;
    const item = {
      label: labelPer.get(k.baris),
      baris: k.baris,
      dinilai,
      belum,
      sangatKurang,
      persen: Math.round((belum * 100) / dinilai),
    };
    butir.push({ ...item, kalimat: kalimatButir(item) });
  }
  return butir.sort(urutSulit);
}

/**
 * @param {object} p
 * @param {Array}  p.baris   nilai_materi SELURUH siswa satu kelas (memuat nis); null/undefined/bukan larik/[] aman.
 * @param {Array}  p.mapel   mapelUntuk(jenjang); hanya mapel bernilai 0-100 dipakai (PG -> kosong).
 * @param {string} p.bulan   nama bulan seperti di data ("Juli").
 * @param {number} p.target  target kelas pada bulan itu (sumber sama dengan Perlu Pendampingan).
 * @returns {{ adaData: boolean, perMapel: Array<{kunci: string, label: string, jumlah: number, tampil: Array, lipat: Array}> }}
 *   perMapel hanya memuat mapel yang punya materi sulit; adaData false = JANGAN render kartu.
 */
export function ringkasMateriKelas({ baris, mapel, bulan, target } = {}) {
  const kosong = { adaData: false, perMapel: [] };
  if (!Array.isArray(baris) || !baris.length || !Array.isArray(mapel) || !bulan) return kosong;
  const daftar = mapelSkor(mapel);
  if (!daftar.length) return kosong;

  const perMapel = [];
  for (const m of daftar) {
    const kode = String(m.kunci).replace(/^rata_/, '');
    const butir = butirMapel(baris, kode, bulan, target);
    if (!butir.length) continue;
    perMapel.push({
      kunci: m.kunci,
      label: m.label,
      jumlah: butir.length,
      tampil: butir.slice(0, MAKS_TAMPIL),
      lipat: butir.slice(MAKS_TAMPIL),
    });
  }
  return { adaData: perMapel.length > 0, perMapel };
}

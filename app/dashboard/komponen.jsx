'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { infoPoin, namaPoin, petaPoin } from '@/lib/poin';
import {
  AMBANG_KETUNTASAN,
  bulanBerdata,
  bulat,
  capaianTerbaik,
  capaiTarget,
  distribusi,
  kalimatTerbaik,
  ketuntasan,
  peringatanDini,
  rataRata,
  rekapQuran,
  selisihAngka,
  tingkatKetuntasan,
} from '@/lib/statistik';
import { alasanDenganMateri, susunKartuMateri } from '@/lib/tampil-catatan-materi';
import { AMBANG_SULIT_PERSEN, MIN_DINILAI, ringkasMateriKelas } from '@/lib/ringkasan-materi-kelas';
import LegendaGrafik from '@/app/komponen/LegendaGrafik';
import TombolKeluar from '@/app/komponen/TombolKeluar';
import PenandaTarget, { LEGENDA_PENANDA_TARGET } from '@/app/komponen/PenandaTarget';
import { useUkuranGrafik } from '@/app/komponen/cetak';
import { useJenjang, useMapel, useMapelSkor, usePoin } from '@/app/komponen/jenjang';
import gaya from './dasbor.module.css';

/* ================================================================
   Ukuran grafik di atas kertas
   ================================================================
   Recharts mematok lebar SVG dari hasil pengukuran wadahnya di layar
   dan tidak pernah mengukur ulang saat halaman dicetak -- grafik yang
   lahir di layar HP tetap tergambar 390px di tengah kertas A4. Karena
   itu lebarnya diambil alih selama proses cetak.

   664px dipilih dari bidang isi A4: 210mm dikurangi margin @page 12mm
   kiri-kanan = 186mm (~703px pada 96dpi), dikurangi lagi bingkai dan
   bantalan kartu pada mode cetak (~2 + 20px), lalu disisakan beberapa
   piksel supaya pembulatan peramban tidak pernah membuatnya melewati
   tepi. Kalau margin @page di dasbor.module.css diubah, angka ini
   perlu ikut disesuaikan.

   250px tinggi, bukan 320px seperti di layar: sebuah laporan bulanan
   berisi lima grafik, dan pada tinggi layar kelimanya sendirian sudah
   menghabiskan empat halaman kertas. */
const LEBAR_GRAFIK_CETAK = 664;
const TINGGI_GRAFIK_CETAK = 250;

/* Warna dipatok per MATA PELAJARAN, bukan per urutan batang. Kalau
   dipatok per urutan, Matematika berubah dari jingga menjadi hijau
   begitu IPA tidak ikut ditampilkan di jenjang Playgroup -- dan guru
   yang terbiasa membaca warna di dasbor SD akan salah membaca dasbor
   PG. */
export const WARNA_MAPEL = {
  rata_b_indo: 'var(--seri-1)',
  rata_mtk: 'var(--seri-2)',
  rata_ipa: 'var(--seri-3)',
  // Playgroup: B. Indonesia & Matematika berbentuk poin (lib/poin.js),
  // warnanya tetap sama dengan versi nilainya.
  capaian_peng_bindo: 'var(--seri-1)',
  capaian_peng_mtk: 'var(--seri-2)',
};

/* Diekspor karena dasbor kepala sekolah menggambar satu grafik langsung
   di halamannya sendiri (ketuntasan antar kelas), bukan lewat komponen
   di berkas ini -- dan grafik itu harus memakai lebar kertas yang sama. */
export function useUkuranGrafikDasbor() {
  return useUkuranGrafik(LEBAR_GRAFIK_CETAK, TINGGI_GRAFIK_CETAK);
}

const kotakTooltip = {
  background: 'var(--kartu)',
  border: '1px solid var(--garis)',
  borderRadius: 8,
  fontSize: 12,
  color: 'var(--tinta)',
};

/* ================================================================
   Sakelar urutan batang
   ================================================================
   Dua pilihan berdampingan di atas grafik per siswa. Bawaannya urut nama
   (urutan data masuk); "Urut nilai" menaruh yang paling tertinggal di
   kiri. Disembunyikan saat cetak, tetapi cetakan mengikuti urutan yang
   sedang dipilih. */
function SakelarUrutan({ urutan, ubah }) {
  return (
    <div className={gaya.sakelar} role="group" aria-label="Urutan batang">
      {[
        ['nama', 'Urut nama'],
        ['nilai', 'Urut nilai'],
      ].map(([kunci, label]) => (
        <button
          key={kunci}
          type="button"
          aria-pressed={urutan === kunci}
          className={urutan === kunci ? gaya.sakelarAktif : ''}
          onClick={() => ubah(kunci)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Sel persen di tabel rekap: titik status di depan angkanya.
 *
 * Titik memakai empat tingkat yang sama dengan meter (tingkatKetuntasan),
 * digolongkan dari persen yang DIBULATKAN. Angkanya tetap warna tinta --
 * warna status hanya di titik, dan namanya dibawa lewat title/aria-label
 * supaya status tidak hanya bergantung pada warna. Sel tanpa data tetap
 * tanda hubung, tanpa titik.
 */
export function SelPersen({ persen }) {
  if (persen === null || persen === undefined) return <span className={gaya.kosong}>–</span>;
  const bulatan = Math.round(persen);
  const tingkat = tingkatKetuntasan(bulatan);
  return (
    <span className={gaya.selPersen}>
      <span
        className={gaya.titikStatus}
        style={{ background: `var(--${tingkat.kunci})` }}
        role="img"
        aria-label={tingkat.nama}
        title={tingkat.nama}
      />
      {bulatan}%
    </span>
  );
}

/* ================================================================
   Ubin angka kunci
   ================================================================
   Empat angka terpenting sekolah di puncak dasbor kepala sekolah, tiap
   ubin dengan selisihnya terhadap bulan sebelumnya. Angka besar memakai
   warna TINTA, bukan warna status: warna dipakai satu kali saja, pada
   selisihnya, supaya "naik" dan "membaik" tidak tertukar -- untuk kelas
   di bawah ambang dan siswa perlu pendampingan, turun justru membaik.

   `selisih` dari selisihAngka() di lib/statistik.js; null = bulan
   sebelumnya belum berdata, dan selisihnya tidak dikarang. Keterangan
   teksnya ("naik 3, membaik") dibawa lewat aria-label supaya pembaca
   layar tidak hanya mendengar segitiga. */
function SelisihUbin({ selisih, satuan, pembanding }) {
  if (!selisih) return null;
  const kelas = selisih.membaik === null
    ? gaya.selisihSama
    : selisih.membaik ? gaya.selisihBaik : gaya.selisihBuruk;
  const lambang = selisih.arah === 'naik' ? '▲' : selisih.arah === 'turun' ? '▼' : '';
  const teks = selisih.arah === 'sama' ? 'sama' : `${lambang} ${selisih.besar}${satuan ? ` ${satuan}` : ''}`;
  const arti = selisih.arah === 'sama'
    ? 'sama'
    : `${selisih.arah === 'naik' ? 'naik' : 'turun'} ${selisih.besar}${satuan ? ` ${satuan}` : ''}, ${selisih.membaik ? 'membaik' : 'memburuk'}`;
  return (
    <p className={`${gaya.ubinSelisih} ${kelas}`} aria-label={`${arti} dibanding ${pembanding}`}>
      {teks} <span className={gaya.ubinPembanding}>dari {pembanding}</span>
    </p>
  );
}

function UbinAngka({ label, nilai, kecil, selisih, satuanSelisih, pembanding }) {
  return (
    <div className={gaya.ubin}>
      <p className={gaya.ubinLabel}>{label}</p>
      <p className={gaya.ubinAngka}>{nilai}</p>
      {kecil && <p className={gaya.ubinKecil}>{kecil}</p>}
      <SelisihUbin selisih={selisih} satuan={satuanSelisih} pembanding={pembanding} />
    </div>
  );
}

/**
 * Kartu "Angka Kunci" dasbor kepala sekolah.
 *
 *   sekarang, sebelumnya  hasil angkaKunci() bulan ini dan bulan sebelumnya
 *                         (null bila bulan sebelumnya belum berdata)
 *   bulanSebelumnya       nama bulan pembanding
 *   namaKelas             fungsi nama kelas -> teks tampilan (PG: "Playgroup")
 */
export function BarisAngkaKunci({ sekarang, sebelumnya, bulanSebelumnya, namaKelas }) {
  const tuntas = sekarang.ketuntasan === null ? null : Math.round(sekarang.ketuntasan);
  const tuntasSebelum = !sebelumnya || sebelumnya.ketuntasan === null ? null : Math.round(sebelumnya.ketuntasan);
  const diBawah = sekarang.kelasDiBawah;

  return (
    <section className={`${gaya.kartu} ${gaya.kartuRingkas}`}>
      <h2 className={gaya.judulKartu}>Angka Kunci</h2>
      <div className={gaya.barisUbin}>
        <UbinAngka
          label="Siswa dinilai"
          nilai={sekarang.dinilai}
          kecil={`dari ${sekarang.terdaftar} terdaftar`}
          selisih={sebelumnya ? selisihAngka(sekarang.dinilai, sebelumnya.dinilai) : null}
          pembanding={bulanSebelumnya}
        />
        <UbinAngka
          label="Ketuntasan akademik"
          nilai={tuntas === null ? '–' : `${tuntas}%`}
          kecil="rata-rata antar kelas"
          selisih={selisihAngka(tuntas, tuntasSebelum)}
          satuanSelisih="poin"
          pembanding={bulanSebelumnya}
        />
        <UbinAngka
          label="Kelas di bawah ambang"
          nilai={diBawah.length}
          kecil={diBawah.length ? diBawah.map((k) => namaKelas(k.nama_kelas)).join(', ') : `semua ≥ ${AMBANG_KETUNTASAN}%`}
          selisih={sebelumnya ? selisihAngka(diBawah.length, sebelumnya.kelasDiBawah.length, true) : null}
          pembanding={bulanSebelumnya}
        />
        <UbinAngka
          label="Perlu pendampingan"
          nilai={sekarang.pendampingan}
          kecil="siswa di bawah target"
          selisih={sebelumnya ? selisihAngka(sekarang.pendampingan, sebelumnya.pendampingan, true) : null}
          pembanding={bulanSebelumnya}
        />
      </div>
    </section>
  );
}

/* ================================================================
   Tren ketuntasan sepanjang tahun
   ================================================================
   Satu garis per mapel (warna yang sama dengan seluruh dasbor), garis
   ambang netral berlabel. Datanya dari trenKetuntasan() -- sudah dalam
   persen bulat. Mapel yang digambar mengikuti jenjang sekolah (konteks):
   di Playgroup tidak ada garis IPA karena IPA tidak dinilai di sana. */
function GrafikTren({ data }) {
  const ukuran = useUkuranGrafikDasbor();
  const mapel = useMapel();

  return (
    <div className={gaya.grafik}>
      <ResponsiveContainer
        key={ukuran.cetak ? 'cetak' : 'layar'}
        width={ukuran.width}
        height={ukuran.height}
      >
        {/* Margin kanan lebih lebar daripada grafik lain: label bulan
            terakhir terpusat di titik terakhir dan terpotong di tepi. */}
        <ComposedChart data={data} margin={{ top: 8, right: 32, bottom: 8, left: -8 }}>
          <CartesianGrid stroke="var(--garis)" vertical={false} />
          <XAxis
            dataKey="bulan"
            tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={{ stroke: 'var(--garis)' }}
            interval={0}
            angle={data.length > 6 ? -35 : 0}
            textAnchor={data.length > 6 ? 'end' : 'middle'}
            height={data.length > 6 ? 60 : 30}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            unit="%"
            tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={kotakTooltip}
            formatter={(v, n) => [v === null || v === undefined ? 'belum dinilai' : `${v}%`, n]}
          />
          <Legend
            content={
              <LegendaGrafik
                tambahanDepan={[
                  {
                    kunci: 'ambang',
                    label: `Ambang ${AMBANG_KETUNTASAN}%`,
                    jenis: 'garis',
                    warna: 'var(--target)',
                    putusPutus: true,
                  },
                ]}
              />
            }
          />
          {mapel.map((m) => (
            <Line
              key={m.kunci}
              isAnimationActive={!ukuran.cetak}
              dataKey={m.kunci}
              name={m.label}
              stroke={WARNA_MAPEL[m.kunci]}
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls={false}
            />
          ))}
          {/* Digambar SESUDAH garis mapel supaya tidak tertutup (urutan
              z mengikuti urutan JSX); labelnya di lajur sumbu, bukan di
              atas bidang gambar -- sama seperti grafik ketuntasan kelas. */}
          <ReferenceLine
            y={AMBANG_KETUNTASAN}
            stroke="var(--target)"
            strokeWidth={2}
            strokeDasharray="6 4"
            ifOverflow="extendDomain"
            label={{
              value: `${AMBANG_KETUNTASAN}%`,
              position: 'left',
              fontSize: 11,
              fontWeight: 700,
              fill: 'var(--target)',
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Kartu "Tren Ketuntasan". Tampil hanya bila ada >= 2 bulan berdata:
 * satu titik tidak menunjukkan arah apa pun. Ikut tercetak di laporan
 * bulanan (dan disembunyikan di cetak lembar siswa, seperti kartu lain).
 */
export function KartuTren({ data }) {
  if (!data || data.length < 2) return null;
  return (
    <section className={`${gaya.kartu} ${gaya.kartuRingkas}`}>
      <h2 className={gaya.judulKartu}>Tren Ketuntasan</h2>
      <p className={gaya.ketKartu}>
        Persentase siswa yang mencapai target, bulan demi bulan. Garis
        putus-putus adalah ambang {AMBANG_KETUNTASAN}%.
      </p>
      <GrafikTren data={data} />
    </section>
  );
}

/* ================================================================
   Keadaan memuat dan gagal
   ================================================================ */

/**
 * Kerangka halaman selagi data dimuat: kepala dan tiga kartu abu-abu
 * yang berdenyut pelan, menggantikan tulisan "Memuat data…". Bentuknya
 * menyerupai halaman sungguhan sehingga isinya tidak melompat saat tiba.
 * `denyut` hanya animasi opasitas dan dimatikan bagi yang memilih gerak
 * dikurangi (lihat .kerangka di dasbor.module.css).
 *
 * `tanpaKepala` dipakai di dalam halaman yang kepalanya sudah tampil
 * (mis. berganti sekolah): hanya kartunya yang diganti kerangka.
 */
export function KerangkaMemuat({ tanpaKepala = false, label = 'Memuat data…' }) {
  return (
    <div className={tanpaKepala ? undefined : gaya.halaman} role="status" aria-live="polite" aria-busy="true">
      <span className={gaya.hanyaPembaca}>{label}</span>
      <div className={tanpaKepala ? undefined : gaya.wadah} aria-hidden="true">
        {!tanpaKepala && <div className={`${gaya.kerangka} ${gaya.kerangkaKepala}`} />}
        <div className={`${gaya.kerangka} ${gaya.kerangkaKartu}`} />
        <div className={`${gaya.kerangka} ${gaya.kerangkaKartu}`} />
        <div className={`${gaya.kerangka} ${gaya.kerangkaKartu}`} />
      </div>
    </div>
  );
}

/**
 * Layar galat dengan jalan keluar. Pesan galat tanpa tombol adalah jalan
 * buntu: gangguan jaringan sesaat hanya butuh muat ulang, dan akun yang
 * belum terdaftar perlu bisa keluar untuk masuk dengan akun lain.
 */
export function LayarGalat({ pesan }) {
  const belumTerdaftar = /belum terdaftar/i.test(String(pesan));
  return (
    <div className={gaya.halaman}>
      <div className={gaya.pesan} role="alert">
        <p>{pesan}</p>
        <div className={gaya.aksiGalat}>
          <button type="button" className={gaya.tombolAksi} onClick={() => window.location.reload()}>
            Coba lagi
          </button>
          {belumTerdaftar && (
            <span className={gaya.keluarGalat}>
              <TombolKeluar />
              <span>Keluar dari akun</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   Meter ketuntasan — pengganti gauge di rapor PDF
   ================================================================ */
export function MeterKetuntasan({ label, hasil }) {
  if (!hasil) {
    return (
      <div className={gaya.meter}>
        <p className={gaya.meterLabel}>{label}</p>
        <p className={gaya.kosong}>belum dinilai</p>
      </div>
    );
  }

  /* Rentang warna meter ketuntasan, ditetapkan sekolah:

       90-100  hijau    Baik
       75-89   kuning   Perlu dipantau
       60-74   oranye   Perlu perhatian
       0-59    merah    Perlu tindakan

     Warnanya menanjak searah dengan tingkat kegentingannya: hijau,
     kuning, oranye, merah. Urutan itu penting, bukan selera -- oranye
     terbaca lebih mendesak daripada kuning, jadi memasangnya pada
     rentang yang justru lebih baik akan membuat kelas 80% tampak lebih
     buruk daripada kelas 65%.

     Digolongkan dari angka yang DITAMPILKAN, bukan dari nilai mentahnya.
     Ketuntasan 89,6% ditulis "90%" oleh pembulatan; kalau penggolongannya
     memakai nilai mentah, meter itu akan terbaca "90% - Perlu dipantau"
     dan tampak seperti kesalahan program. Dengan membulatkan lebih dulu,
     angka dan warnanya tidak pernah bisa saling bertentangan. */
  const persen = Number(bulat(hasil.persen));

  // Tabelnya satu untuk seluruh dasbor (lib/statistik.js): meter, titik
  // status di tabel rekap, dan ubin angka harus sepakat soal warna.
  const tingkat = tingkatKetuntasan(persen);

  /* Busur dan angka memakai warna BERBEDA dari rona yang sama.

     Busurnya setebal 11px, jadi ia boleh memakai warna cerah yang mudah
     dibedakan sekilas -- itulah gunanya meter ini. Angka persennya teks,
     dan kuning cerah di atas kartu putih hanya mencapai rasio kontras
     sekitar 1,8:1 -- jauh di bawah 3:1 yang dibutuhkan teks sebesar ini,
     dan di layar HP di bawah sinar matahari praktis lenyap. Karena itu
     angkanya memakai versi yang lebih tua dari rona yang sama: warnanya
     tetap terbaca sebagai kuning, tetapi bisa dibaca. */
  const warnaBusur = `var(--${tingkat.kunci})`;
  const warnaAngka = `var(--${tingkat.kunci}-teks)`;
  const namaStatus = tingkat.nama;

  // Busur setengah lingkaran, jari-jari 52, dari kiri ke kanan.
  const r = 52;
  const keliling = Math.PI * r;
  const terisi = (persen / 100) * keliling;

  return (
    <div className={gaya.meter}>
      <svg viewBox="0 0 130 76" width="100%" height="76" role="img"
           aria-label={`${label}: ketuntasan ${persen} persen, ${namaStatus}`}>
        <path
          d={`M 13 65 A ${r} ${r} 0 0 1 117 65`}
          fill="none"
          stroke="var(--garis)"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d={`M 13 65 A ${r} ${r} 0 0 1 117 65`}
          fill="none"
          stroke={warnaBusur}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={`${terisi} ${keliling}`}
        />
      </svg>
      <p className={gaya.meterAngka} style={{ color: warnaAngka }}>
        {persen}%
      </p>
      <p className={gaya.meterLabel}>{label}</p>
      {/* Status tidak disandarkan pada warna semata — ada teksnya. */}
      <p className={gaya.meterKet}>
        {namaStatus} · {hasil.tuntas} dari {hasil.dinilai} siswa
      </p>
    </div>
  );
}

/* ================================================================
   Grafik capaian per siswa dalam satu bulan
   ================================================================ */
export function GrafikKelasAkademik({ baris, target, anonim }) {
  const ukuran = useUkuranGrafikDasbor();
  const mapel = useMapelSkor();
  const [urutan, setUrutan] = useState('nama');

  // `target` tidak lagi diikutkan ke tiap baris data: sejak digambar
  // sebagai ReferenceLine, ia bukan lagi seri yang perlu punya nilai per
  // siswa -- dan membiarkannya di sini hanya menambah satu baris "Target
  // 90" yang sama di setiap tooltip.
  const dasar = baris.map((b) => ({
    nama: anonim ? b.label : b.nama_panggilan,
    ...b,
  }));

  const adaIsi = dasar.some((b) => mapel.some((m) => b[m.kunci] !== null));
  if (!adaIsi) return <p className={gaya.kosong}>Belum ada nilai untuk bulan ini.</p>;

  /* Urut nilai: naik menurut rata-rata mapel yang terisi pada baris itu,
     sehingga siswa yang paling tertinggal berada di kiri. Baris tanpa satu
     pun nilai ditaruh di ujung kanan. Array.sort stabil, jadi yang
     rata-ratanya sama tetap berurut nama. */
  const data =
    urutan === 'nilai'
      ? [...dasar].sort((a, b) => {
          const ra = rataRata(mapel.map((m) => a[m.kunci]));
          const rb = rataRata(mapel.map((m) => b[m.kunci]));
          return (ra ?? Infinity) - (rb ?? Infinity);
        })
      : dasar;

  /* Ada batang di bawah target? Keterangan "lebih pucat" hanya dimunculkan
     kalau memang ada yang pucat -- sama seperti "Di bawah target" pada
     grafik Tahfidz/Tahsin. */
  const adaDibawahTarget = data.some((b) =>
    mapel.some((m) => b[m.kunci] !== null && b[m.kunci] !== undefined && !capaiTarget(b[m.kunci], target))
  );

  return (
    <>
    <SakelarUrutan urutan={urutan} ubah={setUrutan} />
    <div className={gaya.grafik}>
      <ResponsiveContainer
        key={ukuran.cetak ? 'cetak' : 'layar'}
        width={ukuran.width}
        height={ukuran.height}
      >
        <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: -8 }}>
          <CartesianGrid stroke="var(--garis)" vertical={false} />
          <XAxis
            dataKey="nama"
            tick={{ fontSize: 10, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={{ stroke: 'var(--garis)' }}
            interval={0}
            angle={-45}
            textAnchor="end"
            height={78}
          />
          {/* 0-100, bukan 0-125: ruang kosong di atas 100 membuat batang
              tampak pendek. Nilai di atas 100 adalah salah ketik. */}
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            allowDataOverflow={false}
            tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={false}
          />
          {/* Nilai asli satu desimal DAN statusnya: 89,6 tampil "dibulatkan
              90 · tuntas", jadi pembaca tahu mengapa angka yang terbaca
              "89.6" dihitung tuntas. */}
          <Tooltip
            contentStyle={kotakTooltip}
            formatter={(v, n) => {
              if (v === null || v === undefined) return ['belum dinilai', n];
              const asli = bulat(v, 1);
              const dibulatkan = bulat(v);
              const catatan = Number(asli) === Number(dibulatkan) ? '' : ` → dibulatkan ${dibulatkan}`;
              return [`${asli}${catatan} · ${capaiTarget(v, target) ? 'tuntas' : 'di bawah target'}`, n];
            }}
          />
          <Legend
            content={
              <LegendaGrafik
                tambahanDepan={[
                  {
                    kunci: 'target',
                    label: 'Target',
                    jenis: 'garis',
                    warna: 'var(--target)',
                    putusPutus: true,
                  },
                ]}
                tambahan={
                  adaDibawahTarget
                    ? [
                        {
                          kunci: 'pucat',
                          label: 'Lebih pucat = di bawah target',
                          warna: 'var(--tinta-lembut)',
                          pucat: true,
                        },
                      ]
                    : []
                }
              />
            }
          />
          {/* ReferenceLine, bukan seri Line.
             
              Target kelas satu angka yang sama untuk seluruh siswa -- ia
              ambang, bukan data per siswa. Digambar sebagai seri, garisnya
              hanya membentang dari titik tengah batang pertama ke titik
              tengah batang terakhir, sehingga menggantung tidak sampai ke
              kedua tepi bidang gambar. Pada kelas berisi 24 siswa selisih
              itu kecil dan nyaris tak terlihat; pada grafik berkategori
              sedikit ia langsung terbaca sebagai garis yang kurang
              panjang.
             
              Konsekuensinya ReferenceLine tidak pernah muncul di legenda
              (ia bukan seri), jadi keterangannya disisipkan sendiri lewat
              tambahanDepan di atas -- di posisi yang sama seperti dulu. */}
          {/* Batang, bukan garis. Sumbu X di sini adalah nama siswa --
              kategori yang tidak berurutan. Garis akan menyambungkan Aksara
              ke Alesha seolah nilai satu murid "berubah menjadi" nilai murid
              berikutnya, padahal tidak ada hubungan apa pun di antara
              keduanya; kemiringannya lalu terbaca sebagai tren yang tidak
              ada. Garis tetap dipakai pada grafik per-siswa sepanjang tahun,
              di mana sumbu X-nya bulan dan tren memang bermakna. */}
          {/* Batangnya dibuat dari daftar mapel, bukan ditulis satu per
              satu: pada jenjang Playgroup IPA tidak dinilai sama sekali,
              dan batang yang selalu kosong terbaca sebagai data yang
              belum diisi. */}
          {mapel.map((m) => (
            <Bar
              key={m.kunci}
              isAnimationActive={!ukuran.cetak}
              dataKey={m.kunci}
              name={m.label}
              fill={WARNA_MAPEL[m.kunci]}
              radius={[3, 3, 0, 0]}
              maxBarSize={18}
            >
              {/* Batang di bawah target dipucatkan, bukan diberi warna lain:
                  warna mapel tetap dikenali, statusnya terbaca di semua
                  warna. */}
              {data.map((b, i) => (
                <Cell key={i} fillOpacity={capaiTarget(b[m.kunci], target) ? 1 : 0.5} />
              ))}
            </Bar>
          ))}
          {/* Digambar SETELAH batang: garis dan labelnya harus berada di atas
              batang yang menjulang melewati target, bukan tertimbun di bawahnya. */}
          <ReferenceLine
            y={target}
            stroke="var(--target)"
            strokeWidth={2}
            strokeDasharray="6 4"
            // Label di lajur sumbu sebelah KIRI garis, bukan di dalam bidang
            // gambar: di dalam, batang yang menjulang melewati target selalu
            // menimpanya. Di lajur sumbu tidak ada batang. Angkanya saja;
            // kata "Target" sudah ada di legenda.
            label={{
              value: `${target}`,
              position: 'left',
              fontSize: 11,
              fontWeight: 700,
              fill: 'var(--target)',
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
    </>
  );
}

/* ================================================================
   Grafik Tahfidz / Tahsin satu kelas dalam satu bulan
   ================================================================ */
export function GrafikKelasQuran({ jenis, baris, anonim }) {
  const ukuran = useUkuranGrafikDasbor();
  const jenjang = useJenjang();
  const [urutan, setUrutan] = useState('nama');

  /* Dipakai untuk seluruh ukuran berbentuk poin -- Tahfidz dan Tahsin di
     semua jenjang, plus B. Indonesia & Matematika di PG (lib/poin.js). */
  const { kCapaian, kTarget, warna, label } = infoPoin(jenis);
  /* PG: target berbeda per siswa (masuk di bulan yang berbeda), jadi
     digambar sebagai penanda di atas tiap batang, bukan garis yang
     menyambung dari satu anak ke anak berikutnya. SD tidak berubah. */
  const targetPerSiswa = String(jenjang || '').toUpperCase() === 'PG';

  const dasar = baris
    .map((b) => ({ nama: anonim ? b.label : b.nama_panggilan, ...b }))
    .filter((b) => b[kCapaian] !== null);

  if (!dasar.length) {
    return <p className={gaya.kosong}>Belum ada capaian {label} untuk bulan ini.</p>;
  }

  /* Urut nilai: naik menurut selisih capaian - target, jadi yang paling
     tertinggal berada di kiri. Siswa tanpa target tidak punya selisih dan
     ditaruh di ujung kanan. */
  const selisih = (b) =>
    b[kTarget] === null || b[kTarget] === undefined ? Infinity : b[kCapaian] - b[kTarget];
  const data = urutan === 'nilai' ? [...dasar].sort((a, b) => selisih(a) - selisih(b)) : dasar;

  const adaDibawahTarget = data.some(
    (b) => b[kTarget] !== null && b[kCapaian] < b[kTarget]
  );

  return (
    <>
    <SakelarUrutan urutan={urutan} ubah={setUrutan} />
    <div className={gaya.grafik}>
      <ResponsiveContainer
        key={ukuran.cetak ? 'cetak' : 'layar'}
        width={ukuran.width}
        height={ukuran.height}
      >
        <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: -8 }}>
          <CartesianGrid stroke="var(--garis)" vertical={false} />
          <XAxis
            dataKey="nama"
            tick={{ fontSize: 10, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={{ stroke: 'var(--garis)' }}
            interval={0}
            angle={-45}
            textAnchor="end"
            height={78}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={kotakTooltip}
            formatter={(v, n) =>
              v === null || v === undefined
                ? ['belum dinilai', n]
                : [`${v} — ${namaPoin(jenis, v, jenjang)}`, n]
            }
          />
          {/* Keterangan "Di bawah target" hanya dimunculkan kalau memang
              ada siswa yang di bawah target -- legenda untuk sesuatu yang
              tidak ada di grafiknya hanya membuat pembaca mencari-cari. */}
          <Legend
            content={
              <LegendaGrafik
                bulatanTarget
                tambahan={[
                  ...(targetPerSiswa ? [LEGENDA_PENANDA_TARGET] : []),
                  ...(adaDibawahTarget
                    ? [
                        {
                          kunci: 'dibawah',
                          label: 'Di bawah target',
                          warna,
                          warnaTepi: 'var(--kritis)',
                          pucat: true,
                        },
                      ]
                    : []),
                ]}
              />
            }
          />
          {/* Siswa di bawah target ditandai GARIS TEPI merah, bukan isian
              merah. Dengan isian merah, satu grafik memuat dua warna yang
              sama pekatnya -- biru dan merah pada Tahfidz, hijau dan merah
              pada Tahsin -- dan keduanya berebut dibaca sebagai "jenis
              data yang berbeda", padahal isinya sama-sama capaian siswa.
              Yang berbeda statusnya, bukan datanya.

              Isian tetap satu warna per grafik (biru Tahfidz, hijau
              Tahsin) sehingga grafiknya terbaca sebagai satu kesatuan,
              dan status di bawah target dibawa oleh garis tepinya saja --
              lapisan terpisah yang tidak mengubah arti warna isian.

              fill dipasang di Bar agar kotak legenda ikut berwarna; Cell
              di bawahnya menimpanya per siswa. */}
          <Bar
            isAnimationActive={!ukuran.cetak}
            dataKey={kCapaian}
            name="Capaian"
            fill={warna}
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
          >
            {data.map((b, i) => {
              const dibawah = b[kTarget] !== null && b[kCapaian] < b[kTarget];
              return (
                <Cell
                  key={i}
                  fill={warna}
                  /* Di bawah target: pucat DAN bergaris tepi merah. Garis
                     tepi merah saja nyaris tak terlihat di atas batang
                     jingga (Matematika Playgroup); pucat terbaca di semua
                     warna. */
                  fillOpacity={dibawah ? 0.5 : 1}
                  stroke={dibawah ? 'var(--kritis)' : 'none'}
                  /* 2.5px, bukan 1px: pada layar HP batangnya hanya sekitar
                     20px lebar, dan garis setipis 1px di tepi batang
                     berwarna pekat praktis lenyap. */
                  strokeWidth={dibawah ? 2.5 : 0}
                />
              );
            })}
          </Bar>
          {targetPerSiswa ? (
            <Line
              isAnimationActive={!ukuran.cetak}
              dataKey={kTarget}
              name="Target"
              stroke="none"
              legendType="none"
              dot={<PenandaTarget />}
              activeDot={false}
            />
          ) : (
            <Line
              isAnimationActive={!ukuran.cetak}
              dataKey={kTarget}
              name="Target"
              stroke="var(--target)"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
              connectNulls
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
    </>
  );
}

/* ================================================================
   Tabel distribusi nilai
   ================================================================ */
export function TabelDistribusi({ baris }) {
  const mapel = useMapelSkor();
  const sebaran = mapel.map((m) => ({ mapel: m, data: distribusi(baris, m.kunci) }));

  return (
    <div className={gaya.gulir}>
      <table className={gaya.tabel}>
        <thead>
          <tr>
            <th rowSpan={2} className={gaya.kiri}>Rentang Nilai</th>
            <th colSpan={mapel.length}>Jumlah Siswa</th>
            <th colSpan={mapel.length}>Persentase</th>
          </tr>
          <tr>
            {mapel.map((m) => <th key={`j-${m.kunci}`}>{m.pendek}</th>)}
            {mapel.map((m) => <th key={`p-${m.kunci}`}>{m.pendek}</th>)}
          </tr>
        </thead>
        <tbody>
          {sebaran[0].data.map((_, i) => (
            <tr key={i}>
              <td className={gaya.kiri}>{sebaran[0].data[i].label}</td>
              {sebaran.map((s) => (
                <td key={`j-${s.mapel.kunci}`}>{s.data[i].jumlah}</td>
              ))}
              {sebaran.map((s) => (
                <td key={`p-${s.mapel.kunci}`}>{bulat(s.data[i].persen, 1)}%</td>
              ))}
            </tr>
          ))}
          <tr style={{ fontWeight: 700 }}>
            <td className={gaya.kiri}>Rata-Rata Kelas</td>
            {mapel.map((m) => (
              <td key={m.kunci}>{bulat(rataRata(baris.map((b) => b[m.kunci])), 1)}</td>
            ))}
            <td colSpan={mapel.length}></td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/* ================================================================
   Rekap Qur'an: di atas / sesuai / di bawah target
   ================================================================ */
export function RekapQuran({ jenis, baris }) {
  const { kCapaian, kTarget, label } = infoPoin(jenis);
  const r = rekapQuran(baris, kCapaian, kTarget);

  if (!r.dinilai) return <p className={gaya.kosong}>Belum ada data {label}.</p>;

  const persen = (n) => `${bulat((n / r.dinilai) * 100, 1)}%`;

  return (
    <div className={gaya.gulir}>
      <table className={gaya.tabel} style={{ minWidth: 320 }}>
        <thead>
          <tr>
            <th className={gaya.kiri}>Keterangan</th>
            <th>Jumlah</th>
            <th>Persentase</th>
          </tr>
        </thead>
        <tbody>
          <tr><td className={gaya.kiri}>Di atas target</td><td>{r.diatas}</td><td>{persen(r.diatas)}</td></tr>
          <tr><td className={gaya.kiri}>Sesuai target</td><td>{r.sesuai}</td><td>{persen(r.sesuai)}</td></tr>
          <tr><td className={gaya.kiri}>Di bawah target</td><td>{r.dibawah}</td><td>{persen(r.dibawah)}</td></tr>
          <tr style={{ fontWeight: 700 }}>
            <td className={gaya.kiri}>Siswa tuntas</td><td>{r.tuntas}</td><td>{persen(r.tuntas)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/* ================================================================
   Peringatan dini
   ================================================================ */
export function PeringatanDini({ baris, target, materi, bulan }) {
  const mapel = useMapel();
  /* `materi` (Catatan Materi seluruh kelas pada `bulan`) hanya menambah
     "— materi: ..." di ujung alasan mapel. Kosong, null, atau gagal dimuat:
     alasan persis seperti sebelumnya. Aturan siapa yang masuk daftar tidak
     disentuh -- yang dihitung ulang hanya teks alasannya. */
  const perlu = alasanDenganMateri(peringatanDini(baris, target, mapel), materi, mapel, bulan, target);

  if (!perlu.length) {
    return (
      <p className={gaya.narasi}>
        Tidak ada siswa yang berada di bawah target pada bulan ini.
      </p>
    );
  }

  return (
    <>
      <ul className={gaya.daftarPeringatan}>
        {perlu.map((b) => (
          <li key={b.nis || b.nama_panggilan}>
            <span className={gaya.namaSiswa}>{b.nama_panggilan}</span>
            <span className={gaya.alasan}>{b.alasan.join(' · ')}</span>
          </li>
        ))}
      </ul>
      <p className={`${gaya.narasi} ${gaya.peringatan}`}>
        {perlu.length} siswa memerlukan pendampingan. Daftar ini disusun menurut
        banyaknya aspek yang di bawah target, bukan menurut nilai terendah.
      </p>
    </>
  );
}

/**
 * Kartu "Materi yang Perlu Diperkuat Sekelas" (Fase 5, RENCANA_CATATAN_MATERI
 * bagian 14): materi pada bulan yang sedang dibuka yang belum sangat baik
 * pada sedikitnya 40% siswa yang dinilai, per mapel, hanya bila sedikitnya 5
 * siswa dinilai. Lima teratas terlihat; sisanya di lipatan "Lihat N lainnya".
 *
 * Bahasa guru, dipasang tepat di bawah Perlu Pendampingan, hanya di dasbor
 * wali kelas dan kepala sekolah -- TIDAK di rapor orang tua dan tidak
 * tercetak. Memakai `materi` yang sudah dimuat untuk Perlu Pendampingan
 * (tanpa permintaan data baru). Kosong, gagal dimuat, PG, atau belum ada
 * materi yang memenuhi syarat: tidak merender apa pun -- tidak ada kartu
 * kosong dan tidak ada kalimat "tidak ada" -- sehingga halaman identik
 * dengan sebelum fitur ini ada. Seluruh aturan dan kalimat disusun
 * lib/ringkasan-materi-kelas.js; komponen hanya merender.
 */
export function MateriPerluDiperkuat({ materi, bulan, target }) {
  const mapel = useMapel();
  const { adaData, perMapel } = ringkasMateriKelas({ baris: materi, mapel, bulan, target });
  if (!adaData) return null;

  return (
    <section className={`${gaya.kartu} ${gaya.kartuMateriKelas}`}>
      <h2 className={gaya.judulKartu}>Materi yang Perlu Diperkuat Sekelas · {bulan}</h2>
      <p className={gaya.ketKartu}>
        Materi yang belum sangat baik pada sedikitnya {AMBANG_SULIT_PERSEN}%
        siswa yang dinilai, hanya bila sedikitnya {MIN_DINILAI} siswa dinilai.
        Izin dan sakit tidak dihitung.
      </p>
      {perMapel.map((m) => (
        <div key={m.kunci} className={gaya.mapelMateriKelas}>
          <h3 className={gaya.subJudulKartu}>{m.label}</h3>
          <ul className={gaya.daftarMateriKelas}>
            {m.tampil.map((b) => (
              <li key={b.baris}>{b.kalimat}</li>
            ))}
          </ul>
          {m.lipat.length > 0 && (
            <details className={gaya.lipatMateriKelas}>
              <summary>Lihat {m.lipat.length} lainnya</summary>
              <ul className={gaya.daftarMateriKelas}>
                {m.lipat.map((b) => (
                  <li key={b.baris}>{b.kalimat}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ))}
    </section>
  );
}

/* ================================================================
   Catatan Materi
   ================================================================ */

/**
 * Memuat data secara MALAS: `muat()` dipanggil hanya ketika `kunci` tidak
 * kosong dan berubah, dan hasilnya hanya berlaku untuk kunci yang sedang
 * dibuka -- jawaban terlambat milik bulan/kelas/siswa sebelumnya dibuang,
 * bukan ditampilkan di bawah judul yang baru. Pemuat di lib/data-dasbor.js
 * tidak pernah melempar (gagal = []), jadi tak ada keadaan galat di sini.
 */
export function useMuatMalas(kunci, muat) {
  const [hasil, setHasil] = useState({ kunci: '', baris: [] });
  useEffect(() => {
    if (!kunci) return undefined;
    let batal = false;
    muat().then(
      (baris) => !batal && setHasil({ kunci, baris: Array.isArray(baris) ? baris : [] }),
      () => !batal && setHasil({ kunci, baris: [] })
    );
    return () => {
      batal = true;
    };
    // `muat` adalah penutup baru tiap render; yang menentukan hanya `kunci`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunci]);
  return hasil.kunci === kunci ? hasil.baris : EMPTY;
}
const EMPTY = [];

/**
 * Kartu "Catatan Materi" di Telusur Satu Siswa (bahasa guru). Mengikuti
 * `bulan` yang sedang dipilih di halaman. Tidak merender apa pun bila siswa
 * tak punya rata-rata bulanan terisi untuk mapel itu pada bulan tersebut,
 * atau data materinya kosong/gagal dimuat.
 *
 * Catatan guru (mis. "3 penilaian belum diberi nama materi") ditampilkan di
 * sini dan tidak pernah di rapor orang tua. Daftar lengkap (4 materi atau
 * lebih) ada di <details>, tidak ikut tercetak.
 */
export function CatatanMateriSiswa({ materi, bulanan, bulan, target, kerangka }) {
  const mapel = useMapel();
  /* `kerangka` (F6-1): penilaian seluruh kelas pada bulan ini, supaya satu
     penilaian berlabel sama di kartu setiap siswa dan di kartu sekelas.
     Kosong atau belum datang: label dihitung dari baris siswa ini saja,
     lalu menyesuaikan sendiri begitu kerangkanya tiba. */
  const { perMapel } = susunKartuMateri({
    baris: materi, bulanan, mapel, bulan, target, pembaca: 'guru', kerangka,
  });
  if (!perMapel.length) return null;

  return (
    <div className={gaya.catatanMateri}>
      <h3 className={gaya.subJudulKartu} style={{ marginTop: '1.25rem' }}>
        Catatan Materi · {bulan}
      </h3>
      {perMapel.map((m) => (
        <div key={m.kunci} className={gaya.catatanMapel}>
          {m.kalimat && <p className={gaya.kalimatMateri}>{m.kalimat}</p>}
          {m.catatan.map((c, i) => (
            <p key={i} className={gaya.catatanGuru}>
              {m.kalimat ? c : `${m.label}: ${c}`}
            </p>
          ))}
          {m.rincian.length > 0 && (
            <details className={gaya.rincianMateri}>
              <summary>Lihat daftar</summary>
              {m.rincian.map((r) => (
                <div key={r.judul}>
                  <p className={gaya.judulDaftarMateri}>{r.judul}</p>
                  <ul className={gaya.daftarMateri}>
                    {r.butir.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </details>
          )}
        </div>
      ))}
    </div>
  );
}

/* ================================================================
   Ringkasan naratif
   ================================================================ */
export function CatatanTerbaik({ baris }) {
  const terbaik = capaianTerbaik(baris, useMapel());
  if (!terbaik.length) return null;
  return (
    <>
      <h3 className={gaya.judulTerbaik}>Nilai tertinggi bulan ini</h3>
      <ul className={gaya.daftarTerbaik}>
        {terbaik.map((t) => {
          const { potongan } = kalimatTerbaik(t);
          return (
            <li key={t.kunci}>
              <span
                className={gaya.titikMapel}
                style={{ background: WARNA_MAPEL[t.kunci] }}
                aria-hidden="true"
              />
              <span>
                {potongan.map((p, i) => (p.tebal ? <strong key={i}>{p.teks}</strong> : p.teks))}
                {/* 4 peraih atau lebih: nama tidak ditulis di kalimat, tetapi
                    tetap bisa dibuka di layar. Tidak ikut tercetak. */}
                {t.peraih.length >= 4 && (
                  <details className={gaya.namaPeraih}>
                    <summary>lihat nama</summary>
                    <p>{t.peraih.join(', ')}</p>
                  </details>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* ================================================================
   Keterangan poin -> nama surah/materi
   ================================================================
   Grafik Tahfidz/Tahsin hanya menampilkan angka pada sumbunya (poin
   disimpan sebagai angka karena nama materi Tahsin berulang di beberapa
   bab -- lihat quran_mapping.js). Panel ini menerjemahkan angka itu balik
   ke nama, seperti kolom keterangan di sebelah grafik pada rapor PDF.
   Tertutup secara bawaan karena daftarnya bisa sampai 49 baris. */
export function KeteranganQuran({ jenis }) {
  const peta = petaPoin(jenis, useJenjang());
  const daftar = Object.entries(peta)
    .map(([poin, nama]) => ({ poin: Number(poin), nama }))
    .sort((a, b) => a.poin - b.poin);

  return (
    <details className={gaya.keterangan}>
      <summary>
        Lihat keterangan seluruh capaian {infoPoin(jenis).label}
        {/* Jumlah poin disebutkan di label, bukan disembunyikan di balik
            lipatan. Tanpa angka ini, "Lihat keterangan" tidak memberi
            petunjuk apa pun tentang ada berapa isinya -- dan tombol yang
            tidak menjanjikan apa-apa jarang ditekan. */}
        <span className={gaya.jumlahPoin}>{daftar.length} poin</span>
      </summary>
      <ol className={gaya.daftarKeterangan}>
        {daftar.map((d) => (
          <li key={d.poin}>
            <strong>{d.poin}.</strong> {d.nama}
          </li>
        ))}
      </ol>
    </details>
  );
}

/* ================================================================
   Rincian bulanan satu siswa
   ================================================================
   Salinan tabel yang sama dengan yang dibaca orang tua di
   app/rapor/[token]. Disediakan juga di dasbor staf karena grafik saja
   tidak menjawab pertanyaan yang paling sering muncul saat wali kelas
   dan orang tua duduk berhadapan: "bulan Oktober nilainya berapa persis,
   dan surah apa yang sudah selesai?". Angka pastinya hanya ada di sini.

   Sengaja dibuat identik dengan tampilan orang tua, bukan versi ringkas
   tersendiri: kalau keduanya berbeda susunan, wali kelas harus
   menerjemahkan dulu apa yang sedang dilihat orang tua di layar HP-nya.
   ================================================================ */
export function TabelBulananSiswa({ bulanan, target }) {
  const mapel = useMapelSkor();
  const poin = usePoin();
  const jenjang = useJenjang();

  const rata = (kolom) => {
    const angka = bulanan.map((b) => b[kolom]).filter((v) => v !== null && v !== undefined);
    if (!angka.length) return null;
    return angka.reduce((a, b) => a + b, 0) / angka.length;
  };

  const tampil = (nilai) => {
    if (nilai === null || nilai === undefined) {
      return <span className={gaya.kosong}>–</span>;
    }
    return Number(nilai).toFixed(nilai % 1 === 0 ? 0 : 1);
  };

  /* Poin selalu disertai nama surah/materi/tahapannya. Angka 12
     sendirian tidak berarti apa-apa bagi siapa pun yang tidak hafal
     pemetaannya -- termasuk kepala sekolah yang sedang menyusun laporan. */
  const tampilPoin = (nilai, jenis) => {
    if (nilai === null || nilai === undefined) {
      return <span className={gaya.kosong}>–</span>;
    }
    return `${nilai} · ${namaPoin(jenis, nilai, jenjang)}`;
  };

  /* Kelompok "Nilai Rata-Rata" hanya ada kalau jenjang ini punya mapel
     bernilai 0-100. Di PG seluruh ukurannya berbentuk poin, dan kolom
     "Target 90" di sana hanya akan menyesatkan. */
  const adaSkor = mapel.length > 0;

  return (
    <div className={gaya.gulir}>
      <table className={`${gaya.tabel} ${gaya.tabelBulanan}`}>
        {/* Kepala dua tingkat: tanpa pengelompokan ini, kolom "Tahfidz"
            dan "Tahsin" tidak menjelaskan apakah isinya capaian atau
            target -- dan keduanya memang berdampingan. */}
        <thead>
          <tr>
            <th rowSpan={2}>No</th>
            <th rowSpan={2}>Bulan</th>
            {/* +1 untuk kolom Target akademik yang selalu ada. */}
            {adaSkor && <th colSpan={mapel.length + 1}>Nilai Rata-Rata</th>}
            {poin.map((p) => (
              <th key={p.jenis} colSpan={2}>{p.label}</th>
            ))}
          </tr>
          <tr>
            {mapel.map((m) => (
              <th key={m.kunci}>{m.label}</th>
            ))}
            {adaSkor && <th>Target</th>}
            {poin.map((p) => [
              <th key={`c-${p.jenis}`}>Capaian</th>,
              <th key={`t-${p.jenis}`}>Target</th>,
            ])}
          </tr>
        </thead>
        <tbody>
          {bulanan.map((b, i) => {
            /* Target akademik hanya bermakna untuk bulan yang sudah
               berjalan. Menampilkan "90" di dua belas baris membuat bulan
               yang belum dimulai terlihat seolah sudah punya patokan. */
            const berjalan = bulanBerdata(b);
            return (
              <tr key={b.bulan}>
                <td>{i + 1}</td>
                <td className={gaya.kiri}>{b.bulan}</td>
                {mapel.map((m) => (
                  <td key={m.kunci}>{tampil(b[m.kunci])}</td>
                ))}
                {adaSkor && (
                  <td>{berjalan ? target : <span className={gaya.kosong}>–</span>}</td>
                )}
                {poin.map((p) => [
                  <td key={`c-${p.jenis}`}>{tampilPoin(b[p.kCapaian], p.jenis)}</td>,
                  <td key={`t-${p.jenis}`}>{tampilPoin(b[p.kTarget], p.jenis)}</td>,
                ])}
              </tr>
            );
          })}
          <tr className={gaya.barisRata}>
            <td colSpan={2}>Rata-Rata</td>
            {mapel.map((m) => (
              <td key={m.kunci}>{tampil(rata(m.kunci))}</td>
            ))}
            {/* Kolom sisanya sengaja tidak dirata-ratakan: target akademik
                sama sepanjang tahun, sedangkan ukuran poin bersifat
                kumulatif -- rata-rata poinnya tidak berarti apa-apa.
                Diisi tanda hubung, bukan dibiarkan kosong, supaya barisnya
                tidak terlihat seperti tabel yang gagal termuat. */}
            {Array.from({ length: (adaSkor ? 1 : 0) + poin.length * 2 }, (_, i) => (
              <td key={i}>
                <span className={gaya.kosong}>–</span>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/* ================================================================
   Grafik satu siswa sepanjang tahun ajaran
   ================================================================
   Berbeda dari GrafikKelasAkademik/GrafikKelasQuran di atas (satu bulan,
   seluruh siswa di sumbu X) -- dua fungsi ini untuk menelusuri SATU siswa
   sepanjang 12 bulan, sumbu X-nya bulan. Dipakai dasbor staf saat
   menelusuri satu murid tertentu; bentuknya sama dengan grafik yang
   dilihat orang tua di app/rapor/[token].
   ================================================================ */
export function GrafikTahunanAkademik({ bulanan, target }) {
  const ukuran = useUkuranGrafikDasbor();
  const mapel = useMapelSkor();

  const adaIsi = bulanan.some((b) => mapel.some((m) => b[m.kunci] !== null));
  if (!adaIsi) {
    return <p className={gaya.kosong}>Belum ada nilai akademik untuk siswa ini.</p>;
  }

  return (
    <div className={gaya.grafik}>
      <ResponsiveContainer
        key={ukuran.cetak ? 'cetak' : 'layar'}
        width={ukuran.width}
        height={ukuran.height}
      >
        <ComposedChart
          data={bulanan.map((b) => ({ ...b, target }))}
          margin={{ top: 8, right: 16, bottom: 8, left: -8 }}
        >
          <CartesianGrid stroke="var(--garis)" vertical={false} />
          <XAxis
            dataKey="bulan"
            tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={{ stroke: 'var(--garis)' }}
            interval={0}
            angle={-35}
            textAnchor="end"
            height={60}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            allowDataOverflow={false}
            tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={kotakTooltip}
            formatter={(v, n) => [v === null || v === undefined ? 'belum dinilai' : v, n]}
          />
          <Legend content={<LegendaGrafik />} />
          <Line
            isAnimationActive={!ukuran.cetak}
            dataKey="target"
            name="Target"
            stroke="var(--target)"
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={false}
            activeDot={false}
            connectNulls
          />
          {mapel.map((m) => (
            <Line
              key={m.kunci}
              isAnimationActive={!ukuran.cetak}
              dataKey={m.kunci}
              name={m.label}
              stroke={WARNA_MAPEL[m.kunci]}
              strokeWidth={2}
              dot={{ r: 4 }}
              connectNulls={false}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function GrafikTahunanQuran({ jenis, bulanan, warna }) {
  const ukuran = useUkuranGrafikDasbor();
  const jenjang = useJenjang();

  const info = infoPoin(jenis);
  const { kCapaian, kTarget } = info;
  const warnaBatang = warna || info.warna;
  const adaIsi = bulanan.some((b) => b[kCapaian] !== null && b[kCapaian] !== undefined);
  if (!adaIsi) {
    return <p className={gaya.kosong}>Belum ada capaian {info.label} untuk siswa ini.</p>;
  }

  return (
    <div className={gaya.grafik}>
      <ResponsiveContainer
        key={ukuran.cetak ? 'cetak' : 'layar'}
        width={ukuran.width}
        height={ukuran.height}
      >
        <ComposedChart data={bulanan} margin={{ top: 8, right: 16, bottom: 8, left: -8 }}>
          <CartesianGrid stroke="var(--garis)" vertical={false} />
          <XAxis
            dataKey="bulan"
            tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={{ stroke: 'var(--garis)' }}
            interval={0}
            angle={-35}
            textAnchor="end"
            height={60}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={kotakTooltip}
            formatter={(v, n) =>
              v === null || v === undefined
                ? ['belum dinilai', n]
                : [`${v} — ${namaPoin(jenis, v, jenjang)}`, n]
            }
          />
          <Legend content={<LegendaGrafik bulatanTarget />} />
          <Bar isAnimationActive={!ukuran.cetak} dataKey={kCapaian} name="Capaian" fill={warnaBatang} radius={[4, 4, 0, 0]} maxBarSize={34} />
          <Line
            isAnimationActive={!ukuran.cetak}
            dataKey={kTarget}
            name="Target"
            stroke="var(--target)"
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={{ r: 2, fill: 'var(--target)', stroke: 'var(--kartu)', strokeWidth: 1 }}
            connectNulls={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/* MAPEL sengaja TIDAK ikut diekspor ulang dari sini. Yang boleh dipakai
   halaman adalah mapelUntuk(jenjang) atau useMapel(); mengambil daftar
   lengkapnya lewat pintu belakang ini akan menampilkan IPA di jenjang
   yang tidak menilainya, tanpa satu pun galat. */
export { ketuntasan, bulat };

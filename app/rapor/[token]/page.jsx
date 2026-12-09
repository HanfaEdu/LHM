'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BULAN_AJARAN } from '@/quran_mapping';
import { infoPoin, namaPoin, petaPoin, poinUntuk } from '@/lib/poin';
import { tampilKelas } from '@/lib/kelas';
import { bulanBawaan, bulanBerdata, mapelUntuk } from '@/lib/statistik';
import { bulanKartuMateri, susunKartuMateri } from '@/lib/tampil-catatan-materi';
import { SEKOLAH_BAWAAN } from '@/lib/sekolah';
import { Printer, WifiOff } from 'lucide-react';
import KepalaSekolahan from '@/app/komponen/KepalaSekolahan';
import TombolPasang from '@/app/komponen/TombolPasang';
import LegendaGrafik from '@/app/komponen/LegendaGrafik';
import PenandaTarget, { LEGENDA_PENANDA_TARGET } from '@/app/komponen/PenandaTarget';
import {
  KonteksCetak,
  usePersiapanCetak,
  useUkuranGrafik as ukuranGrafikCetak,
} from '@/app/komponen/cetak';
import { KonteksJenjang, useJenjang, useMapelSkor, usePoin } from '@/app/komponen/jenjang';
import gaya from './rapor.module.css';

/* Dikunci pada KUNCI KOLOM, bukan nama pendek: warnanya lalu tidak
   pernah bergeser ketika IPA tidak ikut ditampilkan di jenjang
   Playgroup -- B. Indonesia tetap biru, Matematika tetap jingga. */
const WARNA = {
  rata_b_indo: 'var(--seri-1)',
  rata_mtk: 'var(--seri-2)',
  rata_ipa: 'var(--seri-3)',
  target: 'var(--target)',
  tahfidz: 'var(--seri-1)',
  tahsin: 'var(--seri-3)',
};

/* Warna aksen kartu per ukuran poin -- lihat rapor.module.css. */
const KELAS_KARTU = {
  peng_bindo: gaya.kartuPengBindo,
  peng_mtk: gaya.kartuPengMtk,
  tahfidz: gaya.kartuTahfidz,
  tahsin: gaya.kartuTahsin,
};

/* ================================================================
   Ukuran grafik saat dicetak
   ================================================================
   Recharts menggambar SVG dengan lebar tetap dalam piksel, hasil
   pengukuran wadahnya saat halaman tampil di layar. Ukuran itu tidak
   pernah diukur ulang ketika halaman dicetak. Akibatnya grafik yang
   lahir di layar HP selebar 390px tetap digambar 390px di atas kertas
   yang bidang isinya sekitar 700px -- separuh halaman kosong di sebelah
   kanan tiap grafik, dan rapor dua bulan data membengkak jadi delapan
   halaman.

   Karena itu lebarnya diambil alih: selama proses cetak berlangsung,
   grafik digambar ulang pada lebar kertas, bukan lebar layar. Nilainya
   dipatok aman di dalam bidang isi A4 (186mm ~ 703px pada 96dpi) yang
   dikunci lewat .wadah di rapor.module.css -- kalau margin @page di
   sana diubah, angka ini perlu ikut disesuaikan.

   Konteks dipakai, bukan properti yang dioper turun, karena grafik
   terdalam ("Capaian Kelas") berada dua tingkat di bawah halaman dan
   jalur operannya hanya akan melewati komponen yang tidak
   berkepentingan sama sekali dengan urusan cetak. */
const LEBAR_GRAFIK_CETAK = 696;
const TINGGI_GRAFIK_CETAK = 300;

/* Mesin cetaknya sendiri (konteks, beforeprint, flushSync) dipakai
   bersama dasbor staf dan tinggal di app/komponen/cetak.jsx. Yang tetap
   milik halaman ini hanya kedua angka di atas: lebar bidang isinya
   berbeda dari dasbor. */
function useUkuranGrafik() {
  return ukuranGrafikCetak(LEBAR_GRAFIK_CETAK, TINGGI_GRAFIK_CETAK);
}

/* Pemakaiannya WAJIB disertai dua hal, dan keduanya sudah dibuktikan
   perlu dengan membandingkan PDF sungguhan:

     key={ukuranGrafik.cetak ? 'cetak' : 'layar'} pada
     ResponsiveContainer -- memaksa grafik dibangun ULANG pada ukuran
     kertas. Tanpa ini Recharts MENGANIMASIKAN batangnya dari ukuran
     layar ke ukuran kertas, sementara peramban memotret halaman jauh
     sebelum animasi itu selesai: sumbu sudah memakai tinggi kertas,
     batangnya masih memakai tinggi layar, sehingga batang menembus
     garis dasar dan menutupi nama bulan di bawahnya. Paling parah saat
     dicetak dari PC, tempat selisih lebar layar dan lebar kertas paling
     besar -- di HP nyaris tidak terlihat, itulah kenapa lama tidak
     ketahuan.

     isAnimationActive={!ukuranGrafik.cetak} pada tiap seri --
     mematikan animasi MASUK pada bangunan ulang itu. Dengan key saja,
     batangnya tumbuh dari nol dan yang terpotret grafik nyaris kosong.

   Dijaga oleh scripts/uji-cetak-rapor.mjs (jalankan juga dengan
   argumen 1280 untuk keadaan cetak dari PC). */

export default function HalamanRapor({ params }) {
  // Next.js 14: params adalah objek biasa, bukan Promise.
  const token = params.token;

  const [pin, setPin] = useState('');
  const [butuhPin, setButuhPin] = useState(false);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [data, setData] = useState(null);
  const [tahunAjaran, setTahunAjaran] = useState('');

  /* Menyala hanya selagi halaman disiapkan untuk dicetak; dipakai grafik
     lewat KonteksCetak untuk menggambar diri pada lebar kertas. */
  const { modeCetak, cetak } = usePersiapanCetak();

  /* Tanggal cetak diisi setelah komponen terpasang, bukan saat render.
     new Date() di badan render menghasilkan nilai yang berbeda antara
     server dan peramban, dan React menolak hasil render yang tidak
     cocok itu. */
  const [tanggalCetak, setTanggalCetak] = useState('');

  /* Waktu pengambilan data yang sedang ditampilkan, diisi HANYA kalau
     datanya berasal dari salinan tersimpan -- bukan dari jaringan. */
  const [waktuSalinan, setWaktuSalinan] = useState(null);

  useEffect(() => {
    setTanggalCetak(
      new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date())
    );
  }, []);

  /* ================================================================
     Salinan luring
     ================================================================
     Data rapor diambil lewat POST ke /api/rapor, dan Cache API milik
     service worker tidak bisa menyimpan jawaban permintaan POST sama
     sekali. Karena itu salinannya disimpan di sini, bukan di sw.js.

     Yang disimpan hanya rapor anak sendiri, di HP orang tuanya sendiri,
     dan dibuang begitu tautannya tidak berlaku lagi -- lihat
     hapusSalinan() di bawah.

     Kuncinya memuat token DAN tahun ajaran: satu keluarga bisa membuka
     lebih dari satu anak di HP yang sama, dan satu anak bisa punya lebih
     dari satu tahun data. */
  const kunciSalinan = (tahun) => `rapor:${token}:${tahun || 'kini'}`;

  function simpanSalinan(tahun, isi) {
    try {
      localStorage.setItem(
        kunciSalinan(tahun),
        JSON.stringify({ waktu: Date.now(), isi })
      );
    } catch {
      // Penyimpanan penuh atau diblokir. Bukan kegagalan yang perlu
      // diberitahukan: yang hilang hanya kemampuan membaca tanpa sinyal.
    }
  }

  function bacaSalinan(tahun) {
    try {
      const mentah = localStorage.getItem(kunciSalinan(tahun));
      if (!mentah) return null;
      const { waktu, isi } = JSON.parse(mentah);
      return isi ? { waktu, isi } : null;
    } catch {
      return null;
    }
  }

  /* Dipanggil saat server menolak tautannya (dicabut, diganti, atau
     salah). Salinan lama harus ikut dibuang -- kalau tidak, tautan yang
     sudah dicabut sekolah tetap bisa dibaca dari HP selamanya. */
  function hapusSalinan() {
    try {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const k = localStorage.key(i);
        if (k?.startsWith(`rapor:${token}:`)) localStorage.removeItem(k);
      }
    } catch {
      // Tidak bisa dihapus: tidak ada yang bisa dilakukan dari sini.
    }
  }

  async function ambilData(pinDipakai, tahun) {
    setMemuat(true);
    setGalat('');
    try {
      const respons = await fetch('/api/rapor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, pin: pinDipakai, tahunAjaran: tahun }),
      });
      const isi = await respons.json();

      if (isi.butuhPin) {
        setButuhPin(true);
        return;
      }
      if (!respons.ok) {
        // Tautan ditolak server. Salinan lama dibuang supaya tautan yang
        // sudah dicabut sekolah tidak tetap terbaca dari HP.
        hapusSalinan();
        setGalat(isi.error || 'Data tidak dapat dimuat.');
        return;
      }
      setData(isi);
      setTahunAjaran(isi.kelas.tahun_ajaran);
      setButuhPin(false);
      setWaktuSalinan(null);
      simpanSalinan(tahun, isi);
    } catch {
      // Jaringan gagal -- bukan penolakan server. Inilah keadaan yang
      // dilayani salinan luring.
      const salinan = bacaSalinan(tahun);
      if (salinan) {
        setData(salinan.isi);
        setTahunAjaran(salinan.isi.kelas.tahun_ajaran);
        setButuhPin(false);
        setWaktuSalinan(salinan.waktu);
      } else {
        setGalat('Tidak dapat terhubung ke server. Periksa koneksi internet.');
      }
    } finally {
      setMemuat(false);
    }
  }

  useEffect(() => {
    ambilData(undefined, undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (butuhPin && !data) {
    return (
      <div className={gaya.halaman}>
        <form
          className={gaya.gerbang}
          onSubmit={(e) => {
            e.preventDefault();
            ambilData(pin, undefined);
          }}
        >
          <h1 className={gaya.namaAnak}>Rapor Digital</h1>
          <p className={gaya.subJudul}>
            Masukkan 6 digit terakhir nomor WhatsApp yang terdaftar di sekolah.
          </p>
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="······"
            aria-label="PIN"
          />
          <button className={gaya.tombol} disabled={pin.length < 4 || memuat}>
            {memuat ? 'Memeriksa…' : 'Buka Rapor'}
          </button>
          {galat && <p className={gaya.galat}>{galat}</p>}
        </form>
      </div>
    );
  }

  if (memuat && !data) {
    return (
      <div className={gaya.halaman}>
        <p className={gaya.subJudul} style={{ textAlign: 'center', marginTop: '4rem' }}>
          Memuat data…
        </p>
      </div>
    );
  }

  if (galat && !data) {
    return (
      <div className={gaya.halaman}>
        <div className={gaya.gerbang}>
          <p className={gaya.galat}>{galat}</p>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const tahunTampil = tahunAjaran || data.kelas.tahun_ajaran;
  // Hanya tampilan: PG "PLAYGROUP" -> "Playgroup" (lib/kelas.js).
  const namaKelas = tampilKelas(data.kelas.nama_kelas, data.sekolah?.jenjang);

  return (
    <KonteksCetak.Provider value={modeCetak}>
    <KonteksJenjang.Provider value={data.sekolah?.jenjang}>
    <div className={gaya.halaman}>
      <div className={gaya.wadah}>
        <KepalaSekolahan
          namaSekolah={data.sekolah?.nama}
          judul={data.anak.nama_lengkap}
          keterangan={`Kelas ${namaKelas}${
            data.kelas.wali_kelas ? ` · Wali Kelas: ${data.kelas.wali_kelas}` : ''
          }`}
          anak={
            <>
              {/* Tahun ajaran selalu ditampilkan, bukan hanya saat sudah ada
                  lebih dari satu. Tanpa ini, orang tua di tahun pertama tidak
                  punya petunjuk data yang dilihatnya itu tahun yang mana --
                  dan begitu tahun kedua berjalan, kolom ini berubah sendiri
                  menjadi pilihan untuk menengok tahun-tahun sebelumnya. */}
              <div className={gaya.tahunAjaran}>
              <span className={gaya.labelTahun}>Tahun Ajaran</span>
              {data.tahunAjaranTersedia.length > 1 ? (
                <select
                  className={gaya.pilih}
                  value={tahunAjaran}
                  aria-label="Pilih tahun ajaran"
                  onChange={(e) => ambilData(pin || undefined, e.target.value)}
                >
                  {data.tahunAjaranTersedia.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              ) : (
                <span className={gaya.nilaiTahun}>{data.kelas.tahun_ajaran}</span>
              )}
              {/* Dropdown-nya sendiri disembunyikan saat dicetak karena
                  tidak bisa diklik di atas kertas. Tanpa baris pengganti
                  ini, label "TAHUN AJARAN" tercetak tanpa tahunnya pada
                  rapor siswa yang sudah punya lebih dari satu tahun
                  data. */}
              {data.tahunAjaranTersedia.length > 1 && (
                <span className={gaya.judulCetak}>{tahunTampil}</span>
              )}
              </div>

              {/* Tombol cetak dijadikan saudara sejajar tahun ajaran, bukan
                  ditumpuk di bawahnya. Ditumpuk, keduanya terbaca sebagai
                  satu kelompok -- seolah tombolnya bagian dari pemilih tahun
                  -- padahal fungsinya tidak berhubungan sama sekali.

                  window.print() dipakai apa adanya, bukan pustaka pengubah
                  halaman menjadi gambar: dialog cetak bawaan browser sudah
                  menyediakan "Simpan sebagai PDF" di HP maupun komputer,
                  hasilnya berupa teks yang bisa dicari dan grafik yang tetap
                  tajam saat diperbesar, dan tidak ada satu byte pun tambahan
                  yang perlu diunduh orang tua. Kerapiannya diatur seluruhnya
                  lewat @media print di rapor.module.css. */}
              <button
                type="button"
                className={gaya.tombolCetak}
                onClick={cetak}
              >
                <Printer size={16} aria-hidden="true" />
                Simpan PDF
              </button>
            </>
          }
        />

        {/* Peringatan data lama HARUS berada di atas grafik, bukan di
            bawahnya: kalau ditaruh di bawah, orang tua sudah selesai
            membaca angkanya sebelum tahu angka itu belum diperbarui. */}
        {waktuSalinan && (
          <p className={gaya.dataLama}>
            <WifiOff size={16} aria-hidden="true" />
            <span>
              Sedang tanpa koneksi. Yang ditampilkan data tersimpan per{' '}
              <strong>
                {new Intl.DateTimeFormat('id-ID', {
                  dateStyle: 'long',
                  timeStyle: 'short',
                }).format(new Date(waktuSalinan))}
              </strong>
              , belum tentu yang terbaru.
            </span>
          </p>
        )}

        <TombolPasang nama={data.anak.nama_panggilan} />

        <GrafikAkademik bulanan={data.bulanan} target={data.kelas.target_akademik} />

        {/* Catatan Materi: tepat di bawah Capaian Akademik. Tidak merender
            APA PUN bila tak ada data materi (tabel belum ada, [] , galat di
            server, atau salinan luring lama yang belum punya `materi`). */}
        <CatatanMateri
          materi={data.materi}
          kerangka={data.kerangkaMateri}
          bulanan={data.bulanan}
          target={data.kelas.target_akademik}
          namaAnak={data.anak.nama_panggilan}
        />

        {/* Tahfidz & Tahsin di semua jenjang; di PG juga B. Indonesia dan
            Matematika, yang di sana berbentuk poin tahapan (lib/poin.js).
            Dihitung lewat poinUntuk(), bukan usePoin(): komponen ini yang
            memasang Provider-nya, jadi tidak bisa ikut membacanya. */}
        <div className={gaya.tumpuk}>
          {poinUntuk(data.sekolah?.jenjang).map((p) => (
            <GrafikQuran
              key={p.jenis}
              jenis={p.jenis}
              judul={`Capaian ${p.label}`}
              bulanan={data.bulanan}
              warna={p.warna}
            />
          ))}
        </div>

        {/* Posisi di kelas naik ke atas tabel: inilah yang dicari orang tua
            tiap bulan. Tabel dua belas bulan ditaruh paling bawah karena di
            awal tahun ajaran hampir seluruh barisnya masih "-", dan
            menempatkannya di tengah memaksa menggulir jauh hanya untuk
            melewati sebelas baris kosong. */}
        <PerbandinganKelas
          perbandingan={data.perbandingan}
          namaAnak={data.anak.nama_panggilan}
          namaKelas={namaKelas}
          targetAkademik={data.kelas.target_akademik}
          tahunAjaran={data.kelas.tahun_ajaran}
        />

        <TabelBulanan bulanan={data.bulanan} />
      </div>

      {/* Identitas di kaki tiap halaman cetakan. Rapor ini keluar sebagai
          berkas beberapa halaman; tanpa penanda, halaman kedua dan
          seterusnya hanya berisi grafik tanpa satu pun keterangan milik
          siapa -- masalah nyata begitu lembarnya tercetak dan tercampur
          dengan rapor anak lain. Disembunyikan sepenuhnya di layar. */}
      <footer className={gaya.kakiCetak} aria-hidden="true">
        <span>
          {data.anak.nama_lengkap} · Kelas {namaKelas}
          {tahunTampil ? ` · T.A. ${tahunTampil}` : ''}
        </span>
        <span>
          {data.sekolah?.nama || SEKOLAH_BAWAAN}
          {tanggalCetak ? ` · dicetak ${tanggalCetak}` : ''}
        </span>
      </footer>
    </div>
    </KonteksJenjang.Provider>
    </KonteksCetak.Provider>
  );
}

/* ================================================================
   Grafik akademik — tiga mapel sepanjang tahun ajaran
   ================================================================ */
function GrafikAkademik({ bulanan, target }) {
  const ukuranGrafik = useUkuranGrafik();
  const mapel = useMapelSkor();
  // PG tidak punya mapel bernilai 0-100: B. Indonesia & Matematika-nya
  // tampil sebagai kartu poin bersama Tahfidz/Tahsin.
  const adaIsi = bulanan.some((b) => mapel.some((m) => b[m.kunci] !== null));

  if (!mapel.length) return null;

  return (
    <section className={`${gaya.kartu} ${gaya.kartuAkademik}`}>
      <h2 className={gaya.judulKartu}>Capaian Akademik</h2>

      {adaIsi ? (
        <div className={gaya.grafik}>
          <ResponsiveContainer
            key={ukuranGrafik.cetak ? 'cetak' : 'layar'}
            width={ukuranGrafik.width}
            height={ukuranGrafik.height}
          >
            <LineChart data={bulanan} margin={{ top: 8, right: 16, bottom: 8, left: -8 }}>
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
                domain={[0, 125]}
                ticks={[0, 25, 50, 75, 100, 125]}
                tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={kotakTooltip}
                formatter={(nilai, nama) => [nilai === null ? 'belum dinilai' : nilai, nama]}
              />
              <Legend content={<LegendaGrafik />} />
              {/* Target digambar sebagai seri, bukan ReferenceLine: hanya
                  seri yang muncul di legenda, dan legenda itulah satu-satunya
                  tempat pembaca bisa tahu garis putus-putus ini artinya
                  apa setelah keterangan panjangnya dihapus. */}
              <Line
                isAnimationActive={!ukuranGrafik.cetak}
                dataKey="target_akademik"
                name="Target"
                stroke={WARNA.target}
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                activeDot={false}
                connectNulls
              />
              {/* connectNulls dibiarkan false: bulan tanpa nilai harus memutus
                  garis, bukan disambung seolah-olah nilainya berpindah halus. */}
              {mapel.map((m) => (
                <Line
                  key={m.kunci}
                  isAnimationActive={!ukuranGrafik.cetak}
                  type="monotone"
                  dataKey={m.kunci}
                  name={m.label}
                  stroke={WARNA[m.kunci]}
                  strokeWidth={2}
                  dot={{ r: 4 }}
                  connectNulls={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className={gaya.kosong}>Belum ada nilai yang diinput untuk tahun ajaran ini.</p>
      )}

      <p className={gaya.narasi}>{narasiAkademik(bulanan, target, mapel)}</p>
    </section>
  );
}

/* ================================================================
   Catatan Materi — kalimat per mapel untuk bulan terpilih
   ================================================================
   Seluruh isi (kalimat, daftar, golongan) disusun lib/catatan-materi.js;
   komponen ini hanya menyaring dan merender. Kalimat TIDAK diubah-ubah di
   sini. Syarat tampil (RENCANA_CATATAN_MATERI 13.3): mapel hanya muncul
   bila anak punya rata-rata bulanan terisi untuk mapel dan bulan itu --
   disaring lib/tampil-catatan-materi.js. */
function CatatanMateri({ materi, kerangka, bulanan, target, namaAnak }) {
  const jenjang = useJenjang();
  const mapel = useMemo(() => mapelUntuk(jenjang), [jenjang]);
  const baris = Array.isArray(materi) ? materi : [];

  const opsiBulan = useMemo(
    () => bulanKartuMateri({ baris, kerangka, bulanan, mapel, target, pembaca: 'ortu', namaPanggilan: namaAnak }),
    [baris, kerangka, bulanan, mapel, target, namaAnak]
  );
  const [pilihan, setPilihan] = useState('');

  if (!opsiBulan.length) return null;

  // Bawaan: bulan terakhir yang berdata. Pilihan yang tak lagi ada
  // (mis. berganti tahun ajaran) jatuh ke bawaan, tanpa efek samping.
  const bulan = opsiBulan.includes(pilihan) ? pilihan : opsiBulan[opsiBulan.length - 1];
  const { perMapel } = susunKartuMateri({
    baris, kerangka, bulanan, mapel, bulan, target, pembaca: 'ortu', namaPanggilan: namaAnak,
  });
  if (!perMapel.length) return null;

  return (
    <section className={`${gaya.kartu} ${gaya.kartuMateri}`}>
      <h2 className={gaya.judulKartu}>Catatan Materi</h2>
      <p className={gaya.ketKartu}>Gambaran per materi pada bulan yang dipilih.</p>

      <div className={gaya.penyaring}>
        <label>
          Bulan
          <select value={bulan} onChange={(e) => setPilihan(e.target.value)}>
            {opsiBulan.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
      </div>
      {/* Pemilih bulan tak tercetak; baris ini menggantikannya. */}
      <p className={gaya.judulCetak}>Bulan {bulan}</p>

      <div className={gaya.isiMateri}>
        {perMapel.map((m) => {
          const langsung = m.rincian.filter((r) => r.terlihat);
          const lipat = m.rincian.filter((r) => !r.terlihat);
          return (
            <div key={m.kunci} className={gaya.blokMateri}>
              <p className={gaya.kalimatMateri}>{m.kalimat}</p>
              {langsung.map((r) => (
                <div key={r.judul}>
                  <p className={gaya.judulDaftarMateri}>{r.judul}</p>
                  <ul className={gaya.daftarMateri}>
                    {r.butir.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              ))}
              {lipat.length > 0 && (
                <details className={gaya.lipatanMateri}>
                  <summary>Lihat daftar materi</summary>
                  {lipat.map((r) => (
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
          );
        })}
      </div>
    </section>
  );
}

/* ================================================================
   Grafik Tahfidz / Tahsin — batang capaian + titik target
   ================================================================ */
function GrafikQuran({ jenis, judul, bulanan, warna }) {
  const ukuranGrafik = useUkuranGrafik();
  const jenjang = useJenjang();
  const { kCapaian: kolomCapaian, kTarget: kolomTarget, label } = infoPoin(jenis);

  // `!= null`, bukan `!== null`: salinan luring yang tersimpan sebelum
  // kolom PG ada tidak membawa kolomnya sama sekali (undefined).
  const adaIsi = bulanan.some((b) => b[kolomCapaian] != null);

  return (
    <section className={`${gaya.kartu} ${KELAS_KARTU[jenis]}`}>
      <h2 className={gaya.judulKartu}>{judul}</h2>
      <p className={gaya.ketKartu}>
        Batang menunjukkan capaian, penanda gelap menunjukkan target bulan itu.
      </p>

      {adaIsi ? (
        <div className={gaya.grafik}>
          <ResponsiveContainer
            key={ukuranGrafik.cetak ? 'cetak' : 'layar'}
            width={ukuranGrafik.width}
            height={ukuranGrafik.height}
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
                formatter={(nilai, nama) => {
                  if (nilai === null || nilai === undefined) return ['belum dinilai', nama];
                  return [`${nilai} — ${namaPoin(jenis, nilai, jenjang)}`, nama];
                }}
              />
              <Legend content={<LegendaGrafik bulatanTarget />} />
              <Bar
                isAnimationActive={!ukuranGrafik.cetak}
                dataKey={kolomCapaian}
                name="Capaian"
                fill={warna}
                radius={[4, 4, 0, 0]}
                maxBarSize={34}
              />
              <Line
                isAnimationActive={!ukuranGrafik.cetak}
                dataKey={kolomTarget}
                name="Target"
                stroke={WARNA.target}
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={<TitikTargetBerpendar />}
                activeDot={{ r: 3, fill: WARNA.target, stroke: 'var(--kartu)', strokeWidth: 1 }}
                connectNulls={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className={gaya.kosong}>Belum ada capaian {label} yang diinput.</p>
      )}

      <p className={gaya.narasi}>{narasiQuran(jenis, bulanan, jenjang)}</p>
      <KeteranganQuran jenis={jenis} />
    </section>
  );
}

/**
 * Keterangan poin -> nama surah/materi, tertutup secara bawaan.
 *
 * Grafik di atas hanya menunjukkan angka pada sumbunya -- poin disimpan
 * sebagai angka karena nama materi Tahsin berulang di beberapa bab (Mad
 * Asli ada di bab 7, 8, dan 9), sehingga arahnya tidak bisa dibalik
 * otomatis. Panel ini menerjemahkan angka itu, seperti kolom keterangan
 * di sebelah grafik pada rapor cetak.
 */
function KeteranganQuran({ jenis }) {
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
      {/* Di atas kertas, kalimat "Lihat keterangan..." tidak masuk akal --
          daftarnya sudah tercetak, tidak ada yang perlu diklik. Judul ini
          menggantikannya saat dicetak; summary-nya sendiri disembunyikan
          lewat @media print. */}
      <p className={gaya.judulCetak}>
        Keterangan capaian {infoPoin(jenis).label}
      </p>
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

/**
 * Titik target dengan lingkaran pendar di belakangnya.
 *
 * Ukurannya sengaja kecil (inti r=2, halo r=3): titik target yang besar
 * mengalahkan batang capaian, padahal batanglah yang ingin dibaca lebih
 * dulu. Dulu inti r=4 dan halo r=6; dikecilkan 50% atas permintaan pemilik.
 *
 * Yang berdenyut hanya lingkaran halo, bukan titik intinya — kalau titik
 * yang membesar-mengecil, pembaca bisa salah menyangka nilainya berubah.
 * Bulan tanpa target tidak digambar sama sekali (bukan digambar di nol).
 */
function TitikTargetBerpendar({ cx, cy, value }) {
  if (value === null || value === undefined || cx === undefined || cy === undefined) {
    return null;
  }
  return (
    <g>
      <circle className={gaya.pendarTarget} cx={cx} cy={cy} r={3} fill={WARNA.target} />
      <circle cx={cx} cy={cy} r={2} fill={WARNA.target} stroke="var(--kartu)" strokeWidth={1} />
    </g>
  );
}

/* ================================================================
   Tabel 12 bulan
   ================================================================ */
function TabelBulanan({ bulanan }) {
  const mapel = useMapelSkor();
  const poin = usePoin();
  const jenjang = useJenjang();
  // PG: seluruh ukurannya berbentuk poin, jadi kelompok "Nilai Rata-Rata"
  // beserta kolom "Target 90"-nya tidak ditampilkan.
  const adaSkor = mapel.length > 0;
  const wadahGulir = useRef(null);
  const sudahDigoyang = useRef(false);
  const [adaLagiKanan, setAdaLagiKanan] = useState(false);

  /**
   * Menyalakan penanda tepi kanan selama masih ada kolom yang belum
   * terlihat. Berbeda dari goyangan di bawah, penanda ini permanen --
   * goyangan hanya sekali dan hanya tertangkap kalau pembaca kebetulan
   * sedang melihat, sedangkan penanda ini masih ada saat ia kembali ke
   * tabel lima menit kemudian.
   */
  useEffect(() => {
    const el = wadahGulir.current;
    if (!el) return;

    const perbarui = () => {
      setAdaLagiKanan(el.scrollWidth - el.clientWidth - el.scrollLeft > 2);
    };

    perbarui();
    el.addEventListener('scroll', perbarui, { passive: true });
    window.addEventListener('resize', perbarui);
    return () => {
      el.removeEventListener('scroll', perbarui);
      window.removeEventListener('resize', perbarui);
    };
  }, [bulanan]);

  /**
   * Menggeser tabel sedikit ke kanan lalu kembali, tiga kali, saat tabel
   * pertama kali masuk ke layar.
   *
   * Tabel ini sepuluh kolom dan di layar HP hanya lima yang muat. Yang
   * terpotong justru Tahfidz dan Tahsin, dan tidak ada satu pun tanda
   * bahwa mereka ada: tepinya tidak terlihat terpotong, dan peramban HP
   * menyembunyikan bilah gulir sampai disentuh. Tabelnya tampak sudah
   * selesai di kolom IPA.
   *
   * Gerakan dipilih karena tidak menambah tinggi halaman sama sekali --
   * masalah yang membuat versi "tabel jadi kartu" ditinggalkan. Yang
   * digeser hanya sekitar satu kolom, bukan sampai mentok: tujuannya
   * memberi tahu "ada lanjutannya", bukan membacakan isinya.
   *
   * Tiga hal yang dijaga:
   *   - Hanya sekali seumur halaman. Gerakan yang berulang tiap kali
   *     tabel lewat di layar berubah dari petunjuk menjadi gangguan.
   *   - Berhenti seketika kalau pembaca menyentuh tabelnya sendiri --
   *     begitu ia menggeser sendiri, petunjuknya sudah tidak diperlukan
   *     dan tangannya tidak boleh dilawan.
   *   - Tidak berjalan sama sekali bagi pengguna yang meminta gerak
   *     minimal lewat setelan sistem.
   */
  useEffect(() => {
    const el = wadahGulir.current;
    if (!el || sudahDigoyang.current) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let batal = false;
    let rangka = 0;

    const hentikan = () => {
      batal = true;
      cancelAnimationFrame(rangka);
    };

    const gerak = (dari, ke, lama) =>
      new Promise((selesai) => {
        const mulai = performance.now();
        const langkah = (kini) => {
          if (batal) return selesai();
          const p = Math.min(1, (kini - mulai) / lama);
          // easeInOutSine: berangkat dan berhenti pelan, tanpa sentakan.
          el.scrollLeft = dari + (ke - dari) * (0.5 - Math.cos(Math.PI * p) / 2);
          if (p < 1) rangka = requestAnimationFrame(langkah);
          else selesai();
        };
        rangka = requestAnimationFrame(langkah);
      });

    const jeda = (lama) => new Promise((r) => setTimeout(r, lama));

    const goyang = async () => {
      const maks = el.scrollWidth - el.clientWidth;
      // Tidak ada yang tersembunyi (layar lebar) -- tidak ada yang perlu
      // diberitahukan.
      if (maks < 24) return;

      const awal = el.scrollLeft;
      // Sekitar satu kolom, dan tidak pernah melewati batas gulirnya.
      const puncak = Math.min(awal + 96, maks);

      for (let i = 0; i < 3 && !batal; i += 1) {
        await gerak(awal, puncak, 520);
        if (batal) return;
        await gerak(puncak, awal, 420);
        if (batal) return;
        await jeda(160);
      }
    };

    const pengamat = new IntersectionObserver(
      (entri) => {
        if (!entri.some((e) => e.isIntersecting) || sudahDigoyang.current) return;
        sudahDigoyang.current = true;
        pengamat.disconnect();
        // Jeda singkat supaya goyangannya tidak bertabrakan dengan gerak
        // gulir halaman yang baru saja membawa tabel ini ke layar.
        setTimeout(goyang, 350);
      },
      // Baru dianggap "terlihat" setelah tabelnya berada di paruh tengah
      // layar: tabel ini lebih tinggi dari layar HP, sehingga ambang
      // berbasis persentase luas tidak akan pernah tercapai.
      { threshold: 0, rootMargin: '-25% 0px -25% 0px' }
    );

    pengamat.observe(el);

    el.addEventListener('pointerdown', hentikan);
    el.addEventListener('touchstart', hentikan, { passive: true });
    el.addEventListener('wheel', hentikan, { passive: true });

    return () => {
      hentikan();
      pengamat.disconnect();
      el.removeEventListener('pointerdown', hentikan);
      el.removeEventListener('touchstart', hentikan);
      el.removeEventListener('wheel', hentikan);
    };
  }, []);

  const rata = (kolom) => {
    const angka = bulanan.map((b) => b[kolom]).filter((v) => v != null);
    if (!angka.length) return null;
    return angka.reduce((a, b) => a + b, 0) / angka.length;
  };

  // Jumlah bulan yang benar-benar sudah terisi dipakai sebagai ringkasan di
  // kepala lipatan, supaya orang tua tahu ada berapa isinya tanpa membuka.
  const bulanTerisi = bulanan.filter(bulanBerdata).length;

  return (
    <section className={`${gaya.kartu} ${gaya.kartuRincian}`}>
      {/* Terbuka secara bawaan: tabel ini rekap resmi yang dicari orang tua,
          bukan lampiran. Tetap dapat dilipat kalau ingin diringkas, dan
          tetap ditaruh paling bawah supaya baris-baris yang belum terisi di
          awal tahun tidak mendorong grafik ke luar layar. */}
      <details className={gaya.lipatan} open>
        <summary>
          <span className={gaya.penanda}>▶</span>
          Rincian Bulanan
          <span className={gaya.ketKartu} style={{ margin: 0, fontWeight: 400 }}>
            ({bulanTerisi} dari 12 bulan sudah terisi)
          </span>
        </summary>

        <div className={gaya.isiLipatan}>
      {/* Bingkai berposisi relatif: penanda tepi kanan digantung di sini,
          bukan di dalam wadah gulirnya -- kalau di dalam, ia ikut bergeser
          bersama isi tabel dan justru menghilang tepat ketika masih ada
          kolom yang belum terlihat. */}
      <div className={gaya.bingkaiTabel}>
      <div className={gaya.gulirTabel} ref={wadahGulir}>
        <table className={gaya.tabel}>
          {/* Kepala tabel dua tingkat: tanpa pengelompokan ini, kolom
              "Tahfidz" dan "Tahsin" tidak menjelaskan apakah isinya capaian
              atau target -- dan keduanya memang ditampilkan berdampingan. */}
          <thead>
            <tr>
              <th rowSpan={2}>No</th>
              <th rowSpan={2}>Bulan</th>
              {/* +1 untuk kolom Target akademik. */}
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
              // Target akademik hanya bermakna untuk bulan yang sudah
              // berjalan. Menampilkan "90" di dua belas baris membuat bulan
              // yang belum dimulai terlihat seolah sudah punya patokan aktif.
              const berjalan = bulanBerdata(b);
              return (
                <tr key={b.bulan}>
                  <td>{i + 1}</td>
                  <td>{b.bulan}</td>
                  {mapel.map((m) => (
                    <td key={m.kunci}>{tampil(b[m.kunci])}</td>
                  ))}
                  {adaSkor && (
                    <td className={gaya.batasKelompok}>
                      {berjalan ? b.target_akademik : <span className={gaya.kosong}>–</span>}
                    </td>
                  )}
                  {/* Garis pemisah kelompok di kanan tiap kolom Target,
                      kecuali kelompok terakhir -- sama seperti dulu. */}
                  {poin.map((p, j) => [
                    <td key={`c-${p.jenis}`}>{tampilPoin(b[p.kCapaian], p.jenis, jenjang)}</td>,
                    <td
                      key={`t-${p.jenis}`}
                      className={j < poin.length - 1 ? gaya.batasKelompok : undefined}
                    >
                      {tampilPoin(b[p.kTarget], p.jenis, jenjang)}
                    </td>,
                  ])}
                </tr>
              );
            })}
            <tr className={gaya.barisRata}>
              <td colSpan={2}>Rata-Rata</td>
              {mapel.map((m) => (
                <td key={m.kunci}>{tampil(rata(m.kunci))}</td>
              ))}
              {/* Lima kolom sisanya sengaja tidak dirata-ratakan: target
                  akademik sama sepanjang tahun, sedangkan Tahfidz dan
                  Tahsin bersifat kumulatif -- rata-rata poinnya tidak
                  berarti apa-apa. Diisi tanda hubung, bukan dibiarkan
                  kosong, supaya barisnya tidak terlihat seperti tabel
                  yang gagal termuat. */}
              {Array.from({ length: (adaSkor ? 1 : 0) + poin.length * 2 }, (_, i) => (
                <td key={i}>
                  <span className={gaya.kosong}>–</span>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {adaLagiKanan && (
        <span className={gaya.petunjukGeser} aria-hidden="true">
          ›
        </span>
      )}
      </div>
        </div>
      </details>
    </section>
  );
}

/* ================================================================
   Capaian seluruh kelas — teman sekelas tanpa nama dan tanpa inisial
   ================================================================
   Lima grafik ditampilkan sekaligus, bukan satu grafik dengan pemilih
   ukuran. Alasannya cetakan: orang tua yang menyimpan halaman ini sebagai
   PDF hanya akan mendapat ukuran yang kebetulan sedang dipilih, sementara
   yang lain hilang tanpa jejak dari lembar cetakannya.

   Tiap mapel dipisah menjadi grafik sendiri, bukan digabung menjadi satu
   grafik tiga seri. Dengan satu seri per grafik, batang anak sendiri bisa
   diberi warna sementara teman sekelasnya diabukan; pada grafik tiga seri
   cara itu tidak bisa dipakai, karena mengabukan teman sekelas berarti
   menghapus pembeda antar-mapel bagi mereka.
*/
function PerbandinganKelas({
  perbandingan,
  namaAnak,
  namaKelas,
  targetAkademik,
  tahunAjaran,
}) {
  const mapel = useMapelSkor();
  const poin = usePoin();
  const bulanTersedia = useMemo(
    () => BULAN_AJARAN.filter((b) => perbandingan[b]?.length),
    [perbandingan]
  );

  const [bulan, setBulan] = useState('');

  useEffect(() => {
    if (bulanTersedia.length && !bulan) {
      // Bukan bulan terakhir yang ada datanya, melainkan bulan yang
      // penilaiannya sudah selesai -- lihat bulanBawaan() di
      // lib/statistik.js. Orang tua yang membuka rapor tanggal 2 Agustus
      // seharusnya melihat Juli yang lengkap, bukan Agustus yang baru
      // terisi satu-dua nilai.
      setBulan(bulanBawaan(bulanTersedia, tahunAjaran));
    }
  }, [bulanTersedia, bulan, tahunAjaran]);

  if (!bulanTersedia.length) return null;

  const semuaBaris = perbandingan[bulan] || [];

  /* Mapel akademiknya mengikuti jenjang sekolah -- Playgroup tidak
     menilai IPA, dan B. Indonesia & Matematika-nya berbentuk poin.
     Tahfidz dan Tahsin selalu ada di jenjang mana pun. */
  const UKURAN = [
    ...mapel.map((m) => ({ kunci: m.kunci, nama: m.label, jenisQuran: null })),
    ...poin.map((p) => ({ kunci: p.kCapaian, nama: p.label, jenisQuran: p.jenis })),
  ];

  return (
    <section className={`${gaya.kartu} ${gaya.kartuKelas}`}>
      <h2 className={gaya.judulKartu}>Capaian Kelas {namaKelas}</h2>
      <p className={gaya.ketKartu}>
        Batang berwarna adalah capaian putra/putri Anda.
      </p>

      <div className={gaya.penyaring}>
        <label>
          Bulan
          <select value={bulan} onChange={(e) => setBulan(e.target.value)}>
            {bulanTersedia.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Pemilih bulan di atas disembunyikan saat dicetak karena tidak bisa
          diklik di atas kertas -- tanpa baris ini, kelima grafik tercetak
          tanpa satu pun keterangan bulan mana yang sedang ditampilkan. */}
      <p className={gaya.judulCetak}>Bulan {bulan}</p>

      {UKURAN.map((u) => (
        <GrafikSatuUkuran
          key={u.kunci}
          semuaBaris={semuaBaris}
          bulan={bulan}
          namaAnak={namaAnak}
          targetAkademik={targetAkademik}
          {...u}
        />
      ))}
    </section>
  );
}

/** Satu grafik untuk satu ukuran: seluruh kelas pada bulan terpilih. */
function GrafikSatuUkuran({
  semuaBaris,
  bulan,
  kunci,
  nama,
  jenisQuran,
  namaAnak,
  targetAkademik,
}) {
  const ukuranGrafik = useUkuranGrafik();
  const jenjang = useJenjang();
  /* Tiap grafik diurutkan menurut nilainya SENDIRI (terendah di kiri,
     naik ke kanan seperti anak tangga: mata terbiasa membaca dari kiri),
     bukan menurut nomor absen atau abjad. Teman sekelas tidak punya nama
     atau inisial; urutan menurut nilai membuat posisi batang tidak bisa
     dihubungkan dengan nomor absen, dan -- karena tiap grafik mengurut
     ulang sendiri -- satu batang tidak bisa dikenali lintas mapel atau
     lintas bulan. sort() stabil, jadi nilai yang kembar mempertahankan
     urutan acak tetap dari server. */
  const baris = semuaBaris
    .filter((r) => r[kunci] !== null && r[kunci] !== undefined)
    .sort((a, b) => a[kunci] - b[kunci]);

  // Target akademik tetap sepanjang tahun, sedangkan target Tahfidz/Tahsin
  // berubah tiap bulan -- karena itu diambil dari baris bulan ini, bukan
  // dari satu angka di tingkat kelas. Di SD seluruh siswa satu kelas
  // berbagi target yang sama, jadi baris pertama yang terisi sudah mewakili.
  const target = jenisQuran
    ? baris.map((r) => r[`target_${jenisQuran}`]).find((v) => v !== null && v !== undefined) ??
      null
    : targetAkademik ?? null;

  // PG berbeda: siswa masuk di bulan yang berbeda-beda, jadi target poin
  // tiap anak berbeda. Targetnya dibaca dari baris masing-masing dan
  // digambar sebagai penanda di atas tiap batang (PenandaTarget), bukan
  // satu garis yang menyambung dari anak ke anak.
  const targetPerSiswa = Boolean(jenisQuran) && String(jenjang || '').toUpperCase() === 'PG';

  if (!baris.length) {
    return (
      <div className={gaya.blokUkuran}>
        <h3 className={gaya.judulUkuran}>{nama}</h3>
        <p className={gaya.kosong}>
          Belum ada data {nama} untuk bulan {bulan}.
        </p>
      </div>
    );
  }

  return (
    <div className={gaya.blokUkuran}>
      <h3 className={gaya.judulUkuran}>{nama}</h3>

      <div className={gaya.grafik}>
        <ResponsiveContainer
          key={ukuranGrafik.cetak ? 'cetak' : 'layar'}
          width={ukuranGrafik.width}
          height={ukuranGrafik.height}
        >
          <ComposedChart
            data={baris.map((r) => ({
              ...r,
              target: targetPerSiswa ? r[`target_${jenisQuran}`] ?? null : target,
            }))}
            margin={{ top: 8, right: 16, bottom: 8, left: -8 }}
          >
            <CartesianGrid stroke="var(--garis)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
              tickLine={false}
              axisLine={{ stroke: 'var(--garis)' }}
              interval={0}
              angle={-45}
              textAnchor="end"
              height={70}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
              tickLine={false}
              axisLine={false}
              allowDecimals={!jenisQuran}
            />
            <Tooltip
              contentStyle={kotakTooltip}
              formatter={(nilai, namaSeri) =>
                jenisQuran && nilai !== null && nilai !== undefined
                  ? [`${nilai} — ${namaPoin(jenisQuran, nilai, jenjang)}`, namaSeri]
                  : [nilai, namaSeri]
              }
            />
            <Legend
              content={
                <LegendaGrafik
                  bulatanTarget={Boolean(jenisQuran)}
                  tambahan={targetPerSiswa ? [LEGENDA_PENANDA_TARGET] : undefined}
                />
              }
            />
            {/* fill dipasang di Bar semata-mata agar kotak warna di legenda
                ikut berwarna: Recharts mengambil warna legenda dari fill
                milik Bar, bukan dari Cell, sehingga tanpa ini kotaknya
                digambar hitam dan tidak cocok dengan batang mana pun. Cell
                di bawahnya tetap menimpa warna per siswa. */}
            <Bar
              isAnimationActive={!ukuranGrafik.cetak}
              dataKey={kunci}
              name={nama}
              fill="var(--seri-2)"
              radius={[4, 4, 0, 0]}
              maxBarSize={38}
            >
              {baris.map((r, i) => (
                <Cell
                  key={i}
                  fill={r.anak ? 'var(--seri-2)' : 'var(--garis)'}
                  stroke={r.anak ? 'var(--seri-2)' : 'var(--tinta-samar)'}
                />
              ))}
            </Bar>
            {/* Ditaruh sesudah Bar supaya garisnya tergambar di atas batang,
                bukan tertimbun di belakangnya. */}
            {targetPerSiswa ? (
              <Line
                isAnimationActive={!ukuranGrafik.cetak}
                dataKey="target"
                name="Target"
                stroke="none"
                legendType="none"
                dot={<PenandaTarget />}
                activeDot={false}
              />
            ) : target !== null && (
              <Line
                isAnimationActive={!ukuranGrafik.cetak}
                dataKey="target"
                name="Target"
                stroke={WARNA.target}
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                activeDot={false}
                connectNulls
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <p className={gaya.narasi}>{narasiPosisi(baris, kunci, nama, namaAnak)}</p>
      {/* Keterangan hanya relevan untuk Tahfidz/Tahsin -- sumbu Y-nya poin,
          bukan nilai 0-100 yang sudah bisa dibaca apa adanya. */}
      {jenisQuran && <KeteranganQuran jenis={jenisQuran} />}
    </div>
  );
}


/* ================================================================
   Narasi otomatis
   ================================================================ */
function narasiAkademik(bulanan, target, mapel) {
  const terisi = bulanan.filter((b) => mapel.some((m) => b[m.kunci] !== null));
  if (!terisi.length) return 'Narasi akan muncul setelah nilai bulan pertama diinput.';

  const semua = terisi.flatMap((b) =>
    mapel.map((m) => b[m.kunci]).filter((v) => v !== null)
  );
  const rata = semua.reduce((a, b) => a + b, 0) / semua.length;
  const bulanTerakhir = terisi[terisi.length - 1].bulan;

  const penilaian =
    rata >= target
      ? 'Capaian ini sudah berada di atas target sekolah.'
      : `Capaian ini masih ${(target - rata).toFixed(1)} poin di bawah target sekolah.`;

  return `Berdasarkan data hingga bulan ${bulanTerakhir}, rata-rata nilai akademik adalah ${rata.toFixed(
    1
  )}. ${penilaian}`;
}

function narasiQuran(jenis, bulanan, jenjang) {
  const { kCapaian: kolom, kTarget: kolomTarget, kata: label } = infoPoin(jenis);
  const terisi = bulanan.filter((b) => b[kolom] != null);
  if (!terisi.length) return 'Narasi akan muncul setelah capaian pertama diinput.';

  const akhir = terisi[terisi.length - 1];
  const nama = namaPoin(jenis, akhir[kolom], jenjang);

  if (akhir[kolomTarget] == null) {
    return `Sampai bulan ${akhir.bulan}, ${label} telah mencapai ${nama} (poin ${akhir[kolom]}).`;
  }

  const selisih = akhir[kolom] - akhir[kolomTarget];
  const keterangan =
    selisih > 0
      ? `melampaui target sebanyak ${selisih} tingkat`
      : selisih === 0
        ? 'tepat sesuai target'
        : `masih ${Math.abs(selisih)} tingkat di bawah target`;

  return `Sampai bulan ${akhir.bulan}, ${label} telah mencapai ${nama} (poin ${akhir[kolom]}), ${keterangan}.`;
}

function narasiPosisi(baris, ukuran, namaUkuran, namaAnak) {
  if (!baris.length) return '';
  const nilai = baris.map((r) => r[ukuran]);
  const rata = nilai.reduce((a, b) => a + b, 0) / nilai.length;
  const anak = baris.find((r) => r.anak);
  if (!anak) return `Rata-rata kelas untuk ${namaUkuran} adalah ${rata.toFixed(1)}.`;

  const selisih = anak[ukuran] - rata;
  const posisi =
    selisih > 0
      ? `${selisih.toFixed(1)} poin di atas rata-rata kelas`
      : selisih < 0
        ? `${Math.abs(selisih).toFixed(1)} poin di bawah rata-rata kelas`
        : 'tepat di rata-rata kelas';

  return `${namaAnak} berada ${posisi} (${anak[ukuran]} berbanding ${rata.toFixed(
    1
  )}) untuk ${namaUkuran}.`;
}

/* ================================================================
   Bantu
   ================================================================ */
const kotakTooltip = {
  background: 'var(--kartu)',
  border: '1px solid var(--garis)',
  borderRadius: 8,
  fontSize: 12,
  color: 'var(--tinta)',
};

function tampil(nilai) {
  if (nilai === null || nilai === undefined) return <span className={gaya.kosong}>–</span>;
  return Number(nilai).toFixed(nilai % 1 === 0 ? 0 : 1);
}

/** Poin Qur'an beserta nama surah/materinya, atau "–" bila belum ada. */
function tampilPoin(poin, jenis, jenjang) {
  if (poin === null || poin === undefined) return <span className={gaya.kosong}>–</span>;
  return `${poin} · ${namaPoin(jenis, poin, jenjang)}`;
}

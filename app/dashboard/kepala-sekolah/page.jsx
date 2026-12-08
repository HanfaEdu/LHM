'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { flushSync } from 'react-dom';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { supabase } from '@/lib/supabase';
import { BULAN_AJARAN } from '@/quran_mapping';
import {
  muatDaftarKelas,
  muatKerangkaMateri,
  muatMateriKelas,
  muatMateriSiswa,
  muatNilaiKelas,
  muatProfil,
  muatDaftarSekolah,
  siswaDalamKelas,
  susunBulananSiswa,
} from '@/lib/data-dasbor';
import {
  AMBANG_KETUNTASAN,
  adaIsiBulan,
  angkaKunci,
  barisDinilai,
  bulanBawaan,
  bulat,
  formatWaktuSinkron,
  ketuntasanMapel,
  mapelSkor,
  mapelUntuk,
  narasiKelas,
  rataRata,
  rekapQuran,
  susunRingkasan,
  terakhirSinkron,
  trenKetuntasan,
} from '@/lib/statistik';
import { poinUntuk } from '@/lib/poin';
import { susunKerangka } from '@/lib/catatan-materi';
import { tampilKelas } from '@/lib/kelas';
import {
  BarisAngkaKunci,
  CatatanMateriSiswa,
  CatatanTerbaik,
  GrafikKelasAkademik,
  GrafikKelasQuran,
  GrafikTahunanAkademik,
  GrafikTahunanQuran,
  KartuTren,
  KerangkaMemuat,
  KeteranganQuran,
  LayarGalat,
  MateriPerluDiperkuat,
  MeterKetuntasan,
  PeringatanDini,
  RekapQuran,
  SelPersen,
  TabelBulananSiswa,
  TabelDistribusi,
  useMuatMalas,
  useUkuranGrafikDasbor,
  WARNA_MAPEL,
} from '../komponen';
import KepalaSekolahan from '@/app/komponen/KepalaSekolahan';
import TombolLhm from '@/app/komponen/TombolLhm';
import TombolCetak from '@/app/komponen/TombolCetak';
import TombolKeluar from '@/app/komponen/TombolKeluar';
import TombolPasang from '@/app/komponen/TombolPasang';
import LegendaGrafik from '@/app/komponen/LegendaGrafik';
import { KonteksCetak, usePersiapanCetak } from '@/app/komponen/cetak';
import { KonteksJenjang, useMapel } from '@/app/komponen/jenjang';
import { SEKOLAH_BAWAAN } from '@/lib/sekolah';
import gaya from '../dasbor.module.css';

/* Warna aksen kartu per ukuran poin -- lihat dasbor.module.css. */
const KELAS_KARTU = {
  peng_bindo: gaya.kartuPengBindo,
  peng_mtk: gaya.kartuPengMtk,
  tahfidz: gaya.kartuTahfidz,
  tahsin: gaya.kartuTahsin,
};

export default function DasborKepalaSekolah() {
  const router = useRouter();
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [profil, setProfil] = useState(null);
  /* Biro akademik (peran direktur_area) melihat SELURUH sekolah dalam
     satu Tim Manajemen, sementara kepala sekolah hanya melihat satu.
     Keduanya memakai halaman ini; yang membedakan hanya panjang daftar
     yang dikembalikan RLS. Pemilih sekolah baru muncul kalau isinya
     lebih dari satu, jadi tampilan kepala sekolah tidak berubah sama
     sekali. */
  const [daftarSekolah, setDaftarSekolah] = useState([]);
  const [sekolahId, setSekolahId] = useState('');
  const [daftarKelas, setDaftarKelas] = useState([]);
  const [tahunAjaran, setTahunAjaran] = useState('');
  const [bulan, setBulan] = useState('');
  const [dataKelas, setDataKelas] = useState({}); // kelasId -> perBulan
  const [fokus, setFokus] = useState(''); // kelasId yang sedang ditelusuri
  const [kelasSiswa, setKelasSiswa] = useState(''); // kelasId untuk telusur per siswa
  const [nisSiswa, setNisSiswa] = useState('');

  const { modeCetak, cetak } = usePersiapanCetak();

  /* Apa yang akan dicetak: laporan bulanan sekolah (bawaan, termasuk
     Ctrl+P) atau hanya bagian Telusur untuk siswa yang sedang dipilih.
     Kembali ke bawaan begitu cetak selesai. Efek ini hanya jalan saat
     modeCetak BERUBAH, jadi tidak membatalkan pilihan 'siswa' yang baru
     dipasang tepat sebelum cetak(). */
  const [sasaranCetak, setSasaranCetak] = useState('bulanan'); // 'bulanan' | 'siswa'
  useEffect(() => {
    if (!modeCetak) setSasaranCetak('bulanan');
  }, [modeCetak]);
  const cetakSiswa = () => {
    flushSync(() => setSasaranCetak('siswa'));
    cetak();
  };

  /* Tanggal cetak diisi setelah komponen terpasang, bukan saat render:
     new Date() di badan render menghasilkan nilai yang berbeda antara
     server dan peramban, dan React menolak hasil render yang tidak cocok. */
  const [tanggalCetak, setTanggalCetak] = useState('');
  useEffect(() => {
    setTanggalCetak(
      new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date())
    );
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          router.push('/login');
          return;
        }

        const p = await muatProfil(session.user.email);
        if (!p) {
          setGalat('Akun ini belum terdaftar. Hubungi admin untuk didaftarkan.');
          return;
        }
        setProfil(p);

        // Sekolah yang boleh dilihat. Diambil terpisah dan kegagalannya
        // diabaikan: pada database yang belum menjalankan migrasi
        // multi-sekolah, tabelnya memang belum ada.
        const sekolahBoleh = await muatDaftarSekolah();
        setDaftarSekolah(sekolahBoleh);
        if (sekolahBoleh.length) setSekolahId(String(sekolahBoleh[0].id));

        const semua = await muatDaftarKelas();
        if (!semua.length) {
          setGalat('Belum ada data kelas yang dapat diakses.');
          return;
        }
        setDaftarKelas(semua);
        setTahunAjaran(semua[0].tahun_ajaran);
      } catch (e) {
        setGalat(e.message || 'Gagal memuat data.');
      } finally {
        setMemuat(false);
      }
    })();
  }, [router]);

  /* Sekolah yang sedang dilihat. Untuk kepala sekolah selalu satu-satunya
     yang ada; untuk biro akademik, yang sedang dipilih di dropdown. */
  const sekolah = useMemo(
    () => daftarSekolah.find((x) => String(x.id) === String(sekolahId)) || null,
    [daftarSekolah, sekolahId]
  );
  const banyakSekolah = daftarSekolah.length > 1;

  /* Kelas disaring menurut sekolah yang sedang dilihat.
     
     Tanpa penyaringan ini, biro akademik akan melihat "A1" milik Kudus
     dan "A1" milik Pati berdampingan di tabel rekap tanpa bisa
     dibedakan sama sekali -- dan grafik ketuntasan antar kelas akan
     mencampur dua sekolah dalam satu sumbu. Menampilkan satu sekolah
     pada satu waktu membuat seluruh isi dasbor tetap berarti persis
     seperti yang dibaca kepala sekolah.
     
     Perbandingan memakai String(): sekolah_id dari database berupa
     angka, sedangkan nilai <select> selalu teks. */
  const kelasSekolahIni = useMemo(
    () => (banyakSekolah && sekolahId
      ? daftarKelas.filter((k) => String(k.sekolah_id) === String(sekolahId))
      : daftarKelas),
    [daftarKelas, sekolahId, banyakSekolah]
  );

  const kelasTahunIni = useMemo(
    () => kelasSekolahIni.filter((k) => k.tahun_ajaran === tahunAjaran),
    [kelasSekolahIni, tahunAjaran]
  );

  // Memuat seluruh kelas pada tahun ajaran terpilih.
  useEffect(() => {
    /* Dikosongkan lebih dulu: berganti sekolah (biro akademik) atau tahun
       ajaran tidak boleh sempat menampilkan nilai kelas sebelumnya di
       bawah judul sekolah yang baru selama data barunya dimuat. */
    setDataKelas({});
    if (!kelasTahunIni.length) return;
    let batal = false;

    (async () => {
      setMemuat(true);
      try {
        /* Seluruh kelas dimuat SERENTAK, bukan satu per satu: sebelumnya
           tiap kelas menunggu kelas di depannya selesai, sehingga waktu
           muat tumbuh lurus mengikuti jumlah kelas. */
        const hasil = Object.fromEntries(
          await Promise.all(
            kelasTahunIni.map(async (k) => [k.id, (await muatNilaiKelas(k.id)).perBulan])
          )
        );
        if (batal) return;
        setDataKelas(hasil);

        // Bulan terbaru yang sudah benar-benar dinilai di kelas mana pun.
        // Diukur dari isi barisnya: sinkronisasi membuat baris untuk kedua
        // belas bulan sekaligus, jadi menghitung baris saja akan selalu
        // mendarat di Juni sepanjang tahun ajaran.
        const adaData = BULAN_AJARAN.filter((b) =>
          Object.values(hasil).some((p) => adaIsiBulan(p[b]))
        );
        // Bukan adaData terakhir, melainkan bulan yang penilaiannya sudah
        // selesai -- lihat bulanBawaan() di lib/statistik.js.
        setBulan(bulanBawaan(adaData, tahunAjaran));
      } catch (e) {
        if (!batal) setGalat(e.message || 'Gagal memuat nilai kelas.');
      } finally {
        if (!batal) setMemuat(false);
      }
    })();

    return () => {
      batal = true;
    };
  }, [kelasTahunIni, tahunAjaran]);

  const tahunTersedia = useMemo(
    () => [...new Set(kelasSekolahIni.map((k) => k.tahun_ajaran))],
    [kelasSekolahIni]
  );

  /* Berganti sekolah membatalkan seluruh pilihan yang menunjuk kelas.
     
     fokus, kelasSiswa, dan nisSiswa berisi id milik sekolah sebelumnya;
     dibiarkan, penelusuran akan menampilkan kelas yang sudah tidak ada
     di daftar -- atau kosong tanpa penjelasan. Tahun ajaran juga ikut
     diperiksa: sekolah baru bisa saja belum punya tahun ajaran yang
     sedang dipilih. */
  useEffect(() => {
    setFokus('');
    setKelasSiswa('');
    setNisSiswa('');
  }, [sekolahId]);

  useEffect(() => {
    if (!tahunTersedia.length) return;
    if (!tahunTersedia.includes(tahunAjaran)) setTahunAjaran(tahunTersedia[0]);
  }, [tahunTersedia, tahunAjaran]);

  /* Kesegaran data: waktu sinkronisasi terbaru di antara seluruh baris
     yang SUDAH dimuat -- tanpa query baru. Kosong selama data belum
     termuat atau bila kolomnya belum terisi. */
  const sinkronTerakhir = useMemo(
    () => formatWaktuSinkron(
      terakhirSinkron(...Object.values(dataKelas).flatMap((p) => Object.values(p)))
    ),
    [dataKelas]
  );

  const bulanTersedia = useMemo(
    () => BULAN_AJARAN.filter((b) => Object.values(dataKelas).some((p) => adaIsiBulan(p[b]))),
    [dataKelas]
  );

  /* Dihitung di sini, TIDAK lewat useMapel(): halaman inilah yang
     memasang <KonteksJenjang.Provider>, dan komponen tidak bisa membaca
     konteks yang disediakannya sendiri. */
  const mapel = mapelUntuk(sekolah?.jenjang);
  /* PG: B. Indonesia & Matematika berbentuk poin -- ketuntasannya tetap
     masuk tabel dan grafik antar kelas (capaian >= target siswa), tetapi
     grafik nilai 0-100 dan sebaran nilai tidak berlaku. */
  const adaSkor = mapelSkor(mapel).length > 0;
  const poin = poinUntuk(sekolah?.jenjang);

  const ringkasan = useMemo(
    () => susunRingkasan(kelasTahunIni, dataKelas, bulan, mapel),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kelasTahunIni, dataKelas, bulan, sekolah?.jenjang]
  );

  /* Angka kunci bulan ini dan bulan sebelumnya. Bulan sebelumnya adalah
     bulan berdata tepat di depan bulan terpilih (bulanTersedia sudah
     berurutan menurut tahun ajaran) -- bukan bulan kalender, supaya
     bulan yang dilewati tanpa penilaian tidak membuat selisihnya hilang. */
  const kunciSekarang = useMemo(() => angkaKunci(ringkasan, mapel),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ringkasan]);
  const bulanSebelumnya = useMemo(() => {
    const i = bulanTersedia.indexOf(bulan);
    return i > 0 ? bulanTersedia[i - 1] : null;
  }, [bulanTersedia, bulan]);
  const kunciSebelumnya = useMemo(
    () => (bulanSebelumnya
      ? angkaKunci(susunRingkasan(kelasTahunIni, dataKelas, bulanSebelumnya, mapel), mapel)
      : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bulanSebelumnya, kelasTahunIni, dataKelas, sekolah?.jenjang]
  );

  // Tren ketuntasan seluruh siswa sekolah, per bulan berdata.
  const tren = useMemo(
    () => trenKetuntasan(
      kelasTahunIni.map((k) => ({
        perBulan: dataKelas[k.id],
        target: Number(k.target_akademik ?? 90),
      })),
      bulanTersedia,
      mapel
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kelasTahunIni, dataKelas, bulanTersedia, sekolah?.jenjang]
  );

  const grafikKelas = ringkasan
    .filter((r) => r.jumlah)
    /* Kolomnya dibangun dari daftar mapel, bukan ditulis satu per satu:
       di jenjang Playgroup IPA tidak dinilai, dan kolom yang selalu null
       akan tetap menyisakan batang kosong di grafik. */
    .map((r) => ({
      nama: tampilKelas(r.kelas.nama_kelas, sekolah?.jenjang),
      ...Object.fromEntries(
        mapel.map((m, i) => [m.label, r.perMapel[i]?.persen ?? null])
      ),
    }));

  const kelasFokus = ringkasan.find((r) => String(r.kelas.id) === String(fokus));

  // --- Telusur satu siswa: pilih kelas, lalu pilih nama ---
  const kelasSiswaObj = kelasTahunIni.find((k) => String(k.id) === String(kelasSiswa));
  const daftarSiswaKelasSiswa = useMemo(
    () => (kelasSiswa ? siswaDalamKelas(dataKelas[kelasSiswa] || {}) : []),
    [dataKelas, kelasSiswa]
  );
  const siswaTerpilih = daftarSiswaKelasSiswa.find((s) => s.nis === nisSiswa);
  const targetSiswa = Number(kelasSiswaObj?.target_akademik ?? 90);
  const bulananSiswa = useMemo(() => {
    if (!kelasSiswa || !nisSiswa) return null;
    return susunBulananSiswa(dataKelas[kelasSiswa] || {}, nisSiswa);
  }, [dataKelas, kelasSiswa, nisSiswa]);

  /* Catatan Materi dimuat MALAS dan hanya untuk jenjang bernilai 0-100:
     materi satu siswa ketika ia dibuka di Telusur, dan materi SATU kelas
     (yang sedang difokuskan) pada bulan terpilih untuk Perlu Pendampingan --
     bukan seluruh kelas sekolah. Gagal memuat = [] dan halaman tidak
     berubah (lib/data-dasbor.js). Dipanggil sebelum return dini di bawah. */
  const materiSiswa = useMuatMalas(
    adaSkor && kelasSiswa && nisSiswa ? `siswa|${kelasSiswa}|${nisSiswa}` : '',
    () => muatMateriSiswa(kelasSiswa, nisSiswa)
  );
  const idKelasFokus = kelasFokus?.kelas?.id;
  const materiKelas = useMuatMalas(
    adaSkor && idKelasFokus && bulan && kelasFokus.jumlah > 0 ? `kelas|${idKelasFokus}|${bulan}` : '',
    () => muatMateriKelas(idKelasFokus, bulan)
  );
  /* Kerangka penilaian kelas SISWA YANG DIBUKA (F6-1). Bila kelas itu sama
     dengan kelas fokus, diturunkan dari materiKelas tanpa permintaan baru;
     bila berbeda, dimuat malas (lima kolom, tanpa nis/nilai/status). */
  // String(): kelasSiswa datang dari <select> (teks), idKelasFokus dari basis data (angka).
  const sekelasFokus = !!kelasSiswa && !!idKelasFokus && String(kelasSiswa) === String(idKelasFokus);
  const kerangkaLain = useMuatMalas(
    adaSkor && kelasSiswa && nisSiswa && bulan && !sekelasFokus
      ? `kerangka|${kelasSiswa}|${bulan}`
      : '',
    () => muatKerangkaMateri(kelasSiswa, bulan)
  );
  const kerangkaMateri = useMemo(
    () => susunKerangka(sekelasFokus ? materiKelas : kerangkaLain),
    [sekelasFokus, materiKelas, kerangkaLain]
  );

  if (galat) return <LayarGalat pesan={galat} />;

  if (memuat && !ringkasan.length) {
    return <KerangkaMemuat label="Memuat data seluruh kelas…" />;
  }

  /* Isi halaman belum siap: kelasnya sudah dikenal, tetapi nilainya
     sedang dimuat (pertama kali, atau setelah berganti sekolah/tahun --
     dataKelas dikosongkan lebih dulu agar nilai sekolah sebelumnya tidak
     tampil di bawah judul sekolah yang baru). Selama itu kartu diganti
     kerangka, bukan tabel dan grafik kosong yang berkedip. */
  const isiBelumSiap = memuat && Object.keys(dataKelas).length === 0;

  return (
    <KonteksCetak.Provider value={modeCetak}>
    <KonteksJenjang.Provider value={sekolah?.jenjang}>
    <div className={gaya.halaman} data-cetak={sasaranCetak}>
      <div className={gaya.wadah} aria-busy={memuat}>
        <KepalaSekolahan
          namaSekolah={sekolah?.nama}
          /* Biro akademik membawahi beberapa sekolah, jadi judulnya
             menyebut sekolah yang sedang dilihat -- kalau tidak, empat
             sekolah akan tampil dengan judul yang sama persis dan
             lembar cetaknya tidak bisa dibedakan lagi setelah tercetak.
             Kepala sekolah tetap membaca judul yang sama seperti dulu. */
          judul={
            banyakSekolah
              ? `${sekolah?.nama ?? 'Sekolah'} · ${bulan || 'belum ada data'}`
              : `Dasbor Sekolah · ${bulan || 'belum ada data'}`
          }
          keterangan={
            (banyakSekolah
              ? `${profil?.nama ?? ''} · Biro Akademik${
                  sekolah?.area ? ` ${sekolah.area}` : ''
                } · ${daftarSekolah.length} sekolah · ${kelasTahunIni.length} kelas`
              : `${profil?.nama ?? ''} · ${kelasTahunIni.length} kelas`) +
            (sinkronTerakhir ? ` · Data terakhir disinkron: ${sinkronTerakhir}` : '')
          }
          aksi={
            <>
              {/* Kepala sekolah ikut membuka aplikasi input LHM: saat
                  meninjau angka satu kelas dan menemukan yang janggal,
                  yang dituju berikutnya adalah lembar isian kelas itu.
                  Alamatnya sama untuk seluruh sekolah ini, dibaca dari
                  data sekolah -- bukan dipatok di dalam kode. */}
              <TombolLhm alamat={sekolah?.link_lhm} />
              <div className={gaya.aksiKecil}>
                <Link href="/dashboard/kepala-sekolah/tautan" className={gaya.tombolAksi}>
                  Tautan Orang Tua
                </Link>
                <Link href="/dashboard/kepala-sekolah/log-wa" className={gaya.tombolAksi}>
                  Log WA
                </Link>
                <Link href="/dashboard/kepala-sekolah/log-akses" className={gaya.tombolAksi}>
                  Akses Rapor
                </Link>
                <TombolCetak onClick={cetak} />
                <TombolKeluar />
              </div>
            </>
          }
        />
        {/* Baris penyaring: di LUAR kartu kepala, tepat di bawahnya, dan
            lengket di puncak layar saat digulir (6.5). Harus saudara kartu
            kepala di dalam .wadah -- di dalam kartu kepala, tingginya hanya
            sebaris dan position: sticky tidak punya ruang untuk menempel. */}
        <div className={gaya.barisPenyaring}>
            <div className={gaya.penyaring}>
            {/* Pemilih sekolah HANYA muncul kalau memang ada lebih dari
                satu yang boleh dilihat. Bagi kepala sekolah, baris
                kontrolnya tidak berubah sedikit pun. */}
            {banyakSekolah && (
              <label>
                Sekolah
                <select
                  value={sekolahId}
                  onChange={(e) => setSekolahId(e.target.value)}
                >
                  {daftarSekolah.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.nama}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {/* Selalu ditampilkan, bukan hanya saat sudah ada lebih dari satu
                tahun -- sama seperti dasbor orang tua. Begitu tahun kedua
                berjalan, kolom ini otomatis berubah dari teks menjadi menu
                pilihan tanpa perlu disentuh lagi. */}
            <label>
              Tahun Ajaran
              {tahunTersedia.length > 1 ? (
                <select
                  value={tahunAjaran}
                  onChange={(e) => {
                    setTahunAjaran(e.target.value);
                    setFokus('');
                    setKelasSiswa('');
                    setNisSiswa('');
                  }}
                >
                  {tahunTersedia.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              ) : (
                <span className={gaya.nilaiStatis}>{tahunAjaran}</span>
              )}
            </label>
            <label>
              Bulan
              <select
                value={bulan}
                onChange={(e) => setBulan(e.target.value)}
                disabled={!bulanTersedia.length}
              >
                {bulanTersedia.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            </div>
        </div>

        {/* Judul dokumen, hanya di atas kertas. Lembar yang sampai ke
            direktur area harus menyebut sendiri sekolah, bulan, dan tahun
            ajarannya -- pengirimnya tidak ada di sebelahnya untuk
            menjelaskan. */}
        <div className={gaya.judulCetak} aria-hidden="true">
          <span className={gaya.judulCetakUtama}>
            <span className={gaya.judulCetakBulanan}>
              Laporan Bulanan Sekolah · {bulan || '–'}
            </span>
            <span className={gaya.judulCetakSiswa}>
              Laporan Capaian Siswa · {siswaTerpilih?.nama_lengkap || '–'} · Kelas{' '}
              {tampilKelas(kelasSiswaObj?.nama_kelas ?? '', sekolah?.jenjang)} · T.A. {tahunAjaran}
            </span>
          </span>
          <span className={gaya.judulCetakSisi}>
            {tanggalCetak ? `Dicetak ${tanggalCetak}` : ''}
          </span>
        </div>

        <TombolPasang />

        {isiBelumSiap ? (
          <KerangkaMemuat tanpaKepala label="Memuat nilai kelas…" />
        ) : (
        <>
        {/* Angka kunci sekolah di puncak, dengan selisih terhadap bulan
            sebelumnya. Hanya bila bulan ini punya nilai. */}
        {kunciSekarang.dinilai > 0 && (
          <BarisAngkaKunci
            sekarang={kunciSekarang}
            sebelumnya={kunciSebelumnya}
            bulanSebelumnya={bulanSebelumnya}
            namaKelas={(n) => tampilKelas(n, sekolah?.jenjang)}
          />
        )}

        <section className={`${gaya.kartu} ${gaya.kartuRingkas}`}>
          <h2 className={gaya.judulKartu}>Ketuntasan Antar Kelas</h2>
          <p className={gaya.ketKartu}>
            Persentase siswa yang mencapai target pada bulan {bulan}. Garis
            putus-putus adalah ambang ketuntasan {AMBANG_KETUNTASAN}% — di bawah
            itu perlu perhatian khusus.
          </p>

          {grafikKelas.length ? (
            <GrafikKetuntasanKelas data={grafikKelas} />
          ) : (
            <p className={gaya.kosong}>Belum ada nilai untuk bulan ini.</p>
          )}
        </section>

        <section className={`${gaya.kartu} ${gaya.kartuRingkas}`}>
          <h2 className={gaya.judulKartu}>Rekap Seluruh Kelas</h2>
          <p className={gaya.ketKartu}>
            Klik nama kelas untuk menelusuri rinciannya.
          </p>
          <div className={`${gaya.gulir} ${gaya.gulirTinggi}`}>
            <table className={gaya.tabel}>
              <thead>
                <tr>
                  <th className={gaya.kiri}>Kelas</th>
                  <th className={gaya.kiri}>Wali Kelas</th>
                  <th>Siswa</th>
                  {mapel.map((m) => (
                    <th key={m.kunci}>{m.pendek}</th>
                  ))}
                  <th>Tuntas Tahfidz</th>
                  <th>Tuntas Tahsin</th>
                </tr>
              </thead>
              <tbody>
                {ringkasan.map((r) => (
                  <tr
                    key={r.kelas.id}
                    className={String(fokus) === String(r.kelas.id) ? gaya.barisFokus : undefined}
                  >
                    <td className={gaya.kiri}>
                      {/* .tombolKelas menandai tombol yang ISINYA data:
                          di atas kertas rupa tombolnya dilucuti tetapi
                          nama kelasnya tetap tercetak, tidak ikut hilang
                          bersama tombol-tombol perintah lain. */}
                      <button
                        type="button"
                        className={`${gaya.tombolKecil} ${gaya.tombolKelas} ${
                          String(fokus) === String(r.kelas.id) ? gaya.tombolKecilAktif : ''
                        }`}
                        onClick={() =>
                          setFokus(String(fokus) === String(r.kelas.id) ? '' : String(r.kelas.id))
                        }
                      >
                        {tampilKelas(r.kelas.nama_kelas, sekolah?.jenjang)}
                      </button>
                    </td>
                    <td className={gaya.kiri}>{r.kelas.wali_kelas || '–'}</td>
                    <td>
                      {!r.jumlah ? (
                        <span className={gaya.kosong}>–</span>
                      ) : r.terdaftar === r.jumlah ? (
                        r.jumlah
                      ) : (
                        <span title={`${r.jumlah} sudah dinilai dari ${r.terdaftar} terdaftar`}>
                          {r.jumlah} / {r.terdaftar}
                        </span>
                      )}
                    </td>
                    {r.perMapel.map((k, i) => (
                      <td key={i}>
                        <SelPersen persen={k ? k.persen : null} />
                      </td>
                    ))}
                    <td>
                      <SelPersen persen={r.tahfidz.persenTuntas} />
                    </td>
                    <td>
                      <SelPersen persen={r.tahsin.persenTuntas} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Tren seluruh siswa sekolah sepanjang tahun; hanya bila ada
            dua bulan berdata atau lebih. */}
        <KartuTren data={tren} />

        {/* Pemilih kelas berada di LUAR blok bersyarat di bawahnya. Kalau
            ditaruh di dalam, dropdown-nya baru muncul setelah sebuah kelas
            sudah terpilih -- artinya tidak pernah bisa dipakai untuk memilih
            kelas yang pertama. */}
        <section className={`${gaya.kartu} ${gaya.kartuAkademik}`}>
          {/* .kepalaAlat, bukan .penyaring: .penyaring hilang seluruhnya
              saat mencetak, dan bersamanya ikut hilang judul yang
              menyebutkan KELAS MANA yang sedang dirinci -- padahal
              itulah kepala bagian utama laporan ini. */}
          <div className={gaya.kepalaAlat}>
            <div>
              <h2 className={gaya.judulKartu}>
                Rincian Per Kelas
                {kelasFokus
                  ? ` · Kelas ${tampilKelas(kelasFokus.kelas.nama_kelas, sekolah?.jenjang)} · ${bulan}`
                  : ''}
              </h2>
              <p className={gaya.ketKartu} style={{ margin: 0 }}>
                {kelasFokus
                  ? `${kelasFokus.kelas.wali_kelas || '–'} · ${kelasFokus.jumlah} siswa${
                      adaSkor ? ` · target ${kelasFokus.target}` : ''
                    }`
                  : adaSkor
                    ? 'Pilih satu kelas untuk melihat grafik tiga mapel, sebaran nilai, Tahfidz, dan Tahsin kelas itu.'
                    : 'Pilih satu kelas untuk melihat ketuntasan dan grafik capaian tiap aspek kelas itu.'}
              </p>
            </div>
            <label>
              Pilih Kelas
              <select value={fokus} onChange={(e) => setFokus(e.target.value)}>
                <option value="">— pilih kelas —</option>
                {ringkasan.map((r) => (
                  <option key={r.kelas.id} value={r.kelas.id}>
                    {tampilKelas(r.kelas.nama_kelas, sekolah?.jenjang)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {kelasFokus && kelasFokus.jumlah > 0 && (
            <>
              <div className={gaya.barisMeter}>
                {mapel.map((m, i) => (
                  <MeterKetuntasan
                    key={m.kunci}
                    label={m.label}
                    hasil={kelasFokus.perMapel[i]}
                  />
                ))}
              </div>
              <p className={gaya.narasi}>
                {narasiKelas(kelasFokus.baris, kelasFokus.target, bulan, mapel)}
              </p>
              {adaSkor && (
                <>
                  <GrafikKelasAkademik baris={kelasFokus.baris} target={kelasFokus.target} />
                  <CatatanTerbaik baris={kelasFokus.baris} />
                </>
              )}
            </>
          )}

          {kelasFokus && kelasFokus.jumlah === 0 && (
            <p className={gaya.kosong}>
              Kelas {tampilKelas(kelasFokus.kelas.nama_kelas, sekolah?.jenjang)} belum punya nilai untuk bulan {bulan}.
            </p>
          )}
        </section>

        {kelasFokus && kelasFokus.jumlah > 0 && (
          <>

            {adaSkor && (
              <section className={`${gaya.kartu} ${gaya.kartuAkademik}`}>
                <h2 className={gaya.judulKartu}>Sebaran Nilai</h2>
                <TabelDistribusi baris={kelasFokus.baris} />
              </section>
            )}

            <div className={`${gaya.tumpuk2} ${gaya.tumpuk2Luar}`}>
              {poin.map((p) => (
                <section key={p.jenis} className={`${gaya.kartu} ${KELAS_KARTU[p.jenis]}`}>
                  <h2 className={gaya.judulKartu}>{p.label}</h2>
                  <GrafikKelasQuran jenis={p.jenis} baris={kelasFokus.baris} />
                  <RekapQuran jenis={p.jenis} baris={kelasFokus.baris} />
                  <KeteranganQuran jenis={p.jenis} />
                </section>
              ))}
            </div>

            <section className={`${gaya.kartu} ${gaya.kartuTindak}`}>
              <h2 className={gaya.judulKartu}>Perlu Pendampingan</h2>
              <PeringatanDini
                baris={kelasFokus.baris}
                target={kelasFokus.target}
                materi={materiKelas}
                bulan={bulan}
              />
            </section>

            {/* Fase 5: materi yang paling banyak belum sangat baik sekelas.
                Memakai materiKelas yang sama (tanpa permintaan baru); tidak
                merender apa pun bila kosong, gagal, atau belum memenuhi syarat. */}
            <MateriPerluDiperkuat materi={materiKelas} bulan={bulan} target={kelasFokus.target} />
          </>
        )}

        {/* Menelusuri satu siswa tertentu, bukan seluruh kelas sekaligus --
            dua pilihan (kelas, lalu nama) supaya daftar nama tidak perlu
            memuat seluruh 113 siswa sekaligus. Kosong secara bawaan, sama
            seperti drill-down kelas di atas. */}
        <section className={`${gaya.kartu} ${gaya.kartuAlat} ${gaya.bagianTelusur}`}>
          <h2 className={gaya.judulKartu}>Telusur Satu Siswa</h2>
          <p className={gaya.ketKartu}>
            Pilih kelas, lalu nama siswa, untuk melihat capaiannya sepanjang
            tahun ajaran {tahunAjaran} — tampilan yang sama seperti yang
            dilihat orang tua siswa tersebut.
          </p>

          <div className={gaya.penyaring}>
            <label>
              Kelas
              <select
                value={kelasSiswa}
                onChange={(e) => {
                  setKelasSiswa(e.target.value);
                  setNisSiswa('');
                }}
              >
                <option value="">— pilih kelas —</option>
                {kelasTahunIni.map((k) => (
                  <option key={k.id} value={k.id}>
                    {tampilKelas(k.nama_kelas, sekolah?.jenjang)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nama Siswa
              <select
                value={nisSiswa}
                onChange={(e) => setNisSiswa(e.target.value)}
                disabled={!daftarSiswaKelasSiswa.length}
              >
                <option value="">— pilih siswa —</option>
                {daftarSiswaKelasSiswa.map((s) => (
                  <option key={s.nis} value={s.nis}>
                    {s.nama_panggilan}
                  </option>
                ))}
              </select>
            </label>
            {/* Satu-satunya jalan mencetak capaian satu siswa: bagian ini
                tidak ikut laporan bulanan. Baru muncul setelah siswanya
                dipilih. */}
            {bulananSiswa && (
              <TombolCetak onClick={cetakSiswa} label="Cetak Laporan Siswa" />
            )}
          </div>

          {bulananSiswa && (
            <>
              <h3 className={gaya.subJudulKartu} style={{ marginTop: '1.25rem' }}>
                Capaian Akademik · {siswaTerpilih?.nama_lengkap}
              </h3>
              {adaSkor && <GrafikTahunanAkademik bulanan={bulananSiswa} target={targetSiswa} />}
              {adaSkor && (
                <CatatanMateriSiswa
                  materi={materiSiswa}
                  bulanan={bulananSiswa}
                  bulan={bulan}
                  target={targetSiswa}
                  kerangka={kerangkaMateri}
                />
              )}

              <div className={gaya.tumpuk2} style={{ marginTop: '0.5rem' }}>
                {poin.map((p) => (
                  <div key={p.jenis}>
                    <h3 className={gaya.subJudulKartu}>{p.label}</h3>
                    <GrafikTahunanQuran jenis={p.jenis} bulanan={bulananSiswa} />
                    <KeteranganQuran jenis={p.jenis} />
                  </div>
                ))}
              </div>

              {/* Angka pastinya di bawah grafik yang memperlihatkan
                  bentuknya. Susunannya sama persis dengan yang dibaca
                  orang tua, supaya tidak ada dua versi rekap yang sama
                  untuk siswa yang sama. */}
              <h3 className={gaya.subJudulKartu} style={{ marginTop: '1.25rem' }}>
                Rincian Bulanan
              </h3>
              <TabelBulananSiswa bulanan={bulananSiswa} target={targetSiswa} />
            </>
          )}
        </section>
        </>
        )}

        {/* Kaki berulang di tiap halaman cetakan: laporan sekolah
            berjumlah beberapa lembar, dan halaman kedua dan seterusnya
            tidak boleh sampai berisi grafik tanpa keterangan milik
            sekolah dan bulan mana. */}
        <footer className={gaya.kakiCetak} aria-hidden="true">
          <span>
            <span className={gaya.kakiBulanan}>
              Laporan Bulanan · {bulan || '–'}
              {tahunAjaran ? ` · T.A. ${tahunAjaran}` : ''}
            </span>
            <span className={gaya.kakiSiswa}>
              {siswaTerpilih?.nama_lengkap || '–'} ·{' '}
              Kelas {tampilKelas(kelasSiswaObj?.nama_kelas ?? '', sekolah?.jenjang)}
              {tahunAjaran ? ` · T.A. ${tahunAjaran}` : ''}
            </span>
          </span>
          <span>
            {sekolah?.nama || SEKOLAH_BAWAAN}
            {sinkronTerakhir ? ` · data disinkron ${sinkronTerakhir}` : ''}
            {tanggalCetak ? ` · dicetak ${tanggalCetak}` : ''}
          </span>
        </footer>
      </div>
    </div>
    </KonteksJenjang.Provider>
    </KonteksCetak.Provider>
  );
}


/* ================================================================
   Ketuntasan antar kelas
   ================================================================
   Berdiri sebagai komponen tersendiri, bukan ditulis sebaris di dalam
   halaman, karena satu alasan yang tidak kelihatan dari bentuknya:
   useUkuranGrafik() membaca KonteksCetak, sementara <Provider>-nya
   dipasang oleh komponen halaman itu sendiri. Sebuah komponen tidak
   bisa membaca konteks yang disediakannya sendiri -- ia hanya akan
   menerima nilai bawaannya. Ditulis sebaris, grafik ini akan selalu
   mengira dirinya sedang di layar dan tercetak selebar HP di tengah
   kertas A4, tanpa satu pun galat yang memberi tahu.
   ================================================================ */
function GrafikKetuntasanKelas({ data }) {
  const ukuran = useUkuranGrafikDasbor();
  // Komponen ini anak dari <KonteksJenjang.Provider>, jadi boleh membaca
  // konteksnya lewat hook -- berbeda dari komponen halaman di atas.
  const mapel = useMapel();

  return (
    <div className={gaya.grafik}>
      <ResponsiveContainer
        key={ukuran.cetak ? 'cetak' : 'layar'}
        width={ukuran.width}
        height={ukuran.height}
      >
        {/* barGap kecil + barSize tetap (bukan maxBarSize) di tiap Bar:
            batang mapel satu kelas dirapatkan berdampingan di tengah
            kategorinya. Dengan maxBarSize, recharts memberi tiap mapel
            jatah sepertiga/separuh lebar kategori lalu menaruh batang di
            tengah jatahnya -- pada sekolah PG yang kelasnya sedikit,
            dua batang satu kelas terpisah ratusan piksel. Kalau ruangnya
            tidak cukup (banyak kelas di layar HP), recharts sendiri
            mengecilkan batang supaya tetap muat tanpa bertumpuk. */}
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 16, bottom: 8, left: -8 }}
          barGap={4}
        >
          <CartesianGrid stroke="var(--garis)" vertical={false} />
          <XAxis
            dataKey="nama"
            // Nama kelas adalah label utama grafik ini: warna tinta penuh
            // dan sedikit lebih tebal, bukan abu-abu seperti angka sumbu.
            tick={{ fontSize: 13, fontWeight: 600, fill: 'var(--tinta)' }}
            tickLine={false}
            axisLine={{ stroke: 'var(--garis)' }}
          />
          <YAxis
            domain={[0, 100]}
            unit="%"
            tick={{ fontSize: 11, fill: 'var(--tinta-lembut)' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{
              background: 'var(--kartu)',
              border: '1px solid var(--garis)',
              borderRadius: 8,
              fontSize: 12,
              color: 'var(--tinta)',
            }}
            formatter={(v, n) => [v === null ? 'belum dinilai' : `${bulat(v, 1)}%`, n]}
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
          {/* ReferenceLine, bukan seri Line.

              Ambang ketuntasan satu angka tetap, sama untuk semua kelas --
              ia garis batas, bukan data per kelas. Sebagai seri, garisnya
              hanya membentang dari titik tengah kelompok batang pertama ke
              titik tengah kelompok terakhir, sehingga menggantung tidak
              sampai ke kedua tepi bidang gambar. Di grafik ini selisihnya
              paling mencolok karena kategorinya sedikit (tujuh kelas):
              hampir separuh lebar satu kelompok batang di masing-masing
              ujung dibiarkan kosong.

              ReferenceLine tidak pernah muncul di legenda karena ia bukan
              seri, jadi keterangannya disisipkan sendiri lewat
              tambahanDepan di atas -- di posisi yang sama seperti dulu. */}
          {mapel.map((m) => (
            <Bar
              key={m.kunci}
              isAnimationActive={!ukuran.cetak}
              dataKey={m.label}
              fill={WARNA_MAPEL[m.kunci]}
              radius={[4, 4, 0, 0]}
              barSize={28}
            />
          ))}
          {/* Digambar SETELAH batang: garis dan labelnya harus berada di atas
              batang yang menjulang melewati target, bukan tertimbun di bawahnya. */}
          <ReferenceLine
            y={AMBANG_KETUNTASAN}
            stroke="var(--target)"
            strokeWidth={2}
            strokeDasharray="6 4"
            // Label di lajur sumbu sebelah KIRI garis, bukan di dalam bidang
            // gambar: di dalam, batang yang menjulang melewati ambang selalu
            // menimpanya (di kelas mana pun letaknya). Di lajur sumbu tidak
            // ada batang. Angkanya saja; kata "Ambang" sudah ada di legenda.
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

'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { flushSync } from 'react-dom';
import { supabase } from '@/lib/supabase';
import {
  bulanTerisi,
  muatDaftarKelas,
  muatMateriKelas,
  muatMateriSiswa,
  muatNilaiKelas,
  muatProfil,
  muatSekolah,
  siswaDalamKelas,
  susunBulananSiswa,
} from '@/lib/data-dasbor';
import {
  barisDinilai,
  bulanBawaan,
  formatWaktuSinkron,
  ketuntasanMapel,
  mapelSkor,
  mapelUntuk,
  narasiKelas,
  terakhirSinkron,
  trenKetuntasan,
} from '@/lib/statistik';
import { poinUntuk } from '@/lib/poin';
import { susunKerangka } from '@/lib/catatan-materi';
import { tampilKelas } from '@/lib/kelas';
import {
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
  TabelBulananSiswa,
  TabelDistribusi,
  useMuatMalas,
} from '../komponen';
import KepalaSekolahan from '@/app/komponen/KepalaSekolahan';
import TombolLhm from '@/app/komponen/TombolLhm';
import TombolCetak from '@/app/komponen/TombolCetak';
import TombolKeluar from '@/app/komponen/TombolKeluar';
import TombolPasang from '@/app/komponen/TombolPasang';
import { KonteksCetak, usePersiapanCetak } from '@/app/komponen/cetak';
import { KonteksJenjang } from '@/app/komponen/jenjang';
import { SEKOLAH_BAWAAN } from '@/lib/sekolah';
import gaya from '../dasbor.module.css';

/* Warna aksen kartu per ukuran poin -- lihat dasbor.module.css. */
const KELAS_KARTU = {
  peng_bindo: gaya.kartuPengBindo,
  peng_mtk: gaya.kartuPengMtk,
  tahfidz: gaya.kartuTahfidz,
  tahsin: gaya.kartuTahsin,
};

export default function DasborWaliKelas() {
  const router = useRouter();
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [profil, setProfil] = useState(null);
  const [sekolah, setSekolah] = useState(null);
  const [daftarKelas, setDaftarKelas] = useState([]);
  const [kelasId, setKelasId] = useState('');
  const [perBulan, setPerBulan] = useState({});
  const [bulan, setBulan] = useState('');
  const [nisSiswa, setNisSiswa] = useState('');

  const { modeCetak, cetak } = usePersiapanCetak();

  /* Apa yang akan dicetak: laporan bulanan kelas (bawaan, termasuk Ctrl+P)
     atau hanya bagian Telusur untuk siswa yang sedang dipilih. Kembali ke
     bawaan begitu cetak selesai, supaya Ctrl+P berikutnya mencetak laporan
     bulanan -- bukan lembar siswa yang tertinggal dari cetakan sebelumnya.
     Efek ini hanya jalan saat modeCetak BERUBAH, jadi tidak membatalkan
     pilihan 'siswa' yang baru dipasang tepat sebelum cetak(). */
  const [sasaranCetak, setSasaranCetak] = useState('bulanan'); // 'bulanan' | 'siswa'
  useEffect(() => {
    if (!modeCetak) setSasaranCetak('bulanan');
  }, [modeCetak]);
  const cetakSiswa = () => {
    flushSync(() => setSasaranCetak('siswa'));
    cetak();
  };

  /* Tanggal cetak diisi setelah komponen terpasang, bukan saat render.
     new Date() di badan render menghasilkan nilai yang berbeda antara
     server dan peramban, dan React menolak hasil render yang tidak
     cocok itu. */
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
          setGalat(
            'Akun ini belum terdaftar sebagai wali kelas. Hubungi admin untuk didaftarkan di sheet users_access.'
          );
          return;
        }
        setProfil(p);

        // Nama sekolah untuk kepala halaman. Diambil terpisah dan
        // kegagalannya diabaikan: pada database yang belum menjalankan
        // migrasi multi-sekolah, tabelnya memang belum ada.
        setSekolah(await muatSekolah());

        const semua = await muatDaftarKelas();
        // Kepala sekolah yang membuka halaman ini tetap melihat seluruh
        // kelas; RLS-lah yang menentukan, bukan halaman ini.
        setDaftarKelas(semua);
        if (semua.length) setKelasId(String(semua[0].id));
        else setGalat('Belum ada data kelas yang dapat diakses akun ini.');
      } catch (e) {
        setGalat(e.message || 'Gagal memuat data.');
      } finally {
        setMemuat(false);
      }
    })();
  }, [router]);

  useEffect(() => {
    if (!kelasId) return;
    let batal = false;

    (async () => {
      setMemuat(true);
      try {
        const { perBulan: hasil } = await muatNilaiKelas(kelasId);
        if (batal) return;
        setPerBulan(hasil);
        setNisSiswa(''); // pilihan siswa milik kelas lama, tidak berlaku lagi
        // Bukan bulan terakhir yang ada datanya, melainkan bulan yang
        // penilaiannya sudah selesai -- lihat bulanBawaan() di
        // lib/statistik.js untuk alasannya.
        const tahunKelasIni = daftarKelas.find(
          (k) => String(k.id) === String(kelasId)
        )?.tahun_ajaran;
        setBulan(bulanBawaan(bulanTerisi(hasil), tahunKelasIni));
      } catch (e) {
        if (!batal) setGalat(e.message || 'Gagal memuat nilai kelas.');
      } finally {
        if (!batal) setMemuat(false);
      }
    })();

    return () => {
      batal = true;
    };
    // daftarKelas sengaja tidak masuk daftar kebergantungan: isinya hanya
    // dibaca untuk mencari tahun ajaran kelas yang baru dipilih, dan
    // memuat ulang nilai setiap kali daftar kelas berubah rujukannya akan
    // memicu pengambilan data yang sama berulang kali.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kelasId]);

  const kelas = daftarKelas.find((k) => String(k.id) === String(kelasId));
  const daftarBulan = useMemo(() => bulanTerisi(perBulan), [perBulan]);
  /* Kesegaran data: waktu sinkronisasi terbaru di antara baris kelas yang
     SUDAH dimuat (seluruh bulan) -- tanpa query baru. */
  const sinkronTerakhir = useMemo(
    () => formatWaktuSinkron(terakhirSinkron(...Object.values(perBulan))),
    [perBulan]
  );
  const terdaftar = perBulan[bulan] || [];
  // Hanya siswa yang sudah dinilai yang dihitung; baris kosong hasil
  // sinkronisasi bukan "jumlah siswa yang dinilai".
  const baris = barisDinilai(terdaftar);
  const target = Number(kelas?.target_akademik ?? 90);

  /* Dihitung di sini, TIDAK lewat useMapel(): halaman inilah yang
     memasang <KonteksJenjang.Provider> di bawah, dan komponen tidak bisa
     membaca konteks yang disediakannya sendiri -- ia hanya akan menerima
     nilai bawaannya. */
  const mapel = mapelUntuk(sekolah?.jenjang);
  // Hanya tampilan: PG "PLAYGROUP" -> "Playgroup" (lib/kelas.js).
  const namaKelas = tampilKelas(kelas?.nama_kelas ?? '', sekolah?.jenjang);
  /* Di PG B. Indonesia & Matematika berbentuk poin dengan target per
     siswa, jadi grafik nilai 0-100, sebaran nilai, dan "target 90" tidak
     berlaku di sana -- keduanya tampil sebagai kartu poin di bawah,
     bersama Tahfidz dan Tahsin. */
  const adaSkor = mapelSkor(mapel).length > 0;

  // Tren ketuntasan kelas ini per bulan berdata (grafik garis).
  const tren = useMemo(
    () => trenKetuntasan([{ perBulan, target }], daftarBulan, mapel),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [perBulan, target, daftarBulan, sekolah?.jenjang]
  );
  const poin = poinUntuk(sekolah?.jenjang);

  // Telusur satu siswa sepanjang tahun ajaran. Wali kelas hanya memegang
  // satu kelas, jadi cukup satu pilihan (nama) -- tidak perlu memilih kelas
  // lebih dulu seperti di dasbor kepala sekolah.
  const daftarSiswa = useMemo(() => siswaDalamKelas(perBulan), [perBulan]);
  const siswaTerpilih = daftarSiswa.find((s) => s.nis === nisSiswa);
  const bulananSiswa = useMemo(
    () => (nisSiswa ? susunBulananSiswa(perBulan, nisSiswa) : null),
    [perBulan, nisSiswa]
  );

  /* Catatan Materi dimuat MALAS dan hanya untuk jenjang bernilai 0-100
     (PG tidak memuat apa pun): materi satu siswa ketika ia dibuka di
     Telusur, dan materi satu kelas pada bulan yang sedang dibuka untuk
     daftar Perlu Pendampingan. Gagal memuat = [] dan halaman tidak berubah
     (lib/data-dasbor.js). Dipanggil sebelum return dini di bawah. */
  const materiSiswa = useMuatMalas(
    adaSkor && kelasId && nisSiswa ? `siswa|${kelasId}|${nisSiswa}` : '',
    () => muatMateriSiswa(kelasId, nisSiswa)
  );
  const materiKelas = useMuatMalas(
    adaSkor && kelasId && bulan && baris.length ? `kelas|${kelasId}|${bulan}` : '',
    () => muatMateriKelas(kelasId, bulan)
  );
  /* Kerangka penilaian kelas (F6-1): diturunkan dari materiKelas yang SUDAH
     ada -- tanpa permintaan baru -- supaya label satu penilaian sama di kartu
     siswa mana pun dan di kartu sekelas. */
  const kerangkaMateri = useMemo(() => susunKerangka(materiKelas), [materiKelas]);

  if (galat) return <LayarGalat pesan={galat} />;

  if (memuat && !kelas) return <KerangkaMemuat />;

  /* Nilai kelas sedang dimuat. Kali pertama (belum ada data sama sekali)
     kartunya diganti kerangka -- bukan tulisan "belum ada nilai" yang
     salah. Saat berganti kelas, isi kelas lama diredupkan sampai yang
     baru tiba, bukan berkedip kosong. */
  const adaDataKelas = Object.keys(perBulan).length > 0;
  const isiBelumSiap = memuat && !adaDataKelas;

  return (
    <KonteksCetak.Provider value={modeCetak}>
    <KonteksJenjang.Provider value={sekolah?.jenjang}>
    <div className={gaya.halaman} data-cetak={sasaranCetak}>
      <div className={memuat && adaDataKelas ? `${gaya.wadah} ${gaya.redup}` : gaya.wadah} aria-busy={memuat}>
        <KepalaSekolahan
          namaSekolah={sekolah?.nama}
          judul={`Kelas ${namaKelas} · ${bulan || 'belum ada data'}`}
          keterangan={`${kelas?.wali_kelas || profil?.nama || ''} · Tahun Ajaran ${
            kelas?.tahun_ajaran ?? ''
          }${
            !baris.length
              ? ''
              : baris.length === terdaftar.length
                ? ` · ${baris.length} siswa`
                : ` · ${baris.length} dari ${terdaftar.length} siswa sudah dinilai`
          }${sinkronTerakhir ? ` · Data terakhir disinkron: ${sinkronTerakhir}` : ''}`}
          aksi={
            <>
              <TombolLhm alamat={sekolah?.link_lhm} />
              <div className={gaya.aksiKecil}>
                <TombolCetak onClick={cetak} />
                <TombolKeluar />
              </div>
            </>
          }
        />
        {/* Baris penyaring lengket di bawah kartu kepala (6.5); lihat
            catatan di dasbor kepala sekolah. */}
        <div className={gaya.barisPenyaring}>
            <div className={gaya.penyaring}>
            {daftarKelas.length > 1 && (
              <label>
                Kelas
                <select value={kelasId} onChange={(e) => setKelasId(e.target.value)}>
                  {daftarKelas.map((k) => (
                    <option key={k.id} value={k.id}>
                      {tampilKelas(k.nama_kelas, sekolah?.jenjang)} — {k.tahun_ajaran}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Bulan
              <select
                value={bulan}
                onChange={(e) => setBulan(e.target.value)}
                disabled={!daftarBulan.length}
              >
                {daftarBulan.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            {/* Berdiri di baris kontrol yang sama dengan pemilih kelas dan
                bulan, tetapi bukan bagian dari penyaringan: inilah pintu
                ke tempat wali kelas benar-benar bekerja, jadi ia harus
                terlihat tanpa perlu menggulir ke mana pun. */}
            </div>
        </div>

        {/* Judul dokumen. Hanya muncul di atas kertas: di layar, apa yang
            sedang dilihat sudah jelas dari kepala halaman dan dari kedua
            dropdown yang baru saja disentuh. Di atas kertas keduanya
            hilang, dan lembar tanpa keterangan bulan tidak ada gunanya
            bagi siapa pun yang menerimanya seminggu kemudian. */}
        <div className={gaya.judulCetak} aria-hidden="true">
          <span className={gaya.judulCetakUtama}>
            <span className={gaya.judulCetakBulanan}>
              Laporan Bulanan Kelas {namaKelas} · {bulan || '–'}
            </span>
            <span className={gaya.judulCetakSiswa}>
              Laporan Capaian Siswa · {siswaTerpilih?.nama_lengkap || '–'} · Kelas {namaKelas} · T.A.{' '}
              {kelas?.tahun_ajaran ?? ''}
            </span>
          </span>
          <span className={gaya.judulCetakSisi}>
            {tanggalCetak ? `Dicetak ${tanggalCetak}` : ''}
          </span>
        </div>

        <TombolPasang />

        {isiBelumSiap ? (
          <KerangkaMemuat tanpaKepala label="Memuat nilai kelas…" />
        ) : !baris.length ? (
          <div className={`${gaya.kartu} ${gaya.tumpuk2Luar}`}>
            <p className={gaya.kosong}>
              Belum ada nilai yang tersinkron untuk kelas ini. Jalankan menu
              SiPaGi → Sinkronkan Sekarang di Master Rekap.
            </p>
          </div>
        ) : (
          <>
            <section className={`${gaya.kartu} ${gaya.kartuRingkas}`}>
              <h2 className={gaya.judulKartu}>Ketuntasan {bulan}</h2>
              <p className={gaya.ketKartu}>
                {adaSkor
                  ? `Persentase siswa yang mencapai target ${target}.`
                  : 'Persentase siswa yang capaiannya sudah mencapai target masing-masing bulan ini.'}{' '}
                Siswa yang belum dinilai tidak ikut dihitung.
              </p>
              <div className={gaya.barisMeter}>
                {mapel.map((m) => (
                  <MeterKetuntasan
                    key={m.kunci}
                    label={m.label}
                    hasil={ketuntasanMapel(baris, m, target)}
                  />
                ))}
              </div>
              <p className={gaya.narasi}>{narasiKelas(baris, target, bulan, mapel)}</p>
            </section>

            {/* Tren kelas sepanjang tahun, tepat di bawah meter bulan ini;
                hanya bila ada dua bulan berdata atau lebih. */}
            <KartuTren data={tren} />

            {adaSkor && (
            <>
            <section className={`${gaya.kartu} ${gaya.kartuAkademik}`}>
              <h2 className={gaya.judulKartu}>Capaian Hasil Belajar per Siswa</h2>
              <p className={gaya.ketKartu}>
                Garis putus-putus adalah target kelas ({target}).
              </p>
              <GrafikKelasAkademik baris={baris} target={target} />
              <CatatanTerbaik baris={baris} />
            </section>

            <section className={`${gaya.kartu} ${gaya.kartuAkademik}`}>
              <h2 className={gaya.judulKartu}>Sebaran Nilai</h2>
              <p className={gaya.ketKartu}>
                Nilai dibulatkan lebih dulu; setiap nilai masuk tepat satu rentang.
              </p>
              <TabelDistribusi baris={baris} />
            </section>
            </>
            )}

            <div className={`${gaya.tumpuk2} ${gaya.tumpuk2Luar}`}>
              {poin.map((p) => (
                <section key={p.jenis} className={`${gaya.kartu} ${KELAS_KARTU[p.jenis]}`}>
                  <h2 className={gaya.judulKartu}>Capaian {p.label}</h2>
                  <p className={gaya.ketKartu}>
                    Batang bergaris tepi merah menandai siswa yang masih di bawah target.
                  </p>
                  <GrafikKelasQuran jenis={p.jenis} baris={baris} />
                  <RekapQuran jenis={p.jenis} baris={baris} />
                  <KeteranganQuran jenis={p.jenis} />
                </section>
              ))}
            </div>

            <section className={`${gaya.kartu} ${gaya.kartuTindak}`}>
              <h2 className={gaya.judulKartu}>Perlu Pendampingan</h2>
              <p className={gaya.ketKartu}>
                Siswa yang berada di bawah target pada bulan {bulan}, beserta
                aspek yang perlu ditindaklanjuti.
              </p>
              <PeringatanDini baris={baris} target={target} materi={materiKelas} bulan={bulan} />
            </section>

            {/* Fase 5: materi yang paling banyak belum sangat baik sekelas.
                Memakai materiKelas yang sama (tanpa permintaan baru); tidak
                merender apa pun bila kosong, gagal, atau belum memenuhi syarat. */}
            <MateriPerluDiperkuat materi={materiKelas} bulan={bulan} target={target} />
          </>
        )}

        {/* Menelusuri satu siswa sepanjang tahun ajaran -- pelengkap grafik
            di atas yang semuanya memotret satu bulan sekaligus seluruh
            kelas. Tampilannya sama persis dengan yang dilihat orang tua
            siswa tersebut, supaya wali kelas tahu apa yang sedang dibaca
            orang tua saat mereka bertanya. */}
        {daftarSiswa.length > 0 && (
          <section className={`${gaya.kartu} ${gaya.kartuAlat} ${gaya.bagianTelusur}`}>
            {/* .kepalaAlat, bukan .penyaring: seluruh isi .penyaring
                disembunyikan saat mencetak, dan judul beserta NAMA SISWA
                yang dulu berada di dalamnya ikut lenyap dari kertas --
                menyisakan lembar setahun penuh tanpa keterangan milik
                siapa. Di sini hanya dropdownnya yang disembunyikan. */}
            <div className={gaya.kepalaAlat}>
              <div>
                <h2 className={gaya.judulKartu}>Telusur Satu Siswa</h2>
                <p className={gaya.ketKartu} style={{ margin: 0 }}>
                  {siswaTerpilih
                    ? `${siswaTerpilih.nama_lengkap} · sepanjang tahun ajaran ${kelas?.tahun_ajaran}`
                    : 'Pilih nama siswa untuk melihat capaiannya sepanjang tahun ajaran.'}
                </p>
              </div>
              <label>
                Nama Siswa
                <select value={nisSiswa} onChange={(e) => setNisSiswa(e.target.value)}>
                  <option value="">— pilih siswa —</option>
                  {daftarSiswa.map((s) => (
                    <option key={s.nis} value={s.nis}>
                      {s.nama_panggilan}
                    </option>
                  ))}
                </select>
              </label>
              {/* Satu-satunya jalan mencetak capaian satu siswa: bagian ini
                  tidak ikut laporan bulanan. Baru muncul setelah siswanya
                  dipilih -- tidak ada yang bisa dicetak sebelum itu. */}
              {bulananSiswa && (
                <div className={gaya.aksiKecil}>
                  <TombolCetak onClick={cetakSiswa} label="Cetak Laporan Siswa" />
                </div>
              )}
            </div>

            {bulananSiswa && (
              <>
                {adaSkor && (
                  <>
                    <h3 className={gaya.subJudulKartu} style={{ marginTop: '1.25rem' }}>
                      Capaian Akademik
                    </h3>
                    <GrafikTahunanAkademik bulanan={bulananSiswa} target={target} />
                    <CatatanMateriSiswa
                      materi={materiSiswa}
                      bulanan={bulananSiswa}
                      bulan={bulan}
                      target={target}
                      kerangka={kerangkaMateri}
                    />
                  </>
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

                {/* Angka pastinya, di bawah grafik yang memperlihatkan
                    bentuknya. Grafik menjawab "naik atau turun"; yang
                    ditanyakan orang tua saat duduk berhadapan dengan wali
                    kelas justru "Oktober berapa, dan surahnya sampai
                    mana" -- dan itu hanya terjawab oleh tabel. Susunannya
                    sengaja sama persis dengan yang dibaca orang tua di
                    HP-nya. */}
                <h3 className={gaya.subJudulKartu} style={{ marginTop: '1.25rem' }}>
                  Rincian Bulanan
                </h3>
                <TabelBulananSiswa bulanan={bulananSiswa} target={target} />
              </>
            )}
          </section>
        )}

        {/* Kaki berulang di tiap halaman cetakan. Laporan bulanan satu
            kelas berjumlah beberapa lembar, dan tanpa penanda ini halaman
            kedua dan seterusnya hanya berisi grafik tanpa keterangan
            milik kelas mana -- masalah nyata begitu lembarnya tercetak
            dan tertumpuk bersama laporan kelas lain. */}
        <footer className={gaya.kakiCetak} aria-hidden="true">
          <span>
            <span className={gaya.kakiBulanan}>
              Kelas {namaKelas} · {bulan || '–'}
              {kelas?.tahun_ajaran ? ` · T.A. ${kelas.tahun_ajaran}` : ''}
            </span>
            <span className={gaya.kakiSiswa}>
              {siswaTerpilih?.nama_lengkap || '–'} · Kelas {namaKelas}
              {kelas?.tahun_ajaran ? ` · T.A. ${kelas.tahun_ajaran}` : ''}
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

/**
 * ===================================================================
 * pemasangan.js — Pemasangan sekolah dan file kelas (SiPaGi)
 * ===================================================================
 *
 * BAGIAN A (berkas ini, Fase 1): CETAK BIRU RUMUS. Fungsi murni, TANPA
 * layanan Google (tanpa SpreadsheetApp, DriveApp, PropertiesService,
 * LockService, UrlFetchApp). Bisa dijalankan di Node/VM untuk diuji.
 *
 *   kapasitas(n, cadangan)    jumlah baris/kolom siswa yang disediakan
 *   cetakBiru(jenjang, N)     seluruh rumus + objek yang bergantung pada N
 *   normalkanRumus(f)         bentuk baku untuk membandingkan dua rumus
 *   hurufKolom(i)             nomor kolom (mulai 1) -> huruf: 30 -> "AD"
 *   PENGECUALIAN_GOLDEN       beda sengaja antara fixture dan cetak biru
 *
 * Satu proyek Apps Script dengan sync.js / sync-pg.js. Karena semua berkas
 * proyek berbagi satu lingkup global, SEMUA nama tingkat atas di berkas ini
 * dijaga agar tidak bentrok dengan keduanya (diuji), dan berkas ini TIDAK
 * memakai konstanta sync.js di tingkat atas.
 *
 * ASAL RUMUS. Teks rumus di bawah adalah teks rumus template nyata
 * (scripts/data-cetak-biru/template-*-25.json) dengan setiap rujukan yang
 * bergantung pada kapasitas N diganti token:
 *
 *   <<N1>>  N+1                  baris terakhir 'Data Siswa'
 *   <<E5>>  5+N                  baris terakhir sheet grafik (tabel mulai 6)
 *   <<E6>>  6+N                  baris terakhir sheet siswa-ke-bawah (mulai 7)
 *   <<R>>   1+12N                baris terakhir Rekap Kelas
 *   <<Z>>   huruf kolom ke-(5+N) kolom siswa terakhir sheet mapel SD
 *   <<Z1>>..<<Z6>>               enam kolom ringkas tepat setelah <<Z>> (SD)
 *   <<T7>> <<T8>> <<T9>>         7+T, 8+T, 9+T dengan T = max(N, 25)
 *
 * Tiap entri tabel: [rentang, rumus_sel_pertama, larik?, tanda?]. Seluruh
 * sel dalam rentang memakai rumus yang sama secara relatif (seperti
 * "tarik ke bawah"); geserRumus() menurunkannya sel demi sel.
 *
 * Perbaikan cacat template (docs/RENCANA_OTOMASI_PEMASANGAN.md bagian 3)
 * ditandai komentar "P<nomor>" di tempatnya, dan dicatat di
 * PENGECUALIAN_GOLDEN.
 *
 * TIDAK ada di sini: tabel Keterangan/peta poin (nilai milik template induk) dan
 * identitas 'Data Siswa'!H2:H4. Label tabel sebaran SD ikut cetak biru sebagai
 * NILAI (bidang `nilai`), bukan rumus.
 * ===================================================================
 */

/** Aturan kapasitas (rencana 4.2). Satu tempat untuk mengubahnya. */
const CADANGAN_SISWA = 5;       // baris cadangan di atas jumlah siswa (3 sampai 5)
const MIN_KAPASITAS = 15;
const MAKS_KAPASITAS = 40;      // batas aman tata letak
const KAPASITAS_DASAR = 25;     // ukuran template induk; tinggi lembar grafik T = max(N, 25)
const KOLOM_REKAP_AKHIR = 16;   // Rekap Kelas A:P dikelola; Q ke kanan milik sekolah
const BARIS_MAPEL_SD_AKHIR = 198;

const NAMA_BULAN_REKAP = [
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
];

/* ===================================================================
   Fungsi dasar
   =================================================================== */

/**
 * Kapasitas kelas dari jumlah siswa n:
 *   min(MAKS_KAPASITAS, max(MIN_KAPASITAS, n + cadangan))
 * cadangan tidak diberikan -> CADANGAN_SISWA.
 *
 * n > MAKS_KAPASITAS melempar galat (kelas harus dipecah). n <= MAKS_KAPASITAS
 * tetapi n + cadangan > MAKS_KAPASITAS tetap menghasilkan MAKS_KAPASITAS.
 */
function kapasitas(n, cadangan) {
  const c = (cadangan === undefined || cadangan === null) ? CADANGAN_SISWA : cadangan;
  if (!Number.isInteger(n) || n < 0) {
    throw new Error('Jumlah siswa harus bilangan bulat >= 0, diterima: ' + n);
  }
  if (n > MAKS_KAPASITAS) {
    throw new Error('Kelas berisi ' + n + ' siswa melebihi batas ' + MAKS_KAPASITAS + '; kelas harus dipecah');
  }
  if (!Number.isInteger(c) || c < 0) {
    throw new Error('Cadangan siswa harus bilangan bulat >= 0, diterima: ' + c);
  }
  return Math.min(MAKS_KAPASITAS, Math.max(MIN_KAPASITAS, n + c));
}

/** Nomor kolom MULAI 1 -> huruf kolom sheet (1 -> A, 26 -> Z, 27 -> AA, 30 -> AD). */
function hurufKolom(i) {
  if (!Number.isInteger(i) || i < 1) {
    throw new Error('Nomor kolom harus bilangan bulat >= 1, diterima: ' + i);
  }
  let n = i;
  let huruf = '';
  while (n > 0) {
    const sisa = (n - 1) % 26;
    huruf = String.fromCharCode(65 + sisa) + huruf;
    n = Math.floor((n - 1) / 26);
  }
  return huruf;
}

/** Kebalikan hurufKolom: "AD" -> 30. */
function nomorKolomHuruf(huruf) {
  if (typeof huruf !== 'string' || !/^[A-Z]{1,3}$/.test(huruf)) {
    throw new Error('Huruf kolom tidak sah: ' + huruf);
  }
  let n = 0;
  for (let i = 0; i < huruf.length; i++) n = n * 26 + huruf.charCodeAt(i) - 64;
  return n;
}

/**
 * Memecah isi rumus (tanpa "=") menjadi potongan: teks "..." , nama sheet
 * '...', dan sisanya. Sandi semua pemindai di bawah: isi tanda kutip tidak
 * pernah dianggap rujukan, spasi, atau nama fungsi.
 */
function cbPotong(isi) {
  const hasil = [];
  let i = 0;
  let awal = 0;
  while (i < isi.length) {
    const c = isi.charAt(i);
    if (c === '"' || c === "'") {
      if (i > awal) hasil.push({ j: 'lain', s: isi.slice(awal, i) });
      let k = i + 1;
      while (k < isi.length) {
        if (isi.charAt(k) === c) {
          if (c === '"' && isi.charAt(k + 1) === '"') { k += 2; continue; }   // "" di dalam teks
          break;
        }
        k++;
      }
      hasil.push({ j: c === '"' ? 'teks' : 'sheet', s: isi.slice(i, k + 1) });
      i = k + 1;
      awal = i;
    } else {
      i++;
    }
  }
  if (awal < isi.length) hasil.push({ j: 'lain', s: isi.slice(awal) });
  return hasil;
}

/**
 * Bentuk baku sebuah rumus untuk dibandingkan (rencana 2.3):
 *   - pembungkus =ARRAYFORMULA( ... ) terluar dibuang;
 *   - nama fungsi tidak peka huruf besar/kecil (jadi huruf besar);
 *   - spasi di luar tanda kutip dibuang.
 * Teks dalam "..." dan nama sheet dalam '...' dibiarkan apa adanya.
 * Masukan yang bukan rumus (tidak diawali "=") dikembalikan apa adanya
 * setelah dipangkas.
 */
function normalkanRumus(f) {
  if (typeof f !== 'string') return f;
  const s = f.trim();
  if (s.charAt(0) !== '=') return s;
  let isi = cbPotong(s.slice(1)).map(function (p) {
    if (p.j !== 'lain') return p.s;
    return p.s.replace(/\s+/g, '').replace(/[A-Za-z_][A-Za-z0-9_.]*(?=\()/g, function (n) {
      return n.toUpperCase();
    });
  }).join('');
  const kepala = 'ARRAYFORMULA(';
  if (isi.indexOf(kepala) === 0 && isi.charAt(isi.length - 1) === ')') {
    // ")" terluar harus pasangan "(" milik ARRAYFORMULA, bukan ")(" dua pembungkus.
    let dalam = 0;
    let pasangan = -1;
    const potongan = cbPotong(isi);
    let pos = 0;
    for (let a = 0; a < potongan.length && pasangan < 0; a++) {
      const p = potongan[a];
      if (p.j === 'lain') {
        for (let b = 0; b < p.s.length; b++) {
          const ch = p.s.charAt(b);
          if (ch === '(') dalam++;
          else if (ch === ')') { dalam--; if (dalam === 0) { pasangan = pos + b; break; } }
        }
      }
      pos += p.s.length;
    }
    if (pasangan === isi.length - 1) isi = isi.slice(kepala.length, -1);
  }
  return '=' + isi;
}

/** Menulis ulang rumus sebagai rumus larik bila entri menandainya. */
function rumusUntukTulis(entri) {
  if (!entri.larik) return entri.rumus;
  return '=ARRAYFORMULA(' + entri.rumus.slice(1) + ')';
}

/**
 * Menggeser setiap rujukan RELATIF (tanpa $) sebanyak dBaris/dKolom, seperti
 * menarik rumus ke bawah/kanan. Rujukan di dalam "..." atau '...' tidak
 * disentuh; bagian bertanda $ tidak bergeser.
 */
function geserRumus(f, dBaris, dKolom) {
  if (!dBaris && !dKolom) return f;
  const polaRujukan = /^(\$?)([A-Z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(])/;
  return cbPotong(f).map(function (p) {
    if (p.j !== 'lain') return p.s;
    const s = p.s;
    let keluar = '';
    let i = 0;
    while (i < s.length) {
      const sebelum = i > 0 ? s.charAt(i - 1) : '';
      const m = /[A-Z$]/.test(s.charAt(i)) && !/[A-Za-z0-9_.]/.test(sebelum)
        ? polaRujukan.exec(s.slice(i)) : null;
      if (m) {
        const kol = m[2];
        const baris = Number(m[4]);
        const k = m[1] ? kol : hurufKolom(nomorKolomHuruf(kol) + dKolom);
        const b = m[3] ? String(baris) : String(baris + dBaris);
        if (b.charAt(0) === '-' || b === '0') throw new Error('Rujukan keluar sheet saat menggeser: ' + f);
        keluar += m[1] + k + m[3] + b;
        i += m[0].length;
      } else {
        keluar += s.charAt(i);
        i++;
      }
    }
    return keluar;
  }).join('');
}

/** "D7:F9" -> {k1, b1, k2, b2} (nomor kolom mulai 1). */
function cbUraiSel(rentang) {
  const m = /^([A-Z]{1,3})(\d+)(?::([A-Z]{1,3})(\d+))?$/.exec(rentang);
  if (!m) throw new Error('Rentang tidak sah: ' + rentang);
  const k1 = nomorKolomHuruf(m[1]);
  const b1 = Number(m[2]);
  return {
    k1: k1, b1: b1,
    k2: m[3] ? nomorKolomHuruf(m[3]) : k1,
    b2: m[4] ? Number(m[4]) : b1,
  };
}

/** Mengganti token <<...>> memakai peta p; token tak dikenal = galat (bukan lolos diam-diam). */
function cbIsiToken(teks, p) {
  return teks.replace(/<<([A-Za-z0-9]+)>>/g, function (utuh, nama) {
    if (!Object.prototype.hasOwnProperty.call(p, nama)) {
      throw new Error('Token cetak biru tak dikenal: ' + utuh + ' dalam ' + teks.slice(0, 60));
    }
    return String(p[nama]);
  });
}

/* ===================================================================
   TABEL RUMUS — keluarga SD
   =================================================================== */

const CB_RINGKAS_SD = [
  ['<<Z1>>7:<<Z1>>198', `=SPARKLINE(COUNTIF(F7:<<Z>>7, ">=90"), {"charttype","bar"; "max",COUNTA($F$6:$<<Z>>$6); "color1","#2ecc71"})`],
  ['<<Z2>>7:<<Z2>>198', `=COUNTA($F$6:$<<Z>>$6)`],
  ['<<Z3>>7:<<Z3>>198', `=COUNTIF(F7:<<Z>>7,"i")+COUNTIF(F7:<<Z>>7,"s")+COUNTIF(F7:<<Z>>7,"a")`],
  ['<<Z4>>7:<<Z4>>198', `=COUNTIF(F7:<<Z>>7,">=90")&" dari "&<<Z2>>7-<<Z3>>7&" siswa."`],
  ['<<Z5>>7:<<Z5>>198', `=(COUNTIF(F7:<<Z>>7,">=90"))/(<<Z2>>7-<<Z3>>7)`],
  ['<<Z6>>7:<<Z6>>198', `=IFERROR(AVERAGE(F7:<<Z>>7), "")`],
];  // kolom ringkas Z+1..Z+6; baris 7..198 (tidak bergantung pada N)

const CB_SD_B_INDONESIA = [
  ['C2', `='Data Siswa'!H2`],
  ['F5', `=TRANSPOSE('Data Siswa'!D2:D<<N1>>)`, 1],
  ['F6', `=TRANSPOSE('Data Siswa'!C2:C<<N1>>)`, 1],
].concat(CB_RINGKAS_SD);  // P10: AG8/AH8 template (IFERROR) diseragamkan dengan pola AG7/AH7

const CB_SD_MAPEL_TURUNAN = [
  ['C2', `='B. Indonesia'!C2`],
  ['F5:<<Z>>6', `='B. Indonesia'!F5`],
].concat(CB_RINGKAS_SD);  // Matematika dan IPA

const CB_SD_QURAN = [
  ['A7:A<<E6>>', `=IF(B7="", "", ROW()-6)`],
  ['B7:B<<E6>>', `='Grafik 3 Mapel'!B7`],
  ['C2', `='B. Indonesia'!C2`],
];  // Tahfidz dan Tahsin

const CB_SD_GRAFIK_3_MAPEL = [
  ['A7:A<<E6>>', `=IF(B7="", "", ROW()-6)`],
  ['A<<T9>>', `="Pada bulan " & $B$3 & ", mata pelajaran dengan ketuntasan tertinggi adalah " & IF(E<<T8>>=MAX(D<<T8>>:F<<T8>>), "Matematika", IF(F<<T8>>=MAX(D<<T8>>:F<<T8>>), "IPA", "Bahasa Indonesia")) & " sebesar " & TEXT(MAX(D<<T8>>:F<<T8>>), "0%") & ". " & IF(MIN(D<<T8>>:F<<T8>>)<0.8, "Perlu perhatian khusus pada mapel dengan ketuntasan di bawah 80% yaitu mapel " & TEXTJOIN(" dan ", TRUE, IF(D<<T8>><0.8, "Bahasa Indonesia", ""), IF(E<<T8>><0.8, "Matematika", ""), IF(F<<T8>><0.8, "IPA", "")) & ".", "Seluruh mapel sudah berada di jalur yang benar.")`],
  ['B2', `='B. Indonesia'!C2`],
  ['B7', `=TRANSPOSE('B. Indonesia'!F6:<<Z>>6)`, 1],
  ['C7', `=IF(ISBLANK(B7:B<<E6>>), "", 90)`, 1],
  ['D7:D<<E6>>', `=IF($B7="", "", IFERROR(AVERAGE(FILTER(INDEX('B. Indonesia'!$F$7:$<<Z>>$994, 0, MATCH($B7, 'B. Indonesia'!$F$6:$<<Z>>$6, 0)), 'B. Indonesia'!$B$7:$B$994 = $B$3)), 0))`],
  ['D<<T7>>', `=average(D7:D<<E6>>)`],
  ['D<<T8>>', `=COUNTIF(D7:D<<E6>>, ">=90") / COUNTIF($B$7:$B$<<E6>>, "<>")`],
  ['E7:E<<E6>>', `=IF($B7="", "", IFERROR(AVERAGE(FILTER(INDEX(Matematika!$F$7:$<<Z>>$994, 0, MATCH($B7, Matematika!$F$6:$<<Z>>$6, 0)), Matematika!$B$7:$B$994 = $B$3)), 0))`],
  ['E<<T7>>', `=average(E7:E<<E6>>)`],
  ['E<<T8>>', `=COUNTIF(E7:E<<E6>>, ">=90") / COUNTIF($B$7:$B$<<E6>>, "<>")`],
  ['F7:F<<E6>>', `=IF($B7="", "", IFERROR(AVERAGE(FILTER(INDEX(IPA!$F$7:$<<Z>>$994, 0, MATCH($B7, IPA!$F$6:$<<Z>>$6, 0)), IPA!$B$7:$B$994 = $B$3)), 0))`],
  ['F<<T7>>', `=average(F7:F<<E6>>)`],
  ['F<<T8>>', `=COUNTIF(F7:F<<E6>>, ">=90") / COUNTIF($B$7:$B$<<E6>>, "<>")`],
  // P6: tahun ajaran dari Data Siswa!H4, bukan teks mati
  ['H3', `=IF(OR(B2="", B3=""), "Data Belum Lengkap/ Pilih Bulan", "Kelas " & B2 & " - Bulan " & B3 & " (" & SUBSTITUTE('Data Siswa'!$H$4, "-", "/") & ")")`],
  ['I25', `=H3`],
  ['I26', `=COUNTA(B7:B<<E6>>)`],
  ['I34', `=IFERROR(AVERAGE(D7:D<<E6>>), "")`],
  ['J34', `=IFERROR(AVERAGE(E7:E<<E6>>), "")`],
  ['K34', `=IFERROR(AVERAGE(F7:F<<E6>>), "")`],
  ['L29:L33', `=I29/$I$26`],
  ['M29:M33', `=J29/$I$26`],
  ['N29:N33', `=K29/$I$26`],
  // P4: rentang 15 baris ($B$7:$B$21, D7:D21) diganti 6+N
  ['H35', `="Siswa dengan capaian terbaik bulan ini adalah " & INDEX($B$7:$B$<<E6>>, MATCH(MAX(D7:D<<E6>>), D7:D<<E6>>, 0)) & " (B. Indo), " & INDEX($B$7:$B$<<E6>>, MATCH(MAX(E7:E<<E6>>), E7:E<<E6>>, 0)) & " (MTK), dan " & INDEX($B$7:$B$<<E6>>, MATCH(MAX(F7:F<<E6>>), F7:F<<E6>>, 0)) & " (IPA)."`, 1],
];

/**
 * P11 (disetujui pemilik, Gerbang 0): tabel sebaran Grafik 3 Mapel I29:K33 dihitung
 * seperti dasbor (lib/statistik.js, RENTANG): nilai dibulatkan dulu, lalu pita
 * < 70, 70-79, 80-89, 90-98, 99-100; nilai 0 ("belum ada nilai") tidak dihitung.
 * Rumus mengikuti bagian 3.4 rencana. Kolom D, E, F -> sel I, J, K.
 * Pita pertama tidak punya batas bawah (cukup nilai > 0 dan bulat <= 69), sehingga
 * 0 < nilai < 0,5 (dibulatkan 0) tetap masuk "< 70", seperti dasbor.
 * Label pita ada di CB_NILAI_SD (nilai, bukan rumus).
 */
const CB_PITA_SEBARAN = [[null, 69], [70, 79], [80, 89], [90, 98], [99, 100]];
function cbSebaranSD() {
  const e = [];
  ['D', 'E', 'F'].forEach(function (kol, i) {
    const tujuan = ['I', 'J', 'K'][i];
    const rg = kol + '7:' + kol + '<<E6>>';
    CB_PITA_SEBARAN.forEach(function (pita, j) {
      const bulat = 'IFERROR(ROUND(' + rg + ',0),-1)';
      e.push([tujuan + (29 + j),
        '=SUMPRODUCT(ISNUMBER(' + rg + ') * (IFERROR(' + rg + ',0) > 0)' +
        (pita[0] === null ? '' : ' * (' + bulat + ' >= ' + pita[0] + ')') +
        ' * (' + bulat + ' <= ' + pita[1] + '))']);
    });
  });
  return e;
}

const CB_SD_GRAFIK_TAHFIDZ = [
  ['A6:A<<E5>>', `=IF(B6="", "", ROW()-5)`],
  ['A<<T7>>', `="Secara keseluruhan, progres Tahfidz bulan " & $C$3 & " menunjukkan tingkat ketuntasan sebesar " & TEXT(COUNTIF(D6:D<<E5>>, ">="&C6)/COUNTA(B6:B<<E5>>), "0%") & ". Terdapat " & COUNTIF(D6:D<<E5>>, "<"&C6) & " siswa yang belum mencapai target " & INDEX(Tahfidz!$O$4:$P$50, MATCH(C6, Tahfidz!$O$4:$O$50, 0), 2) & ". Perlu dilakukan pendampingan khusus bagi siswa yang capaiannya masih di bawah garis merah grafik."`, 1],
  ['B6:B<<E5>>', `='Grafik 3 Mapel'!B7`],
  ['C2', `='B. Indonesia'!C2`],
  ['C6:C<<E5>>', `=IF(B6="", "", INDEX(Tahfidz!$C$6:$N$6, 1, MATCH($C$3, Tahfidz!$C$5:$N$5, 0)))`, 1],
  ['D6:D<<E5>>', `=IF(B6="", "", IFERROR(INDEX(Tahfidz!$C$7:$N$<<E6>>, MATCH(B6, Tahfidz!$B$7:$B$<<E6>>, 0), MATCH($C$3, Tahfidz!$C$5:$N$5, 0)), ""))`, 1],
  ['E6:E<<E5>>', `=IF(D6="", "", IFERROR(VLOOKUP(D6, Tahfidz!$O$4:$P$54, 2, FALSE), "Materi Belum Terdaftar"))`],
  // P6: tahun ajaran dari Data Siswa!H4
  ['H3', `=IF(OR(C2="", C3=""), "Data Belum Lengkap/ Pilih Bulan", "Kelas " & C2 & " - Bulan " & C3 & " (" & SUBSTITUTE('Data Siswa'!$H$4, "-", "/") & ")")`],
  ['I24', `=H3`],
  ['I25', `=COUNTA(B6:B<<E5>>)`],
  ['I27', `=COUNTIF(D6:D<<E5>>,">"&C6)`],
  ['I28', `=COUNTIF(D6:D<<E5>>,"="&C6)`],
  ['I29', `=COUNTIF(D6:D<<E5>>,"<"&C6)`],
  ['I30', `=I27+I28`],
  ['J27', `=I27/I25`],
  ['J28', `=I28/I25`],
  ['J29', `=I29/I25`],
  ['J30', `=I30/I25`],
  // P5: MAX(D6:D20) -> D6:D(5+N)
  ['K26', `="Pada bulan " & $C$3 & ", sebanyak " & COUNTIF(D6:D<<E5>>, ">="&C6) & " siswa (" & TEXT(COUNTIF(D6:D<<E5>>, ">="&C6)/COUNTA(B6:B<<E5>>), "0%") & ") telah mencapai target hafalan. Siswa dengan capaian tertinggi adalah " & INDEX(B6:B<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & " yang telah mencapai hafalan " & INDEX(E6:E<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & "."`, 1],
];

const CB_SD_GRAFIK_TAHSIN = [
  ['A6:A<<E5>>', `=IF(B6="", "", ROW()-5)`],
  ['A<<T7>>', `="Secara keseluruhan, progres Tahsin bulan " & $C$3 & " menunjukkan tingkat ketuntasan sebesar " & TEXT(COUNTIF(D6:D<<E5>>, ">="&C6)/COUNTA(B6:B<<E5>>), "0%") & ". Terdapat " & COUNTIF(D6:D<<E5>>, "<"&C6) & " siswa yang belum mencapai target materi " & IFERROR(INDEX(Tahsin!$O$6:$P$35, MATCH(C6, Tahsin!$O$6:$O$35, 0), 2), "yang ditentukan") & ". Perlu dilakukan pendampingan khusus agar kualitas bacaan siswa dapat meningkat."`, 1],
  ['B6:B<<E5>>', `='Grafik 3 Mapel'!B7`],
  ['C2', `='B. Indonesia'!C2`],
  ['C6:C<<E5>>', `=IF(B6="", "", INDEX(Tahsin!$C$6:$N$6, 1, MATCH($C$3, Tahsin!$C$5:$N$5, 0)))`, 1],
  ['D6:D<<E5>>', `=IF(B6="", "", IFERROR(INDEX(Tahsin!$C$7:$N$<<E6>>, MATCH(B6, Tahsin!$B$7:$B$<<E6>>, 0), MATCH($C$3, Tahsin!$C$5:$N$5, 0)), ""))`, 1],
  ['E6:E<<E5>>', `=IF(D6="", "", IFERROR(VLOOKUP(D6, Tahsin!$O$6:$P$34, 2, FALSE), "Materi Tahsin Belum Terdaftar"))`],
  // P6: tahun ajaran dari Data Siswa!H4
  ['H3', `=IF(OR(C2="", C3=""), "Data Belum Lengkap/ Pilih Bulan", "Kelas " & C2 & " - Bulan " & C3 & " (" & SUBSTITUTE('Data Siswa'!$H$4, "-", "/") & ")")`],
  ['I24', `=H3`],
  ['I25', `=COUNTA(B6:B<<E5>>)`],
  ['I27', `=COUNTIF(D6:D<<E5>>,">"&C6)`],
  ['I28', `=COUNTIF(D6:D<<E5>>,"="&C6)`],
  ['I29', `=COUNTIF(D6:D<<E5>>,"<"&C6)`],
  ['I30', `=I27+I28`],
  ['J27', `=I27/I25`],
  ['J28', `=I28/I25`],
  ['J29', `=I29/I25`],
  ['J30', `=I30/I25`],
  ['K26', `="Pada bulan " & $C$3 & ", sebanyak " & COUNTIF(D6:D<<E5>>, ">="&C6) & " siswa (" & TEXT(COUNTIF(D6:D<<E5>>, ">="&C6)/COUNTA(B6:B<<E5>>), "0%") & ") telah mencapai target materi Tahsin. Siswa dengan capaian materi terjauh adalah " & TEXTJOIN(", ", TRUE, FILTER(B6:B<<E5>>, D6:D<<E5>>=MAX(D6:D<<E5>>))) & " yang telah sampai pada materi " & INDEX(E6:E<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & "."`],
];

const CB_SD_GRAFIK_SISWA = [
  ['A19', `=IFERROR("Berdasarkan data hingga bulan " & INDEX($B$6:$B$17, MAX(COUNT($C$6:$C$17), COUNT($D$6:$D$17), COUNT($E$6:$E$17))) & ", perkembangan akademik Ananda " & $B$1 & " menunjukkan rata-rata nilai sebesar " & ROUND(AVERAGE(C18:E18), 1) & ". Capaian Tahfidz tertinggi telah mencapai poin " & MAX(G6:G17) & " dan Tahsin pada poin " & MAX(I6:I17) & ". " & IF(AVERAGE(C18:E18)>=90, "Ananda telah mencapai target yang ditetapkan dengan sangat baik.", "Ananda perlu bimbingan tambahan pada beberapa materi untuk mencapai target nilai 90."), "Menunggu data diinput...")`, 1],
  ['B2', `='B. Indonesia'!C2`],
  // P2: rentang nilai sampai baris 994 (bukan 100), sama dengan Rekap Kelas
  ['C6:C17', `=IF($B$1="", "", IFERROR(IF(AVERAGE(FILTER(INDEX('B. Indonesia'!$F$7:$<<Z>>$994, 0, MATCH($B$1, 'B. Indonesia'!$F$6:$<<Z>>$6, 0)), 'B. Indonesia'!$B$7:$B$994 = $B6))=0, "", AVERAGE(FILTER(INDEX('B. Indonesia'!$F$7:$<<Z>>$994, 0, MATCH($B$1, 'B. Indonesia'!$F$6:$<<Z>>$6, 0)), 'B. Indonesia'!$B$7:$B$994 = $B6))), ""))`],
  ['C18', `=IFERROR(AVERAGEIF(C6:C17, "<>0"), "")`],
  ['D6:D17', `=IF($B$1="", "", IFERROR(IF(AVERAGE(FILTER(INDEX(Matematika!$F$7:$<<Z>>$994, 0, MATCH($B$1, Matematika!$F$6:$<<Z>>$6, 0)), Matematika!$B$7:$B$994 = $B6))=0, "", AVERAGE(FILTER(INDEX(Matematika!$F$7:$<<Z>>$994, 0, MATCH($B$1, Matematika!$F$6:$<<Z>>$6, 0)), Matematika!$B$7:$B$994 = $B6))), ""))`],
  ['D18', `=IFERROR(AVERAGEIF(D6:D17, "<>0"), "")`],
  ['E6:E17', `=IF($B$1="", "", IFERROR(IF(AVERAGE(FILTER(INDEX(IPA!$F$7:$<<Z>>$994, 0, MATCH($B$1, IPA!$F$6:$<<Z>>$6, 0)), IPA!$B$7:$B$994 = $B6))=0, "", AVERAGE(FILTER(INDEX(IPA!$F$7:$<<Z>>$994, 0, MATCH($B$1, IPA!$F$6:$<<Z>>$6, 0)), IPA!$B$7:$B$994 = $B6))), ""))`],
  ['E18', `=IFERROR(AVERAGEIF(E6:E17, "<>0"), "")`],
  ['F6:F17', `=IF(OR(C6<>"", D6<>"", E6<>""), 90, "")`],
  // P3: Tahfidz/Tahsin sampai 6+N (template: baris 30, 24 siswa)
  ['G6:G17', `=IF($B$1="", "", IFERROR(IF(INDEX(Tahfidz!$C$7:$N$<<E6>>, MATCH($B$1, Tahfidz!$B$7:$B$<<E6>>, 0), MATCH($B6, Tahfidz!$C$5:$N$5, 0))=0, "", INDEX(Tahfidz!$C$7:$N$<<E6>>, MATCH($B$1, Tahfidz!$B$7:$B$<<E6>>, 0), MATCH($B6, Tahfidz!$C$5:$N$5, 0))), ""))`, 1],
  ['G18', `=IFERROR(AVERAGEIF(G6:G17, "<>0"), "")`],
  ['H6:H17', `=IF($B$1="", "", IFERROR(IF(INDEX(Tahfidz!$C$6:$N$6, 1, MATCH($B6, Tahfidz!$C$5:$N$5, 0))=0, "", INDEX(Tahfidz!$C$6:$N$6, 1, MATCH($B6, Tahfidz!$C$5:$N$5, 0))), ""))`, 1],
  ['I6:I17', `=IF($B$1="", "", IFERROR(IF(INDEX(Tahsin!$C$7:$N$<<E6>>, MATCH($B$1, Tahsin!$B$7:$B$<<E6>>, 0), MATCH($B6, Tahsin!$C$5:$N$5, 0))=0, "", INDEX(Tahsin!$C$7:$N$<<E6>>, MATCH($B$1, Tahsin!$B$7:$B$<<E6>>, 0), MATCH($B6, Tahsin!$C$5:$N$5, 0))), ""))`, 1],
  ['I18', `=IFERROR(AVERAGEIF(I6:I17, "<>0"), "")`],
  ['J6:J17', `=IF($B$1="", "", IFERROR(IF(INDEX(Tahsin!$C$6:$N$6, 1, MATCH($B6, Tahsin!$C$5:$N$5, 0))=0, "", INDEX(Tahsin!$C$6:$N$6, 1, MATCH($B6, Tahsin!$C$5:$N$5, 0))), ""))`, 1],
];

const CB_REKAP_D = `=FILTER('Data Siswa'!$B$2:$E$<<N1>>, 'Data Siswa'!$C$2:$C$<<N1>> <> "")`;
const CB_REKAP_H = `=IF(ISBLANK($E$2:$E$<<N1>>), "", "<<BULAN>>")`;  // <<BULAN>> diisi nama bulan per blok

const CB_REKAP_SD_AWAL = [
  ['A2', `=IF(ISBLANK($E$2:$E$<<R>>), "", 'Data Siswa'!$H$4)`, 1],
  ['B2', `=IF(ISBLANK($E$2:$E$<<R>>), "", 'Data Siswa'!$H$2)`, 1],
  ['C2', `=IF(ISBLANK($E$2:$E$<<R>>), "", 'Data Siswa'!$H$3)`, 1],
];
const CB_REKAP_SD_AKHIR = [
  ['I2', `=IF(ISBLANK($E$2:$E$<<R>>), "", 90)`, 1],
  // P1: setiap baris merujuk $E/$H barisnya sendiri (template: J100:L100 memuat $E994/$H994)
  ['J2:J<<R>>', `=IF($E2="", "", IFERROR(AVERAGE(FILTER(INDEX('B. Indonesia'!$F$7:$<<Z>>$994, 0, MATCH($E2, 'B. Indonesia'!$F$6:$<<Z>>$6, 0)), 'B. Indonesia'!$B$7:$B$994 = $H2)), ""))`],
  ['K2:K<<R>>', `=IF($E2="", "", IFERROR(AVERAGE(FILTER(INDEX(Matematika!$F$7:$<<Z>>$994, 0, MATCH($E2, Matematika!$F$6:$<<Z>>$6, 0)), Matematika!$B$7:$B$994 = $H2)), ""))`],
  ['L2:L<<R>>', `=IF($E2="", "", IFERROR(AVERAGE(FILTER(INDEX(IPA!$F$7:$<<Z>>$994, 0, MATCH($E2, IPA!$F$6:$<<Z>>$6, 0)), IPA!$B$7:$B$994 = $H2)), ""))`],
  ['M2:M<<R>>', `=IF($E2="", "", IFERROR(INDEX(Tahfidz!$C$6:$N$6, 1, MATCH($H2, Tahfidz!$C$5:$N$5, 0)), ""))`, 1],
  // P10: $E2 seperti kolom lain (template: E2 tanpa $)
  ['N2:N<<R>>', `=IF($E2="", "", IFERROR(INDEX(Tahfidz!$C$7:$N$<<E6>>, MATCH($E2, Tahfidz!$B$7:$B$<<E6>>, 0), MATCH($H2, Tahfidz!$C$5:$N$5, 0)), ""))`, 1],
  ['O2:O<<R>>', `=IF($E2="", "", IFERROR(INDEX(Tahsin!$C$6:$N$6, 1, MATCH($H2, Tahsin!$C$5:$N$5, 0)), ""))`, 1],
  ['P2:P<<R>>', `=IF($E2="", "", IFERROR(INDEX(Tahsin!$C$7:$N$<<E6>>, MATCH($E2, Tahsin!$B$7:$B$<<E6>>, 0), MATCH($H2, Tahsin!$C$5:$N$5, 0)), ""))`, 1],
];

const CB_SD = {
  'B. Indonesia': CB_SD_B_INDONESIA,
  'Matematika': CB_SD_MAPEL_TURUNAN,
  'IPA': CB_SD_MAPEL_TURUNAN,
  'Tahfidz': CB_SD_QURAN,
  'Tahsin': CB_SD_QURAN,
  'Grafik 3 Mapel': CB_SD_GRAFIK_3_MAPEL.concat(cbSebaranSD()),
  'Grafik Tahfidz': CB_SD_GRAFIK_TAHFIDZ,
  'Grafik Tahsin': CB_SD_GRAFIK_TAHSIN,
  'Grafik Siswa': CB_SD_GRAFIK_SISWA,
  'Rekap Kelas': function (N) { return cbRekapKelas(N, 'SD'); },
};

/* ===================================================================
   TABEL RUMUS — keluarga PG (dipakai juga oleh TK)
   =================================================================== */

const CB_PG_SISWA = [
  ['A7:A<<E6>>', `=IF(B7="", "", ROW()-6)`],
  ['B7:B<<E6>>', `='Data Siswa'!C2`],
  ['C2', `='Data Siswa'!H2`],
];  // B. Indonesia, Matematika, Tahfidz, Tahsin: siswa ke bawah, baris 7..6+N

const CB_PG_GRAFIK_B_INDO = [
  ['A6:A<<E5>>', `=IF(B6="", "", ROW()-5)`],
  ['A<<T7>>', `=LET(tuntas,TEXT(COUNTIF(D6:D<<E5>>,">="&C6)/COUNTA(B6:B<<E5>>),"0%"),belum,COUNTIF(D6:D<<E5>>,"<"&C6),"Secara keseluruhan, pembelajaran bahasa indonesia bulan " & $C$3 & " menunjukkan tingkat ketuntasan sebesar " & tuntas & ". " & IF(belum=0,"Seluruh siswa telah mencapai target bulan ini. Pertahankan capaian siswa dan lanjutkan ke materi berikutnya.","Terdapat " & belum & " siswa yang belum mencapai target " & INDEX('B. Indonesia'!$AA$4:$AB$54,MATCH(C6,'B. Indonesia'!$AA$4:$AA$54,0),2) & ". Perlu dilakukan pendampingan khusus bagi siswa yang capaiannya masih di bawah garis merah grafik."))`, 1],
  ['B6:B<<E5>>', `='Data Siswa'!C2`],
  ['C2', `='Data Siswa'!H2`],
  ['C6:C<<E5>>', `=IF(B6="","",IFERROR(INDEX('B. Indonesia'!$C$7:$Z$<<E6>>,MATCH(B6,'B. Indonesia'!$B$7:$B$<<E6>>,0),MATCH($C$3,'B. Indonesia'!$C$5:$Y$5,0)),""))`, 1],
  ['D6:D<<E5>>', `=IF(B6="","",IFERROR(INDEX('B. Indonesia'!$C$7:$Z$<<E6>>,MATCH(B6,'B. Indonesia'!$B$7:$B$<<E6>>,0),MATCH($C$3,'B. Indonesia'!$C$5:$Y$5,0)+1),""))`, 1],
  ['E6:E<<E5>>', `=IF(D6="", "", IFERROR(VLOOKUP(D6, 'B. Indonesia'!$AA$4:$AB$54, 2, FALSE), "Materi Belum Terdaftar"))`],
  // P6: tahun ajaran dari Data Siswa!H4
  ['H3', `=IF(OR(C2="", C3=""), "Data Belum Lengkap/ Pilih Bulan", "Kelas " & C2 & " - Bulan " & C3 & " (" & SUBSTITUTE('Data Siswa'!$H$4, "-", "/") & ")")`],
  ['I24', `=H3`],
  ['I25', `=COUNTA(B6:B<<E5>>)`],
  ['I27', `=COUNTIF(D6:D<<E5>>,">"&C6)`],
  ['I28', `=COUNTIF(D6:D<<E5>>,"="&C6)`],
  ['I29', `=COUNTIF(D6:D<<E5>>,"<"&C6)`],
  ['I30', `=I27+I28`],
  ['J27', `=I27/I25`],
  ['J28', `=I28/I25`],
  ['J29', `=I29/I25`],
  ['J30', `=I30/I25`],
  // P5: MAX(D6:D20) -> D6:D(5+N)
  ['K26', `="Pada bulan " & $C$3 & ", sebanyak " & COUNTIF(D6:D<<E5>>, ">="&C6) & " siswa (" & TEXT(COUNTIF(D6:D<<E5>>, ">="&C6)/COUNTA(B6:B<<E5>>), "0%") & ") telah mencapai target pembelajaran. Siswa dengan capaian tertinggi adalah " & INDEX(B6:B<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & " yang telah mencapai materi " & INDEX(E6:E<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & "."`, 1],
  ['P3:P17', `='B. Indonesia'!AB6`],
];

const CB_PG_GRAFIK_MTK = [
  ['A6:A<<E5>>', `=IF(B6="", "", ROW()-5)`],
  ['A<<T7>>', `=LET(tuntas,TEXT(COUNTIF(D6:D<<E5>>,">="&C6)/COUNTA(B6:B<<E5>>),"0%"),belum,COUNTIF(D6:D<<E5>>,"<"&C6),"Secara keseluruhan, progres pembelajaran matematika bulan " & $C$3 & " menunjukkan tingkat ketuntasan sebesar " & tuntas & ". " & IF(belum=0,"Seluruh siswa telah mencapai target bulan ini. Pertahankan capaian siswa dan lanjutkan ke materi berikutnya.","Terdapat " & belum & " siswa yang belum mencapai target " & INDEX(Matematika!$AA$4:$AB$54,MATCH(C6,Matematika!$AA$4:$AA$54,0),2) & ". Perlu dilakukan pendampingan khusus bagi siswa yang capaiannya masih di bawah garis merah grafik."))`, 1],
  ['B6:B<<E5>>', `='Data Siswa'!C2`],
  ['C2', `='Data Siswa'!H2`],
  ['C6:C<<E5>>', `=IF(B6="","",IFERROR(INDEX(Matematika!$C$7:$Z$<<E6>>,MATCH(B6,Matematika!$B$7:$B$<<E6>>,0),MATCH($C$3,Matematika!$C$5:$Y$5,0)),""))`, 1],
  ['D6:D<<E5>>', `=IF(B6="","",IFERROR(INDEX(Matematika!$C$7:$Z$<<E6>>,MATCH(B6,Matematika!$B$7:$B$<<E6>>,0),MATCH($C$3,Matematika!$C$5:$Y$5,0)+1),""))`, 1],
  ['E6:E<<E5>>', `=IF(D6="", "", IFERROR(VLOOKUP(D6, Matematika!$AA$4:$AB$54, 2, FALSE), "Materi Belum Terdaftar"))`],
  // P6: tahun ajaran dari Data Siswa!H4
  ['H3', `=IF(OR(C2="", C3=""), "Data Belum Lengkap/ Pilih Bulan", "Kelas " & C2 & " - Bulan " & C3 & " (" & SUBSTITUTE('Data Siswa'!$H$4, "-", "/") & ")")`],
  ['I24', `=H3`],
  ['I25', `=COUNTA(B6:B<<E5>>)`],
  ['I27', `=COUNTIF(D6:D<<E5>>,">"&C6)`],
  ['I28', `=COUNTIF(D6:D<<E5>>,"="&C6)`],
  ['I29', `=COUNTIF(D6:D<<E5>>,"<"&C6)`],
  ['I30', `=I27+I28`],
  ['J27', `=I27/I25`],
  ['J28', `=I28/I25`],
  ['J29', `=I29/I25`],
  ['J30', `=I30/I25`],
  // P5: MAX(D6:D20) -> D6:D(5+N)
  ['K26', `="Pada bulan " & $C$3 & ", sebanyak " & COUNTIF(D6:D<<E5>>, ">="&C6) & " siswa (" & TEXT(COUNTIF(D6:D<<E5>>, ">="&C6)/COUNTA(B6:B<<E5>>), "0%") & ") telah mencapai target pembelajaran matematika. Siswa dengan capaian tertinggi adalah " & INDEX(B6:B<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & " yang telah mencapai materi " & INDEX(E6:E<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & "."`, 1],
  ['P14', `=Matematika!AB17`],
];

const CB_PG_GRAFIK_TAHFIDZ = [
  ['A6:A<<E5>>', `=IF(B6="", "", ROW()-5)`],
  ['A<<T7>>', `=LET(tuntas,TEXT(COUNTIF(D6:D<<E5>>,">="&C6)/COUNTA(B6:B<<E5>>),"0%"),belum,COUNTIF(D6:D<<E5>>,"<"&C6),"Secara keseluruhan, progres Tahfidz bulan " & $C$3 & " menunjukkan tingkat ketuntasan sebesar " & tuntas & ". " & IF(belum=0,"Seluruh siswa telah mencapai target bulan ini. Pertahankan capaian hafalan siswa dan lanjutkan ke materi berikutnya.","Terdapat " & belum & " siswa yang belum mencapai target " & INDEX(Tahfidz!$AA$4:$AB$54,MATCH(C6,Tahfidz!$AA$4:$AA$54,0),2) & ". Perlu dilakukan pendampingan khusus bagi siswa yang capaiannya masih di bawah garis merah grafik."))`, 1],
  ['B6:B<<E5>>', `='Data Siswa'!C2`],
  ['C2', `='Data Siswa'!H2`],
  ['C6:C<<E5>>', `=IF(B6="","",IFERROR(INDEX(Tahfidz!$C$7:$Z$<<E6>>,MATCH(B6,Tahfidz!$B$7:$B$<<E6>>,0),MATCH($C$3,Tahfidz!$C$5:$Y$5,0)),""))`, 1],
  ['D6:D<<E5>>', `=IF(B6="","",IFERROR(INDEX(Tahfidz!$C$7:$Z$<<E6>>,MATCH(B6,Tahfidz!$B$7:$B$<<E6>>,0),MATCH($C$3,Tahfidz!$C$5:$Y$5,0)+1),""))`, 1],
  ['E6:E<<E5>>', `=IF(D6="","",IFERROR(VLOOKUP(D6,Tahfidz!$AA$4:$AB$54,2,FALSE),"Materi Belum Terdaftar"))`],
  // P6: tahun ajaran dari Data Siswa!H4
  ['H3', `=IF(OR(C2="", C3=""), "Data Belum Lengkap/ Pilih Bulan", "Kelas " & C2 & " - Bulan " & C3 & " (" & SUBSTITUTE('Data Siswa'!$H$4, "-", "/") & ")")`],
  ['I24', `=H3`],
  ['I25', `=COUNTA(B6:B<<E5>>)`],
  ['I27', `=COUNTIF(D6:D<<E5>>,">"&C6)`],
  ['I28', `=COUNTIF(D6:D<<E5>>,"="&C6)`],
  ['I29', `=COUNTIF(D6:D<<E5>>,"<"&C6)`],
  ['I30', `=I27+I28`],
  ['J27', `=I27/I25`],
  ['J28', `=I28/I25`],
  ['J29', `=I29/I25`],
  ['J30', `=I30/I25`],
  // P5: MAX(D6:D20) -> D6:D(5+N)
  ['K26', `="Pada bulan " & $C$3 & ", sebanyak " & COUNTIF(D6:D<<E5>>, ">="&C6) & " siswa (" & TEXT(COUNTIF(D6:D<<E5>>, ">="&C6)/COUNTA(B6:B<<E5>>), "0%") & ") telah mencapai target hafalan. Siswa dengan capaian tertinggi adalah " & INDEX(B6:B<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & " yang telah mencapai hafalan " & INDEX(E6:E<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & "."`, 1],
  // Legenda P13: di TK berupa teks milik template; operator TK jangan menulisnya (tanda legenda)
  ['P3:P27', `=Tahfidz!AB6`, 0, 'legenda'],
];

const CB_PG_GRAFIK_TAHSIN = [
  ['A6:A<<E5>>', `=IF(B6="", "", ROW()-5)`],
  ['A<<T7>>', `=LET(tuntas,TEXT(COUNTIF(D6:D<<E5>>,">="&C6)/COUNTA(B6:B<<E5>>),"0%"),belum,COUNTIF(D6:D<<E5>>,"<"&C6),"Secara keseluruhan, progres Tahsin bulan " & $C$3 & " menunjukkan tingkat ketuntasan sebesar " & tuntas & ". " & IF(belum=0,"Seluruh siswa telah mencapai target bulan ini. Pertahankan kualitas bacaan siswa dan lanjutkan ke materi berikutnya.","Terdapat " & belum & " siswa yang belum mencapai target materi " & IFERROR(INDEX(Tahsin!$AA$4:$AB$54,MATCH(C6,Tahsin!$AA$4:$AA$54,0),2),"yang ditentukan") & ". Perlu dilakukan pendampingan khusus agar kualitas bacaan siswa dapat meningkat."))`, 1],
  ['B6:B<<E5>>', `='Data Siswa'!C2`],
  ['C2', `='Data Siswa'!H2`],
  ['C6:C<<E5>>', `=IF(B6="","",IFERROR(INDEX(Tahsin!$C$7:$Z$<<E6>>,MATCH(B6,Tahsin!$B$7:$B$<<E6>>,0),MATCH($C$3,Tahsin!$C$5:$Y$5,0)),""))`, 1],
  ['D6:D<<E5>>', `=IF(B6="","",IFERROR(INDEX(Tahsin!$C$7:$Z$<<E6>>,MATCH(B6,Tahsin!$B$7:$B$<<E6>>,0),MATCH($C$3,Tahsin!$C$5:$Y$5,0)+1),""))`, 1],
  ['E6:E<<E5>>', `=IF(D6="","",IFERROR(VLOOKUP(D6,Tahsin!$AA$4:$AB$54,2,FALSE),"Materi Tahsin Belum Terdaftar"))`],
  // P6: tahun ajaran dari Data Siswa!H4
  ['H3', `=IF(OR(C2="", C3=""), "Data Belum Lengkap/ Pilih Bulan", "Kelas " & C2 & " - Bulan " & C3 & " (" & SUBSTITUTE('Data Siswa'!$H$4, "-", "/") & ")")`],
  ['H4', `='Grafik Tahfidz'!H4`],
  ['I24', `=H3`],
  ['I25', `=COUNTA(B6:B<<E5>>)`],
  ['I27', `=COUNTIF(D6:D<<E5>>,">"&C6)`],
  ['I28', `=COUNTIF(D6:D<<E5>>,"="&C6)`],
  ['I29', `=COUNTIF(D6:D<<E5>>,"<"&C6)`],
  ['I30', `=I27+I28`],
  ['J27', `=I27/I25`],
  ['J28', `=I28/I25`],
  ['J29', `=I29/I25`],
  ['J30', `=I30/I25`],
  ['K26', `="Pada bulan " & $C$3 & ", sebanyak " & COUNTIF(D6:D<<E5>>, ">="&C6) & " siswa (" & TEXT(COUNTIF(D6:D<<E5>>, ">="&C6)/COUNTA(B6:B<<E5>>), "0%") & ") telah mencapai target materi Tahsin. Siswa dengan capaian materi terjauh adalah " & TEXTJOIN(", ", TRUE, FILTER(B6:B<<E5>>, D6:D<<E5>>=MAX(D6:D<<E5>>))) & " yang telah sampai pada materi " & INDEX(E6:E<<E5>>, MATCH(MAX(D6:D<<E5>>), D6:D<<E5>>, 0)) & "."`],
  // Legenda poin Tahsin: ditulis juga untuk TK (P12: template TK dilengkapi pemilik)
  ['P3:P27', `=Tahsin!AB6`],
];

const CB_PG_GRAFIK_SISWA = [
  ['A19', `=IFERROR(LET(bulan,INDEX($B$6:$B$17,MAX(COUNT($C$6:$C$17),COUNT($D$6:$D$17),COUNT($E$6:$E$17),COUNT($F$6:$F$17),COUNT($G$6:$G$17),COUNT($H$6:$H$17),COUNT($I$6:$I$17),COUNT($J$6:$J$17))),tercapai,(C18>=D18)+(E18>=F18)+(G18>=H18)+(I18>=J18),"Berdasarkan data hingga bulan " & bulan & ", perkembangan Ananda " & $B$1 & " adalah sebagai berikut. Bahasa Indonesia: rata-rata capaian " & ROUND(C18,1) & " (target " & ROUND(D18,1) & "). Matematika: rata-rata capaian " & ROUND(E18,1) & " (target " & ROUND(F18,1) & "). Tahfidz: rata-rata capaian " & ROUND(G18,1) & " (target " & ROUND(H18,1) & "), poin tertinggi " & MAX(G6:G17) & ". Tahsin: rata-rata capaian " & ROUND(I18,1) & " (target " & ROUND(J18,1) & "), poin tertinggi " & MAX(I6:I17) & ". " & IF(tercapai=4,"Ananda telah mencapai target pada seluruh mata pelajaran dengan sangat baik.",IF(tercapai=0,"Ananda masih memerlukan bimbingan tambahan pada seluruh mata pelajaran untuk mencapai target.","Ananda telah mencapai target pada " & tercapai & " dari 4 mata pelajaran; perlu bimbingan tambahan pada mata pelajaran lainnya."))), "Menunggu data diinput...")`, 1],
  ['B2', `='Data Siswa'!H2`],
  ['C6:C17', `=IF($B$1="","",IFERROR(IF(INDEX('B. Indonesia'!$C$7:$Z$<<E6>>,MATCH($B$1,'B. Indonesia'!$B$7:$B$<<E6>>,0),MATCH($B6,'B. Indonesia'!$C$5:$Y$5,0)+1)=0,"",INDEX('B. Indonesia'!$C$7:$Z$<<E6>>,MATCH($B$1,'B. Indonesia'!$B$7:$B$<<E6>>,0),MATCH($B6,'B. Indonesia'!$C$5:$Y$5,0)+1)),""))`, 1],
  ['C18', `=IFERROR(AVERAGEIF(C6:C17, "<>0"), "")`],
  ['D6:D17', `=IF($B$1="","",IFERROR(IF(INDEX('B. Indonesia'!$C$7:$Z$<<E6>>,MATCH($B$1,'B. Indonesia'!$B$7:$B$<<E6>>,0),MATCH($B6,'B. Indonesia'!$C$5:$Y$5,0))=0,"",INDEX('B. Indonesia'!$C$7:$Z$<<E6>>,MATCH($B$1,'B. Indonesia'!$B$7:$B$<<E6>>,0),MATCH($B6,'B. Indonesia'!$C$5:$Y$5,0))),""))`, 1],
  ['D18', `=IFERROR(AVERAGEIF(D6:D17, "<>0"), "")`],
  ['E6:E17', `=IF($B$1="","",IFERROR(IF(INDEX(Matematika!$C$7:$Z$<<E6>>,MATCH($B$1,Matematika!$B$7:$B$<<E6>>,0),MATCH($B6,Matematika!$C$5:$Y$5,0)+1)=0,"",INDEX(Matematika!$C$7:$Z$<<E6>>,MATCH($B$1,Matematika!$B$7:$B$<<E6>>,0),MATCH($B6,Matematika!$C$5:$Y$5,0)+1)),""))`, 1],
  ['E18', `=IFERROR(AVERAGEIF(E6:E17, "<>0"), "")`],
  ['F6:F17', `=IF($B$1="","",IFERROR(IF(INDEX(Matematika!$C$7:$Z$<<E6>>,MATCH($B$1,Matematika!$B$7:$B$<<E6>>,0),MATCH($B6,Matematika!$C$5:$Y$5,0))=0,"",INDEX(Matematika!$C$7:$Z$<<E6>>,MATCH($B$1,Matematika!$B$7:$B$<<E6>>,0),MATCH($B6,Matematika!$C$5:$Y$5,0))),""))`, 1],
  ['F18', `=IFERROR(AVERAGEIF(F6:F17, "<>0"), "")`],
  ['G6:G17', `=IF($B$1="","",IFERROR(IF(INDEX(Tahfidz!$C$7:$Z$<<E6>>,MATCH($B$1,Tahfidz!$B$7:$B$<<E6>>,0),MATCH($B6,Tahfidz!$C$5:$Y$5,0)+1)=0,"",INDEX(Tahfidz!$C$7:$Z$<<E6>>,MATCH($B$1,Tahfidz!$B$7:$B$<<E6>>,0),MATCH($B6,Tahfidz!$C$5:$Y$5,0)+1)),""))`, 1],
  ['G18', `=IFERROR(AVERAGEIF(G6:G17, "<>0"), "")`],
  ['H6:H17', `=IF($B$1="","",IFERROR(IF(INDEX(Tahfidz!$C$7:$Z$<<E6>>,MATCH($B$1,Tahfidz!$B$7:$B$<<E6>>,0),MATCH($B6,Tahfidz!$C$5:$Y$5,0))=0,"",INDEX(Tahfidz!$C$7:$Z$<<E6>>,MATCH($B$1,Tahfidz!$B$7:$B$<<E6>>,0),MATCH($B6,Tahfidz!$C$5:$Y$5,0))),""))`, 1],
  ['H18', `=IFERROR(AVERAGEIF(H6:H17, "<>0"), "")`],
  ['I6:I17', `=IF($B$1="","",IFERROR(IF(INDEX(Tahsin!$C$7:$Z$<<E6>>,MATCH($B$1,Tahsin!$B$7:$B$<<E6>>,0),MATCH($B6,Tahsin!$C$5:$Y$5,0)+1)=0,"",INDEX(Tahsin!$C$7:$Z$<<E6>>,MATCH($B$1,Tahsin!$B$7:$B$<<E6>>,0),MATCH($B6,Tahsin!$C$5:$Y$5,0)+1)),""))`, 1],
  ['I18', `=IFERROR(AVERAGEIF(I6:I17, "<>0"), "")`],
  ['J6:J17', `=IF($B$1="","",IFERROR(IF(INDEX(Tahsin!$C$7:$Z$<<E6>>,MATCH($B$1,Tahsin!$B$7:$B$<<E6>>,0),MATCH($B6,Tahsin!$C$5:$Y$5,0))=0,"",INDEX(Tahsin!$C$7:$Z$<<E6>>,MATCH($B$1,Tahsin!$B$7:$B$<<E6>>,0),MATCH($B6,Tahsin!$C$5:$Y$5,0))),""))`, 1],
  ['J18', `=IFERROR(AVERAGEIF(J6:J17, "<>0"), "")`],
];

const CB_REKAP_PG_AWAL = [
  ['A2', `=IF(ISBLANK($E$2:$E$<<R>>), "", 'Data Siswa'!$H$4)`, 1],
  ['B2', `=IF(ISBLANK($E$2:$E$<<R>>), "", 'Data Siswa'!$H$2)`, 1],
  ['C2', `=IF(ISBLANK($E$2:$E$<<R>>), "", 'Data Siswa'!$H$3)`, 1],
];
const CB_REKAP_PG_AKHIR = [
  ['I2:I<<R>>', `=IF($E2="","",IFERROR(INDEX('B. Indonesia'!$C$7:$Z$<<E6>>,MATCH($E2,'B. Indonesia'!$B$7:$B$<<E6>>,0),MATCH($H2,'B. Indonesia'!$C$5:$Y$5,0)),""))`, 1],
  ['J2:J<<R>>', `=IF($E2="","",IFERROR(INDEX('B. Indonesia'!$C$7:$Z$<<E6>>,MATCH($E2,'B. Indonesia'!$B$7:$B$<<E6>>,0),MATCH($H2,'B. Indonesia'!$C$5:$Y$5,0)+1),""))`, 1],
  ['K2:K<<R>>', `=IF($E2="","",IFERROR(INDEX(Matematika!$C$7:$Z$<<E6>>,MATCH($E2,Matematika!$B$7:$B$<<E6>>,0),MATCH($H2,Matematika!$C$5:$Y$5,0)),""))`, 1],
  ['L2:L<<R>>', `=IF($E2="","",IFERROR(INDEX(Matematika!$C$7:$Z$<<E6>>,MATCH($E2,Matematika!$B$7:$B$<<E6>>,0),MATCH($H2,Matematika!$C$5:$Y$5,0)+1),""))`, 1],
  ['M2:M<<R>>', `=IF($E2="","",IFERROR(INDEX(Tahfidz!$C$7:$Z$<<E6>>,MATCH($E2,Tahfidz!$B$7:$B$<<E6>>,0),MATCH($H2,Tahfidz!$C$5:$Y$5,0)),""))`, 1],
  ['N2:N<<R>>', `=IF($E2="","",IFERROR(INDEX(Tahfidz!$C$7:$Z$<<E6>>,MATCH($E2,Tahfidz!$B$7:$B$<<E6>>,0),MATCH($H2,Tahfidz!$C$5:$Y$5,0)+1),""))`, 1],
  ['O2:O<<R>>', `=IF($E2="","",IFERROR(INDEX(Tahsin!$C$7:$Z$<<E6>>,MATCH($E2,Tahsin!$B$7:$B$<<E6>>,0),MATCH($H2,Tahsin!$C$5:$Y$5,0)),""))`, 1],
  ['P2:P<<R>>', `=IF($E2="","",IFERROR(INDEX(Tahsin!$C$7:$Z$<<E6>>,MATCH($E2,Tahsin!$B$7:$B$<<E6>>,0),MATCH($H2,Tahsin!$C$5:$Y$5,0)+1),""))`, 1],
];  // P9: R1 (=FORMULATEXT(#REF!)) sisa template TIDAK ditulis

const CB_PG = {
  'B. Indonesia': CB_PG_SISWA,
  'Matematika': CB_PG_SISWA,
  'Tahfidz': CB_PG_SISWA,
  'Tahsin': CB_PG_SISWA,
  'Grafik B. Indo': CB_PG_GRAFIK_B_INDO,
  'Grafik Mtk': CB_PG_GRAFIK_MTK,
  'Grafik Tahfidz': CB_PG_GRAFIK_TAHFIDZ,
  'Grafik Tahsin': CB_PG_GRAFIK_TAHSIN,
  'Grafik Siswa': CB_PG_GRAFIK_SISWA,
  'Rekap Kelas': function (N) { return cbRekapKelas(N, 'PG'); },
};

/* ===================================================================
   Objek non-rumus yang bergantung pada N (rencana 4.3.4)
   =================================================================== */

/** Rentang seri grafik, dalam penulisan fixture: 'Sheet'!$B$7:$B$31. */
function cbRentangGrafik(sheet, rentang) {
  return "'" + sheet + "'!" + rentang.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2');
}

const CB_GRAFIK_SD = [
  // P7: rentang Grafik Tahfidz/Tahsin template 26 baris (B6:B31) untuk 25 siswa; di sini 5+N.
  ['Grafik 3 Mapel', ['B7:B<<E6>>', 'C5:C6', 'C7:C<<E6>>', 'D5:D6', 'D7:D<<E6>>', 'E5:E6', 'E7:E<<E6>>', 'F5:F6', 'F7:F<<E6>>']],
  ['Grafik Tahfidz', ['B6:B<<E5>>', 'C5', 'C6:C<<E5>>', 'D5', 'D6:D<<E5>>']],
  ['Grafik Tahsin', ['B6:B<<E5>>', 'C5', 'C6:C<<E5>>', 'D5', 'D6:D<<E5>>']],
];

// Sumber: fixture TK (satu-satunya fixture keluarga PG yang memuat rentang seri).
const CB_GRAFIK_PG = ['Grafik B. Indo', 'Grafik Mtk', 'Grafik Tahfidz', 'Grafik Tahsin'].map(function (s) {
  return [s, ['B6:B<<E5>>', 'C5', 'C6:C<<E5>>', 'D5', 'D6:D<<E5>>']];
});

const CB_VALIDASI = [
  // P8 (PG: template memuat Tahfidz2!), P3 (SD): daftar nama mengikuti 6+N.
  ['Grafik Siswa', 'B1', 'list', 'Tahfidz!$B$7:$B$<<E6>>'],
];

/**
 * Sel NILAI (bukan rumus) yang ikut cetak biru. Label tabel sebaran P11: sama persis
 * dengan RENTANG di lib/statistik.js (tanda pisah en, U+2013). Hanya SD.
 */
const CB_NILAI_SD = [
  ['Grafik 3 Mapel', 'H29', '< 70'],
  ['Grafik 3 Mapel', 'H30', '70\u201379'],
  ['Grafik 3 Mapel', 'H31', '80\u201389'],
  ['Grafik 3 Mapel', 'H32', '90\u201398'],
  ['Grafik 3 Mapel', 'H33', '99\u2013100'],
];

/**
 * Blok bawah lembar grafik yang DIPINDAH (Range.moveTo, rencana 4.2) saat N > 25:
 * [sheet, rentang pada tata letak 25 baris]. Tujuannya baris 7+T (T = max(N, 25)).
 * Operator Google (Fase 2) memindahkannya; di sini hanya datanya.
 */
const CB_BLOK_BAWAH_SD = [
  ['Grafik 3 Mapel', 'A32:F36'],
  ['Grafik Tahfidz', 'A32:J33'],
  ['Grafik Tahsin', 'A32:J33'],
];
const CB_BLOK_BAWAH_PG = ['Grafik B. Indo', 'Grafik Mtk', 'Grafik Tahfidz', 'Grafik Tahsin'].map(function (s) {
  return [s, 'A32:J33'];
});

const CB_FORMAT_BERSYARAT_SD = [
  ['B. Indonesia', ['F7:<<Z>>198', '<<Z6>>7:<<Z6>>198']],
  ['Matematika', ['F7:<<Z>>198', '<<Z6>>7:<<Z6>>198']],
  ['IPA', ['F7:<<Z>>198', '<<Z6>>7:<<Z6>>198']],
];

/* ===================================================================
   Pembangun
   =================================================================== */

function cbParameter(N, kunci) {
  const T = Math.max(N, KAPASITAS_DASAR);
  const p = {
    N1: N + 1, E5: 5 + N, E6: 6 + N, R: 1 + 12 * N,
    T7: 7 + T, T8: 8 + T, T9: 9 + T,
  };
  if (kunci === 'SD') {
    p.Z = hurufKolom(5 + N);
    for (let i = 1; i <= 6; i++) p['Z' + i] = hurufKolom(5 + N + i);
  }
  return { p: p, T: T };
}

/** Mengurai satu tabel sheet menjadi entri per sel. */
function cbUraiEntri(sheet, entriTabel, p, hasil) {
  entriTabel.forEach(function (e) {
    const rentang = cbIsiToken(e[0], p);
    const rumus = cbIsiToken(e[1], p);
    const sel = cbUraiSel(rentang);
    for (let b = sel.b1; b <= sel.b2; b++) {
      for (let k = sel.k1; k <= sel.k2; k++) {
        const item = {
          sheet: sheet,
          sel: hurufKolom(k) + b,
          rumus: geserRumus(rumus, b - sel.b1, k - sel.k1),
          larik: !!e[2],
        };
        if (e[3]) item.tanda = e[3];
        hasil.push(item);
      }
    }
  });
}

/** Tabel Rekap Kelas, termasuk 12 blok bulan. */
function cbRekapKelas(N, kunci) {
  const e = kunci === 'SD' ? CB_REKAP_SD_AWAL.slice() : CB_REKAP_PG_AWAL.slice();
  for (let b = 0; b < 12; b++) {
    const baris = 2 + b * N;
    e.push(['D' + baris, CB_REKAP_D]);
    e.push(['H' + baris, CB_REKAP_H.replace('<<BULAN>>', NAMA_BULAN_REKAP[b]), 1]);
  }
  return e.concat(kunci === 'SD' ? CB_REKAP_SD_AKHIR : CB_REKAP_PG_AKHIR);
}

/**
 * Cetak biru satu file kelas.
 *
 *   jenjang  'SD', 'PG', atau 'TK' (TK memakai cetak biru PG, rencana 2.2)
 *   N        kapasitas: MIN_KAPASITAS..MAKS_KAPASITAS
 *
 * Mengembalikan:
 *   rumus            [{sheet, sel, rumus, larik, tanda?}] satu entri per sel; rumus tanpa
 *                    pembungkus ARRAYFORMULA, larik:true = tulis dengan pembungkus
 *                    (rumusUntukTulis). tanda:'legenda' = legenda Grafik Tahfidz P3:P27 yang
 *                    di TK adalah teks milik template (P13): jangan ditimpa pada TK.
 *                    Legenda Grafik Tahsin P24:P26 (P12) DITULIS juga untuk TK.
 *   nilai            [{sheet, sel, nilai}] sel berisi NILAI (SD: label tabel sebaran H29:H33)
 *   blokBawah        [{sheet, rentang25, barisTujuan}] blok yang dipindah moveTo saat N > 25;
 *                    barisTujuan = 7+T (N <= 25: 32, tidak ada yang pindah)
 *   grafik           [{sheet, rentang: ["'Sheet'!$B$7:$B$31", ...]}]
 *   validasi         [{sheet, sel, tipe, formula1}]
 *   formatBersyarat  [{sheet, sqref: [...]}]
 *   N, T, R, kunci, kolomSiswaAkhir, kolomRingkas  (dua terakhir hanya SD)
 */
function cetakBiru(jenjang, N) {
  const kunci = jenjang === 'TK' ? 'PG' : jenjang;
  if (kunci !== 'SD' && kunci !== 'PG') {
    throw new Error('Jenjang tidak dikenal untuk cetak biru: ' + jenjang + " (hanya 'SD', 'PG', 'TK')");
  }
  if (!Number.isInteger(N) || N < MIN_KAPASITAS || N > MAKS_KAPASITAS) {
    throw new Error('Kapasitas N harus bilangan bulat ' + MIN_KAPASITAS + '..' + MAKS_KAPASITAS + ', diterima: ' + N);
  }
  const par = cbParameter(N, kunci);
  const p = par.p;
  const tabel = kunci === 'SD' ? CB_SD : CB_PG;
  const rumus = [];
  Object.keys(tabel).forEach(function (sheet) {
    const t = tabel[sheet];
    cbUraiEntri(sheet, typeof t === 'function' ? t(N) : t, p, rumus);
  });
  const grafik = (kunci === 'SD' ? CB_GRAFIK_SD : CB_GRAFIK_PG).map(function (g) {
    return { sheet: g[0], rentang: g[1].map(function (r) { return cbRentangGrafik(g[0], cbIsiToken(r, p)); }) };
  });
  const validasi = CB_VALIDASI.map(function (v) {
    return { sheet: v[0], sel: v[1], tipe: v[2], formula1: cbIsiToken(v[3], p) };
  });
  const formatBersyarat = kunci === 'SD' ? CB_FORMAT_BERSYARAT_SD.map(function (f) {
    return { sheet: f[0], sqref: f[1].map(function (r) { return cbIsiToken(r, p); }) };
  }) : [];
  const nilai = kunci === 'SD' ? CB_NILAI_SD.map(function (v) {
    return { sheet: v[0], sel: v[1], nilai: v[2] };
  }) : [];
  const blokBawah = (kunci === 'SD' ? CB_BLOK_BAWAH_SD : CB_BLOK_BAWAH_PG).map(function (b) {
    return { sheet: b[0], rentang25: b[1], barisTujuan: 7 + par.T };
  });
  const hasil = {
    kunci: kunci, jenjang: jenjang, N: N, T: par.T, R: p.R,
    rumus: rumus, nilai: nilai, grafik: grafik, validasi: validasi, formatBersyarat: formatBersyarat,
    blokBawah: blokBawah,
  };
  if (kunci === 'SD') {
    hasil.kolomSiswaAkhir = p.Z;
    hasil.kolomRingkas = [p.Z1, p.Z2, p.Z3, p.Z4, p.Z5, p.Z6];
  }
  return hasil;
}

/* ===================================================================
   Beda SENGAJA antara fixture N=25 dan cetak biru (uji golden)
   =================================================================== */

/**
 * Setiap entri WAJIB menyebut kode perbaikannya (P1-P13, rencana bagian 3).
 *
 *   kode     'P1'..'P13'
 *   jenjang  daftar jenjang yang diuji golden: 'SD', 'PG', 'TK'
 *   objek    'rumus' | 'grafik' | 'validasi'
 *   sheet    nama sheet
 *   sel      rentang (objek 'rumus'), atau daftar seri 'B6:B31' dst. (objek 'grafik'),
 *            atau sel validasi
 *   jenis    'beda'  fixture dan cetak biru sama-sama punya, isinya berbeda
 *            'hapus' fixture punya, cetak biru TIDAK menulisnya
 *            'tambah' cetak biru punya, fixture tidak
 *   ket      satu kalimat alasan
 */
const PENGECUALIAN_GOLDEN = [
  { kode: 'P1', jenjang: ['SD'], objek: 'rumus', sheet: 'Rekap Kelas', sel: 'J100:L100', jenis: 'beda',
    ket: 'Rujukan $E994/$H994 diganti baris sendiri ($E100/$H100).' },
  { kode: 'P2', jenjang: ['SD'], objek: 'rumus', sheet: 'Grafik Siswa', sel: 'C6:E17', jenis: 'beda',
    ket: 'Rentang nilai berhenti di baris 100; diperlebar ke 994 seperti Rekap Kelas.' },
  { kode: 'P3', jenjang: ['SD'], objek: 'rumus', sheet: 'Grafik Siswa', sel: 'G6:G17', jenis: 'beda',
    ket: 'Capaian Tahfidz memakai baris 7..30 (24 siswa); diganti 6+N.' },
  { kode: 'P3', jenjang: ['SD'], objek: 'rumus', sheet: 'Grafik Siswa', sel: 'I6:I17', jenis: 'beda',
    ket: 'Capaian Tahsin memakai baris 7..30 (24 siswa); diganti 6+N.' },
  { kode: 'P4', jenjang: ['SD'], objek: 'rumus', sheet: 'Grafik 3 Mapel', sel: 'H35', jenis: 'beda',
    ket: 'Kalimat siswa terbaik memakai 15 baris ($B$7:$B$21); diganti 6+N.' },
  { kode: 'P5', jenjang: ['SD'], objek: 'rumus', sheet: 'Grafik Tahfidz', sel: 'K26', jenis: 'beda',
    ket: 'MATCH(MAX(D6:D20), D6:D30) tidak sebaris; keduanya D6:D(5+N).' },
  { kode: 'P5', jenjang: ['PG','TK'], objek: 'rumus', sheet: 'Grafik B. Indo', sel: 'K26', jenis: 'beda',
    ket: 'Cacat yang sama dengan SD (MAX(D6:D20)); diperbaiki di PG/TK juga.' },
  { kode: 'P5', jenjang: ['PG','TK'], objek: 'rumus', sheet: 'Grafik Mtk', sel: 'K26', jenis: 'beda',
    ket: 'Cacat yang sama dengan SD (MAX(D6:D20)); diperbaiki di PG/TK juga.' },
  { kode: 'P5', jenjang: ['PG','TK'], objek: 'rumus', sheet: 'Grafik Tahfidz', sel: 'K26', jenis: 'beda',
    ket: 'Cacat yang sama dengan SD (MAX(D6:D20)); diperbaiki di PG/TK juga.' },
  { kode: 'P6', jenjang: ['SD'], objek: 'rumus', sheet: 'Grafik 3 Mapel', sel: 'H3', jenis: 'beda',
    ket: 'Tahun ajaran "(2026/2027)" mati diganti SUBSTITUTE(Data Siswa!H4).' },
  { kode: 'P6', jenjang: ['SD'], objek: 'rumus', sheet: 'Grafik Tahfidz', sel: 'H3', jenis: 'beda',
    ket: 'Tahun ajaran "(2026/2027)" mati diganti SUBSTITUTE(Data Siswa!H4).' },
  { kode: 'P6', jenjang: ['SD'], objek: 'rumus', sheet: 'Grafik Tahsin', sel: 'H3', jenis: 'beda',
    ket: 'Tahun ajaran "(2026/2027)" mati diganti SUBSTITUTE(Data Siswa!H4).' },
  { kode: 'P6', jenjang: ['PG','TK'], objek: 'rumus', sheet: 'Grafik B. Indo', sel: 'H3', jenis: 'beda',
    ket: 'Tahun ajaran "(2026/2027)" mati diganti SUBSTITUTE(Data Siswa!H4).' },
  { kode: 'P6', jenjang: ['PG','TK'], objek: 'rumus', sheet: 'Grafik Mtk', sel: 'H3', jenis: 'beda',
    ket: 'Tahun ajaran "(2026/2027)" mati diganti SUBSTITUTE(Data Siswa!H4).' },
  { kode: 'P6', jenjang: ['PG','TK'], objek: 'rumus', sheet: 'Grafik Tahfidz', sel: 'H3', jenis: 'beda',
    ket: 'Tahun ajaran "(2026/2027)" mati diganti SUBSTITUTE(Data Siswa!H4).' },
  { kode: 'P6', jenjang: ['PG','TK'], objek: 'rumus', sheet: 'Grafik Tahsin', sel: 'H3', jenis: 'beda',
    ket: 'Tahun ajaran "(2026/2027)" mati diganti SUBSTITUTE(Data Siswa!H4).' },
  { kode: 'P7', jenjang: ['SD'], objek: 'grafik', sheet: 'Grafik Tahfidz', sel: ['B6:B31', 'C6:C31', 'D6:D31'], jenis: 'beda',
    ket: 'Seri grafik 26 baris untuk 25 siswa; diganti B6:B(5+N), dst.' },
  { kode: 'P7', jenjang: ['SD'], objek: 'grafik', sheet: 'Grafik Tahsin', sel: ['B6:B31', 'C6:C31', 'D6:D31'], jenis: 'beda',
    ket: 'Seri grafik 26 baris untuk 25 siswa; diganti B6:B(5+N), dst.' },
  { kode: 'P7', jenjang: ['TK'], objek: 'grafik', sheet: 'Grafik B. Indo', sel: ['B6:B31', 'C6:C31', 'D6:D31'], jenis: 'beda',
    ket: 'Seri grafik 26 baris untuk 25 siswa. Hanya fixture TK memuat rentang seri PG-keluarga.' },
  { kode: 'P7', jenjang: ['TK'], objek: 'grafik', sheet: 'Grafik Mtk', sel: ['B6:B31', 'C6:C31', 'D6:D31'], jenis: 'beda',
    ket: 'Seri grafik 26 baris untuk 25 siswa. Hanya fixture TK memuat rentang seri PG-keluarga.' },
  { kode: 'P7', jenjang: ['TK'], objek: 'grafik', sheet: 'Grafik Tahfidz', sel: ['B6:B31', 'C6:C31', 'D6:D31'], jenis: 'beda',
    ket: 'Seri grafik 26 baris untuk 25 siswa. Hanya fixture TK memuat rentang seri PG-keluarga.' },
  { kode: 'P7', jenjang: ['TK'], objek: 'grafik', sheet: 'Grafik Tahsin', sel: ['B6:B31', 'C6:C31', 'D6:D31'], jenis: 'beda',
    ket: 'Seri grafik 26 baris untuk 25 siswa. Hanya fixture TK memuat rentang seri PG-keluarga.' },
  { kode: 'P8', jenjang: ['PG'], objek: 'validasi', sheet: 'Grafik Siswa', sel: 'B1', jenis: 'beda',
    ket: 'Sumber dropdown Tahfidz2!$B$7:$B$31 (sheet tidak ada); diganti Tahfidz!$B$7:$B$(6+N). Di TK sudah benar.' },
  { kode: 'P9', jenjang: ['PG','TK'], objek: 'rumus', sheet: 'Rekap Kelas', sel: 'R1', jenis: 'hapus',
    ket: '=FORMULATEXT(#REF!) sisa template; tidak ditulis.' },
  { kode: 'P10', jenjang: ['SD'], objek: 'rumus', sheet: 'B. Indonesia', sel: 'AG8:AH8', jenis: 'beda',
    ket: 'AG8/AH8 berbungkus IFERROR; diseragamkan dengan AG7/AH7 (hasil sama).' },
  { kode: 'P10', jenjang: ['SD'], objek: 'rumus', sheet: 'Rekap Kelas', sel: 'N2:N301', jenis: 'beda',
    ket: 'Rujukan E2 tanpa $; diseragamkan menjadi $E2 seperti kolom lain.' },
  { kode: 'P11', jenjang: ['SD'], objek: 'rumus', sheet: 'Grafik 3 Mapel', sel: 'I29:K33', jenis: 'beda',
    ket: 'Tabel sebaran disamakan dengan dasbor (disetujui pemilik, rencana 3.4).' },
  { kode: 'P12', jenjang: ['TK'], objek: 'rumus', sheet: 'Grafik Tahsin', sel: 'P24:P26', jenis: 'tambah',
    ket: 'Legenda poin 22-24 kosong di fixture TK; cetak biru menulisnya untuk TK juga (template TK dibetulkan pemilik).' },
  { kode: 'P13', jenjang: ['TK'], objek: 'rumus', sheet: 'Grafik Tahfidz', sel: 'P3:P27', jenis: 'tambah',
    ket: 'Legenda Tahfidz TK berupa teks ketikan milik template; cetak biru PG berisi rumus. Operator TK jangan menulisnya (tanda legenda), hanya Grafik Tahfidz P3:P27.' },
];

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

/* ===================================================================
   ===== BAGIAN B (Fase 2): OPERATOR GOOGLE =====
   ===================================================================
 *
 * Mulai di sini kode MEMAKAI layanan Google (SpreadsheetApp, DriveApp,
 * LockService, PropertiesService), hanya di dalam fungsi: tidak ada layanan
 * yang disentuh saat berkas dimuat. Bagian A di atas tetap murni.
 *
 * Fungsi utama (rencana 4.4):
 *   sesuaikanKapasitas(ss, jenjang, Nlama, Nbaru, {fileBaru})   inti, idempoten
 *   bacaKapasitasFile(ss)               N dari isi file itu sendiri
 *   periksaRumusFile(ss, jenjang, N?)   audit satu file (hanya membaca)
 *   buatCadangan(idFile)                salinan ke "Cadangan SiPaGi/<yyyy-mm-dd>"
 *   buatFileKelas(daftarKelas, opsi)    salin template, sesuaikan, tulis identitas
 *   perbesarKapasitas(daftar, opsi)     kapasitas hanya naik
 *   periksaRumus(daftar, opsi)          audit banyak file (hanya membaca)
 *   perbaikiRumus(daftar, opsi)         tulis ulang rumus menyimpang
 *   isiDataContoh(ss, jenjang, opsi)    hanya file berawalan "UJI - "
 *   jalankanGerbangG()                  Gerbang G: dijalankan pemilik dari editor Apps Script (tanpa menu);
 *                                       konfigurasi dari Script Properties; laporan di sheet "Laporan Gerbang G"
 *
 * FASE 3 (di bagian paling bawah berkas ini): sheet Pengaturan dan submenu Pemasangan.
 *   siapkanPengaturan()                  membuat sheet Pengaturan (menolak menimpa yang sudah berisi)
 *   buatFileKelasDariPengaturan()        Buat File Kelas dari bagian B Pengaturan; ID File ditulis balik
 *   perbesarKapasitasDariPengaturan()    ke N > 25 ditolak selama Mode Master = IMPORTRANGE
 *   periksaRumusDariPengaturan(), perbaikiRumusDariPengaturan()
 *   pasangKunciSinkron()                 APP_URL dan SYNC_SECRET ke Script Properties (nilai tidak pernah tampil)
 *   menuPemasangan_(ui)                  submenu untuk onOpen di sync.js / sync-pg.js
 *
 * Aturan (rencana 2.4 dan 4.2) yang dijaga di sini:
 *   - tidak pernah hideRows / insertCells / insertRows / deleteRows di tengah sheet.
 *     Satu-satunya penambahan baris/kolom di luar insertColumnsAfter/deleteColumns
 *     kolom siswa SD adalah memperpanjang UJUNG sheet (insertRowsAfter di baris
 *     terakhir) bila kisi terlalu pendek; itu tidak menggeser isi apa pun.
 *   - blok bawah lembar grafik dipindah dengan Range.moveTo (4.2); tujuan harus
 *     kosong, bila tidak berhenti dengan galat SEBELUM mengubah apa pun.
 *   - sesudah operasi struktur: flush(), lalu SELURUH rumus, nilai, rentang
 *     grafik, validasi, dan format bersyarat ditulis ulang dari cetakBiru().
 *     Penyesuaian rujukan otomatis Google tidak pernah dijadikan sandaran.
 *   - sel input guru dan kolom Q ke kanan Rekap Kelas tidak pernah ditimpa.
 *   - WILAYAH BARU HARUS KOSONG (QC Fase 2): sel yang baru ditulis cetak biru Nbaru dan bukan sel cetak biru Nlama
 *     (setelah operasi struktur) harus kosong; bila tidak, galat sebelum cadangan/perubahan (pmPeriksaWilayahBaru).
 *   - perbaikiRumus menghapus rumus asing di wilayah lama setelah cadangan dan konfirmasi; periksaRumus hanya melaporkan.
 *   - pengaman sel/validasi isian file kelas (4.9) adalah Fase 5 dan BELUM ada di sini.
 * =================================================================== */

const PM_BATAS_MULAI_MS = 5 * 60 * 1000;   // tidak memulai unit baru setelah 5 menit (batas Apps Script 6 menit)
const PM_KUNCI_TUNGGU_MS = 30000;          // tunggu kunci dokumen paling lama 30 detik
const PM_AWALAN_PROGRES = 'PEMASANGAN_PROGRES_';
const PM_AWALAN_UJI = 'UJI - ';
const PM_FOLDER_CADANGAN = 'Cadangan SiPaGi';
const PM_SHEET_SISWA = 'Data Siswa';
const PM_MAPEL_SD = ['B. Indonesia', 'Matematika', 'IPA'];
const PM_KOLOM_SISWA_AWAL = 6;             // kolom F: siswa pertama di sheet mapel SD
const PM_BARIS_MAPEL_AKHIR = BARIS_MAPEL_SD_AKHIR;

/** Baris siswa yang diperpanjang bila N > 25: [sheet, kolomAwal, kolomAkhir, baris data pertama - 1]. */
const PM_FORMAT_BARIS = {
  SD: [
    [PM_SHEET_SISWA, 1, 5, 1], ['Tahfidz', 1, 14, 6], ['Tahsin', 1, 14, 6],
    ['Grafik 3 Mapel', 1, 6, 6], ['Grafik Tahfidz', 1, 5, 5], ['Grafik Tahsin', 1, 5, 5],
  ],
  PG: [
    [PM_SHEET_SISWA, 1, 5, 1],
    ['B. Indonesia', 1, 26, 6], ['Matematika', 1, 26, 6], ['Tahfidz', 1, 26, 6], ['Tahsin', 1, 26, 6],
    ['Grafik B. Indo', 1, 5, 5], ['Grafik Mtk', 1, 5, 5], ['Grafik Tahfidz', 1, 5, 5], ['Grafik Tahsin', 1, 5, 5],
  ],
};

let pmKunciAktif = false;   // kunci sudah dipegang dalam eksekusi ini (operasi bersarang tidak menunggu dirinya sendiri)

/* -------------------------------------------------------------------
   Dasar kecil
   ------------------------------------------------------------------- */

function pmKunciJenjang(jenjang) {
  const k = jenjang === 'TK' ? 'PG' : jenjang;
  if (k !== 'SD' && k !== 'PG') throw new Error("Jenjang tidak dikenal: " + jenjang + " (hanya 'SD', 'PG', 'TK')");
  return k;
}

function pmSheet(ss, nama) {
  const s = ss.getSheetByName(nama);
  if (!s) throw new Error('Sheet "' + nama + '" tidak ditemukan di file ini');
  return s;
}

function pmA1(k, b) { return hurufKolom(k) + b; }

function pmSekarang(opsi) {
  return opsi && typeof opsi.sekarang === 'function' ? opsi.sekarang() : new Date().getTime();
}

/** yyyy-mm-dd dan HH.mm menurut WIB (UTC+7), tanpa layanan Utilities. */
function pmTanggalWaktu(ms) {
  const iso = new Date(ms + 7 * 3600 * 1000).toISOString();
  return { tanggal: iso.slice(0, 10), jam: iso.slice(11, 16).replace(':', '.') };
}

function pmDenganKunci(fn) {
  if (pmKunciAktif) return fn();
  const kunci = LockService.getDocumentLock() || LockService.getScriptLock();
  if (!kunci.tryLock(PM_KUNCI_TUNGGU_MS)) {
    throw new Error('Operasi lain sedang berjalan: kunci tidak didapat dalam 30 detik. Tidak ada yang diubah.');
  }
  pmKunciAktif = true;
  try {
    return fn();
  } finally {
    pmKunciAktif = false;
    kunci.releaseLock();
  }
}

/** Keluarga file menurut sheet yang ada: 'SD' (Grafik 3 Mapel), 'PG' (Grafik B. Indo), atau null. */
function pmKeluargaFile(ss) {
  if (ss.getSheetByName('Grafik 3 Mapel')) return 'SD';
  if (ss.getSheetByName('Grafik B. Indo')) return 'PG';
  return null;
}

/* -------------------------------------------------------------------
   Membaca kapasitas dari file itu sendiri (4.4 bacaKapasitasFile)
   ------------------------------------------------------------------- */

/**
 * N dari isi file, BUKAN dari Pengaturan.
 *   SD: akhir rentang TRANSPOSE('Data Siswa'!D2:D<N+1>) di 'B. Indonesia'!F5.
 *   PG/TK: jumlah baris berurutan dari A7 yang berisi rumus di 'B. Indonesia'.
 */
function bacaKapasitasFile(ss) {
  const keluarga = pmKeluargaFile(ss);
  if (!keluarga) throw new Error('File ini bukan file kelas SiPaGi (sheet Grafik 3 Mapel / Grafik B. Indo tidak ada)');
  const sh = pmSheet(ss, 'B. Indonesia');
  if (keluarga === 'SD') {
    const f = String(sh.getRange('F5').getFormula() || '');
    const m = /'Data Siswa'!\$?D\$?2:\$?D\$?(\d+)/.exec(f);
    if (!m) throw new Error("Kapasitas SD tidak terbaca: 'B. Indonesia'!F5 bukan TRANSPOSE('Data Siswa'!D2:D...)");
    return Number(m[1]) - 1;
  }
  const baris = Math.max(0, Math.min(sh.getMaxRows() - 6, MAKS_KAPASITAS + 2));
  if (baris === 0) throw new Error("Kapasitas PG tidak terbaca: 'B. Indonesia' tidak punya baris 7 dst.");
  const rumus = sh.getRange(7, 1, baris, 1).getFormulas();
  let n = 0;
  while (n < rumus.length && rumus[n][0] !== '') n++;
  if (n === 0) throw new Error("Kapasitas PG tidak terbaca: 'B. Indonesia'!A7 tidak berisi rumus");
  return n;
}

/* -------------------------------------------------------------------
   Area input guru (tidak pernah ditimpa; dipakai uji kosong/utuh)
   ------------------------------------------------------------------- */

/** [{sheet, a1}] sel yang diisi guru pada kapasitas N. */
function pmAreaInput(jenjang, N) {
  const kunci = pmKunciJenjang(jenjang);
  const hasil = [{ sheet: PM_SHEET_SISWA, a1: 'B2:E' + (N + 1) }];
  if (kunci === 'SD') {
    const z = hurufKolom(5 + N);
    PM_MAPEL_SD.forEach(function (s) { hasil.push({ sheet: s, a1: 'A7:' + z + PM_BARIS_MAPEL_AKHIR }); });
    ['Tahfidz', 'Tahsin'].forEach(function (s) { hasil.push({ sheet: s, a1: 'C6:N' + (6 + N) }); });
  } else {
    ['B. Indonesia', 'Matematika', 'Tahfidz', 'Tahsin'].forEach(function (s) {
      hasil.push({ sheet: s, a1: 'C7:Z' + (6 + N) });
    });
  }
  return hasil;
}

/** Sel input yang tidak kosong (nilai ATAU rumus), diperiksa sel demi sel. Maks `batas` contoh. */
function pmSelInputTerisi(ss, jenjang, N, batas) {
  const maks = batas || 5;
  const ditemukan = [];
  pmAreaInput(jenjang, N).forEach(function (a) {
    const sh = ss.getSheetByName(a.sheet);
    if (!sh) return;
    const r = sh.getRange(a.a1);
    const v = r.getValues();
    const f = r.getFormulas();
    const b0 = r.getRow();
    const k0 = r.getColumn();
    for (let i = 0; i < v.length && ditemukan.length < maks; i++) {
      for (let j = 0; j < v[i].length && ditemukan.length < maks; j++) {
        if ((v[i][j] !== '' && v[i][j] !== null && v[i][j] !== undefined) || (f[i][j] !== '' && f[i][j] !== undefined)) {
          ditemukan.push(a.sheet + '!' + pmA1(k0 + j, b0 + i));
        }
      }
    }
  });
  return ditemukan;
}

/* -------------------------------------------------------------------
   Rumus cetak biru -> daftar sel, persegi, dan pembaca massal
   ------------------------------------------------------------------- */

/** [{sheet, k, b, f}] sel rumus cetak biru (f = teks yang ditulis, larik sudah dibungkus). TK: tanda legenda dilewati. */
function pmEntriRumus(bp, jenjang) {
  const hasil = [];
  bp.rumus.forEach(function (e) {
    if (jenjang === 'TK' && e.tanda === 'legenda') return;
    const s = cbUraiSel(e.sel);
    hasil.push({ sheet: e.sheet, k: s.k1, b: s.b1, f: rumusUntukTulis(e) });
  });
  return hasil;
}

/**
 * Menyatukan sel (satu sheet) menjadi persegi seminimal mungkin; HANYA sel yang
 * ada di daftar yang masuk persegi. Hasil: [{b1, k1, b2, k2, sel: {key -> entri}}].
 */
function pmPersegi(entri) {
  const peta = {};
  const baris = {};
  entri.forEach(function (e) {
    peta[e.b * 1000 + e.k] = e;
    (baris[e.b] = baris[e.b] || []).push(e.k);
  });
  const urut = Object.keys(baris).map(Number).sort(function (a, b) { return a - b; });
  const hasil = [];
  let terbuka = {};   // 'k1-k2' -> persegi yang berakhir di baris sebelumnya
  let barisSebelum = -1;
  urut.forEach(function (b) {
    const kolom = baris[b].sort(function (x, y) { return x - y; });
    const baru = {};
    let i = 0;
    while (i < kolom.length) {
      let j = i;
      while (j + 1 < kolom.length && kolom[j + 1] === kolom[j] + 1) j++;
      const kunci = kolom[i] + '-' + kolom[j];
      let p = (barisSebelum === b - 1) ? terbuka[kunci] : null;
      if (p) { p.b2 = b; } else { p = { b1: b, k1: kolom[i], b2: b, k2: kolom[j] }; hasil.push(p); }
      baru[kunci] = p;
      i = j + 1;
    }
    terbuka = baru;
    barisSebelum = b;
  });
  hasil.forEach(function (p) {
    p.sel = peta;
  });
  return hasil;
}

/** Pembaca massal: satu getFormulas per sheet untuk kotak pembatas semua sel yang diminta. */
function pmPembaca(ss) {
  const simpanan = {};
  return {
    siapkan: function (nama, sel) {
      if (!sel.length) return;
      let b1 = Infinity, b2 = 0, k1 = Infinity, k2 = 0;
      sel.forEach(function (s) { b1 = Math.min(b1, s.b); b2 = Math.max(b2, s.b); k1 = Math.min(k1, s.k); k2 = Math.max(k2, s.k); });
      const sh = pmSheet(ss, nama);
      b2 = Math.min(b2, sh.getMaxRows());
      k2 = Math.min(k2, sh.getMaxColumns());
      if (b1 > b2 || k1 > k2) { simpanan[nama] = { b1: 1, k1: 1, F: [], V: null, sh: sh, b2: 0, k2: 0 }; return; }
      const r = sh.getRange(b1, k1, b2 - b1 + 1, k2 - k1 + 1);
      simpanan[nama] = { b1: b1, k1: k1, b2: b2, k2: k2, F: r.getFormulas(), V: null, r: r, sh: sh };
    },
    formula: function (nama, k, b) {
      const s = simpanan[nama];
      if (!s || b < s.b1 || b > s.b2 || k < s.k1 || k > s.k2) return '';
      return s.F[b - s.b1][k - s.k1];
    },
    nilai: function (nama, k, b) {
      const s = simpanan[nama];
      if (!s || b < s.b1 || b > s.b2 || k < s.k1 || k > s.k2) return '';
      if (!s.V) s.V = s.r.getValues();
      return s.V[b - s.b1][k - s.k1];
    },
  };
}

function pmPerSheet(entri) {
  const per = {};
  entri.forEach(function (e) { (per[e.sheet] = per[e.sheet] || []).push(e); });
  return per;
}

/* -------------------------------------------------------------------
   Grafik, validasi, format bersyarat: baca dan tulis
   ------------------------------------------------------------------- */

function pmTemukanGrafik(ss, namaSheet) {
  const sh = pmSheet(ss, namaSheet);
  const kandidat = sh.getCharts().filter(function (c) { return c.getRanges().length > 0; });
  if (kandidat.length !== 1) {
    throw new Error('Grafik di sheet "' + namaSheet + '" tidak dikenali: diharapkan tepat satu grafik berseri, ditemukan ' + kandidat.length);
  }
  return kandidat[0];
}

function pmRentangGrafikTeks(range) {
  return cbRentangGrafik(range.getSheet().getName(), range.getA1Notation());
}

function pmRangeDariTeks(ss, teks) {
  const m = /^'(.+)'!\$([A-Z]+)\$(\d+)(?::\$([A-Z]+)\$(\d+))?$/.exec(teks);
  if (!m) throw new Error('Rentang grafik tidak sah: ' + teks);
  return pmSheet(ss, m[1]).getRange(m[2] + m[3] + (m[4] ? ':' + m[4] + m[5] : ''));
}

/** 'Tahfidz!$B$7:$B$31' -> {sheet, a1: 'B7:B31'} */
function pmUraiFormulaValidasi(formula1) {
  const m = /^'?([^'!]+)'?!\$([A-Z]+)\$(\d+):\$([A-Z]+)\$(\d+)$/.exec(formula1);
  if (!m) throw new Error('Rumus validasi tidak dikenali: ' + formula1);
  return { sheet: m[1], a1: m[2] + m[3] + ':' + m[4] + m[5] };
}

/** Validasi "daftar dari rentang" pada sel -> 'Sheet!$B$7:$B$31', atau null bila bukan itu. */
function pmFormulaValidasiSaatIni(sel) {
  const dv = sel.getDataValidation();
  if (!dv) return null;
  if (String(dv.getCriteriaType()) !== String(SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE)) return null;
  const r = dv.getCriteriaValues()[0];
  return r.getSheet().getName() + '!' + r.getA1Notation().replace(/([A-Z]+)(\d+)/g, '$$$1$$$2');
}

/** Rencana format bersyarat: peta rentang lama -> baru menurut PERAN (kolom siswa F vs kolom Rata). */
function pmRencanaFormatBersyarat(ss, bp) {
  const hasil = [];
  bp.formatBersyarat.forEach(function (f) {
    const sh = pmSheet(ss, f.sheet);
    const siswa = f.sqref.filter(function (r) { return cbUraiSel(r).k1 === PM_KOLOM_SISWA_AWAL; })[0];
    const rata = f.sqref.filter(function (r) { return cbUraiSel(r).k1 !== PM_KOLOM_SISWA_AWAL; })[0];
    if (!siswa || !rata) throw new Error('Format bersyarat ' + f.sheet + ': peran siswa/rata tidak terbaca dari cetak biru');
    const aturan = sh.getConditionalFormatRules();
    const saatIni = [];
    const baru = aturan.map(function (a) {
      const rentang = a.getRanges().map(function (r) { return r.getA1Notation(); });
      rentang.forEach(function (r) { saatIni.push(r); });
      const peta = [];
      rentang.forEach(function (r) {
        const t = cbUraiSel(r).k1 === PM_KOLOM_SISWA_AWAL ? siswa : rata;
        if (peta.indexOf(t) < 0) peta.push(t);
      });
      return { aturan: a, rentang: peta };
    });
    const diharapkan = baru.reduce(function (acc, b) { return acc.concat(b.rentang); }, []);
    if (saatIni.slice().sort().join(',') === diharapkan.slice().sort().join(',') && saatIni.join(',') === diharapkan.join(',')) return;
    hasil.push({ sheet: f.sheet, sh: sh, baru: baru, saatIni: saatIni, diharapkan: diharapkan });
  });
  return hasil;
}

/* -------------------------------------------------------------------
   Rencana tulis (membandingkan isi file dengan cetak biru)
   ------------------------------------------------------------------- */

/**
 * Menghitung apa yang HARUS ditulis agar file sama dengan cetak biru baru. Hanya membaca.
 *   lama: sel cetak biru LAMA pada posisi sekarang [{sheet,k,b,f}] (sudah dipetakan lewat operasi struktur)
 */
function pmRencanaTulis(ss, jenjang, bp, lama) {
  const baru = pmEntriRumus(bp, jenjang);
  const perBaru = pmPerSheet(baru);
  const perLama = pmPerSheet(lama);
  const adaBaru = {};
  baru.forEach(function (e) { adaBaru[e.sheet + '|' + e.b * 1000 + '|' + e.k] = true; });

  const pembaca = pmPembaca(ss);
  Object.keys(perBaru).concat(Object.keys(perLama)).forEach(function (nama, i, semua) {
    if (semua.indexOf(nama) !== i) return;
    pembaca.siapkan(nama, (perBaru[nama] || []).concat(perLama[nama] || []));
  });

  const rencana = { rumus: [], bersih: [], nilai: [], nomor: [], grafik: [], validasi: [], formatBersyarat: [], sel: 0 };

  // rumus yang berubah: hanya sel yang berbeda, dikelompokkan menjadi persegi (satu setFormulas per persegi)
  Object.keys(perBaru).forEach(function (nama) {
    // dibandingkan dalam bentuk baku (2.3): Google boleh menyeragamkan huruf/spasi rumus tanpa itu dianggap beda
    const beda = perBaru[nama].filter(function (e) { return normalkanRumus(pembaca.formula(nama, e.k, e.b)) !== normalkanRumus(e.f); });
    pmPersegi(beda).forEach(function (p) {
      const data = [];
      for (let b = p.b1; b <= p.b2; b++) {
        const baris = [];
        for (let k = p.k1; k <= p.k2; k++) baris.push(p.sel[b * 1000 + k].f);
        data.push(baris);
      }
      rencana.rumus.push({ sheet: nama, b1: p.b1, k1: p.k1, b2: p.b2, k2: p.k2, data: data });
      rencana.sel += (p.b2 - p.b1 + 1) * (p.k2 - p.k1 + 1);
    });
  });

  // sisa rumus cetak biru lama yang tidak ada lagi di cetak biru baru: dihapus HANYA bila isinya masih rumus lama itu
  Object.keys(perLama).forEach(function (nama) {
    const usang = perLama[nama].filter(function (e) {
      if (adaBaru[nama + '|' + e.b * 1000 + '|' + e.k]) return false;
      const sekarang = pembaca.formula(nama, e.k, e.b);
      // tanda $ diabaikan: template asli menulis N2:N301 dengan E2 tanpa $ (P10) namun rumusnya sama
      return sekarang !== '' && normalkanRumus(sekarang).replace(/\$/g, '') === normalkanRumus(e.f).replace(/\$/g, '');
    });
    pmPersegi(usang).forEach(function (p) {
      rencana.bersih.push({ sheet: nama, b1: p.b1, k1: p.k1, b2: p.b2, k2: p.k2 });
      rencana.sel += (p.b2 - p.b1 + 1) * (p.k2 - p.k1 + 1);
    });
  });

  // nilai (label tabel sebaran SD)
  bp.nilai.forEach(function (n) {
    const sel = pmSheet(ss, n.sheet).getRange(n.sel);
    if (sel.getValue() !== n.nilai || sel.getFormula() !== '') rencana.nilai.push({ sheet: n.sheet, sel: n.sel, nilai: n.nilai });
  });

  // nomor urut Data Siswa A2:A(N+1) = 1..N; sisa nomor lama di bawahnya dihapus bila masih angka urutnya
  const sd = pmSheet(ss, PM_SHEET_SISWA);
  const N = bp.N;
  const maks = Math.min(sd.getMaxRows(), MAKS_KAPASITAS + 1);
  const nomor = sd.getRange(2, 1, Math.max(0, maks - 1), 1).getValues();
  for (let i = 0; i < nomor.length; i++) {
    const adaUrut = i + 1;
    const sekarang = nomor[i][0];
    if (adaUrut <= N) {
      if (sekarang !== adaUrut) rencana.nomor.push({ baris: i + 2, nilai: adaUrut });
    } else if (sekarang === adaUrut) {
      rencana.nomor.push({ baris: i + 2, nilai: '' });   // nomor milik kapasitas lama
    }
  }

  // grafik
  bp.grafik.forEach(function (g) {
    const chart = pmTemukanGrafik(ss, g.sheet);
    const saatIni = chart.getRanges().map(pmRentangGrafikTeks);
    if (saatIni.join('\n') !== g.rentang.join('\n')) rencana.grafik.push({ sheet: g.sheet, chart: chart, rentang: g.rentang, saatIni: saatIni });
  });

  // validasi
  bp.validasi.forEach(function (v) {
    const sel = pmSheet(ss, v.sheet).getRange(v.sel);
    const saatIni = pmFormulaValidasiSaatIni(sel);
    if (saatIni !== v.formula1) rencana.validasi.push({ sheet: v.sheet, sel: v.sel, formula1: v.formula1, saatIni: saatIni });
  });

  rencana.formatBersyarat = pmRencanaFormatBersyarat(ss, bp);

  rencana.kosong = !(rencana.rumus.length || rencana.bersih.length || rencana.nilai.length || rencana.nomor.length ||
    rencana.grafik.length || rencana.validasi.length || rencana.formatBersyarat.length);
  return rencana;
}

/** Menerapkan rencana (urutan: bersihkan sisa, rumus, nilai, nomor, grafik, validasi, format bersyarat). */
function pmTerapkanRencana(ss, rencana) {
  rencana.bersih.forEach(function (p) {
    pmSheet(ss, p.sheet).getRange(p.b1, p.k1, p.b2 - p.b1 + 1, p.k2 - p.k1 + 1).clearContent();
  });
  rencana.rumus.forEach(function (p) {
    pmSheet(ss, p.sheet).getRange(p.b1, p.k1, p.b2 - p.b1 + 1, p.k2 - p.k1 + 1).setFormulas(p.data);
  });
  rencana.nilai.forEach(function (n) {
    pmSheet(ss, n.sheet).getRange(n.sel).setValue(n.nilai);
  });
  if (rencana.nomor.length) {
    const sd = pmSheet(ss, PM_SHEET_SISWA);
    // satu setValues per deret berurutan
    let i = 0;
    while (i < rencana.nomor.length) {
      let j = i;
      while (j + 1 < rencana.nomor.length && rencana.nomor[j + 1].baris === rencana.nomor[j].baris + 1) j++;
      const data = rencana.nomor.slice(i, j + 1).map(function (x) { return [x.nilai]; });
      sd.getRange(rencana.nomor[i].baris, 1, data.length, 1).setValues(data);
      i = j + 1;
    }
  }
  rencana.grafik.forEach(function (g) {
    let b = g.chart.modify().clearRanges();
    g.rentang.forEach(function (r) { b = b.addRange(pmRangeDariTeks(ss, r)); });
    pmSheet(ss, g.sheet).updateChart(b.build());
  });
  rencana.validasi.forEach(function (v) {
    const u = pmUraiFormulaValidasi(v.formula1);
    const aturan = SpreadsheetApp.newDataValidation().requireValueInRange(pmSheet(ss, u.sheet).getRange(u.a1), true).build();
    pmSheet(ss, v.sheet).getRange(v.sel).setDataValidation(aturan);
  });
  rencana.formatBersyarat.forEach(function (f) {
    const aturanBaru = f.baru.map(function (b) {
      return b.aturan.copy().setRanges(b.rentang.map(function (r) { return f.sh.getRange(r); })).build();
    });
    f.sh.setConditionalFormatRules(aturanBaru);
  });
}

/* -------------------------------------------------------------------
   Struktur: kolom siswa SD, blok bawah lembar grafik, ujung sheet
   ------------------------------------------------------------------- */

/** Persegi [k1,b1,k2,b2] -> persegi tanpa sel yang ada di `buang` (sebagai daftar persegi sederhana). */
function pmDalam(k, b, r) { return k >= r.k1 && k <= r.k2 && b >= r.b1 && b <= r.b2; }

/**
 * Merancang operasi struktur dan memeriksa semua prasyarat TANPA mengubah apa pun.
 * Galat di sini = file tidak berubah.
 *   operasi: [{t:'kolom', sheet, setelah, jumlah}] (jumlah > 0 sisip, < 0 hapus kolom (setelah+1..))
 *            [{t:'pindah', sheet, k1,b1,k2,b2, dBaris}]
 *            [{t:'ukuran', sheet, baris, kolom}]  (perpanjang ujung)
 */
function pmRancangStruktur(ss, jenjang, bpLama, bpBaru) {
  const kunci = pmKunciJenjang(jenjang);
  const Nlama = bpLama.N;
  const Nbaru = bpBaru.N;
  const operasi = [];
  const dKolom = Nbaru - Nlama;
  const geserKolom = {};
  if (kunci === 'SD' && dKolom !== 0) {
    PM_MAPEL_SD.forEach(function (nama) {
      pmSheet(ss, nama);
      operasi.push(dKolom > 0
        ? { t: 'kolom', sheet: nama, setelah: 5 + Nlama, jumlah: dKolom }
        : { t: 'kolom', sheet: nama, setelah: 5 + Nbaru, jumlah: dKolom });
      geserKolom[nama] = dKolom;
    });
  }

  // blok bawah lembar grafik (4.2): dipindah sejauh Tbaru - Tlama
  const dBaris = bpBaru.T - bpLama.T;
  const lamaPosisi = {};
  pmEntriRumus(bpLama, jenjang).forEach(function (e) { lamaPosisi[e.sheet + '|' + e.b * 1000 + '|' + e.k] = e.f; });
  if (dBaris !== 0) {
    bpBaru.blokBawah.forEach(function (bl) {
      const sh = pmSheet(ss, bl.sheet);
      const a = cbUraiSel(bl.rentang25);
      const sumber = { k1: a.k1, b1: a.b1 + (bpLama.T - KAPASITAS_DASAR), k2: a.k2, b2: a.b2 + (bpLama.T - KAPASITAS_DASAR) };
      const tujuan = { k1: a.k1, b1: a.b1 + (bpBaru.T - KAPASITAS_DASAR), k2: a.k2, b2: a.b2 + (bpBaru.T - KAPASITAS_DASAR) };
      if (tujuan.b1 !== bl.barisTujuan) throw new Error('Cetak biru tidak konsisten: blok ' + bl.sheet + ' tujuan ' + tujuan.b1 + ' != ' + bl.barisTujuan);
      // tujuan harus kosong, kecuali bagian yang sama dengan sumber dan sisa rumus cetak biru lama yang akan diganti
      const maksBaris = sh.getMaxRows();
      const bawah = Math.min(tujuan.b2, maksBaris);
      if (bawah >= tujuan.b1) {
        const rg = sh.getRange(tujuan.b1, tujuan.k1, bawah - tujuan.b1 + 1, tujuan.k2 - tujuan.k1 + 1);
        const v = rg.getValues();
        const f = rg.getFormulas();
        for (let i = 0; i < v.length; i++) {
          for (let j = 0; j < v[i].length; j++) {
            const b = tujuan.b1 + i;
            const k = tujuan.k1 + j;
            if (pmDalam(k, b, sumber)) continue;
            const adaIsi = (v[i][j] !== '' && v[i][j] !== null) || f[i][j] !== '';
            if (!adaIsi) continue;
            const milikLama = lamaPosisi[bl.sheet + '|' + b * 1000 + '|' + k];
            if (milikLama !== undefined && f[i][j] !== '' && normalkanRumus(f[i][j]) === normalkanRumus(milikLama)) continue;
            throw new Error('Wilayah tujuan pemindahan tidak kosong: ' + bl.sheet + '!' + pmA1(k, b) +
              ' (blok ' + bl.rentang25 + ' akan dipindah ke baris ' + tujuan.b1 + '). Tidak ada yang diubah.');
          }
        }
      }
      // sel gabung asing yang menyentuh tujuan (di luar sumber)
      if (tujuan.b1 <= maksBaris) {
        const area = sh.getRange(tujuan.b1, tujuan.k1, Math.min(tujuan.b2, maksBaris) - tujuan.b1 + 1, tujuan.k2 - tujuan.k1 + 1);
        area.getMergedRanges().forEach(function (m) {
          const mk = cbUraiSel(m.getA1Notation());
          const dalamSumber = mk.k1 >= sumber.k1 && mk.k2 <= sumber.k2 && mk.b1 >= sumber.b1 && mk.b2 <= sumber.b2;
          if (!dalamSumber) throw new Error('Wilayah tujuan pemindahan berisi sel gabung ' + bl.sheet + '!' + m.getA1Notation() + '. Tidak ada yang diubah.');
        });
      }
      operasi.push({ t: 'pindah', sheet: bl.sheet, k1: sumber.k1, b1: sumber.b1, k2: sumber.k2, b2: sumber.b2, dBaris: dBaris });
    });
  }

  // kisi terlalu pendek: perpanjang UJUNG sheet (tidak menggeser isi)
  const butuh = {};
  const perluTambah = function (nama, baris, kolom) {
    const b = butuh[nama] || (butuh[nama] = { baris: 0, kolom: 0 });
    b.baris = Math.max(b.baris, baris);
    b.kolom = Math.max(b.kolom, kolom);
  };
  pmEntriRumus(bpBaru, jenjang).forEach(function (e) { perluTambah(e.sheet, e.b, e.k); });
  perluTambah(PM_SHEET_SISWA, Nbaru + 1, 8);
  bpBaru.blokBawah.forEach(function (bl) {
    const a = cbUraiSel(bl.rentang25);
    perluTambah(bl.sheet, a.b2 + (bpBaru.T - KAPASITAS_DASAR), a.k2);
  });
  Object.keys(butuh).forEach(function (nama) {
    const sh = pmSheet(ss, nama);
    const kolomSaatIni = sh.getMaxColumns() + (geserKolom[nama] || 0);
    const tambahBaris = Math.max(0, butuh[nama].baris - sh.getMaxRows());
    const tambahKolom = Math.max(0, butuh[nama].kolom - kolomSaatIni);
    if (tambahBaris || tambahKolom) operasi.push({ t: 'ukuran', sheet: nama, baris: tambahBaris, kolom: tambahKolom });
  });

  // grafik yang dikelola harus bisa dikenali sebelum apa pun diubah
  bpBaru.grafik.forEach(function (g) { pmTemukanGrafik(ss, g.sheet); });
  return operasi;
}

/** Posisi sekarang sebuah sel cetak biru lama setelah operasi: null bila sel itu terhapus. */
function pmPetakan(operasi, nama, k, b) {
  let kk = k;
  let bb = b;
  for (let i = 0; i < operasi.length && kk !== null; i++) {
    const o = operasi[i];
    if (o.sheet !== nama) continue;
    if (o.t === 'kolom') {
      if (o.jumlah > 0) {
        if (kk > o.setelah) kk += o.jumlah;
      } else {
        const hapusAwal = o.setelah + 1;
        const hapusAkhir = o.setelah - o.jumlah;
        if (kk >= hapusAwal && kk <= hapusAkhir) kk = null;
        else if (kk > hapusAkhir) kk += o.jumlah;
      }
    } else if (o.t === 'pindah') {
      if (kk >= o.k1 && kk <= o.k2 && bb >= o.b1 && bb <= o.b2) bb += o.dBaris;
    }
  }
  return kk === null ? null : { k: kk, b: bb };
}

/** Kebalikan pmPetakan: posisi SEBELUM operasi bagi sel pada posisi sekarang; null bila sel itu baru/kosong karena operasi. */
function pmBalik(operasi, nama, k, b) {
  let kk = k;
  let bb = b;
  for (let i = operasi.length - 1; i >= 0; i--) {
    const o = operasi[i];
    if (o.sheet !== nama) continue;
    if (o.t === 'kolom') {
      if (o.jumlah > 0) {
        if (kk > o.setelah + o.jumlah) kk -= o.jumlah;
        else if (kk > o.setelah) return null;       // kolom yang baru disisipkan
      } else if (kk > o.setelah) {
        kk += -o.jumlah;                            // kolom di kanan yang digeser ke kiri
      }
    } else if (o.t === 'pindah') {
      const tujuan = { k1: o.k1, k2: o.k2, b1: o.b1 + o.dBaris, b2: o.b2 + o.dBaris };
      const sumber = { k1: o.k1, k2: o.k2, b1: o.b1, b2: o.b2 };
      if (pmDalam(kk, bb, tujuan)) bb -= o.dBaris;
      else if (pmDalam(kk, bb, sumber)) return null; // ditinggalkan blok yang pindah
    }
  }
  return { k: kk, b: bb };
}

/**
 * Wilayah baru harus kosong (rencana 4.4, QC Fase 2). Sel yang DITULIS cetak biru Nbaru (rumus, nilai, nomor
 * Data Siswa!A) tetapi BUKAN sel cetak biru Nlama pada posisi yang sama setelah operasi struktur tidak boleh
 * berisi apa pun (nilai atau rumus). Hanya membaca; berhenti dengan galat SEBELUM cadangan dan perubahan apa pun.
 * Rekap Kelas A:P seluruhnya keluaran rumus larik (FILTER/ARRAYFORMULA meluap), jadi di sana hanya RUMUS yang
 * diperiksa (nilai hasil luapan tidak bisa dibedakan dari ketikan).
 */
function pmPeriksaWilayahBaru(ss, jenjang, bpLama, bpBaru, operasi) {
  if (bpBaru.N === bpLama.N) return;
  const kunci = function (nama, k, b) { return nama + '|' + b * 1000 + '|' + k; };
  const lama = {};
  const sel = function (bp, hasil) {
    pmEntriRumus(bp, jenjang).forEach(function (e) { hasil.push({ sheet: e.sheet, k: e.k, b: e.b }); });
    bp.nilai.forEach(function (n) { const u = cbUraiSel(n.sel); hasil.push({ sheet: n.sheet, k: u.k1, b: u.b1 }); });
    for (let i = 1; i <= bp.N; i++) hasil.push({ sheet: PM_SHEET_SISWA, k: 1, b: 1 + i });
    return hasil;
  };
  sel(bpLama, []).forEach(function (e) {
    const p = pmPetakan(operasi, e.sheet, e.k, e.b);
    if (p) lama[kunci(e.sheet, p.k, p.b)] = true;
  });
  const baru = [];
  sel(bpBaru, []).forEach(function (e) {
    if (lama[kunci(e.sheet, e.k, e.b)]) return;
    const asal = pmBalik(operasi, e.sheet, e.k, e.b);
    if (asal) baru.push({ sheet: e.sheet, k: asal.k, b: asal.b });
  });
  const pembaca = pmPembaca(ss);
  const per = pmPerSheet(baru);
  Object.keys(per).forEach(function (nama) { pembaca.siapkan(nama, per[nama]); });
  const terisi = [];
  const dilihat = {};
  baru.forEach(function (e) {
    const id = kunci(e.sheet, e.k, e.b);
    if (dilihat[id]) return;
    dilihat[id] = true;
    const f = pembaca.formula(e.sheet, e.k, e.b);
    let isi = f !== '';
    if (!isi && e.sheet !== 'Rekap Kelas') {
      const v = pembaca.nilai(e.sheet, e.k, e.b);
      isi = v !== '' && v !== null && v !== undefined;
    }
    if (isi) terisi.push(e.sheet + '!' + pmA1(e.k, e.b));
  });
  if (terisi.length) {
    terisi.sort();
    throw new Error('Sel ' + terisi.slice(0, 5).join(', ') + (terisi.length > 5 ? ' (dan ' + (terisi.length - 5) + ' lainnya)' : '') +
      ' berisi data di luar tabel; pindahkan dulu. Tidak ada yang diubah.');
  }
}

/** Peringatan Master lama (4.4): Rekap Kelas lebih dari 300 baris terpotong oleh IMPORTRANGE A2:P301. */
function pmPeringatanMaster(Nbaru) {
  if (Nbaru <= KAPASITAS_DASAR) return [];
  return ['Rekap Kelas berisi ' + (12 * Nbaru) + ' baris; Master yang masih memakai IMPORTRANGE A2:P301 akan memotongnya.'];
}

function pmTerapkanStruktur(ss, operasi) {
  operasi.forEach(function (o) {
    const sh = pmSheet(ss, o.sheet);
    if (o.t === 'kolom') {
      if (o.jumlah > 0) sh.insertColumnsAfter(o.setelah, o.jumlah);
      else sh.deleteColumns(o.setelah + 1, -o.jumlah);
    } else if (o.t === 'ukuran') {
      if (o.baris) sh.insertRowsAfter(sh.getMaxRows(), o.baris);
      if (o.kolom) sh.insertColumnsAfter(sh.getMaxColumns(), o.kolom);
    }
  });
  operasi.forEach(function (o) {
    if (o.t !== 'pindah') return;
    const sh = pmSheet(ss, o.sheet);
    const sumber = sh.getRange(o.b1, o.k1, o.b2 - o.b1 + 1, o.k2 - o.k1 + 1);
    sumber.moveTo(sh.getRange(o.b1 + o.dBaris, o.k1));
  });
}

/** Baris siswa baru (di atas baris ke-25) menyalin format baris data terakhir. */
function pmSalinFormatBarisBaru(ss, jenjang, Nlama, Nbaru) {
  const awal = Math.max(Nlama, KAPASITAS_DASAR);
  if (Nbaru <= awal) return;
  PM_FORMAT_BARIS[pmKunciJenjang(jenjang)].forEach(function (d) {
    const sh = pmSheet(ss, d[0]);
    const barisAsal = d[3] + awal;
    const sumber = sh.getRange(barisAsal, d[1], 1, d[2] - d[1] + 1);
    const tujuan = sh.getRange(barisAsal + 1, d[1], Nbaru - awal, d[2] - d[1] + 1);
    sumber.copyTo(tujuan, { formatOnly: true });
  });
}

/* -------------------------------------------------------------------
   Cadangan
   ------------------------------------------------------------------- */

function pmFolderAnak(induk, nama) {
  const it = induk.getFoldersByName(nama);
  return it.hasNext() ? it.next() : induk.createFolder(nama);
}

/**
 * Salinan file kelas ke "Cadangan SiPaGi/<yyyy-mm-dd>" di folder sekolah (folder induk file itu).
 * Gagal apa pun => galat; pemanggil membatalkan operasinya.
 */
function buatCadangan(idFile, opsi) {
  try {
    const file = DriveApp.getFileById(idFile);
    const induk = file.getParents();
    if (!induk.hasNext()) throw new Error('folder sekolah file ini tidak ditemukan');
    const folderSekolah = induk.next();
    const w = pmTanggalWaktu(pmSekarang(opsi));
    const folder = pmFolderAnak(pmFolderAnak(folderSekolah, PM_FOLDER_CADANGAN), w.tanggal);
    const salinan = file.makeCopy(file.getName() + ' (cadangan ' + w.tanggal + ' ' + w.jam + ')', folder);
    return { id: salinan.getId(), folder: PM_FOLDER_CADANGAN + '/' + w.tanggal };
  } catch (e) {
    throw new Error('Cadangan gagal, operasi dibatalkan: ' + e.message);
  }
}

/**
 * perbaikiRumus: rumus asing (di wilayah lama) yang dilaporkan audit dihapus setelah cadangan dan konfirmasi.
 * Hanya sel yang MASIH berisi rumus asing yang sama seperti saat diaudit; yang sudah berubah dibiarkan.
 */
function pmTambahBersihAsing(ss, rencana, daftar) {
  if (!daftar || !daftar.length) return;
  const sel = [];
  daftar.forEach(function (a) {
    const u = cbUraiSel(a.sel);
    if (pmSheet(ss, a.sheet).getRange(a.sel).getFormula() === a.ditemukan) sel.push({ sheet: a.sheet, k: u.k1, b: u.b1, f: a.ditemukan });
  });
  const per = pmPerSheet(sel);
  Object.keys(per).forEach(function (nama) {
    pmPersegi(per[nama]).forEach(function (p) {
      rencana.bersih.push({ sheet: nama, b1: p.b1, k1: p.k1, b2: p.b2, k2: p.k2 });
      rencana.sel += (p.b2 - p.b1 + 1) * (p.k2 - p.k1 + 1);
      rencana.kosong = false;
    });
  });
}

/* -------------------------------------------------------------------
   Inti: sesuaikanKapasitas
   ------------------------------------------------------------------- */

/**
 * Menyesuaikan satu file kelas dari kapasitas Nlama ke Nbaru, lalu menulis ulang SELURUH
 * rumus/nilai/grafik/validasi/format bersyarat dari cetakBiru(jenjang, Nbaru).
 *
 *   opsi.fileBaru   true bila file baru disalin dari template (tanpa data guru, tanpa cadangan)
 *
 * Idempoten: Nbaru == Nlama dan file sudah sesuai => tidak ada tulisan sama sekali dan tidak ada cadangan.
 * Nbaru < Nlama hanya bila fileBaru DAN seluruh area input kosong (diperiksa sel demi sel).
 * Galat pada pemeriksaan awal => file tidak berubah.
 */
function sesuaikanKapasitas(ss, jenjang, Nlama, Nbaru, opsi) {
  opsi = opsi || {};
  const kunci = pmKunciJenjang(jenjang);
  const bpLama = cetakBiru(jenjang, Nlama);
  const bpBaru = cetakBiru(jenjang, Nbaru);
  return pmDenganKunci(function () {
    if (pmKeluargaFile(ss) !== kunci) throw new Error('Jenjang ' + jenjang + ' tidak cocok dengan isi file (keluarga ' + pmKeluargaFile(ss) + ')');
    const nFile = bacaKapasitasFile(ss);
    if (nFile !== Nlama) throw new Error('Kapasitas di file (' + nFile + ') berbeda dari Nlama (' + Nlama + '). Tidak ada yang diubah.');
    if (Nbaru < Nlama) {
      if (!opsi.fileBaru) {
        throw new Error('Kapasitas file berjalan hanya boleh naik (' + Nlama + ' -> ' + Nbaru + ' ditolak). Tidak ada yang diubah.');
      }
      const terisi = pmSelInputTerisi(ss, jenjang, Nlama, 5);
      if (terisi.length) {
        throw new Error('Tidak bisa menyempitkan ' + Nlama + ' -> ' + Nbaru + ': area input tidak kosong (' + terisi.join(', ') + '). Tidak ada yang diubah.');
      }
    }
    const operasi = pmRancangStruktur(ss, jenjang, bpLama, bpBaru);
    pmPeriksaWilayahBaru(ss, jenjang, bpLama, bpBaru, operasi);
    const lamaSel = pmEntriRumus(bpLama, jenjang);
    const peringatan = pmPeringatanMaster(Nbaru);
    const bersihkan = opsi.bersihkan || [];
    if (!operasi.length) {
      const rencana0 = pmRencanaTulis(ss, jenjang, bpBaru, lamaSel);
      pmTambahBersihAsing(ss, rencana0, bersihkan);
      if (rencana0.kosong) {
        return { diubah: false, jenjang: jenjang, Nlama: Nlama, Nbaru: Nbaru, operasi: [], cadangan: null, peringatan: peringatan };
      }
    }
    let cadangan = null;
    if (!opsi.fileBaru) cadangan = buatCadangan(ss.getId(), opsi);

    pmTerapkanStruktur(ss, operasi);
    SpreadsheetApp.flush();
    if (Nbaru > Nlama) pmSalinFormatBarisBaru(ss, jenjang, Nlama, Nbaru);

    // sel cetak biru lama pada posisi yang sekarang
    const lamaSekarang = [];
    lamaSel.forEach(function (e) {
      const p = pmPetakan(operasi, e.sheet, e.k, e.b);
      if (p) lamaSekarang.push({ sheet: e.sheet, k: p.k, b: p.b, f: e.f });
    });
    const rencana = pmRencanaTulis(ss, jenjang, bpBaru, lamaSekarang);
    pmTambahBersihAsing(ss, rencana, bersihkan);
    pmTerapkanRencana(ss, rencana);
    SpreadsheetApp.flush();
    return {
      diubah: true, jenjang: jenjang, Nlama: Nlama, Nbaru: Nbaru, cadangan: cadangan, peringatan: peringatan,
      operasi: operasi.map(function (o) { return { t: o.t, sheet: o.sheet }; }),
      ditulis: { sel: rencana.sel, rumus: rencana.rumus.length, bersih: rencana.bersih.length, nilai: rencana.nilai.length, nomor: rencana.nomor.length,
        grafik: rencana.grafik.length, validasi: rencana.validasi.length, formatBersyarat: rencana.formatBersyarat.length },
    };
  });
}

/* -------------------------------------------------------------------
   Audit (hanya membaca)
   ------------------------------------------------------------------- */

/**
 * Membandingkan isi file dengan cetak biru pada N file itu sendiri (2.3). Hanya membaca.
 *   N tidak diberikan => bacaKapasitasFile(ss). Bila N diberikan dan berbeda dari N file, dilaporkan.
 * Hasil: {jenjang, N, kapasitasFile, menyimpang[], hilang[], asing[], grafik[], validasi[], nilai[],
 *         formatBersyarat[], catatan[], bersih}
 */
function periksaRumusFile(ss, jenjang, N) {
  const kunci = pmKunciJenjang(jenjang);
  const nFile = bacaKapasitasFile(ss);
  const n = (N === undefined || N === null) ? nFile : N;
  const bp = cetakBiru(jenjang, n);
  const laporan = {
    jenjang: jenjang, N: n, kapasitasFile: nFile, menyimpang: [], hilang: [], asing: [],
    grafik: [], validasi: [], nilai: [], formatBersyarat: [], catatan: [],
  };
  if (pmKeluargaFile(ss) !== kunci) laporan.catatan.push('Jenjang ' + jenjang + ' tidak cocok dengan isi file');
  if (nFile !== n) laporan.catatan.push('Kapasitas di file (' + nFile + ') berbeda dari yang dicatat (' + n + ')');

  const entri = pmEntriRumus(bp, jenjang);
  const per = pmPerSheet(entri);
  const dikenal = {};
  entri.forEach(function (e) { dikenal[e.sheet + '|' + e.b * 1000 + '|' + e.k] = true; });
  bp.rumus.forEach(function (e) {   // sel bertanda legenda TK: bukan milik generator, jangan dianggap asing
    if (jenjang === 'TK' && e.tanda === 'legenda') { const s = cbUraiSel(e.sel); dikenal[e.sheet + '|' + s.b1 * 1000 + '|' + s.k1] = true; }
  });
  const input = pmAreaInput(jenjang, n).map(function (a) { const s = cbUraiSel(a.a1); return { sheet: a.sheet, k1: s.k1, b1: s.b1, k2: s.k2, b2: s.b2 }; });
  const pembaca = pmPembaca(ss);
  Object.keys(per).forEach(function (nama) {
    const sel = per[nama].slice();
    // kotak pembatas untuk pemindai rumus asing (Rekap Kelas dibatasi A:P; Q ke kanan milik sekolah)
    pembaca.siapkan(nama, sel);
  });

  Object.keys(per).forEach(function (nama) {
    per[nama].forEach(function (e) {
      const ada = pembaca.formula(nama, e.k, e.b);
      if (normalkanRumus(ada) === normalkanRumus(e.f)) return;
      const rec = { sheet: nama, sel: pmA1(e.k, e.b), diharapkan: e.f, ditemukan: ada };
      if (ada === '') {
        const v = pembaca.nilai(nama, e.k, e.b);
        if (v === '' || v === null || v === undefined) { laporan.hilang.push(rec); return; }
        rec.ditemukan = String(v);
      }
      laporan.menyimpang.push(rec);
    });
    // rumus asing: rumus di dalam kotak pembatas cetak biru yang bukan milik cetak biru dan bukan area input
    let b1 = Infinity, b2 = 0, k1 = Infinity, k2 = 0;
    per[nama].forEach(function (e) { b1 = Math.min(b1, e.b); b2 = Math.max(b2, e.b); k1 = Math.min(k1, e.k); k2 = Math.max(k2, e.k); });
    if (nama === 'Rekap Kelas') k2 = Math.min(k2, KOLOM_REKAP_AKHIR);
    for (let b = b1; b <= b2; b++) {
      for (let k = k1; k <= k2; k++) {
        if (dikenal[nama + '|' + b * 1000 + '|' + k]) continue;
        if (input.some(function (a) { return a.sheet === nama && pmDalam(k, b, a); })) continue;
        const f = pembaca.formula(nama, k, b);
        if (f !== '') laporan.asing.push({ sheet: nama, sel: pmA1(k, b), ditemukan: f });
      }
    }
  });

  bp.nilai.forEach(function (v) {
    const sel = pmSheet(ss, v.sheet).getRange(v.sel);
    if (sel.getValue() !== v.nilai) laporan.nilai.push({ sheet: v.sheet, sel: v.sel, diharapkan: v.nilai, ditemukan: sel.getValue() });
  });
  bp.grafik.forEach(function (g) {
    try {
      const saatIni = pmTemukanGrafik(ss, g.sheet).getRanges().map(pmRentangGrafikTeks);
      if (saatIni.join('\n') !== g.rentang.join('\n')) laporan.grafik.push({ sheet: g.sheet, diharapkan: g.rentang, ditemukan: saatIni });
    } catch (e) {
      laporan.grafik.push({ sheet: g.sheet, diharapkan: g.rentang, ditemukan: [], galat: e.message });
    }
  });
  bp.validasi.forEach(function (v) {
    const saatIni = pmFormulaValidasiSaatIni(pmSheet(ss, v.sheet).getRange(v.sel));
    if (saatIni !== v.formula1) laporan.validasi.push({ sheet: v.sheet, sel: v.sel, diharapkan: v.formula1, ditemukan: saatIni });
  });
  pmRencanaFormatBersyarat(ss, bp).forEach(function (f) {
    laporan.formatBersyarat.push({ sheet: f.sheet, diharapkan: f.diharapkan, ditemukan: f.saatIni });
  });
  laporan.bersih = !(laporan.menyimpang.length || laporan.hilang.length || laporan.asing.length || laporan.grafik.length ||
    laporan.validasi.length || laporan.nilai.length || laporan.formatBersyarat.length || laporan.catatan.length);
  return laporan;
}

/** Ringkasan satu baris untuk pratinjau/laporan. */
function pmRingkasAudit(a) {
  if (a.bersih) return 'sesuai cetak biru (N=' + a.N + ')';
  return 'menyimpang ' + a.menyimpang.length + ', hilang ' + a.hilang.length + ', asing ' + a.asing.length +
    ', grafik ' + a.grafik.length + ', validasi ' + a.validasi.length + ', nilai ' + a.nilai.length +
    ', format bersyarat ' + a.formatBersyarat.length + (a.catatan.length ? '; ' + a.catatan.join('; ') : '');
}

/* -------------------------------------------------------------------
   Daftar kelas: konfirmasi, kemajuan, batas waktu
   ------------------------------------------------------------------- */

/** Pratinjau + YES/NO. Dari pemicu terjadwal tidak ada dialog; hanya jalan bila opsi.diizinkan === true. */
function pmKonfirmasi(opsi, judul, baris) {
  if (opsi.terjadwal) {
    if (opsi.diizinkan === true) return true;
    throw new Error('Operasi ini tidak diizinkan dijalankan dari pemicu terjadwal');
  }
  if (opsi.tanpaDialog === true) return true;   // hanya jalankanGerbangG (pemilik sudah menjalankannya sengaja dari editor)
  const ui = SpreadsheetApp.getUi();
  return ui.alert(judul, baris.join('\n') + '\n\nLanjutkan?', ui.ButtonSet.YES_NO) === ui.Button.YES;
}

function pmProgresBaca(operasi, tanda) {
  const mentah = PropertiesService.getScriptProperties().getProperty(PM_AWALAN_PROGRES + operasi);
  if (!mentah) return null;
  try {
    const p = JSON.parse(mentah);
    return p && p.tanda === tanda ? p : null;
  } catch (e) {
    return null;
  }
}

function pmProgresTulis(operasi, p) {
  PropertiesService.getScriptProperties().setProperty(PM_AWALAN_PROGRES + operasi, JSON.stringify(p));
}

/**
 * Menjalankan kerja(unit, progres, simpan) untuk tiap unit dengan catatan kemajuan di Script Properties.
 * Unit yang sudah selesai (progres sebelumnya, daftar yang sama) dilewati; setelah PM_BATAS_MULAI_MS unit
 * baru tidak dimulai lagi (sisanya dilanjutkan oleh pemanggilan berikutnya). Galat satu unit tidak
 * menghentikan unit lain dan tidak dicatat sebagai selesai (dicoba lagi pada pemanggilan berikutnya).
 */
function pmJalankanDaftar(operasi, unit, kerja, opsi) {
  const mulai = pmSekarang(opsi);
  const tanda = unit.map(function (u) { return u.kunci; }).join('|');
  const progres = pmProgresBaca(operasi, tanda) || { tanda: tanda, selesai: {}, sebagian: {} };
  const simpan = function () { pmProgresTulis(operasi, progres); };
  const hasil = [];
  let tertunda = 0;
  let gagal = 0;
  unit.forEach(function (u) {
    if (progres.selesai[u.kunci]) { hasil.push(progres.selesai[u.kunci]); return; }
    if (pmSekarang(opsi) - mulai > ((opsi && opsi.batasMulaiMs) || PM_BATAS_MULAI_MS)) { tertunda++; hasil.push({ kunci: u.kunci, status: 'tertunda' }); return; }
    try {
      const h = kerja(u, progres, simpan);
      h.kunci = u.kunci;
      if (h.status === 'gagal') { gagal++; } else { progres.selesai[u.kunci] = h; delete progres.sebagian[u.kunci]; simpan(); }
      hasil.push(h);
    } catch (e) {
      gagal++;
      hasil.push({ kunci: u.kunci, status: 'gagal', pesan: e.message });
    }
  });
  if (!tertunda && !gagal) PropertiesService.getScriptProperties().deleteProperty(PM_AWALAN_PROGRES + operasi);
  return { selesai: tertunda === 0 && gagal === 0, tertunda: tertunda, gagal: gagal, hasil: hasil };
}

/** Peringatan semua unit, tiap kalimat disertai nama kelasnya. */
function pmKumpulkanPeringatan(hasil) {
  const keluar = [];
  hasil.forEach(function (h) {
    (h.peringatan || []).forEach(function (p) { keluar.push((h.namaKelas ? h.namaKelas + ': ' : '') + p); });
  });
  return keluar;
}

function pmBukaFile(k) {
  if (k.ss) return k.ss;
  if (!k.idFile) throw new Error('Kelas "' + (k.namaKelas || '?') + '" tidak punya idFile');
  return SpreadsheetApp.openById(k.idFile);
}

function pmNamaKelas(k) { return k.namaKelas || k.idFile || '?'; }

/* -------------------------------------------------------------------
   buatFileKelas
   ------------------------------------------------------------------- */

/**
 * Membuat file kelas dari template. Daftar dikirim lewat parameter; sambungan ke sheet Pengaturan
 * (membaca baris kelas, menulis balik ID file) ada di buatFileKelasDariPengaturan() (Fase 3).
 *
 *   daftarKelas  [{namaKelas, tahunAjaran, jenjang, perkiraanSiswa, idTemplate, idFolder, waliKelas?, idFile?}]
 *                Kelas yang sudah punya idFile DILEWATI (tidak pernah ditimpa).
 *   opsi         {cadangan (siswa cadangan, bawaan CADANGAN_SISWA), terjadwal, diizinkan, sekarang}
 *
 * SEMUA kelas diperiksa dulu; satu saja tidak sah (mis. > 40 siswa: galat kapasitas() diteruskan
 * sebagai pesan) => tidak ada file yang dibuat sama sekali.
 */
function buatFileKelas(daftarKelas, opsi) {
  opsi = opsi || {};
  const galat = [];
  const rencana = [];
  const dilihat = {};
  (daftarKelas || []).forEach(function (k, i) {
    try {
      if (k.idFile) { rencana.push({ k: k, lewati: true, kunci: 'id:' + k.idFile }); return; }
      ['namaKelas', 'tahunAjaran', 'idTemplate', 'idFolder'].forEach(function (f) {
        if (typeof k[f] !== 'string' || k[f].trim() === '') throw new Error('Kolom ' + f + ' wajib diisi');
      });
      pmKunciJenjang(k.jenjang);
      const N = kapasitas(k.perkiraanSiswa, opsi.cadangan);
      const kunci = k.idFolder + '|' + k.namaKelas + '|' + k.tahunAjaran;
      if (dilihat[kunci]) throw new Error('Nama kelas kembar dalam folder yang sama: ' + k.namaKelas + ' ' + k.tahunAjaran);
      dilihat[kunci] = true;
      rencana.push({ k: k, N: N, kunci: kunci });
    } catch (e) {
      galat.push({ indeks: i, namaKelas: k && k.namaKelas, pesan: e.message });
    }
  });
  if (galat.length) {
    return { selesai: false, dibuat: [], galat: galat, pesan: 'Tidak ada file yang dibuat: ' + galat.map(function (g) { return (g.namaKelas || '#' + g.indeks) + ': ' + g.pesan; }).join('; ') };
  }
  const baru = rencana.filter(function (r) { return !r.lewati; });
  if (!baru.length) return { selesai: true, dibuat: [], dilewati: rencana.length, galat: [], pesan: 'Semua kelas sudah punya file; tidak ada yang dibuat.' };
  const ok = pmKonfirmasi(opsi, 'Buat File Kelas', baru.map(function (r) {
    return '- ' + r.k.namaKelas + ' ' + r.k.tahunAjaran + ' (' + r.k.jenjang + '): ' + r.k.perkiraanSiswa + ' siswa -> kapasitas ' + r.N;
  }));
  if (!ok) return { selesai: false, dibatalkan: true, dibuat: [], galat: [], pesan: 'Dibatalkan oleh pengguna; tidak ada file yang dibuat.' };

  return pmDenganKunci(function () {
    const unit = baru.map(function (r) { return { kunci: r.kunci, r: r }; });
    const jalan = pmJalankanDaftar('buat', unit, function (u, progres, simpan) {
      const k = u.r.k;
      const N = u.r.N;
      const sisa = progres.sebagian[u.kunci];
      if (sisa && sisa.id) {   // pemanggilan sebelumnya berhenti di tengah: salinan setengah jadi dibuang, mulai ulang
        try { DriveApp.getFileById(sisa.id).setTrashed(true); } catch (e) { /* sudah tidak ada */ }
      }
      const nama = k.namaKelas + ' ' + k.tahunAjaran;
      const salinan = DriveApp.getFileById(k.idTemplate).makeCopy(nama, DriveApp.getFolderById(k.idFolder));
      progres.sebagian[u.kunci] = { id: salinan.getId() };
      simpan();
      try {
        const ss = SpreadsheetApp.openById(salinan.getId());
        const nTemplate = bacaKapasitasFile(ss);
        sesuaikanKapasitas(ss, k.jenjang, nTemplate, N, { fileBaru: true, sekarang: opsi.sekarang });
        pmTulisIdentitas(ss, k);
        const audit = periksaRumusFile(ss, k.jenjang, N);
        return { status: audit.bersih ? 'dibuat' : 'perlu-diperiksa', namaKelas: k.namaKelas, idFile: salinan.getId(), nama: nama,
          kapasitas: N, audit: pmRingkasAudit(audit), peringatan: pmPeringatanMaster(N) };
      } catch (e) {
        try { salinan.setTrashed(true); } catch (e2) { /* biarkan */ }
        delete progres.sebagian[u.kunci];
        return { status: 'gagal', namaKelas: k.namaKelas, pesan: e.message };
      }
    }, opsi);
    return { selesai: jalan.selesai, tertunda: jalan.tertunda, gagal: jalan.gagal, hasil: jalan.hasil,
      dibuat: jalan.hasil.filter(function (h) { return h.idFile; }), galat: [], peringatan: pmKumpulkanPeringatan(jalan.hasil) };
  });
}

/** Identitas yang ditulis generator: Data Siswa!H2 = nama kelas, H3 = wali kelas (bila diberikan), H4 = tahun ajaran. */
function pmTulisIdentitas(ss, k) {
  const sel = pmSheet(ss, PM_SHEET_SISWA).getRange('H2:H4');
  const sekarang = sel.getValues();
  sel.setValues([[k.namaKelas], [k.waliKelas ? k.waliKelas : sekarang[1][0]], [k.tahunAjaran]]);
}

/* -------------------------------------------------------------------
   perbesarKapasitas, periksaRumus, perbaikiRumus
   ------------------------------------------------------------------- */

/**
 * Menaikkan kapasitas file berjalan. daftar: [{idFile|ss, jenjang, namaKelas, perkiraanSiswa | kapasitasBaru}].
 * Kapasitas hanya naik; yang tidak perlu naik dilewati. Urutan per kelas: cadangan -> sesuaikan -> audit.
 */
function perbesarKapasitas(daftar, opsi) {
  opsi = opsi || {};
  const rencana = (daftar || []).map(function (k, i) {
    const ss = pmBukaFile(k);
    const Nlama = bacaKapasitasFile(ss);
    const Nbaru = (k.kapasitasBaru !== undefined && k.kapasitasBaru !== null) ? k.kapasitasBaru : kapasitas(k.perkiraanSiswa, opsi.cadangan);
    return { k: k, ss: ss, Nlama: Nlama, Nbaru: Nbaru, kunci: k.idFile || ('ss' + i) };
  });
  const kerja = rencana.filter(function (r) { return r.Nbaru > r.Nlama; });
  if (!kerja.length) return { selesai: true, hasil: rencana.map(function (r) { return { kunci: r.kunci, status: 'lewati', namaKelas: r.k.namaKelas, Nlama: r.Nlama, Nbaru: r.Nbaru }; }), pesan: 'Tidak ada kelas yang perlu diperbesar.' };
  if (!pmKonfirmasi(opsi, 'Perbesar Kapasitas', kerja.map(function (r) {
    return '- ' + pmNamaKelas(r.k) + ': ' + r.Nlama + ' -> ' + r.Nbaru + ' siswa (cadangan dibuat dulu)';
  }))) return { selesai: false, dibatalkan: true, hasil: [], pesan: 'Dibatalkan oleh pengguna; tidak ada yang diubah.' };
  const unit = kerja.map(function (r) { return { kunci: r.kunci, r: r }; });
  const jalan = pmJalankanDaftar('perbesar', unit, function (u) {
    const r = u.r;
    const h = sesuaikanKapasitas(r.ss, r.k.jenjang, r.Nlama, r.Nbaru, { sekarang: opsi.sekarang });
    const audit = periksaRumusFile(r.ss, r.k.jenjang, r.Nbaru);
    return { status: audit.bersih ? 'diperbesar' : 'perlu-diperiksa', namaKelas: r.k.namaKelas, Nlama: r.Nlama, Nbaru: r.Nbaru,
      cadangan: h.cadangan, audit: pmRingkasAudit(audit), peringatan: h.peringatan };
  }, opsi);
  jalan.peringatan = pmKumpulkanPeringatan(jalan.hasil);
  return jalan;
}

/** Audit banyak file (hanya membaca). daftar: [{idFile|ss, jenjang, namaKelas, N? (yang tercatat)}]. */
function periksaRumus(daftar, opsi) {
  return (daftar || []).map(function (k) {
    try {
      const a = periksaRumusFile(pmBukaFile(k), k.jenjang, k.N);
      return { namaKelas: k.namaKelas, idFile: k.idFile, bersih: a.bersih, ringkas: pmRingkasAudit(a), audit: a };
    } catch (e) {
      return { namaKelas: k.namaKelas, idFile: k.idFile, bersih: false, ringkas: 'galat: ' + e.message, galat: e.message };
    }
  });
}

/** Menulis ulang rumus yang menyimpang dari cetak biru (tanpa mengubah struktur atau input). Cadangan dulu. */
function perbaikiRumus(daftar, opsi) {
  opsi = opsi || {};
  const rencana = (daftar || []).map(function (k, i) {
    const ss = pmBukaFile(k);
    const audit = periksaRumusFile(ss, k.jenjang);
    return { k: k, ss: ss, audit: audit, kunci: k.idFile || ('ss' + i) };
  });
  const kerja = rencana.filter(function (r) { return !r.audit.bersih; });
  if (!kerja.length) return { selesai: true, hasil: rencana.map(function (r) { return { kunci: r.kunci, status: 'sesuai', namaKelas: r.k.namaKelas }; }), pesan: 'Semua rumus sudah sesuai cetak biru.' };
  if (!pmKonfirmasi(opsi, 'Perbaiki Rumus', kerja.map(function (r) {
    return '- ' + pmNamaKelas(r.k) + ': ' + pmRingkasAudit(r.audit) + (r.audit.asing.length ? ' (rumus asing akan DIHAPUS: ' + r.audit.asing.slice(0, 5).map(function (a) { return a.sheet + '!' + a.sel; }).join(', ') + ')' : '');
  }))) return { selesai: false, dibatalkan: true, hasil: [], pesan: 'Dibatalkan oleh pengguna; tidak ada yang diubah.' };
  const unit = kerja.map(function (r) { return { kunci: r.kunci, r: r }; });
  return pmJalankanDaftar('perbaiki', unit, function (u) {
    const r = u.r;
    const N = r.audit.kapasitasFile;
    const h = sesuaikanKapasitas(r.ss, r.k.jenjang, N, N, { sekarang: opsi.sekarang, bersihkan: r.audit.asing });
    const audit = periksaRumusFile(r.ss, r.k.jenjang, N);
    return { status: audit.bersih ? 'diperbaiki' : 'perlu-diperiksa', namaKelas: r.k.namaKelas, N: N, cadangan: h.cadangan, audit: pmRingkasAudit(audit) };
  }, opsi);
}

/* -------------------------------------------------------------------
   isiDataContoh (khusus uji)
   ------------------------------------------------------------------- */

function pmAcak(benih) {   // mulberry32: deterministik supaya hasil Gerbang G bisa dihitung ulang
  let a = benih >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Mengisi siswa sintetis ("Siswa 01", NIS 9001 dst.) dan nilai acak (benih tetap).
 * MENOLAK bila nama file tidak diawali "UJI - ". Tidak membuat cadangan: file uji sekali pakai.
 *   opsi: {jumlahSiswa (bawaan N - CADANGAN_SISWA), benih (bawaan 1)}
 */
function isiDataContoh(ss, jenjang, opsi) {
  opsi = opsi || {};
  const nama = String(ss.getName());
  if (nama.indexOf(PM_AWALAN_UJI) !== 0) {
    throw new Error('Isi Data Contoh hanya untuk file berawalan "' + PM_AWALAN_UJI + '"; file ini bernama "' + nama + '". Tidak ada yang diubah.');
  }
  const kunci = pmKunciJenjang(jenjang);
  return pmDenganKunci(function () {
    const N = bacaKapasitasFile(ss);
    const n = opsi.jumlahSiswa === undefined ? Math.max(1, N - CADANGAN_SISWA) : opsi.jumlahSiswa;
    if (!Number.isInteger(n) || n < 1 || n > N) throw new Error('jumlahSiswa harus 1..' + N + ', diterima: ' + n);
    const acak = pmAcak(opsi.benih === undefined ? 1 : opsi.benih);
    const dua = function (i) { return (i < 10 ? '0' : '') + i; };
    const siswa = [];
    for (let i = 1; i <= n; i++) siswa.push(['Siswa ' + dua(i), 'Siswa ' + dua(i), 9000 + i, '080000000' + dua(i)]);
    pmSheet(ss, PM_SHEET_SISWA).getRange(2, 2, n, 4).setValues(siswa);

    const bulan = ['Juli', 'Agustus'];
    if (kunci === 'SD') {
      PM_MAPEL_SD.forEach(function (s) {
        const baris = [];
        for (let r = 0; r < 6; r++) {
          const row = ['0' + (1 + r) + '/0' + (7 + Math.floor(r / 3)) + '/2026', bulan[Math.floor(r / 3)], 'Guru Uji', 'Modul ' + (1 + r), 'Materi uji ' + (1 + r)];
          for (let i = 0; i < n; i++) {
            const x = acak();
            row.push(x < 0.05 ? 'i' : x < 0.08 ? 's' : x < 0.1 ? 'a' : Math.round(55 + acak() * 45));
          }
          baris.push(row);
        }
        pmSheet(ss, s).getRange(7, 1, baris.length, 5 + n).setValues(baris);
      });
      ['Tahfidz', 'Tahsin'].forEach(function (s) {
        const sh = pmSheet(ss, s);
        sh.getRange(6, 3, 1, 2).setValues([[3, 3]]);
        const cap = [];
        for (let i = 0; i < n; i++) cap.push([Math.floor(acak() * 5), Math.floor(acak() * 5)]);
        sh.getRange(7, 3, n, 2).setValues(cap);
      });
    } else {
      ['B. Indonesia', 'Matematika', 'Tahfidz', 'Tahsin'].forEach(function (s) {
        const baris = [];
        for (let i = 0; i < n; i++) baris.push([4, Math.floor(acak() * 5), 4, Math.floor(acak() * 5)]);
        pmSheet(ss, s).getRange(7, 3, n, 4).setValues(baris);
      });
    }
    SpreadsheetApp.flush();
    return { diisi: true, jenjang: jenjang, siswa: n, N: N, benih: opsi.benih === undefined ? 1 : opsi.benih };
  });
}

/* -------------------------------------------------------------------
   Gerbang G (Fase 2): uji di Google nyata
   -------------------------------------------------------------------
   Dijalankan PEMILIK dari editor Apps Script (tanpa menu) di skrip yang terikat pada spreadsheet "UJI - Master".
   Konfigurasi dibaca dari Script Properties, BUKAN dari kode:
     GERBANG_G_FOLDER        ID folder uji
     GERBANG_G_TEMPLATE_SD   ID salinan template SD
     GERBANG_G_TEMPLATE_PG   ID salinan template PG
     GERBANG_G_TEMPLATE_TK   ID salinan template TK (boleh kosong: TK dilewati)
   Per jenjang: tiga kelas (perkiraan 10, 20, 24 siswa => kapasitas 15, 25, 29), masing-masing diisi data contoh
   sebanyak perkiraannya; kelas berkapasitas 25 diperbesar ke 29 SETELAH diisi; semua file diaudit. Hasilnya ditulis
   ke sheet "Laporan Gerbang G" di spreadsheet tempat skrip berjalan. Bila terkena batas 6 menit, jalankan lagi:
   kelas yang sudah selesai dilewati (pencatat kemajuan yang sama dengan buatFileKelas). */

const PM_SHEET_LAPORAN_G = 'Laporan Gerbang G';
const PM_PROP_G = { folder: 'GERBANG_G_FOLDER', SD: 'GERBANG_G_TEMPLATE_SD', PG: 'GERBANG_G_TEMPLATE_PG', TK: 'GERBANG_G_TEMPLATE_TK' };
const PM_KELAS_G = [10, 20, 24];          // perkiraan siswa => kapasitas 15, 25, 29
const PM_G_DARI = 25;                     // kelas berkapasitas ini diperbesar ...
const PM_G_KE = 29;                       // ... ke kapasitas ini
const PM_G_BENIH = 1;                     // benih tetap isiDataContoh (hasil bisa dihitung ulang)
const PM_G_TAHUN = '2026-2027';
const PM_G_BATAS_MULAI_MS = 3 * 60 * 1000;   // satu kelas (salin + isi + perbesar + audit) bisa makan 1-2 menit

/** FNV-1a 32 bit (heksadesimal): sidik jari isi input dan kunci konfigurasi; tanpa layanan Google. */
function pmFnv(teks, awal) {
  let h = awal === undefined ? 2166136261 : awal;
  for (let i = 0; i < teks.length; i++) {
    h ^= teks.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function pmHex(n) { return ('00000000' + (n >>> 0).toString(16)).slice(-8); }

/** Sidik jari seluruh area input guru (pmAreaInput) untuk kapasitas N: dibandingkan sebelum dan sesudah perbesar. */
function pmSidikInput(ss, jenjang, N) {
  let h;
  pmAreaInput(jenjang, N).forEach(function (a) {
    h = pmFnv(a.sheet + '!' + a.a1 + '=' + JSON.stringify(pmSheet(ss, a.sheet).getRange(a.a1).getValues()), h);
  });
  return pmHex(h);
}

function pmPotong(teks, maks) {
  const t = String(teks === undefined || teks === null ? '' : teks);
  return t.length > maks ? t.slice(0, maks - 3) + '...' : t;
}

function pmKonfigGerbangG() {
  const p = PropertiesService.getScriptProperties();
  const ambil = function (k) { return String(p.getProperty(k) || '').trim(); };
  const konf = { folder: ambil(PM_PROP_G.folder), templat: { SD: ambil(PM_PROP_G.SD), PG: ambil(PM_PROP_G.PG), TK: ambil(PM_PROP_G.TK) } };
  const kurang = [];
  if (!konf.folder) kurang.push(PM_PROP_G.folder);
  if (!konf.templat.SD) kurang.push(PM_PROP_G.SD);
  if (!konf.templat.PG) kurang.push(PM_PROP_G.PG);
  if (kurang.length) {
    throw new Error('Gerbang G ditolak: Script Properties belum diisi: ' + kurang.join(', ') + ' (' + PM_PROP_G.TK + ' boleh kosong untuk melewati TK). Tidak ada yang dibuat.');
  }
  return konf;
}

/** Semua pemeriksaan SEBELUM ada file yang dibuat; semua masalah dikumpulkan dalam satu galat. */
function pmPeriksaGerbangG(konf, master) {
  const masalah = [];
  if (!master) {
    masalah.push('skrip ini tidak terikat pada spreadsheet; jalankan dari Apps Script milik spreadsheet "' + PM_AWALAN_UJI + 'Master"');
  } else if (String(master.getName()).indexOf(PM_AWALAN_UJI) !== 0) {
    masalah.push('spreadsheet tempat skrip berjalan bernama "' + master.getName() + '"; harus berawalan "' + PM_AWALAN_UJI + '" supaya Gerbang G tidak pernah berjalan dari file sungguhan');
  }
  try { DriveApp.getFolderById(konf.folder); } catch (e) { masalah.push(PM_PROP_G.folder + ': folder tidak bisa dibuka (' + e.message + ')'); }
  const dilihat = {};
  ['SD', 'PG', 'TK'].forEach(function (j) {
    const id = konf.templat[j];
    if (!id) return;
    if (dilihat[id]) { masalah.push(PM_PROP_G[j] + ' sama dengan ' + PM_PROP_G[dilihat[id]] + ': tiap jenjang butuh salinan template sendiri'); return; }
    dilihat[id] = j;
    try {
      const keluarga = pmKeluargaFile(SpreadsheetApp.openById(id));
      const harus = j === 'SD' ? 'SD' : 'PG';
      if (keluarga !== harus) masalah.push(PM_PROP_G[j] + ': isinya bukan template ' + j + ' (terbaca keluarga ' + keluarga + ')');
    } catch (e) {
      masalah.push(PM_PROP_G[j] + ': spreadsheet tidak bisa dibuka (' + e.message + ')');
    }
  });
  if (masalah.length) throw new Error('Gerbang G ditolak, tidak ada yang dibuat:\n- ' + masalah.join('\n- '));
}

/**
 * Satu kelas: buat -> isi data contoh -> (kapasitas 25) perbesar ke 29 -> audit. Tiap langkah dicatat di
 * progres.sebagian sehingga pemanggilan berikutnya melanjutkan file yang sama (tidak membuat salinan kedua).
 */
function pmKerjaGerbangG(u, progres, simpan, opsi, konf) {
  const sb = progres.sebagian[u.kunci] || (progres.sebagian[u.kunci] = {});
  try {
    if (!sb.idFile) {
      const h = buatFileKelas([{ namaKelas: u.namaKelas, tahunAjaran: PM_G_TAHUN, jenjang: u.jenjang, perkiraanSiswa: u.perkiraan,
        idTemplate: konf.templat[u.jenjang], idFolder: konf.folder }], { tanpaDialog: true, sekarang: opsi.sekarang });
      const b = h.dibuat && h.dibuat[0];
      if (!b) throw new Error('membuat file gagal: ' + ((h.hasil && h.hasil[0] && h.hasil[0].pesan) || h.pesan || 'sebab tidak diketahui'));
      sb.idFile = b.idFile;
      sb.kap0 = b.kapasitas;
      sb.per = (b.peringatan || []).join(' ');
      simpan();
    }
    if (!sb.diisi) {
      const ss = SpreadsheetApp.openById(sb.idFile);
      isiDataContoh(ss, u.jenjang, { jumlahSiswa: u.perkiraan, benih: PM_G_BENIH });
      sb.sidik = pmSidikInput(ss, u.jenjang, sb.kap0);
      sb.diisi = 1;
      simpan();
    }
    if (sb.kap0 === PM_G_DARI && !sb.diperbesar) {
      const h = perbesarKapasitas([{ idFile: sb.idFile, jenjang: u.jenjang, namaKelas: u.namaKelas, kapasitasBaru: PM_G_KE }],
        { tanpaDialog: true, sekarang: opsi.sekarang });
      const r = h.hasil && h.hasil[0];
      if (!r || r.status === 'gagal' || r.status === 'tertunda') throw new Error('memperbesar kapasitas gagal: ' + ((r && r.pesan) || 'sebab tidak diketahui'));
      if (r.cadangan && r.cadangan.id) sb.cad = r.cadangan.id;
      if (r.peringatan && r.peringatan.length) sb.per = r.peringatan.join(' ');
      sb.diperbesar = 1;
      simpan();
    }
    const kap1 = sb.diperbesar ? PM_G_KE : sb.kap0;
    const a = periksaRumus([{ idFile: sb.idFile, jenjang: u.jenjang, namaKelas: u.namaKelas }])[0];
    if (a.galat) throw new Error('audit gagal: ' + a.galat);
    let input = '-';
    if (sb.diperbesar) input = pmSidikInput(SpreadsheetApp.openById(sb.idFile), u.jenjang, sb.kap0) === sb.sidik ? 'ya' : 'TIDAK';
    return { status: a.bersih && input !== 'TIDAK' ? 'sesuai' : 'perlu-diperiksa', idFile: sb.idFile, kap0: sb.kap0, kap1: kap1,
      audit: pmPotong(a.ringkas, 160), input: input, cad: sb.cad || '', per: pmPotong(sb.per, 160) };
  } catch (e) {
    simpan();
    return { status: 'gagal', idFile: sb.idFile || '', kap0: sb.kap0 || '', pesan: pmPotong(e.message, 300) };
  }
}

function pmBarisLaporanG(u, h) {
  const nama = u.namaKelas + ' ' + PM_G_TAHUN;
  const id = h.idFile || '';
  const tautan = id ? 'https://docs.google.com/spreadsheets/d/' + id + '/edit' : '';
  if (h.status === 'tertunda') return [u.jenjang, nama, '', '', '', '', 'TERTUNDA', 'belum dikerjakan (jalankan lagi)', '', '', '', ''];
  const status = { sesuai: 'SESUAI', 'perlu-diperiksa': 'PERLU DIPERIKSA', gagal: 'GAGAL' }[h.status] || h.status;
  return [u.jenjang, nama, id, tautan, h.kap0 === undefined ? '' : h.kap0, h.kap1 === undefined ? '' : h.kap1, status,
    h.audit || '', h.input || '', h.cad || '', h.per || '', h.status === 'gagal' ? (h.pesan || '') : ''];
}

function pmTulisLaporanGerbangG(master, unit, jalan, opsi) {
  const sh = master.getSheetByName(PM_SHEET_LAPORAN_G) || master.insertSheet(PM_SHEET_LAPORAN_G);
  const w = pmTanggalWaktu(pmSekarang(opsi));
  const baris = unit.map(function (u, i) { return pmBarisLaporanG(u, jalan.hasil[i]); });
  const sesuai = baris.filter(function (b) { return b[6] === 'SESUAI'; }).length;
  const status = jalan.selesai ? 'SELESAI' : 'BELUM SELESAI: ' + jalan.tertunda + ' tertunda, ' + jalan.gagal + ' gagal. Jalankan jalankanGerbangG sekali lagi (kemajuan tersimpan).';
  const kepala = [
    ['Laporan Gerbang G'],
    ['Diperbarui', w.tanggal + ' ' + w.jam.replace('.', ':') + ' WIB'],
    ['Status', status],
    ['Ringkasan', sesuai + ' dari ' + unit.length + ' file sesuai cetak biru dan input guru utuh'],
    [''],
    ['Jenjang', 'Nama file', 'ID file', 'Tautan', 'Kapasitas awal', 'Kapasitas akhir', 'Status', 'Hasil audit', 'Input guru utuh (setelah perbesar)', 'ID cadangan', 'Peringatan', 'Galat'],
  ];
  const semua = kepala.concat(baris);
  const lebar = 12;
  const persegi = semua.map(function (b) {
    const k = b.slice();
    while (k.length < lebar) k.push('');
    return k.map(function (x) { return typeof x === 'string' && x.charAt(0) === '=' ? ' ' + x : x; });
  });
  sh.clear();
  sh.getRange(1, 1, persegi.length, lebar).setValues(persegi);
  SpreadsheetApp.flush();
  return { baris: baris.length, sesuai: sesuai };
}

/**
 * Gerbang G: dijalankan pemilik dari editor Apps Script (pilih jalankanGerbangG lalu Jalankan).
 * Menolak berjalan bila folder uji / template SD / template PG belum dikonfigurasi (TK opsional), bila skrip tidak
 * berjalan di spreadsheet berawalan "UJI - ", atau bila folder/template tidak bisa dibuka atau salah jenjang.
 */
function jalankanGerbangG(opsi) {
  opsi = opsi || {};
  const konf = pmKonfigGerbangG();
  const master = SpreadsheetApp.getActiveSpreadsheet();
  pmPeriksaGerbangG(konf, master);
  const unit = [];
  ['SD', 'PG', 'TK'].forEach(function (j) {
    if (!konf.templat[j]) return;
    const sidikKonf = pmHex(pmFnv(konf.folder + '/' + konf.templat[j]));
    PM_KELAS_G.forEach(function (n) {
      unit.push({ kunci: j + '|' + n + '|' + sidikKonf, jenjang: j, perkiraan: n, namaKelas: PM_AWALAN_UJI + j + ' ' + n + ' siswa' });
    });
  });
  const opsiJalan = Object.assign({}, opsi, { batasMulaiMs: PM_G_BATAS_MULAI_MS });
  const jalan = pmJalankanDaftar('gerbangG', unit, function (u, progres, simpan) {
    return pmKerjaGerbangG(u, progres, simpan, opsi, konf);
  }, opsiJalan);
  const laporan = pmTulisLaporanGerbangG(master, unit, jalan, opsi);
  const pesan = (jalan.selesai ? 'Gerbang G selesai: ' : 'Gerbang G BELUM selesai (jalankan lagi): ') + laporan.sesuai + ' dari ' + laporan.baris +
    ' file sesuai. Lihat sheet "' + PM_SHEET_LAPORAN_G + '".';
  if (typeof Logger !== 'undefined') Logger.log(pesan);
  return { selesai: jalan.selesai, tertunda: jalan.tertunda, gagal: jalan.gagal, hasil: jalan.hasil, laporan: PM_SHEET_LAPORAN_G, sesuai: laporan.sesuai, pesan: pesan };
}

/* ===================================================================
   FASE 3: SHEET PENGATURAN, MENU PEMASANGAN, KUNCI SINKRON
   (docs/RENCANA_OTOMASI_PEMASANGAN.md 4.4, 4.6, 4.7)

   Pemuat konfigurasi muatKonfigurasi_() dan konstanta KONFIG/VERSI_SKRIP
   milik sync.js / sync-pg.js (bagian konfigurasinya). Berkas ini
   TIDAK memakainya di tingkat atas; hanya di dalam fungsi, lewat
   pmKonfig(). Semua titik masuk baru di sini menolak berjalan selama
   KONFIG.galat tidak kosong, kecuali siapkanPengaturan (yang justru
   membuat sheet yang hilang dan menolak menimpa yang sudah berisi).
   =================================================================== */

const PM_SHEET_PENGATURAN = 'Pengaturan';
const PM_PENG_LABEL_A = [      // baris 2..16, kolom A (harus sama dengan labelA di muatKonfigurasi_; diuji)
  'Kode Sekolah', 'Nama Sekolah', 'Area', 'Jenjang', 'Link LHM', 'Tahun Ajaran',
  'ID Folder Sekolah', 'ID Template Kelas', 'Cadangan Siswa', 'Aktifkan Catatan Materi',
  'Mode Master', 'Perbesar Otomatis', 'Jam Sinkron', 'Jam Materi', 'Master terakhir diperbarui',
];
const PM_PENG_BANTUAN_A = [
  'Huruf besar dan angka, 3-12 karakter. JANGAN diubah setelah ada siswa tersinkron.',
  'Tampil apa adanya di kepala dasbor.',
  'Boleh dikosongkan.',
  'Pilih dari daftar: PG, TK, SD, SMP, SMA.',
  'Kosong, atau alamat yang diawali https://',
  'Bentuknya 2026-2027 (tahun kedua = tahun pertama + 1).',
  'ID folder Drive tempat file kelas disimpan (bagian tengah alamat folder).',
  'ID file template kelas (Google Sheets) yang sesuai jenjang.',
  'Baris cadangan di atas jumlah siswa: 3 sampai 5.',
  'Ya atau Tidak. Khusus SD.',
  'IMPORTRANGE atau SALIN. Kosong dianggap IMPORTRANGE. Diubah oleh menu, jangan diketik.',
  'Ya atau Tidak.',
  'Daftar jam 0-23 dipisah koma, mis. 0,6,12,18.',
  'Daftar jam 0-23 dipisah koma, mis. 2,8,14,20.',
  'Diisi otomatis oleh menu.',
];
const PM_PENG_JUDUL_B = [
  'Nama Kelas', 'Wali Kelas', 'Perkiraan Siswa', 'Jumlah Siswa (otomatis)',
  'Kapasitas (otomatis)', 'ID File (otomatis)', 'Status (otomatis)', 'Diperiksa (otomatis)',
];
const PM_PENG_BARIS_JUDUL_B = 19;
const PM_PENG_BARIS_KELAS = 20;
const PM_PENG_BARIS_KELAS_AKHIR = 219;      // 200 baris kelas
const PM_PENG_KOLOM_KAPASITAS = 5;          // E
const PM_PENG_KOLOM_ID = 6;                 // F
const PM_PENG_KOLOM_STATUS = 7;             // G
const PM_PENG_KOLOM_DIPERIKSA = 8;          // H
const PM_PROP_APP_URL = 'APP_URL';
const PM_PROP_SYNC_SECRET = 'SYNC_SECRET';
const PM_MIN_KUNCI = 16;
const PM_MAKS_BARIS_MASTER_LAMA = KAPASITAS_DASAR;   // IMPORTRANGE Rekap Kelas!A2:P301 memuat paling banyak 25 siswa x 12 bulan

/* -------------------------------------------------------------------
   Dasar kecil Fase 3
   ------------------------------------------------------------------- */

/** Penolakan yang diharapkan (bukan galat program): titik masuk mengembalikan {ditolak:true, pesan}. */
function pmTolak(pesan) {
  const e = new Error(pesan);
  e.ditolak = true;
  return e;
}

/** Laporan ke Logger dan (bila ada UI) dialog OK. Tidak pernah memuat nilai rahasia. */
function pmLapor(opsi, judul, teks) {
  if (typeof Logger !== 'undefined' && Logger) Logger.log(judul + ': ' + teks);
  if (opsi && (opsi.tanpaDialog === true || opsi.terjadwal)) return;
  try {
    const ui = SpreadsheetApp.getUi();
    ui.alert(judul, teks, ui.ButtonSet.OK);
  } catch (e) {
    // dipanggil tanpa UI (pemicu): cukup Logger
  }
}

/** Menjalankan satu titik masuk menu: penolakan yang diharapkan dilaporkan dan dikembalikan, bukan dilempar. */
function pmMenu(judul, opsi, fn) {
  try {
    return fn();
  } catch (e) {
    if (e && e.ditolak) {
      pmLapor(opsi, judul, e.message);
      return { selesai: false, ditolak: true, pesan: e.message };
    }
    throw e;
  }
}

function pmOpsiMenu(opsi) {
  return (opsi && typeof opsi === 'object' && !Array.isArray(opsi)) ? opsi : {};
}

/**
 * Konfigurasi milik sync.js / sync-pg.js, DIBACA ULANG dari sheet Pengaturan setiap titik masuk dijalankan
 * (muatKonfigurasi_ tidak pernah melempar). KONFIG di tingkat atas hanya dibuat sekali saat berkas dimuat;
 * memakainya langsung membuat titik masuk yang dijalankan dua kali dalam satu eksekusi bekerja dengan
 * data basi (mis. membuat file kelas ganda karena ID File yang baru ditulis belum terbaca).
 */
function pmKonfig() {
  if (typeof muatKonfigurasi_ === 'function') {
    const baru = muatKonfigurasi_();
    if (baru && Array.isArray(baru.galat)) return baru;
  }
  if (typeof KONFIG !== 'undefined' && KONFIG && Array.isArray(KONFIG.galat)) return KONFIG;
  throw pmTolak('Pemuat konfigurasi tidak ditemukan. Tempel juga sync.js (atau sync-pg.js) di proyek Apps Script ini.');
}

/** Baris kelas di Pengaturan untuk satu hasil operasi: menurut nama kelas, atau menurut kunci unit (hasil galat tidak membawa nama). */
function pmBarisHasil(daftar, h, kunciDari) {
  return daftar.filter(function (x) { return x.nama === h.namaKelas || (h.kunci !== undefined && kunciDari(x) === h.kunci); })[0] || null;
}

/**
 * Syarat semua titik masuk baru: konfigurasi termuat dan tidak bermasalah.
 * perluPengaturan: sheet Pengaturan wajib ada (bila tidak, petunjuk menjalankan Siapkan Pengaturan).
 */
function pmSyaratPengaturan(perluPengaturan) {
  const konf = pmKonfig();
  if (konf.galat.length) {
    throw pmTolak('Sheet Pengaturan bermasalah (' + konf.galat.length + '); tidak ada yang dijalankan atau diubah. Betulkan dulu:\n- ' +
      konf.galat.slice(0, 8).join('\n- ') + (konf.galat.length > 8 ? '\n- ... dan ' + (konf.galat.length - 8) + ' lainnya' : ''));
  }
  if (perluPengaturan && !konf.ada) {
    throw pmTolak('Sheet Pengaturan belum ada. Jalankan menu SiPaGi > Pemasangan > Siapkan Pengaturan dulu.');
  }
  return konf;
}

function pmLembarPengaturan() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lembar = ss ? ss.getSheetByName(PM_SHEET_PENGATURAN) : null;
  if (!lembar) throw pmTolak('Sheet Pengaturan tidak ditemukan di file ini.');
  return lembar;
}

/** Mode Master: kosong dianggap IMPORTRANGE (rencana 4.4, batas Master lama). */
function pmModeMaster(konf) {
  return konf.modeMaster === 'SALIN' ? 'SALIN' : 'IMPORTRANGE';
}

/* -------------------------------------------------------------------
   siapkanPengaturan (menu: Siapkan Pengaturan)
   ------------------------------------------------------------------- */

function pmBukanPlaceholder(v) {
  return typeof v === 'string' && v.trim() !== '' && v.indexOf('ISI') !== 0;
}

/**
 * Nilai awal dari konstanta kode yang ada. Dibaca DI DALAM fungsi (typeof), tidak di tingkat atas.
 * Hanya konstanta: ID file TIDAK pernah diambil dari komentar kode. Placeholder ("ISI...") dikosongkan.
 */
function pmNilaiAwalPengaturan() {
  const nilai = {
    kode: (typeof KODE_SEKOLAH !== 'undefined' && pmBukanPlaceholder(KODE_SEKOLAH)) ? KODE_SEKOLAH : '',
    nama: (typeof NAMA_SEKOLAH !== 'undefined' && pmBukanPlaceholder(NAMA_SEKOLAH)) ? NAMA_SEKOLAH : '',
    area: (typeof AREA_SEKOLAH !== 'undefined' && typeof AREA_SEKOLAH === 'string') ? AREA_SEKOLAH : '',
    jenjang: (typeof JENJANG_SEKOLAH !== 'undefined' && typeof JENJANG_SEKOLAH === 'string') ? JENJANG_SEKOLAH : '',
    link: (typeof LINK_LHM !== 'undefined' && pmBukanPlaceholder(LINK_LHM)) ? LINK_LHM : '',
    materi: (typeof AKTIFKAN_MATERI !== 'undefined' && AKTIFKAN_MATERI === true) ? 'Ya' : 'Tidak',
    kelas: [],
  };
  const daftar = (typeof KELAS_DIHARAPKAN !== 'undefined' && Array.isArray(KELAS_DIHARAPKAN)) ? KELAS_DIHARAPKAN : [];
  const peta = (typeof FILE_KELAS !== 'undefined' && FILE_KELAS && typeof FILE_KELAS === 'object') ? FILE_KELAS : {};
  const khusus = (typeof KAPASITAS_KELAS_KHUSUS !== 'undefined' && KAPASITAS_KELAS_KHUSUS && typeof KAPASITAS_KELAS_KHUSUS === 'object') ? KAPASITAS_KELAS_KHUSUS : {};
  const pakaiNormal = typeof normalKelas === 'function';
  daftar.forEach(function (nama) {
    if (!pmBukanPlaceholder(String(nama)) || nilai.kelas.length >= PM_PENG_BARIS_KELAS_AKHIR - PM_PENG_BARIS_KELAS + 1) return;
    const kunci = pakaiNormal ? normalKelas(nama) : String(nama);
    const id = typeof peta[kunci] === 'string' ? peta[kunci].trim() : '';
    const kap = (typeof khusus[kunci] === 'number' && isFinite(khusus[kunci])) ? khusus[kunci] : '';
    nilai.kelas.push({ nama: String(nama).trim(), idFile: id, kapasitas: kap });
  });
  return nilai;
}

function pmSheetBerisi(lembar) {
  return lembar.getLastRow() >= 1;
}

function pmValidasiDaftar(daftar, bantuan) {
  return SpreadsheetApp.newDataValidation().requireValueInList(daftar, true).setAllowInvalid(false).setHelpText(bantuan).build();
}

function pmValidasiRumus(rumus, bantuan) {
  return SpreadsheetApp.newDataValidation().requireFormulaSatisfied(rumus).setAllowInvalid(false).setHelpText(bantuan).build();
}

/**
 * Membuat sheet "Pengaturan" (4.6) di spreadsheet tempat skrip berjalan. MENOLAK menimpa sheet yang sudah
 * berisi. Sheet yang ada tetapi kosong dipakai. Nilai awal dari konstanta kode (pmNilaiAwalPengaturan).
 */
function siapkanPengaturan(opsi) {
  opsi = pmOpsiMenu(opsi);
  return pmMenu('Siapkan Pengaturan', opsi, function () {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw pmTolak('Skrip ini tidak terikat pada spreadsheet. Jalankan dari Apps Script milik Master Rekap.');
    const ada = ss.getSheetByName(PM_SHEET_PENGATURAN);
    if (ada && pmSheetBerisi(ada)) {
      throw pmTolak('Sheet "Pengaturan" sudah berisi; tidak ditimpa dan tidak ada yang diubah. Ubah isinya langsung di sheet itu.');
    }
    const awal = pmNilaiAwalPengaturan();
    const baris = [
      ada ? 'Sheet "Pengaturan" yang masih kosong akan diisi.' : 'Sheet "Pengaturan" baru akan dibuat.',
      'Nilai awal diambil dari konstanta di kode skrip ini: kode ' + (awal.kode || '(kosong)') + ', jenjang ' + (awal.jenjang || '(kosong)') +
        ', ' + awal.kelas.length + ' kelas.',
      'Yang kosong (tahun ajaran, ID folder, ID template, perkiraan siswa) harus Anda isi sendiri.',
    ];
    if (!pmKonfirmasi(opsi, 'Siapkan Pengaturan', baris)) {
      return { selesai: false, dibatalkan: true, pesan: 'Dibatalkan oleh pengguna; tidak ada yang diubah.' };
    }
    return pmDenganKunci(function () {
      const lembar = ada || ss.insertSheet(PM_SHEET_PENGATURAN);
      pmTulisKerangkaPengaturan(lembar, awal);
      const pesan = 'Sheet Pengaturan siap dengan ' + awal.kelas.length + ' baris kelas. Isi yang masih kosong, lalu jalankan menu Pemasangan yang diperlukan.';
      pmLapor(opsi, 'Siapkan Pengaturan', pesan);
      return { selesai: true, dibuat: !ada, kelas: awal.kelas.length, pesan: pesan };
    });
  });
}

function pmTulisKerangkaPengaturan(lembar, awal) {
  // Bagian A: judul (baris 1), label + nilai awal + bantuan (baris 2..16).
  const nilaiA = [
    awal.kode, awal.nama, awal.area, awal.jenjang, awal.link, '', '', '', '', awal.materi,
    'IMPORTRANGE', 'Tidak', '', '', '',
  ];
  lembar.getRange(1, 1, 1, 3).setValues([['Bagian A: identitas dan pengaturan sekolah', 'Nilai', 'Keterangan']]).setFontWeight('bold');
  const a = PM_PENG_LABEL_A.map(function (label, i) { return [label, nilaiA[i], PM_PENG_BANTUAN_A[i]]; });
  // Sel teks (B2:B9 dan jam B14:B15) berformat teks supaya "0,6,12,18" atau "2026-2027" tidak ditafsirkan Sheets.
  // B10 (angka, divalidasi ISNUMBER), B11:B13 (daftar), dan B16 sengaja TIDAK berformat teks.
  lembar.getRange(2, 2, 8, 1).setNumberFormat('@');
  lembar.getRange(14, 2, 2, 1).setNumberFormat('@');
  lembar.getRange(2, 1, 15, 3).setValues(a);
  // Bagian B: judul bagian (baris 18), judul kolom (baris 19).
  lembar.getRange(18, 1, 1, 1).setValues([['Bagian B: daftar kelas (satu baris per kelas; kolom bertanda otomatis diisi menu)']]).setFontWeight('bold');
  lembar.getRange(PM_PENG_BARIS_JUDUL_B, 1, 1, 8).setValues([PM_PENG_JUDUL_B]).setFontWeight('bold');
  lembar.getRange(PM_PENG_BARIS_KELAS, 1, PM_PENG_BARIS_KELAS_AKHIR - PM_PENG_BARIS_KELAS + 1, 1).setNumberFormat('@');
  if (awal.kelas.length) {
    lembar.getRange(PM_PENG_BARIS_KELAS, 1, awal.kelas.length, 8).setValues(awal.kelas.map(function (k) {
      return [k.nama, '', '', '', k.kapasitas, k.idFile, '', ''];
    }));
  }
  pmPasangValidasiPengaturan(lembar);
  pmPasangProteksiPengaturan(lembar);
}

/** Validasi 4.6: dropdown, pola kode, tahun ajaran, cadangan 3..5, Ya/Tidak, jam, nama kelas unik (COUNTIF). */
function pmPasangValidasiPengaturan(lembar) {
  const pasang = function (a1, dv) { lembar.getRange(a1).setDataValidation(dv); };
  pasang('B2', pmValidasiRumus('=REGEXMATCH(TO_TEXT(B2),"^[A-Z0-9]{3,12}$")', 'Huruf besar dan angka saja, 3-12 karakter.'));
  pasang('B3', pmValidasiRumus('=LEN(TRIM(B3))>0', 'Nama sekolah tidak boleh kosong.'));
  pasang('B5', pmValidasiDaftar(['PG', 'TK', 'SD', 'SMP', 'SMA'], 'Pilih PG, TK, SD, SMP, atau SMA.'));
  pasang('B6', pmValidasiRumus('=OR(B6="",LEFT(B6,8)="https://")', 'Kosong, atau diawali https://'));
  pasang('B7', pmValidasiRumus('=AND(REGEXMATCH(TO_TEXT(B7),"^\\d{4}-\\d{4}$"),VALUE(RIGHT(B7,4))=VALUE(LEFT(B7,4))+1)', 'Bentuknya 2026-2027 (tahun kedua = tahun pertama + 1).'));
  pasang('B10', pmValidasiRumus('=AND(ISNUMBER(B10),B10>=3,B10<=5,B10=INT(B10))', 'Bilangan bulat 3 sampai 5.'));
  pasang('B11', pmValidasiDaftar(['Ya', 'Tidak'], 'Pilih Ya atau Tidak.'));
  pasang('B12', pmValidasiDaftar(['IMPORTRANGE', 'SALIN'], 'IMPORTRANGE atau SALIN.'));
  pasang('B13', pmValidasiDaftar(['Ya', 'Tidak'], 'Pilih Ya atau Tidak.'));
  const jam = '=OR(B14="",REGEXMATCH(TO_TEXT(B14),"^([01]?[0-9]|2[0-3])(,([01]?[0-9]|2[0-3]))*$"))';
  pasang('B14', pmValidasiRumus(jam, 'Daftar jam 0-23 dipisah koma, mis. 0,6,12,18.'));
  pasang('B15', pmValidasiRumus(jam.replace(/B14/g, 'B15'), 'Daftar jam 0-23 dipisah koma, mis. 2,8,14,20.'));
  const a1 = 'A' + PM_PENG_BARIS_KELAS + ':A' + PM_PENG_BARIS_KELAS_AKHIR;
  const awalA = 'A' + PM_PENG_BARIS_KELAS;
  const tetapA = '$A$' + PM_PENG_BARIS_KELAS + ':$A$' + PM_PENG_BARIS_KELAS_AKHIR;
  pasang(a1, pmValidasiRumus('=OR(' + awalA + '="",AND(LEN(' + awalA + ')<=20,' + awalA + '=TRIM(' + awalA + '),COUNTIF(' + tetapA + ',' + awalA + ')=1))',
    'Maksimal 20 karakter, tanpa spasi di awal/akhir, tidak boleh kembar.'));
  const awalC = 'C' + PM_PENG_BARIS_KELAS;
  pasang('C' + PM_PENG_BARIS_KELAS + ':C' + PM_PENG_BARIS_KELAS_AKHIR,
    pmValidasiRumus('=OR(' + awalC + '="",AND(ISNUMBER(' + awalC + '),' + awalC + '>=1,' + awalC + '<=' + MAKS_KAPASITAS + ',' + awalC + '=INT(' + awalC + ')))',
      'Bilangan bulat 1 sampai ' + MAKS_KAPASITAS + '.'));
}

/** Kolom otomatis diproteksi mode peringatan (tetap bisa diubah, tetapi diberi peringatan). */
function pmPasangProteksiPengaturan(lembar) {
  const lindungi = function (a1, deskripsi) { lembar.getRange(a1).protect().setWarningOnly(true).setDescription(deskripsi); };
  lindungi('B12', 'Mode Master: diubah oleh menu, bukan diketik.');
  lindungi('B16', 'Diisi otomatis oleh menu.');
  lindungi('D' + PM_PENG_BARIS_KELAS + ':H' + PM_PENG_BARIS_KELAS_AKHIR, 'Kolom otomatis: diisi oleh menu Pemasangan.');
}

/* -------------------------------------------------------------------
   Penulisan balik ke Pengaturan
   ------------------------------------------------------------------- */

function pmCap(teks, maks) {
  const s = String(teks === null || teks === undefined ? '' : teks);
  return s.length > maks ? s.slice(0, maks - 3) + '...' : s;
}

/**
 * Menulis balik hasil ke baris kelas di Pengaturan. ID File yang SUDAH terisi tidak pernah ditimpa dengan
 * nilai lain (dilaporkan sebagai peringatan). Mengembalikan jumlah baris yang ditulis dan peringatannya.
 *   perubahan: [{baris, kapasitas?, idFile?, status?, diperiksa?}]
 */
function pmTulisBalikPengaturan(lembar, perubahan) {
  const peringatan = [];
  let ditulis = 0;
  perubahan.forEach(function (p) {
    if (p.idFile) {
      const sel = lembar.getRange(p.baris, PM_PENG_KOLOM_ID);
      const sekarang = String(sel.getValue() === null || sel.getValue() === undefined ? '' : sel.getValue()).trim();
      if (sekarang !== '' && sekarang !== p.idFile) {
        peringatan.push('Baris ' + p.baris + ': ID File sudah terisi dengan nilai lain; TIDAK ditimpa.');
        return;
      }
      if (sekarang === '') sel.setValue(p.idFile);
    }
    if (p.kapasitas !== undefined && p.kapasitas !== null) lembar.getRange(p.baris, PM_PENG_KOLOM_KAPASITAS).setValue(p.kapasitas);
    if (p.status !== undefined) lembar.getRange(p.baris, PM_PENG_KOLOM_STATUS).setValue(pmCap(p.status, 200));
    if (p.diperiksa !== undefined) lembar.getRange(p.baris, PM_PENG_KOLOM_DIPERIKSA).setValue(p.diperiksa);
    ditulis++;
  });
  return { ditulis: ditulis, peringatan: peringatan };
}

function pmCapWaktu(opsi) {
  const w = pmTanggalWaktu(pmSekarang(opsi));
  return w.tanggal + ' ' + w.jam;
}

/* -------------------------------------------------------------------
   Buat File Kelas dari Pengaturan
   ------------------------------------------------------------------- */

/**
 * Menu "Buat File Kelas": membaca baris kelas bagian B; baris yang kolom ID File-nya sudah terisi DILEWATI
 * (tidak pernah ditimpa); memakai ID Template Kelas (B9), ID Folder Sekolah (B8), Cadangan Siswa (B10),
 * Tahun Ajaran (B7) dan Jenjang (B5); lalu menulis balik ID File, Kapasitas, dan Status.
 */
function buatFileKelasDariPengaturan(opsi) {
  opsi = pmOpsiMenu(opsi);
  return pmMenu('Buat File Kelas', opsi, function () {
    const konf = pmSyaratPengaturan(true);
    const kurang = [];
    if (!konf.tahunAjaran) kurang.push('Tahun Ajaran (B7)');
    if (!konf.idFolder) kurang.push('ID Folder Sekolah (B8)');
    if (!konf.idTemplate) kurang.push('ID Template Kelas (B9)');
    if (kurang.length) throw pmTolak('Isi dulu di sheet Pengaturan: ' + kurang.join(', ') + '. Tidak ada file yang dibuat.');
    if (!konf.kelas.length) throw pmTolak('Bagian B sheet Pengaturan belum berisi kelas. Tidak ada file yang dibuat.');
    const baru = konf.kelas.filter(function (x) { return x.idFile === ''; });
    const dilewati = konf.kelas.length - baru.length;
    if (!baru.length) {
      const pesan = 'Semua ' + dilewati + ' kelas sudah punya ID File; tidak ada yang dibuat.';
      pmLapor(opsi, 'Buat File Kelas', pesan);
      return { selesai: true, dibuat: [], dilewati: dilewati, ditulisBalik: 0, pesan: pesan };
    }
    const tanpaPerkiraan = baru.filter(function (x) { return x.perkiraan === null; });
    if (tanpaPerkiraan.length) {
      throw pmTolak('Perkiraan Siswa belum diisi untuk: ' + tanpaPerkiraan.map(function (x) { return x.nama; }).join(', ') + '. Tidak ada file yang dibuat.');
    }
    const cadangan = konf.cadangan !== null ? konf.cadangan : CADANGAN_SISWA;
    const daftar = baru.map(function (x) {
      return { namaKelas: x.nama, tahunAjaran: konf.tahunAjaran, jenjang: konf.jenjang, perkiraanSiswa: x.perkiraan,
        idTemplate: konf.idTemplate, idFolder: konf.idFolder, waliKelas: x.wali || undefined };
    });
    const bukaOpsi = Object.assign({}, opsi, { cadangan: cadangan });
    const hasil = buatFileKelas(daftar, bukaOpsi);
    const lembar = pmLembarPengaturan();
    const perubahan = [];
    (hasil.hasil || []).forEach(function (h) {
      const baris = pmBarisHasil(baru, h, function (x) { return konf.idFolder + '|' + x.nama + '|' + konf.tahunAjaran; });
      if (!baris) return;
      if (h.idFile) {
        perubahan.push({ baris: baris.baris, idFile: h.idFile, kapasitas: h.kapasitas,
          status: h.status === 'dibuat' ? 'Dibuat' : 'Perlu diperiksa: ' + h.audit, diperiksa: pmCapWaktu(opsi) });
      } else if (h.status === 'gagal') {
        perubahan.push({ baris: baris.baris, status: 'Gagal: ' + h.pesan });
      }
    });
    const tulis = perubahan.length ? pmDenganKunci(function () { return pmTulisBalikPengaturan(lembar, perubahan); }) : { ditulis: 0, peringatan: [] };
    const keluar = Object.assign({}, hasil, { dilewati: dilewati, ditulisBalik: tulis.ditulis,
      peringatan: (hasil.peringatan || []).concat(tulis.peringatan) });
    const ringkas = hasil.dibatalkan ? hasil.pesan
      : (hasil.galat && hasil.galat.length) ? hasil.pesan
      : 'Dibuat ' + (hasil.dibuat || []).length + ' file, dilewati ' + dilewati + ' (sudah punya ID File), ditulis balik ' + tulis.ditulis + ' baris.' +
        (hasil.tertunda ? ' ' + hasil.tertunda + ' kelas BELUM dikerjakan (batas waktu): jalankan menu ini sekali lagi.' : '') +
        (hasil.gagal ? ' ' + hasil.gagal + ' gagal; lihat kolom Status.' : '') +
        (keluar.peringatan.length ? '\nPeringatan:\n- ' + keluar.peringatan.join('\n- ') : '');
    keluar.pesan = ringkas;
    pmLapor(opsi, 'Buat File Kelas', ringkas);
    return keluar;
  });
}

/* -------------------------------------------------------------------
   Perbesar Kapasitas / Periksa Rumus / Perbaiki Rumus dari Pengaturan
   ------------------------------------------------------------------- */

/**
 * Memilih kelas (yang punya ID File) dari Pengaturan: opsi.pilihan (larik nama, teks berkoma, atau 'semua')
 * atau, bila tidak diberikan, lewat kotak isian. null = dibatalkan.
 */
function pmPilihKelas(konf, opsi, judul) {
  const layak = konf.kelas.filter(function (x) { return x.idFile !== ''; });
  if (!layak.length) throw pmTolak('Belum ada kelas yang punya ID File di Pengaturan. Jalankan Buat File Kelas dulu, atau isi kolom ID File.');
  let pilihan = opsi.pilihan;
  if (pilihan === undefined || pilihan === null) {
    const ui = SpreadsheetApp.getUi();
    const r = ui.prompt(judul, 'Ketik nama kelas dipisah koma, atau SEMUA.\nKelas yang punya file: ' +
      layak.map(function (x) { return x.nama; }).join(', '), ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return null;
    pilihan = r.getResponseText();
  }
  if (typeof pilihan === 'string') pilihan = pilihan.split(',');
  const nama = (Array.isArray(pilihan) ? pilihan : []).map(function (p) { return String(p).trim(); }).filter(function (p) { return p !== ''; });
  if (!nama.length) throw pmTolak('Tidak ada kelas yang dipilih. Tidak ada yang diubah.');
  if (nama.some(function (p) { return p.toLowerCase() === 'semua'; })) return layak;
  const terpilih = [];
  const asing = [];
  nama.forEach(function (p) {
    const x = layak.filter(function (y) { return y.nama.toLowerCase() === p.toLowerCase(); })[0];
    if (!x) { asing.push(p); } else if (terpilih.indexOf(x) === -1) { terpilih.push(x); }
  });
  if (asing.length) throw pmTolak('Kelas tidak ditemukan (atau belum punya ID File): ' + asing.join(', ') + '. Tidak ada yang diubah.');
  return terpilih;
}

function pmDaftarDariPengaturan(konf, kelas) {
  return kelas.map(function (x) { return { idFile: x.idFile, jenjang: konf.jenjang, namaKelas: x.nama }; });
}

/**
 * Menu "Perbesar Kapasitas": kapasitas baru = kapasitas(Perkiraan Siswa, Cadangan Siswa) dari Pengaturan.
 * Perbesar ke N > 25 DITOLAK selama Mode Master = IMPORTRANGE (kosong dianggap IMPORTRANGE): Master lama
 * hanya mengambil Rekap Kelas!A2:P301 (25 siswa x 12 bulan) dan memotong sisanya tanpa galat.
 */
function perbesarKapasitasDariPengaturan(opsi) {
  opsi = pmOpsiMenu(opsi);
  return pmMenu('Perbesar Kapasitas', opsi, function () {
    const konf = pmSyaratPengaturan(true);
    const pilih = pmPilihKelas(konf, opsi, 'Perbesar Kapasitas');
    if (pilih === null) return { selesai: false, dibatalkan: true, pesan: 'Dibatalkan; tidak ada yang diubah.' };
    const tanpaPerkiraan = pilih.filter(function (x) { return x.perkiraan === null; });
    if (tanpaPerkiraan.length) {
      throw pmTolak('Perkiraan Siswa belum diisi untuk: ' + tanpaPerkiraan.map(function (x) { return x.nama; }).join(', ') + '. Tidak ada yang diubah.');
    }
    const cadangan = konf.cadangan !== null ? konf.cadangan : CADANGAN_SISWA;
    const tolak = [];
    pilih.forEach(function (x) {
      let Nbaru;
      try {
        Nbaru = kapasitas(x.perkiraan, cadangan);   // > 40 melempar: kelas harus dipecah
      } catch (e) {
        throw pmTolak('Kelas ' + x.nama + ': ' + e.message + '. Tidak ada yang diubah.');
      }
      const Nlama = bacaKapasitasFile(SpreadsheetApp.openById(x.idFile));
      if (Nbaru > Nlama && Nbaru > PM_MAKS_BARIS_MASTER_LAMA && pmModeMaster(konf) === 'IMPORTRANGE') {
        tolak.push(x.nama + ' (' + Nlama + ' -> ' + Nbaru + ')');
      }
    });
    if (tolak.length) {
      throw pmTolak('Perbesar Kapasitas ke lebih dari ' + PM_MAKS_BARIS_MASTER_LAMA + ' siswa DITOLAK selama Mode Master = IMPORTRANGE: ' +
        'Master memakai IMPORTRANGE Rekap Kelas!A2:P301 (paling banyak ' + PM_MAKS_BARIS_MASTER_LAMA + ' siswa per kelas) dan memotong sisanya tanpa galat. ' +
        'Kelas yang ditolak: ' + tolak.join(', ') + '. Alihkan Master ke mode SALIN dulu. Tidak ada yang diubah.');
    }
    const daftar = pilih.map(function (x) {
      return { idFile: x.idFile, jenjang: konf.jenjang, namaKelas: x.nama, perkiraanSiswa: x.perkiraan };
    });
    const hasil = perbesarKapasitas(daftar, Object.assign({}, opsi, { cadangan: cadangan }));
    const perubahan = [];
    (hasil.hasil || []).forEach(function (h) {
      const x = pmBarisHasil(pilih, h, function (y) { return y.idFile; });
      if (!x) return;
      if (h.status === 'diperbesar' || h.status === 'perlu-diperiksa') {
        perubahan.push({ baris: x.baris, kapasitas: h.Nbaru,
          status: (h.status === 'diperbesar' ? 'Diperbesar ke ' + h.Nbaru : 'Diperbesar ke ' + h.Nbaru + ', perlu diperiksa: ' + h.audit), diperiksa: pmCapWaktu(opsi) });
      } else if (h.status === 'gagal') {
        perubahan.push({ baris: x.baris, status: 'Gagal: ' + h.pesan });
      }
    });
    const tulis = perubahan.length ? pmDenganKunci(function () { return pmTulisBalikPengaturan(pmLembarPengaturan(), perubahan); }) : { ditulis: 0, peringatan: [] };
    const peringatan = (hasil.peringatan || []).concat(tulis.peringatan);
    const keluar = Object.assign({}, hasil, { ditulisBalik: tulis.ditulis, peringatan: peringatan });
    keluar.pesan = hasil.dibatalkan ? hasil.pesan
      : (hasil.pesan ? hasil.pesan + ' ' : '') + 'Ditulis balik ' + tulis.ditulis + ' baris.' +
        (hasil.tertunda ? ' ' + hasil.tertunda + ' kelas BELUM dikerjakan (batas waktu): jalankan sekali lagi.' : '') +
        (hasil.gagal ? ' ' + hasil.gagal + ' gagal; lihat kolom Status.' : '') +
        (peringatan.length ? '\nPeringatan:\n- ' + peringatan.join('\n- ') : '');
    pmLapor(opsi, 'Perbesar Kapasitas', keluar.pesan);
    return keluar;
  });
}

/** Menu "Periksa Rumus": hanya membaca file kelas; Status dan Diperiksa di Pengaturan diperbarui. */
function periksaRumusDariPengaturan(opsi) {
  opsi = pmOpsiMenu(opsi);
  return pmMenu('Periksa Rumus', opsi, function () {
    const konf = pmSyaratPengaturan(true);
    const pilih = pmPilihKelas(konf, opsi, 'Periksa Rumus');
    if (pilih === null) return { selesai: false, dibatalkan: true, pesan: 'Dibatalkan; tidak ada yang diperiksa.' };
    const daftar = pilih.map(function (x) {
      return { idFile: x.idFile, jenjang: konf.jenjang, namaKelas: x.nama, N: x.kapasitas === null ? undefined : x.kapasitas };
    });
    const hasil = periksaRumus(daftar, opsi);
    const perubahan = hasil.map(function (h, i) {
      return { baris: pilih[i].baris, status: h.bersih ? 'Sesuai cetak biru' : 'Perlu diperiksa: ' + h.ringkas, diperiksa: pmCapWaktu(opsi) };
    });
    const tulis = pmDenganKunci(function () { return pmTulisBalikPengaturan(pmLembarPengaturan(), perubahan); });
    const bersih = hasil.filter(function (h) { return h.bersih; }).length;
    const pesan = bersih + ' dari ' + hasil.length + ' kelas sesuai cetak biru.' +
      hasil.filter(function (h) { return !h.bersih; }).map(function (h) { return '\n- ' + h.namaKelas + ': ' + h.ringkas; }).join('');
    pmLapor(opsi, 'Periksa Rumus', pesan);
    return { selesai: true, hasil: hasil, ditulisBalik: tulis.ditulis, pesan: pesan };
  });
}

/** Menu "Perbaiki Rumus": cadangan, tulis ulang rumus menyimpang dari cetak biru, audit (perbaikiRumus). */
function perbaikiRumusDariPengaturan(opsi) {
  opsi = pmOpsiMenu(opsi);
  return pmMenu('Perbaiki Rumus', opsi, function () {
    const konf = pmSyaratPengaturan(true);
    const pilih = pmPilihKelas(konf, opsi, 'Perbaiki Rumus');
    if (pilih === null) return { selesai: false, dibatalkan: true, pesan: 'Dibatalkan; tidak ada yang diubah.' };
    const hasil = perbaikiRumus(pmDaftarDariPengaturan(konf, pilih), opsi);
    const perubahan = [];
    (hasil.hasil || []).forEach(function (h) {
      const x = pmBarisHasil(pilih, h, function (y) { return y.idFile; });
      if (!x) return;
      if (h.status === 'diperbaiki') perubahan.push({ baris: x.baris, status: 'Rumus diperbaiki', diperiksa: pmCapWaktu(opsi) });
      else if (h.status === 'sesuai') perubahan.push({ baris: x.baris, status: 'Sesuai cetak biru', diperiksa: pmCapWaktu(opsi) });
      else if (h.status === 'perlu-diperiksa') perubahan.push({ baris: x.baris, status: 'Perlu diperiksa: ' + h.audit, diperiksa: pmCapWaktu(opsi) });
      else if (h.status === 'gagal') perubahan.push({ baris: x.baris, status: 'Gagal: ' + h.pesan });
    });
    const tulis = perubahan.length ? pmDenganKunci(function () { return pmTulisBalikPengaturan(pmLembarPengaturan(), perubahan); }) : { ditulis: 0, peringatan: [] };
    const keluar = Object.assign({}, hasil, { ditulisBalik: tulis.ditulis });
    keluar.pesan = hasil.dibatalkan ? hasil.pesan
      : (hasil.pesan ? hasil.pesan + ' ' : '') + 'Ditulis balik ' + tulis.ditulis + ' baris.' +
        (hasil.tertunda ? ' ' + hasil.tertunda + ' kelas BELUM dikerjakan (batas waktu): jalankan sekali lagi.' : '') +
        (hasil.gagal ? ' ' + hasil.gagal + ' gagal; lihat kolom Status.' : '');
    pmLapor(opsi, 'Perbaiki Rumus', keluar.pesan);
    return keluar;
  });
}

/* -------------------------------------------------------------------
   Pasang Kunci Sinkron
   ------------------------------------------------------------------- */

/**
 * Menyimpan APP_URL dan SYNC_SECRET ke Script Properties lewat dua kotak isian. Nilainya TIDAK pernah
 * ditampilkan kembali, dicatat ke log, atau ditulis ke sheet; laporan hanya "terpasang, N karakter".
 * Pesan galat juga tidak mengulang nilai yang diketik.
 */
function pasangKunciSinkron(opsi) {
  opsi = pmOpsiMenu(opsi);
  return pmMenu('Pasang Kunci Sinkron', opsi, function () {
    pmSyaratPengaturan(false);
    const ui = SpreadsheetApp.getUi();
    const a = ui.prompt('Pasang Kunci Sinkron (1 dari 2)', 'Alamat aplikasi di Vercel, diawali https:// (tanpa garis miring di akhir).', ui.ButtonSet.OK_CANCEL);
    if (a.getSelectedButton() !== ui.Button.OK) return { selesai: false, dibatalkan: true, pesan: 'Dibatalkan; tidak ada yang disimpan.' };
    const alamat = String(a.getResponseText() || '').trim().replace(/\/+$/, '');
    if (!/^https:\/\/[^\s\/]+[^\s]*$/.test(alamat)) {
      throw pmTolak('Alamat aplikasi harus diawali https:// dan tanpa spasi. Tidak ada yang disimpan.');
    }
    const b = ui.prompt('Pasang Kunci Sinkron (2 dari 2)',
      'Kunci sinkron bersama (sama untuk semua sekolah, sama dengan SYNC_SHARED_SECRET di Vercel). Nilainya tidak akan ditampilkan lagi.', ui.ButtonSet.OK_CANCEL);
    if (b.getSelectedButton() !== ui.Button.OK) return { selesai: false, dibatalkan: true, pesan: 'Dibatalkan; tidak ada yang disimpan.' };
    const kunci = String(b.getResponseText() || '').trim();
    if (kunci.length < PM_MIN_KUNCI || /\s/.test(kunci)) {
      throw pmTolak('Kunci sinkron kosong, berspasi, atau lebih pendek dari ' + PM_MIN_KUNCI + ' karakter. Tidak ada yang disimpan.');
    }
    const prop = PropertiesService.getScriptProperties();
    prop.setProperty(PM_PROP_APP_URL, alamat);
    prop.setProperty(PM_PROP_SYNC_SECRET, kunci);
    const pesan = 'Kunci sinkron terpasang, ' + kunci.length + ' karakter. Alamat aplikasi terpasang. Nilainya tidak ditampilkan lagi.';
    pmLapor(opsi, 'Pasang Kunci Sinkron', pesan);
    return { selesai: true, terpasang: true, panjangKunci: kunci.length, pesan: pesan };
  });
}

/* -------------------------------------------------------------------
   Submenu Pemasangan (dipanggil onOpen di sync.js / sync-pg.js bila fungsi ini ada)
   ------------------------------------------------------------------- */

/** Hanya item yang sudah ada fungsinya (Fase 3). Item Fase 4/5 menyusul. */
function menuPemasangan_(ui) {
  return ui.createMenu('Pemasangan')
    .addItem('Siapkan Pengaturan', 'siapkanPengaturan')
    .addItem('Buat File Kelas', 'buatFileKelasDariPengaturan')
    .addItem('Perbesar Kapasitas', 'perbesarKapasitasDariPengaturan')
    .addItem('Periksa Rumus', 'periksaRumusDariPengaturan')
    .addItem('Perbaiki Rumus', 'perbaikiRumusDariPengaturan')
    .addItem('Pasang Kunci Sinkron', 'pasangKunciSinkron');
}

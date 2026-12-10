# Fixture cetak biru rumus

Rumus asli template spreadsheet kelas dan Master Rekap, diambil 9 Desember
2026 dengan `scripts/ekstrak-cetak-biru.py`. Dipakai uji golden generator
(`docs/RENCANA_OTOMASI_PEMASANGAN.md` bagian 4.3).

**Tidak berisi data pribadi.** Yang disimpan hanya teks rumus, rentang grafik,
validasi data, format bersyarat, dan sel gabung. Nilai sel tidak disimpan, dan
ID file Google diganti `<ID_FILE>`. Saat dibuat, isinya dipindai terhadap
seluruh nama, NIS, dan nomor WA di file sumbernya; hasilnya nihil.

| Berkas | Sumber | Catatan |
|---|---|---|
| `template-sd-25.json` | SD Pati, Kelas 3 | template baku 25 siswa; masih memuat cacat P1-P7 |
| `template-sd-26-dilebarkan.json` | SD Pati, Kelas 6 | dilebarkan manual; **contoh kesalahan, bukan acuan** |
| `template-pg-25.json` | PG Kudus, PG Kecil | memuat cacat P8, P9 |
| `template-tk-25.json` | TK Pati, TK A1 | identik dengan PG, kecuali isi tabel peta |
| `template-master-sd.json` | Master Rekap SD Pati | slot IMPORTRANGE 300 baris |
| `template-master-pg.json` | Master Rekap PG Kudus | slot ketiga meleset satu baris (A603) |

Audit 10 Desember 2026: seluruh 10 file kelas PG (Jepara, Juwana, Pati,
Kudus) dan TK A1 dibandingkan dengan fixture ini memakai ekstraktor yang
sama. Rumus, validasi, format bersyarat, sel gabung, dan tabel Keterangan
identik, kecuali satu rumus nama yang tertimpa ketikan (rencana 3.5 A2).

Format: `sheet[].rumus[]` berisi `rentang` (mis. `J2:J99`) dan
`rumus_sel_pertama`. Semua sel dalam rentang memiliki rumus yang sama secara
relatif. Sel bertanda `larik: true` di Google ditulis sebagai
`=ARRAYFORMULA(...)` (ekspor xlsx membuang pembungkusnya).

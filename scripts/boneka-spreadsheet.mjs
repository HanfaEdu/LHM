/**
 * Emulator Google Sheets/Drive di memori untuk menguji pemasangan.js bagian B
 * (docs/RENCANA_OTOMASI_PEMASANGAN.md, Fase 2). Hanya untuk uji; tidak
 * dipakai di produksi.
 *
 * Yang ditiru (secukupnya untuk operator):
 *   SpreadsheetApp   openById, getActiveSpreadsheet (dunia.buatMaster), flush, newDataValidation, DataValidationCriteria, getUi (jawaban terskrip)
 *   Spreadsheet      getId, getName, getSheetByName, getSheets, insertSheet
 *   Ui               alert (jawaban terskrip), prompt (dunia.ui.isian), createMenu/addItem/addSeparator/addSubMenu/addToUi (hasil di dunia.menu)
 *   Sheet            getRange(a1 | b,k[,nb,nk]), getMaxRows/Columns, getLastRow/getLastColumn, clear, insertColumnsAfter, deleteColumns,
 *                    insertRowsAfter (HANYA di baris terakhir), getCharts/updateChart,
 *                    getConditionalFormatRules/setConditionalFormatRules, protect
 *   Range            getValues/setValues/getFormulas/setFormulas/getValue/setValue/getFormula/setFormula,
 *                    clearContent, moveTo (isi + sel gabung + format), copyTo(dest,{formatOnly}),
 *                    merge/breakApart/getMergedRanges, setDataValidation/getDataValidation,
 *                    setBackground/getBackground, setNumberFormat, setFontWeight, isBlank, protect
 *   Validasi         requireValueInList, requireFormulaSatisfied, setAllowInvalid, setHelpText (dunia.tafsirAngka=true meniru Sheets mengubah "1" menjadi angka kecuali format '@')
 *   DriveApp         getFileById, getFolderById; File.makeCopy/getParents/setTrashed; Folder.getFoldersByName/createFolder
 *   LockService      getDocumentLock/getScriptLock (tryLock/releaseLock)
 *   PropertiesService getScriptProperties
 *
 * TIDAK ditiru (sengaja):
 *   - penyesuaian rujukan otomatis rumus dan rentang grafik (rencana 2.4 butir 4): operator menulis
 *     ulang semuanya. insertColumnsAfter/deleteColumns/moveTo menggeser ISI, sel gabung, format latar,
 *     validasi sel, dan (seperti Google) rentang format bersyarat; moveTo tidak menyentuh format bersyarat;
 *   - penghitungan rumus: getValues() sel berumus berisi ''.
 *
 * Dilarang oleh rencana, dicatat lalu DILEMPARI galat bila dipanggil: hideRows, insertCells, insertRows,
 * insertRowsBefore, deleteRows, serta insertRowsAfter di tengah sheet.
 * Semua panggilan yang mengubah sesuatu masuk dunia.log (urut waktu) untuk diperiksa uji.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const dirFixture = new URL('./data-cetak-biru/', import.meta.url);
const fixture = (nama) => JSON.parse(readFileSync(new URL(nama + '.json', dirFixture), 'utf8'));

/* geserRumus milik pemasangan.js dipakai hanya untuk memperluas rumus fixture ke sel demi sel. */
const ctxPemasangan = {};
vm.createContext(ctxPemasangan);
vm.runInContext(readFileSync(new URL('../pemasangan.js', import.meta.url), 'utf8'), ctxPemasangan);

/* ---------------- A1 ---------------- */
function nomorKolom(h) { let n = 0; for (const c of h) n = n * 26 + c.charCodeAt(0) - 64; return n; }
function hurufKolom(i) { let s = ''; let n = i; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }
function uraiA1(a1) {
  const m = /^\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/.exec(a1);
  if (!m) throw new Error('boneka: A1 tidak dikenal: ' + a1);
  const k1 = nomorKolom(m[1]); const b1 = Number(m[2]);
  return { b1, k1, b2: m[4] ? Number(m[4]) : b1, k2: m[3] ? nomorKolom(m[3]) : k1 };
}
const a1Dari = (r) => (r.b1 === r.b2 && r.k1 === r.k2) ? hurufKolom(r.k1) + r.b1 : hurufKolom(r.k1) + r.b1 + ':' + hurufKolom(r.k2) + r.b2;
const kunciSel = (b, k) => b * 10000 + k;
const bersilang = (a, b) => a.b1 <= b.b2 && b.b1 <= a.b2 && a.k1 <= b.k2 && b.k1 <= a.k2;
const didalam = (a, r) => a.b1 >= r.b1 && a.b2 <= r.b2 && a.k1 >= r.k1 && a.k2 <= r.k2;

/* =================================================================== */
export function buatDunia() {
  const dunia = {
    log: [], ui: { jawaban: [], dialog: [], isian: [] }, tafsirAngka: false, menu: null, kunciPenuh: false, gagalMakeCopy: false,
    properti: new Map(), file: new Map(), folder: new Map(), buku: new Map(), urutId: 0,
  };
  const catat = (op, rinci = {}) => dunia.log.push({ op, ...rinci });
  const idBaru = (awal) => `${awal}_${String(++dunia.urutId).padStart(4, '0')}`;

  /* ---------------- model ---------------- */
  class Lembar {
    constructor(buku, nama, baris, kolom) {
      this.buku = buku; this.nama = nama; this.maxRows = baris; this.maxCols = kolom;
      this.sel = new Map();          // kunci -> {v, f, bg, dv}
      this.gabung = [];              // {b1,k1,b2,k2}
      this.aturanFB = [];            // {kondisi, rentang:[a1]}
      this.grafik = [];              // {id, jenis, rentang:[{sheet,a1}]}
      this.proteksi = [];
    }
    ambil(b, k, buat = false) {
      const kk = kunciSel(b, k);
      let s = this.sel.get(kk);
      if (!s && buat) { s = { v: '', f: '', bg: null, dv: null }; this.sel.set(kk, s); }
      return s;
    }
    periksaDalam(r) {
      if (r.b1 < 1 || r.k1 < 1 || r.b2 > this.maxRows || r.k2 > this.maxCols || r.b2 < r.b1 || r.k2 < r.k1) {
        throw new Error(`Koordinat rentang di luar ukuran sheet "${this.nama}" (${this.maxRows}x${this.maxCols}): ${a1Dari(r)}`);
      }
    }
  }

  const bungkusRentang = (l, r) => new Rentang(l, r);

  class Rentang {
    constructor(lembar, r) { lembar.periksaDalam(r); this.l = lembar; this.r = { ...r }; }
    getSheet() { return new LembarAPI(this.l); }
    getRow() { return this.r.b1; }
    getColumn() { return this.r.k1; }
    getNumRows() { return this.r.b2 - this.r.b1 + 1; }
    getNumColumns() { return this.r.k2 - this.r.k1 + 1; }
    getLastRow() { return this.r.b2; }
    getLastColumn() { return this.r.k2; }
    getA1Notation() { return a1Dari(this.r); }
    _tiap(fn) { for (let b = this.r.b1; b <= this.r.b2; b++) for (let k = this.r.k1; k <= this.r.k2; k++) fn(b, k); }
    _matriks(fn) {
      const m = [];
      for (let b = this.r.b1; b <= this.r.b2; b++) { const baris = []; for (let k = this.r.k1; k <= this.r.k2; k++) baris.push(fn(this.l.ambil(b, k))); m.push(baris); }
      return m;
    }
    getValues() { return this._matriks((s) => (s ? s.v : '')); }
    getFormulas() { return this._matriks((s) => (s ? s.f : '')); }
    getValue() { const s = this.l.ambil(this.r.b1, this.r.k1); return s ? s.v : ''; }
    getFormula() { const s = this.l.ambil(this.r.b1, this.r.k1); return s ? s.f : ''; }
    isBlank() { let kosong = true; this._tiap((b, k) => { const s = this.l.ambil(b, k); if (s && (s.v !== '' || s.f !== '')) kosong = false; }); return kosong; }
    _tulisSel(b, k, nilai) {
      const s = this.l.ambil(b, k, true);
      if (typeof nilai === 'string' && nilai.charAt(0) === '=') { s.f = nilai; s.v = ''; }
      else {
        s.f = '';
        s.v = nilai === null || nilai === undefined ? '' : nilai;
        /* Opt-in (dunia.tafsirAngka): seperti Sheets, teks yang tampak angka menjadi angka kecuali format sel '@'. */
        if (dunia.tafsirAngka && typeof s.v === 'string' && s.fmt !== '@' && /^-?\d+(\.\d+)?$/.test(s.v)) s.v = Number(s.v);
      }
    }
    setNumberFormat(f) { catat('setNumberFormat', { sheet: this.l.nama, a1: a1Dari(this.r), f }); this._tiap((b, k) => { this.l.ambil(b, k, true).fmt = f; }); return this; }
    setFontWeight(w) { this._tiap((b, k) => { this.l.ambil(b, k, true).tebal = w; }); return this; }
    setValues(m) {
      if (m.length !== this.getNumRows() || m.some((x) => x.length !== this.getNumColumns())) throw new Error(`boneka: setValues ${a1Dari(this.r)} dimensi data ${m.length}x${m[0] && m[0].length} tidak cocok`);
      catat('setValues', { sheet: this.l.nama, a1: a1Dari(this.r), sel: m.length * m[0].length });
      m.forEach((baris, i) => baris.forEach((x, j) => this._tulisSel(this.r.b1 + i, this.r.k1 + j, x)));
      return this;
    }
    setValue(x) {
      catat('setValue', { sheet: this.l.nama, a1: a1Dari(this.r) });
      this._tiap((b, k) => this._tulisSel(b, k, x));
      return this;
    }
    setFormulas(m) {
      if (m.length !== this.getNumRows() || m.some((x) => x.length !== this.getNumColumns())) throw new Error(`boneka: setFormulas ${a1Dari(this.r)} dimensi data tidak cocok`);
      catat('setFormulas', { sheet: this.l.nama, a1: a1Dari(this.r), sel: m.length * m[0].length });
      m.forEach((baris, i) => baris.forEach((f, j) => {
        if (typeof f !== 'string') throw new Error('boneka: setFormulas butuh string');
        const s = this.l.ambil(this.r.b1 + i, this.r.k1 + j, true);
        if (f === '') { s.f = ''; s.v = ''; } else { s.f = f; s.v = ''; }
      }));
      return this;
    }
    setFormula(f) {
      catat('setFormula', { sheet: this.l.nama, a1: a1Dari(this.r) });
      this._tiap((b, k) => { const s = this.l.ambil(b, k, true); s.f = f; s.v = ''; });
      return this;
    }
    clearContent() {
      catat('clearContent', { sheet: this.l.nama, a1: a1Dari(this.r) });
      this._tiap((b, k) => { const s = this.l.ambil(b, k); if (s) { s.v = ''; s.f = ''; } });
      return this;
    }
    setBackground(w) { this._tiap((b, k) => { this.l.ambil(b, k, true).bg = w; }); return this; }
    getBackground() { const s = this.l.ambil(this.r.b1, this.r.k1); return s && s.bg ? s.bg : '#ffffff'; }
    getMergedRanges() {
      return this.l.gabung.filter((g) => bersilang(g, this.r)).map((g) => new Rentang(this.l, g));
    }
    merge() {
      if (this.l.gabung.some((g) => bersilang(g, this.r))) throw new Error('boneka: merge menabrak sel gabung lain ' + a1Dari(this.r));
      catat('merge', { sheet: this.l.nama, a1: a1Dari(this.r) });
      this.l.gabung.push({ ...this.r });
      return this;
    }
    breakApart() { this.l.gabung = this.l.gabung.filter((g) => !bersilang(g, this.r)); return this; }
    setDataValidation(dv) {
      catat('setDataValidation', { sheet: this.l.nama, a1: a1Dari(this.r) });
      this._tiap((b, k) => { this.l.ambil(b, k, true).dv = dv ? dv._data : null; });
      return this;
    }
    getDataValidation() { const s = this.l.ambil(this.r.b1, this.r.k1); return s && s.dv ? buatDV(s.dv) : null; }
    protect() {
      const p = { a1: a1Dari(this.r), warningOnly: false, deskripsi: '' };
      this.l.proteksi.push(p); catat('protect', { sheet: this.l.nama, a1: p.a1 });
      return { setWarningOnly(x) { p.warningOnly = x; return this; }, setDescription(d) { p.deskripsi = d; return this; } };
    }
    copyTo(tujuan, opsi) {
      if (!opsi || opsi.formatOnly !== true) throw new Error('boneka: copyTo hanya mendukung {formatOnly: true}');
      catat('copyTo', { sheet: this.l.nama, a1: a1Dari(this.r), ke: a1Dari(tujuan.r), formatOnly: true });
      const nb = this.getNumRows(); const nk = this.getNumColumns();
      tujuan._tiap((b, k) => {
        const asal = this.l.ambil(this.r.b1 + ((b - tujuan.r.b1) % nb), this.r.k1 + ((k - tujuan.r.k1) % nk));
        tujuan.l.ambil(b, k, true).bg = asal ? asal.bg : null;
      });
      return this;
    }
    moveTo(sasaran) {
      const nb = this.getNumRows(); const nk = this.getNumColumns();
      const dest = { b1: sasaran.r.b1, k1: sasaran.r.k1, b2: sasaran.r.b1 + nb - 1, k2: sasaran.r.k1 + nk - 1 };
      if (sasaran.l !== this.l) throw new Error('boneka: moveTo antar sheet tidak ditiru');
      this.l.periksaDalam(dest);
      catat('moveTo', { sheet: this.l.nama, a1: a1Dari(this.r), ke: a1Dari(dest) });
      const gSumber = this.l.gabung.filter((g) => bersilang(g, this.r));
      if (gSumber.some((g) => !didalam(g, this.r))) throw new Error('boneka: moveTo memotong sel gabung ' + a1Dari(this.r));
      const bawa = [];
      this._tiap((b, k) => { const s = this.l.ambil(b, k); if (s) bawa.push([b - this.r.b1, k - this.r.k1, { ...s }]); });
      this._tiap((b, k) => this.l.sel.delete(kunciSel(b, k)));
      this.l.gabung = this.l.gabung.filter((g) => !gSumber.includes(g));
      // tujuan ditimpa (seperti tempel): sel dan sel gabung di dalamnya hilang
      for (let b = dest.b1; b <= dest.b2; b++) for (let k = dest.k1; k <= dest.k2; k++) this.l.sel.delete(kunciSel(b, k));
      this.l.gabung = this.l.gabung.filter((g) => !bersilang(g, dest));
      bawa.forEach(([db, dk, s]) => this.l.sel.set(kunciSel(dest.b1 + db, dest.k1 + dk), s));
      gSumber.forEach((g) => this.l.gabung.push({ b1: g.b1 - this.r.b1 + dest.b1, b2: g.b2 - this.r.b1 + dest.b1, k1: g.k1 - this.r.k1 + dest.k1, k2: g.k2 - this.r.k1 + dest.k1 }));
      return this;
    }
  }

  /* ---------------- validasi data ---------------- */
  const Kriteria = { VALUE_IN_RANGE: 'VALUE_IN_RANGE', VALUE_IN_LIST: 'VALUE_IN_LIST', CUSTOM_FORMULA: 'CUSTOM_FORMULA' };
  function buatDV(data) {
    return {
      _data: data,
      getCriteriaType() { return data.tipe; },
      getAllowInvalid() { return data.izinTidakSah !== false; },
      getHelpText() { return data.bantuan || null; },
      getCriteriaValues() {
        if (data.tipe === Kriteria.VALUE_IN_LIST) return [data.daftar, true];
        if (data.tipe === Kriteria.CUSTOM_FORMULA) return [data.formula];
        const l = data.buku ? data.buku.sheets.find((s) => s.nama === data.sheet) : null;
        if (l) return [new Rentang(l, uraiA1(data.a1)), true];
        return [{ getSheet: () => ({ getName: () => data.sheet }), getA1Notation: () => data.a1 }, true];   // sheet tidak ada (mis. P8 Tahfidz2)
      },
    };
  }

  /* ---------------- aturan format bersyarat dan grafik ---------------- */
  const buatAturan = (l, data) => ({
    _data: data,
    getRanges() { return data.rentang.map((a) => new Rentang(l, uraiA1(a))); },
    copy() { const baru = { kondisi: data.kondisi, rentang: data.rentang.slice() }; return { setRanges(rs) { baru.rentang = rs.map((r) => r.getA1Notation()); return this; }, build() { return buatAturan(l, baru); } }; },
    getCondition() { return data.kondisi; },
  });
  const buatGrafik = (l, data) => ({
    _data: data,
    getChartId() { return data.id; },
    getRanges() { return data.rentang.map((r) => new Rentang(l.buku.sheets.find((s) => s.nama === r.sheet), uraiA1(r.a1))); },
    modify() {
      const baru = { id: data.id, jenis: data.jenis, rentang: data.rentang.slice() };
      const bangun = {
        clearRanges() { baru.rentang = []; return bangun; },
        addRange(r) { baru.rentang.push({ sheet: r.getSheet().getName(), a1: r.getA1Notation() }); return bangun; },
        build() { return buatGrafik(l, baru); },
      };
      return bangun;
    },
  });

  /* ---------------- API lembar/buku ---------------- */
  class LembarAPI {
    constructor(l) { this.l = l; }
    getName() { return this.l.nama; }
    getParent() { return new BukuAPI(this.l.buku); }
    getMaxRows() { return this.l.maxRows; }
    getMaxColumns() { return this.l.maxCols; }
    getLastRow() { let m = 0; this.l.sel.forEach((s, kk) => { if (s.v !== '' || s.f !== '') m = Math.max(m, Math.floor(kk / 10000)); }); return m; }
    getLastColumn() { let m = 0; this.l.sel.forEach((s, kk) => { if (s.v !== '' || s.f !== '') m = Math.max(m, kk % 10000); }); return m; }
    clear() { catat('clear', { sheet: this.l.nama, buku: this.l.buku.id }); this.l.sel.clear(); this.l.gabung = []; return this; }
    getRange(a, b, nb, nk) {
      if (typeof a === 'string') return new Rentang(this.l, uraiA1(a));
      return new Rentang(this.l, { b1: a, k1: b, b2: a + (nb || 1) - 1, k2: b + (nk || 1) - 1 });
    }
    insertColumnsAfter(pos, n) {
      if (pos < 1 || pos > this.l.maxCols || n < 1) throw new Error('boneka: insertColumnsAfter di luar kisi');
      catat('insertColumnsAfter', { sheet: this.l.nama, pos, n });
      const baru = new Map();
      this.l.sel.forEach((s, kk) => { const b = Math.floor(kk / 10000); const k = kk % 10000; baru.set(kunciSel(b, k > pos ? k + n : k), s); });
      this.l.sel = baru;
      this.l.gabung = this.l.gabung.map((g) => (g.k1 > pos ? { ...g, k1: g.k1 + n, k2: g.k2 + n } : (g.k2 > pos ? { ...g, k2: g.k2 + n } : g)));
      this.l.aturanFB.forEach((a) => { a.rentang = a.rentang.map((x) => { const g = uraiA1(x); return a1Dari(g.k1 > pos ? { ...g, k1: g.k1 + n, k2: g.k2 + n } : (g.k2 > pos ? { ...g, k2: g.k2 + n } : g)); }); });
      this.l.maxCols += n;
      return this;
    }
    deleteColumns(pos, n) {
      if (pos < 1 || pos + n - 1 > this.l.maxCols || n < 1) throw new Error('boneka: deleteColumns di luar kisi');
      catat('deleteColumns', { sheet: this.l.nama, pos, n });
      const baru = new Map();
      this.l.sel.forEach((s, kk) => {
        const b = Math.floor(kk / 10000); const k = kk % 10000;
        if (k >= pos && k < pos + n) return;
        baru.set(kunciSel(b, k >= pos + n ? k - n : k), s);
      });
      this.l.sel = baru;
      this.l.gabung = this.l.gabung.flatMap((g) => {
        if (g.k1 >= pos && g.k2 < pos + n) return [];
        const k1 = g.k1 >= pos + n ? g.k1 - n : (g.k1 >= pos ? pos : g.k1);
        const k2 = g.k2 >= pos + n ? g.k2 - n : (g.k2 >= pos ? pos - 1 : g.k2);
        return k2 < k1 ? [] : [{ ...g, k1, k2 }];
      });
      this.l.aturanFB.forEach((a) => {
        a.rentang = a.rentang.flatMap((x) => {
          const g = uraiA1(x);
          if (g.k1 >= pos && g.k2 < pos + n) return [];
          const k1 = g.k1 >= pos + n ? g.k1 - n : (g.k1 >= pos ? pos : g.k1);
          const k2 = g.k2 >= pos + n ? g.k2 - n : (g.k2 >= pos ? pos - 1 : g.k2);
          return k2 < k1 ? [] : [a1Dari({ ...g, k1, k2 })];
        });
      });
      this.l.maxCols -= n;
      return this;
    }
    insertRowsAfter(pos, n) {
      if (pos !== this.l.maxRows) {
        catat('insertRowsAfter-DILARANG', { sheet: this.l.nama, pos, n });
        throw new Error('boneka: insertRowsAfter di tengah sheet dilarang rencana 2.4 (hanya di baris terakhir)');
      }
      catat('insertRowsAfter', { sheet: this.l.nama, pos, n, ujung: true });
      this.l.maxRows += n;
      return this;
    }
    getCharts() { return this.l.grafik.map((g) => buatGrafik(this.l, g)); }
    updateChart(c) {
      const i = this.l.grafik.findIndex((g) => g.id === c._data.id);
      if (i < 0) throw new Error('boneka: updateChart grafik tidak ada');
      catat('updateChart', { sheet: this.l.nama, id: c._data.id, rentang: c._data.rentang.length });
      this.l.grafik[i] = c._data;
    }
    getConditionalFormatRules() { return this.l.aturanFB.map((a) => buatAturan(this.l, a)); }
    setConditionalFormatRules(aturan) {
      catat('setConditionalFormatRules', { sheet: this.l.nama, jumlah: aturan.length });
      this.l.aturanFB = aturan.map((a) => a._data);
    }
    protect() { const p = { a1: '*', warningOnly: false, deskripsi: '' }; this.l.proteksi.push(p); catat('protect', { sheet: this.l.nama, a1: '*' }); return { setWarningOnly(x) { p.warningOnly = x; return this; }, setDescription(d) { p.deskripsi = d; return this; } }; }
  }
  for (const dilarang of ['hideRows', 'insertCells', 'insertRows', 'insertRowsBefore', 'deleteRows', 'deleteRow']) {
    LembarAPI.prototype[dilarang] = function () { catat(dilarang + '-DILARANG', { sheet: this.l.nama }); throw new Error(`boneka: ${dilarang} dilarang rencana (2.4 / 4.2)`); };
  }
  Rentang.prototype.insertCells = function () { catat('insertCells-DILARANG', { sheet: this.l.nama }); throw new Error('boneka: insertCells dilarang rencana 4.2'); };

  class BukuAPI {
    constructor(b) { this.b = b; }
    getId() { return this.b.id; }
    getName() { return this.b.nama; }
    getSheets() { return this.b.sheets.map((l) => new LembarAPI(l)); }
    getSheetByName(n) { const l = this.b.sheets.find((x) => x.nama === n); return l ? new LembarAPI(l) : null; }
    insertSheet(nama) {
      if (this.b.sheets.some((x) => x.nama === nama)) throw new Error(`boneka: sheet "${nama}" sudah ada`);
      catat('insertSheet', { sheet: nama, buku: this.b.id });
      const l = new Lembar(this.b, nama, 1000, 26);
      this.b.sheets.push(l);
      return new LembarAPI(l);
    }
  }
  // Rentang.getSheet() mengembalikan pembungkus baru; pemakai tidak boleh membedakan identitas objek.

  /* ---------------- SpreadsheetApp ---------------- */
  const SpreadsheetApp = {
    DataValidationCriteria: Kriteria,
    getActiveSpreadsheet() { const b = dunia.buku.get(dunia.aktif); return b ? new BukuAPI(b) : null; },
    openById(id) { const b = dunia.buku.get(id); if (!b) throw new Error('boneka: spreadsheet tidak ada: ' + id); return new BukuAPI(b); },
    flush() { catat('flush'); },
    newDataValidation() {
      const d = { tipe: null };
      const bangun = {
        requireValueInRange(r) { d.tipe = Kriteria.VALUE_IN_RANGE; d.sheet = r.getSheet().getName(); d.a1 = r.getA1Notation(); d.buku = r.l.buku; return bangun; },
        requireValueInList(daftar) { d.tipe = Kriteria.VALUE_IN_LIST; d.daftar = daftar; return bangun; },
        requireFormulaSatisfied(f) { d.tipe = Kriteria.CUSTOM_FORMULA; d.formula = f; return bangun; },
        setAllowInvalid(x) { d.izinTidakSah = x; return bangun; },
        setHelpText(t) { d.bantuan = t; return bangun; },
        build() { return buatDV(d); },
      };
      return bangun;
    },
    getUi() {
      return {
        Button: { YES: 'YES', NO: 'NO', OK: 'OK', CANCEL: 'CANCEL' }, ButtonSet: { YES_NO: 'YES_NO', OK: 'OK', OK_CANCEL: 'OK_CANCEL' },
        alert(judul, teks) {
          dunia.ui.dialog.push({ judul, teks });
          if (!dunia.ui.jawaban.length) throw new Error('boneka: dialog tidak terduga: ' + judul);
          return dunia.ui.jawaban.shift();
        },
        /* Kotak isian terskrip: dunia.ui.isian = [{tombol:'OK', teks:'...'}]. Jawabannya TIDAK dicatat di dunia.ui.dialog. */
        prompt(judul, teks) {
          dunia.ui.dialog.push({ judul, teks, jenis: 'prompt' });
          if (!dunia.ui.isian.length) throw new Error('boneka: kotak isian tidak terduga: ' + judul);
          const j = dunia.ui.isian.shift();
          return { getSelectedButton: () => j.tombol || 'OK', getResponseText: () => (j.teks === undefined ? '' : j.teks) };
        },
        createMenu(nama) {
          const menu = { nama, butir: [] };
          const bangun = {
            addItem(label, fn) { menu.butir.push({ label, fn }); return bangun; },
            addSeparator() { menu.butir.push({ pemisah: true }); return bangun; },
            addSubMenu(m) { menu.butir.push({ submenu: m._menu }); return bangun; },
            addToUi() { dunia.menu = menu; return bangun; },
            _menu: menu,
          };
          return bangun;
        },
      };
    },
  };

  /* ---------------- Drive, kunci, properti ---------------- */
  const iterator = (daftar) => { let i = 0; return { hasNext: () => i < daftar.length, next: () => daftar[i++] }; };
  const FileAPI = (f) => ({
    getId: () => f.id, getName: () => f.nama,
    getParents() { return iterator(f.induk ? [FolderAPI(dunia.folder.get(f.induk))] : []); },
    isTrashed: () => f.sampah,
    setTrashed(x) { catat('setTrashed', { id: f.id, x }); f.sampah = !!x; return this; },
    makeCopy(nama, folder) {
      catat('makeCopy', { dari: f.id, nama });
      if (dunia.gagalMakeCopy) throw new Error('Drive: gagal menyalin (disimulasikan)');
      const idBaruFile = idBaru('file');   // seperti Google: id file = id spreadsheet
      dunia.buku.set(idBaruFile, klonBuku(dunia.buku.get(f.idBuku), idBaruFile, nama));
      const baru = { id: idBaruFile, nama, induk: folder ? folder.getId() : f.induk, idBuku: idBaruFile, sampah: false };
      dunia.file.set(baru.id, baru);
      return FileAPI(baru);
    },
  });
  const FolderAPI = (d) => ({
    getId: () => d.id, getName: () => d.nama,
    getFoldersByName(n) { return iterator([...dunia.folder.values()].filter((x) => x.induk === d.id && x.nama === n).map(FolderAPI)); },
    createFolder(n) { catat('createFolder', { nama: n }); const baru = { id: idBaru('folder'), nama: n, induk: d.id }; dunia.folder.set(baru.id, baru); return FolderAPI(baru); },
  });
  const DriveApp = {
    getFileById(id) { const f = dunia.file.get(id); if (!f) throw new Error('boneka: file tidak ada: ' + id); return FileAPI(f); },
    getFolderById(id) { const d = dunia.folder.get(id); if (!d) throw new Error('boneka: folder tidak ada: ' + id); return FolderAPI(d); },
  };
  const kunciObj = () => {
    let pegang = false;
    return {
      tryLock(ms) { catat('tryLock', { ms }); if (dunia.kunciPenuh) return false; pegang = true; return true; },
      releaseLock() { catat('releaseLock'); pegang = false; },
      hasLock: () => pegang,
    };
  };
  const LockService = { getDocumentLock: kunciObj, getScriptLock: kunciObj };
  const PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => (dunia.properti.has(k) ? dunia.properti.get(k) : null),
      setProperty(k, v) { dunia.properti.set(k, String(v)); return this; },
      deleteProperty(k) { dunia.properti.delete(k); return this; },
    }),
  };

  /* ---------------- salin dalam ---------------- */
  function klonBuku(b, id, nama) {
    const baru = { id, nama, sheets: [] };
    for (const l of b.sheets) {
      const n = new Lembar(baru, l.nama, l.maxRows, l.maxCols);
      l.sel.forEach((s, kk) => n.sel.set(kk, { ...s, dv: s.dv ? { ...s.dv, buku: s.dv.buku ? baru : undefined } : null }));
      n.gabung = l.gabung.map((g) => ({ ...g }));
      n.aturanFB = l.aturanFB.map((a) => ({ kondisi: a.kondisi, rentang: a.rentang.slice() }));
      n.grafik = l.grafik.map((g) => ({ id: g.id, jenis: g.jenis, rentang: g.rentang.map((r) => ({ ...r })) }));
      n.proteksi = l.proteksi.map((p) => ({ ...p }));
      baru.sheets.push(n);
    }
    return baru;
  }

  /* ---------------- template dari fixture ---------------- */
  function bangunBuku(jenjang, nama, id) {
    const berkas = { SD: 'template-sd-25', PG: 'template-pg-25', TK: 'template-tk-25' }[jenjang];
    const fx = fixture(berkas);
    const buku = { id, nama, sheets: [] };
    for (const s of fx.sheet) buku.sheets.push(new Lembar(buku, s.nama, s.baris_maks, s.kolom_maks));
    const cari = (n) => buku.sheets.find((x) => x.nama === n);
    for (const s of fx.sheet) {
      const l = cari(s.nama);
      for (const e of s.rumus) {
        const r = uraiA1(e.rentang);
        const f0 = e.rumus_sel_pertama;
        for (let b = r.b1; b <= r.b2; b++) {
          for (let k = r.k1; k <= r.k2; k++) {
            const f = ctxPemasangan.geserRumus(f0, b - r.b1, k - r.k1);
            const sel = l.ambil(b, k, true);
            sel.f = e.larik ? '=ARRAYFORMULA(' + f.slice(1) + ')' : f;
          }
        }
      }
      for (const g of s.sel_gabung) l.gabung.push(uraiA1(g));
      for (const v of s.validasi) {
        for (const sq of v.sqref.split(' ')) {
          const r = uraiA1(sq);
          let data;
          if (v.formula1.charAt(0) === '"') data = { tipe: Kriteria.VALUE_IN_LIST, daftar: v.formula1.slice(1, -1).split(',') };
          else {
            const m = /^'?([^'!]+)'?!\$([A-Z]+)\$(\d+):\$([A-Z]+)\$(\d+)$/.exec(v.formula1);
            data = { tipe: Kriteria.VALUE_IN_RANGE, sheet: m[1], a1: `${m[2]}${m[3]}:${m[4]}${m[5]}`, buku };
          }
          for (let b = r.b1; b <= r.b2; b++) for (let k = r.k1; k <= r.k2; k++) l.ambil(b, k, true).dv = data;
        }
      }
      for (const sq of s.format_bersyarat) l.aturanFB.push({ kondisi: 'kondisi:' + sq, rentang: [sq] });
    }
    // grafik: keluarga PG memakai seri dari fixture TK (satu-satunya yang memuat rentang seri)
    const sumberGrafik = jenjang === 'PG' ? fixture('template-tk-25').grafik : fx.grafik;
    const lewati = jenjang === 'PG' ? new Set(['Grafik Siswa']) : new Set();
    for (const g of sumberGrafik) {
      if (lewati.has(g.sheet) && jenjang === 'PG') continue;
      cari(g.sheet).grafik.push({
        id: g.grafik, jenis: g.jenis.slice(),
        rentang: g.rentang.map((t) => { const m = /^'(.+)'!(.+)$/.exec(t); return { sheet: m[1], a1: m[2].replace(/\$/g, '') }; }),
      });
    }
    if (jenjang === 'PG') {   // Grafik Siswa PG: grafik tetap (tidak dikelola operator), seri kosong seperti fixture PG
      for (const g of fx.grafik.filter((x) => x.sheet === 'Grafik Siswa')) cari('Grafik Siswa').grafik.push({ id: g.grafik, jenis: g.jenis.slice(), rentang: [] });
    }
    dunia.buku.set(id, buku);
    return buku;
  }

  /** Membuat template jenjang 'SD' | 'PG' | 'TK' sebagai file Drive di folder baru; mengembalikan {idFile, idFolder}. */
  dunia.buatTemplate = (jenjang, nama, idFolder) => {
    const idFile = idBaru('file');
    const buku = bangunBuku(jenjang, nama || `Template ${jenjang}`, idFile);
    const folder = idFolder || dunia.buatFolder(`Folder ${jenjang}`);
    const f = { id: idFile, nama: buku.nama, induk: folder, idBuku: idFile, sampah: false };
    dunia.file.set(f.id, f);
    return { idFile: f.id, idFolder: folder, idBuku: buku.id };
  };
  /** Spreadsheet "Master uji" tempat skrip berjalan (SpreadsheetApp.getActiveSpreadsheet()): sheet kosong "Sheet1". */
  dunia.buatMaster = (nama = 'UJI - Master') => {
    const id = idBaru('master');
    const buku = { id, nama, sheets: [] };
    buku.sheets.push(new Lembar(buku, 'Sheet1', 1000, 26));
    dunia.buku.set(id, buku);
    dunia.aktif = id;
    return id;
  };
  dunia.buatFolder = (nama, induk = null) => { const d = { id: idBaru('folder'), nama, induk }; dunia.folder.set(d.id, d); return d.id; };
  dunia.bukaBuku = (idBuku) => SpreadsheetApp.openById(idBuku);
  dunia.bukaFile = (idFile) => SpreadsheetApp.openById(dunia.file.get(idFile).idBuku);
  dunia.layanan = { SpreadsheetApp, DriveApp, LockService, PropertiesService };

  /** Potret seluruh isi satu spreadsheet (untuk membandingkan "tidak berubah"). */
  dunia.potret = (ss) => {
    const b = dunia.buku.get(ss.getId());
    return JSON.stringify(b.sheets.map((l) => ({
      nama: l.nama, baris: l.maxRows, kolom: l.maxCols,
      sel: [...l.sel.entries()].filter(([, s]) => s.v !== '' || s.f !== '' || s.bg || s.dv).sort((x, y) => x[0] - y[0]).map(([kk, s]) => [kk, s.v, s.f, s.bg, s.dv ? [s.dv.tipe, s.dv.sheet, s.dv.a1, s.dv.daftar] : null]),
      gabung: l.gabung.map(a1Dari).sort(), fb: l.aturanFB.map((a) => [a.kondisi, a.rentang]),
      grafik: l.grafik.map((g) => [g.id, g.rentang.map((r) => r.sheet + '!' + r.a1)]), proteksi: l.proteksi,
    })));
  };
  /** Semua sel (non-kosong) satu sheet sebagai peta 'B7' -> {v,f}. */
  dunia.sel = (ss, sheet) => {
    const l = dunia.buku.get(ss.getId()).sheets.find((x) => x.nama === sheet);
    const peta = {};
    l.sel.forEach((s, kk) => { if (s.v !== '' || s.f !== '') peta[hurufKolom(kk % 10000) + Math.floor(kk / 10000)] = { v: s.v, f: s.f }; });
    return peta;
  };
  dunia.jumlahPanggilan = (op) => dunia.log.filter((x) => x.op === op).length;
  dunia.hurufKolom = hurufKolom; dunia.uraiA1 = uraiA1; dunia.nomorKolom = nomorKolom;
  return dunia;
}

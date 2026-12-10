"""Ekstrak cetak biru rumus (TANPA nilai sel) dari ekspor xlsx Google Sheets.

Pakai:  python3 -I scripts/ekstrak-cetak-biru.py <masuk.xlsx> <keluar.json> <label>

Dipakai untuk fixture scripts/data-cetak-biru/ dan untuk Gerbang G
(membandingkan file hasil generator dengan cetak biru). Keluaran hanya berisi
rumus, rentang grafik, validasi, format bersyarat, dan sel gabung. Nilai sel
(nama, NIS, nomor WA) tidak pernah ditulis; ID file diganti <ID_FILE>.
Berkas xlsx masukan berisi data nyata: simpan di luar repositori.
"""
import sys, re, json, zipfile, openpyxl
from openpyxl.utils import column_index_from_string as ci, get_column_letter as gl

def buka_dummy(f):
    m = re.match(r'^=IFERROR\(__xludf\.DUMMYFUNCTION\("(.*)"\),.*\)$', f, re.S)
    if not m: return f
    inner = m.group(1).replace('""', '"')
    return '=' + inner.replace('"&"', '')   # Google memecah string panjang dengan "&"

REF = re.compile(r"(?<![A-Za-z0-9_.])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(])")
def ke_r1c1(f, r0, c0):
    out=[]; parts=re.split(r'("(?:[^"]|"")*")', f)
    for i,p in enumerate(parts):
        if i%2==1: out.append(p); continue
        def g(m):
            ca,col,ra,row=m.groups(); c=ci(col); r=int(row)
            cs=f"C{c}" if ca else f"C[{c-c0}]"; rs=f"R{r}" if ra else f"R[{r-r0}]"
            return rs+cs
        out.append(REF.sub(g,p))
    return ''.join(out)

def redaksi(f):
    f = re.sub(r'1[A-Za-z0-9_-]{30,}', '<ID_FILE>', f)
    return f

src, dst, label = sys.argv[1], sys.argv[2], sys.argv[3]
wb = openpyxl.load_workbook(src)
z = zipfile.ZipFile(src)
hasil = {'label': label, 'catatan': 'Hanya rumus, rentang grafik, validasi, format bersyarat, dan sel gabung. Tanpa nilai sel (tidak ada nama/NIS/WA). ID file diganti <ID_FILE>.', 'sheet': []}
for ws in wb.worksheets:
    sel = []
    for row in ws.iter_rows():
        for c in row:
            v = c.value
            arr = False
            if hasattr(v, 'text'): v = v.text; arr = True
            if not (isinstance(v, str) and v.startswith('=')): continue
            if 'COMPUTED_VALUE' in v: continue   # bagian luapan rumus larik, bukan rumus sendiri
            f = redaksi(buka_dummy(v).strip())
            sel.append((c.column, c.row, f, arr))
    # kelompokkan baris berurutan dalam satu kolom yang rumus R1C1-nya sama
    sel.sort()
    grup = []
    for col,row,f,arr in sel:
        k = ke_r1c1(f,row,col)
        if grup and grup[-1]['_c']==col and grup[-1]['_r2']==row-1 and grup[-1]['_k']==k:
            grup[-1]['_r2']=row
        else:
            grup.append({'_c':col,'_r1':row,'_r2':row,'_k':k,'rumus':f,'larik':arr})
    rumus = []
    for g in grup:
        rng = f"{gl(g['_c'])}{g['_r1']}" + (f":{gl(g['_c'])}{g['_r2']}" if g['_r2']>g['_r1'] else '')
        e = {'rentang': rng, 'rumus_sel_pertama': g['rumus']}
        if g['larik']: e['larik'] = True
        rumus.append(e)
    dv = [{'sqref': str(d.sqref), 'tipe': d.type, 'formula1': d.formula1} for d in ws.data_validations.dataValidation]
    cf = sorted({str(r.sqref) for r in ws.conditional_formatting})
    hasil['sheet'].append({'nama': ws.title, 'dimensi': ws.dimensions, 'baris_maks': ws.max_row, 'kolom_maks': ws.max_column,
        'sel_gabung': sorted(str(m) for m in ws.merged_cells.ranges), 'validasi': dv, 'format_bersyarat': cf, 'rumus': rumus})
# grafik: petakan chartN -> sheet lewat rels
import xml.etree.ElementTree as ET
wbx = z.read('xl/workbook.xml').decode()
rid2name = dict(re.findall(r'<sheet [^>]*name="([^"]*)"[^>]*r:id="(rId\d+)"', wbx)[i][::-1] for i in range(len(re.findall(r'<sheet ', wbx))))
wbrels = z.read('xl/_rels/workbook.xml.rels').decode()
rid2file = {m[0]: m[1] for m in re.findall(r'Id="(rId\d+)"[^>]*Target="([^"]*)"', wbrels)}
rid2file.update({m[1]: m[0] for m in re.findall(r'Target="([^"]*)"[^>]*Id="(rId\d+)"', wbrels)})
grafik=[]
for rid,nm in rid2name.items():
    sf = rid2file.get(rid,''); base = sf.split('/')[-1]
    rp = f'xl/worksheets/_rels/{base}.rels'
    if rp not in z.namelist(): continue
    for d in re.findall(r'drawings/(drawing\d+\.xml)', z.read(rp).decode()):
        dr = f'xl/drawings/_rels/{d}.rels'
        if dr not in z.namelist(): continue
        for ch in re.findall(r'charts/(chart\d+\.xml)', z.read(dr).decode()):
            x = z.read('xl/charts/'+ch).decode()
            jenis = re.findall(r'<c:(barChart|lineChart|pieChart|areaChart|scatterChart|comboChart)', x)
            grafik.append({'sheet': nm, 'grafik': ch, 'jenis': sorted(set(jenis)), 'rentang': sorted(set(re.findall(r'<c:f>([^<]*)</c:f>', x)))})
hasil['grafik']=grafik
json.dump(hasil, open(dst,'w'), ensure_ascii=False, indent=1)
print(dst, sum(len(s['rumus']) for s in hasil['sheet']), 'kelompok rumus,', len(grafik), 'grafik')

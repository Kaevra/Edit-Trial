// Membaca TABEL langsung dari file .docx supaya warna, bold/italic, simbol panah (Wingdings 3),
// dan sel gabungan (merge) sesuai aslinya. Hasil dipasangkan ke tabel yang dibaca mammoth berdasarkan urutan.
import JSZip from 'jszip';

const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
// Wingdings 3 yang dipakai di Word: panah dan segitiga
const SYM = { F070: '▲', F071: '▼', F023: '↑', F024: '↓' };

const kids = (n, name) => [...n.childNodes].filter((c) => c.localName === name && c.namespaceURI === NS);
const kid = (n, name) => (n ? kids(n, name)[0] : null);
const val = (n) => (n ? n.getAttributeNS(NS, 'val') : null);
const on = (n) => !!n && !['0', 'false', 'off'].includes((val(n) || '').toLowerCase());
const inTable = (t) => { for (let p = t.parentNode; p; p = p.parentNode) if (p.localName === 'tbl' && p.namespaceURI === NS) return true; return false; };

// Panah naik/turun (↑ ↓) dibuat HITAM; segitiga (▲ ▼) tetap memakai warna dari Word (mis. merah/hijau).
// Ubah ke true kalau ingin panah ↑ ↓ memakai warna dari Word juga.
const KEEP_ARROW_COLOR = false;

function cellMarkup(tc) {
  const runs = [];
  const paras = [...tc.getElementsByTagNameNS(NS, 'p')];
  paras.forEach((p, pi) => {
    if (pi > 0) runs.push({ txt: ' ', fl: '', color: '' });
    for (const r of p.getElementsByTagNameNS(NS, 'r')) {
      const rpr = kid(r, 'rPr'), col = val(kid(rpr, 'color'));
      const color = col && !['auto', '000000'].includes(col.toLowerCase()) ? col.toLowerCase() : '';
      const fl = `${on(kid(rpr, 'b')) ? 'b' : ''}${on(kid(rpr, 'i')) ? 'i' : ''}`;
      for (const ch of r.childNodes) {
        if (ch.namespaceURI !== NS) continue;
        let t = '';
        if (ch.localName === 't') t = ch.textContent;
        else if (ch.localName === 'sym') t = SYM[(ch.getAttributeNS(NS, 'char') || '').toUpperCase()] || '';
        else if (ch.localName === 'tab' || ch.localName === 'br') t = ' ';
        if (t) runs.push({ txt: t, fl, color });
      }
    }
  });
  const all = runs.map((r) => r.txt).join('');
  const plainArrow = /[↑↓⬆⬇]/.test(all) && !/[▲▼]/.test(all);
  const segs = [];
  for (const r of runs) {
    const color = plainArrow && !KEEP_ARROW_COLOR ? '' : r.color, key = `${r.fl}|${color}`, l = segs[segs.length - 1];
    if (l && l.key === key) l.txt += r.txt; else segs.push({ txt: r.txt, key });
  }
  const out = segs.map(({ txt, key }) => {
    const [fl, color] = key.split('|');
    return fl || color ? `[[${fl}${color ? '#' + color : ''}:${txt}]]` : txt;
  }).join('');
  return out.replace(/^\s+|\s+$/g, '');
}

function parseTbl(t) {
  const grid = [], merges = [];
  kids(t, 'tr').forEach((tr, ri) => {
    grid[ri] = grid[ri] || []; let c = 0;
    for (const tc of kids(tr, 'tc')) {
      const pr = kid(tc, 'tcPr'), gs = parseInt(val(kid(pr, 'gridSpan')) || '1', 10) || 1, vm = kid(pr, 'vMerge');
      const cont = vm && (val(vm) || 'continue') === 'continue';
      if (cont) { const m = merges.find((x) => x.c === c && x.r + x.rs === ri); if (m) m.rs++; }
      else { grid[ri][c] = cellMarkup(tc); merges.push({ r: ri, c, rs: 1, cs: gs }); }
      c += gs;
    }
  });
  const w = Math.max(...grid.map((r) => r.length), 0);
  const rows = grid.map((r) => Array.from({ length: w }, (_, i) => r[i] || ''));
  return { rows, merges: merges.filter((m) => m.rs > 1 || m.cs > 1) };
}

export async function extractTables(buf) {
  const zip = await JSZip.loadAsync(buf);
  const f = zip.file('word/document.xml'); if (!f) return [];
  const doc = new DOMParser().parseFromString(await f.async('string'), 'application/xml');
  return [...doc.getElementsByTagNameNS(NS, 'tbl')].filter((t) => !inTable(t)).map(parseTbl);
}

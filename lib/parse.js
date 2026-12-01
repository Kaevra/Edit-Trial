// Pembaca dokumen berbasis ATURAN (tanpa Claude API).
// Nanti bagian parseHtml() ini bisa diganti panggilan Claude API; bentuk keluarannya tetap sama.

export const hashOf = (o) => {
  const s = JSON.stringify(o); let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h);
};

const escH = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// Teks hasil copas -> HTML sederhana (supaya memakai pembaca yang sama dengan .docx)
// Baris berangka "1." = daftar bernomor (<ol>), baris "-" / bullet = <ul>.
export function textToHtml(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  let out = '', list = null, tb = false;
  const closeAll = () => { if (list) { out += `</${list}>`; list = null; } if (tb) { out += '</table>'; tb = false; } };
  const open = (t) => { if (tb) { out += '</table>'; tb = false; } if (list !== t) { if (list) out += `</${list}>`; out += `<${t}>`; list = t; } };
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    const num = l.match(/^\d+[.)]\s+(.*)/), bul = l.match(/^[-•●▪]\s*(.*)/);
    if (num) { open('ol'); out += `<li>${escH(num[1])}</li>`; continue; }
    if (bul) { open('ul'); out += `<li>${escH(bul[1])}</li>`; continue; }
    if (l.startsWith('|') || raw.includes('\t')) {
      const cells = l.startsWith('|') ? l.replace(/^\||\|$/g, '').split('|') : raw.split('\t');
      if (list) { out += `</${list}>`; list = null; }
      if (!tb) { out += '<table>'; tb = true; }
      out += '<tr>' + cells.map((c) => `<td>${escH(c.trim())}</td>`).join('') + '</tr>';
      continue;
    }
    closeAll(); out += `<p>${escH(l)}</p>`;
  }
  closeAll(); return out;
}

// ATURAN: satu materi = satu blok yang diakhiri baris CAPTION (judul = paragraf pertama).
// Pembahasan BERNOMOR (1., 2., ...) = satu slide. Paragraf tanpa nomor setelah sebuah nomor
// (walau sudah di-enter) tetap di slide nomor itu, sampai muncul nomor berikutnya.
// single=true (tempel teks): seluruh teks selalu satu materi.
// Tabel dari HTML (cadangan bila rincian dari .docx tidak tersedia): kolom dan baris gabungan tetap terbaca
function domTable(el) {
  const grid = [], merges = [], occ = [];
  [...el.rows].forEach((tr, ri) => {
    grid[ri] = grid[ri] || []; occ[ri] = occ[ri] || new Set(); let c = 0;
    for (const td of tr.cells) {
      while (occ[ri].has(c)) c++;
      const cs = td.colSpan || 1, rs = td.rowSpan || 1;
      grid[ri][c] = td.textContent.trim(); merges.push({ r: ri, c, rs, cs });
      for (let a = 0; a < rs; a++) { occ[ri + a] = occ[ri + a] || new Set(); for (let b = 0; b < cs; b++) occ[ri + a].add(c + b); }
      c += cs;
    }
  });
  const w = Math.max(...grid.map((r) => r.length), 0);
  return { rows: grid.map((r) => Array.from({ length: w }, (_, i) => r[i] || '')), merges: merges.filter((m) => m.rs > 1 || m.cs > 1) };
}

export function parseHtml(html, { single = false, tables = null } = {}) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const out = []; let cur = null, cap = false, closed = false, cont = null, contTbl = null, ti = 0;
  if (tables && tables.length !== d.body.querySelectorAll('table').length) tables = null;   // tidak cocok: pakai cadangan
  const own = (li) => { const c = li.cloneNode(true); c.querySelectorAll('ul,ol').forEach((n) => n.remove()); return c.textContent.trim(); };
  const nested = (li) => [...li.querySelectorAll('ul li, ol li')].map(own).filter(Boolean);
  const add = (s) => { cur.slides.push({ fs: 0, ...s }); return cur.slides[cur.slides.length - 1]; };

  // pembahasan tanpa nomor (bullet / paragraf lepas)
  const addItem = (x) => {
    const last = cur.slides[cur.slides.length - 1];
    const short = x.length < 70 && !/\?$/.test(x) && !/^#/.test(x) && !/:$/.test(x);
    if (/:$/.test(x)) { cont = add({ type: 'text', text: x, blocks: [{ text: x }] }); contTbl = null; }
    else if (short && last && last.type === 'list') last.items.push(x);
    else if (short && last && last.type === 'text' && last.short) { last.type = 'list'; last.items = [last.text, x]; last.text = ''; delete last.short; }
    else add({ type: 'text', text: x, short });
  };

  for (const el of d.body.children) {
    const tag = el.tagName, t = el.textContent.trim();
    if (tag === 'P') {
      const im = el.querySelector('img');
      if (im && cur && !closed && !/^CAPTION/i.test(t)) {
        const src = im.getAttribute('src');
        if (cont) cont.image = src; else if (contTbl) { /* gambar di bawah tabel diabaikan */ } else add({ type: 'image', text: t, image: src, items: [], rows: [] });
        if (!t) continue;
      }
      if (!t) continue;
      if (/^CAPTION/i.test(t)) {
        if (!cur) continue;
        const rest = t.replace(/^CAPTION:?\s*/i, '');
        if (rest) { cur.caption = rest; closed = true; } else cap = true;
        cont = null; contTbl = null; continue;
      }
      if (cap && cur) { cur.caption = t; cap = false; closed = true; continue; }
      if (!cur || (closed && !single)) {
        cur = { title: t, caption: '', slides: [] }; out.push(cur); closed = false; cont = null; contTbl = null; add({ type: 'cover', text: t });
      } else if (!closed) {
        if (contTbl) contTbl.note = (contTbl.note ? contTbl.note + '\n' : '') + t;   // catatan (mis. tanda *) di bawah tabel
        else if (cont) cont.blocks.push({ text: t });   // lanjutan dari nomor sebelumnya
        else addItem(t);
      }
    } else if ((tag === 'UL' || tag === 'OL') && cur && !closed) {
      for (const li of el.children) {
        const x = own(li), sub = nested(li);
        if (!x && !sub.length) continue;
        if (tag === 'OL') {
          contTbl = null;
          cont = add({ type: 'text', text: x, blocks: [{ text: x }] });
          const im = li.querySelector('img'); if (im) cont.image = im.getAttribute('src');
          sub.forEach((t2) => cont.blocks.push({ text: t2, bullet: true }));   // sub-poin di dalam nomor
        } else if (contTbl) {
          if (x) contTbl.note = (contTbl.note ? contTbl.note + '\n' : '') + x;
          sub.forEach((t2) => { contTbl.note += '\n' + t2; });
        } else if (cont) {
          // bullet setelah sebuah nomor = bagian dari nomor itu (tetap satu slide)
          if (x) cont.blocks.push({ text: x, bullet: true });
          sub.forEach((t2) => cont.blocks.push({ text: t2, bullet: true }));
        } else { if (x) addItem(x); sub.forEach((t2) => addItem(t2)); }
      }
    } else if (tag === 'TABLE') {
      const idx = ti++;
      if (!cur || closed) continue;
      const { rows, merges } = tables && tables[idx] ? tables[idx] : domTable(el);
      const last = cur.slides[cur.slides.length - 1];
      cont = null;
      let tb;
      if (last && last.type === 'text') {
        if (last.blocks && last.blocks.length > 1) last.text = last.blocks.map((b) => b.text).join('\n');
        delete last.blocks; last.type = 'table'; last.rows = rows; last.merges = merges; delete last.short; tb = last;
      } else if (last && last.type === 'list' && !last.text && last.items.length > 1) {
        const head = last.items.pop();
        if (last.items.length === 1) { last.type = 'text'; last.text = last.items[0]; last.items = []; }
        tb = add({ type: 'table', text: head, rows, merges });
      } else tb = add({ type: 'table', text: '', rows, merges });
      contTbl = tb;
    }
  }
  out.forEach((m) => {
    m.slides.forEach((s) => { if (s.type === 'list' && !s.items.length) s.type = 'text'; delete s.short; s.items = s.items || []; s.rows = s.rows || []; });
    const l = m.slides[m.slides.length - 1];
    const lt = l && l.blocks && l.blocks.length ? l.blocks[l.blocks.length - 1].text : l && l.text;
    if (l && l.type === 'text' && /\?$/.test(lt || '')) l.type = 'cta';
  });
  return out;
}

// Hasil OCR memotong kalimat per baris layar. Gabungkan baris lanjutan; item bernomor/bullet tetap terpisah.
export function unwrapOcr(raw) {
  const out = [];
  for (const l of raw.replace(/\r/g, '').split('\n')) {
    const t = l.trim();
    if (!t) { out.push(''); continue; }
    const prev = out[out.length - 1];
    // OCR sering membaca bullet sebagai e / o / @ / ©: normalkan jika berada tepat di bawah nomor atau bullet lain
    const bm = t.match(/^[•●▪○◦·@©°»eo]\s+(\S.*)/);
    if (bm && prev && /^(\d+[.)]|•)/.test(prev)) { out.push('• ' + bm[1]); continue; }
    const newItem = /^(\d+[.)]|[-•●▪])\s/.test(t) || t.startsWith('|');
    if (prev && !prev.startsWith('|') && !newItem && prev.length > 45 && !/[.?!:”"]$/.test(prev)) out[out.length - 1] = prev + ' ' + t;
    else out.push(t);
  }
  return out.filter(Boolean).join('\n');
}

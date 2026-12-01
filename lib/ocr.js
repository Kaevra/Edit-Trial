// Membaca foto: perbaiki gambar sebelum OCR, lalu susun TABEL dari posisi kata (bukan teks acak).

// Besarkan gambar lalu jadikan hitam-putih. Latar gelap dibalik (teks berwarna, mis. merah di latar gelap, tetap terbaca).
export async function prepImage(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.max(1, Math.min(3, 2000 / bmp.width));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, c.width, c.height);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data, n = d.length / 4;
  let lum = 0;
  for (let i = 0; i < d.length; i += 4) lum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const dark = lum / n < 120;
  // latar gelap: pakai kanal paling terang (teks merah/hijau tetap terang) lalu balik; latar terang: kanal paling gelap
  const g = new Uint8Array(n), hist = new Array(256).fill(0);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    let v = dark ? 255 - Math.max(r, gg, b) : Math.min(r, gg, b);
    g[p] = v; hist[v]++;
  }
  // ambang Otsu
  let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break;
    sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) { best = v; thr = t; }
  }
  for (let p = 0, i = 0; p < n; p++, i += 4) { const v = g[p] > thr ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  x.putImageData(im, 0, 0);
  return c;
}

// Kumpulkan kata (beserta posisi) dari hasil Tesseract, apa pun versi formatnya
export function wordsOf(data) {
  if (data.words && data.words.length) return data.words;
  const out = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const w of l.words || []) out.push(w);
  return out;
}

const SYMBOL_ONLY = /^[|_\\\-—=~\[\]()]+$/;
const BULLETISH = /^([^\p{L}\p{N}]{1,2}|[eo@©°»]|\d+[.)])$/u;

// Susun teks: baris biasa tetap teks, deretan baris dengan kolom lebar menjadi baris tabel "| a | b |"
export function layoutText(words, fallbackText = '') {
  const ws = words.map((w) => ({ t: String(w.text || '').trim().replace(/^\|+|\|+$/g, ''), x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1, c: w.confidence ?? 100 }))
    .filter((w) => w.t && w.c >= 25 && !SYMBOL_ONLY.test(w.t));
  if (ws.length < 3) return fallbackText;
  const hs = ws.map((w) => w.y1 - w.y0).sort((a, b) => a - b), H = hs[Math.floor(hs.length / 2)] || 20;

  ws.sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1));
  const rows = [];
  for (const w of ws) {
    const cy = (w.y0 + w.y1) / 2, r = rows[rows.length - 1];
    if (r && Math.abs(cy - r.cy) <= H * 0.6) { r.w.push(w); r.cy = (r.cy * (r.w.length - 1) + cy) / r.w.length; }
    else rows.push({ cy, w: [w] });
  }
  rows.forEach((r) => {
    r.w.sort((a, b) => a.x0 - b.x0); r.cells = [];
    for (const w of r.w) {
      const l = r.cells[r.cells.length - 1];
      if (l && w.x0 - l.x1 <= H * 1.4) { l.t += ' ' + w.t; l.x1 = w.x1; } else r.cells.push({ t: w.t, x0: w.x0, x1: w.x1 });
    }
    while (r.cells.length > 1 && BULLETISH.test(r.cells[0].t)) { r.cells[1].t = r.cells[0].t + ' ' + r.cells[1].t; r.cells[1].x0 = r.cells[0].x0; r.cells.shift(); }
  });

  const lines = []; let i = 0;
  while (i < rows.length) {
    if (rows[i].cells.length < 2) { lines.push(rows[i].w.map((w) => w.t).join(' ')); i++; continue; }
    let j = i; while (j < rows.length && rows[j].cells.length >= 2) j++;
    const run = rows.slice(i, j);
    if (run.length < 2) { lines.push(run[0].w.map((w) => w.t).join(' ')); i = j; continue; }
    // jumlah kolom = yang paling sering muncul; posisi kolom = tengah sel pada baris selengkap itu
    const cnt = {}; run.forEach((r) => { cnt[r.cells.length] = (cnt[r.cells.length] || 0) + 1; });
    const n = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || b - a)[0];
    const full = run.filter((r) => r.cells.length === n);
    const med = (a) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)];
    const centers = Array.from({ length: n }, (_, k) => med(full.map((r) => (r.cells[k].x0 + r.cells[k].x1) / 2)));
    for (const r of run) {
      const out = Array(n).fill('');
      for (const c of r.cells) {
        const cx = (c.x0 + c.x1) / 2; let b = 0;
        centers.forEach((m, k) => { if (Math.abs(cx - m) < Math.abs(cx - centers[b])) b = k; });
        out[b] = out[b] ? out[b] + ' ' + c.t : c.t;
      }
      lines.push('| ' + out.join(' | ') + ' |');
    }
    i = j;
  }
  return lines.join('\n');
}

'use client';
import { useEffect, useState } from 'react';
import { COVER_THEMES } from '@/lib/template';
import { listMaterials, saveMaterial, deleteMaterial } from '@/lib/storage';
import { parseHtml, textToHtml, hashOf, unwrapOcr } from '@/lib/parse';
import { fileToDataUrl, shrinkDataUrl } from '@/lib/image';
import { extractTables } from '@/lib/docxTables';
import { prepImage, wordsOf, layoutText } from '@/lib/ocr';
import { iso, dateOf, dayName, mondayOf, fmtLong, parseIso, nextFreeDate } from '@/lib/dates';
import Slide from '@/components/Slide';

const TW = 170; // lebar thumbnail

function Thumb({ m }) {
  return (
    <div style={{ width: TW, height: Math.round((TW * 1350) / 1080), position: 'relative', overflow: 'hidden', background: '#fff', pointerEvents: 'none' }}>
      <Slide s={m.slides[0]} i={0} n={m.slides.length} title={m.title} scale={TW / 1080} editable={false} theme={m.theme || 'green'} />
    </div>
  );
}

export default function Admin() {
  const [all, setAll] = useState([]);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [theme, setTheme] = useState('green');
  const load = () => listMaterials().then(setAll);
  useEffect(() => { load(); }, []);

  // masukkan hasil baca: cek duplikat, beri tanggal kosong berikutnya, lalu simpan
  async function importList(list) {
    if (!list.length) return setMsg('Tidak ada materi terbaca. Pastikan baris pertama tiap materi adalah judul.');
    let added = 0, skipped = 0, replaced = 0;
    const cur = await listMaterials();
    const taken = new Set(cur.map(dateOf));
    for (const m of list) {
      const hash = hashOf(m.slides);
      m.slides.forEach((s) => { s.seed = Math.floor(Math.random() * 1e9); });
      for (const s of m.slides) if (s.image && s.image.startsWith('data:')) s.image = await shrinkDataUrl(s.image);
      const ex = cur.find((x) => x.title === m.title);
      if (ex && ex.hash === hash) { skipped++; continue; }
      if (ex) {
        if (!confirm(`Materi "${m.title}" sudah ada tetapi isinya berubah.\n\nOK = timpa dengan yang baru\nBatal = lewati`)) { skipped++; continue; }
        await saveMaterial({ ...ex, caption: m.caption, slides: m.slides, hash }); replaced++; continue;
      }
      await saveMaterial({ id: crypto.randomUUID(), title: m.title, caption: m.caption, slides: m.slides, hash, date: nextFreeDate(taken), theme, posted: false, createdAt: Date.now() });
      added++;
    }
    setMsg(`Selesai: ${added} baru, ${replaced} ditimpa, ${skipped} dilewati.`); load();
  }

  async function onFile(e) {
    const f = e.target.files[0]; if (!f) return;
    try {
      setMsg('Membaca dokumen…');
      const mammoth = (await import('mammoth/mammoth.browser')).default;
      const buf = await f.arrayBuffer();
      const r = await mammoth.convertToHtml({ arrayBuffer: buf });
      let tables = null;
      try { tables = await extractTables(buf); } catch { tables = null; }
      await importList(parseHtml(r.value, { tables }));
    } catch (err) { setMsg('Gagal: ' + err.message); }
    e.target.value = '';
  }

  // Cadangan: foto dijadikan slide gambar (tampil utuh), mis. untuk tabel atau grafik yang sulit dibaca
  async function photosAsSlides(files) {
    const title = (prompt('Judul materi untuk foto-foto ini (jadi slide gambar):', files[0].name.replace(/\.[^.]+$/, '')) || '').trim();
    if (!title) return;
    const slides = [];
    for (const f of files) slides.push({ type: 'image', image: await fileToDataUrl(f), text: '', items: [], rows: [], fs: 0, full: true });
    const cur = await listMaterials();
    await saveMaterial({ id: crypto.randomUUID(), title, caption: '', slides, hash: '', date: nextFreeDate(new Set(cur.map(dateOf))), theme, posted: false, createdAt: Date.now() });
    setMsg(`Materi "${title}" dibuat dari ${slides.length} foto (sebagai slide gambar).`); load();
  }

  // Upload foto: dibaca seperti Word. Tabel pada foto disusun kembali sebagai tabel.
  async function onPhotos(e) {
    const files = [...e.target.files]; if (!files.length) return;
    try {
      setMsg('Membaca foto… (pertama kali mengunduh data bahasa, mohon tunggu)');
      const { createWorker } = await import('tesseract.js');
      const w = await createWorker('ind+eng');
      await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
      let all = '', conf = [];
      for (const f of files) {
        const { data } = await w.recognize(await prepImage(f));
        all += layoutText(wordsOf(data), data.text) + '\n';
        conf.push(data.confidence || 0);
      }
      await w.terminate();
      const avg = conf.reduce((a, b) => a + b, 0) / conf.length;
      const txt = unwrapOcr(all);
      const list = txt.trim().length >= 15 ? parseHtml(textToHtml(txt)) : [];
      if (!list.length || avg < 55) {
        if (confirm(`Teks pada foto kurang jelas terbaca (keyakinan ${Math.round(avg)}%).\n\nOK = jadikan foto sebagai slide gambar (tampil utuh)\nBatal = tetap baca sebagai teks`)) { await photosAsSlides(files); }
        else if (list.length) await importList(list);
        else setMsg('Tidak ada teks yang terbaca dari foto.');
      } else await importList(list);
    } catch (err) { setMsg('Gagal membaca foto: ' + err.message); }
    e.target.value = '';
  }

  async function onPaste() {
    if (!text.trim()) return;
    await importList(parseHtml(textToHtml(text), { single: true })); setText('');
  }

  const upd = async (m, patch) => { await saveMaterial({ ...m, ...patch }); load(); };
  const del = async (m) => { if (confirm(`Hapus "${m.title}"?`)) { await deleteMaterial(m.id); load(); } };

  const items = all.map((m) => ({ m, d: dateOf(m) })).sort((a, b) => (a.d < b.d ? -1 : 1));
  const weeks = [...new Set(items.map((x) => iso(mondayOf(parseIso(x.d)))))].sort().reverse();
  const today = iso(new Date());

  return (
    <div className="wrap">
      <h1 style={{ fontSize: 20 }}>Carousel Studio · Admin</h1>
      <div className="card" style={{ cursor: 'default' }}>
        <div className="row">
          <label>Warna cover:&nbsp;<select value={theme} onChange={(e) => setTheme(e.target.value)}>{Object.entries(COVER_THEMES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></label>
          <label className="btn">Upload Word (.docx)<input type="file" accept=".docx" hidden onChange={onFile} /></label>
          <label className="btn pri">Upload foto<input type="file" accept="image/*" multiple hidden onChange={onPhotos} /></label>
        </div>
        <textarea placeholder={'Atau tempel teks materi di sini.\nBaris pertama = judul, "-" atau angka = pembahasan, "|a|b|" atau tab = tabel, lalu CAPTION:'} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row" style={{ marginTop: 8 }}><button onClick={onPaste}>Buat slide dari teks</button></div>
        <div className="hint">{msg}</div>
      </div>

      {weeks.map((w) => (
        <div key={w}>
          <h3>Minggu {fmtLong(w)}</h3>
          <div className="grid">
            {items.filter((x) => iso(mondayOf(parseIso(x.d))) === w).map(({ m, d }) => (
              <div key={m.id} className={'mcard' + (d === today ? ' today' : '')}>
                <a href={`/admin/m/${m.id}`} className="thumb"><Thumb m={m} /></a>
                <div className="mt"><a href={`/admin/m/${m.id}`}>{m.title}</a></div>
                <div className="ms">{dayName(d)} · {m.slides.length} slide</div>
                <input type="date" className="dt" value={d} onChange={(e) => e.target.value && upd(m, { date: e.target.value })} />
                <div className="ms">
                  <span className={'pill' + (m.posted ? ' ok' : '')}>{m.posted ? 'sudah diposting' : 'belum diposting'}</span>
                  {d === today && <span className="pill">hari ini</span>}
                </div>
                <details className="menu">
                  <summary>⋯</summary>
                  <div className="mm">
                    <a className="btn pri" href={`/admin/m/${m.id}?edit=1`}>✎ Edit</a>
                    <button onClick={() => upd(m, { posted: !m.posted })}>{m.posted ? 'Batalkan tanda diposting' : 'Tandai diposting'}</button>
                    <label>Warna cover<select value={m.theme || 'green'} onChange={(e) => upd(m, { theme: e.target.value })}>{Object.entries(COVER_THEMES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></label>
                    <button onClick={() => del(m)}>Hapus</button>
                  </div>
                </details>
              </div>
            ))}
          </div>
        </div>
      ))}
      {!all.length && <div className="hint">Belum ada materi. Upload dokumen Word, upload foto, atau tempel teks.</div>}
    </div>
  );
}

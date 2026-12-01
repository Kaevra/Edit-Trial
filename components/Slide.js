'use client';
import { useEffect, useRef, useState } from 'react';
import { T, COVER_THEMES } from '@/lib/template';
import { bgFor } from '@/lib/bg';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const rich = (s) => esc(s)
  .replace(/\[\[(\d{0,3})([bi]{0,2})(?:#([0-9a-fA-F]{6}))?:(.+?)\]\]/g, (_, n, f, c, t) => {
    const b = f.includes('b'), it = f.includes('i');
    return `<span class="sz"${n ? ` data-size="${n}"` : ''}${b ? ' data-bold="1"' : ''}${it ? ' data-ital="1"' : ''}${c ? ` data-color="${c}"` : ''} style="${n ? `font-size:${n}px;` : ''}${b ? 'font-weight:700;' : ''}${it ? 'font-style:italic;' : ''}${c ? `color:#${c};` : ''}">${t}</span>`;
  })
  .replace(/\*\*(.+?)\*\*/g, '<span class="big">$1</span>')
  .replace(/\n/g, '<br>');
const num = (s) => parseFloat(String(s).replace(/\./g, '').replace(',', '.').replace(/[^0-9.\-]/g, ''));
// ukuran standar tiap jenis slide (bisa ditimpa s.fs, rentang 1-500)
export const baseSize = (s) => (s.type === 'cover' ? T.size.cover : s.type === 'cta' ? T.size.cta : s.type === 'table' ? T.size.tableTitle : T.size.body);

// Kotak teks yang bisa diatur lebar dan tingginya (tarik pegangan di tepi kanan, bawah, atau pojok; klik dua kali = otomatis)
function Box({ editable, scale, w, h, align, onResize, children }) {
  const [sz, setSz] = useState({ w, h });
  const ref = useRef(null);
  useEffect(() => { setSz({ w, h }); }, [w, h]);
  const start = (mode) => (e) => {
    e.preventDefault(); e.stopPropagation();
    const r = ref.current.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, w0 = r.width / scale, h0 = r.height / scale;
    let cur = { w: sz.w, h: sz.h };
    const mv = (ev) => {
      cur = {
        w: mode.includes('r') ? Math.max(60, Math.round(w0 + (ev.clientX - sx) / scale)) : sz.w,
        h: mode.includes('b') ? Math.max(30, Math.round(h0 + (ev.clientY - sy) / scale)) : sz.h,
      };
      setSz(cur);
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); onResize && onResize(cur.w, cur.h); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const hs = { position: 'absolute', background: '#8b5cf6', touchAction: 'none', borderRadius: 10 };
  return (
    <div ref={ref} className="box" style={{ position: 'relative', width: sz.w || '100%', height: sz.h || undefined, marginLeft: align === 'left' ? 0 : 'auto', marginRight: align === 'right' ? 0 : align === 'left' ? 'auto' : 'auto' }}>
      {children}
      {editable && (
        <>
          <div className="noexp" style={{ position: 'absolute', inset: -6, border: '3px dashed #8b5cf6aa', borderRadius: 8, pointerEvents: 'none' }} />
          <div className="noexp" onPointerDown={start('r')} onDoubleClick={() => { setSz({}); onResize && onResize(undefined, undefined); }} style={{ ...hs, right: -16, top: '50%', width: 20, height: 56, marginTop: -28, cursor: 'ew-resize' }} />
          <div className="noexp" onPointerDown={start('b')} onDoubleClick={() => { setSz({}); onResize && onResize(undefined, undefined); }} style={{ ...hs, bottom: -16, left: '50%', height: 20, width: 56, marginLeft: -28, cursor: 'ns-resize' }} />
          <div className="noexp" onPointerDown={start('rb')} style={{ ...hs, right: -16, bottom: -16, width: 26, height: 26, borderRadius: 13, cursor: 'nwse-resize' }} />
        </>
      )}
    </div>
  );
}

export default function Slide({ s, i, n, title, scale, innerRef, editable = true, theme = 'green', onBox }) {
  // Foto tampil penuh, apa adanya
  if (s.type === 'image' && s.full) {
    return (
      <div ref={innerRef} className="sl" style={{ width: T.width, height: T.height, background: '#fff', transform: `scale(${scale})` }}>
        <img src={s.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      </div>
    );
  }

  const cover = s.type === 'cover';
  const th = COVER_THEMES[theme] || COVER_THEMES.green;
  const seed = s.seed ?? (i + 1) * 7919;
  const base = s.fs || (cover ? T.size.cover : s.type === 'cta' ? T.size.cta : T.size.body);
  const A = T.area;

  const E = (f, v, st = {}) => (
    <div className="t" contentEditable={editable} suppressContentEditableWarning data-f={f}
      style={{ fontSize: base, fontFamily: T.fontBody, color: T.colors.body, ...st, ...(s.align ? { textAlign: s.align } : {}) }}
      dangerouslySetInnerHTML={{ __html: rich(v) }} />
  );

  return (
    <div ref={innerRef} className="sl" style={{
      width: T.width, height: T.height, background: bgFor(cover ? theme : 'body', seed),
      transform: `scale(${scale})`, fontFamily: T.fontBody, color: T.colors.body, overflow: 'hidden',
      '--hl': T.colors.title, '--emph': T.size.emph + 'px',
    }}>
      {/* bayangan lembut di atas footer */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: T.footer.height, height: 100, background: 'linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.07))' }} />
      <img src={T.logo.src} alt="" style={{ position: 'absolute', left: T.logo.left, top: T.logo.top, width: T.logo.width }} />
      {cover && (
        <div style={{
          position: 'absolute', left: T.button.left, top: T.button.top, width: T.button.width, height: T.button.height,
          borderRadius: 999, background: `linear-gradient(90deg, ${T.button.from}, ${T.button.to})`, color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 31, fontWeight: 500, fontFamily: T.fontBody,
        }}>{T.button.text}</div>
      )}

      <div style={{ position: 'absolute', left: A.left, right: A.right, top: A.top, bottom: T.height - A.bottom, display: 'flex', flexDirection: 'column' }}>
        {s.type === 'image' ? (
          <>
            <img src={s.image} alt="" style={{ width: '100%', maxHeight: 760, objectFit: 'contain', borderRadius: 24 }} />
            {(s.text || editable) && E('text', s.text, { marginTop: 30, textAlign: 'center', minHeight: 50 })}
          </>
        ) : s.type === 'table' ? (
          <>
            {E('text', s.text, { fontSize: s.fs || T.size.tableTitle, textAlign: 'left', fontWeight: 500, color: T.colors.title })}
            {(() => {
              const merges = s.merges || [], origin = new Map(), covered = new Set();
              merges.forEach((m) => {
                origin.set(`${m.r},${m.c}`, m);
                for (let a = m.r; a < m.r + m.rs; a++) for (let b = m.c; b < m.c + m.cs; b++) if (a !== m.r || b !== m.c) covered.add(`${a},${b}`);
              });
              const headerRows = Math.max(1, ...merges.filter((m) => m.r === 0).map((m) => m.rs));
              return (
                <table style={{ fontSize: s.tfs || T.size.table, color: T.colors.body }}>
                  <tbody>
                    {s.rows.map((r, ri) => (
                      <tr key={ri}>
                        {r.map((c, ci) => {
                          if (covered.has(`${ri},${ci}`)) return null;
                          const m = origin.get(`${ri},${ci}`), head = ri < headerRows, Tag = head ? 'th' : 'td';
                          return (
                            <Tag key={ci} colSpan={m?.cs > 1 ? m.cs : undefined} rowSpan={m?.rs > 1 ? m.rs : undefined}
                              style={{ borderColor: T.colors.line, fontSize: 'inherit', opacity: 1, color: head ? T.colors.title : undefined,
                                ...(m?.cs > 1 || m?.rs > 1 ? { textAlign: 'center', verticalAlign: 'middle' } : {}) }}>
                              <span contentEditable={editable} suppressContentEditableWarning data-r={ri} data-c={ci} dangerouslySetInnerHTML={{ __html: rich(c) }} />
                            </Tag>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })()}
            {s.note && (
              <div className="t" contentEditable={editable} suppressContentEditableWarning data-n="1"
                style={{ fontSize: s.tfs || T.size.table, fontFamily: T.fontBody, color: T.colors.body, textAlign: 'left', marginTop: 24 }}
                dangerouslySetInnerHTML={{ __html: rich(s.note) }} />
            )}
          </>
        ) : s.type === 'list' ? (
          <>
            {s.text && E('text', s.text, { marginBottom: 34, textAlign: 'left' })}
            <ul>
              {s.items.map((x, k) => (
                <li key={k} className="t" contentEditable={editable} suppressContentEditableWarning data-i={k}
                  style={{ fontSize: base, fontFamily: T.fontBody, color: T.colors.body, ...(s.align ? { textAlign: s.align } : {}) }} dangerouslySetInnerHTML={{ __html: rich(x) }} />
              ))}
            </ul>
          </>
        ) : cover ? (
          <Box editable={editable} scale={scale} w={s.bw} h={s.bh} align={s.align || th.align} onResize={(w, h) => onBox && onBox('f', 0, w, h)}>
            {E('text', s.text, { color: T.colors.title, textAlign: th.align, lineHeight: 0.9, letterSpacing: '-0.04em', fontFamily: T.fontHead })}
          </Box>
        ) : (
          <>{(() => {
            const bl = s.blocks?.length ? s.blocks : [{ text: s.text }];
            const left = bl.some((b) => b.bullet);
            return bl.map((b, k) => {
              const fsz = b.fs || base, col = s.type === 'cta' ? T.colors.title : T.colors.body;
              const box = (
                <div className="t" contentEditable={editable} suppressContentEditableWarning data-b={k}
                  style={{ fontSize: fsz, fontFamily: T.fontBody, color: col, textAlign: b.align || (left ? 'left' : 'center'), flex: b.bullet ? 1 : undefined, marginBottom: b.bullet ? 0 : 28 }}
                  dangerouslySetInnerHTML={{ __html: rich(b.text) }} />
              );
              const al = b.align || (left ? 'left' : 'center');
              return (
                <Box key={k} editable={editable} scale={scale} w={b.w} h={b.h} align={al} onResize={(w, h) => onBox && onBox('b', k, w, h)}>
                  {b.bullet
                    ? <div style={{ display: 'flex', gap: 18, marginBottom: 22 }}><span className="t" style={{ fontSize: fsz, color: col }}>•</span>{box}</div>
                    : box}
                </Box>
              );
            });
          })()}
          {s.image && <img src={s.image} alt="" style={{ width: '100%', maxHeight: 700, objectFit: 'contain', borderRadius: 24, marginTop: 10 }} />}</>
        )}
      </div>

      <img src={T.footer.src} alt="" style={{ position: 'absolute', left: 0, bottom: 0, width: T.width, height: T.footer.height }} />
    </div>
  );
}

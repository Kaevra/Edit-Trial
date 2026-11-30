// Gambar -> data URL dikecilkan ke dalam kotak 1080x1350 (ukuran hasil export), supaya muat di penyimpanan browser
export function fileToDataUrl(file, maxW = 1080, maxH = 1350, q = 0.88) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, maxW / im.width, maxH / im.height);
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(im, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', q));
      };
      im.onerror = rej; im.src = r.result;
    };
    r.onerror = rej; r.readAsDataURL(file);
  });
}

// Kecilkan gambar yang sudah berbentuk data URL (mis. gambar di dalam Word)
export function shrinkDataUrl(src, maxW = 1080, maxH = 1350, q = 0.88) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, maxW / im.width, maxH / im.height);
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(im, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', q));
    };
    im.onerror = () => res(src);
    im.src = src;
  });
}

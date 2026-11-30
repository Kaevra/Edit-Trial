// Tanggal materi. Data lama (week + day) otomatis dikonversi ke tanggal.
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseIso = (s) => new Date(s + 'T00:00:00');
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));
export const dateOf = (m) => m.date || (m.week ? iso(addDays(parseIso(m.week), (m.day || 1) - 1)) : iso(new Date(m.createdAt || Date.now())));
const NAMA = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const dayName = (s) => NAMA[parseIso(s).getDay()];
export const fmtLong = (s) => parseIso(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
// tanggal kosong berikutnya mulai hari ini (lewati hari Minggu)
export function nextFreeDate(taken) {
  const x = new Date(); x.setHours(0, 0, 0, 0);
  while (taken.has(iso(x)) || x.getDay() === 0) x.setDate(x.getDate() + 1);
  const k = iso(x); taken.add(k); return k;
}

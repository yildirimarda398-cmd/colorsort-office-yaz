// Yerel tarih yardımcıları.
// Tüm "gün" kavramları (günlük bulmaca, günlük zor bölüm, hatırlatma, D1 dönüş)
// cihazın YEREL saat dilimindeki YYYY-MM-DD anahtarını kullanır; UTC kullanılmaz.

/** Verilen anın yerel tarih anahtarı: YYYY-MM-DD. */
export function localDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** YYYY-MM-DD anahtarını yerel gece yarısı Date'ine çevirir; geçersizse null. */
export function parseDateKey(key: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(y, mo, day);
  if (d.getFullYear() !== y || d.getMonth() !== mo || d.getDate() !== day) return null;
  return d;
}

/** İki tarih anahtarı arasındaki tam gün farkı (b - a). Geçersiz anahtarda null. */
export function daysBetweenKeys(a: string, b: string): number | null {
  const da = parseDateKey(a);
  const db = parseDateKey(b);
  if (!da || !db) return null;
  // Yaz saati geçişlerinde 23/25 saatlik günler olabileceği için yuvarlanır.
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

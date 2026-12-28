// Sonuç paylaşımı: platform bağımsız, saf metin üreticileri.
// Hamle sayısı, süre ve App Store linkini içeren TR/EN paylaşım metni üretir.

import type { Lang } from './i18n';

/** App Store bağlantısı (App ID: 6850831745). */
export const APP_STORE_URL = 'https://apps.apple.com/app/id6850831745';

export interface ShareParams {
  lang: Lang;
  /** Normal bölüm numarası (günlük modda kullanılmaz). */
  level?: number;
  /** Günün bulmacası tarih anahtarı (YYYY-MM-DD); doluysa günlük mod metni üretilir. */
  dailyDateKey?: string;
  moves: number;
  durationMs: number;
}

/** Süreyi m:ss (1 saatten uzunsa h:mm:ss) biçiminde gösterir. */
export function formatDuration(ms: number): string {
  const safe = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const totalSec = Math.floor(safe / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const ss = String(s).padStart(2, '0');
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  return `${m}:${ss}`;
}

/**
 * Paylaşım metni:
 *   Renk Sıralama · Bölüm 12
 *   34 hamle · 2:05
 *   https://apps.apple.com/app/id6850831745
 * Günlük modda başlık "Günün Bulmacası <YYYY-MM-DD>" olur.
 * Uzunluğu 0'dan küçük olan hamle/süre değerleri 0 kabul edilir.
 */
export function buildShareText(params: ShareParams): string {
  const en = params.lang === 'en';
  const appName = en ? 'Color Sort Pro' : 'Renk Sıralama';
  const isDaily = typeof params.dailyDateKey === 'string' && params.dailyDateKey.length > 0;
  const moves = Math.max(0, Math.floor(Number.isFinite(params.moves) ? params.moves : 0));

  const header = isDaily
    ? `${appName} · ${en ? 'Daily Puzzle' : 'Günün Bulmacası'} ${params.dailyDateKey}`
    : `${appName} · ${en ? 'Level' : 'Bölüm'} ${Math.max(1, Math.floor(params.level ?? 1))}`;
  const stats = `${moves} ${en ? 'moves' : 'hamle'} · ${formatDuration(params.durationMs)}`;

  return `${header}\n${stats}\n${APP_STORE_URL}`;
}

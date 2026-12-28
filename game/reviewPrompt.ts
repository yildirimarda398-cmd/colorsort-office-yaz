// Uygulama içi inceleme (StoreKit SKStoreReviewController / Play In-App Review)
// isteme politikası — saf fonksiyonlar, platform bağımlılığı yoktur.
//
// Kural:
//   - Yalnızca 10. bölüm ve sonrasında sorulur.
//   - İki istek arasında en az 30 gün VE en az 10 bölüm olmalı.
//   - Son 365 gün içinde en fazla 3 kez istenir (rolling pencere).

export const REVIEW_MIN_LEVEL = 10;
export const REVIEW_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
export const REVIEW_MIN_LEVEL_GAP = 10;
export const REVIEW_MAX_PER_YEAR = 3;
export const REVIEW_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export interface ReviewState {
  /** Geçmiş istek zaman damgaları (ms). */
  reviewTimes: number[];
  /** En son istekte bulunulan bölüm. */
  reviewLastLevel: number;
}

function validTimes(list: unknown): number[] {
  return Array.isArray(list) ? list.filter((t): t is number => Number.isFinite(t) && t > 0) : [];
}

/** Şu an (level tamamlandıktan sonra) inceleme istenmeli mi? */
export function shouldRequestReview(
  level: number,
  state: Partial<ReviewState> | null | undefined,
  now: number = Date.now()
): boolean {
  if (!Number.isFinite(level) || level < REVIEW_MIN_LEVEL) return false;
  const times = validTimes(state?.reviewTimes);
  const recent = times.filter((t) => now - t < REVIEW_YEAR_MS && t <= now);
  if (recent.length >= REVIEW_MAX_PER_YEAR) return false;
  const lastLevel = Number.isFinite(state?.reviewLastLevel) ? Number(state?.reviewLastLevel) : 0;
  if (recent.length === 0) {
    // Hiç sorulmamış: en son sorulmuş olsa bile bölüm eşiği yeterli.
    return true;
  }
  const lastAt = Math.max(...recent);
  if (now - lastAt < REVIEW_COOLDOWN_MS) return false;
  if (level - lastLevel < REVIEW_MIN_LEVEL_GAP) return false;
  return true;
}

/** İstek yapıldıktan sonra yeni durum: zaman damgası eklenir, eski (>1 yıl) kayıtlar atılır. */
export function recordReviewPrompt(
  level: number,
  state: Partial<ReviewState> | null | undefined,
  now: number = Date.now()
): ReviewState {
  const kept = validTimes(state?.reviewTimes).filter((t) => now - t < REVIEW_YEAR_MS && t <= now);
  kept.push(now);
  return {
    reviewTimes: kept.slice(-REVIEW_MAX_PER_YEAR),
    reviewLastLevel: Math.max(0, Math.floor(Number.isFinite(level) ? level : 0)),
  };
}

// Ödüllü reklam ön-yükleme tekrar deneme (backoff) hesabı — saf fonksiyonlar.
// Hata / no-fill durumunda kısa aralıklarla başlar (3 sn) ve üst sınırda (30 sn) kalır.

export const AD_RETRY_BASE_MS = 3000;
export const AD_RETRY_MAX_MS = 30000;

/** Kaçıncı başarısızlıktan sonra (1 tabanlı) kaç ms sonra yeniden deneneceğini döndürür. */
export function nextRetryDelayMs(failures: number): number {
  const n = Math.max(1, Math.floor(Number.isFinite(failures) ? failures : 1));
  const delay = AD_RETRY_BASE_MS * Math.pow(2, Math.min(n - 1, 10));
  return Math.min(AD_RETRY_MAX_MS, delay);
}

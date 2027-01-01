// Reklam politikası — saf fonksiyonlar (React Native bağımlılığı yok).
// - Ödül yalnızca gerçekten `rewarded: true` ve fallback olmayan sonuçta verilir;
//   reklam yüklenemedi / kapatıldı / zaman aşımı / removeAds durumunda sahte-ücretsiz ödül YOK.
// - Reklamları Kaldır aktifken hiçbir reklam (ödüllü, geçiş, banner, açılış) istenmez/gösterilmez.
// - Boş/yanlış formattaki birim ID'siyle AdMob isteği yapılmaz (güvenli no-op).

import { isValidAdUnitId } from './adUnits';

export interface RewardAdResultLike {
  rewarded?: boolean;
  fallback?: boolean;
  reason?: string;
}

/** Ödüllü reklam sonucu ödül vermeye uygun mu? Fallback/sahte sonuçlar asla ödül vermez. */
export function shouldGrantReward(result: RewardAdResultLike | null | undefined): boolean {
  return Boolean(result && result.rewarded === true && result.fallback !== true);
}

/** Reklam özelliği kapalıysa veya Reklamları Kaldır aktifse hiçbir reklam türü gösterilemez. */
export function canShowAnyAds(featureEnabled: boolean, removeAds: boolean): boolean {
  return featureEnabled === true && removeAds !== true;
}

export interface InterstitialPolicyInput {
  featureEnabled: boolean;
  removeAds: boolean;
  level: number;
  now: number;
  lastShownAt: number;
  cooldownMs: number;
  minLevel: number;
}

/**
 * Geçiş reklamı gösterilebilir mi?
 * - Reklamlar kapalı veya Reklamları Kaldır aktif → asla hayır.
 * - Seviye eşiği altı → hayır.
 * - Cooldown süresi dolmadı → hayır.
 */
export function canShowInterstitial(input: InterstitialPolicyInput): boolean {
  if (!canShowAnyAds(input.featureEnabled, input.removeAds)) return false;
  const level = Number(input.level);
  if (!Number.isFinite(level) || level < input.minLevel) return false;
  const now = Number(input.now);
  const last = Number(input.lastShownAt);
  if (!Number.isFinite(now) || !Number.isFinite(last)) return false;
  return now - last >= input.cooldownMs;
}

/** Belirli bir birim ID'siyle AdMob isteği güvenli mi? (boş/yanlış ID veya reklam kapalıysa hayır) */
export function canRequestAdUnit(
  unitId: unknown,
  opts?: { featureEnabled?: boolean; removeAds?: boolean }
): boolean {
  if (opts?.featureEnabled === false) return false;
  if (opts?.removeAds === true) return false;
  return isValidAdUnitId(unitId);
}

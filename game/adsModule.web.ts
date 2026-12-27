// Web: react-native-google-mobile-ads native-only bir pakettir, web bundle'a dahil edilmez.
// Reklam akışı web'de her zaman güvenli fallback ile çalışır.

export interface AdsModuleLoadResult {
  module: any | null;
  error: unknown;
}

export function loadAdsModuleNative(): AdsModuleLoadResult {
  return { module: null, error: null };
}

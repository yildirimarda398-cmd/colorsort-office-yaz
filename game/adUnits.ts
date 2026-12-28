// Reklam birim ID'si seçimi — saf fonksiyonlar, React Native bağımlılığı yok.
// Önemli: Google'ın test birim ID'leri platforma göre farklıdır. Android test ID'si
// iOS'ta kullanılırsa AdMob yüklemesi başarısız olur (no-fill / invalid request).

export type AdUnitKind = 'rewarded' | 'interstitial';

export const TEST_AD_UNIT_IDS = {
  ios: {
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
  },
  android: {
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
  },
} as const;

export interface AdUnitEnv {
  rewarded?: string | null;
  rewardedContinue?: string | null;
  interstitial?: string | null;
}

export interface ResolvedAdUnits {
  rewarded: string;
  rewardedContinue: string;
  interstitial: string;
}

function clean(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Platforma uygun Google test birim ID'si (bilinmeyen platformda iOS kullanılır). */
export function testAdUnitId(platform: string | undefined | null, kind: AdUnitKind): string {
  return platform === 'android' ? TEST_AD_UNIT_IDS.android[kind] : TEST_AD_UNIT_IDS.ios[kind];
}

/**
 * Env'deki gerçek birim ID'lerini platforma göre çözer; boş/eksik olanlar için
 * platforma uygun test birim ID'sine düşer.
 *   - rewardedContinue boşsa önce rewarded env'ine, o da boşsa test ID'sine düşer.
 */
export function resolveAdUnitIds(env: AdUnitEnv, platform: string | undefined | null): ResolvedAdUnits {
  const envRewarded = clean(env.rewarded);
  const envContinue = clean(env.rewardedContinue);
  const envInterstitial = clean(env.interstitial);
  const fallbackRewarded = testAdUnitId(platform, 'rewarded');
  return {
    rewarded: envRewarded || fallbackRewarded,
    rewardedContinue: envContinue || envRewarded || fallbackRewarded,
    interstitial: envInterstitial || testAdUnitId(platform, 'interstitial'),
  };
}

/** Verilen ID Google'ın (iOS veya Android) test birimlerinden biri mi? */
export function isTestAdUnitId(id: string): boolean {
  return (
    id === TEST_AD_UNIT_IDS.ios.rewarded ||
    id === TEST_AD_UNIT_IDS.ios.interstitial ||
    id === TEST_AD_UNIT_IDS.android.rewarded ||
    id === TEST_AD_UNIT_IDS.android.interstitial
  );
}

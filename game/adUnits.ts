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

/** Geçerli Google AdMob birim ID formatı: `ca-app-pub-<sayı>/<sayı>`. */
export const AD_UNIT_ID_RE = /^ca-app-pub-\d+\/\d+$/;

function clean(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Birim ID'si boş/bozuk/yanlış formatta mı? Geçerliyse true. */
export function isValidAdUnitId(value: unknown): boolean {
  return typeof value === 'string' && AD_UNIT_ID_RE.test(value.trim());
}

/** Platforma uygun Google test birim ID'si (bilinmeyen platformda iOS kullanılır). */
export function testAdUnitId(platform: string | undefined | null, kind: AdUnitKind): string {
  return platform === 'android' ? TEST_AD_UNIT_IDS.android[kind] : TEST_AD_UNIT_IDS.ios[kind];
}

/**
 * Env değerini güvenli biçimde normalize eder:
 * - boş / yanlış formatlı ("abc", boşluk, URL vb.) ID'ler yok sayılır → test ID'sine düşülür.
 * - Başka platforma ait Google test ID'si (ör. iOS'ta Android rewarded test ID'si)
 *   yanlış yapılandırma sayılır ve yok sayılır → doğru platform test ID'sine düşülür.
 */
function sanitizeEnvUnitId(
  value: string | null | undefined,
  platform: string | undefined | null,
  kind: AdUnitKind
): string {
  const id = clean(value);
  if (!isValidAdUnitId(id)) return '';
  if (isTestAdUnitId(id) && id !== testAdUnitId(platform, kind)) return '';
  return id;
}

/**
 * Env'deki gerçek birim ID'lerini platforma göre çözer; boş/geçersiz/eksik olanlar için
 * platforma uygun test birim ID'sine düşer.
 *   - rewardedContinue boş/geçersizse önce rewarded env'ine, o da yoksa test ID'sine düşer.
 */
export function resolveAdUnitIds(env: AdUnitEnv, platform: string | undefined | null): ResolvedAdUnits {
  const envRewarded = sanitizeEnvUnitId(env.rewarded, platform, 'rewarded');
  const envContinue = sanitizeEnvUnitId(env.rewardedContinue, platform, 'rewarded');
  const envInterstitial = sanitizeEnvUnitId(env.interstitial, platform, 'interstitial');
  const fallbackRewarded = testAdUnitId(platform, 'rewarded');
  return {
    rewarded: envRewarded || fallbackRewarded,
    rewardedContinue: envContinue || envRewarded || fallbackRewarded,
    interstitial: envInterstitial || testAdUnitId(platform, 'interstitial'),
  };
}

/** Verilen ID Google'ın (iOS veya Android) test birimlerinden biri mi? */
export function isTestAdUnitId(id: string): boolean {
  const value = typeof id === 'string' ? id.trim() : '';
  return (
    value === TEST_AD_UNIT_IDS.ios.rewarded ||
    value === TEST_AD_UNIT_IDS.ios.interstitial ||
    value === TEST_AD_UNIT_IDS.android.rewarded ||
    value === TEST_AD_UNIT_IDS.android.interstitial
  );
}

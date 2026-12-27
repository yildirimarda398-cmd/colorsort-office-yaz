// Native (iOS / Android) AdMob modül yükleyicisi.
// Paket package.json'a ekli olduğu için require() Metro tarafından statik çözülür ve
// release bundle'a dahil edilir (eval'li dolaylı çözümden farklı olarak TestFlight'ta da çalışır).
// Web için game/adsModule.web.ts devreye girer (native-only paket web'e paketlenmez).

export interface AdsModuleLoadResult {
  module: any | null;
  error: unknown;
}

export function loadAdsModuleNative(): AdsModuleLoadResult {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('react-native-google-mobile-ads');
    return { module: mod?.default ?? mod ?? null, error: null };
  } catch (error) {
    // Expo Go gibi native modülün bulunmadığı ortamlar: hata çağırana bildirilir, loglanır.
    return { module: null, error };
  }
}

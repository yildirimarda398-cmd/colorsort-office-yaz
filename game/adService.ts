// Central ad & IAP service.
// Ödüllü reklam birimleri placement bazlıdır:
//   - continue_tube ("gameover_continue_tube"): EXPO_PUBLIC_ADMOB_REWARDED_CONTINUE_ID
//       (tanımlı değilse EXPO_PUBLIC_ADMOB_REWARDED_ID'ye düşer)
//   - double_gold: EXPO_PUBLIC_ADMOB_REWARDED_ID
//   - interstitial: EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID
// Env değerleri yoksa Google'ın resmi test ID'leri kullanılır; üretim (release) build'inde
// test ID kalırsa konsola uyarı yazılır. Tüm hatalar console.warn/console.error ile loglanır;
// hiçbir hata sessizce yutulmaz.

import { Platform } from 'react-native';
import { loadAdsModuleNative } from './adsModule';
import { nextRetryDelayMs } from './adRetry';
import { resolveAdUnitIds, isTestAdUnitId } from './adUnits';

export type AdFailReason =
  | 'disabled' // reklam bayrağı kapalı
  | 'unavailable' // cihazda reklam modülü yok
  | 'not_loaded' // ön yükleme bitmemiş / reklam hazır değil
  | 'error' // SDK hatası
  | 'timeout' // reklam açılmadı
  | 'closed_early'; // kullanıcı ödülü almadan kapattı

export interface AdResult {
  rewarded: boolean;
  /** true ise reklam gösterilemedi: ödül güvenli fallback ile doğrudan verilmeli. */
  fallback?: boolean;
  reason?: AdFailReason;
}

export type RewardedPlacement = 'double_gold' | 'continue_tube';

/** Ödüllü reklam butonunun metnini seçmek için UI'a bildirilen durum. */
export type RewardedStatus = 'disabled' | 'idle' | 'loading' | 'loaded' | 'error';

// EXPO_PUBLIC_* değerleri Metro tarafından build sırasında statik olarak inline edilir;
// bu yüzden doğrudan process.env.EXPO_PUBLIC_... nokta notasyonuyla okunmalıdır.
const ENV_REWARDED = process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID;
const ENV_REWARDED_CONTINUE = process.env.EXPO_PUBLIC_ADMOB_REWARDED_CONTINUE_ID;
const ENV_INTERSTITIAL = process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID;

// Eksik env için platforma uygun Google test birim ID'si kullanılır (iOS ve Android
// test ID'leri farklıdır; Android ID'si iOS'ta yükleme hatasına yol açar).
// EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID yoksa iOS'ta güvenli Google test ID'si kullanılır: ca-app-pub-3940256099942544/4411468910 (release'te uyarı loglanır).
export const AD_UNIT_IDS = resolveAdUnitIds(
  {
    rewarded: ENV_REWARDED,
    rewardedContinue: ENV_REWARDED_CONTINUE,
    interstitial: ENV_INTERSTITIAL,
  },
  Platform.OS
);

// Tek bayrak: IAP (Shop satın alma butonları) ve reklam/ödüllü reklam akışlarının tamamı.
// Güvenli varsayılan: KAPALI. Gerçek AdMob SDK'sı bağlanıp test edilene kadar
// production build'de açılmamalı. Açmak için EXPO_PUBLIC_ENABLE_IAP_AND_ADS=1 verilmelidir.
export const ENABLE_IAP_AND_ADS: boolean =
  process.env.EXPO_PUBLIC_ENABLE_IAP_AND_ADS === '1';

const IS_DEV = typeof __DEV__ !== 'undefined' && !!__DEV__;
const AD_DURATION_MS = 3000;
/** Reklam hazır değilken kısa süre yüklemeyi bekleme süresi (kullanıcıyı anında hata ile bırakma). */
const AD_READY_WAIT_MS = 8000;
/** Ödüllü video gösterimi için zaman aşımı: videolar 30 sn'yi aşabilir, erken kesme ödülü kaçırır. */
const SHOW_TIMEOUT_MS = 120000;
const INTERSTITIAL_COOLDOWN_MS = 3 * 60 * 1000; // 3 dakika
const INTERSTITIAL_MIN_LEVEL = 3;
const AD_UNIT_PATTERN = /^ca-app-pub-\d+\/\d+$/;
let lastInterstitialAt = 0;

function isWeb(): boolean {
  return Platform.OS === 'web';
}

function logAdInfo(message: string, ...args: unknown[]): void {
  // Bilinçli olarak sadece __DEV__'de değil: TestFlight/Console.app loglarında da görünür.
  console.log(`[ads] ${message}`, ...args);
}

/** Native AdMob hataları ({ code, message }) Error olmayabilir; logda kodu ve mesajı birlikte göster. */
function describeError(err: unknown): string {
  if (err === undefined || err === null) return '';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  if (typeof err === 'object') {
    const anyErr = err as { code?: unknown; message?: unknown };
    const code = typeof anyErr.code === 'string' || typeof anyErr.code === 'number' ? String(anyErr.code) : '';
    const message = typeof anyErr.message === 'string' ? anyErr.message : '';
    if (code || message) return [code, message].filter(Boolean).join(' / ');
  }
  return String(err);
}

function logAdError(message: string, err?: unknown): void {
  const detail = describeError(err);
  console.warn(`[ads] ${message}${detail ? `: ${detail}` : ''}`, err ?? '');
}

/** Placement'a karşılık gelen ödüllü birim ID'si (env'den okunur, yoksa test ID). */
export function getRewardedUnitId(placement: RewardedPlacement = 'double_gold'): string {
  return placement === 'continue_tube' ? AD_UNIT_IDS.rewardedContinue : AD_UNIT_IDS.rewarded;
}

/** Açılışta / debug sırasında hangi birimin kullanıldığını görmek için özet. */
export function getAdConfigSummary() {
  return {
    enabled: ENABLE_IAP_AND_ADS,
    platform: Platform.OS,
    rewarded: AD_UNIT_IDS.rewarded,
    rewardedContinue: AD_UNIT_IDS.rewardedContinue,
    interstitial: AD_UNIT_IDS.interstitial,
    env: {
      EXPO_PUBLIC_ENABLE_IAP_AND_ADS: process.env.EXPO_PUBLIC_ENABLE_IAP_AND_ADS ?? null,
      EXPO_PUBLIC_ADMOB_REWARDED_ID: ENV_REWARDED ?? null,
      EXPO_PUBLIC_ADMOB_REWARDED_CONTINUE_ID: ENV_REWARDED_CONTINUE ?? null,
      EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID: ENV_INTERSTITIAL ?? null,
    },
  };
}

function validateAdConfig(): void {
  const summary = getAdConfigSummary();
  logAdInfo('yapılandırma', summary);
  if (!ENABLE_IAP_AND_ADS) return;

  const pairs: Array<[string, string]> = [
    ['rewarded (double_gold)', AD_UNIT_IDS.rewarded],
    ['rewardedContinue (gameover_continue_tube)', AD_UNIT_IDS.rewardedContinue],
    ['interstitial', AD_UNIT_IDS.interstitial],
  ];
  for (const [label, id] of pairs) {
    if (!AD_UNIT_PATTERN.test(id)) {
      logAdError(`${label} birim ID'si geçersiz format: "${id}"`);
    } else if (!IS_DEV && isTestAdUnitId(id)) {
      logAdError(
        `${label} release build'de Google TEST birim ID'si kullanıyor (${id}). ` +
          'Gerçek AdMob birim ID\'sini EXPO_PUBLIC_ADMOB_* env değişkeniyle verin.'
      );
    }
  }
  if (!IS_DEV && !ENV_REWARDED_CONTINUE && !ENV_REWARDED) {
    logAdError(
      'gameover_continue_tube için EXPO_PUBLIC_ADMOB_REWARDED_CONTINUE_ID tanımlı değil; ' +
        'test birim ID\'sine düşüldü.'
    );
  }
}

// ---- Native modül yükleme ----
// Native'de paket statik require ile bundle'a dahildir (game/adsModule.ts); web'de
// game/adsModule.web.ts boş sonuç döner. Yükleme hatası sessizce yutulmaz, loglanır.
let adsModuleCache: any | null | undefined;
let adsModuleErrorLogged = false;

function getAdsModule(): any | null {
  if (!ENABLE_IAP_AND_ADS) return null;
  if (isWeb()) return null;
  if (adsModuleCache !== undefined) return adsModuleCache;
  const { module, error } = loadAdsModuleNative();
  adsModuleCache = module;
  if (!module && error && !adsModuleErrorLogged) {
    adsModuleErrorLogged = true;
    logAdError('react-native-google-mobile-ads yüklenemedi (native modül yok mu?)', error);
  }
  return module;
}

function simulatedRewarded(onTick?: (remainingMs: number) => void): Promise<AdResult> {
  // Simülasyon yalnızca geliştirme ortamında; üretimde asla sahte ödül verilmez.
  if (!IS_DEV) {
    return Promise.resolve({ rewarded: false, fallback: true, reason: 'unavailable' });
  }
  const start = Date.now();
  return new Promise((resolve) => {
    const tick = setInterval(() => {
      const remaining = Math.max(0, AD_DURATION_MS - (Date.now() - start));
      onTick?.(remaining);
      if (remaining <= 0) {
        clearInterval(tick);
        resolve({ rewarded: true });
      }
    }, 100);
  });
}

// ---- Ödüllü reklam slotları (birim ID'si başına tek slot) ----
// Aynı birim ID'si iki placement'ta kullanılıyorsa (continue env'i tanımlı değilse)
// ikinci bir reklam nesnesi yüklenmez, tek slot paylaşılır.
interface RewardedSlot {
  unitId: string;
  /** Bu slotu oluşturan placement; yeniden yükleme çağrılarında kullanılır. */
  placement: RewardedPlacement;
  ad: any | null;
  loaded: boolean;
  loading: boolean;
  failed: boolean;
  /** Native modül yok ama geliştirme ortamı: zamanlı simülasyonla gösterilir. */
  devSimulated: boolean;
  unsubs: Array<() => void>;
  retryTimer: ReturnType<typeof setTimeout> | null;
  failures: number;
  /** Yüklemenin bitmesini bekleyen gösterim çağrıları (loaded/error ile tetiklenir). */
  waiters: Array<(ok: boolean) => void>;
}

const unitSlots = new Map<string, RewardedSlot>();
const listeners = new Set<() => void>();

function emitChange(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (err) {
      logAdError('durum dinleyicisi hata verdi', err);
    }
  });
}

/** UI (useSyncExternalStore) ödüllü reklam durumu değişince haberdar edilir. */
export function subscribeRewardedAd(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSlot(placement: RewardedPlacement): RewardedSlot {
  const unitId = getRewardedUnitId(placement);
  let slot = unitSlots.get(unitId);
  if (!slot) {
    slot = {
      unitId,
      placement,
      ad: null,
      loaded: false,
      loading: false,
      failed: false,
      devSimulated: false,
      unsubs: [],
      retryTimer: null,
      failures: 0,
      waiters: [],
    };
    unitSlots.set(unitId, slot);
  }
  return slot;
}

function flushWaiters(slot: RewardedSlot, ok: boolean): void {
  const waiters = slot.waiters;
  slot.waiters = [];
  for (const resolve of waiters) {
    try {
      resolve(ok);
    } catch (err) {
      logAdError('reklam bekleme dinleyicisi hata verdi', err);
    }
  }
}

function disposeSlotAd(slot: RewardedSlot): void {
  const unsubs = slot.unsubs;
  const ad = slot.ad;
  slot.unsubs = [];
  slot.ad = null;
  slot.loaded = false;
  slot.devSimulated = false;
  flushWaiters(slot, false);
  for (const u of unsubs) {
    try {
      u?.();
    } catch (err) {
      logAdError('reklam dinleyicisi kaldırılamadı', err);
    }
  }
  // Native reklam nesnesi serbest bırakılır (v17 destroy zorunlu; aksi halde sızıntı olur).
  if (ad && typeof ad.destroy === 'function') {
    try {
      ad.destroy();
    } catch (err) {
      logAdError('reklam nesnesi yok edilemedi', err);
    }
  }
}

/** Slot yüklenene (true) veya hata/zaman aşımına (false) kadar kısa süre bekler. */
function waitForRewardedAd(slot: RewardedSlot, timeoutMs: number): Promise<boolean> {
  if (slot.loaded && slot.ad) return Promise.resolve(true);
  if (slot.failed && !slot.loading) return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const idx = slot.waiters.indexOf(onReady);
      if (idx >= 0) slot.waiters.splice(idx, 1);
      resolve(ok);
    };
    const onReady = (ok: boolean) => finish(ok);
    const timer = setTimeout(() => {
      logAdError(`ödüllü reklam ${timeoutMs} ms içinde hazır olmadı (${slot.placement})`);
      finish(false);
    }, timeoutMs);
    slot.waiters.push(onReady);
  });
}

function schedulePreloadRetry(slot: RewardedSlot): void {
  if (slot.retryTimer) clearTimeout(slot.retryTimer);
  slot.failures = Math.min(slot.failures + 1, 10);
  const delay = nextRetryDelayMs(slot.failures);
  logAdInfo(`ödüllü reklam ${delay} ms sonra yeniden denenecek (${slot.placement})`);
  slot.retryTimer = setTimeout(() => {
    slot.retryTimer = null;
    preloadRewardedAd(slot.placement);
  }, delay); // 3s, 6s, 12s, 24s, 30s... kısa geri çekilme
}

/**
 * Başarısız/boş (no-fill) slotu beklemeden hemen yeniden yüklemeyi dener.
 * UI'daki "Reklamı Yeniden Dene" butonu bunu çağırır; durum 'loading'e geçer.
 */
export function retryRewardedAd(placement: RewardedPlacement = 'double_gold'): void {
  if (!ENABLE_IAP_AND_ADS) return;
  const slot = getSlot(placement);
  if (slot.loading || slot.loaded) return;
  if (slot.retryTimer) {
    clearTimeout(slot.retryTimer);
    slot.retryTimer = null;
  }
  slot.failures = 0;
  preloadRewardedAd(placement);
}

/** Her iki ödüllü placement'ı arka planda (yeniden) yüklemeyi dener. Yüklü/yüklüyorsa no-op. */
export function preloadAllRewardedAds(): void {
  preloadRewardedAd('double_gold');
  preloadRewardedAd('continue_tube');
}

/** Ödüllü reklamı arka planda yükler. Birden fazla çağrı güvenlidir. */
export function preloadRewardedAd(placement: RewardedPlacement = 'double_gold'): void {
  if (!ENABLE_IAP_AND_ADS) return;
  const slot = getSlot(placement);
  if (slot.loading || slot.loaded) return;
  if (slot.retryTimer) {
    clearTimeout(slot.retryTimer);
    slot.retryTimer = null;
  }
  slot.loading = true;
  slot.failed = false;
  emitChange();

  void (async () => {
    const ads = getAdsModule();
    if (!ads?.RewardedAd?.createForAdRequest) {
      slot.loading = false;
      if (IS_DEV) {
        // Geliştirme (Expo Go / web): gösterim anında zamanlı simülasyon çalışır.
        slot.devSimulated = true;
        slot.loaded = true;
      } else {
        slot.failed = true;
        logAdError(
          `ödüllü reklam modülü kullanılamıyor (${placement}, birim: ${slot.unitId}). ` +
            'Reklam gösterilemeyecek; ödül fallback ile verilecek.'
        );
      }
      flushWaiters(slot, false);
      emitChange();
      return;
    }
    try {
      disposeSlotAd(slot);
      const { RewardedAd, RewardedAdEventType } = ads;
      logAdInfo(`ödüllü reklam yükleniyor (${placement})`, slot.unitId);
      const ad = RewardedAd.createForAdRequest(slot.unitId, {
        requestNonPersonalizedAdsOnly: true,
      });
      slot.ad = ad;
      slot.unsubs.push(
        ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
          slot.loaded = true;
          slot.loading = false;
          slot.failed = false;
          slot.failures = 0;
          logAdInfo(`ödüllü reklam hazır (${placement})`, slot.unitId);
          flushWaiters(slot, true);
          emitChange();
        })
      );
      slot.unsubs.push(
        ad.addAdEventListener('error', (err: unknown) => {
          slot.loaded = false;
          slot.loading = false;
          slot.failed = true;
          logAdError(`ödüllü reklam yüklenemedi (${placement}, birim: ${slot.unitId})`, err);
          flushWaiters(slot, false);
          emitChange();
          schedulePreloadRetry(slot);
        })
      );
      slot.unsubs.push(
        ad.addAdEventListener('closed', () => {
          // Gösterim bitti: eski nesneyi bırak ve sıradaki reklamı hemen yüklemeye başla.
          disposeSlotAd(slot);
          slot.loading = false;
          slot.failed = false;
          emitChange();
          preloadRewardedAd(slot.placement);
        })
      );
      await ad.load();
    } catch (err) {
      slot.loaded = false;
      slot.loading = false;
      slot.failed = true;
      logAdError(`ödüllü reklam yükleme istisnası (${placement}, birim: ${slot.unitId})`, err);
      flushWaiters(slot, false);
      emitChange();
      schedulePreloadRetry(slot);
    }
  })();
}

export function isRewardedAdLoaded(placement: RewardedPlacement = 'double_gold'): boolean {
  if (!ENABLE_IAP_AND_ADS) return false;
  return getSlot(placement).loaded;
}

/** UI'ın buton metnini/durumunu belirlemesi için anlık durum (saf, yan etkisiz). */
export function getRewardedStatus(placement: RewardedPlacement = 'double_gold'): RewardedStatus {
  if (!ENABLE_IAP_AND_ADS) return 'disabled';
  const unitId = getRewardedUnitId(placement);
  const slot = unitSlots.get(unitId);
  if (!slot) return 'idle';
  if (slot.loaded) return 'loaded';
  if (slot.failed) return 'error';
  if (slot.loading) return 'loading';
  return 'idle';
}

/** Uygulama açılışında çağrılır: MobileAds'i başlatır ve ödüllü reklamları hazırlar. */
export function initAds(): void {
  if (!ENABLE_IAP_AND_ADS) {
    logAdInfo('reklamlar kapalı (EXPO_PUBLIC_ENABLE_IAP_AND_ADS=1 değil)');
    return;
  }
  validateAdConfig();

  const ads = getAdsModule();
  if (ads) {
    try {
      const mobileAdsFn = typeof ads.default === 'function' ? ads.default : ads.MobileAds;
      const initialized = mobileAdsFn?.().initialize?.();
      if (initialized?.then) {
        initialized
          .then(() => logAdInfo('MobileAds başlatıldı'))
          .catch((err: unknown) => logAdError('MobileAds.initialize başarısız', err));
      }
    } catch (err) {
      logAdError('MobileAds.initialize istisnası', err);
    }
  }
  // İki placement'ın reklamını da arka planda hazırla (aynı birim ID'siyse tek slot paylaşılır).
  preloadAllRewardedAds();
}

export async function showRewardedAd(
  placementOrTick?: RewardedPlacement | ((remainingMs: number) => void),
  maybeTick?: (remainingMs: number) => void
): Promise<AdResult> {
  if (!ENABLE_IAP_AND_ADS) return { rewarded: false, fallback: true, reason: 'disabled' };
  const placement: RewardedPlacement =
    typeof placementOrTick === 'function' ? 'double_gold' : placementOrTick ?? 'double_gold';
  const onTick = typeof placementOrTick === 'function' ? placementOrTick : maybeTick;
  const slot = getSlot(placement);

  const ads = getAdsModule();
  if (!ads?.RewardedAd?.createForAdRequest) {
    // Geliştirme (Expo Go / web): zamanlı simülasyon. Üretim: reklam yoksa anında fallback ödül.
    if (!IS_DEV) {
      logAdError(`ödüllü reklam modülü yok, fallback ödül veriliyor (${placement})`);
    }
    return simulatedRewarded(onTick);
  }
  if (!slot.loaded || !slot.ad) {
    // Reklam henüz hazır değil: yükleme sürüyorsa kısa süre bekle (erken dokunuşta
    // kullanıcıyı anında "yüklenemedi" mesajıyla bırakma). Yükleme yoksa hemen başlat.
    if (!slot.loading) {
      slot.failed = false;
      preloadRewardedAd(placement);
    }
    const ready = await waitForRewardedAd(slot, AD_READY_WAIT_MS);
    if (!ready || !slot.loaded || !slot.ad) {
      logAdError(
        `ödüllü reklam hazır değil (${placement}, birim: ${slot.unitId}), ödül verilmiyor`
      );
      return { rewarded: false, fallback: true, reason: 'not_loaded' };
    }
  }

  const ad = slot.ad;
  const { RewardedAdEventType } = ads;
  logAdInfo(`ödüllü reklam gösteriliyor (${placement})`, slot.unitId);
  const result = await new Promise<AdResult>((resolve) => {
    let settled = false;
    let rewardEarned = false;
    const sessionUnsubs: Array<() => void> = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = (r: AdResult) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      for (const u of sessionUnsubs) {
        try {
          u?.();
        } catch (err) {
          logAdError('oturum dinleyicisi kaldırılamadı', err);
        }
      }
      resolve(r);
    };
    timer = setTimeout(() => {
      logAdError(`ödüllü reklam zaman aşımı (${placement})`);
      finish({ rewarded: false, fallback: true, reason: 'timeout' });
    }, SHOW_TIMEOUT_MS);
    try {
      sessionUnsubs.push(
        ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
          rewardEarned = true;
          finish({ rewarded: true });
        })
      );
      sessionUnsubs.push(
        ad.addAdEventListener('error', (err: unknown) => {
          logAdError(`ödüllü reklam gösterim hatası (${placement})`, err);
          finish({ rewarded: false, fallback: true, reason: 'error' });
        })
      );
      sessionUnsubs.push(
        ad.addAdEventListener('closed', () =>
          finish(
            rewardEarned
              ? { rewarded: true }
              : { rewarded: false, fallback: false, reason: 'closed_early' }
          )
        )
      );
      // v17: show() hataları iki kanallıdır — senkron throw veya reddedilen promise.
      // Promise reddi yakalanmazsa 15 sn zaman aşımına kadar ekran kilitli kalır.
      const shown: unknown = ad.show();
      if (shown && typeof (shown as Promise<unknown>).catch === 'function') {
        (shown as Promise<unknown>).catch((err: unknown) => {
          if (settled) return;
          logAdError(`ad.show() promise reddi (${placement})`, err);
          slot.loaded = false;
          slot.failed = true;
          emitChange();
          schedulePreloadRetry(slot);
          finish({ rewarded: false, fallback: true, reason: 'error' });
        });
      }
    } catch (err) {
      logAdError(`ad.show() istisnası (${placement})`, err);
      slot.loaded = false;
      slot.failed = true;
      emitChange();
      schedulePreloadRetry(slot);
      finish({ rewarded: false, fallback: true, reason: 'error' });
    }
  });
  // Ödül alındıysa ya da reklam kapandıysa: sıradaki reklamı arka planda yükle.
  // 'closed' dinleyicisi yüklemeyi zaten başlatmış olabilir; çift load() çağrısını önle.
  // Hata durumunda backoff zamanlayıcısı zaten kurulu; hemen ikinci load() başlatma.
  if (!slot.loading && !slot.loaded && !slot.failed) preloadRewardedAd(placement);
  return result;
}

export interface InterstitialOptions {
  level: number;
  now?: number;
}

/** 3+ bölüm ve cooldown kontrolüyle interstitial gösterir. */
export async function maybeShowInterstitial({ level, now = Date.now() }: InterstitialOptions): Promise<boolean> {
  if (!ENABLE_IAP_AND_ADS) return false;
  if (level < INTERSTITIAL_MIN_LEVEL) return false;
  if (now - lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) return false;
  lastInterstitialAt = now;

  const ads = getAdsModule();
  if (!ads?.InterstitialAd?.createForAdRequest) {
    logAdError('interstitial modülü kullanılamıyor');
    return false;
  }
  try {
    const { InterstitialAd } = ads;
    const ad = InterstitialAd.createForAdRequest(AD_UNIT_IDS.interstitial, {
      requestNonPersonalizedAdsOnly: true,
    });
    return await new Promise<boolean>((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(ok);
      };
      timer = setTimeout(() => {
        logAdError('interstitial yüklenmesi zaman aşımı');
        finish(false);
      }, 15000);
      ad.addAdEventListener('loaded', () => {
        try {
          const shown: unknown = ad.show();
          if (shown && typeof (shown as Promise<unknown>).catch === 'function') {
            (shown as Promise<unknown>).catch((err: unknown) => {
              logAdError('interstitial.show() promise reddi', err);
              finish(false);
            });
          }
          finish(true);
        } catch (err) {
          logAdError('interstitial.show() istisnası', err);
          finish(false);
        }
      });
      ad.addAdEventListener('error', (err: unknown) => {
        logAdError('interstitial yüklenemedi', err);
        finish(false);
      });
      ad.addAdEventListener('closed', () => {
        try {
          ad.destroy?.();
        } catch {
          // ignore
        }
      });
      ad.load();
    });
  } catch (err) {
    logAdError('interstitial oluşturulamadı', err);
    return false;
  }
}

export interface IapPack {
  id: string;
  productId: string;
  coins: number;
  priceLabel: string;
  priceLabelEn: string;
}

// Tek kaynak: game/subscriptionService.ts (geri yükleme doğrulaması aynı ID'yi kullanır).
export { REMOVE_ADS_PRODUCT_ID } from './subscriptionService';
export const REMOVE_ADS_PRICE = '99,99 TL';
export const REMOVE_ADS_PRICE_EN = '₺99.99';

/** Reklamları Kaldır fiyatının dile göre gösterimi (StoreKit bağlanınca yerelleştirilmiş fiyatla değiştirilmeli). */
export function getRemoveAdsPrice(lang: 'tr' | 'en'): string {
  return lang === 'en' ? REMOVE_ADS_PRICE_EN : REMOVE_ADS_PRICE;
}

// Altın paketleri: ürün ID'leri App Store Connect / RevenueCat'teki ürünlerle eşleşir:
//   Küçük: +250 altın · com.colorsortpro.gold250 (79,99 TL)
//   Orta:  +600 altın · com.colorsortpro.gold600 (149,99 TL)
//   Büyük: +1000 altın · com.colorsortpro.gold1000 (199,99 TL)
// Fiyatlar App Store Connect TR kademeleriyle birebir eşleşir; ShopSheet önce
// RevenueCat priceString'ini gösterir, buradakiler yalnızca fallback'tir.
export const IAP_PACKS: IapPack[] = [
  {
    id: 'coins_s',
    productId: 'com.colorsortpro.gold250',
    coins: 250,
    priceLabel: '79,99 TL',
    priceLabelEn: '₺79.99',
  },
  {
    id: 'coins_m',
    productId: 'com.colorsortpro.gold600',
    coins: 600,
    priceLabel: '149,99 TL',
    priceLabelEn: '₺149.99',
  },
  {
    id: 'coins_l',
    productId: 'com.colorsortpro.gold1000',
    coins: 1000,
    priceLabel: '199,99 TL',
    priceLabelEn: '₺199.99',
  },
];

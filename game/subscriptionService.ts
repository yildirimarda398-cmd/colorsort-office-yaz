import type { PRODUCT_CATEGORY, PurchasesPackage } from 'react-native-purchases';
import { Platform, Linking } from 'react-native';

// Tüm IAP ürünlerimiz (altın consumable'ları + Reklamları Kaldır non-consumable)
// tek seferlik NON_SUBSCRIPTION ürünlerdir. SDK'da getProducts/purchaseProduct
// varsayılanı SUBSCRIPTION olduğundan kategori açıkça verilmelidir.
const NON_SUBSCRIPTION = 'NON_SUBSCRIPTION' as PRODUCT_CATEGORY;
const INAPP = 'inapp';

// RevenueCat panelinden alınan iOS Public API Key: EXPO_PUBLIC_REVENUECAT_IOS_KEY
// (yerel .env veya EAS ortam değişkeni olarak verilir; build sırasında inline edilir).
const REVENUECAT_IOS_API_KEY = (process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || '').trim();

const isWeb = Platform.OS === 'web';
const isIos = Platform.OS === 'ios';

// Tek seferlik "Reklamları Kaldır" ürünü. RevenueCat'te bu ürün bir entitlement'a
// bağlı olmasa da geri yükleme non-consumable ürün ID'sinden doğrulanabilir.
export const REMOVE_ADS_PRODUCT_ID = 'com.colorsortpro.noads';

let configured = false;

// react-native-purchases web'de yok; sadece native platformlarda ve
// çalışma anında yüklenir, böylece web bundle'ı native modüle dokunmaz.
let cachedPurchases: any | null | undefined;

async function loadPurchases(): Promise<any | null> {
  if (isWeb) return null;
  if (cachedPurchases !== undefined) return cachedPurchases;
  try {
    const mod = await import('react-native-purchases');
    cachedPurchases = mod?.default ?? mod ?? null;
  } catch (e) {
    console.warn('RevenueCat yüklenemedi (web/Expo Go olabilir):', e);
    cachedPurchases = null;
  }
  return cachedPurchases;
}

/** Mock/simüle satın alma yalnızca geliştirme + web (veya açık test bayrağı) ile sınırlı. */
export function canUseMockStore(): boolean {
  const dev = typeof __DEV__ !== 'undefined' && __DEV__;
  const testFlag = process.env.EXPO_PUBLIC_ALLOW_MOCK_IAP === '1';
  return (dev && Platform.OS === 'web') || (dev && testFlag);
}

export const initSubscriptions = async (): Promise<void> => {
  if (!isIos || configured) return;
  if (!REVENUECAT_IOS_API_KEY || REVENUECAT_IOS_API_KEY.includes('BURAYA')) return;
  const Purchases = await loadPurchases();
  if (!Purchases?.configure) return;
  try {
    await Purchases.configure({ apiKey: REVENUECAT_IOS_API_KEY });
    configured = true;
  } catch (e) {
    console.warn('RevenueCat başlatılamadı:', e);
  }
};

/** Satın alma/geri yükleme çağrılarından önce RevenueCat'in configure edildiğinden emin olur. */
async function ensureConfigured(): Promise<any | null> {
  if (!isIos) return null;
  if (!configured) await initSubscriptions();
  return configured ? loadPurchases() : null;
}

/** Reklamları Kaldır hakkı: RevenueCat'te 'premium' entitlement'ı veya ürün ID'si ile doğrulanır. */
function hasRemoveAdsEntitlement(customerInfo: any): boolean {
  if (typeof customerInfo?.entitlements?.active?.['premium'] !== 'undefined') return true;
  const ids: unknown = customerInfo?.allPurchasedProductIdentifiers;
  if (Array.isArray(ids) && ids.includes(REMOVE_ADS_PRODUCT_ID)) return true;
  const nonSubs: unknown = customerInfo?.nonSubscriptionTransactions;
  if (
    Array.isArray(nonSubs) &&
    nonSubs.some((tx: any) => tx?.productIdentifier === REMOVE_ADS_PRODUCT_ID)
  ) {
    return true;
  }
  return false;
}

export const getSubscriptionPackages = async (): Promise<PurchasesPackage[]> => {
  if (isWeb) return [];
  const Purchases = await ensureConfigured();
  if (!Purchases) return [];
  try {
    const offerings = await Purchases.getOfferings();
    if (offerings?.current && offerings.current.availablePackages.length > 0) {
      return offerings.current.availablePackages;
    }
    return [];
  } catch (e) {
    console.warn('Abonelik paketleri yüklenemedi:', e);
    return [];
  }
};

export type ProductPriceMap = Record<string, string>;

/**
 * Ürünlerin yerelleştirilmiş fiyat metnini (StoreKit/RevenueCat `priceString`)
 * döndürür: { [productId]: '₺79,99' }. Mağaza ekranı bu değeri sabit
 * fallback etiketlerin önünde kullanır; hata/çevrimdışı durumda {} döner.
 */
export const getProductPrices = async (productIds: string[]): Promise<ProductPriceMap> => {
  if (isWeb || productIds.length === 0) return {};
  const Purchases = await ensureConfigured();
  if (!Purchases) return {};
  const prices: ProductPriceMap = {};
  try {
    if (typeof Purchases.getProducts === 'function') {
      // Kategori açıkça NON_SUBSCRIPTION: varsayılan SUBSCRIPTION ile consumable /
      // non-consumable ürünler bulunamaz ve fiyatlar boş döner.
      const products = await Purchases.getProducts(productIds, NON_SUBSCRIPTION);
      for (const product of products || []) {
        const id = product?.identifier ?? product?.productIdentifier;
        const price = product?.priceString;
        // Yalnızca açıkça istediğimiz ürün ID'lerini kabul et (yanlış/başka
        // offering ürününün fiyatı UI'a sızmasın).
        if (id && price && productIds.includes(id)) prices[id] = price;
      }
    }
  } catch (e) {
    console.warn('Ürün fiyatları alınamadı:', e);
  }
  // Offerings fallback'i bilinçli olarak kaldırıldı: offering paketleri farklı
  // ürün ID'si/mağaza fiyatı içerebilir ve UI'da yanlış (ör. USD) etiket gösterir.
  // Fiyat gelmezse ShopSheet paketin kendi TR etiketine düşer.
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log('[store] getProductPrices', JSON.stringify(prices));
  }
  return prices;
};

export type PurchaseResult = 'success' | 'cancelled' | 'unavailable' | 'pending' | 'error';

/**
 * Tek seferlik ürün (noads, gold250, gold600, gold1000) satın alımı.
 * ensureConfigured() sonrası RevenueCat üzerinden gerçek StoreKit satın alması yapar.
 * Satın alma tamamlanıp entitlement henüz customerInfo'ya yansımadıysa 'pending' döner.
 */
export const purchaseProduct = async (
  productId: string,
  verify?: (customerInfo: any) => boolean
): Promise<PurchaseResult> => {
  if (isWeb) return 'unavailable';
  const Purchases = await ensureConfigured();
  if (!Purchases) return 'unavailable';
  try {
    let result: any;
    // Aynı StoreKit ürününü NON_SUBSCRIPTION kategorisinde alıp doğrudan satın al:
    // kullanıcının ödeme sayfasında gördüğü ürün/fiyat ile UI'daki ürün birebir aynı olur.
    const products =
      typeof Purchases.getProducts === 'function'
        ? await Purchases.getProducts([productId], NON_SUBSCRIPTION)
        : [];
    const product = (products || []).find(
      (p: any) => (p?.identifier ?? p?.productIdentifier) === productId
    );
    if (product && typeof Purchases.purchaseStoreProduct === 'function') {
      result = await Purchases.purchaseStoreProduct(product);
    } else if (typeof Purchases.purchaseProduct === 'function') {
      result = await Purchases.purchaseProduct(productId, null, INAPP);
    } else {
      return 'unavailable';
    }
    const customerInfo = result?.customerInfo;
    if (verify && !verify(customerInfo)) {
      console.warn(`Satın alma doğrulanamadı (${productId}): hak henüz customerInfo'da yok (gecikme olabilir).`);
      return 'pending';
    }
    return 'success';
  } catch (e: any) {
    if (e?.userCancelled) return 'cancelled';
    console.warn(`Satın alma hatası (${productId}):`, e);
    return 'error';
  }
};

/** Reklamları Kaldır satın alımı: başarı yalnızca hasRemoveAdsEntitlement() doğrulamasıyla kabul edilir. */
export const purchaseRemoveAds = (): Promise<PurchaseResult> =>
  purchaseProduct(REMOVE_ADS_PRODUCT_ID, hasRemoveAdsEntitlement);

export const purchasePackage = async (pkg: PurchasesPackage): Promise<boolean> => {
  if (isWeb) return false;
  const Purchases = await ensureConfigured();
  if (!Purchases) return false;
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    return hasRemoveAdsEntitlement(customerInfo);
  } catch (e: any) {
    if (!e?.userCancelled) {
      console.warn('Satın alma hatası:', e);
    }
    return false;
  }
};

export type RestoreResult = 'success' | 'none' | 'error';

/**
 * Satın alımları geri yükler. Ağ/API/konfigürasyon hatası 'error' döner; asla
 * "geri yüklenecek satın alma bulunamadı" ('none') ile karıştırılmaz.
 */
export const restorePurchases = async (): Promise<RestoreResult> => {
  if (isWeb) return 'none';
  const Purchases = await ensureConfigured();
  if (!Purchases) return 'error';
  try {
    const customerInfo = await Purchases.restorePurchases();
    return hasRemoveAdsEntitlement(customerInfo) ? 'success' : 'none';
  } catch (e) {
    console.warn('Geri yükleme hatası:', e);
    return 'error';
  }
};

export const openManageSubscriptions = async () => {
  try {
    await Linking.openURL('https://apps.apple.com/account/subscriptions');
  } catch (e) {
    console.warn('Abonelik yönetim sayfası açılamadı:', e);
  }
};

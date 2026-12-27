import type { PurchasesPackage } from 'react-native-purchases';
import { Platform, Linking } from 'react-native';

// RevenueCat panelinden alacağın iOS Public API Key'i buraya yazacaksın
const REVENUECAT_IOS_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || 'appl_BURAYA_REVENUECAT_IOS_KEY_GELECEK';

const isWeb = Platform.OS === 'web';
const isIos = Platform.OS === 'ios';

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

export const STORE_UNAVAILABLE_MESSAGE =
  'Mağaza şu an kullanılamıyor. Lütfen daha sonra tekrar deneyin.';

export const initSubscriptions = async (): Promise<void> => {
  if (!isIos) return;
  if (!REVENUECAT_IOS_API_KEY || REVENUECAT_IOS_API_KEY.includes('BURAYA')) return;
  const Purchases = await loadPurchases();
  if (!Purchases?.configure) return;
  try {
    await Purchases.configure({ apiKey: REVENUECAT_IOS_API_KEY });
  } catch (e) {
    console.warn('RevenueCat başlatılamadı:', e);
  }
};

export const getSubscriptionPackages = async (): Promise<PurchasesPackage[]> => {
  if (isWeb) return [];
  const Purchases = await loadPurchases();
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

export const purchasePackage = async (pkg: PurchasesPackage): Promise<boolean> => {
  if (isWeb) return false;
  const Purchases = await loadPurchases();
  if (!Purchases) return false;
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    return typeof customerInfo?.entitlements?.active?.['premium'] !== 'undefined';
  } catch (e: any) {
    if (!e?.userCancelled) {
      console.warn('Satın alma hatası:', e);
    }
    return false;
  }
};

export const restorePurchases = async (): Promise<boolean> => {
  if (isWeb) return false;
  const Purchases = await loadPurchases();
  if (!Purchases) return false;
  try {
    const customerInfo = await Purchases.restorePurchases();
    return typeof customerInfo?.entitlements?.active?.['premium'] !== 'undefined';
  } catch (e) {
    console.warn('Geri yükleme hatası:', e);
    return false;
  }
};

export const openManageSubscriptions = async () => {
  try {
    await Linking.openURL('https://apps.apple.com/account/subscriptions');
  } catch (e) {
    console.warn('Abonelik yönetim sayfası açılamadı:', e);
  }
};

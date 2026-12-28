// Yerel ölçüm servisi: olaylar AsyncStorage'da ayrı bir anahtarda tutulur.
// Sunucu/SDK yoktur, hiçbir veri dışarı gönderilmez; gizlilik metni ve App Store
// veri beyanı etkilenmez. "Verilerimi Sil" AsyncStorage.clear() ile bu kaydı da siler.

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ANALYTICS_KEY,
  applyAppOpen,
  applyEvent,
  emptyMetrics,
  normalizeMetrics,
  type AnalyticsEventName,
  type AnalyticsMetrics,
  type AnalyticsParams,
} from './analyticsCore';

let cache: AnalyticsMetrics | null = null;
let loading: Promise<AnalyticsMetrics> | null = null;
let writeChain: Promise<void> = Promise.resolve();

async function load(): Promise<AnalyticsMetrics> {
  if (cache) return cache;
  if (!loading) {
    loading = (async () => {
      try {
        const raw = await AsyncStorage.getItem(ANALYTICS_KEY);
        cache = raw ? normalizeMetrics(JSON.parse(raw)) : emptyMetrics();
      } catch {
        cache = emptyMetrics();
      }
      return cache;
    })();
  }
  return loading;
}

// Güncellemeler sıraya girer; await sonrası güncel cache okunur ki eşzamanlı
// olaylar birbirini ezmesin.
function mutate(fn: (m: AnalyticsMetrics) => AnalyticsMetrics): Promise<void> {
  void load().catch(() => undefined);
  const run = writeChain.then(async () => {
    await load().catch(() => undefined);
    try {
      const cur = cache ?? emptyMetrics();
      cache = fn(cur);
      await AsyncStorage.setItem(ANALYTICS_KEY, JSON.stringify(cache));
    } catch (e) {
      console.warn('[analytics] yerel ölçüm kaydı yazılamadı:', e);
    }
  });
  writeChain = run.catch(() => undefined);
  return run;
}

/** Uygulama her açılışta bir kez çağırır: first_open / app_open / d1_return üretir. */
export function recordAppOpen(now: number = Date.now()): Promise<void> {
  return mutate((m) => applyAppOpen(m, now).metrics);
}

/** Yerel ölçüm olayı kaydeder (fire-and-forget). */
export function trackEvent(
  name: AnalyticsEventName,
  params?: AnalyticsParams,
  now: number = Date.now()
): void {
  void mutate((m) => applyEvent(m, name, now, params));
}

/** Test/hata ayıklama için anlık kopya. */
export async function getAnalyticsSnapshot(): Promise<AnalyticsMetrics> {
  return load();
}

/** Bekleyen disk yazmalarının bitmesini bekler. */
export async function flushAnalytics(): Promise<void> {
  await writeChain;
}

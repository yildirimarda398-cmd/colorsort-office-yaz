// Yerel ölçüm olayları — saf mantık (platform/disk bağımlılığı yok).
// Veriler yalnızca cihazda tutulur; ağ isteği yoktur, kişisel veri toplanmaz.
// Olaylar:
//   first_open     : uygulamanın ilk açılışı
//   app_open       : sonraki açılışlar
//   d1_return      : ilk açılıştan sonraki yerel gün içinde tekrar açılış (bir kez)
//   level_complete : normal/zor bölüm bitirme (level, moves, durationMs, firstClear, hardMode)
//   daily_complete : günün bulmacası çözümü (dateKey, moves, durationMs, firstSolve)
//   share_result   : sonuç paylaşımı (mode, moves, durationMs, via)

import { daysBetweenKeys, localDateKey } from './date';

export const ANALYTICS_KEY = '@renk_siralama_metrics_v1';
export const MAX_STORED_EVENTS = 300;
export const MAX_OPEN_DATES = 60;

export type AnalyticsEventName =
  | 'first_open'
  | 'app_open'
  | 'd1_return'
  | 'level_complete'
  | 'daily_complete'
  | 'share_result';

export type AnalyticsParams = Record<string, string | number | boolean>;

export interface AnalyticsEvent {
  name: AnalyticsEventName;
  /** Epoch ms. */
  at: number;
  /** Olayın gerçekleştiği yerel gün (YYYY-MM-DD). */
  dateKey: string;
  params?: AnalyticsParams;
}

export interface AnalyticsMetrics {
  version: 1;
  /** İlk açılışın yerel günü (YYYY-MM-DD); boşsa henüz açılmamış. */
  firstOpenDate: string;
  /** Son açılışın yerel günü (YYYY-MM-DD). */
  lastOpenDate: string;
  /** Açılış yapılan yerel günler (tekil, en fazla son 60 gün). */
  openDates: string[];
  /** d1_return olayı kaydedildi mi? */
  d1ReturnRecorded: boolean;
  /** En fazla son MAX_STORED_EVENTS olay tutulur. */
  events: AnalyticsEvent[];
}

export function emptyMetrics(): AnalyticsMetrics {
  return {
    version: 1,
    firstOpenDate: '',
    lastOpenDate: '',
    openDates: [],
    d1ReturnRecorded: false,
    events: [],
  };
}

function sanitizeParams(raw: unknown): AnalyticsParams | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: AnalyticsParams = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      if (typeof v === 'number' && !Number.isFinite(v)) continue;
      out[k] = typeof v === 'string' ? v.slice(0, 120) : v;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Bozuk/eksik kayıtlı veriyi güvenle temizler. */
export function normalizeMetrics(raw: unknown): AnalyticsMetrics {
  const empty = emptyMetrics();
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as Record<string, unknown>;
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const str = (v: unknown) => (typeof v === 'string' && dateRe.test(v) ? v : '');
  const names: AnalyticsEventName[] = [
    'first_open',
    'app_open',
    'd1_return',
    'level_complete',
    'daily_complete',
    'share_result',
  ];
  const events: AnalyticsEvent[] = Array.isArray(r.events)
    ? (r.events as unknown[])
        .map((e) => {
          if (!e || typeof e !== 'object') return null;
          const ev = e as Record<string, unknown>;
          if (typeof ev.name !== 'string' || !names.includes(ev.name as AnalyticsEventName)) return null;
          if (typeof ev.at !== 'number' || !Number.isFinite(ev.at) || ev.at <= 0) return null;
          const dateKey =
            typeof ev.dateKey === 'string' && dateRe.test(ev.dateKey)
              ? ev.dateKey
              : localDateKey(new Date(ev.at));
          const params = sanitizeParams(ev.params);
          const out: AnalyticsEvent = { name: ev.name as AnalyticsEventName, at: ev.at, dateKey };
          if (params) out.params = params;
          return out;
        })
        .filter((e): e is AnalyticsEvent => e !== null)
        .slice(-MAX_STORED_EVENTS)
    : [];
  const openDates = Array.isArray(r.openDates)
    ? Array.from(new Set(r.openDates.filter((d): d is string => typeof d === 'string' && dateRe.test(d))))
        .sort()
        .slice(-MAX_OPEN_DATES)
    : [];
  return {
    version: 1,
    firstOpenDate: str(r.firstOpenDate),
    lastOpenDate: str(r.lastOpenDate),
    openDates,
    d1ReturnRecorded: r.d1ReturnRecorded === true,
    events,
  };
}

function pushEvent(m: AnalyticsMetrics, ev: AnalyticsEvent): AnalyticsMetrics {
  const events = [...m.events, ev];
  if (events.length > MAX_STORED_EVENTS) events.splice(0, events.length - MAX_STORED_EVENTS);
  return { ...m, events };
}

/** Tek bir ölçüm olayını kaydeder (açılış bilgilerini değiştirmez). */
export function applyEvent(
  m: AnalyticsMetrics,
  name: AnalyticsEventName,
  now: number,
  params?: AnalyticsParams
): AnalyticsMetrics {
  const clean = sanitizeParams(params);
  const ev: AnalyticsEvent = { name, at: now, dateKey: localDateKey(new Date(now)) };
  if (clean) ev.params = clean;
  return pushEvent(m, ev);
}

export interface AppOpenResult {
  metrics: AnalyticsMetrics;
  /** Bu açılışta üretilen olay adları (ilk açılış / açılış / D1 dönüş). */
  emitted: AnalyticsEventName[];
}

/**
 * Uygulama açılışını işler:
 *   - İlk açılışta `first_open`, sonrakilerde `app_open`.
 *   - İlk açılıştan hemen sonraki yerel günde yapılan ilk açılışta bir kez `d1_return`.
 */
export function applyAppOpen(m: AnalyticsMetrics, now: number): AppOpenResult {
  const dateKey = localDateKey(new Date(now));
  const isFirstOpen = !m.firstOpenDate;
  let next: AnalyticsMetrics = {
    ...m,
    firstOpenDate: isFirstOpen ? dateKey : m.firstOpenDate,
    lastOpenDate: dateKey,
    openDates: m.openDates.includes(dateKey)
      ? m.openDates
      : [...m.openDates, dateKey].sort().slice(-MAX_OPEN_DATES),
  };
  const emitted: AnalyticsEventName[] = [];
  next = applyEvent(next, isFirstOpen ? 'first_open' : 'app_open', now);
  emitted.push(isFirstOpen ? 'first_open' : 'app_open');

  if (!next.d1ReturnRecorded && !isFirstOpen) {
    const diff = daysBetweenKeys(next.firstOpenDate, dateKey);
    if (diff === 1) {
      next = applyEvent(next, 'd1_return', now, { firstOpenDate: next.firstOpenDate });
      next = { ...next, d1ReturnRecorded: true };
      emitted.push('d1_return');
    }
  }
  return { metrics: next, emitted };
}

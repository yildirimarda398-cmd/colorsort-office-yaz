// Günlük Seri (Wordle tarzı) — saf durum mantığı.
// - Kısa/günlük görev (günlük bulmaca, günlük zor bölüm veya günün tüm görevleri)
//   günde bir kez tamamlandığında seri artar; aynı gün ikinci tamamlama sayılmaz.
// - En iyi seri kalıcıdır (kırılsa bile korunur).
// - Koruma kalkanı: kaçırılan günleri otomatik kurtarır (her 7 günde +1, en fazla 2).
// - Kırılma riski: son tamamlama dünse ve bugün henüz tamamlanmadıysa oluşur.

import { daysBetweenKeys, localDateKey, parseDateKey } from './date';

export const MAX_STREAK_SHIELDS = 2;
export const INITIAL_STREAK_SHIELDS = 1;
export const SHIELD_EARN_EVERY = 7;

export interface DailyStreakState {
  current: number;
  best: number;
  /** Son tamamlanan günün yerel tarih anahtarı (YYYY-MM-DD); boşsa hiç yok. */
  lastCompletedDate: string;
  shields: number;
}

export function defaultDailyStreak(): DailyStreakState {
  return {
    current: 0,
    best: 0,
    lastCompletedDate: '',
    shields: INITIAL_STREAK_SHIELDS,
  };
}

function safeInt(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
}

/** Kayıttan gelen (eksik/bozuk olabilir) alanları güvenli duruma çevirir. */
export function normalizeDailyStreak(
  raw: Partial<Record<keyof DailyStreakState, unknown>> | null | undefined
): DailyStreakState {
  const d = defaultDailyStreak();
  const r = raw && typeof raw === 'object' ? raw : {};
  const shields =
    r.shields === undefined || r.shields === null
      ? d.shields
      : Math.min(MAX_STREAK_SHIELDS, safeInt(r.shields, d.shields));
  const last =
    typeof r.lastCompletedDate === 'string' && parseDateKey(r.lastCompletedDate)
      ? r.lastCompletedDate
      : '';
  const current = safeInt(r.current, 0);
  const best = Math.max(current, safeInt(r.best, 0));
  return { current, best, lastCompletedDate: last, shields };
}

/** YYYY-MM-DD anahtarına gün ekler (yerel takvim günü). */
function addDaysKey(key: string, delta: number): string {
  const d = parseDateKey(key);
  if (!d) return key;
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
  return localDateKey(next);
}

function yesterdayKey(todayKey: string): string {
  return addDaysKey(todayKey, -1);
}

export type DailyStreakStatus = 'idle' | 'completed' | 'at_risk' | 'protected' | 'broken';

export interface DailyStreakView {
  current: number;
  best: number;
  shields: number;
  status: DailyStreakStatus;
  completedToday: boolean;
  /** Kaçırılan gün sayısı (bugün henüz bitmediği için dünkü gecikme sayılmaz). */
  missedDays: number;
  /** Bugün tamamlanmazsa kalkan olmadan seri sıfırlanır mı? */
  willBreakIfMissed: boolean;
  /** Seriyi bugün tamamlamak hâlâ yeterli mi (kalkan/risk durumu)? */
  canStillSaveToday: boolean;
}

/**
 * Durumu bugüne göre değerlendirir (yan etki yok).
 * `at_risk`: dün tamamlandı, bugün henüz tamamlanmadı → bugün biterse kalkan yoksa kırılır.
 * `protected`: 1+ gün kaçırıldı ama mevcut kalkanlar kaçırılan günleri kapatabiliyor.
 * `broken`: kaçırılan günler kalkanlarla kapatılamıyor → seri sıfır.
 */
export function describeDailyStreak(state: DailyStreakState, todayKey: string = localDateKey()): DailyStreakView {
  const s = normalizeDailyStreak(state);
  const base: DailyStreakView = {
    current: s.current,
    best: s.best,
    shields: s.shields,
    status: 'idle',
    completedToday: false,
    missedDays: 0,
    willBreakIfMissed: false,
    canStillSaveToday: false,
  };
  if (!s.lastCompletedDate) {
    return { ...base, status: s.current > 0 ? 'broken' : 'idle' };
  }
  const diff = daysBetweenKeys(s.lastCompletedDate, todayKey);
  if (diff === null) return base;
  if (diff <= 0) {
    // Aynı gün (veya saat geri alınmış): bugün tamamlanmış say.
    if (diff === 0) {
      return { ...base, status: 'completed', completedToday: true, canStillSaveToday: true };
    }
    return { ...base, status: s.current > 0 ? 'at_risk' : 'idle', canStillSaveToday: s.current > 0 };
  }
  if (diff === 1) {
    if (s.current <= 0) return { ...base, status: 'idle', willBreakIfMissed: false };
    return {
      ...base,
      status: 'at_risk',
      willBreakIfMissed: s.shields <= 0,
      canStillSaveToday: true,
    };
  }
  const missedDays = diff - 1;
  if (s.current <= 0) {
    return { ...base, status: 'broken', missedDays };
  }
  if (s.shields >= missedDays) {
    return { ...base, status: 'protected', missedDays, canStillSaveToday: true };
  }
  return { ...base, status: 'broken', missedDays };
}

export interface ReconcileResult {
  state: DailyStreakState;
  status: DailyStreakStatus;
  changed: boolean;
  /** Bu uzlaştırmada kullanılan kalkan sayısı. */
  usedShields: number;
  missedDays: number;
}

/**
 * Gün dönümünde durumu gerçeğe uyarlar:
 * - Dün tamamlandıysa dokunmaz (bugün için risk devam eder).
 * - Gün(ler) kaçırıldıysa kalkanları kullanarak seriyi köprüler; yetmezse seriyi sıfırlar.
 *   En iyi seri her zaman korunur.
 */
export function reconcileDailyStreak(state: DailyStreakState, todayKey: string = localDateKey()): ReconcileResult {
  const s = normalizeDailyStreak(state);
  const view = describeDailyStreak(s, todayKey);
  if (view.status === 'protected' && view.missedDays > 0) {
    const used = Math.min(s.shields, view.missedDays);
    const next: DailyStreakState = {
      ...s,
      shields: s.shields - used,
      // Köprü: dün tamamlanmış gibi işaretlenir; bugün tamamlanırsa seri sürer.
      lastCompletedDate: yesterdayKey(todayKey),
    };
    return {
      state: next,
      status: 'at_risk',
      changed:
        next.shields !== s.shields || next.lastCompletedDate !== s.lastCompletedDate,
      usedShields: used,
      missedDays: view.missedDays,
    };
  }
  if (view.status === 'broken' && s.current > 0) {
    const next: DailyStreakState = { ...s, current: 0 };
    return {
      state: next,
      status: 'broken',
      changed: next.current !== s.current,
      usedShields: 0,
      missedDays: view.missedDays,
    };
  }
  return {
    state: s,
    status: view.status,
    changed: false,
    usedShields: 0,
    missedDays: view.missedDays,
  };
}

/**
 * Günlük hedef tamamlandı (idempotent: aynı gün ikinci kez çağrılırsa değişmez).
 * Önce kaçırılan günler için kalkan/uzlaştırma uygulanır; seri artar, en iyi güncellenir.
 * Her 7 günde bir (kalkan sınırına kadar) +1 koruma kalkanı kazanılır.
 */
export function completeDailyGoal(
  state: DailyStreakState,
  todayKey: string = localDateKey()
): DailyStreakState {
  const reconciled = reconcileDailyStreak(state, todayKey).state;
  if (reconciled.lastCompletedDate === todayKey) return normalizeDailyStreak(reconciled);

  let current: number;
  if (reconciled.current > 0 && reconciled.lastCompletedDate) {
    const diff = daysBetweenKeys(reconciled.lastCompletedDate, todayKey);
    current = diff === 1 ? reconciled.current + 1 : 1;
  } else {
    current = 1;
  }
  const best = Math.max(reconciled.best, current);
  let shields = reconciled.shields;
  if (current > 0 && current % SHIELD_EARN_EVERY === 0 && shields < MAX_STREAK_SHIELDS) {
    shields += 1;
  }
  return {
    current,
    best,
    lastCompletedDate: todayKey,
    shields,
  };
}

/** UI'daki kısa etiket için gün sayısı (TR/EN ayrımı çağıran tarafta yapılır). */
export function streakDayCount(state: DailyStreakState): number {
  return normalizeDailyStreak(state).current;
}

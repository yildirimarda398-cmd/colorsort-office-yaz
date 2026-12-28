// Günlük hatırlatma zamanlama kararları — saf fonksiyonlar, platform bağımlılığı yok.
// Kural: hatırlatma açıksa ve o günün bulmacası çözülmüşse o gün için bildirim
// zamanlanmaz; sıradaki hatırlatma ertesi günün sabit saatine (varsayılan 19:00) kurulur.

import { localDateKey } from './date';

export const REMINDER_HOUR = 19;
export const REMINDER_MINUTE = 0;

/**
 * Yerel bildirim (expo-notifications) yalnızca iOS ve Android'de desteklenir.
 * Web'de zamanlanmış yerel bildirim yoktur; bu yüzden hatırlatma anahtarı yalnızca
 * web'de gizlenir. Dev/Expo Go dahil iOS ve Android'de her zaman görünür.
 */
export function isLocalNotificationSupported(platform: string | undefined | null): boolean {
  return platform === 'ios' || platform === 'android';
}

/** Şu andan sonraki ilk `hour:minute` (yerel saat) anını döndürür. */
export function nextReminderAt(
  now: Date = new Date(),
  hour: number = REMINDER_HOUR,
  minute: number = REMINDER_MINUTE
): Date {
  const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  if (candidate.getTime() <= now.getTime()) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour, minute, 0, 0);
  }
  return candidate;
}

export interface ReminderSyncInput {
  /** Kullanıcı hatırlatmayı açtı mı? */
  enabled: boolean;
  /** Günün bulmacasının çözüldüğü yerel gün (YYYY-MM-DD); boşsa hiç çözülmemiş. */
  dailySolvedDate: string;
  now?: Date;
  hour?: number;
  minute?: number;
}

export interface ReminderPlan {
  /** Zamanlanacak bildirim anı; null ise bildirim zamanlanmaz (mevcutlar iptal edilir). */
  at: Date | null;
}

/**
 * Hatırlatma planı:
 *   - kapalı → null
 *   - bugün çözüldü → ertesi gün 19:00 (bugün için gereksiz tetiklenmez)
 *   - bugün çözülmedi → sıradaki 19:00 (bugün 19:00 henüz geçmediyse bugün, geçtiyse yarın)
 */
export function planDailyReminder(input: ReminderSyncInput): ReminderPlan {
  if (!input.enabled) return { at: null };
  const now = input.now ?? new Date();
  const hour = input.hour ?? REMINDER_HOUR;
  const minute = input.minute ?? REMINDER_MINUTE;
  const today = localDateKey(now);
  if (input.dailySolvedDate === today) {
    return {
      at: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour, minute, 0, 0),
    };
  }
  return { at: nextReminderAt(now, hour, minute) };
}

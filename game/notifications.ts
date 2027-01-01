// Günlük hatırlatma bildirimleri (expo-notifications).
// Yalnızca yerel (local) bildirim zamanlanır; push sunucusu / uzak servis yoktur.
// Web'de tüm fonksiyonlar güvenli biçimde no-op döner.

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { t, type Lang } from './i18n';
import { planDailyReminder, isLocalNotificationSupported } from './reminderSchedule';
import {
  ONE_SHOT_IDS,
  oneshotSignature,
  planOneShotNotifications,
} from './oneshotNotifications';
import type { DailyStreakState } from './dailyStreak';

export const DAILY_REMINDER_CHANNEL_ID = 'daily-reminder';
/** Günlük hatırlatmanın sabit bildirim kimliği (tek seferlik bildirimlerden bağımsız iptal). */
export const DAILY_REMINDER_ID = 'csp-daily-reminder';
const ONESHOT_STORE_KEY = '@renk_siralama_oneshot_notifications_v1';
const ONESHOT_ID_LIST = new Set(Object.values(ONE_SHOT_IDS));

/** Yalnızca günlük hatırlatma zamanlamalarını iptal eder; tek seferlik bildirimlere dokunmaz. */
async function cancelDailyReminderSchedules(): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    for (const req of all || []) {
      const id = req?.identifier;
      if (!id || ONESHOT_ID_LIST.has(id)) continue;
      try {
        await Notifications.cancelScheduledNotificationAsync(id);
      } catch {
        // tek bildirim zaten tetiklenmiş/iptal edilmiş olabilir
      }
    }
  } catch {
    try {
      await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_ID);
    } catch {
      // yoksay
    }
  }
}

let handlerInstalled = false;

function isAllowed(status: Notifications.NotificationPermissionsStatus): boolean {
  return Boolean(
    status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(DAILY_REMINDER_CHANNEL_ID, {
      name: 'Daily Reminder',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  } catch (e) {
    console.warn('[notifications] Android kanalı oluşturulamadı:', e);
  }
}

/** Uygulama açılışında bir kez çağrılır: ön planda bildirim gösterme + Android kanalı. */
export function initNotifications(): void {
  if (!isLocalNotificationSupported(Platform.OS)) return;
  if (!handlerInstalled) {
    handlerInstalled = true;
    // Uygulama ön plandayken hatırlatma başlık bildirimi göstermez (kullanıcı zaten oyunda).
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  }
  void ensureAndroidChannel();
}

/** Bildirim izni mevcut mu? (istem göstermez) */
export async function getNotificationPermission(): Promise<boolean> {
  if (!isLocalNotificationSupported(Platform.OS)) return false;
  try {
    return isAllowed(await Notifications.getPermissionsAsync());
  } catch (e) {
    console.warn('[notifications] izin durumu okunamadı:', e);
    return false;
  }
}

/** Bildirim izni ister; verildiyse true döner. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!isLocalNotificationSupported(Platform.OS)) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (isAllowed(current)) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return isAllowed(requested);
  } catch (e) {
    console.warn('[notifications] izin istenemedi:', e);
    return false;
  }
}

export interface SyncReminderParams {
  enabled: boolean;
  dailySolvedDate: string;
  lang: Lang;
  now?: Date;
}

/**
 * Hatırlatmayı plana göre yeniden kurar: önce tüm zamanlanmış bildirimler iptal edilir,
 * sonra plan varsa ve izin verilmişse tek bir bildirim zamanlanır.
 * - O günün bulmacası çözüldüyse bugün için bildirim kurulmaz (plan ertesi günü verir).
 * - Kapalıysa/izin yoksa yalnızca iptal yapılır.
 */
export async function syncDailyReminder(params: SyncReminderParams): Promise<void> {
  if (!isLocalNotificationSupported(Platform.OS)) return;
  try {
    // Eskiden cancelAll kullanılıyordu; artık yalnızca günlük hatırlatma zamanlamaları
    // iptal edilir, tek seferlik bildirimler (can hazır / seri riski) korunur.
    await cancelDailyReminderSchedules();
    const plan = planDailyReminder({
      enabled: params.enabled,
      dailySolvedDate: params.dailySolvedDate,
      now: params.now ?? new Date(),
    });
    if (!plan.at) return;
    if (!(await getNotificationPermission())) return;
    await ensureAndroidChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: DAILY_REMINDER_ID,
      content: {
        title: t(params.lang, 'dailyReminderTitle'),
        body: t(params.lang, 'dailyReminderBody'),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: plan.at,
        ...(Platform.OS === 'android' ? { channelId: DAILY_REMINDER_CHANNEL_ID } : {}),
      },
    });
  } catch (e) {
    console.warn('[notifications] hatırlatma güncellenemedi:', e);
  }
}

export interface SyncOneShotParams {
  /** Kullanıcının günlük hatırlatma ayarı: kapalıysa tek seferlik bildirim de kurulmaz. */
  enabled: boolean;
  lang: Lang;
  lives: number;
  maxLives: number;
  nextLifeMs: number;
  streak: DailyStreakState;
  now?: Date;
}

/**
 * Gerçek zamanlı tek seferlik bildirimleri (can yenilenme anı, günlük seri kırılma riski)
 * kullanıcı ayarına ve bildirim iznine saygı göstererek senkronize eder.
 * - Ayar kapalı / izin yok: planlanmış tek seferlik bildirimler iptal edilir.
 * - Plan imzası değişmediyse hiçbir şey yapılmaz (spam yok, tekrar tekrar zamanlama yok).
 * - Her tür için sabit kimlik kullanılır; aynı anda o türden en fazla bir bildirim bekler.
 */
export async function syncOneShotNotifications(params: SyncOneShotParams): Promise<void> {
  if (!isLocalNotificationSupported(Platform.OS)) return;
  try {
    const plans = planOneShotNotifications({
      remindersEnabled: params.enabled,
      lives: params.lives,
      maxLives: params.maxLives,
      nextLifeMs: params.nextLifeMs,
      streak: params.streak,
      now: params.now,
    });
    const signature = oneshotSignature(plans);

    let stored: { signature?: string; ids?: string[] } | null = null;
    try {
      const raw = await AsyncStorage.getItem(ONESHOT_STORE_KEY);
      stored = raw ? (JSON.parse(raw) as { signature?: string; ids?: string[] }) : null;
    } catch {
      stored = null;
    }
    if (stored && stored.signature === signature) return;

    // Önceki tek seferlik bildirimleri iptal et (yalnızca kendi kimliklerimiz).
    const prevIds = Array.isArray(stored?.ids) ? stored!.ids ?? [] : [];
    for (const id of new Set([...prevIds, ...Object.values(ONE_SHOT_IDS)])) {
      try {
        await Notifications.cancelScheduledNotificationAsync(id);
      } catch {
        // yoksay
      }
    }

    if (plans.length === 0) {
      await AsyncStorage.setItem(ONESHOT_STORE_KEY, JSON.stringify({ signature: '', ids: [] }));
      return;
    }
    if (!(await getNotificationPermission())) {
      // İzin yokken plan kaydedilmez: izin sonradan verilirse bir sonraki senkronda kurulur.
      await AsyncStorage.setItem(ONESHOT_STORE_KEY, JSON.stringify({ signature: '', ids: [] }));
      return;
    }
    await ensureAndroidChannel();
    const ids: string[] = [];
    for (const plan of plans) {
      try {
        const id = await Notifications.scheduleNotificationAsync({
          identifier: plan.identifier,
          content: {
            title: t(params.lang, plan.titleKey),
            body: t(params.lang, plan.bodyKey),
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: plan.at,
            ...(Platform.OS === 'android' ? { channelId: DAILY_REMINDER_CHANNEL_ID } : {}),
          },
        });
        ids.push(id || plan.identifier);
      } catch (e) {
        console.warn('[notifications] tek seferlik bildirim zamanlanamadı:', plan.kind, e);
      }
    }
    await AsyncStorage.setItem(ONESHOT_STORE_KEY, JSON.stringify({ signature, ids }));
  } catch (e) {
    console.warn('[notifications] tek seferlik bildirimler güncellenemedi:', e);
  }
}

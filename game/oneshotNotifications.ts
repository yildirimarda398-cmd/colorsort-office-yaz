// Gerçek zamanlı tek seferlik bildirim planlayıcıları — saf fonksiyonlar.
// Kurallar:
// - Kullanıcı ayarlarındaki günlük hatırlatma izni (remindersEnabled) kapalıysa HİÇ plan yok.
// - Spam yok: aynı anda en fazla bir "can hazır" ve bir "seri riski" bildirimi planlanır;
//   aynı anahtar tekrar tekrar zamanlanmaz (dedupe çağıran katmanda imza ile yapılır).
// - "life_ready": sonraki canın yenileneceği GERÇEK ana bir kereliğine zamanlanır.
// - "streak_risk": günlük seri kırılma riskindeyse ve koruma kalkanı yoksa, o gün
//   akşam (21:30) bir kerelik nazik hatırlatma planlanır; saat geçtiyse planlanmaz.

import { localDateKey } from './date';
import { describeDailyStreak, type DailyStreakState } from './dailyStreak';

export const STREAK_RISK_HOUR = 21;
export const STREAK_RISK_MINUTE = 30;
/** Şu andan en az bu kadar ileri bir an için bildirim planlanır. */
export const MIN_ONESHOT_LEAD_MS = 1000;

export type OneShotKind = 'life_ready' | 'streak_risk';

export const ONE_SHOT_IDS: Record<OneShotKind, string> = {
  life_ready: 'csp-oneshot-life-ready',
  streak_risk: 'csp-oneshot-streak-risk',
};

export interface OneShotPlan {
  kind: OneShotKind;
  /** Sabit bildirim kimliği: aynı türden tek bildirim tutulur. */
  identifier: string;
  at: Date;
  /** Dedupe anahtarı (imza parçası). */
  key: string;
  titleKey: string;
  bodyKey: string;
}

export interface OneShotPlanInput {
  /** Günlük hatırlatma ayarı (kullanıcı izni). false ise hiçbir plan üretilmez. */
  remindersEnabled: boolean;
  lives: number;
  maxLives: number;
  /** Sonraki canın yenilenmesine kalan süre (ms); 0/geçersizse plan yok. */
  nextLifeMs: number;
  /** Günlük seri durumu (en güncel). */
  streak: DailyStreakState;
  now?: Date;
}

function safeInt(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

export function planOneShotNotifications(input: OneShotPlanInput): OneShotPlan[] {
  if (input.remindersEnabled !== true) return [];
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const plans: OneShotPlan[] = [];

  const maxLives = Math.max(1, safeInt(input.maxLives, 5));
  const lives = Math.max(0, Math.min(maxLives, safeInt(input.lives, maxLives)));
  const nextLifeMs = safeInt(input.nextLifeMs, 0);

  // 1) Can yenilenme anı: gerçek zamanlı, tek seferlik.
  if (lives < maxLives && nextLifeMs >= MIN_ONESHOT_LEAD_MS) {
    // Hedef an 5 sn'ye yuvarlanır: sayaç her saniye tiklasa da imza sabit kalır
    // (gereksiz yeniden zamanlama/spam olmaz).
    const atMs = Math.round((nowMs + nextLifeMs) / 5000) * 5000;
    if (atMs - nowMs >= MIN_ONESHOT_LEAD_MS) {
      const willBeFull = lives + 1 >= maxLives;
      plans.push({
        kind: 'life_ready',
        identifier: ONE_SHOT_IDS.life_ready,
        at: new Date(atMs),
        key: `life_ready:${atMs}:${lives}`,
        titleKey: willBeFull ? 'notifyLivesFullTitle' : 'notifyLifeReadyTitle',
        bodyKey: willBeFull ? 'notifyLivesFullBody' : 'notifyLifeReadyBody',
      });
    }
  }

  // 2) Günlük seri kırılma riski: kalkan yoksa, bugün 21:30'da tek seferlik.
  const view = describeDailyStreak(input.streak, localDateKey(now));
  if (view.status === 'at_risk' && view.current > 0 && view.shields <= 0) {
    const at = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      STREAK_RISK_HOUR,
      STREAK_RISK_MINUTE,
      0,
      0
    );
    if (at.getTime() - nowMs >= MIN_ONESHOT_LEAD_MS) {
      plans.push({
        kind: 'streak_risk',
        identifier: ONE_SHOT_IDS.streak_risk,
        at,
        key: `streak_risk:${localDateKey(now)}:${view.current}`,
        titleKey: 'notifyStreakRiskTitle',
        bodyKey: 'notifyStreakRiskBody',
      });
    }
  }

  return plans;
}

/** Plan listesinden kararlı bir imza üretir (aynıysa yeniden zamanlama yapılmaz). */
export function oneshotSignature(plans: OneShotPlan[]): string {
  return plans
    .map((p) => `${p.identifier}@${p.key}`)
    .sort()
    .join('|');
}

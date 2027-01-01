import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONE_SHOT_IDS,
  STREAK_RISK_HOUR,
  STREAK_RISK_MINUTE,
  oneshotSignature,
  planOneShotNotifications,
} from '../game/oneshotNotifications';
import { completeDailyGoal, defaultDailyStreak } from '../game/dailyStreak';

function at(y: number, mo: number, d: number, h: number, mi = 0, s = 0) {
  return new Date(y, mo - 1, d, h, mi, s, 0);
}

test('Tek seferlik bildirimler: hatırlatma ayarı kapalıysa hiçbir plan üretilmez', () => {
  const now = at(2026, 12, 28, 10);
  const plans = planOneShotNotifications({
    remindersEnabled: false,
    lives: 0,
    maxLives: 5,
    nextLifeMs: 60000,
    streak: { current: 4, best: 4, lastCompletedDate: '2026-12-27', shields: 0 },
    now,
  });
  assert.deepEqual(plans, []);
});

test('Can hazır: sonraki canın gerçek zamanı için tek seferlik plan üretilir', () => {
  const now = at(2026, 12, 28, 10, 0, 0);
  const plans = planOneShotNotifications({
    remindersEnabled: true,
    lives: 2,
    maxLives: 5,
    nextLifeMs: 600000,
    streak: defaultDailyStreak(),
    now,
  });
  const life = plans.find((p) => p.kind === 'life_ready');
  assert.ok(life);
  assert.equal(life?.identifier, ONE_SHOT_IDS.life_ready);
  assert.equal(life?.at.getTime(), now.getTime() + 600000);
  assert.equal(life?.titleKey, 'notifyLifeReadyTitle');
  assert.equal(life?.bodyKey, 'notifyLifeReadyBody');

  // Son can doluyorsa başlık "canların doldu" olur.
  const fullPlans = planOneShotNotifications({
    remindersEnabled: true,
    lives: 4,
    maxLives: 5,
    nextLifeMs: 600000,
    streak: defaultDailyStreak(),
    now,
  });
  const full = fullPlans.find((p) => p.kind === 'life_ready');
  assert.equal(full?.titleKey, 'notifyLivesFullTitle');
  assert.equal(full?.bodyKey, 'notifyLivesFullBody');
});

test('Can hazır: sayaç tiklasa da imza sabit kalır (aynı bildirim tekrar zamanlanmaz)', () => {
  const base = at(2026, 12, 28, 10, 0, 0);
  const p1 = planOneShotNotifications({
    remindersEnabled: true,
    lives: 3,
    maxLives: 5,
    nextLifeMs: 600000,
    streak: defaultDailyStreak(),
    now: base,
  });
  const p2 = planOneShotNotifications({
    remindersEnabled: true,
    lives: 3,
    maxLives: 5,
    nextLifeMs: 595000,
    streak: defaultDailyStreak(),
    now: new Date(base.getTime() + 5000),
  });
  assert.equal(oneshotSignature(p1), oneshotSignature(p2));
  assert.equal(p1.find((p) => p.kind === 'life_ready')?.key, p2.find((p) => p.kind === 'life_ready')?.key);

  // Canlar doluysa veya süre yoksa plan yok.
  const fullLives = planOneShotNotifications({
    remindersEnabled: true,
    lives: 5,
    maxLives: 5,
    nextLifeMs: 600000,
    streak: defaultDailyStreak(),
    now: base,
  });
  assert.equal(fullLives.length, 0);
  const noTimer = planOneShotNotifications({
    remindersEnabled: true,
    lives: 3,
    maxLives: 5,
    nextLifeMs: 0,
    streak: defaultDailyStreak(),
    now: base,
  });
  assert.equal(noTimer.length, 0);
});

test('Seri riski: kalkan yoksa ve seri riskteyse o gün 21:30 için bir kez planlanır', () => {
  const doneYesterday = completeDailyGoal(defaultDailyStreak(), '2026-12-27');
  const risky = { ...doneYesterday, current: 4, best: 4, shields: 0 };

  const morning = at(2026, 12, 28, 10);
  const plans = planOneShotNotifications({
    remindersEnabled: true,
    lives: 5,
    maxLives: 5,
    nextLifeMs: 0,
    streak: risky,
    now: morning,
  });
  const risk = plans.find((p) => p.kind === 'streak_risk');
  assert.ok(risk);
  assert.equal(risk?.identifier, ONE_SHOT_IDS.streak_risk);
  assert.equal(risk?.at.getHours(), STREAK_RISK_HOUR);
  assert.equal(risk?.at.getMinutes(), STREAK_RISK_MINUTE);
  assert.equal(risk?.at.getDate(), 28);
  assert.equal(risk?.key, 'streak_risk:2026-12-28:4');

  // Saat 21:30'u geçtiyse gece geç hatırlatma yok (spam yok).
  const late = planOneShotNotifications({
    remindersEnabled: true,
    lives: 5,
    maxLives: 5,
    nextLifeMs: 0,
    streak: risky,
    now: at(2026, 12, 28, 22),
  });
  assert.equal(late.length, 0);

  // Koruma kalkanı varsa acil risk bildirimi planlanmaz.
  const withShield = planOneShotNotifications({
    remindersEnabled: true,
    lives: 5,
    maxLives: 5,
    nextLifeMs: 0,
    streak: { ...risky, shields: 1 },
    now: morning,
  });
  assert.equal(withShield.length, 0);

  // Bugün tamamlandıysa risk yok.
  const completedToday = planOneShotNotifications({
    remindersEnabled: true,
    lives: 5,
    maxLives: 5,
    nextLifeMs: 0,
    streak: completeDailyGoal(risky, '2026-12-28'),
    now: morning,
  });
  assert.equal(completedToday.length, 0);

  // Kırılmış seride (current 0) risk bildirimi yok.
  const broken = planOneShotNotifications({
    remindersEnabled: true,
    lives: 5,
    maxLives: 5,
    nextLifeMs: 0,
    streak: { current: 0, best: 4, lastCompletedDate: '2026-12-20', shields: 0 },
    now: morning,
  });
  assert.equal(broken.length, 0);
});

test('Aynı anda hem can hem seri riski planı olabilir; imza kararlıdır', () => {
  const now = at(2026, 12, 28, 10);
  const doneYesterday = completeDailyGoal(defaultDailyStreak(), '2026-12-27');
  const plans = planOneShotNotifications({
    remindersEnabled: true,
    lives: 0,
    maxLives: 5,
    nextLifeMs: 300000,
    streak: { ...doneYesterday, shields: 0 },
    now,
  });
  assert.equal(plans.length, 2);
  const sig1 = oneshotSignature(plans);
  const sig2 = oneshotSignature([...plans].reverse());
  assert.equal(sig1, sig2);
  assert.equal(oneshotSignature([]), '');
});

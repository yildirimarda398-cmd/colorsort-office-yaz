import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_STREAK_SHIELDS,
  MAX_STREAK_SHIELDS,
  completeDailyGoal,
  defaultDailyStreak,
  describeDailyStreak,
  normalizeDailyStreak,
  reconcileDailyStreak,
} from '../game/dailyStreak';
import { daysBetweenKeys } from '../game/date';

function addDays(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

const D1 = '2026-12-20';
const D2 = addDays(D1, 1);
const D3 = addDays(D1, 2);
const D4 = addDays(D1, 3);
const D5 = addDays(D1, 4);

test('Günlük Seri: varsayılan durum 1 koruma kalkanı ile başlar', () => {
  const s = defaultDailyStreak();
  assert.equal(s.current, 0);
  assert.equal(s.best, 0);
  assert.equal(s.lastCompletedDate, '');
  assert.equal(s.shields, INITIAL_STREAK_SHIELDS);
  assert.equal(INITIAL_STREAK_SHIELDS, 1);
});

test('Günlük Seri: ilk tamamlama seriyi başlatır, aynı gün ikinci kez sayılmaz', () => {
  let s = completeDailyGoal(defaultDailyStreak(), D1);
  assert.equal(s.current, 1);
  assert.equal(s.best, 1);
  assert.equal(s.lastCompletedDate, D1);
  const again = completeDailyGoal(s, D1);
  assert.deepEqual(again, s);
  s = completeDailyGoal(again, D2);
  assert.equal(s.current, 2);
  assert.equal(s.best, 2);
  assert.equal(s.lastCompletedDate, D2);
  s = completeDailyGoal(s, D3);
  assert.equal(s.current, 3);
  assert.equal(s.best, 3);
});

test('Günlük Seri: risk durumu ve kalkan varlığı net raporlanır', () => {
  const done = completeDailyGoal(defaultDailyStreak(), D1);
  const viewSafe = describeDailyStreak(done, D1);
  assert.equal(viewSafe.status, 'completed');
  assert.equal(viewSafe.completedToday, true);
  assert.equal(viewSafe.willBreakIfMissed, false);

  // Dün tamamlandı, bugün henüz yok: kalkan varsa kırılma riski yumuşatılır.
  const withShield = describeDailyStreak(done, D2);
  assert.equal(withShield.status, 'at_risk');
  assert.equal(withShield.willBreakIfMissed, false);
  assert.equal(withShield.canStillSaveToday, true);

  const noShield = describeDailyStreak({ ...done, shields: 0 }, D2);
  assert.equal(noShield.status, 'at_risk');
  assert.equal(noShield.willBreakIfMissed, true);
});

test('Günlük Seri: 1 gün kaçırılınca kalkan otomatik kurtarır, seri devam eder', () => {
  // D1 ve D2 tamamlandı; D3 kaçırıldı; D4'te açılış.
  let s = completeDailyGoal(defaultDailyStreak(), D1);
  s = completeDailyGoal(s, D2);
  assert.equal(s.current, 2);

  // D3: at_risk, kalkan var (henüz kullanılmadı).
  assert.equal(describeDailyStreak(s, D3).status, 'at_risk');
  assert.equal(describeDailyStreak(s, D3).shields, 1);

  // D4: 1 gün kaçırıldı → kalkan devreye girer, seri korunur.
  const reconciled = reconcileDailyStreak(s, D4);
  assert.equal(reconciled.changed, true);
  assert.equal(reconciled.usedShields, 1);
  assert.equal(reconciled.status, 'at_risk');
  assert.equal(reconciled.state.current, 2);
  assert.equal(reconciled.state.shields, 0);
  assert.equal(reconciled.state.lastCompletedDate, addDays(D4, -1));
  assert.equal(reconciled.state.best, 2);

  // Aynı gün (D4) görev tamamlanınca seri 3 olur.
  const after = completeDailyGoal(reconciled.state, D4);
  assert.equal(after.current, 3);
  assert.equal(after.best, 3);
  assert.equal(after.lastCompletedDate, D4);
});

test('Günlük Seri: kalkan yetmezse seri kırılır, en iyi seri korunur', () => {
  let s = completeDailyGoal(defaultDailyStreak(), D1);
  s = completeDailyGoal(s, D2); // current 2, shields 1
  // D5: D2'den sonra 2 gün kaçırıldı (D3, D4); 1 kalkan yetmez.
  const reconciled = reconcileDailyStreak(s, D5);
  assert.equal(reconciled.status, 'broken');
  assert.equal(reconciled.changed, true);
  assert.equal(reconciled.state.current, 0);
  assert.equal(reconciled.state.best, 2);
  assert.equal(reconciled.state.shields, 1);

  const view = describeDailyStreak(reconciled.state, D5);
  assert.equal(view.status, 'broken');
  assert.equal(view.best, 2);

  // Aynı gün yeniden tamamlarsa seri 1'den başlar, en iyi korunur.
  const restarted = completeDailyGoal(reconciled.state, D5);
  assert.equal(restarted.current, 1);
  assert.equal(restarted.best, 2);
});

test('Günlük Seri: 7 günlük seride +1 kalkan kazanılır ve üst sınır aşılmaz', () => {
  let s = defaultDailyStreak(); // shields 1
  for (let i = 0; i < 7; i++) {
    s = completeDailyGoal(s, addDays(D1, i));
    assert.equal(s.current, i + 1);
  }
  assert.equal(s.shields, 2);
  assert.equal(s.shields, MAX_STREAK_SHIELDS);
  // 14 gün dolduğunda da üst sınırı aşmaz.
  for (let i = 7; i < 14; i++) {
    s = completeDailyGoal(s, addDays(D1, i));
  }
  assert.equal(s.current, 14);
  assert.equal(s.best, 14);
  assert.equal(s.shields, MAX_STREAK_SHIELDS);
});

test('Günlük Seri: aynı gün ilerleme sayılmazsa normalize/uzlaştırma güvenli kalır', () => {
  // Tarih anahtarı gün farkı yardımcısıyla tutarlı.
  assert.equal(daysBetweenKeys(D1, D2), 1);

  const bad = normalizeDailyStreak({
    current: Number.NaN,
    best: -3,
    lastCompletedDate: 'gecersiz',
    shields: 99,
  });
  assert.equal(bad.current, 0);
  assert.equal(bad.best, 0);
  assert.equal(bad.lastCompletedDate, '');
  assert.equal(bad.shields, MAX_STREAK_SHIELDS);

  const idle = describeDailyStreak(defaultDailyStreak(), D1);
  assert.equal(idle.status, 'idle');
  assert.equal(idle.willBreakIfMissed, false);

  // Gelecekteki/geri alınmış saat seriyi cezalandırmaz.
  const done = completeDailyGoal(defaultDailyStreak(), D2);
  const rollback = reconcileDailyStreak(done, D1);
  assert.equal(rollback.changed, false);
  assert.equal(rollback.state.current, 1);

  // Açık risk durumunda bugün tamamlanınca seri sürer.
  const next = completeDailyGoal(done, D3);
  assert.equal(next.current, 2);
});

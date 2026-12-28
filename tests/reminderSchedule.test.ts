import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REMINDER_HOUR,
  REMINDER_MINUTE,
  isLocalNotificationSupported,
  nextReminderAt,
  planDailyReminder,
} from '../game/reminderSchedule';
import { localDateKey } from '../game/date';

function at(y: number, mo: number, d: number, h: number, mi = 0) {
  return new Date(y, mo - 1, d, h, mi, 0, 0);
}

test('varsayılan hatırlatma saati 19:00', () => {
  assert.equal(REMINDER_HOUR, 19);
  assert.equal(REMINDER_MINUTE, 0);
});

test('nextReminderAt: 19:00 öncesi bugün, 19:00 ve sonrası yarın', () => {
  const before = nextReminderAt(at(2026, 12, 28, 10, 30));
  assert.equal(localDateKey(before), '2026-12-28');
  assert.equal(before.getHours(), 19);
  assert.equal(before.getMinutes(), 0);

  const exactly = nextReminderAt(at(2026, 12, 28, 19, 0));
  assert.equal(localDateKey(exactly), '2026-12-29');
  assert.equal(exactly.getHours(), 19);

  const after = nextReminderAt(at(2026, 12, 28, 23, 59));
  assert.equal(localDateKey(after), '2026-12-29');
  assert.equal(after.getHours(), 19);
});

test('nextReminderAt yıl ve ay sınırını doğru geçer', () => {
  const nye = nextReminderAt(at(2026, 12, 31, 20, 0));
  assert.equal(localDateKey(nye), '2027-01-01');
  assert.equal(nye.getHours(), 19);

  const feb = nextReminderAt(at(2026, 2, 28, 20, 0));
  assert.equal(localDateKey(feb), '2026-03-01');
});

test('planDailyReminder: kapalıyken plan yok', () => {
  assert.equal(planDailyReminder({ enabled: false, dailySolvedDate: '', now: at(2026, 12, 28, 10) }).at, null);
  assert.equal(
    planDailyReminder({ enabled: false, dailySolvedDate: '2026-12-28', now: at(2026, 12, 28, 10) }).at,
    null
  );
});

test('planDailyReminder: açık ve bugün çözülmediyse sıradaki 19:00', () => {
  const before = planDailyReminder({ enabled: true, dailySolvedDate: '', now: at(2026, 12, 28, 10) }).at;
  assert.ok(before);
  assert.equal(localDateKey(before), '2026-12-28');
  assert.equal(before.getHours(), 19);

  const after = planDailyReminder({ enabled: true, dailySolvedDate: '', now: at(2026, 12, 28, 21) }).at;
  assert.ok(after);
  assert.equal(localDateKey(after), '2026-12-29');
});

test('planDailyReminder: bugün çözüldüyse bugün için bildirim yok, ertesi gün 19:00', () => {
  // 19:00'dan önce çözüldü: bugünkü bildirim kurulmamalı, ertesi gün kurulmalı.
  const solvedEarly = planDailyReminder({
    enabled: true,
    dailySolvedDate: '2026-12-28',
    now: at(2026, 12, 28, 15),
  }).at;
  assert.ok(solvedEarly);
  assert.equal(localDateKey(solvedEarly), '2026-12-29');
  assert.equal(solvedEarly.getHours(), 19);

  // 19:00'dan sonra çözüldü: yine ertesi gün 19:00.
  const solvedLate = planDailyReminder({
    enabled: true,
    dailySolvedDate: '2026-12-28',
    now: at(2026, 12, 28, 22),
  }).at;
  assert.ok(solvedLate);
  assert.equal(localDateKey(solvedLate), '2026-12-29');
});

test('planDailyReminder: dün çözülmüş olsa bile bugün çözülmediyse bugünkü 19:00 kurulur', () => {
  const plan = planDailyReminder({
    enabled: true,
    dailySolvedDate: '2026-12-27',
    now: at(2026, 12, 28, 9),
  }).at;
  assert.ok(plan);
  assert.equal(localDateKey(plan), '2026-12-28');
  assert.equal(plan.getHours(), 19);
});

test('planDailyReminder özel saat/dakika destekler', () => {
  const plan = planDailyReminder({
    enabled: true,
    dailySolvedDate: '',
    now: at(2026, 12, 28, 9),
    hour: 20,
    minute: 15,
  }).at;
  assert.ok(plan);
  assert.equal(plan.getHours(), 20);
  assert.equal(plan.getMinutes(), 15);
});

test('isLocalNotificationSupported: iOS ve Android destekler, web desteklemez', () => {
  assert.equal(isLocalNotificationSupported('ios'), true);
  assert.equal(isLocalNotificationSupported('android'), true);
  assert.equal(isLocalNotificationSupported('web'), false);
  assert.equal(isLocalNotificationSupported(undefined), false);
  assert.equal(isLocalNotificationSupported('windows'), false);
});

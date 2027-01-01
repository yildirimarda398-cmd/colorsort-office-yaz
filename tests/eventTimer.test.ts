import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRemainingTime,
  getActiveTimedEvents,
  isTimedEventExpired,
  remainingMsUntil,
} from '../game/eventTimer';
import { weekEndsAt } from '../game/league';

test('Gerçek süreli etkinlikler: günlük ve haftalık pencereler takvimden türetilir', () => {
  const now = new Date(2026, 11, 28, 10, 15, 0); // 28 Aralık 2026, yerel
  const events = getActiveTimedEvents(now);
  assert.equal(events.length, 2);

  const daily = events.find((e) => e.id === 'daily_puzzle')!;
  const weekly = events.find((e) => e.id === 'weekly_league')!;
  assert.ok(daily);
  assert.ok(weekly);

  // Günün bulmacası: bugün 00:00 → yarın 00:00 (yerel gece yarısı).
  assert.equal(daily.startAt, new Date(2026, 11, 28, 0, 0, 0, 0).getTime());
  assert.equal(daily.endAt, new Date(2026, 11, 29, 0, 0, 0, 0).getTime());
  assert.ok(daily.startAt <= now.getTime() && now.getTime() < daily.endAt);

  // Haftalık lig: gelecek pazartesi 00:00'da biter; başlangıç tam 7 gün önce.
  assert.equal(weekly.endAt, weekEndsAt(now).getTime());
  assert.equal(weekly.endAt - weekly.startAt, 7 * 86400000);
  assert.ok(weekly.startAt <= now.getTime() && now.getTime() < weekly.endAt);
  assert.ok(weekly.endAt > now.getTime());
  assert.equal(weekly.titleKey, 'weeklyLeague');
  assert.equal(daily.titleKey, 'dailyPuzzle');
});

test('Gerçek süreli etkinlikler: gün içinde bitiş sabit, ertesi gün günlük pencere yenilenir', () => {
  const morning = getActiveTimedEvents(new Date(2026, 11, 28, 8, 0, 0));
  const evening = getActiveTimedEvents(new Date(2026, 11, 28, 23, 59, 0));
  assert.equal(
    morning.find((e) => e.id === 'daily_puzzle')?.endAt,
    evening.find((e) => e.id === 'daily_puzzle')?.endAt
  );
  const nextDay = getActiveTimedEvents(new Date(2026, 11, 29, 0, 0, 1));
  assert.notEqual(
    morning.find((e) => e.id === 'daily_puzzle')?.endAt,
    nextDay.find((e) => e.id === 'daily_puzzle')?.endAt
  );
});

test('Kalan süre gerçek zamandan hesaplanır; süre dolunca 0 ve "sona erdi"', () => {
  const end = new Date(2026, 11, 28, 12, 0, 0).getTime();
  const now = new Date(2026, 11, 28, 11, 59, 30).getTime();
  assert.equal(remainingMsUntil(end, now), 30000);
  assert.equal(isTimedEventExpired({ endAt: end }, now), false);
  assert.equal(remainingMsUntil(end, end), 0);
  assert.equal(isTimedEventExpired({ endAt: end }, end), true);
  assert.equal(remainingMsUntil(end, end + 5000), 0);
  assert.equal(remainingMsUntil(Number.NaN, now), 0);
  assert.equal(remainingMsUntil(end, Number.NaN), 0);
});

test('formatRemainingTime gün/saat/dakika biçimlerini gösterir', () => {
  assert.equal(formatRemainingTime(0), '0:00');
  assert.equal(formatRemainingTime(59000), '0:59');
  assert.equal(formatRemainingTime(61000), '1:01');
  assert.equal(formatRemainingTime(3600000), '1:00:00');
  assert.equal(formatRemainingTime(3661000), '1:01:01');
  assert.equal(formatRemainingTime(90061000), '1d 01:01:01');
  assert.equal(formatRemainingTime(-1000), '0:00');
  assert.equal(formatRemainingTime(Number.NaN), '0:00');
});

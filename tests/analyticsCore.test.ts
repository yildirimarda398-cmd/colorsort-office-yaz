import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_STORED_EVENTS,
  applyAppOpen,
  applyEvent,
  emptyMetrics,
  normalizeMetrics,
} from '../game/analyticsCore';

function at(y: number, mo: number, d: number, h = 12) {
  return new Date(y, mo - 1, d, h, 0, 0).getTime();
}

test('ilk açılış first_open üretir, d1_return üretmez', () => {
  const res = applyAppOpen(emptyMetrics(), at(2026, 12, 28, 10));
  assert.deepEqual(res.emitted, ['first_open']);
  assert.equal(res.metrics.firstOpenDate, '2026-12-28');
  assert.equal(res.metrics.lastOpenDate, '2026-12-28');
  assert.deepEqual(res.metrics.openDates, ['2026-12-28']);
  assert.equal(res.metrics.d1ReturnRecorded, false);
  assert.equal(res.metrics.events.length, 1);
  assert.equal(res.metrics.events[0].name, 'first_open');
  assert.equal(res.metrics.events[0].dateKey, '2026-12-28');
});

test('aynı gün ikinci açılış app_open üretir, D1 sayılmaz', () => {
  const first = applyAppOpen(emptyMetrics(), at(2026, 12, 28, 10)).metrics;
  const second = applyAppOpen(first, at(2026, 12, 28, 21));
  assert.deepEqual(second.emitted, ['app_open']);
  assert.equal(second.metrics.firstOpenDate, '2026-12-28');
  assert.deepEqual(second.metrics.openDates, ['2026-12-28']);
  assert.equal(second.metrics.d1ReturnRecorded, false);
  assert.deepEqual(
    second.metrics.events.map((e) => e.name),
    ['first_open', 'app_open']
  );
});

test('ertesi yerel gün açılış bir kez d1_return üretir', () => {
  const first = applyAppOpen(emptyMetrics(), at(2026, 12, 28, 10)).metrics;
  const d1 = applyAppOpen(first, at(2026, 12, 29, 0, 5));
  assert.deepEqual(d1.emitted, ['app_open', 'd1_return']);
  assert.equal(d1.metrics.d1ReturnRecorded, true);
  assert.deepEqual(d1.metrics.openDates, ['2026-12-28', '2026-12-29']);
  const d1Event = d1.metrics.events.find((e) => e.name === 'd1_return');
  assert.ok(d1Event);
  assert.equal(d1Event.params?.firstOpenDate, '2026-12-28');

  // Sonraki günlerde tekrar d1_return üretilmez.
  const d2 = applyAppOpen(d1.metrics, at(2026, 12, 30, 9));
  assert.deepEqual(d2.emitted, ['app_open']);
  assert.equal(d2.metrics.events.filter((e) => e.name === 'd1_return').length, 1);
});

test('ilk açılıştan 2+ gün sonra gelen açılış d1_return sayılmaz', () => {
  const first = applyAppOpen(emptyMetrics(), at(2026, 12, 28, 10)).metrics;
  const later = applyAppOpen(first, at(2026, 12, 30, 10));
  assert.deepEqual(later.emitted, ['app_open']);
  assert.equal(later.metrics.d1ReturnRecorded, false);
});

test('applyEvent olayı parametreleriyle ekler ve eski kaydı değiştirmez', () => {
  const base = emptyMetrics();
  const next = applyEvent(base, 'level_complete', at(2026, 12, 28, 11), {
    level: 12,
    moves: 34,
    durationMs: 125000,
    firstClear: 1,
    hardMode: 0,
  });
  assert.equal(base.events.length, 0);
  assert.equal(next.events.length, 1);
  assert.equal(next.events[0].name, 'level_complete');
  assert.deepEqual(next.events[0].params, {
    level: 12,
    moves: 34,
    durationMs: 125000,
    firstClear: 1,
    hardMode: 0,
  });
  // Geçersiz parametreler atılır.
  const cleaned = applyEvent(next, 'share_result', at(2026, 12, 28, 12), {
    mode: 'daily',
    bad: Number.NaN,
    obj: {} as unknown as string,
  });
  assert.deepEqual(cleaned.events[1].params, { mode: 'daily' });
});

test('olay listesi MAX_STORED_EVENTS ile sınırlanır', () => {
  let m = emptyMetrics();
  for (let i = 0; i < MAX_STORED_EVENTS + 25; i++) {
    m = applyEvent(m, 'app_open', at(2026, 12, 28, 12) + i * 1000);
  }
  assert.equal(m.events.length, MAX_STORED_EVENTS);
  assert.equal(m.events[0].at, at(2026, 12, 28, 12) + 25 * 1000);
});

test('normalizeMetrics bozuk veriyi güvenle temizler', () => {
  assert.deepEqual(normalizeMetrics(null), emptyMetrics());
  const ts = at(2026, 12, 29, 8);
  const cleaned = normalizeMetrics({
    firstOpenDate: '2026-12-28',
    lastOpenDate: 'bozuk',
    openDates: ['2026-12-29', '2026-12-28', '2026-12-29', 5, 'x'],
    d1ReturnRecorded: 'yes',
    events: [
      { name: 'first_open', at: 1000, dateKey: '2026-12-28' },
      { name: 'bilinmeyen', at: 1000 },
      { name: 'app_open', at: 'bozuk' },
      null,
      { name: 'share_result', at: ts, params: { mode: 'level', n: 3, bad: {} } },
    ],
  });
  assert.equal(cleaned.firstOpenDate, '2026-12-28');
  assert.equal(cleaned.lastOpenDate, '');
  assert.deepEqual(cleaned.openDates, ['2026-12-28', '2026-12-29']);
  assert.equal(cleaned.d1ReturnRecorded, false);
  assert.deepEqual(
    cleaned.events.map((e) => e.name),
    ['first_open', 'share_result']
  );
  assert.equal(cleaned.events[1].params?.mode, 'level');
  assert.equal(cleaned.events[1].params?.n, 3);
  assert.equal(cleaned.events[1].params?.bad, undefined);
  // dateKey yoksa olayın zamanından yerel gün türetilir.
  assert.equal(cleaned.events[1].dateKey, '2026-12-29');
});

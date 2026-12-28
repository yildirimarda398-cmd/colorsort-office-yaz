import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_CONFIG,
  dailyPuzzleFor,
  dailyRng,
  hashSeed,
  isDailySolvedOn,
  mulberry32,
} from '../game/dailyPuzzle';
import { daysBetweenKeys, localDateKey, parseDateKey } from '../game/date';
import { isComplete, UNITS_PER_TUBE } from '../game/levelGenerator';
import { isSolvable } from './helpers';

test('localDateKey yerel tarihi YYYY-MM-DD biçiminde verir', () => {
  assert.equal(localDateKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(localDateKey(new Date(2026, 11, 31, 0, 0)), '2026-12-31');
  // UTC'ye göre farklı gün olan yerel gece yarısı: yerel gün kullanılmalı.
  const localLate = new Date(2026, 6, 10, 0, 30);
  assert.equal(localDateKey(localLate), '2026-07-10');
});

test('parseDateKey ve daysBetweenKeys geçerli/geçersiz anahtarları işler', () => {
  assert.ok(parseDateKey('2026-02-28'));
  assert.equal(parseDateKey('2026-02-30'), null);
  assert.equal(parseDateKey('bozuk'), null);
  assert.equal(daysBetweenKeys('2026-12-28', '2026-12-29'), 1);
  assert.equal(daysBetweenKeys('2026-12-31', '2027-01-01'), 1);
  assert.equal(daysBetweenKeys('2026-03-28', '2026-03-30'), 2);
  assert.equal(daysBetweenKeys('x', '2027-01-01'), null);
});

test('aynı tarih anahtarı her zaman aynı tahtayı üretir', () => {
  const a = dailyPuzzleFor('2026-12-28');
  const b = dailyPuzzleFor('2026-12-28');
  assert.deepEqual(a, b);
  // Yeni rng örneği de aynı sonucu vermeli (modül durumu yok).
  assert.deepEqual(dailyPuzzleFor('2026-12-28'), a);
});

test('farklı tarihler farklı bulmacalar üretir', () => {
  const a = dailyPuzzleFor('2026-12-28');
  const b = dailyPuzzleFor('2026-12-29');
  assert.notDeepEqual(a, b);
});

test('bugünün bulmacası beklenen yapıda: her renkten 4 birim, boş tüpler ve çözülmüş tüp yok', () => {
  const cfg = DAILY_CONFIG;
  for (let i = 0; i < 60; i++) {
    const d = new Date(2026, 0, 1 + i);
    const key = localDateKey(d);
    const tubes = dailyPuzzleFor(key);
    assert.equal(tubes.length, cfg.colorCount + cfg.extraEmpty);
    assert.equal(tubes.filter((t) => t.length === 0).length, cfg.extraEmpty);
    const counts = new Map<number, number>();
    for (const t of tubes) {
      assert.ok(t.length <= UNITS_PER_TUBE);
      for (const c of t) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    assert.equal(counts.size, cfg.colorCount);
    for (const n of counts.values()) assert.equal(n, UNITS_PER_TUBE);
    assert.equal(tubes.some((t) => isComplete(t)), false);
  }
});

test('günlük bulmacalar çözülebilir (bir yıl boyunca doğrulama)', () => {
  const start = new Date(2026, 0, 1);
  let checked = 0;
  for (let i = 0; i < 366; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = localDateKey(d);
    const tubes = dailyPuzzleFor(key);
    assert.equal(isSolvable(tubes), true, `${key} bulmacası çözülemedi`);
    checked++;
  }
  assert.equal(checked, 366);
});

test('PRNG yardımcıları deterministik ve [0,1) aralığında', () => {
  assert.equal(hashSeed('abc'), hashSeed('abc'));
  assert.notEqual(hashSeed('abc'), hashSeed('abd'));
  const r1 = mulberry32(hashSeed('x'));
  const r2 = mulberry32(hashSeed('x'));
  for (let i = 0; i < 20; i++) {
    const v = r1();
    assert.equal(v, r2());
    assert.ok(v >= 0 && v < 1);
  }
  const r3 = dailyRng('2026-12-28');
  assert.notEqual(r3(), dailyRng('2026-12-29')());
});

test('isDailySolvedOn yalnızca aynı gün için true döner', () => {
  assert.equal(isDailySolvedOn('2026-12-28', '2026-12-28'), true);
  assert.equal(isDailySolvedOn('2026-12-27', '2026-12-28'), false);
  assert.equal(isDailySolvedOn('', '2026-12-28'), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCountdown } from '../game/countdown';

test('formatCountdown kalan süreyi m:ss / h:mm:ss biçiminde gösterir', () => {
  assert.equal(formatCountdown(0), '0:00');
  assert.equal(formatCountdown(1000), '0:01');
  assert.equal(formatCountdown(59999), '0:59');
  assert.equal(formatCountdown(60000), '1:00');
  assert.equal(formatCountdown(61000), '1:01');
  assert.equal(formatCountdown(600000), '10:00');
  assert.equal(formatCountdown(3600000), '1:00:00');
  assert.equal(formatCountdown(3661000), '1:01:01');
});

test('formatCountdown geçersiz/negatif değerlerde 0:00 döner', () => {
  assert.equal(formatCountdown(-1), '0:00');
  assert.equal(formatCountdown(Number.NaN), '0:00');
  assert.equal(formatCountdown(Number.POSITIVE_INFINITY), '0:00');
});

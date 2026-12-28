import test from 'node:test';
import assert from 'node:assert/strict';
import { AD_RETRY_BASE_MS, AD_RETRY_MAX_MS, nextRetryDelayMs } from '../game/adRetry';

test('reklam tekrar deneme gecikmesi kısa başlar ve üst sınırda kalır', () => {
  assert.equal(AD_RETRY_BASE_MS, 3000);
  assert.equal(AD_RETRY_MAX_MS, 30000);
  assert.equal(nextRetryDelayMs(1), 3000);
  assert.equal(nextRetryDelayMs(2), 6000);
  assert.equal(nextRetryDelayMs(3), 12000);
  assert.equal(nextRetryDelayMs(4), 24000);
  assert.equal(nextRetryDelayMs(5), 30000); // 48000 -> 30000
  assert.equal(nextRetryDelayMs(50), 30000);
});

test('geçersiz başarısızlık sayıları güvenle 1 kabul edilir', () => {
  assert.equal(nextRetryDelayMs(0), 3000);
  assert.equal(nextRetryDelayMs(-3), 3000);
  assert.equal(nextRetryDelayMs(Number.NaN), 3000);
});

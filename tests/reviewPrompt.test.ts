import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REVIEW_COOLDOWN_MS,
  REVIEW_MAX_PER_YEAR,
  REVIEW_MIN_LEVEL,
  REVIEW_MIN_LEVEL_GAP,
  REVIEW_YEAR_MS,
  recordReviewPrompt,
  shouldRequestReview,
} from '../game/reviewPrompt';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 28, 12, 0, 0).getTime();

test('10. bölümden önce asla sorulmaz', () => {
  assert.equal(REVIEW_MIN_LEVEL, 10);
  assert.equal(shouldRequestReview(1, { reviewTimes: [], reviewLastLevel: 0 }, NOW), false);
  assert.equal(shouldRequestReview(9, { reviewTimes: [], reviewLastLevel: 0 }, NOW), false);
});

test('ilk istek 10. bölümde (ve sonrasında) yapılır', () => {
  assert.equal(shouldRequestReview(10, { reviewTimes: [], reviewLastLevel: 0 }, NOW), true);
  assert.equal(shouldRequestReview(25, { reviewTimes: [], reviewLastLevel: 0 }, NOW), true);
  assert.equal(shouldRequestReview(10, undefined, NOW), true);
});

test('30 gün dolmadan tekrar sorulmaz', () => {
  const state = { reviewTimes: [NOW], reviewLastLevel: 10 };
  assert.equal(shouldRequestReview(30, state, NOW + REVIEW_COOLDOWN_MS - 1), false);
  assert.equal(shouldRequestReview(30, state, NOW + REVIEW_COOLDOWN_MS), true);
});

test('30 gün geçse bile en az 10 bölüm atlanmadan sorulmaz', () => {
  const state = { reviewTimes: [NOW], reviewLastLevel: 10 };
  const later = NOW + REVIEW_COOLDOWN_MS + DAY;
  assert.equal(REVIEW_MIN_LEVEL_GAP, 10);
  assert.equal(shouldRequestReview(19, state, later), false);
  assert.equal(shouldRequestReview(20, state, later), true);
});

test('son 365 günde en fazla 3 istek yapılır; süresi dolan kayıt düşer', () => {
  assert.equal(REVIEW_MAX_PER_YEAR, 3);
  const t1 = NOW - 300 * DAY;
  const t2 = NOW - 200 * DAY;
  const t3 = NOW - 100 * DAY;
  const state = { reviewTimes: [t1, t2, t3], reviewLastLevel: 30 };
  // 3 istek var: yıllık sınır doldu.
  assert.equal(shouldRequestReview(80, state, NOW), false);
  // İlk kayıt 365 günü geçince pencere açılır (cooldown ve bölüm farkı da sağlanıyor).
  const afterYear = t1 + REVIEW_YEAR_MS + 1;
  assert.equal(shouldRequestReview(100, state, afterYear), true);
});

test('recordReviewPrompt kaydı ekler ve eski kayıtları temizler', () => {
  const old = NOW - REVIEW_YEAR_MS - DAY;
  const recent = NOW - 40 * DAY;
  const next = recordReviewPrompt(20, { reviewTimes: [old, recent], reviewLastLevel: 10 }, NOW);
  assert.deepEqual(next.reviewTimes, [recent, NOW]);
  assert.equal(next.reviewLastLevel, 20);
  // Kayıt sonrası hemen tekrar sorulmaz.
  assert.equal(shouldRequestReview(50, next, NOW + DAY), false);
  // 30 gün sonra + 10 bölüm sonra sorulur.
  assert.equal(shouldRequestReview(30, next, NOW + REVIEW_COOLDOWN_MS), true);
});

test('bozuk durum verileri güvenle ele alınır', () => {
  assert.equal(
    shouldRequestReview(12, { reviewTimes: [NaN, -5, 0], reviewLastLevel: NaN }, NOW),
    true
  );
  const next = recordReviewPrompt(12, { reviewTimes: 'bozuk' as unknown as number[], reviewLastLevel: 4 }, NOW);
  assert.deepEqual(next.reviewTimes, [NOW]);
  assert.equal(next.reviewLastLevel, 12);
});

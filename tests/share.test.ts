import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_STORE_URL, buildShareText, formatDuration } from '../game/share';

test('APP_STORE_URL doğru App Store bağlantısıdır', () => {
  assert.equal(APP_STORE_URL, 'https://apps.apple.com/app/id6850831745');
});

test('formatDuration m:ss ve h:mm:ss biçimlerini üretir', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(1499), '0:01');
  assert.equal(formatDuration(65_000), '1:05');
  assert.equal(formatDuration(600_000), '10:00');
  assert.equal(formatDuration(3_661_000), '1:01:01');
  assert.equal(formatDuration(-500), '0:00');
  assert.equal(formatDuration(Number.NaN), '0:00');
});

test('bölüm paylaşım metni (TR) hamle, süre ve link içerir', () => {
  const text = buildShareText({ lang: 'tr', level: 12, moves: 34, durationMs: 125_000 });
  assert.equal(text, `Renk Sıralama · Bölüm 12\n34 hamle · 2:05\n${APP_STORE_URL}`);
});

test('bölüm paylaşım metni (EN) hamle, süre ve link içerir', () => {
  const text = buildShareText({ lang: 'en', level: 7, moves: 23, durationMs: 83_000 });
  assert.equal(text, `Color Sort Pro · Level 7\n23 moves · 1:23\n${APP_STORE_URL}`);
});

test('günlük mod paylaşım metni tarih anahtarı kullanır (TR/EN)', () => {
  const tr = buildShareText({
    lang: 'tr',
    level: 99,
    dailyDateKey: '2026-12-28',
    moves: 18,
    durationMs: 61_000,
  });
  assert.equal(tr, `Renk Sıralama · Günün Bulmacası 2026-12-28\n18 hamle · 1:01\n${APP_STORE_URL}`);
  assert.ok(!tr.includes('Bölüm'));

  const en = buildShareText({
    lang: 'en',
    level: 99,
    dailyDateKey: '2026-12-28',
    moves: 18,
    durationMs: 61_000,
  });
  assert.equal(en, `Color Sort Pro · Daily Puzzle 2026-12-28\n18 moves · 1:01\n${APP_STORE_URL}`);
  assert.ok(!en.includes('Level'));
});

test('geçersiz hamle/süre değerleri güvenli biçimde 0 kabul edilir', () => {
  const text = buildShareText({ lang: 'tr', level: 1, moves: -5, durationMs: Number.NaN });
  assert.ok(text.includes('0 hamle · 0:00'));
});

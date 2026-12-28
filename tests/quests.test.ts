import test from 'node:test';
import assert from 'node:assert/strict';
import { QUEST_TARGETS, bumpQuestProgress } from '../game/quests';

const base = { p1: 0, p2: 0, p3: 0, c1: false, c2: false, c3: false };

test('görev hedefleri kartlarla aynı: 3 / 1 / 1', () => {
  assert.deepEqual(QUEST_TARGETS, { p1: 3, p2: 1, p3: 1 });
});

test('bölüm tamamlama sayacı 3 hedefinde durur', () => {
  const q1 = bumpQuestProgress(base, 'p1');
  assert.equal(q1.p1, 1);
  const q2 = bumpQuestProgress(q1, 'p1');
  assert.equal(q2.p1, 2);
  const q3 = bumpQuestProgress(q2, 'p1');
  assert.equal(q3.p1, 3);
  // Hedef dolduktan sonra artmaz; değişiklik yoksa aynı nesne döner.
  assert.equal(bumpQuestProgress(q3, 'p1'), q3);
  assert.equal(q3.p1, 3);
  // Diğer alanlar ve claimed bayrakları korunur.
  assert.equal(q3.p2, 0);
  assert.equal(q3.c1, false);
});

test('joker ve geri almadan bitirme sayaçları 0/1 aralığında kalır', () => {
  const q1 = bumpQuestProgress(base, 'p2');
  assert.equal(q1.p2, 1);
  assert.equal(bumpQuestProgress(q1, 'p2').p2, 1);
  const q2 = bumpQuestProgress(base, 'p3');
  assert.equal(q2.p3, 1);
  assert.equal(bumpQuestProgress(q2, 'p3').p3, 1);
});

test('bozuk değerler güvenle ele alınır ve orijinal nesne değiştirilmez', () => {
  const snapped = { ...base, p1: 99 };
  assert.equal(bumpQuestProgress(snapped, 'p1').p1, 3);
  const bad = { ...base, p1: Number.NaN };
  assert.equal(bumpQuestProgress(bad, 'p1').p1, 1);
  assert.equal(base.p1, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRankTarget, updatePersonalBest } from '../game/rankTarget';
import type { LeagueBoardEntry } from '../game/league';

function entry(
  rank: number,
  displayName: string,
  weeklyScore: number,
  isUser = false
): LeagueBoardEntry {
  return {
    rank,
    playerId: isUser ? 'local-user' : `p-${rank}`,
    displayName,
    weeklyScore,
    level: 5,
    isUser,
  };
}

test('1 Kişi Önümde: hemen üstteki rakip ve puan farkı hesaplanır', () => {
  const entries = [
    entry(1, 'Alpha', 120),
    entry(2, 'Beta', 90),
    entry(3, 'Sen', 60, true),
    entry(4, 'Gamma', 40),
  ];
  const target = computeRankTarget({ userScore: 60, personalBest: 75, entries });
  assert.equal(target.kind, 'rival');
  assert.equal(target.rivalName, 'Beta');
  assert.equal(target.rivalRank, 2);
  assert.equal(target.targetScore, 90);
  assert.equal(target.gap, 30);
  assert.equal(target.atTop, false);
  assert.equal(target.personalBest, 75);
  assert.equal(target.isRecord, false);
});

test('1 Kişi Önümde: zirvedeyse kişisel en iyi skor çizgisine düşer', () => {
  const entries = [entry(1, 'Sen', 120, true), entry(2, 'Beta', 90)];
  // Kişisel en iyi güncel skorla eşit → rekor çizgisi.
  const atRecord = computeRankTarget({ userScore: 120, personalBest: 120, entries });
  assert.equal(atRecord.kind, 'personalBest');
  assert.equal(atRecord.atTop, true);
  assert.equal(atRecord.targetScore, 120);
  assert.equal(atRecord.gap, 0);
  assert.equal(atRecord.isRecord, true);

  // Kişisel en iyi daha yüksekse kalan fark hedefi gösterilir.
  const belowRecord = computeRankTarget({ userScore: 120, personalBest: 150, entries });
  assert.equal(belowRecord.kind, 'personalBest');
  assert.equal(belowRecord.targetScore, 150);
  assert.equal(belowRecord.gap, 30);
  assert.equal(belowRecord.isRecord, false);
});

test('1 Kişi Önümde: kullanıcı listede yoksa skoru hemen üstünde olan en düşük rakip seçilir', () => {
  const entries = [entry(1, 'Alpha', 120), entry(2, 'Beta', 90), entry(3, 'Gamma', 60)];
  const target = computeRankTarget({ userScore: 55, entries });
  assert.equal(target.kind, 'rival');
  assert.equal(target.rivalName, 'Gamma');
  assert.equal(target.gap, 5);
});

test('1 Kişi Önümde: eşit skorlu rakip "üstte" sayılmaz; çevrimdışı/boş tabloda en iyi skor çizgisi', () => {
  const entries = [entry(1, 'Alpha', 80), entry(2, 'Sen', 80, true)];
  const target = computeRankTarget({ userScore: 80, personalBest: 80, entries });
  assert.equal(target.kind, 'personalBest');
  assert.equal(target.gap, 0);

  const offline = computeRankTarget({ userScore: 45, personalBest: 70 });
  assert.equal(offline.kind, 'personalBest');
  assert.equal(offline.atTop, true);
  assert.equal(offline.gap, 25);

  // Doğrudan verilen rakip (sunucudan) tabloya göre önceliklidir.
  const direct = computeRankTarget({
    userScore: 50,
    entries,
    rivalAbove: { displayName: 'Delta', weeklyScore: 65, rank: 4 },
  });
  assert.equal(direct.kind, 'rival');
  assert.equal(direct.rivalName, 'Delta');
  assert.equal(direct.gap, 15);
});

test('updatePersonalBest rekoru asla düşürmez ve bozuk değerleri yok sayar', () => {
  assert.equal(updatePersonalBest(100, 80), 100);
  assert.equal(updatePersonalBest(100, 150), 150);
  assert.equal(updatePersonalBest(0, Number.NaN), 0);
  assert.equal(updatePersonalBest(Number.NaN, 42), 42);
  assert.equal(updatePersonalBest(10, -5), 10);
});

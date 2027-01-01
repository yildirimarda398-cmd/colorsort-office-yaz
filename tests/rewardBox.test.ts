import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REWARD_BOX_COST,
  REWARD_BOX_GUARANTEE_REWARD_ID,
  REWARD_BOX_PITY_THRESHOLD,
  REWARD_BOX_POOL,
  defaultRewardBoxState,
  getRewardBoxOdds,
  normalizeRewardBoxState,
  rewardBoxExpectedCoins,
  rewardBoxOddsTotal,
  rollRewardBox,
} from '../game/rewardBox';

test('Şeffaf oranlar: tüm havuz açıkça listelenir ve yüzdeler toplamı 100', () => {
  const odds = getRewardBoxOdds();
  assert.equal(odds.length, REWARD_BOX_POOL.length);
  assert.equal(rewardBoxOddsTotal(), 100);
  assert.equal(REWARD_BOX_PITY_THRESHOLD, 10);
  assert.equal(REWARD_BOX_COST, 30);
  assert.deepEqual(
    odds.map((o) => [o.coins, o.percent]),
    [
      [10, 45],
      [20, 30],
      [40, 15],
      [90, 8],
      [200, 2],
    ]
  );
  assert.equal(odds.reduce((sum, o) => sum + o.percent, 0), 100);
  // Açık oranlardan beklenen altın getirisi hesaplanabilir (gizli oran yok).
  assert.equal(rewardBoxExpectedCoins(), 27.7);
  assert.ok(rewardBoxExpectedCoins() < REWARD_BOX_COST);
});

test('Ağırlıklı çekiliş deterministik roll değerleriyle oranlarla birebir eşleşir', () => {
  const base = defaultRewardBoxState();
  assert.equal(rollRewardBox(base, 0).reward.id, 'box_small');
  assert.equal(rollRewardBox(base, 0.4499).reward.id, 'box_small');
  assert.equal(rollRewardBox(base, 0.45).reward.id, 'box_mid');
  assert.equal(rollRewardBox(base, 0.74).reward.id, 'box_mid');
  assert.equal(rollRewardBox(base, 0.75).reward.id, 'box_large');
  assert.equal(rollRewardBox(base, 0.8999).reward.id, 'box_large');
  assert.equal(rollRewardBox(base, 0.90).reward.id, 'box_rare');
  assert.equal(rollRewardBox(base, 0.9799).reward.id, 'box_rare');
  assert.equal(rollRewardBox(base, 0.98).reward.id, 'box_grand');
  // Negatif/NaN roll güvenli biçimde ilk (en düşük) ödüle düşer.
  assert.equal(rollRewardBox(base, Number.NaN).reward.id, 'box_small');
  assert.equal(rollRewardBox(base, -1).reward.id, 'box_small');
});

test('Garanti sayacı: normal açılışta artar, 10. açılışta garanti nadir ödül verir', () => {
  let state = defaultRewardBoxState();
  for (let i = 0; i < 9; i++) {
    const res = rollRewardBox(state, 0); // hep yaygın ödül (10 altın)
    assert.equal(res.guaranteed, false);
    assert.equal(res.pityResetEarly, false);
    assert.equal(res.pityAfter, i + 1);
    assert.equal(res.remainingToGuarantee, REWARD_BOX_PITY_THRESHOLD - (i + 1));
    state = res.state;
  }
  assert.equal(state.pity, 9);
  assert.equal(state.totalOpens, 9);

  // 10. açılış: roll ne olursa olsun garanti nadir ödül.
  const guaranteed = rollRewardBox(state, 0);
  assert.equal(guaranteed.guaranteed, true);
  assert.equal(guaranteed.reward.id, REWARD_BOX_GUARANTEE_REWARD_ID);
  assert.equal(guaranteed.reward.isRare, true);
  assert.equal(guaranteed.pityBefore, 9);
  assert.equal(guaranteed.pityAfter, 0);
  assert.equal(guaranteed.remainingToGuarantee, REWARD_BOX_PITY_THRESHOLD);
  assert.deepEqual(guaranteed.state, { pity: 0, totalOpens: 10 });
});

test('Erken sıfırlama: garanti dolmadan nadir ödül çıkınca sayaç hemen 0 olur', () => {
  const state = { pity: 4, totalOpens: 7 };
  const rare = rollRewardBox(state, 0.92); // box_rare (%8)
  assert.equal(rare.reward.id, 'box_rare');
  assert.equal(rare.guaranteed, false);
  assert.equal(rare.pityResetEarly, true);
  assert.equal(rare.pityBefore, 4);
  assert.equal(rare.pityAfter, 0);
  assert.equal(rare.remainingToGuarantee, REWARD_BOX_PITY_THRESHOLD);
  assert.deepEqual(rare.state, { pity: 0, totalOpens: 8 });

  const grand = rollRewardBox({ pity: 2, totalOpens: 0 }, 0.99);
  assert.equal(grand.reward.id, 'box_grand');
  assert.equal(grand.pityResetEarly, true);
  assert.equal(grand.pityAfter, 0);

  // Sayaç 0'dayken nadir çıkarsa "erken sıfırlama" etiketi yanmaz ama sayaç 0 kalır.
  const zeroRare = rollRewardBox(defaultRewardBoxState(), 0.95);
  assert.equal(zeroRare.pityResetEarly, false);
  assert.equal(zeroRare.pityAfter, 0);
});

test('Garanti durumu saf fonksiyondur: girdi değişmez, bozuk kayıt normalize edilir', () => {
  const input = { pity: 3, totalOpens: 5 };
  const snapshot = { ...input };
  rollRewardBox(input, 0);
  assert.deepEqual(input, snapshot);

  assert.deepEqual(normalizeRewardBoxState(null), { pity: 0, totalOpens: 0 });
  assert.deepEqual(normalizeRewardBoxState({ pity: 99, totalOpens: -4 }), {
    pity: REWARD_BOX_PITY_THRESHOLD - 1,
    totalOpens: 0,
  });
  assert.deepEqual(normalizeRewardBoxState({ pity: Number.NaN, totalOpens: 12.9 }), {
    pity: 0,
    totalOpens: 12,
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_REWARDS,
  LOGIN_REWARD_DAYS,
  OBSIDIAN_REWARD_DAY,
  buildLoginRewardRoad,
  roadNodeRewardTextKey,
} from '../game/rewardRoad';

test('Ödül Yolu: sıradaki ödül her zaman görünür, sonrakiler kilitli önizlemedir', () => {
  assert.equal(LOGIN_REWARD_DAYS, 7);
  assert.equal(DAY_REWARDS.length, 7);
  assert.equal(OBSIDIAN_REWARD_DAY, 7);

  const road = buildLoginRewardRoad({ loginStreak: 0, canClaimToday: true });
  assert.equal(road.nodes.length, 7);
  assert.equal(road.claimedCount, 0);
  assert.equal(road.progressPct, 0);
  assert.equal(road.next?.day, 1);
  assert.equal(road.next?.state, 'next');
  assert.equal(road.next?.claimableNow, true);
  assert.equal(road.next?.coins, 5);
  assert.deepEqual(
    road.nodes.map((n) => n.state),
    ['next', 'locked', 'locked', 'locked', 'locked', 'locked', 'locked']
  );
  assert.equal(roadNodeRewardTextKey(road.next!), 'loginRoadCoinsReward');
});

test('Ödül Yolu: tamamlanan günler işaretlenir, sıradaki gün kilitli önizleme olur', () => {
  const road = buildLoginRewardRoad({ loginStreak: 3, canClaimToday: false });
  assert.equal(road.claimedCount, 3);
  assert.equal(road.progressPct, 43);
  assert.deepEqual(
    road.nodes.map((n) => n.state),
    ['claimed', 'claimed', 'claimed', 'next', 'locked', 'locked', 'locked']
  );
  assert.equal(road.next?.day, 4);
  assert.equal(road.next?.coins, 12);
  assert.equal(road.next?.claimableNow, false);
});

test('Ödül Yolu: 7. gün sıradaki ödül Obsidyen temasıdır; tüm günler bitince sıradaki yok', () => {
  const road = buildLoginRewardRoad({ loginStreak: 6, canClaimToday: true });
  assert.equal(road.next?.day, 7);
  assert.equal(road.next?.themeId, 'obsidian');
  assert.equal(road.next?.coins, 0);
  assert.equal(roadNodeRewardTextKey(road.next!), 'themeObsidian');
  assert.equal(road.nodes[6].state, 'next');

  const done = buildLoginRewardRoad({ loginStreak: 7, canClaimToday: false });
  assert.equal(done.next, null);
  assert.equal(done.claimedCount, 7);
  assert.equal(done.progressPct, 100);
  assert.equal(done.nodes.every((n) => n.state === 'claimed'), true);
});

test('Ödül Yolu: bozuk/aralık dışı seri değerleri güvenle sınırlanır', () => {
  const negative = buildLoginRewardRoad({ loginStreak: -5, canClaimToday: true });
  assert.equal(negative.next?.day, 1);
  assert.equal(negative.claimedCount, 0);

  const huge = buildLoginRewardRoad({ loginStreak: 99, canClaimToday: true });
  assert.equal(huge.claimedCount, LOGIN_REWARD_DAYS);
  assert.equal(huge.next, null);

  const bad = buildLoginRewardRoad({ loginStreak: Number.NaN, canClaimToday: false });
  assert.equal(bad.next?.day, 1);
  assert.equal(bad.next?.claimableNow, false);
});

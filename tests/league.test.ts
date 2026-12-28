import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLeagueBoard, toLeaguePlayerId } from '../game/league';

const UID_A = toLeaguePlayerId('u_alpha');
const UID_B = toLeaguePlayerId('u_beta');
const UID_C = toLeaguePlayerId('u_gamma');

function rows() {
  return [
    { playerId: UID_A, displayName: 'Alpha', weeklyScore: 120, level: 12 },
    { playerId: UID_B, displayName: 'Beta', weeklyScore: 90, level: 9 },
    { playerId: UID_C, displayName: 'Gamma', weeklyScore: 60, level: 6 },
  ];
}

test('engellenen oyuncular listeden filtrelenir', () => {
  const board = buildLeagueBoard(rows(), null, { blockedIds: [UID_B] });
  assert.deepEqual(
    board.map((e) => e.displayName),
    ['Alpha', 'Gamma']
  );
  assert.deepEqual(
    board.map((e) => e.rank),
    [1, 2]
  );
});

test('engelleme büyük/küçük harf duyarsız ve kullanıcının kendi satırını gizlemez', () => {
  const local = { playerId: 'u_alpha', displayName: 'Alpha', weeklyScore: 120, level: 12 };
  const board = buildLeagueBoard(rows(), local, { blockedIds: [UID_A.toUpperCase()] });
  assert.equal(board.some((e) => e.isUser), true);
  assert.equal(board.length, 3);
  const board2 = buildLeagueBoard(rows(), local, { blockedIds: [UID_C.toUpperCase()] });
  assert.deepEqual(
    board2.map((e) => e.displayName),
    ['Alpha', 'Beta']
  );
});

test('engellenenler listesi boş/geçersizse davranış değişmez', () => {
  const board = buildLeagueBoard(rows(), null, { blockedIds: ['', 'gecersiz'] });
  assert.equal(board.length, 3);
  const board2 = buildLeagueBoard(rows(), null, {});
  assert.equal(board2.length, 3);
});

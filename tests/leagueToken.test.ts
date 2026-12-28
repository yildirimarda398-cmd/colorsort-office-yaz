import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEAGUE_TOKEN_RE,
  bytesToHex,
  generateLeagueToken,
  isValidLeagueToken,
} from '../game/leagueToken';

test('bytesToHex baytları iki haneli hexe çevirir', () => {
  assert.equal(bytesToHex(new Uint8Array([0, 1, 15, 16, 255])), '00010f10ff');
});

test('generateLeagueToken 64 karakter küçük hex üretir', () => {
  for (let i = 0; i < 20; i++) {
    const token = generateLeagueToken();
    assert.equal(token.length, 64);
    assert.match(token, LEAGUE_TOKEN_RE);
    assert.equal(isValidLeagueToken(token), true);
  }
  // Üretilen token'lar birbirinden farklı olmalı.
  const set = new Set(Array.from({ length: 50 }, () => generateLeagueToken()));
  assert.equal(set.size, 50);
});

test('generateLeagueToken deterministik dolgu fonksiyonunu kullanır', () => {
  const token = generateLeagueToken((bytes) => {
    bytes.fill(0xab);
  });
  assert.equal(token, 'ab'.repeat(32));
});

test('isValidLeagueToken yalnızca 64 karakter küçük hex kabul eder', () => {
  assert.equal(isValidLeagueToken('a'.repeat(64)), true);
  assert.equal(isValidLeagueToken('0123456789abcdef'.repeat(4)), true);
  assert.equal(isValidLeagueToken('A'.repeat(64)), false);
  assert.equal(isValidLeagueToken('a'.repeat(63)), false);
  assert.equal(isValidLeagueToken('a'.repeat(65)), false);
  assert.equal(isValidLeagueToken('g'.repeat(64)), false);
  assert.equal(isValidLeagueToken(''), false);
  assert.equal(isValidLeagueToken(null), false);
  assert.equal(isValidLeagueToken(undefined), false);
  assert.equal(isValidLeagueToken(123), false);
});

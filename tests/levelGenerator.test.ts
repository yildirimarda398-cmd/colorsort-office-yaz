import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateBoard,
  generateLevel,
  isComplete,
  isWin,
  levelConfig,
  pour,
  shuffleTubes,
  UNITS_PER_TUBE,
} from '../game/levelGenerator';
import { mulberry32 } from '../game/dailyPuzzle';
import { isSolvable } from './helpers';

test('generateLevel rng verilmeden de çalışır ve geçerli tahta üretir', () => {
  const tubes = generateLevel(15);
  const cfg = levelConfig(15);
  assert.equal(tubes.length, cfg.colorCount + cfg.extraEmpty);
  assert.equal(tubes.filter((t) => t.length === 0).length, cfg.extraEmpty);
  assert.equal(tubes.some((t) => isComplete(t)), false);
});

test('generateLevel aynı tohumla deterministik üretir', () => {
  for (const level of [1, 5, 12, 20, 40, 80]) {
    const a = generateLevel(level, mulberry32(12345));
    const b = generateLevel(level, mulberry32(12345));
    assert.deepEqual(a, b);
    const c = generateLevel(level, mulberry32(54321));
    assert.notDeepEqual(a, c);
  }
});

test('tohumlu tahtalar deterministik ve iki boş tüplü yapılandırmalarda çözülebilir', () => {
  for (const level of [1, 2]) {
    for (let seed = 1; seed <= 10; seed++) {
      const tubes = generateLevel(level, mulberry32(seed));
      assert.deepEqual(tubes, generateLevel(level, mulberry32(seed)));
      assert.equal(isSolvable(tubes), true, `level ${level} seed ${seed}`);
    }
  }
  for (let seed = 1; seed <= 10; seed++) {
    const tubes = generateBoard({ colorCount: 6, extraEmpty: 2 }, mulberry32(seed));
    assert.equal(isSolvable(tubes), true, `6c2e seed ${seed}`);
  }
});

test('shuffleTubes toplam birimleri korur ve rng ile deterministiktir', () => {
  const tubes = generateLevel(12, mulberry32(7));
  const s1 = shuffleTubes(tubes, mulberry32(99));
  const s2 = shuffleTubes(tubes, mulberry32(99));
  assert.deepEqual(s1, s2);
  const sorted = (arr: number[][]) => arr.flat().slice().sort((x, y) => x - y);
  assert.deepEqual(sorted(s1), sorted(tubes));
  assert.equal(s1.length, tubes.length);
});

test('isWin ve pour temel davranış', () => {
  const solved = [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [],
  ];
  assert.equal(isWin(solved), true);
  assert.equal(isWin([[], []]), false);
  const res = pour([0, 1, 1], [1]);
  assert.deepEqual(res.from, [0]);
  assert.deepEqual(res.to, [1, 1, 1]);
  assert.equal(UNITS_PER_TUBE, 4);
});

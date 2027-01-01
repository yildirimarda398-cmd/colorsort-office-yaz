import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATMOSPHERE_MAX_PARTICLES,
  ATMOSPHERE_MIN_PARTICLES,
  THEMES,
  clampAtmosphereCount,
  getTheme,
  getThemeAtmosphere,
} from '../game/themes';

test('Dört tema da canlı atmosfer tanımına sahip ve partikül havuzu 14–20 aralığında', () => {
  assert.equal(THEMES.length, 4);
  assert.deepEqual(
    THEMES.map((t) => t.id),
    ['night', 'marble', 'copper', 'obsidian']
  );
  assert.equal(ATMOSPHERE_MIN_PARTICLES, 14);
  assert.equal(ATMOSPHERE_MAX_PARTICLES, 20);

  for (const theme of THEMES) {
    const a = theme.atmosphere;
    assert.ok(a, `${theme.id} atmosfer tanımı eksik`);
    assert.ok(a.count >= 14 && a.count <= 20, `${theme.id} partikül sayısı 14–20 olmalı`);
    assert.ok(a.colors.length >= 3, `${theme.id} en az 3 partikül rengi`);
    assert.ok(a.speedMs[0] > 0 && a.speedMs[1] >= a.speedMs[0], `${theme.id} süre aralığı geçerli`);
    assert.ok(a.sizePx[0] > 0 && a.sizePx[1] >= a.sizePx[0], `${theme.id} boyut aralığı geçerli`);
    assert.ok(a.driftPx > 0, `${theme.id} rüzgâr salınımı olmalı`);
    // Kenar ışık gradyanı ve parlama rengi her temada tanımlı.
    for (const key of ['top', 'bottom', 'left', 'right'] as const) {
      assert.equal(typeof a.edgeGlow[key], 'string');
      assert.ok(a.edgeGlow[key].length > 0);
    }
    assert.ok(a.glowColor.length > 0);
  }
});

test('Tema → katman eşleşmesi hedeflerle birebir aynı', () => {
  const night = getThemeAtmosphere('night');
  assert.equal(night.kind, 'snow');
  assert.equal(night.direction, 'down');

  const marble = getThemeAtmosphere('marble');
  assert.equal(marble.kind, 'dust');
  assert.equal(marble.direction, 'down');
  assert.ok((marble.veinColors ?? []).length >= 3, 'Mermer damar derinliği renkleri olmalı');

  const copper = getThemeAtmosphere('copper');
  assert.equal(copper.kind, 'spark');
  assert.equal(copper.direction, 'up');

  const obsidian = getThemeAtmosphere('obsidian');
  assert.equal(obsidian.kind, 'ember');
  assert.equal(obsidian.direction, 'up');
});

test('getThemeAtmosphere bilinmeyen kimlikte Gece atmosferine düşer; sayı sınırlaması 14–20', () => {
  assert.equal(getTheme('bilinmeyen').id, 'night');
  assert.equal(getThemeAtmosphere('bilinmeyen').kind, 'snow');
  assert.equal(clampAtmosphereCount(5), 14);
  assert.equal(clampAtmosphereCount(99), 20);
  assert.equal(clampAtmosphereCount(17), 17);
  assert.equal(clampAtmosphereCount(Number.NaN), 14);
});

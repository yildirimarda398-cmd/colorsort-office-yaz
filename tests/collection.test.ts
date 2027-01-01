import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCollection, isThemeOwned, unlockKindOf } from '../game/collection';
import { THEMES } from '../game/themes';

test('Koleksiyon: varsayılan durumda Gece sahipli, diğer 3 tema kilitli ve toplam 4', () => {
  const c = buildCollection({ ownedThemes: ['night'], obsidianUnlocked: false, themeId: 'night' });
  assert.equal(c.total, 4);
  assert.equal(c.ownedCount, 1);
  assert.equal(c.lockedCount, 3);
  assert.equal(c.badgesEarned, 1);
  assert.equal(c.badgesTotal, 4);
  assert.equal(c.completionPct, 25);
  assert.deepEqual(
    c.slots.map((s) => s.id),
    THEMES.map((th) => th.id)
  );
  const night = c.slots.find((s) => s.id === 'night');
  assert.equal(night?.status, 'equipped');
  assert.equal(night?.equipped, true);
  const marble = c.slots.find((s) => s.id === 'marble');
  assert.equal(marble?.status, 'locked');
  assert.equal(marble?.locked, true);
  assert.equal(marble?.unlockKind, 'coins');
  assert.equal(marble?.price, 450);
  const copper = c.slots.find((s) => s.id === 'copper');
  assert.equal(copper?.price, 800);
  const obsidian = c.slots.find((s) => s.id === 'obsidian');
  assert.equal(obsidian?.locked, true);
  assert.equal(obsidian?.unlockKind, 'reward');
  // Önizleme renkleri gerçek tema tanımından gelir.
  assert.equal(marble?.preview.bg, THEMES.find((t) => t.id === 'marble')?.bg);
});

test('Koleksiyon: sahip olunan temalar ve kullanımdaki tema doğru işaretlenir', () => {
  const c = buildCollection({
    ownedThemes: ['night', 'marble', 'copper'],
    obsidianUnlocked: false,
    themeId: 'copper',
  });
  assert.equal(c.ownedCount, 3);
  assert.equal(c.lockedCount, 1);
  assert.equal(c.completionPct, 75);
  assert.equal(c.slots.find((s) => s.id === 'marble')?.status, 'owned');
  assert.equal(c.slots.find((s) => s.id === 'copper')?.status, 'equipped');
  assert.equal(c.slots.find((s) => s.id === 'obsidian')?.status, 'locked');
});

test('Koleksiyon: Obsidyen 7. gün ödülüyle veya ownedThemes ile sahiplenilir', () => {
  const unlocked = buildCollection({
    ownedThemes: ['night'],
    obsidianUnlocked: true,
    themeId: 'obsidian',
  });
  assert.equal(unlocked.ownedCount, 2);
  assert.equal(unlocked.slots.find((s) => s.id === 'obsidian')?.status, 'equipped');

  const viaList = buildCollection({
    ownedThemes: ['night', 'obsidian'],
    obsidianUnlocked: false,
    themeId: 'night',
  });
  assert.equal(viaList.slots.find((s) => s.id === 'obsidian')?.owned, true);
  assert.equal(viaList.ownedCount, 2);
});

test('Koleksiyon: bozuk/eksik girdi güvenli ve tema sırası korunur', () => {
  const c = buildCollection({ ownedThemes: [], obsidianUnlocked: false, themeId: 'marble' });
  assert.equal(c.ownedCount, 1); // Gece varsayılan olarak yine sahipli
  assert.equal(c.slots.find((s) => s.id === 'night')?.status, 'owned');
  // Sahip olunmayan tema "kullanımda" gösterilmez.
  assert.equal(c.slots.find((s) => s.id === 'marble')?.equipped, false);
  assert.equal(c.slots.find((s) => s.id === 'marble')?.status, 'locked');

  const night = THEMES.find((t) => t.id === 'night')!;
  assert.equal(isThemeOwned(night, [], false), true);
  assert.equal(unlockKindOf(night), 'default');
});

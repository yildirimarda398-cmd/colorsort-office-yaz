import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blockedNameRoots,
  exactBlockedNames,
  validateDisplayName,
} from '../game/nameFilter';

test('geçerli takma adlar kabul edilir', () => {
  for (const name of ['Yaren', 'Oyuncu', 'Player_1', 'Clean_Name', 'Deniz123']) {
    assert.equal(validateDisplayName(name).valid, true, name);
  }
});

test('uzunluk ve karakter kuralları uygulanır', () => {
  assert.deepEqual(validateDisplayName('ab'), { valid: false, reason: 'length' });
  assert.deepEqual(validateDisplayName('a'.repeat(17)), { valid: false, reason: 'length' });
  assert.deepEqual(validateDisplayName('Merhaba Dunya'), { valid: false, reason: 'charset' });
  assert.deepEqual(validateDisplayName('bad!name'), { valid: false, reason: 'charset' });
});

test('Türkçe ve İngilizce küfür kökleri engellenir', () => {
  for (const name of ['amcık', 'AMCIK', 'sürtük', 'surtuk', 'salak', 'o_c']) {
    assert.deepEqual(validateDisplayName(name), { valid: false, reason: 'blocked' }, name);
  }
  assert.equal(validateDisplayName('fucking').valid, false);
  assert.equal(validateDisplayName('s.i.k').valid, false); // önce charset
});

test('sunucu SQL listesiyle aynı kökler üretilir', () => {
  const roots = blockedNameRoots();
  for (const r of ['amcik', 'surtuk', 'pust', 'godos', 'kancik', 'gerizekali', 'fucking', 'asshole']) {
    assert.ok(roots.includes(r), `eksik kök: ${r}`);
  }
  // 'yarr' kökü tekrar sadeleştirmesi olmadan korunur; "Yaren" yanlışlıkla engellenmez.
  assert.ok(roots.includes('yarr'));
  assert.ok(!roots.includes('yar'));
  assert.deepEqual(exactBlockedNames().sort(), ['amq', 'aq', 'kys', 'mal', 'oc', 'pic', 'sex', 'wtf']);
});

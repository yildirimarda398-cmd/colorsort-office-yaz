import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_AD_UNIT_IDS,
  isTestAdUnitId,
  isValidAdUnitId,
  resolveAdUnitIds,
  testAdUnitId,
} from '../game/adUnits';

test('test birim ID’leri platforma göre farklıdır (iOS rewarded Android ID’si değil)', () => {
  assert.equal(testAdUnitId('ios', 'rewarded'), TEST_AD_UNIT_IDS.ios.rewarded);
  assert.equal(testAdUnitId('android', 'rewarded'), TEST_AD_UNIT_IDS.android.rewarded);
  assert.notEqual(TEST_AD_UNIT_IDS.ios.rewarded, TEST_AD_UNIT_IDS.android.rewarded);

  // Eski hata: iOS'ta Android rewarded test ID'si kullanılıyordu.
  assert.notEqual(testAdUnitId('ios', 'rewarded'), 'ca-app-pub-3940256099942544/5224354917');
  assert.equal(testAdUnitId('ios', 'rewarded'), 'ca-app-pub-3940256099942544/1712485313');

  assert.equal(testAdUnitId('ios', 'interstitial'), TEST_AD_UNIT_IDS.ios.interstitial);
  assert.equal(testAdUnitId('android', 'interstitial'), TEST_AD_UNIT_IDS.android.interstitial);
  assert.notEqual(testAdUnitId('ios', 'interstitial'), 'ca-app-pub-3940256099942544/1033173712');
  assert.equal(testAdUnitId('ios', 'interstitial'), 'ca-app-pub-3940256099942544/4411468910');
});

test('bilinmeyen web platformunda iOS test ID’sine düşer', () => {
  assert.equal(testAdUnitId('web', 'rewarded'), TEST_AD_UNIT_IDS.ios.rewarded);
  assert.equal(testAdUnitId(undefined, 'interstitial'), TEST_AD_UNIT_IDS.ios.interstitial);
});

test('resolveAdUnitIds env verilmişse onu kullanır, boşsa platform test ID’sine düşer', () => {
  const real = {
    rewarded: 'ca-app-pub-1111111111111111/1111111111',
    rewardedContinue: 'ca-app-pub-2222222222222222/2222222222',
    interstitial: 'ca-app-pub-3333333333333333/3333333333',
  };
  const ios = resolveAdUnitIds(real, 'ios');
  assert.deepEqual(ios, real);

  const androidEmpty = resolveAdUnitIds({}, 'android');
  assert.deepEqual(androidEmpty, {
    rewarded: TEST_AD_UNIT_IDS.android.rewarded,
    rewardedContinue: TEST_AD_UNIT_IDS.android.rewarded,
    interstitial: TEST_AD_UNIT_IDS.android.interstitial,
  });

  const iosContinueOnly = resolveAdUnitIds(
    { rewarded: real.rewarded, rewardedContinue: '', interstitial: '  ' },
    'ios'
  );
  assert.equal(iosContinueOnly.rewardedContinue, real.rewarded);
  assert.equal(iosContinueOnly.interstitial, TEST_AD_UNIT_IDS.ios.interstitial);

  const trims = resolveAdUnitIds({ rewarded: `  ${real.rewarded}  ` }, 'ios');
  assert.equal(trims.rewarded, real.rewarded);
});

test('isTestAdUnitId her iki platformun test ID’lerini tanır', () => {
  assert.equal(isTestAdUnitId(TEST_AD_UNIT_IDS.ios.rewarded), true);
  assert.equal(isTestAdUnitId(TEST_AD_UNIT_IDS.ios.interstitial), true);
  assert.equal(isTestAdUnitId(TEST_AD_UNIT_IDS.android.rewarded), true);
  assert.equal(isTestAdUnitId(TEST_AD_UNIT_IDS.android.interstitial), true);
  assert.equal(isTestAdUnitId('ca-app-pub-1111111111111111/1111111111'), false);
});

test('isValidAdUnitId boş/bozuk/yanlış formatlı ID’leri reddeder', () => {
  assert.equal(isValidAdUnitId('ca-app-pub-1111111111111111/1111111111'), true);
  assert.equal(isValidAdUnitId('  ca-app-pub-1111111111111111/1111111111  '), true);
  assert.equal(isValidAdUnitId(TEST_AD_UNIT_IDS.ios.rewarded), true);
  assert.equal(isValidAdUnitId(''), false);
  assert.equal(isValidAdUnitId('   '), false);
  assert.equal(isValidAdUnitId('abc'), false);
  assert.equal(isValidAdUnitId('ca-app-pub-123'), false);
  assert.equal(isValidAdUnitId('https://admob.google.com/123/456'), false);
  assert.equal(isValidAdUnitId(null), false);
  assert.equal(isValidAdUnitId(undefined), false);
  assert.equal(isValidAdUnitId(12345), false);
});

test('resolveAdUnitIds boş/yanlış formatlı env değerlerini yok sayıp güvenli test ID’sine düşer', () => {
  const real = 'ca-app-pub-1111111111111111/1111111111';
  const ios = resolveAdUnitIds(
    { rewarded: 'bozuk-id', rewardedContinue: '   ', interstitial: 'not-a-unit' },
    'ios'
  );
  assert.deepEqual(ios, {
    rewarded: TEST_AD_UNIT_IDS.ios.rewarded,
    rewardedContinue: TEST_AD_UNIT_IDS.ios.rewarded,
    interstitial: TEST_AD_UNIT_IDS.ios.interstitial,
  });
  // rewarded geçerli, rewardedContinue bozuk → rewarded'a düşer.
  const iosMixed = resolveAdUnitIds({ rewarded: real, rewardedContinue: 'xyz' }, 'ios');
  assert.equal(iosMixed.rewarded, real);
  assert.equal(iosMixed.rewardedContinue, real);

  const android = resolveAdUnitIds({ rewarded: 'ca-app-pub-abc/def', interstitial: '' }, 'android');
  assert.equal(android.rewarded, TEST_AD_UNIT_IDS.android.rewarded);
  assert.equal(android.interstitial, TEST_AD_UNIT_IDS.android.interstitial);
});

test('resolveAdUnitIds yanlış platforma ait test ID’sini doğru platform test ID’sine düzeltir', () => {
  // iOS'ta Android rewarded test ID'si → iOS test ID'sine düşer.
  const ios = resolveAdUnitIds(
    {
      rewarded: TEST_AD_UNIT_IDS.android.rewarded,
      rewardedContinue: TEST_AD_UNIT_IDS.android.rewarded,
      interstitial: TEST_AD_UNIT_IDS.android.interstitial,
    },
    'ios'
  );
  assert.deepEqual(ios, {
    rewarded: TEST_AD_UNIT_IDS.ios.rewarded,
    rewardedContinue: TEST_AD_UNIT_IDS.ios.rewarded,
    interstitial: TEST_AD_UNIT_IDS.ios.interstitial,
  });

  // Android'de iOS interstitial test ID'si → Android test ID'sine düşer.
  const android = resolveAdUnitIds({ interstitial: TEST_AD_UNIT_IDS.ios.interstitial }, 'android');
  assert.equal(android.interstitial, TEST_AD_UNIT_IDS.android.interstitial);
  // Doğru platformun kendi test ID'si kabul edilir.
  const same = resolveAdUnitIds({ interstitial: TEST_AD_UNIT_IDS.android.interstitial }, 'android');
  assert.equal(same.interstitial, TEST_AD_UNIT_IDS.android.interstitial);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_AD_UNIT_IDS,
  isTestAdUnitId,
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

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canRequestAdUnit,
  canShowAnyAds,
  canShowInterstitial,
  shouldGrantReward,
} from '../game/adPolicy';
import { TEST_AD_UNIT_IDS } from '../game/adUnits';

test('Ödül politikası: sahte/fallback/başarısız sonuçlar asla ödül vermez', () => {
  // Yalnızca gerçekten rewarded=true ve fallback olmayan sonuç ödül verir.
  assert.equal(shouldGrantReward({ rewarded: true }), true);
  assert.equal(shouldGrantReward({ rewarded: true, fallback: false }), true);

  assert.equal(shouldGrantReward({ rewarded: false, fallback: true, reason: 'not_loaded' }), false);
  assert.equal(shouldGrantReward({ rewarded: false, fallback: true, reason: 'timeout' }), false);
  assert.equal(shouldGrantReward({ rewarded: false, fallback: true, reason: 'error' }), false);
  assert.equal(shouldGrantReward({ rewarded: false, fallback: true, reason: 'disabled' }), false);
  assert.equal(shouldGrantReward({ rewarded: false, fallback: false, reason: 'closed_early' }), false);
  assert.equal(shouldGrantReward({ rewarded: false, fallback: false, reason: 'busy' }), false);
  assert.equal(shouldGrantReward({ rewarded: false }), false);
  // rewarded=true gelse bile fallback=true ise sahte kabul edilir.
  assert.equal(shouldGrantReward({ rewarded: true, fallback: true }), false);
  assert.equal(shouldGrantReward(null), false);
  assert.equal(shouldGrantReward(undefined), false);
});

test('Reklamları Kaldır aktifken hiçbir reklam türü gösterilemez', () => {
  assert.equal(canShowAnyAds(true, false), true);
  assert.equal(canShowAnyAds(true, true), false);
  assert.equal(canShowAnyAds(false, false), false);
  assert.equal(canShowAnyAds(false, true), false);
});

test('Geçiş reklamı politikası: removeAds / eşik / cooldown kontrolleri', () => {
  const base = {
    featureEnabled: true,
    removeAds: false,
    level: 5,
    now: 1_000_000,
    lastShownAt: 0,
    cooldownMs: 180_000,
    minLevel: 3,
  };
  assert.equal(canShowInterstitial(base), true);
  // Reklamları Kaldır aktif → asla.
  assert.equal(canShowInterstitial({ ...base, removeAds: true }), false);
  assert.equal(canShowInterstitial({ ...base, featureEnabled: false }), false);
  // Seviye eşiği.
  assert.equal(canShowInterstitial({ ...base, level: 2 }), false);
  assert.equal(canShowInterstitial({ ...base, level: 3 }), true);
  assert.equal(canShowInterstitial({ ...base, level: Number.NaN }), false);
  // Cooldown.
  assert.equal(canShowInterstitial({ ...base, lastShownAt: base.now - 179_999 }), false);
  assert.equal(canShowInterstitial({ ...base, lastShownAt: base.now - 180_000 }), true);
  assert.equal(canShowInterstitial({ ...base, now: Number.NaN }), false);
});

test('Birim ID isteği: boş/yanlış ID, kapalı özellik veya removeAds → istek yok', () => {
  const real = 'ca-app-pub-1111111111111111/1111111111';
  assert.equal(canRequestAdUnit(real), true);
  assert.equal(canRequestAdUnit(TEST_AD_UNIT_IDS.ios.rewarded), true);
  assert.equal(canRequestAdUnit(real, { featureEnabled: true, removeAds: false }), true);
  assert.equal(canRequestAdUnit(real, { featureEnabled: true, removeAds: true }), false);
  assert.equal(canRequestAdUnit(real, { featureEnabled: false, removeAds: false }), false);
  assert.equal(canRequestAdUnit('', {}), false);
  assert.equal(canRequestAdUnit('gecersiz', {}), false);
  assert.equal(canRequestAdUnit(null), false);
  assert.equal(canRequestAdUnit(undefined), false);
});

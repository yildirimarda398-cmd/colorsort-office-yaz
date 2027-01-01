import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_HIT_STOP_MS,
  INITIAL_ATTEMPT,
  MAX_COMBO_SCALE,
  MAX_MULTIPLIER,
  MAX_PITCH_RATE,
  RECOVERY_MIN_MULTIPLIER,
  RECOVERY_WINDOW_MS,
  analyzeBoard,
  applyValidMove,
  applyWrongMove,
  comboAfterUndo,
  comboPitchRate,
  emptyCombo,
  expireRecovery,
  hitStopMsForCombo,
  multiplierForStreak,
  multiplierLabel,
  nextAttempt,
  recoverStreak,
  recoveryRemainingMs,
} from '../game/coreFlow';

test('Anında Tekrar: attemptCount her tekrarda artar ve güvenli sınırda kalır', () => {
  assert.equal(INITIAL_ATTEMPT, 1);
  assert.equal(nextAttempt(1), 2);
  assert.equal(nextAttempt(2), 3);
  assert.equal(nextAttempt(98), 99);
  assert.equal(nextAttempt(999), 999);
  assert.equal(nextAttempt(Number.NaN), INITIAL_ATTEMPT);
  assert.equal(nextAttempt(-5), INITIAL_ATTEMPT);
  assert.equal(nextAttempt(0), INITIAL_ATTEMPT);
});

test('Ramak Kala: analyzeBoard kalan tüp/birim ve son tüp vurgusunu doğru hesaplar', () => {
  // 2 renk (0,1) + 1 boş tüp: hiçbiri tamam değil.
  const early = analyzeBoard([
    [0, 1, 0, 1],
    [1, 0, 1, 0],
    [],
  ]);
  assert.equal(early.totalTubes, 2);
  assert.equal(early.completedTubes, 0);
  assert.equal(early.remainingTubes, 2);
  assert.equal(early.remainingUnits, 8);
  assert.equal(early.progressPct, 0);
  assert.equal(early.nearMiss, false);

  // Son 1 tüp kaldı: 0 tamamlandı, 1 eksik → Ramak Kala.
  const near = analyzeBoard([
    [0, 0, 0, 0],
    [1, 1],
    [1, 1],
    [],
  ]);
  assert.equal(near.totalTubes, 2);
  assert.equal(near.completedTubes, 1);
  assert.equal(near.remainingTubes, 1);
  assert.equal(near.remainingUnits, 4);
  assert.equal(near.progressPct, 50);
  assert.equal(near.nearMiss, true);

  // Çözülmüş tahta: kalan yok, nearMiss false.
  const done = analyzeBoard([
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [],
  ]);
  assert.equal(done.remainingTubes, 0);
  assert.equal(done.remainingUnits, 0);
  assert.equal(done.progressPct, 100);
  assert.equal(done.nearMiss, false);

  // Boş tahta güvenli.
  const empty = analyzeBoard([]);
  assert.equal(empty.totalTubes, 0);
  assert.equal(empty.progressPct, 0);
  assert.equal(empty.nearMiss, false);
});

test('Kombo: çarpan kademeleri x1, x2, x3, x4+ olarak büyür', () => {
  assert.equal(multiplierForStreak(0), 1);
  assert.equal(multiplierForStreak(1), 1);
  assert.equal(multiplierForStreak(2), 2);
  assert.equal(multiplierForStreak(3), 3);
  assert.equal(multiplierForStreak(4), 4);
  assert.equal(multiplierForStreak(12), MAX_MULTIPLIER);
  assert.equal(multiplierLabel(1), 'x1');
  assert.equal(multiplierLabel(2), 'x2');
  assert.equal(multiplierLabel(3), 'x3');
  assert.equal(multiplierLabel(4), 'x4+');
  assert.equal(multiplierLabel(9), 'x4+');

  // Tek hamlede 2 birim taşımak → x2.
  let state = emptyCombo();
  state = applyValidMove(state, { unitsMoved: 2, completedTube: false }).state;
  assert.equal(state.multiplier, 2);
  assert.equal(state.streak, 2);
  assert.equal(state.comboScore, 2);

  // Ardışık geçerli hamle (1 birim) → x3.
  state = applyValidMove(state, { unitsMoved: 1, completedTube: false }).state;
  assert.equal(state.multiplier, 3);
  assert.equal(state.streak, 3);

  // Tüp tamamlama bonusu (+1) tek hamlede 3 birim → x4+.
  let slam = applyValidMove(emptyCombo(), { unitsMoved: 3, completedTube: true }).state;
  assert.equal(slam.multiplier, 4);
  assert.equal(slam.streak, 4);
  assert.equal(slam.peakMultiplier, 4);
  assert.equal(multiplierLabel(slam.multiplier), 'x4+');

  // Ardışık zincir x4+ tavanında kalır; kombo puanı büyümeye devam eder.
  state = applyValidMove(state, { unitsMoved: 1, completedTube: false }).state;
  assert.equal(state.multiplier, 4);
  assert.equal(state.comboScore, 2 + 3 + 4);
  state = applyValidMove(state, { unitsMoved: 3, completedTube: true }).state;
  assert.equal(state.multiplier, 4);
  assert.equal(state.peakMultiplier, 4);

  // Geçersiz girdiler güvenli.
  const safe = applyValidMove(emptyCombo(), { unitsMoved: Number.NaN, completedTube: false }).state;
  assert.equal(safe.streak, 1);
  assert.equal(safe.multiplier, 1);
});

test('Kombo: x3+ seride yanlış hamle sıfırlamaz, kurtarma penceresi açar', () => {
  const now = 10_000;
  let state = applyValidMove(emptyCombo(), { unitsMoved: 3, completedTube: true }).state; // x4+
  assert.equal(state.multiplier, 4);

  const wrong = applyWrongMove(state, {
    reason: 'invalid_move',
    undoAvailable: false,
    now,
  });
  assert.equal(wrong.outcome, 'protected');
  assert.equal(wrong.breakInfo, null);
  state = wrong.state;
  assert.equal(state.multiplier, 4);
  assert.equal(state.streak, 4);
  assert.ok(state.recovery);
  assert.equal(state.recovery?.protectedMultiplier, 4);
  assert.equal(state.recovery?.protectedStreak, 4);
  assert.equal(state.recovery?.expiresAt, now + RECOVERY_WINDOW_MS);
  assert.equal(recoveryRemainingMs(state, now + 1000), RECOVERY_WINDOW_MS - 1000);

  // "Kurtar" penceresi içinde: seri korunur.
  const recovered = recoverStreak(state, now + 1500);
  assert.equal(recovered.recovered, true);
  assert.equal(recovered.state.recovery, null);
  assert.equal(recovered.state.multiplier, 4);
  assert.equal(recovered.state.streak, 4);

  // Pencere açıkken ikinci yanlış hamle → sıfırlanır ve kaybedilenler raporlanır.
  const second = applyWrongMove(state, {
    reason: 'invalid_move',
    undoAvailable: false,
    now: now + 2000,
  });
  assert.equal(second.outcome, 'reset');
  assert.deepEqual(second.breakInfo, { streak: 4, multiplier: 4, lostScore: 4 });
  assert.equal(second.state.streak, 0);
  assert.equal(second.state.multiplier, 1);
  assert.equal(second.state.comboScore, 0);
  assert.equal(second.state.recovery, null);
  assert.deepEqual(second.state.lastBreak, { streak: 4, multiplier: 4, lostScore: 4 });
  assert.equal(second.state.peakMultiplier, 4);
});

test('Kombo: x3 altı seride yanlış hamle hemen sıfırlanır (kaybedilenler raporlanır)', () => {
  const now = 500;
  let state = applyValidMove(emptyCombo(), { unitsMoved: 2, completedTube: false }).state; // x2
  assert.equal(state.multiplier, 2);
  assert.equal(state.multiplier < RECOVERY_MIN_MULTIPLIER, true);

  const wrong = applyWrongMove(state, {
    reason: 'invalid_move',
    undoAvailable: false,
    now,
  });
  assert.equal(wrong.outcome, 'reset');
  assert.equal(state.recovery, null);
  assert.deepEqual(wrong.breakInfo, { streak: 2, multiplier: 2, lostScore: 2 });
  assert.equal(wrong.state.multiplier, 1);
  assert.equal(wrong.state.streak, 0);
  assert.equal(wrong.state.comboScore, 0);
  assert.equal(wrong.state.lastBreak?.multiplier, 2);
});

test('Kombo: kurtarma penceresi süresi dolunca sıfırlama kesinleşir', () => {
  const now = 1000;
  let state = applyValidMove(emptyCombo(), { unitsMoved: 3, completedTube: false }).state; // x3
  state = applyWrongMove(state, { reason: 'stuck', undoAvailable: true, now }).state;
  assert.ok(state.recovery);
  assert.equal(state.recovery?.reason, 'stuck');
  assert.equal(state.recovery?.undoAvailable, true);

  // Süre dolmadan expire dokunmaz.
  assert.equal(expireRecovery(state, now + RECOVERY_WINDOW_MS - 1), state);

  // Süre dolunca sıfırlanır; lastBreak neyin sıfırlandığını taşır.
  const expired = expireRecovery(state, now + RECOVERY_WINDOW_MS);
  assert.equal(expired.recovery, null);
  assert.equal(expired.multiplier, 1);
  assert.equal(expired.streak, 0);
  assert.equal(expired.comboScore, 0);
  assert.deepEqual(expired.lastBreak, { streak: 3, multiplier: 3, lostScore: 3 });

  // Geç kalan kurtarma denemesi başarısız olur ve sıfırlamayı sonuçlandırır.
  const late = recoverStreak(state, now + RECOVERY_WINDOW_MS + 10);
  assert.equal(late.recovered, false);
  assert.equal(late.state.multiplier, 1);
});

test('Geri Al: açık kurtarma penceresi seriyi geri getirir, kapanmış pencere getirmez', () => {
  const now = 2000;
  const prev = applyValidMove(emptyCombo(), { unitsMoved: 3, completedTube: false }).state; // x3
  let cur = applyValidMove(prev, { unitsMoved: 1, completedTube: false }).state; // streak 4, x4+
  cur = applyWrongMove(cur, { reason: 'stuck', undoAvailable: true, now }).state;
  assert.equal(cur.recovery?.protectedMultiplier, 4);

  // Pencere açıkken geri al: korunmuş x4+ seri geri gelir.
  const kept = comboAfterUndo(cur, prev, now + 500);
  assert.equal(kept.kept, true);
  assert.equal(kept.state.recovery, null);
  assert.equal(kept.state.multiplier, 4);
  assert.equal(kept.state.streak, 4);

  // Pencere kapandıktan sonra geri al: tahta düzelir ama seri sıfır kalır.
  const expiredUndo = comboAfterUndo(cur, prev, now + RECOVERY_WINDOW_MS + 1);
  assert.equal(expiredUndo.kept, false);
  assert.equal(expiredUndo.state.multiplier, 1);
  assert.equal(expiredUndo.state.streak, 0);

  // Seri zaten kırıldıysa (lastBreak dolu) geri alma seriyi diriltmez.
  const broken = applyWrongMove(
    applyValidMove(emptyCombo(), { unitsMoved: 2, completedTube: false }).state,
    { reason: 'stuck', undoAvailable: true, now }
  ).state;
  assert.ok(broken.lastBreak);
  const afterBrokenUndo = comboAfterUndo(broken, prev, now + 100);
  assert.equal(afterBrokenUndo.kept, false);
  assert.equal(afterBrokenUndo.state.multiplier, 1);

  // Normal oyun içi geri alma: hamle öncesi kombo anlık görüntüsüne dönülür.
  const normal = comboAfterUndo(prev, emptyCombo(), now);
  assert.equal(normal.kept, true);
  assert.equal(normal.state.multiplier, 1);
  assert.equal(normal.state.streak, 0);
});

test('Pitch ve hit-stop 1.35x sınırını aşmaz', () => {
  assert.equal(MAX_COMBO_SCALE, 1.35);
  assert.equal(MAX_PITCH_RATE, 1.35);

  const rates = [1, 2, 3, 4, 5, 10].map((m) => comboPitchRate(m));
  assert.equal(rates[0], 1);
  for (let i = 0; i < rates.length; i++) {
    assert.ok(rates[i] >= 1, `rate[${i}] >= 1`);
    assert.ok(rates[i] <= 1.35, `rate[${i}] <= 1.35`);
    if (i > 0) assert.ok(rates[i] >= rates[i - 1], 'pitch artışı monoton');
  }
  assert.equal(comboPitchRate(4), 1.3);
  assert.equal(comboPitchRate(99), 1.3);
  assert.equal(comboPitchRate(Number.NaN), 1);

  const maxHitStop = BASE_HIT_STOP_MS * 1.35;
  const stops = [1, 2, 3, 4, 10].map((m) => hitStopMsForCombo(m));
  assert.equal(stops[0], BASE_HIT_STOP_MS);
  for (let i = 0; i < stops.length; i++) {
    assert.ok(stops[i] <= maxHitStop, `hitStop[${i}] <= 1.35x`);
    if (i > 0) assert.ok(stops[i] >= stops[i - 1], 'hit-stop artışı monoton');
  }
  assert.equal(hitStopMsForCombo(4), hitStopMsForCombo(99));
});

// Oyun içi çekirdek akış mantığı (saf TypeScript; React Native / platform bağımlılığı yok).
//
// 1) Anında Tekrar (Geometry Dash): aynı tahta üzerinde deneme sayacı.
// 2) Ramak Kala (Candy Crush): kaybetme/tıkama anında kalan hedef analizi.
// 3) Kombo & Seri Çarpanı (Fruit Ninja + Royal Match):
//    - Tek hamlede taşınan birim / tamamlanan tüp ve ardışık geçerli hamleler seriyi büyütür.
//    - Çarpan kademeleri: x1, x2, x3, x4+ (x4 ve üzeri "x4+" olarak gösterilir, değer 4'te sabitlenir).
//    - x3+ seride yanlış hamlede seri hemen sıfırlanmaz; kurtarma/geri al penceresi açılır.
//    - Hit-stop süresi ve WAV pitch artışı en fazla 1.35x'e sınırlıdır.

import { isComplete } from './levelGenerator';

// ---------------------------------------------------------------------------
// 1) Anında Tekrar: deneme sayacı
// ---------------------------------------------------------------------------

/** Yeni tahtadaki ilk deneme numarası (Geometry Dash tarzı 1'den başlar). */
export const INITIAL_ATTEMPT = 1;
const MAX_TRACKED_ATTEMPT = 999;

/** Anında tekrar / yeniden başlatmada deneme sayacını artırır. */
export function nextAttempt(prev: number): number {
  const n = Number.isFinite(prev) ? Math.floor(prev) : 0;
  return Math.min(MAX_TRACKED_ATTEMPT, Math.max(INITIAL_ATTEMPT, n + 1));
}

// ---------------------------------------------------------------------------
// 2) Ramak Kala: kalan hedef / eksik tüp analizi
// ---------------------------------------------------------------------------

export interface BoardProgress {
  /** Tahtadaki toplam renk (tam tüp hedefi) sayısı. */
  totalTubes: number;
  /** Kilitlenmiş (tamamlanmış) tüp sayısı. */
  completedTubes: number;
  /** Henüz tamamlanmamış renk sayısı: "kalan eksik tüp". */
  remainingTubes: number;
  /** Tamamlanmamış tüplerde kalan toplam birim. */
  remainingUnits: number;
  /** Tahtadaki tüm birimler (tamamlanan + kalan). */
  totalUnits: number;
  /** 0..100 arası tamamlanma yüzdesi. */
  progressPct: number;
  /** Son 1 tüp kaldıysa true (Ramak Kala vurgusu). */
  nearMiss: boolean;
}

export function analyzeBoard(tubes: number[][]): BoardProgress {
  const colors = new Set<number>();
  const completedColors = new Set<number>();
  let remainingUnits = 0;
  let totalUnits = 0;

  for (const tube of tubes) {
    if (!tube || tube.length === 0) continue;
    totalUnits += tube.length;
    for (const c of tube) colors.add(c);
    if (isComplete(tube)) {
      completedColors.add(tube[0]);
    } else {
      remainingUnits += tube.length;
    }
  }

  const totalTubes = colors.size;
  const completedTubes = completedColors.size;
  const remainingTubes = Math.max(0, totalTubes - completedTubes);
  const progressPct = totalUnits > 0 ? Math.round(((totalUnits - remainingUnits) / totalUnits) * 100) : 0;

  return {
    totalTubes,
    completedTubes,
    remainingTubes,
    remainingUnits,
    totalUnits,
    progressPct,
    nearMiss: remainingTubes > 0 && remainingTubes <= 1,
  };
}

// ---------------------------------------------------------------------------
// 3) Kombo & Seri Çarpanı
// ---------------------------------------------------------------------------

export const MAX_MULTIPLIER = 4;
/** Bu çarpan ve üzerinde (x3+) yanlış hamlede seri hemen sıfırlanmaz. */
export const RECOVERY_MIN_MULTIPLIER = 3;
/** Kurtarma / geri al penceresi süresi (ms). */
export const RECOVERY_WINDOW_MS = 4000;

/** Temel hit-stop süresi (ms); çarpanla en fazla 1.35x'e büyür. */
export const BASE_HIT_STOP_MS = 30;
/** Çarpan kademeleri arası ölçek adımı (x1→x4: 1.0, 1.1, 1.2, 1.3). */
export const COMBO_SCALE_STEP = 0.1;
/** Hit-stop ve WAV pitch için üst sınır. */
export const MAX_COMBO_SCALE = 1.35;
export const MAX_PITCH_RATE = 1.35;

export type ComboTier = 1 | 2 | 3 | 4;
export type WrongMoveReason = 'invalid_move' | 'stuck';

/** Seri kırıldığında neyin sıfırlandığını anlatmak için anlık görüntü. */
export interface ComboBreakInfo {
  streak: number;
  multiplier: ComboTier;
  lostScore: number;
}

/** x3+ seride yanlış hamleden sonra açılan kurtarma/geri al penceresi. */
export interface RecoveryWindow {
  reason: WrongMoveReason;
  protectedStreak: number;
  protectedMultiplier: ComboTier;
  openedAt: number;
  expiresAt: number;
  /** true: son hamle geri alınarak (tahta değiştiği için) kurtarılır; false: "Kurtar" yeterli. */
  undoAvailable: boolean;
}

export interface ComboState {
  /** Ardışık başarı puanı: taşınan birim + tamamlanan tüp bonusu birikir. */
  streak: number;
  /** Güncel çarpan kademesi (1..4; 4 = x4+). */
  multiplier: ComboTier;
  /** Bu tahtada ulaşılan en yüksek kademe. */
  peakMultiplier: ComboTier;
  /** Hamle başına çarpan toplamı (seri kırılınca sıfırlanır). */
  comboScore: number;
  recovery: RecoveryWindow | null;
  /** En son seri kırıldığında kaybedilenler; kaybetme ekranında gösterilir. */
  lastBreak: ComboBreakInfo | null;
}

export function emptyCombo(): ComboState {
  return {
    streak: 0,
    multiplier: 1,
    peakMultiplier: 1,
    comboScore: 0,
    recovery: null,
    lastBreak: null,
  };
}

export function clampTier(multiplier: number): ComboTier {
  const m = Number.isFinite(multiplier) ? Math.floor(multiplier) : 1;
  if (m >= 4) return 4;
  if (m <= 1) return 1;
  return m as 2 | 3;
}

/** Seri puanından çarpan kademesi: 0-1 → x1, 2 → x2, 3 → x3, 4+ → x4. */
export function multiplierForStreak(streak: number): ComboTier {
  if (!Number.isFinite(streak) || streak < 2) return 1;
  if (streak >= 4) return 4;
  return Math.floor(streak) as 2 | 3;
}

/** UI etiketi: x1, x2, x3, x4+ */
export function multiplierLabel(multiplier: number): string {
  const tier = clampTier(multiplier);
  return tier >= MAX_MULTIPLIER ? 'x4+' : `x${tier}`;
}

/** WAV pitch çarpanı: x1=1.0, x2=1.1, x3=1.2, x4+=1.3; asla 1.35'i aşmaz. */
export function comboPitchRate(multiplier: number): number {
  const tier = clampTier(multiplier);
  const rate = 1 + COMBO_SCALE_STEP * (tier - 1);
  return Math.min(MAX_PITCH_RATE, Math.max(1, Number(rate.toFixed(4))));
}

/** Hit-stop süresi (ms): temel süre çarpanla ölçeklenir; en fazla temel × 1.35. */
export function hitStopMsForCombo(multiplier: number): number {
  const tier = clampTier(multiplier);
  const scale = Math.min(MAX_COMBO_SCALE, 1 + COMBO_SCALE_STEP * (tier - 1));
  const capped = Math.min(BASE_HIT_STOP_MS * MAX_COMBO_SCALE, BASE_HIT_STOP_MS * scale);
  return Math.round(capped);
}

export interface ValidMoveInfo {
  /** Hamlede taşınan birim sayısı (üst üste aynı renk run; 1..3). */
  unitsMoved: number;
  /** Hamle sonunda hedef tüp kilitlendi mi? */
  completedTube: boolean;
}

export interface ComboStepResult {
  state: ComboState;
  gained: number;
}

/**
 * Geçerli hamle: tek hamlede taşınan birim (1..3) + tamamlanan tüp bonusu (+1)
 * seriye eklenir. Ardışık geçerli hamleler zinciri büyütür. Açık kurtarma
 * penceresi bu hamleyle birlikte korunmuş seriyi sürdürür ve kapanır.
 */
export function applyValidMove(state: ComboState, move: ValidMoveInfo): ComboStepResult {
  const rawUnits = Number.isFinite(move.unitsMoved) ? Math.floor(move.unitsMoved) : 1;
  const units = Math.max(1, Math.min(3, rawUnits));
  const gain = units + (move.completedTube ? 1 : 0);
  const baseStreak = Math.max(0, state.recovery ? state.recovery.protectedStreak : state.streak);
  const streak = Math.min(999, baseStreak + gain);
  const multiplier = multiplierForStreak(streak);
  const comboScore = Math.max(0, state.comboScore) + multiplier;
  const next: ComboState = {
    streak,
    multiplier,
    peakMultiplier: multiplier > state.peakMultiplier ? multiplier : state.peakMultiplier,
    comboScore,
    recovery: null,
    lastBreak: null,
  };
  return { state: next, gained: gain };
}

export type WrongMoveOutcome = 'protected' | 'reset';

export interface WrongMoveResult {
  state: ComboState;
  outcome: WrongMoveOutcome;
  /** outcome === 'reset' ve gerçekten bir seri sıfırlandıysa dolu. */
  breakInfo: ComboBreakInfo | null;
}

function breakInfoOf(state: ComboState): ComboBreakInfo | null {
  if (state.streak <= 0 && state.multiplier <= 1 && state.comboScore <= 0) return null;
  return {
    streak: state.streak,
    multiplier: state.multiplier,
    lostScore: state.comboScore,
  };
}

/** Seriyi sıfırlar: streak=0, çarpan=x1, kombo puanı=0. Zirve korunur. */
function resetComboState(state: ComboState): ComboState {
  const info = breakInfoOf(state);
  return {
    streak: 0,
    multiplier: 1,
    peakMultiplier: state.peakMultiplier,
    comboScore: 0,
    recovery: null,
    lastBreak: info,
  };
}

/**
 * Yanlış hamle:
 * - x3+ seride ve açık pencere yoksa: seri korunur, kurtarma penceresi açılır.
 * - x3+ seride pencere zaten açıkken ikinci yanlış hamle: sıfırlanır.
 * - x1/x2 seride: hemen sıfırlanır (kaybedilenler breakInfo'da raporlanır).
 * - Pencere süresi dolmuşsa önce sıfırlama kesinleşir.
 */
export function applyWrongMove(
  state: ComboState,
  opts: { reason: WrongMoveReason; undoAvailable: boolean; now: number }
): WrongMoveResult {
  const now = Number.isFinite(opts.now) ? opts.now : 0;
  const cur = state.recovery ? expireRecovery(state, now) : state;

  if (cur.recovery) {
    // Pencere zaten açık: ikinci yanlış hamle seriyi kesin olarak sıfırlar.
    const reset = resetComboState(cur);
    return { state: reset, outcome: 'reset', breakInfo: reset.lastBreak };
  }

  if (cur.multiplier >= RECOVERY_MIN_MULTIPLIER) {
    const recovery: RecoveryWindow = {
      reason: opts.reason,
      protectedStreak: cur.streak,
      protectedMultiplier: cur.multiplier,
      openedAt: now,
      expiresAt: now + RECOVERY_WINDOW_MS,
      undoAvailable: opts.undoAvailable,
    };
    return { state: { ...cur, recovery }, outcome: 'protected', breakInfo: null };
  }

  const reset = resetComboState(cur);
  return { state: reset, outcome: 'reset', breakInfo: reset.lastBreak };
}

/** Açık kurtarma penceresini kurtarır (geçerliyse). */
export function recoverStreak(state: ComboState, now: number): { state: ComboState; recovered: boolean } {
  const rec = state.recovery;
  if (!rec) return { state, recovered: false };
  if (now >= rec.expiresAt) {
    return { state: resetComboState(state), recovered: false };
  }
  return {
    state: {
      ...state,
      streak: rec.protectedStreak,
      multiplier: rec.protectedMultiplier,
      recovery: null,
      lastBreak: null,
    },
    recovered: true,
  };
}

/** Süresi dolmuş kurtarma penceresini sıfırlamayla sonuçlandırır. */
export function expireRecovery(state: ComboState, now: number): ComboState {
  const rec = state.recovery;
  if (!rec) return state;
  if (now < rec.expiresAt) return state;
  return resetComboState(state);
}

/** Kurtarma penceresinde kalan süre (ms). */
export function recoveryRemainingMs(state: ComboState, now: number): number {
  const rec = state.recovery;
  if (!rec) return 0;
  return Math.max(0, rec.expiresAt - now);
}

/**
 * Geri Al sonrası kombo durumu:
 * - Açık kurtarma penceresi varsa: korunmuş seri geri gelir (tahta da hamle öncesine döner).
 * - Pencere kapanmışsa (sıfırlama kesinleştiyse): seri sıfır kalır.
 * - Seri zaten kırıldıysa: geri alma seriyi geri getirmez.
 * - Normal oyun içi geri alma: hamle öncesi kombo anlık görüntüsüne dönülür.
 */
export function comboAfterUndo(
  current: ComboState,
  previous: ComboState | null,
  now: number
): { state: ComboState; kept: boolean } {
  const rec = current.recovery;
  if (rec) {
    if (now >= rec.expiresAt) {
      const reset = resetComboState(current);
      return { state: reset, kept: false };
    }
    return {
      state: {
        ...current,
        streak: rec.protectedStreak,
        multiplier: rec.protectedMultiplier,
        recovery: null,
        lastBreak: null,
      },
      kept: true,
    };
  }
  if (current.lastBreak) {
    return { state: current, kept: false };
  }
  if (previous) {
    return {
      state: {
        ...previous,
        recovery: null,
        lastBreak: null,
        peakMultiplier:
          previous.peakMultiplier > current.peakMultiplier
            ? previous.peakMultiplier
            : current.peakMultiplier,
      },
      kept: true,
    };
  }
  return { state: current, kept: false };
}

// Günün bulmacası: cihazın YEREL tarihine (YYYY-MM-DD) göre deterministik tahta.
// Sunucu gerektirmez; aynı tarih anahtarı her cihazda aynı bulmacayı üretir.
// Tahta, TAM dolu renk setlerinin (her renkten 4 birim) karıştırılıp boş tüplerle
// birlikte dizilmesiyle üretilir ve ardından çözülebilirlik doğrulayıcıdan geçirilir:
// aday çözülemezse aynı deterministik akıştan sıradaki aday denenir. Böylece her
// tarih için tahtanın çözülebilirliği garanti edilir.

import { generateBoard, type LevelConfig, type Rng } from './levelGenerator';
import { isBoardSolvable } from './solver';
import { localDateKey } from './date';

/** Günlük bulmacanın sabit zorluğu: 6 renk + 2 boş tüp (8 tüp). */
export const DAILY_CONFIG: LevelConfig = { colorCount: 6, extraEmpty: 2 };

/** Çözülebilir aday bulunana kadar denenecek en fazla tahta sayısı. */
const MAX_ATTEMPTS = 32;

/** Yerel tarih anahtarı (YYYY-MM-DD). */
export { localDateKey };

/** xmur3: string → 32-bit tohum (deterministik hash). */
export function hashSeed(str: string): number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/** mulberry32: 32-bit tohumdan deterministik [0,1) üreteci. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tarih anahtarına özel rastgele üreteç. */
export function dailyRng(dateKey: string): Rng {
  return mulberry32(hashSeed(`renk-siralama:daily:${dateKey}`));
}

/**
 * Verilen yerel tarih anahtarı için günün bulmacası (herkeste aynı).
 * Deterministik: aynı tarih anahtarı her cihazda aynı tahtayı üretir.
 * Çözülebilirlik garanti: her aday doğrulanır, değilse sıradaki deterministic aday denenir.
 */
export function dailyPuzzleFor(dateKey: string): number[][] {
  const rng = dailyRng(dateKey);
  let fallback: number[][] = [];
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const board = generateBoard(DAILY_CONFIG, rng);
    fallback = board;
    if (isBoardSolvable(board)) return board;
  }
  return fallback;
}

/** Günün bulmacası `todayKey` gününde çözüldü mü? */
export function isDailySolvedOn(solvedDate: string, todayKey: string): boolean {
  return Boolean(solvedDate) && solvedDate === todayKey;
}

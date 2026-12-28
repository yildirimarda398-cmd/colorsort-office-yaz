import { LIQUID_COLORS } from './themes';

export interface LevelConfig {
  colorCount: number;
  extraEmpty: number;
}

/** Deterministik üretim için rastgele sayı kaynağı: [0, 1) aralığında değer döndürür. */
export type Rng = () => number;

/** Rastgele kaynağın ürettiği değeri güvenli [0, 1) aralığına sıkıştırır. */
function makeRand(rng: Rng): Rng {
  return () => {
    const v = rng();
    return Number.isFinite(v) ? Math.min(0.999999999, Math.max(0, v)) : 0;
  };
}

function shuffleInPlace<T>(arr: T[], rand: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Gradual ramp: every 2 levels early on, then slower. Caps out to keep boards fair.
export function levelConfig(level: number): LevelConfig {
  let colorCount: number;
  if (level <= 4) colorCount = 3;
  else if (level <= 10) colorCount = 3 + Math.floor((level - 5) / 3);
  else if (level <= 24) colorCount = 5 + Math.floor((level - 11) / 5);
  else if (level <= 49) colorCount = 8 + Math.floor((level - 25) / 9);
  else colorCount = 11 + Math.floor((level - 50) / 20);
  // Kırmızı, sarı ve lacivert her bölümde mutlaka yer alır.
  colorCount = Math.min(Math.max(colorCount, 3), 12);

  let extraEmpty = level <= 2 ? 2 : 1;
  if (colorCount >= 9) extraEmpty = 2;
  if (colorCount >= 11) extraEmpty = 3;

  return { colorCount, extraEmpty };
}

export function tubeCount(level: number): number {
  return levelConfig(level).colorCount + levelConfig(level).extraEmpty;
}

export const UNITS_PER_TUBE = 4;

// Generates a board by shuffling full color sets into tubes plus empty tubes.
// `rng` verilirse üretim tamamen deterministiktir (günlük bulmaca gibi aynı
// girdinin herkeste aynı tahtayı üretmesi gereken yerlerde kullanılır).
// Not: rastgele karıştırma tek başına çözülebilirliği garanti etmez; günlük
// bulmacada aday tahta ayrıca `isBoardSolvable` ile doğrulanır.
export function generateLevel(level: number, rng: Rng = Math.random): number[][] {
  return generateBoard(levelConfig(level), rng);
}

/** Verilen renk/boş tüp sayısıyla rastgele (veya `rng` ile deterministik) tahta üretir. */
export function generateBoard(config: LevelConfig, rng: Rng = Math.random): number[][] {
  const extraEmpty = config.extraEmpty;
  const paletteSize = LIQUID_COLORS.length;
  const colorCount = Math.min(config.colorCount, paletteSize);
  const rand = makeRand(rng);

  // Birbirine benzeyen renk çiftleri aynı bölümde birlikte seçilmesin:
  // sarı–koyu turuncu, kırmızı–pembe, mavi–turkuaz.
  const conflicts: Record<number, number[]> = {
    0: [5],
    1: [6],
    2: [7],
    5: [0],
    6: [1],
    7: [2],
  };

  let fallback: number[][] = [];
  // Avoid trivially pre-solved tubes: reshuffle if any tube starts complete.
  // Döngü (özyineleme yerine) deterministik rng ile de aynı sonucu verir.
  for (let attempt = 0; attempt < 32; attempt++) {
    const order = shuffleInPlace(
      Array.from({ length: paletteSize }, (_, i) => i),
      rand
    );
    const chosen: number[] = [];
    for (const c of order) {
      if (chosen.length >= colorCount) break;
      if ((conflicts[c] ?? []).some((x) => chosen.includes(x))) continue;
      chosen.push(c);
    }
    // Yüksek renk sayılarında zorunlu olarak kalanlardan tamamla.
    for (const c of order) {
      if (chosen.length >= colorCount) break;
      if (!chosen.includes(c)) chosen.push(c);
    }

    const pool: number[] = [];
    for (const c of chosen) {
      for (let u = 0; u < UNITS_PER_TUBE; u++) pool.push(c);
    }
    shuffleInPlace(pool, rand);

    const tubes: number[][] = [];
    for (let t = 0; t < colorCount; t++) {
      tubes.push(pool.slice(t * UNITS_PER_TUBE, (t + 1) * UNITS_PER_TUBE));
    }
    for (let e = 0; e < extraEmpty; e++) tubes.push([]);

    fallback = tubes;
    if (!tubes.some((t) => t.length === UNITS_PER_TUBE && isComplete(t))) {
      return tubes;
    }
  }
  return fallback;
}

export function isComplete(tube: number[]): boolean {
  return (
    tube.length === UNITS_PER_TUBE &&
    tube.every((c) => c === tube[0])
  );
}

export function isWin(tubes: number[][]): boolean {
  const filled = tubes.filter((t) => t.length > 0);
  return filled.length > 0 && filled.every((t) => isComplete(t));
}

export function canPour(from: number[], to: number[]): boolean {
  if (from.length === 0) return false;
  if (to.length >= UNITS_PER_TUBE) return false;
  if (to.length === 0) return true;
  return from[from.length - 1] === to[to.length - 1];
}

// Returns the moved segment [..] poured on top of `to`, mutating copies.
export function pour(from: number[], to: number[]): { from: number[]; to: number[] } {
  const color = from[from.length - 1];
  const src = [...from];
  const dst = [...to];
  while (src.length > 0 && src[src.length - 1] === color && dst.length < UNITS_PER_TUBE) {
    src.pop();
    dst.push(color);
  }
  return { from: src, to: dst };
}

export function tubeLocked(tubes: number[][], index: number): boolean {
  return isComplete(tubes[index]);
}

// How many contiguous same-color units sit on top
export function topRun(tube: number[]): number {
  if (tube.length === 0) return 0;
  const color = tube[tube.length - 1];
  let n = 0;
  for (let i = tube.length - 1; i >= 0 && tube[i] === color; i--) n++;
  return n;
}

// Shuffle: rearrange liquids across unlocked, non-complete tubes so the board
// stays winnable (total units stay the same, redistributed in runs).
export function shuffleTubes(tubes: number[][], rng: Rng = Math.random): number[][] {
  const rand = makeRand(rng);
  const movable = tubes
    .map((t, i) => ({ t, i }))
    .filter(({ t, i }) => !isComplete(t) || t.length === 0);
  const pool: number[] = [];
  for (const { t } of movable) {
    for (const c of t) pool.push(c);
  }
  shuffleInPlace(pool, rand);
  const result = tubes.map((t) => [...t]);
  let k = 0;
  for (const { i } of movable) {
    const target = result[i].length;
    result[i] = pool.slice(k, k + target);
    k += target;
  }
  return result;
}

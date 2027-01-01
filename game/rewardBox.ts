// Şeffaf Ödül Kutusu + Garanti (pity) Sayacı — saf mantık (Genshin Impact tarzı).
// - Tüm ödül oranları ağırlıklarla açıkça tanımlıdır; gizli oran yoktur (toplam %100).
// - Garanti eşiği: art arda REWARD_BOX_PITY_THRESHOLD açılışta nadir veya üzeri ödül
//   çıkmazsa o açılış garanti nadir ödül verir.
// - Erken sıfırlama: garanti dolmadan nadir ödül çıkarsa sayaç hemen 0'a döner.
// - Sayaç ve toplam açılış sayısı kalıcıdır (storage: rewardBoxPity / rewardBoxOpens).

export const REWARD_BOX_COST = 30;
export const REWARD_BOX_PITY_THRESHOLD = 10;
export const REWARD_BOX_GUARANTEE_REWARD_ID = 'box_rare';

export type BoxRarity = 'common' | 'rare' | 'grand';

export interface BoxRewardDef {
  id: string;
  coins: number;
  /** Oran yüzdesi (0..100); havuz toplamı 100 olmalıdır. */
  weight: number;
  rarity: BoxRarity;
  /** Nadir veya üzeri mi? Garanti sayacını sıfırlar ve garanti kapsamına girer. */
  isRare: boolean;
}

/** Açık oran tablosu (yüzde = weight). Toplam 100. */
export const REWARD_BOX_POOL: BoxRewardDef[] = [
  { id: 'box_small', coins: 10, weight: 45, rarity: 'common', isRare: false },
  { id: 'box_mid', coins: 20, weight: 30, rarity: 'common', isRare: false },
  { id: 'box_large', coins: 40, weight: 15, rarity: 'common', isRare: false },
  { id: 'box_rare', coins: 90, weight: 8, rarity: 'rare', isRare: true },
  { id: 'box_grand', coins: 200, weight: 2, rarity: 'grand', isRare: true },
];

export interface RewardBoxState {
  /** Son nadir ödülden bu yana yapılan nadir olmayan açılış sayısı (0..eşik-1). */
  pity: number;
  /** Toplam açılış sayısı (şeffaflık/istatistik). */
  totalOpens: number;
}

export function defaultRewardBoxState(): RewardBoxState {
  return { pity: 0, totalOpens: 0 };
}

function safeInt(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
}

export function normalizeRewardBoxState(
  raw: Partial<Record<keyof RewardBoxState, unknown>> | null | undefined
): RewardBoxState {
  const r = raw && typeof raw === 'object' ? raw : {};
  const pity = Math.min(REWARD_BOX_PITY_THRESHOLD - 1, safeInt(r.pity, 0));
  return { pity, totalOpens: safeInt(r.totalOpens, 0) };
}

export interface BoxOddsEntry {
  id: string;
  coins: number;
  rarity: BoxRarity;
  /** Görünen yüzde (0..100). */
  percent: number;
  isRare: boolean;
}

/** Şeffaf oran tablosu: her ödülün yüzdesi ve nadirliği. */
export function getRewardBoxOdds(): BoxOddsEntry[] {
  return REWARD_BOX_POOL.map((r) => ({
    id: r.id,
    coins: r.coins,
    rarity: r.rarity,
    percent: r.weight,
    isRare: r.isRare,
  }));
}

/** Oranların toplamı (test ve UI doğrulaması için; her zaman 100 olmalı). */
export function rewardBoxOddsTotal(): number {
  return REWARD_BOX_POOL.reduce((sum, r) => sum + r.weight, 0);
}

/** Açılış başına beklenen altın getirisi (şeffaflık için). */
export function rewardBoxExpectedCoins(): number {
  const total = rewardBoxOddsTotal();
  if (total <= 0) return 0;
  const ev = REWARD_BOX_POOL.reduce((sum, r) => sum + r.coins * r.weight, 0) / total;
  return Math.round(ev * 100) / 100;
}

export interface RewardBoxOpenResult {
  reward: BoxRewardDef;
  /** Bu açılış garanti eşiği nedeniyle mi verildi? */
  guaranteed: boolean;
  /** Garanti dolmadan nadir ödül çıktı ve sayaç erken sıfırlandı mı? */
  pityResetEarly: boolean;
  pityBefore: number;
  pityAfter: number;
  /** Bir sonraki garantiye kalan açılış sayısı. */
  remainingToGuarantee: number;
  state: RewardBoxState;
}

function guaranteeReward(): BoxRewardDef {
  return (
    REWARD_BOX_POOL.find((r) => r.id === REWARD_BOX_GUARANTEE_REWARD_ID) ??
    REWARD_BOX_POOL.find((r) => r.isRare) ??
    REWARD_BOX_POOL[REWARD_BOX_POOL.length - 1]
  );
}

/**
 * Kutu açılışını çözer. `roll` [0,1) aralığında rastgele değerdir (test edilebilirlik için).
 * - Önce garanti kontrolü: pity + 1 >= eşik ise garanti nadir ödül verilir, sayaç 0'lanır.
 * - Aksi halde ağırlıklı çekiliş: nadir çıkarsa sayaç erken sıfırlanır, değilse 1 artar.
 * Girdi durumu değiştirilmez.
 */
export function rollRewardBox(state: RewardBoxState, roll: number): RewardBoxOpenResult {
  const normalized = normalizeRewardBoxState(state);
  const pityBefore = normalized.pity;
  const totalOpens = normalized.totalOpens + 1;
  const r = Number.isFinite(roll) ? Math.min(0.999999999, Math.max(0, roll)) : 0;

  // 1) Garanti eşiği.
  if (pityBefore + 1 >= REWARD_BOX_PITY_THRESHOLD) {
    const reward = guaranteeReward();
    return {
      reward,
      guaranteed: true,
      pityResetEarly: false,
      pityBefore,
      pityAfter: 0,
      remainingToGuarantee: REWARD_BOX_PITY_THRESHOLD,
      state: { pity: 0, totalOpens },
    };
  }

  // 2) Ağırlıklı çekiliş (yüzdeler doğrudan ağırlıktır).
  const total = rewardBoxOddsTotal();
  const target = r * total;
  let cumulative = 0;
  let picked = REWARD_BOX_POOL[REWARD_BOX_POOL.length - 1];
  for (const item of REWARD_BOX_POOL) {
    cumulative += item.weight;
    if (target < cumulative) {
      picked = item;
      break;
    }
  }

  if (picked.isRare) {
    // Erken sıfırlama: garanti dolmadan nadir ödül çıktı.
    return {
      reward: picked,
      guaranteed: false,
      pityResetEarly: pityBefore > 0,
      pityBefore,
      pityAfter: 0,
      remainingToGuarantee: REWARD_BOX_PITY_THRESHOLD,
      state: { pity: 0, totalOpens },
    };
  }

  const pityAfter = pityBefore + 1;
  return {
    reward: picked,
    guaranteed: false,
    pityResetEarly: false,
    pityBefore,
    pityAfter,
    remainingToGuarantee: REWARD_BOX_PITY_THRESHOLD - pityAfter,
    state: { pity: pityAfter, totalOpens },
  };
}

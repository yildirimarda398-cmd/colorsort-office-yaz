// İlerleme Yolu / Sıradaki Ödül (Clash Royale tarzı) — saf hesaplama.
// 7 günlük giriş ödülü yolu: tamamlanan, sıradaki (kilitli önizleme) ve kilitli
// düğümler; sıradaki ödül her zaman görünürdür. Ödüller mevcut gerçek ödüllerle aynıdır.

export const DAY_REWARDS = [5, 8, 10, 12, 15, 20, 0] as const; // 7. gün Obsidyen temasını açar
export const LOGIN_REWARD_DAYS = DAY_REWARDS.length;
export const OBSIDIAN_REWARD_DAY = 7;

export type RoadNodeState = 'claimed' | 'next' | 'locked';

export interface LoginRoadNode {
  day: number;
  coins: number;
  /** 7. gün: Obsidyen teması (altın yerine tema ödülü). */
  themeId: 'obsidian' | null;
  state: RoadNodeState;
  /** Sıradaki düğüm bugün hemen alınabiliyor mu? */
  claimableNow: boolean;
}

export interface LoginRewardRoad {
  nodes: LoginRoadNode[];
  next: LoginRoadNode | null;
  claimedCount: number;
  total: number;
  progressPct: number;
}

export interface LoginRewardRoadInput {
  loginStreak: number;
  canClaimToday: boolean;
}

/**
 * Yol düğümlerini üretir:
 * - day <= loginStreak → claimed
 * - day === loginStreak + 1 → next (kilitli önizleme; canClaimToday ise şimdi alınabilir)
 * - diğerleri → locked (sıradaki ödül görünür, sonrakiler kilitli)
 */
export function buildLoginRewardRoad(input: LoginRewardRoadInput): LoginRewardRoad {
  const streakRaw = Number.isFinite(input.loginStreak) ? Math.floor(input.loginStreak) : 0;
  const streak = Math.max(0, Math.min(LOGIN_REWARD_DAYS, streakRaw));
  const canClaimToday = input.canClaimToday === true;
  const nextDay = streak + 1;

  const nodes: LoginRoadNode[] = DAY_REWARDS.map((coins, i) => {
    const day = i + 1;
    const claimed = day <= streak;
    const isNext = !claimed && day === nextDay;
    return {
      day,
      coins,
      themeId: day === OBSIDIAN_REWARD_DAY ? 'obsidian' : null,
      state: claimed ? 'claimed' : isNext ? 'next' : 'locked',
      claimableNow: isNext && canClaimToday,
    };
  });

  const claimedCount = nodes.filter((n) => n.state === 'claimed').length;
  const next = nodes.find((n) => n.state === 'next') ?? null;
  return {
    nodes,
    next,
    claimedCount,
    total: LOGIN_REWARD_DAYS,
    progressPct: Math.round((claimedCount / LOGIN_REWARD_DAYS) * 100),
  };
}

/** Düğümün kısa ödül açıklaması için anahtar (altın miktarı veya tema adı). */
export function roadNodeRewardTextKey(node: LoginRoadNode): string {
  return node.themeId === 'obsidian' ? 'themeObsidian' : 'loginRoadCoinsReward';
}

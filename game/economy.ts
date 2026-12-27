import AsyncStorage from '@react-native-async-storage/async-storage';

const CLAIMED_LEVELS_KEY = 'claimed_level_rewards_v1';

export interface EconomyConfig {
  defaultLevelReward: number;
  milestoneStep: number;
  milestoneBonus: number;
  replayReward: number;
  premiumRewardMultiplier: number;
  maxDailyRewardedAds: number;
  rewardedAdGems: number;
}

export const ECONOMY_CONFIG: EconomyConfig = {
  defaultLevelReward: 3,        // Eskiden şişkinse 3-5 bandına çek
  milestoneStep: 5,             // Her 5. bölümde ekstra bonus
  milestoneBonus: 5,
  replayReward: 0,              // Eski bölümü tekrar geçince bedava elmas yok
  premiumRewardMultiplier: 1.5, // Abonelik farkı (küsürat yuvarlanır)
  maxDailyRewardedAds: 3,
  rewardedAdGems: 4,
};

export async function getClaimedLevels(): Promise<number[]> {
  const raw = await AsyncStorage.getItem(CLAIMED_LEVELS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function calculateLevelClearReward(
  level: number,
  options?: { isPremium?: boolean; markAsClaimed?: boolean }
): Promise<{ reward: number; isFirstClear: boolean }> {
  const claimed = await getClaimedLevels();
  const isFirstClear = !claimed.includes(level);

  let base = isFirstClear ? ECONOMY_CONFIG.defaultLevelReward : ECONOMY_CONFIG.replayReward;
  if (isFirstClear && level > 0 && level % ECONOMY_CONFIG.milestoneStep === 0) {
    base += ECONOMY_CONFIG.milestoneBonus;
  }

  const multiplier = options?.isPremium ? ECONOMY_CONFIG.premiumRewardMultiplier : 1;
  const reward = Math.max(0, Math.round(base * multiplier));

  if (isFirstClear && (options?.markAsClaimed ?? true)) {
    const updated = Array.from(new Set([...claimed, level]));
    await AsyncStorage.setItem(CLAIMED_LEVELS_KEY, JSON.stringify(updated));
  }

  return { reward, isFirstClear };
}
export async function awardLevelClearGems(params: {
  currentLevel: number;
  isSubscribed: boolean;
  addGems: (amount: number) => void | Promise<void>;
}): Promise<number> {
  const { reward } = await calculateLevelClearReward(params.currentLevel, {
    isPremium: Boolean(params.isSubscribed),
    markAsClaimed: true,
  });

  if (reward > 0) {
    await params.addGems(reward);
  }

  return reward;
}
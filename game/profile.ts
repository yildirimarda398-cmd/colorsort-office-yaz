import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeDisplayName } from './nameFilter';
import { generateLeagueToken, isValidLeagueToken } from './leagueToken';

const KEYS = {
  userId: 'csp.profile.userId',
  displayName: 'csp.profile.displayName',
  displayNameNormalized: 'csp.profile.displayNameNormalized',
  countryCode: 'csp.profile.countryCode',
  // Lig RPC'lerinde bu cihazı yetkilendiren rastgele token (yalnızca cihazda tutulur).
  leagueSecret: 'csp.profile.leagueSecret',
};

let leagueSecretCache: string | null = null;

export interface PlayerProfile {
  userId: string;
  displayName: string;
  displayNameNormalized: string;
  countryCode: string; // ISO 3166-1 alpha-2, örn. TR, US
}

export const DEFAULT_COUNTRY = 'TR';

export const COUNTRIES: { code: string; flag: string; label: string }[] = [
  { code: 'TR', flag: '🇹🇷', label: 'Türkiye' },
  { code: 'US', flag: '🇺🇸', label: 'USA' },
  { code: 'DE', flag: '🇩🇪', label: 'Germany' },
  { code: 'JP', flag: '🇯🇵', label: 'Japan' },
  { code: 'BR', flag: '🇧🇷', label: 'Brazil' },
  { code: 'GB', flag: '🇬🇧', label: 'UK' },
  { code: 'FR', flag: '🇫🇷', label: 'France' },
  { code: 'KR', flag: '🇰🇷', label: 'Korea' },
];

export function flagForCountry(code: string): string {
  return COUNTRIES.find((c) => c.code === code)?.flag ?? '🏳️';
}

function makeUserId(): string {
  return `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function getProfile(): Promise<PlayerProfile> {
  let userId = '';
  let displayName = '';
  let countryCode = '';
  try {
    const [savedUserId, savedDisplayName, savedCountryCode] = await Promise.all([
      AsyncStorage.getItem(KEYS.userId),
      AsyncStorage.getItem(KEYS.displayName),
      AsyncStorage.getItem(KEYS.countryCode),
    ]);
    userId = savedUserId ?? '';
    displayName = savedDisplayName ?? '';
    countryCode = savedCountryCode ?? '';
  } catch {
    // storage unavailable: fall back to transient profile
  }
  const profile: PlayerProfile = {
    userId: userId || makeUserId(),
    displayName: displayName || '',
    displayNameNormalized: normalizeDisplayName(displayName || ''),
    countryCode: countryCode || DEFAULT_COUNTRY,
  };
  if (!userId) {
    try {
      await AsyncStorage.setItem(KEYS.userId, profile.userId);
    } catch {
      // ignore
    }
  }
  return profile;
}

export async function clearProfile(): Promise<void> {
  leagueSecretCache = null;
  try {
    await AsyncStorage.multiRemove([
      KEYS.userId,
      KEYS.displayName,
      KEYS.displayNameNormalized,
      KEYS.countryCode,
      KEYS.leagueSecret,
    ]);
  } catch {
    // ignore
  }
}

/**
 * Bu cihazın lig yetki token'ını döndürür (yoksa üretip cihazda saklar).
 * Sunucu yalnızca hash'ini tutar; token ağ dışında hiçbir yere yazılmaz.
 */
export async function getLeagueSecret(): Promise<string> {
  if (leagueSecretCache) return leagueSecretCache;
  let saved = '';
  try {
    saved = (await AsyncStorage.getItem(KEYS.leagueSecret)) ?? '';
  } catch {
    saved = '';
  }
  if (isValidLeagueToken(saved)) {
    leagueSecretCache = saved;
    return saved;
  }
  const next = generateLeagueToken();
  try {
    await AsyncStorage.setItem(KEYS.leagueSecret, next);
  } catch {
    // depolama yoksa oturumluk token bellekte kalır
  }
  leagueSecretCache = next;
  return next;
}

export async function saveProfile(input: { displayName: string; countryCode?: string }): Promise<PlayerProfile> {
  const current = await getProfile();
  const next: PlayerProfile = {
    userId: current.userId,
    displayName: input.displayName.trim().slice(0, 24),
    displayNameNormalized: normalizeDisplayName(input.displayName.trim().slice(0, 24)),
    countryCode: input.countryCode || current.countryCode || DEFAULT_COUNTRY,
  };
  try {
    await AsyncStorage.multiSet([
      [KEYS.displayName, next.displayName],
      [KEYS.displayNameNormalized, next.displayNameNormalized],
      [KEYS.countryCode, next.countryCode],
      [KEYS.userId, next.userId],
    ]);
  } catch {
    // ignore
  }
  return next;
}

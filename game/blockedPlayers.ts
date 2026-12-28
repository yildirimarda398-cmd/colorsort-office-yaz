// Yerel engellenen oyuncular listesi (UGC moderasyonu).
// Engellenen oyuncular lig tablosunda gösterilmez; liste cihazda tutulur ve
// "Verilerimi Sil" (AsyncStorage.clear) ile birlikte silinir.

import AsyncStorage from '@react-native-async-storage/async-storage';

export const BLOCKED_PLAYERS_KEY = '@renk_siralama_blocked_players_v1';

export async function getBlockedPlayers(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(BLOCKED_PLAYERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.length > 0)
      : [];
  } catch {
    return [];
  }
}

export async function blockPlayer(playerId: string): Promise<string[]> {
  const cur = await getBlockedPlayers();
  if (!playerId || cur.includes(playerId)) return cur;
  const next = [...cur, playerId];
  try {
    await AsyncStorage.setItem(BLOCKED_PLAYERS_KEY, JSON.stringify(next));
  } catch (e) {
    console.warn('[league] engellenen oyuncu kaydedilemedi:', e);
  }
  return next;
}

export async function clearBlockedPlayers(): Promise<void> {
  try {
    await AsyncStorage.removeItem(BLOCKED_PLAYERS_KEY);
  } catch (e) {
    console.warn('[league] engellenen oyuncular temizlenemedi:', e);
  }
}

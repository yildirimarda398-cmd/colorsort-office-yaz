// Haftalık lig / sıralama mantığı.
// Sahte/bot oyuncu ÜRETİLMEZ: çevrimiçi lig bağlı değilken tablo yalnızca
// kullanıcının kendi puanını gösterir; açıkken gerçek sunucu satırları ile
// kullanıcının yerel satırı birleştirilir.

import { validateDisplayName } from './nameFilter';

export type TierId = 'bronze' | 'silver' | 'gold' | 'diamond';

export const TIER_ORDER: TierId[] = ['bronze', 'silver', 'gold', 'diamond'];
export const PROMOTION_SPOTS = 3;
export const DEMOTION_SPOTS = 3;
export const BOARD_SIZE = 1; // sahte oyuncu yok: yalnızca kullanıcı

const TIER_COLORS: Record<TierId, string> = {
  bronze: '#CD7F32',
  silver: '#CBD5E1',
  gold: '#FACC15',
  diamond: '#38BDF8',
};

export interface BoardEntry {
  id: string;
  name: string;
  flag: string;
  cups: number;
  isUser: boolean;
  rank: number;
}

export type Zone = 'up' | 'down' | 'safe';

export function normalizeTier(t: string): TierId {
  return (TIER_ORDER as string[]).includes(t) ? (t as TierId) : 'bronze';
}

export function tierColor(t: TierId): string {
  return TIER_COLORS[t];
}

function startOfWeek(d: Date): Date {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = (s.getDay() + 6) % 7; // Pazartesi = 0
  s.setDate(s.getDate() - offset);
  return s;
}

/** Haftanın başlangıç günü (pazartesi) YYYY-MM-DD anahtarı */
export function weekKey(d: Date = new Date()): string {
  const s = startOfWeek(d);
  return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, '0')}-${String(s.getDate()).padStart(2, '0')}`;
}

/** Haftanın ne kadarı geçti (0..1) */
export function weekProgress(d: Date = new Date()): number {
  const s = startOfWeek(d);
  const e = new Date(s);
  e.setDate(s.getDate() + 7);
  return Math.max(0, Math.min(1, (d.getTime() - s.getTime()) / (e.getTime() - s.getTime())));
}

/** Yeni sezonun başlayacağı an (gelecek pazartesi 00:00) */
export function weekEndsAt(d: Date = new Date()): Date {
  const s = startOfWeek(d);
  const e = new Date(s);
  e.setDate(s.getDate() + 7);
  return e;
}

/** Yerel tablo: bot/rakip yok, yalnızca kullanıcının kendi satırı. */
export function buildBoard(
  _tier: TierId,
  _wk: string,
  userCups: number,
  progress: number
): BoardEntry[] {
  void _tier;
  void _wk;
  void progress;
  return [
    {
      id: 'user',
      name: '',
      flag: '🇹🇷',
      cups: Math.max(0, Number.isFinite(userCups) ? userCups : 0),
      isUser: true,
      rank: 1,
    },
  ];
}

/** Bir satırın bölgesi (yükseliş / düşüş / güvende) */
export function zoneOf(tier: TierId, rank: number, total: number = BOARD_SIZE): Zone {
  const idx = TIER_ORDER.indexOf(tier);
  if (idx < TIER_ORDER.length - 1 && rank <= PROMOTION_SPOTS) return 'up';
  if (idx > 0 && rank > total - DEMOTION_SPOTS) return 'down';
  return 'safe';
}

/**
 * Sezon dönümü: çevrimiçi lig bağlı değilken karşılaştırılacak gerçek oyuncu
 * listesi yoktur; oyuncunun ligi korunur.
 */
export function rolloverTier(prevTier: TierId, _prevWeek: string, _prevCups: number): TierId {
  void _prevWeek;
  void _prevCups;
  return prevTier;
}

// ---- Canlı lig: sunucu satırları + yerel kullanıcı satırı ----

/** Sunucudan (league_entries) gelen ham/haşlanmış satır. */
export interface ServerLeagueRow {
  playerId: string;
  displayName: string;
  weeklyScore: number;
  level?: number;
}

/** Kullanıcının cihazdaki yerel satırı. */
export interface LocalLeagueRow {
  playerId: string;
  displayName: string;
  weeklyScore: number;
  level?: number;
}

/** Ekranda gösterilen birleşik sıralama satırı. */
export interface LeagueBoardEntry {
  rank: number;
  playerId: string;
  displayName: string;
  weeklyScore: number;
  level: number;
  isUser: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Yerel profil kimliğini (uuid olmayabilir) sunucudaki uuid PK'ya çevirir.
 * Geçerli uuid aynen döner; diğer kimlikler deterministik olarak uuid v4 biçimine
 * hash'lenir (aynı oyuncu her zaman aynı satırı kullanır).
 */
export function toLeaguePlayerId(rawId: string): string {
  const s = (rawId || '').trim();
  if (UUID_RE.test(s)) return s.toLowerCase();
  const seeds = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  const bytes: number[] = [];
  for (let k = 0; k < 4; k++) {
    let h = seeds[k] >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= Math.imul(k + 1, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    for (let b = 0; b < 4; b++) bytes.push((h >>> (b * 8)) & 0xff);
  }
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  const version = ((parseInt(hex[12], 16) & 0x3) | 0x4).toString(16);
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${version}${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Sunucudan gelen takma ad geçerli mi? (küfür/uzunluk/karakter) */
export function isValidLeagueName(name: string): boolean {
  return validateDisplayName(name).valid;
}

function safeScore(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

function safeLevel(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1;
}

/** Geçersiz isimli sunucu satırlarını gizler (yerine 'Oyuncu' yazar). */
function cleanName(name: unknown, lang: 'tr' | 'en' = 'tr'): string {
  const n = typeof name === 'string' ? name.trim() : '';
  if (n && isValidLeagueName(n)) return n;
  return lang === 'tr' ? 'Oyuncu' : 'Player';
}

/**
 * Gerçek sunucu satırlarıyla kullanıcının yerel satırını birleştirir.
 * Bot üretmez; sunucuda kullanıcı yoksa yerel satırı ekler, varsa ikisinden
 * yüksek olan skoru kullanır. Sıra: skor azalan, eşitlikte kullanıcı önde.
 */
export function buildLeagueBoard(
  serverRows: ServerLeagueRow[],
  local: LocalLeagueRow | null,
  options?: { maxRows?: number; lang?: 'tr' | 'en'; blockedIds?: string[] }
): LeagueBoardEntry[] {
  const maxRows = Math.max(1, Math.floor(options?.maxRows ?? 50));
  const lang = options?.lang ?? 'tr';
  const localId = local ? toLeaguePlayerId(local.playerId) : '';
  const blocked = new Set(
    (Array.isArray(options?.blockedIds) ? options?.blockedIds ?? [] : [])
      .map((id) => String(id).trim().toLowerCase())
      .filter(Boolean)
  );
  const byId = new Map<string, LeagueBoardEntry>();

  for (const r of Array.isArray(serverRows) ? serverRows : []) {
    if (!r) continue;
    const pid = typeof r.playerId === 'string' ? r.playerId.trim().toLowerCase() : '';
    if (!UUID_RE.test(pid)) continue;
    // Kullanıcının engellediği oyuncular listede gösterilmez (kendi satırı hariç).
    if (blocked.has(pid) && pid !== localId) continue;
    const score = safeScore(r.weeklyScore);
    const existing = byId.get(pid);
    if (existing) {
      if (score > existing.weeklyScore) existing.weeklyScore = score;
      existing.level = Math.max(existing.level, safeLevel(r.level));
      continue;
    }
    byId.set(pid, {
      rank: 0,
      playerId: pid,
      displayName: cleanName(r.displayName, lang),
      weeklyScore: score,
      level: safeLevel(r.level),
      isUser: pid === localId,
    });
  }

  if (local) {
    const score = safeScore(local.weeklyScore);
    const existing = byId.get(localId);
    if (existing) {
      existing.isUser = true;
      existing.weeklyScore = Math.max(existing.weeklyScore, score);
      existing.level = Math.max(existing.level, safeLevel(local.level));
      if (existing.displayName === 'Oyuncu' || existing.displayName === 'Player') {
        existing.displayName = cleanName(local.displayName, lang);
      }
    } else {
      byId.set(localId, {
        rank: 0,
        playerId: localId,
        displayName: cleanName(local.displayName, lang),
        weeklyScore: score,
        level: safeLevel(local.level),
        isUser: true,
      });
    }
  }

  const list = Array.from(byId.values());
  list.sort((a, b) => {
    if (b.weeklyScore !== a.weeklyScore) return b.weeklyScore - a.weeklyScore;
    if (a.isUser !== b.isUser) return a.isUser ? -1 : 1;
    return a.playerId < b.playerId ? -1 : 1;
  });
  return list.slice(0, maxRows).map((e, i) => ({ ...e, rank: i + 1 }));
}

// Liderlik tablosu servis katmanı.
// EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY tanımlıysa Supabase REST
// tablosuna bağlanır; tanımlı değilse sessizce deterministik yerel (mock) adapter'a düşer.

import { weekKey, toLeaguePlayerId } from './league';
import { validateDisplayName } from './nameFilter';
import { flagForCountry, getLeagueSecret, type PlayerProfile } from './profile';
import { isValidLeagueToken } from './leagueToken';

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  countryCode: string;
  score: number;
  rank: number;
  isUser: boolean;
}

export interface LeaderboardQuery {
  weekKey: string;
  userId: string;
  displayName: string;
  countryCode: string;
  score: number;
  tier?: string;
}

export interface UpsertProfileInput {
  userId: string;
  weekKey: string;
  displayName: string;
  displayNameNormalized: string;
  countryCode: string;
}

export interface LeaderboardAdapter {
  /** Haftalık sıralamayı döndürür (kullanıcı dahil, rank sıralı). */
  fetchWeek(query: LeaderboardQuery, limit?: number): Promise<LeaderboardEntry[]>;
  /** Kullanıcının puanını haftalık tabloya gönderir. */
  submitScore(query: LeaderboardQuery): Promise<void>;
  /** Profil + haftalık satırı upsert eder. */
  upsertProfile?(input: UpsertProfileInput): Promise<void>;
  /** Seviye puanını RPC üzerinden ekler (doğrudan score ezmez). */
  submitLevelScore?(input: {
    userId: string;
    weekKey: string;
    level: number;
    score: number;
  }): Promise<void>;
}

/** Supabase 23505 (unique violation) karşılığı kullanıcıya gösterilebilir hata. */
export class NameTakenError extends Error {
  code = '23505';
  constructor() {
    super('Bu isim zaten alınmış');
    this.name = 'NameTakenError';
  }
}

const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Canlı lig bayrağı: varsayılan KAPALI; yalnızca açıkça 'true' ise çalışır. */
export const ENABLE_LIVE_LEAGUE: boolean =
  process.env.EXPO_PUBLIC_ENABLE_LIVE_LEAGUE === 'true';

/** Gerçek (çevrimiçi) liderlik tablosu bu build'de bağlı mı? */
export const isOnlineLeagueAvailable = ENABLE_LIVE_LEAGUE && isSupabaseConfigured;

function supabaseHeaders(): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
  };
}

async function supaRequest(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${SUPABASE_URL}${path}`, {
    // Önbellekten bayat hata/yanıt dönmesin; her istek taze gitsin.
    cache: 'no-store',
    ...init,
    headers: { ...supabaseHeaders(), ...(init?.headers ?? {}) },
  });
}

function mapSupabaseError(status: number, body: string): never {
  if (status === 409 || body.includes('23505') || body.toLowerCase().includes('duplicate')) {
    throw new NameTakenError();
  }
  throw new Error(`Supabase error ${status}: ${body}`);
}

export function flagToCode(flag: string): string {
  const map: Record<string, string> = {
    '🇹🇷': 'TR', '🇺🇸': 'US', '🇯🇵': 'JP', '🇩🇪': 'DE', '🇧🇷': 'BR',
    '🇪🇸': 'ES', '🇫🇷': 'FR', '🇰🇷': 'KR', '🇮🇹': 'IT', '🇬🇧': 'GB',
  };
  return map[flag] ?? 'TR';
}

/**
 * Çevrimiçi lig (Supabase) yapılandırılmadığında kullanılır.
 * Başka oyuncu varmış gibi görünen bot satırı ÜRETMEZ: yalnızca kullanıcının kendi
 * yerel puanını döndürür. Ekranda "çevrimiçi lig yakında" notuyla birlikte gösterilir.
 */
export const localLeaderboardAdapter: LeaderboardAdapter = {
  async fetchWeek(query) {
    return [
      {
        userId: query.userId || 'user',
        displayName: query.displayName || 'Sen',
        countryCode: query.countryCode || 'TR',
        score: Math.max(0, Number.isFinite(query.score) ? query.score : 0),
        rank: 1,
        isUser: true,
      },
    ];
  },
  async submitScore() {
    // Yerel modda kayıt GameContext/storage üzerinden zaten tutuluyor.
  },
  async upsertProfile() {
    // Local modda profil game/profile.ts içinde AsyncStorage'a yazılıyor.
  },
  async submitLevelScore(queryInput) {
    // Local modda puan GameContext/storage üzerinden tutuluyor.
    void queryInput;
  },
};

interface SupabaseRow {
  user_id: string;
  week_key: string;
  display_name: string;
  display_name_normalized?: string;
  country_code: string;
  score: number;
  rank?: number;
}

/** Supabase REST adapter (slbistanli projesi, tablo: leaderboard_weekly). */
export const supabaseLeaderboardAdapter: LeaderboardAdapter = {
  async upsertProfile(input) {
    const res = await supaRequest('/rest/v1/leaderboard_weekly?on_conflict=user_id,week_key', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({
        user_id: input.userId,
        week_key: input.weekKey,
        display_name: input.displayName,
        display_name_normalized: input.displayNameNormalized,
        country_code: input.countryCode,
      }),
    });
    if (!res.ok) {
      mapSupabaseError(res.status, await res.text().catch(() => ''));
    }
  },

  async fetchWeek(query, limit = 100) {
    const wk = query.weekKey || weekKey();
    const qs =
      `/rest/v1/leaderboard_weekly?week_key=eq.${encodeURIComponent(wk)}` +
      `&select=user_id,week_key,display_name,country_code,score` +
      `&order=score.desc,user_id.asc&limit=${limit}`;
    const res = await supaRequest(qs, { method: 'GET' });
    if (!res.ok) {
      mapSupabaseError(res.status, await res.text().catch(() => ''));
    }
    const rows = (await res.json()) as SupabaseRow[];
    return rows.map((r, i) => ({
      userId: r.user_id,
      displayName: r.display_name,
      countryCode: r.country_code || 'TR',
      score: Number(r.score) || 0,
      rank: i + 1,
      isUser: r.user_id === query.userId,
    }));
  },

  async submitScore(query) {
    await this.upsertProfile?.({
      userId: query.userId,
      weekKey: query.weekKey,
      displayName: query.displayName,
      displayNameNormalized: query.displayName.trim().toLowerCase(),
      countryCode: query.countryCode,
    });
  },

  async submitLevelScore(input) {
    const res = await supaRequest('/rest/v1/rpc/submit_level_score', {
      method: 'POST',
      body: JSON.stringify({
        p_user_id: input.userId,
        p_week_key: input.weekKey,
        p_level: input.level,
        p_score: input.score,
      }),
    });
    if (!res.ok) {
      mapSupabaseError(res.status, await res.text().catch(() => ''));
    }
  },
};

let adapter: LeaderboardAdapter = isSupabaseConfigured
  ? supabaseLeaderboardAdapter
  : localLeaderboardAdapter;

export function setLeaderboardAdapter(next: LeaderboardAdapter): void {
  adapter = next;
}

export function queryFromProfile(
  profile: PlayerProfile,
  score: number,
  tier?: string,
  week?: string
): LeaderboardQuery {
  return {
    weekKey: week || weekKey(),
    userId: profile.userId,
    displayName: profile.displayName || 'Sen',
    countryCode: profile.countryCode || 'TR',
    score: Math.max(0, Number.isFinite(score) ? score : 0),
    tier,
  };
}

export async function upsertProfile(input: UpsertProfileInput): Promise<void> {
  if (!adapter.upsertProfile) return;
  try {
    await adapter.upsertProfile(input);
  } catch (e) {
    if (e instanceof NameTakenError) throw e;
    console.warn('Profil senkronize edilemedi:', e);
  }
}

export async function fetchLeaderboard(
  weekOrQuery: string | LeaderboardQuery,
  limit = 100
): Promise<LeaderboardEntry[]> {
  if (typeof weekOrQuery === 'string') {
    if (isSupabaseConfigured && adapter === supabaseLeaderboardAdapter) {
      return adapter.fetchWeek(
        {
          weekKey: weekOrQuery,
          userId: '',
          displayName: '',
          countryCode: 'TR',
          score: 0,
        },
        limit
      );
    }
    return localLeaderboardAdapter.fetchWeek(
      { weekKey: weekOrQuery, userId: 'user', displayName: 'Sen', countryCode: 'TR', score: 0 },
      limit
    );
  }
  return adapter.fetchWeek(weekOrQuery, limit);
}

export async function submitLeaderboardScore(query: LeaderboardQuery): Promise<void> {
  try {
    await adapter.submitScore(query);
  } catch (e) {
    if (e instanceof NameTakenError) throw e;
    console.warn('Puan senkronize edilemedi:', e);
  }
}

export async function submitLevelScore(input: {
  userId: string;
  weekKey: string;
  level: number;
  score: number;
}): Promise<void> {
  if (!adapter.submitLevelScore) return;
  try {
    await adapter.submitLevelScore(input);
  } catch (e) {
    if (e instanceof NameTakenError) throw e;
    console.warn('Seviye puanı gönderilemedi:', e);
  }
}

export async function deleteLeaderboardProfile(userId: string): Promise<void> {
  if (!userId || !isSupabaseConfigured) return;
  try {
    const res = await supaRequest(
      `/rest/v1/leaderboard_weekly?user_id=eq.${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
    if (!res.ok) {
      console.warn('Liderlik kaydı silinemedi:', res.status);
    }
  } catch (e) {
    console.warn('Liderlik kaydı silinemedi:', e);
  }
}

/**
 * UGC moderasyonu: ligdeki bir oyuncunun takma adını bildirir (report_league_entry RPC).
 * Sunucu, 3 farklı oyuncudan bağımsız bildirim gelince kaydı listede gizler.
 * Raporlayan cihazın token'ı ile doğrulanır; aynı oyuncuyu ikinci kez bildiremez.
 */
export async function reportLeagueEntry(
  reporterId: string,
  reportedId: string,
  weekKeyArg: string,
  opts?: LeagueRequestOptions
): Promise<boolean> {
  if (!ENABLE_LIVE_LEAGUE || !isSupabaseConfigured) return false;
  if (!reporterId || !reportedId || reporterId === reportedId) return false;
  const token = await getLeagueSecret().catch(() => '');
  if (!isValidLeagueToken(token)) return false;
  const wk = (weekKeyArg || weekKey()).trim();
  const scope = makeAbortScope(opts);
  try {
    const res = await supaRequest('/rest/v1/rpc/report_league_entry', {
      method: 'POST',
      signal: scope.signal,
      body: JSON.stringify({
        p_reporter_id: toLeaguePlayerId(reporterId),
        p_reported_id: toLeaguePlayerId(reportedId),
        p_week_key: wk,
        p_reporter_token: token,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.warn('Takma ad bildirilemedi:', { status: res.status, body: body.slice(0, 200) });
      return false;
    }
    return true;
  } catch (e) {
    if (!classifyAbort(e, scope.didTimeout, opts?.signal)) {
      const message = e instanceof Error ? e.message : String(e);
      console.warn('Takma ad bildirilemedi:', { status: 0, code: 'NETWORK', message });
    }
    return false;
  } finally {
    scope.cleanup();
  }
}

/**
 * Oyuncunun kendi görünen adını sunucuda hemen günceller (rename_league_player RPC).
 * Kayıt sunucuda yoksa false döner; isim sonraki puan gönderiminde de güncellenir.
 */
export async function renameLeaguePlayer(
  userId: string,
  displayName: string,
  opts?: LeagueRequestOptions
): Promise<boolean> {
  if (!ENABLE_LIVE_LEAGUE || !isSupabaseConfigured) return false;
  const name = (displayName || '').trim();
  if (!userId || !validateDisplayName(name).valid) return false;
  const token = await getLeagueSecret().catch(() => '');
  if (!isValidLeagueToken(token)) return false;
  const scope = makeAbortScope(opts);
  try {
    const res = await supaRequest('/rest/v1/rpc/rename_league_player', {
      method: 'POST',
      signal: scope.signal,
      body: JSON.stringify({
        p_player_id: toLeaguePlayerId(userId),
        p_display_name: name,
        p_auth_token: token,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.warn('Takma ad sunucuda güncellenemedi:', { status: res.status, body: body.slice(0, 200) });
      return false;
    }
    const updated = (await res.json().catch(() => false)) as unknown;
    return updated === true;
  } catch (e) {
    if (!classifyAbort(e, scope.didTimeout, opts?.signal)) {
      const message = e instanceof Error ? e.message : String(e);
      console.warn('Takma ad sunucuda güncellenemedi:', { status: 0, code: 'NETWORK', message });
    }
    return false;
  } finally {
    scope.cleanup();
  }
}

/**
 * Canlı ligdeki (league_entries) oyuncu satırını siler ("Verilerimi Sil").
 * Sunucudaki delete_league_entry RPC'sini çağırır; hata olsa bile yerel silme devam eder.
 */
export async function deleteLeagueEntry(userId: string): Promise<void> {
  if (!userId || !isSupabaseConfigured) return;
  try {
    const token = await getLeagueSecret().catch(() => '');
    if (!isValidLeagueToken(token)) return;
    const res = await supaRequest('/rest/v1/rpc/delete_league_entry', {
      method: 'POST',
      body: JSON.stringify({ p_player_id: toLeaguePlayerId(userId), p_auth_token: token }),
    });
    if (!res.ok) {
      console.warn('Lig kaydı silinemedi:', res.status);
    }
  } catch (e) {
    console.warn('Lig kaydı silinemedi:', e);
  }
}

export { flagForCountry };

// =====================================================================
// Canlı lig (league_entries tablosu) — EXPO_PUBLIC_ENABLE_LIVE_LEAGUE
// =====================================================================

export interface LeagueEntry {
  playerId: string;
  displayName: string;
  weekKey: string;
  weeklyScore: number;
  level: number;
  updatedAt: string;
}

export interface FetchLeagueResult {
  ok: boolean;
  rows: LeagueEntry[];
  error?: 'disabled' | 'not_configured' | 'network' | 'server';
  /** Sunucu hatası ayrıntısı (log/debug için). */
  status?: number;
  code?: string;
  message?: string;
}

const MAX_SCORE_DELTA = 500;
const LEAGUE_TIMEOUT_MS = 10000;

export interface LeagueRequestOptions {
  /** Dışarıdan iptal (örn. Tekrar Dene tıklaması veya ekran kapanması). */
  signal?: AbortSignal;
  /** Zaman aşımı (ms). Varsayılan 10 sn; istek bu sürede yanıt vermezse iptal edilir. */
  timeoutMs?: number;
}

/**
 * Dış sinyal + zaman aşımını tek AbortController'da birleştirir.
 * Her çağrı kendi controller'ını üretir; böylece önceki istek yüzünden kilitlenme olmaz.
 */
function makeAbortScope(opts?: LeagueRequestOptions): {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const external = opts?.signal;
  const timeoutMs = Math.max(1000, Math.floor(Number(opts?.timeoutMs) || LEAGUE_TIMEOUT_MS));
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onExternalAbort);
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', onExternalAbort);
    },
  };
}

function parseSupaError(body: string): { code?: string; message?: string; hint?: string; details?: string } {
  try {
    const p = JSON.parse(body) as { code?: string; message?: string; hint?: string; details?: string };
    return p && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
}

function classifyAbort(
  e: unknown,
  didTimeout: () => boolean,
  external?: AbortSignal
): { code: string; message: string } | null {
  const name = (e as { name?: string } | null)?.name;
  if (name !== 'AbortError' && !external?.aborted && !didTimeout()) return null;
  if (didTimeout()) return { code: 'TIMEOUT', message: 'Request timed out' };
  if (external?.aborted) return { code: 'ABORTED', message: 'Request aborted by caller' };
  return { code: 'ABORTED', message: 'Request aborted' };
}

/**
 * Haftalık skora puan ekler (submit_league_score RPC).
 * Bayrak kapalı / env eksik / doğrulama hatası / ağ hatası: false (sessiz no-op).
 */
export async function submitScore(
  playerId: string,
  displayName: string,
  weekKeyArg: string,
  scoreDelta: number,
  level: number,
  opts?: LeagueRequestOptions
): Promise<boolean> {
  if (!ENABLE_LIVE_LEAGUE) return false;
  if (!isSupabaseConfigured) return false;

  const name = (displayName || '').trim();
  if (!validateDisplayName(name).valid) return false;

  const delta = Math.floor(Number(scoreDelta));
  if (!Number.isFinite(delta) || delta <= 0 || delta > MAX_SCORE_DELTA) return false;

  const lvlNum = Math.floor(Number(level));
  const lvl = Number.isFinite(lvlNum) ? Math.max(1, Math.min(100000, lvlNum)) : 1;
  const wk = (weekKeyArg || weekKey()).trim();
  const token = await getLeagueSecret().catch(() => '');
  if (!isValidLeagueToken(token)) return false;

  const scope = makeAbortScope(opts);
  try {
    const res = await supaRequest('/rest/v1/rpc/submit_league_score', {
      method: 'POST',
      signal: scope.signal,
      body: JSON.stringify({
        p_player_id: toLeaguePlayerId(playerId),
        p_display_name: name,
        p_week_key: wk,
        p_score_delta: delta,
        p_level: lvl,
        p_auth_token: token,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const parsed = parseSupaError(body);
      console.warn('Lig puanı gönderilemedi:', {
        status: res.status,
        code: parsed.code || `HTTP_${res.status}`,
        message: parsed.message || body.slice(0, 300) || res.statusText || 'Unknown error',
      });
      return false;
    }
    return true;
  } catch (e) {
    const abort = classifyAbort(e, scope.didTimeout, opts?.signal);
    if (abort) {
      if (abort.code !== 'ABORTED') {
        console.warn('Lig puanı gönderilemedi:', { status: 0, code: abort.code, message: abort.message });
      }
      return false;
    }
    const message = e instanceof Error ? e.message : String(e);
    console.warn('Lig puanı gönderilemedi:', { status: 0, code: 'NETWORK', message });
    return false;
  } finally {
    scope.cleanup();
  }
}

/**
 * Haftanın en yüksek skorlu satırlarını getirir.
 * Bayrak kapalı / env eksik / ağ hatası: güvenli boş sonuç ({ ok: false, rows: [] }).
 * opts.signal: dışarıdan iptal; ayrıca her istek için zaman aşımı uygulanır.
 */
export async function fetchTopLeague(
  weekKeyArg: string,
  limit = 50,
  opts?: LeagueRequestOptions
): Promise<FetchLeagueResult> {
  if (!ENABLE_LIVE_LEAGUE) return { ok: false, rows: [], error: 'disabled' };
  if (!isSupabaseConfigured) return { ok: false, rows: [], error: 'not_configured' };

  const wk = (weekKeyArg || weekKey()).trim();
  const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit)) || 50));
  const scope = makeAbortScope(opts);

  try {
    const qs =
      `/rest/v1/league_entries?week_key=eq.${encodeURIComponent(wk)}` +
      `&hidden=eq.false` +
      `&select=player_id,display_name,week_key,weekly_score,level,updated_at` +
      `&order=weekly_score.desc,updated_at.asc&limit=${safeLimit}`;
    const res = await supaRequest(qs, { method: 'GET', signal: scope.signal });
    if (!res.ok) {
      // Hata kodunu/mesajını (Supabase: { code, message, hint, details }) yakalayıp logla.
      const body = await res.text().catch(() => '');
      const parsed = parseSupaError(body);
      const code = parsed.code || `HTTP_${res.status}`;
      const message = parsed.message || body.slice(0, 300) || res.statusText || 'Unknown error';
      console.warn('Lig listesi alınamadı (league_entries):', {
        status: res.status,
        code,
        message,
        ...(parsed.hint ? { hint: parsed.hint } : {}),
      });
      return { ok: false, rows: [], error: 'server', status: res.status, code, message };
    }
    const raw = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(raw)) {
      const message = 'Unexpected league_entries response shape';
      console.warn('Lig listesi alınamadı (league_entries):', {
        status: res.status,
        code: 'BAD_PAYLOAD',
        message,
      });
      return { ok: false, rows: [], error: 'server', status: res.status, code: 'BAD_PAYLOAD', message };
    }
    const rows: LeagueEntry[] = raw
      .map((r) => ({
        playerId: String(r.player_id ?? ''),
        displayName: String(r.display_name ?? ''),
        weekKey: String(r.week_key ?? wk),
        weeklyScore: Math.max(0, Math.floor(Number(r.weekly_score) || 0)),
        level: Math.max(1, Math.floor(Number(r.level) || 1)),
        updatedAt: String(r.updated_at ?? ''),
      }))
      .filter((r) => r.playerId.length > 0);
    return { ok: true, rows };
  } catch (e) {
    const abort = classifyAbort(e, scope.didTimeout, opts?.signal);
    if (abort) {
      if (abort.code !== 'ABORTED') {
        console.warn('Lig listesi alınamadı (league_entries):', {
          status: 0,
          code: abort.code,
          message: abort.message,
        });
      }
      return { ok: false, rows: [], error: 'network', code: abort.code, message: abort.message };
    }
    const message = e instanceof Error ? e.message : String(e);
    console.warn('Lig listesi alınamadı (league_entries):', { status: 0, code: 'NETWORK', message });
    return { ok: false, rows: [], error: 'network', code: 'NETWORK', message };
  } finally {
    scope.cleanup();
  }
}

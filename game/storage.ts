import AsyncStorage from '@react-native-async-storage/async-storage';
import { localDateKey } from './date';
import { normalizeDailyStreak } from './dailyStreak';
import { normalizeRewardBoxState } from './rewardBox';

/**
 * Tek kayıt dosyası: altın, bölüm, tema, can, lig, günlük seri, görevler, dil.
 * Her değişimde bu JSON'un tamamı `@renk_siralama_save_v1` anahtarına yazılır.
 * Eski sürümden (csp.* anahtarları) gelen oyuncular ilk açılışta bir kez taşınır.
 */
export const SAVE_KEY = '@renk_siralama_save_v1';

export interface SaveData {
  lang: string;
  level: number;
  coins: number;
  lives: number;
  livesTs: number;
  themeId: string;
  ownedThemes: string[];
  removeAds: boolean;
  /** Ses efektleri açık mı? Varsayılan: true (açık). */
  soundEnabled: boolean;
  obsidianUnlocked: boolean;
  completedLevels: number[];
  loginStreak: number;
  loginLast: string;
  dailyHardDone: boolean;
  /** Günün Zor Bölümü'nün tamamlandığı yerel gün (YYYY-MM-DD). Boşsa hiç tamamlanmamış. */
  dailyHardDate: string;
  /** Günün bulmacasının çözüldüğü yerel gün (YYYY-MM-DD). Boşsa hiç çözülmemiş. */
  dailySolvedDate: string;
  /** İnceleme penceresi isteklerinin zaman damgaları (ms); yılda en fazla 3 tutulur. */
  reviewTimes: number[];
  /** İnceleme isteminin yapıldığı son bölüm. */
  reviewLastLevel: number;
  /** Günlük hatırlatma bildirimi açık mı? (Varsayılan: kapalı) */
  notificationsEnabled: boolean;
  /** Bildirim izni kullanıcıya en az bir kez soruldu mu? */
  notifPermissionAsked: boolean;
  quests: { p1: number; p2: number; p3: number; c1: boolean; c2: boolean; c3: boolean };
  questsLast: string;
  league: { cups: number; tier: string; week: string };
  /** Oyuncunun cihazda saklanan en iyi haftalık lig skoru ("1 Kişi Önümde" yedek çizgisi). */
  leagueBestScore: number;
  /** Günlük seri (Wordle): güncel seri, en iyi seri, son tamamlanan gün ve koruma kalkanı. */
  dailyStreakCurrent: number;
  dailyStreakBest: number;
  dailyStreakLast: string;
  dailyStreakShields: number;
  /** Şeffaf ödül kutusu garanti sayacı (son nadir ödülden bu yana açılış) ve toplam açılış. */
  rewardBoxPity: number;
  rewardBoxOpens: number;
}

/** Eski sürümde ayrı ayrı tutulan anahtarlar (yalnızca göç için okunur). */
const LEGACY_KEYS = {
  lang: 'csp.lang',
  level: 'csp.level',
  coins: 'csp.coins.v2',
  lives: 'csp.lives',
  livesTs: 'csp.livesTs',
  theme: 'csp.theme',
  ownedThemes: 'csp.ownedThemes',
  removeAds: 'csp.removeAds',
  soundEnabled: 'csp.soundEnabled',
  loginStreak: 'csp.loginStreak',
  loginLast: 'csp.loginLast',
  dailyHardDone: 'csp.dailyHardDone',
  quests: 'csp.quests',
  questsLast: 'csp.questsLast',
  league: 'csp.league',
  obsidianUnlocked: 'csp.obsidianUnlocked',
} as const;

export function defaultSave(): SaveData {
  return {
    lang: 'tr',
    level: 1,
    coins: 0,
    lives: 5,
    livesTs: Date.now(),
    themeId: 'night',
    ownedThemes: ['night'],
    removeAds: false,
    soundEnabled: true,
    obsidianUnlocked: false,
    completedLevels: [],
    loginStreak: 0,
    loginLast: '',
    dailyHardDone: false,
    dailyHardDate: '',
    dailySolvedDate: '',
    reviewTimes: [],
    reviewLastLevel: 0,
    notificationsEnabled: false,
    notifPermissionAsked: false,
    quests: { p1: 0, p2: 0, p3: 0, c1: false, c2: false, c3: false },
    questsLast: '',
    league: { cups: 0, tier: 'Bronz', week: 'Hafta 1' },
    leagueBestScore: 0,
    dailyStreakCurrent: 0,
    dailyStreakBest: 0,
    dailyStreakLast: '',
    dailyStreakShields: 1,
    rewardBoxPity: 0,
    rewardBoxOpens: 0,
  };
}

const num = (v: unknown, fallback: number, min = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.floor(n)) : fallback;
};

/** Eksik veya bozuk alanları varsayılanlarla doldurur. */
export function normalizeSave(raw: Partial<SaveData> | null | undefined): SaveData {
  const d = defaultSave();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const owned = Array.isArray(r.ownedThemes)
    ? Array.from(new Set(r.ownedThemes.filter((x): x is string => typeof x === 'string')))
    : [];
  if (!owned.includes('night')) owned.unshift('night');
  const obsidianUnlocked = r.obsidianUnlocked === true;
  if (obsidianUnlocked && !owned.includes('obsidian')) owned.push('obsidian');
  const questsRaw = (r.quests && typeof r.quests === 'object' ? r.quests : {}) as Record<string, unknown>;
  const leagueRaw = (r.league && typeof r.league === 'object' ? r.league : {}) as Record<string, unknown>;
  // Günün Zor Bölümü tarihe bağlıdır: eski kayıtta yalnızca dailyHardDone varsa
  // bugün tamamlanmış sayılır; ertesi gün otomatik sıfırlanır (eski kalıcı kilit hatası düzeltmesi).
  const dailyHardDate =
    typeof r.dailyHardDate === 'string' && r.dailyHardDate
      ? r.dailyHardDate
      : r.dailyHardDone === true
      ? localDateKey()
      : '';
  const themeId = typeof r.themeId === 'string' && r.themeId !== 'classic' ? r.themeId : d.themeId;
  const dailyStreak = normalizeDailyStreak({
    current: r.dailyStreakCurrent,
    best: r.dailyStreakBest,
    lastCompletedDate: r.dailyStreakLast,
    shields: r.dailyStreakShields,
  });
  const rewardBox = normalizeRewardBoxState({
    pity: r.rewardBoxPity,
    totalOpens: r.rewardBoxOpens,
  });
  return {
    lang: r.lang === 'en' ? 'en' : 'tr',
    level: num(r.level, d.level, 1),
    coins: num(r.coins, d.coins),
    lives: Math.min(5, num(r.lives, d.lives)),
    livesTs: num(r.livesTs, d.livesTs, 0),
    themeId: owned.includes(themeId) ? themeId : d.themeId,
    ownedThemes: owned,
    removeAds: r.removeAds === true,
    // Kayıt yoksa / eski sürümden geldiyse varsayılan açık kalır (yalnızca açıkça false ise kapalı).
    soundEnabled: r.soundEnabled !== false,
    obsidianUnlocked,
    completedLevels: Array.isArray(r.completedLevels)
      ? Array.from(new Set(r.completedLevels.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x >= 1)))
      : [],
    loginStreak: Math.min(7, num(r.loginStreak, d.loginStreak)),
    loginLast: typeof r.loginLast === 'string' ? r.loginLast : '',
    dailyHardDone: dailyHardDate !== '' && dailyHardDate === localDateKey(),
    dailyHardDate,
    dailySolvedDate: typeof r.dailySolvedDate === 'string' ? r.dailySolvedDate : '',
    reviewTimes: Array.isArray(r.reviewTimes)
      ? Array.from(new Set(r.reviewTimes.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0))).slice(-3)
      : [],
    reviewLastLevel: num(r.reviewLastLevel, 0),
    notificationsEnabled: r.notificationsEnabled === true,
    notifPermissionAsked: r.notifPermissionAsked === true,
    quests: {
      p1: num(questsRaw.p1, 0),
      p2: num(questsRaw.p2, 0),
      p3: num(questsRaw.p3, 0),
      c1: questsRaw.c1 === true,
      c2: questsRaw.c2 === true,
      c3: questsRaw.c3 === true,
    },
    questsLast: typeof r.questsLast === 'string' ? r.questsLast : '',
    league: {
      cups: num(leagueRaw.cups, 0),
      tier: typeof leagueRaw.tier === 'string' ? leagueRaw.tier : d.league.tier,
      week: typeof leagueRaw.week === 'string' ? leagueRaw.week : d.league.week ?? 'Hafta 1',
    },
    leagueBestScore: Math.max(num(r.leagueBestScore, d.leagueBestScore), num(leagueRaw.cups, 0)),
    dailyStreakCurrent: dailyStreak.current,
    dailyStreakBest: dailyStreak.best,
    dailyStreakLast: dailyStreak.lastCompletedDate,
    dailyStreakShields: dailyStreak.shields,
    rewardBoxPity: rewardBox.pity,
    rewardBoxOpens: rewardBox.totalOpens,
  };
}

let cache: SaveData | null = null;
let loadingPromise: Promise<SaveData> | null = null;
let writeChain: Promise<void> = Promise.resolve();
let dirty = false;

async function readLegacy(): Promise<SaveData> {
  const out: Partial<SaveData> = {};
  const getRaw = async (key: string): Promise<unknown> => {
    try {
      const raw = await AsyncStorage.getItem(key);
      return raw == null ? undefined : JSON.parse(raw);
    } catch {
      return undefined;
    }
  };
  const [lang, level, coins, lives, livesTs, theme, owned, removeAds, soundEnabled, streak, last, hardDone, quests, questsLast, league, obsidian] =
    await Promise.all([
      getRaw(LEGACY_KEYS.lang),
      getRaw(LEGACY_KEYS.level),
      getRaw(LEGACY_KEYS.coins),
      getRaw(LEGACY_KEYS.lives),
      getRaw(LEGACY_KEYS.livesTs),
      getRaw(LEGACY_KEYS.theme),
      getRaw(LEGACY_KEYS.ownedThemes),
      getRaw(LEGACY_KEYS.removeAds),
      getRaw(LEGACY_KEYS.soundEnabled),
      getRaw(LEGACY_KEYS.loginStreak),
      getRaw(LEGACY_KEYS.loginLast),
      getRaw(LEGACY_KEYS.dailyHardDone),
      getRaw(LEGACY_KEYS.quests),
      getRaw(LEGACY_KEYS.questsLast),
      getRaw(LEGACY_KEYS.league),
      getRaw(LEGACY_KEYS.obsidianUnlocked),
    ]);
  Object.assign(out, {
    lang, level, coins, lives, livesTs,
    themeId: theme,
    ownedThemes: owned,
    removeAds, soundEnabled, loginStreak: streak, loginLast: last, dailyHardDone: hardDone,
    quests, questsLast, league, obsidianUnlocked: obsidian,
  });
  return normalizeSave(out);
}

function writeNow(): Promise<void> {
  // Yazmalar sıraya girer; aynı anda iki setItem çakışıp eski değeri geri yazamaz.
  writeChain = writeChain
    .then(async () => {
      if (!cache) return;
      dirty = false;
      await AsyncStorage.setItem(SAVE_KEY, JSON.stringify(cache));
    })
    .catch(() => {
      // disk dolu / erişilemez: sessizce geç, bellek içi kayıt korunur
    });
  return writeChain;
}

/** Açılışta diskten okur. Kayıt yoksa eski csp.* anahtarlarından bir kez taşır. */
export function loadSave(): Promise<SaveData> {
  if (cache) return Promise.resolve(cache);
  if (!loadingPromise) {
    loadingPromise = (async () => {
      let parsed: Partial<SaveData> | null = null;
      let found = false;
      try {
        const raw = await AsyncStorage.getItem(SAVE_KEY);
        if (raw) {
          parsed = JSON.parse(raw) as Partial<SaveData>;
          found = true;
        }
      } catch {
        found = false;
      }
      if (found && parsed && typeof parsed === 'object') {
        cache = normalizeSave(parsed);
      } else {
        cache = await readLegacy();
        dirty = true;
        void writeNow();
      }
      return cache;
    })();
  }
  return loadingPromise;
}

/** Bellekteki kaydı verilen alanlarla günceller ve hemen diske yazar. */
export function saveAll(patch: Partial<SaveData>): Promise<void> {
  if (!cache) return Promise.resolve();
  cache = normalizeSave({ ...cache, ...patch, livesTs: patch.livesTs ?? cache.livesTs });
  dirty = true;
  return writeNow();
}

/** Bekleyen yazmayı garanti eder (AppState background/inactive anında çağrılır). */
export async function flushSave(): Promise<void> {
  await loadSave();
  await writeNow();
}

/** "Verilerimi Sil" sonrası: tüm alanları varsayılana döndürür ve diske yazar. */
export function resetSave(): Promise<void> {
  cache = defaultSave();
  dirty = true;
  return writeNow();
}

export function getSaveSnapshot(): SaveData | null {
  return cache;
}

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Eski per-anahtar API. Geriye dönük uyumluluk için korunur; tüm okuma/yazmalar
 * artık tek JSON kaydı üzerinden yapılır.
 */
export const store = {
  getLang: async () => (await loadSave()).lang,
  setLang: (v: string) => saveAll({ lang: v }),
  getLevel: async () => (await loadSave()).level,
  setLevel: (v: number) => saveAll({ level: v }),
  getCoins: async () => (await loadSave()).coins,
  setCoins: (v: number) => saveAll({ coins: v }),
  getLives: async () => (await loadSave()).lives,
  setLives: (v: number) => saveAll({ lives: v }),
  getLivesTs: async () => (await loadSave()).livesTs,
  setLivesTs: (v: number) => saveAll({ livesTs: v }),
  getTheme: async () => (await loadSave()).themeId,
  setTheme: (v: string) => saveAll({ themeId: v }),
  getOwnedThemes: async () => (await loadSave()).ownedThemes,
  setOwnedThemes: (v: string[]) => saveAll({ ownedThemes: v }),
  getRemoveAds: async () => (await loadSave()).removeAds,
  setRemoveAds: (v: boolean) => saveAll({ removeAds: v }),
  getSoundEnabled: async () => (await loadSave()).soundEnabled,
  setSoundEnabled: (v: boolean) => saveAll({ soundEnabled: v }),
  getLoginStreak: async () => (await loadSave()).loginStreak,
  setLoginStreak: (v: number) => saveAll({ loginStreak: v }),
  getLoginLast: async () => (await loadSave()).loginLast,
  setLoginLast: (v: string) => saveAll({ loginLast: v }),
  getDailyHardDone: async () => (await loadSave()).dailyHardDone,
  setDailyHardDone: (v: boolean) => saveAll({ dailyHardDone: v, dailyHardDate: v ? localDateKey() : '' }),
  getDailyHardDate: async () => (await loadSave()).dailyHardDate,
  setDailyHardDate: (v: string) => saveAll({ dailyHardDate: v }),
  getDailySolvedDate: async () => (await loadSave()).dailySolvedDate,
  setDailySolvedDate: (v: string) => saveAll({ dailySolvedDate: v }),
  getReviewTimes: async () => (await loadSave()).reviewTimes,
  setReviewTimes: (v: number[]) => saveAll({ reviewTimes: v }),
  getReviewLastLevel: async () => (await loadSave()).reviewLastLevel,
  setReviewLastLevel: (v: number) => saveAll({ reviewLastLevel: v }),
  getNotificationsEnabled: async () => (await loadSave()).notificationsEnabled,
  setNotificationsEnabled: (v: boolean) => saveAll({ notificationsEnabled: v }),
  getNotifPermissionAsked: async () => (await loadSave()).notifPermissionAsked,
  setNotifPermissionAsked: (v: boolean) => saveAll({ notifPermissionAsked: v }),
  getQuests: async () => (await loadSave()).quests,
  setQuests: (v: SaveData['quests']) => saveAll({ quests: v }),
  getQuestsLast: async () => (await loadSave()).questsLast,
  setQuestsLast: (v: string) => saveAll({ questsLast: v }),
  getLeague: async () => (await loadSave()).league,
  setLeague: (v: SaveData['league']) => saveAll({ league: v }),
  getObsidianUnlocked: async () => (await loadSave()).obsidianUnlocked,
  setObsidianUnlocked: (v: boolean) => saveAll({ obsidianUnlocked: v }),
};

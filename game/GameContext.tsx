import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import * as store from './storage';
import { localDateKey } from './date';
import { initAds, preloadAllRewardedAds, setAdsRemoved } from './adService';
import { recordAppOpen } from './analytics';
import { shouldRequestReview, recordReviewPrompt } from './reviewPrompt';
import { requestStoreReview } from './reviewService';
import { bumpQuestProgress, QUEST_TARGETS, type QuestField } from './quests';
import {
  completeDailyGoal as completeDailyGoalState,
  defaultDailyStreak,
  reconcileDailyStreak,
  type DailyStreakState,
} from './dailyStreak';
import {
  REWARD_BOX_COST,
  defaultRewardBoxState,
  normalizeRewardBoxState,
  rollRewardBox,
  type RewardBoxOpenResult,
  type RewardBoxState,
} from './rewardBox';
import { setSoundEnabled as applySoundEnabled } from './soundService';
import type { Lang } from './i18n';

export interface LeagueState {
  tier: string;
  week: string;
  cups: number;
}

export interface QuestState {
  p1: number;
  p2: number;
  p3: number;
  c1: boolean;
  c2: boolean;
  c3: boolean;
}

const DEFAULT_QUESTS: QuestState = { p1: 0, p2: 0, p3: 0, c1: false, c2: false, c3: false };

export interface GameContextValue {
  coins: number;
  level: number;
  completedLevels: number[];
  lives: number;
  nextLifeMs: number;
  themeId: string;
  ownedThemes: string[];
  obsidianUnlocked: boolean;
  removeAds: boolean;
  /** Ses efektleri açık mı? Varsayılan: true. */
  soundEnabled: boolean;
  league: LeagueState;
  dailyHardDone: boolean;
  /** Günün bulmacasının çözüldüğü yerel gün (YYYY-MM-DD); boşsa hiç çözülmemiş. */
  dailySolvedDate: string;
  loginStreak: number;
  loginLast: string;
  lang: Lang;
  quests: QuestState;
  /** Oyuncunun cihazda saklanan en iyi haftalık lig skoru. */
  leagueBestScore: number;
  /** Günlük seri (Wordle): güncel seri, en iyi seri, son tamamlanan gün ve koruma kalkanı. */
  dailyStreak: DailyStreakState;
  /** Kısa/günlük görev tamamlandığında günlük seriyi ilerletir (aynı gün idempotent). */
  completeDailyGoal: () => void;
  /** Şeffaf ödül kutusu garanti durumu (oturumlar arası kalıcı). */
  rewardBox: RewardBoxState;
  /** Şans kutusunu açar: altın düşer, ödül eklenir, garanti sayacı güncellenir. Altın yoksa null. */
  openRewardBox: () => RewardBoxOpenResult | null;
  setLang: (v: Lang) => void;
  setCoins: (v: number) => void;
  addCoins: (n: number) => void;
  spendCoins: (n: number) => boolean;
  setLevel: (v: number) => void;
  markLevelComplete: (lvl?: number, rewardCoins?: number, rewardCups?: number) => void;
  addCompletedLevel: (lvl: number) => void;
  loseLife: () => void;
  gainLife: () => void;
  refillLives: (n?: number) => void;
  setThemeId: (id: string) => void;
  buyTheme: (id: string, cost: number) => boolean;
  setObsidianUnlocked: (v: boolean) => void;
  setRemoveAds: (v: boolean) => void;
  setSoundEnabled: (v: boolean) => void;
  addLeagueCups: (n: number) => void;
  markDailyHardDone: () => void;
  /** Günün bulmacası çözüldü olarak işaretlenir (varsayılan: bugünün yerel tarihi). */
  markDailySolved: (dateKey?: string) => void;
  /** Bölüm tamamlandıktan sonra inceleme penceresini politikaya uygunsa tetikler. */
  maybeRequestReview: (level: number) => void;
  /** Günlük hatırlatma bildirimi açık mı? */
  notificationsEnabled: boolean;
  /** Bildirim izni kullanıcıya en az bir kez soruldu mu? */
  notifPermissionAsked: boolean;
  setNotificationsEnabled: (v: boolean) => void;
  markNotifPermissionAsked: () => void;
  markPowerupUsed: (key: string) => void;
  markUndoUsed: (key: string) => void;
  completeNoUndoLevel: (lvl: number) => void;
  /** Normal/zor mod bölümü tamamlandı: "3 bölüm geç" günlük görev sayacını artırır. */
  markLevelCleared: () => void;
  claimQuest: (questId: string | number, rewardCoins?: number) => void;
  bumpLoginStreak: () => number;
  resetProgress: () => void;
}

const DEFAULT_LEAGUE: LeagueState = {
  tier: 'Bronz',
  week: 'Hafta 1',
  cups: 0,
};

export const MAX_LIVES = 5;
export const LIFE_REGEN_MS = 10 * 60 * 1000; // 10 dakika

const GameCtx = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [coins, setCoinsState] = useState<number>(0);
  const [level, setLevelState] = useState<number>(1);
  const [completedLevels, setCompletedLevels] = useState<number[]>([]);
  const [lives, setLives] = useState<number>(MAX_LIVES);
  const [livesTs, setLivesTs] = useState<number>(0);
  const [nextLifeMs, setNextLifeMs] = useState<number>(0);
  const [themeId, setThemeIdState] = useState<string>('night');
  const [ownedThemes, setOwnedThemes] = useState<string[]>(['night']);
  const [obsidianUnlocked, setObsidianUnlockedState] = useState<boolean>(false);
  const [removeAds, setRemoveAdsState] = useState<boolean>(false);
  // Varsayılan: açık. Disk okunana kadar da sesler açık kabul edilir.
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(true);
  const [league, setLeague] = useState<LeagueState>(DEFAULT_LEAGUE);
  const [dailyHardDone, setDailyHardDone] = useState<boolean>(false);
  const [dailyHardDate, setDailyHardDate] = useState<string>('');
  const [dailySolvedDate, setDailySolvedDate] = useState<string>('');
  const [reviewTimes, setReviewTimes] = useState<number[]>([]);
  const [reviewLastLevel, setReviewLastLevel] = useState<number>(0);
  const [notificationsEnabled, setNotificationsEnabledState] = useState<boolean>(false);
  const [notifPermissionAsked, setNotifPermissionAskedState] = useState<boolean>(false);
  const [loginStreak, setLoginStreak] = useState<number>(0);
  const [loginLast, setLoginLast] = useState<string>('');
  const [lang, setLangState] = useState<Lang>('tr');
  const [quests, setQuests] = useState<QuestState>(DEFAULT_QUESTS);
  const [questsLast, setQuestsLast] = useState<string>('');
  const [leagueBestScore, setLeagueBestScore] = useState<number>(0);
  const bestScoreRef = useRef<number>(0);
  const [dailyStreak, setDailyStreak] = useState<DailyStreakState>(() => defaultDailyStreak());
  const dailyStreakRef = useRef<DailyStreakState>(dailyStreak);
  const [rewardBox, setRewardBox] = useState<RewardBoxState>(() => defaultRewardBoxState());
  const rewardBoxRef = useRef<RewardBoxState>(rewardBox);

  // Anlık değer aynaları: setState gecikmeli olsa bile senkron karar vermek için.
  const coinsRef = useRef<number>(0);
  const livesTsRef = useRef<number>(0);
  const loginRef = useRef<{ streak: number; last: string }>({ streak: 0, last: '' });
  const reviewRef = useRef<{ times: number[]; lastLevel: number }>({ times: [], lastLevel: 0 });

  // ---- 1) Açılışta ÖNCE diskten oku (tek JSON kaydı) ----
  useEffect(() => {
    let active = true;
    (async () => {
      const saved = await store.loadSave();
      if (!active) return;

      coinsRef.current = saved.coins;
      setCoinsState(saved.coins);
      setLevelState(saved.level);
      setCompletedLevels(saved.completedLevels);
      setThemeIdState(saved.themeId);
      setOwnedThemes(saved.ownedThemes);
      setObsidianUnlockedState(saved.obsidianUnlocked);
      setRemoveAdsState(saved.removeAds);
      // Reklamları Kaldır kalıcı olarak aktifse hiçbir reklam istenmez/gösterilmez.
      setAdsRemoved(saved.removeAds === true);
      setSoundEnabledState(saved.soundEnabled !== false);
      applySoundEnabled(saved.soundEnabled !== false);
      setLeague(saved.league);
      // "1 Kişi Önümde" yedek çizgisi için en iyi haftalık skor (kayıtlı puanla da eşitlenir).
      const bestLeague = Math.max(
        0,
        Math.floor(Number(saved.leagueBestScore) || 0),
        Math.floor(Number(saved.league?.cups) || 0)
      );
      bestScoreRef.current = bestLeague;
      setLeagueBestScore(bestLeague);
      // Günlük seri: açılışta gün dönümü/kalkan uzlaştırması uygulanır.
      const reconciledStreak = reconcileDailyStreak(
        {
          current: saved.dailyStreakCurrent,
          best: saved.dailyStreakBest,
          lastCompletedDate: saved.dailyStreakLast,
          shields: saved.dailyStreakShields,
        },
        localDateKey()
      ).state;
      dailyStreakRef.current = reconciledStreak;
      setDailyStreak(reconciledStreak);
      // Şeffaf ödül kutusu garanti sayacı (kalıcı).
      const savedBox = normalizeRewardBoxState({
        pity: saved.rewardBoxPity,
        totalOpens: saved.rewardBoxOpens,
      });
      rewardBoxRef.current = savedBox;
      setRewardBox(savedBox);
      // Günün Zor Bölümü yalnızca aynı yerel günde tamamlanmış sayılır.
      setDailyHardDate(saved.dailyHardDate);
      setDailyHardDone(saved.dailyHardDate !== '' && saved.dailyHardDate === localDateKey());
      setDailySolvedDate(saved.dailySolvedDate);
      setReviewTimes(saved.reviewTimes);
      setReviewLastLevel(saved.reviewLastLevel);
      reviewRef.current = { times: saved.reviewTimes, lastLevel: saved.reviewLastLevel };
      setNotificationsEnabledState(saved.notificationsEnabled === true);
      setNotifPermissionAskedState(saved.notifPermissionAsked === true);
      setLoginStreak(saved.loginStreak);
      setLoginLast(saved.loginLast);
      loginRef.current = { streak: saved.loginStreak, last: saved.loginLast };
      setLangState(saved.lang === 'en' ? 'en' : 'tr');
      // Günlük görevler: kayıtlı gün bugünse ilerleme korunur, değilse yeni günle sıfırlanır.
      const todayKey = localDateKey();
      if (saved.questsLast !== todayKey) {
        setQuests(DEFAULT_QUESTS);
        setQuestsLast(todayKey);
      } else {
        setQuests({ ...DEFAULT_QUESTS, ...saved.quests });
        setQuestsLast(saved.questsLast);
      }

      // Can yenilenmesini zaman damgasına göre hesapla.
      const now = Date.now();
      const baseLives = Math.max(0, Math.min(MAX_LIVES, saved.lives));
      if (baseLives >= MAX_LIVES) {
        livesTsRef.current = now;
        setLivesTs(now);
        setLives(MAX_LIVES);
        setNextLifeMs(0);
      } else {
        const ts = saved.livesTs > 0 ? saved.livesTs : now;
        const elapsed = Math.max(0, now - ts);
        const gained = Math.floor(elapsed / LIFE_REGEN_MS);
        const next = Math.min(MAX_LIVES, baseLives + gained);
        const newTs = next >= MAX_LIVES ? now : ts + gained * LIFE_REGEN_MS;
        const remainder = elapsed % LIFE_REGEN_MS;
        livesTsRef.current = newTs;
        setLivesTs(newTs);
        setLives(next);
        setNextLifeMs(next >= MAX_LIVES ? 0 : LIFE_REGEN_MS - remainder);
      }

      setHydrated(true);
      // Yerel ölçüm: açılış başına bir kez first_open / app_open / d1_return kaydı.
      void recordAppOpen();
    })();
    return () => {
      active = false;
    };
  }, []);

  // ---- 2) Her değişimde tek JSON kaydını diske yaz ----
  useEffect(() => {
    if (!hydrated) return;
    void store.saveAll({
      lang,
      level,
      coins,
      lives,
      livesTs: livesTsRef.current || livesTs || Date.now(),
      themeId,
      ownedThemes,
      removeAds,
      soundEnabled,
      obsidianUnlocked,
      completedLevels,
      loginStreak,
      loginLast,
      dailyHardDone,
      dailyHardDate,
      dailySolvedDate,
      reviewTimes,
      reviewLastLevel,
      notificationsEnabled,
      notifPermissionAsked,
      quests,
      questsLast,
      league,
      leagueBestScore: Math.max(leagueBestScore, bestScoreRef.current),
      dailyStreakCurrent: dailyStreak.current,
      dailyStreakBest: dailyStreak.best,
      dailyStreakLast: dailyStreak.lastCompletedDate,
      dailyStreakShields: dailyStreak.shields,
      rewardBoxPity: rewardBox.pity,
      rewardBoxOpens: rewardBox.totalOpens,
    });
  }, [
    hydrated,
    lang,
    level,
    coins,
    lives,
    livesTs,
    themeId,
    ownedThemes,
    removeAds,
    soundEnabled,
    obsidianUnlocked,
    completedLevels,
    loginStreak,
    loginLast,
    dailyHardDone,
    dailyHardDate,
    dailySolvedDate,
    reviewTimes,
    reviewLastLevel,
    notificationsEnabled,
    notifPermissionAsked,
    quests,
    questsLast,
    league,
    leagueBestScore,
    dailyStreak,
    rewardBox,
  ]);

  // ---- 3) Uygulama arka plana geçerken bekleyen yazmayı garanti et ----
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        void store.flushSave();
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  // ---- 4) Ödüllü reklamları arka planda hazırla; uygulama öne gelince yeniden dene ----
  // Reklamları Kaldır aktifken (satın alma veya geri yükleme) reklamlar hiç başlatılmaz.
  useEffect(() => {
    if (!hydrated) return;
    if (removeAds) {
      setAdsRemoved(true);
      return;
    }
    initAds();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') preloadAllRewardedAds();
    });
    return () => sub.remove();
  }, [hydrated, removeAds]);

  // En iyi haftalık skor: lig kuponu arttıkça kişisel rekor güncellenir (asla düşmez).
  useEffect(() => {
    if (!hydrated) return;
    const cups = Math.max(0, Math.floor(Number(league?.cups) || 0));
    if (cups > bestScoreRef.current) {
      bestScoreRef.current = cups;
      setLeagueBestScore(cups);
    }
  }, [hydrated, league?.cups]);

  /** Günlük seri durumunu ref + state birlikte günceller (değişmediyse dokunmaz). */
  const applyDailyStreak = useCallback((next: DailyStreakState) => {
    const prev = dailyStreakRef.current;
    if (
      prev.current === next.current &&
      prev.best === next.best &&
      prev.lastCompletedDate === next.lastCompletedDate &&
      prev.shields === next.shields
    ) {
      return;
    }
    dailyStreakRef.current = next;
    setDailyStreak(next);
  }, []);

  // Kısa/günlük görev tamamlandığında günlük seriyi ilerletir (aynı gün idempotent).
  const completeDailyGoal = useCallback(() => {
    const next = completeDailyGoalState(dailyStreakRef.current, localDateKey());
    applyDailyStreak(next);
  }, [applyDailyStreak]);

  // Gün dönümü / açılış: kaçırılan günler için kalkan veya kırılma uzlaştırması.
  const reconcileStreakForToday = useCallback(() => {
    const res = reconcileDailyStreak(dailyStreakRef.current, localDateKey());
    if (res.changed) applyDailyStreak(res.state);
  }, [applyDailyStreak]);

  // Günün tüm görevleri tamamlandığında günlük seri hedefi sayılır (günde bir kez).
  useEffect(() => {
    if (!hydrated) return;
    const allQuestsDone =
      quests.p1 >= QUEST_TARGETS.p1 &&
      quests.p2 >= QUEST_TARGETS.p2 &&
      quests.p3 >= QUEST_TARGETS.p3;
    if (allQuestsDone) completeDailyGoal();
  }, [hydrated, quests, completeDailyGoal]);

  const setCoins = useCallback((v: number) => {
    const next = Math.max(0, Math.floor(Number.isFinite(v) ? v : 0));
    coinsRef.current = next;
    setCoinsState(next);
  }, []);

  const addCoins = useCallback((n: number) => {
    const delta = Math.floor(Number.isFinite(n) ? n : 0);
    const next = Math.max(0, coinsRef.current + delta);
    coinsRef.current = next;
    setCoinsState(next);
  }, []);

  const spendCoins = useCallback((n: number) => {
    const cost = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
    if (coinsRef.current < cost) return false;
    const next = coinsRef.current - cost;
    coinsRef.current = next;
    setCoinsState(next);
    return true;
  }, []);

  // Şeffaf ödül kutusu: altın düşülür, çekiliş saf fonksiyonla yapılır, ödül eklenir
  // ve garanti sayacı anında güncellenir (kalıcılık saveAll effect'iyle diske yazılır).
  const openRewardBox = useCallback((): RewardBoxOpenResult | null => {
    if (!spendCoins(REWARD_BOX_COST)) return null;
    const result = rollRewardBox(rewardBoxRef.current, Math.random());
    rewardBoxRef.current = result.state;
    setRewardBox(result.state);
    addCoins(result.reward.coins);
    return result;
  }, [spendCoins, addCoins]);

  const setLevel = useCallback((v: number) => {
    const next = Math.max(1, Math.floor(Number.isFinite(v) ? v : 1));
    setLevelState(next);
  }, []);

  const addLeagueCups = useCallback((n: number) => {
    const delta = Number.isFinite(Number(n)) ? Number(n) : 0;
    setLeague((prev) => ({
      ...prev,
      cups: Math.max(0, (Number(prev?.cups) || 0) + delta),
    }));
  }, []);

  const markLevelComplete = useCallback(
    (lvl?: number, rewardCoins = 8, rewardCups = 15) => {
      setLevelState((prevLevel) => {
        const doneLevel = typeof lvl === 'number' && lvl >= 1 ? lvl : prevLevel;
        const nextLevel = Math.max(prevLevel + 1, doneLevel + 1);
        setCompletedLevels((prevList) =>
          prevList.includes(doneLevel) ? prevList : [...prevList, doneLevel]
        );
        return nextLevel;
      });

      if (rewardCoins > 0) addCoins(rewardCoins);
      if (rewardCups > 0) addLeagueCups(rewardCups);
    },
    [addCoins, addLeagueCups]
  );

  const addCompletedLevel = useCallback((lvl: number) => {
    if (!Number.isFinite(lvl) || lvl < 1) return;
    const done = Math.floor(lvl);
    setCompletedLevels((prev) => (prev.includes(done) ? prev : [...prev, done]));
  }, []);

  // Can yenilenmesini zaman damgasına göre her saniye hesapla.
  useEffect(() => {
    if (!hydrated) return;
    if (lives >= MAX_LIVES) {
      setNextLifeMs(0);
      return;
    }
    const tick = () => {
      const now = Date.now();
      const cur = lives;
      if (cur >= MAX_LIVES) {
        setNextLifeMs(0);
        return;
      }
      let ts = livesTsRef.current;
      if (!ts) {
        ts = now;
        livesTsRef.current = now;
        setLivesTs(now);
      }
      const elapsed = Math.max(0, now - ts);
      const gained = Math.floor(elapsed / LIFE_REGEN_MS);
      const remaining = LIFE_REGEN_MS - (elapsed % LIFE_REGEN_MS);
      if (gained > 0) {
        const nextLives = Math.min(MAX_LIVES, cur + gained);
        const newTs = nextLives >= MAX_LIVES ? now : ts + gained * LIFE_REGEN_MS;
        livesTsRef.current = newTs;
        setLivesTs(newTs);
        setLives(nextLives);
        setNextLifeMs(nextLives >= MAX_LIVES ? 0 : remaining);
      } else {
        setNextLifeMs(remaining);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [lives, hydrated]);

  const loseLife = useCallback(() => {
    const now = Date.now();
    setLives((prev) => {
      if (prev <= 0) return 0;
      const next = prev - 1;
      if (prev >= MAX_LIVES) {
        // İlk kayıpta geri sayım başlar
        livesTsRef.current = now;
        setLivesTs(now);
        setNextLifeMs(LIFE_REGEN_MS);
      }
      return next;
    });
  }, []);

  const gainLife = useCallback(() => {
    const now = Date.now();
    setLives((prev) => {
      const next = Math.min(MAX_LIVES, prev + 1);
      if (next >= MAX_LIVES) {
        livesTsRef.current = now;
        setLivesTs(now);
        setNextLifeMs(0);
      }
      return next;
    });
  }, []);

  const refillLives = useCallback((n: number = MAX_LIVES) => {
    const now = Date.now();
    const next = Math.max(0, Math.min(MAX_LIVES, Math.floor(Number(n) || MAX_LIVES)));
    setLives(next);
    livesTsRef.current = now;
    setLivesTs(now);
    setNextLifeMs(next >= MAX_LIVES ? 0 : LIFE_REGEN_MS);
  }, []);

  const setThemeId = useCallback((id: string) => {
    setThemeIdState(id);
  }, []);

  const buyTheme = useCallback(
    (id: string, cost: number) => {
      // Obsidyen yalnızca 7. gün giriş ödülüyle açılır, mağazadan satın alınamaz.
      if (id === 'obsidian' && !obsidianUnlocked && !ownedThemes.includes('obsidian')) return false;
      if (ownedThemes.includes(id)) {
        setThemeIdState(id);
        return true;
      }
      if (!spendCoins(cost)) return false;
      setOwnedThemes((prev) => (prev.includes(id) ? prev : [...prev, id]));
      setThemeIdState(id);
      return true;
    },
    [obsidianUnlocked, ownedThemes, spendCoins]
  );

  const setObsidianUnlocked = useCallback((v: boolean) => {
    setObsidianUnlockedState(v);
    if (v) {
      setOwnedThemes((prev) => (prev.includes('obsidian') ? prev : [...prev, 'obsidian']));
    }
  }, []);

  const setRemoveAds = useCallback((v: boolean) => {
    const next = v === true;
    setRemoveAdsState(next);
    // Anında etki: true → bekleyen reklamlar durdurulur/yok edilir; false → yeniden hazırlanır.
    setAdsRemoved(next);
  }, []);

  const setSoundEnabled = useCallback((v: boolean) => {
    const next = v !== false;
    setSoundEnabledState(next);
    applySoundEnabled(next);
  }, []);

  const markDailyHardDone = useCallback(() => {
    setDailyHardDate(localDateKey());
    setDailyHardDone(true);
    // Günlük zor bölüm de kısa/günlük görev sayılır: seri ilerler.
    completeDailyGoal();
  }, [completeDailyGoal]);

  const markDailySolved = useCallback(
    (dateKey?: string) => {
      const key = typeof dateKey === 'string' && dateKey ? dateKey : localDateKey();
      setDailySolvedDate(key);
      // Günün bulmacası çözümü günlük seri hedefidir (yalnızca bugün için sayılır).
      if (key === localDateKey()) completeDailyGoal();
    },
    [completeDailyGoal]
  );

  // İnceleme istemi: politika uygunsa istek kaydedilir ve kısa gecikmeyle
  // StoreKit/Play penceresi tetiklenir (modal kapanma animasyonu bitmiş olsun).
  const maybeRequestReview = useCallback((lvl: number) => {
    const now = Date.now();
    const current = { reviewTimes: reviewRef.current.times, reviewLastLevel: reviewRef.current.lastLevel };
    if (!shouldRequestReview(lvl, current, now)) return;
    const next = recordReviewPrompt(lvl, current, now);
    reviewRef.current = { times: next.reviewTimes, lastLevel: next.reviewLastLevel };
    setReviewTimes(next.reviewTimes);
    setReviewLastLevel(next.reviewLastLevel);
    setTimeout(() => {
      void requestStoreReview();
    }, 650);
  }, []);

  const setNotificationsEnabled = useCallback((v: boolean) => {
    setNotificationsEnabledState(v === true);
  }, []);

  const markNotifPermissionAsked = useCallback(() => {
    setNotifPermissionAskedState(true);
  }, []);

  // Gün değişince (gece yarısı / uygulama ertesi gün öne gelince) günlük zor bölüm kilidi
  // açılır ve günlük görev sayaçları sıfırlanır.
  useEffect(() => {
    if (!hydrated) return;
    const checkDay = () => {
      const today = localDateKey();
      // Gün dönümünde günlük seri kalkan/kırılma uzlaştırması yapılır.
      reconcileStreakForToday();
      if (dailyHardDone && dailyHardDate !== today) {
        setDailyHardDone(false);
        setDailyHardDate(today);
      }
      if (questsLast !== today) {
        setQuests(DEFAULT_QUESTS);
        setQuestsLast(today);
      }
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkDay();
    });
    const id = setInterval(checkDay, 30000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, [hydrated, dailyHardDone, dailyHardDate, questsLast, reconcileStreakForToday]);

  const bumpQuest = useCallback((field: QuestField) => {
    setQuests((prev) => bumpQuestProgress(prev ?? DEFAULT_QUESTS, field));
  }, []);
  const markLevelCleared = useCallback(() => bumpQuest('p1'), [bumpQuest]);
  const markPowerupUsed = useCallback((_key: string) => bumpQuest('p2'), [bumpQuest]);
  const markUndoUsed = useCallback((_key: string) => bumpQuest('p2'), [bumpQuest]);
  const completeNoUndoLevel = useCallback((_lvl: number) => bumpQuest('p3'), [bumpQuest]);

  const setLang = useCallback((v: Lang) => {
    setLangState(v === 'en' ? 'en' : 'tr');
  }, []);

  const claimQuest = useCallback(
    (questId: string | number, rewardCoins = 15) => {
      const raw = typeof questId === 'number' ? questId + 1 : Number(String(questId).replace(/\D/g, ''));
      const idx = raw >= 1 && raw <= 3 ? raw - 1 : -1;
      if (idx < 0) return;
      const claimedKey = `c${idx + 1}` as 'c1' | 'c2' | 'c3';
      setQuests((prev) => {
        const cur = prev ?? DEFAULT_QUESTS;
        if (cur[claimedKey]) return cur;
        return { ...cur, [claimedKey]: true };
      });
      addCoins(rewardCoins);
    },
    [addCoins]
  );

  const bumpLoginStreak = useCallback((): number => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const { streak, last } = loginRef.current;
    // Aynı gün veya cihaz saati geri alınmışsa yeni claim yok.
    if (last && today <= last) return 0;

    const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;
    const prev = Math.max(1, Math.min(7, streak || 1));
    const nextDay = last === yesterday ? (prev >= 7 ? 1 : prev + 1) : 1;
    loginRef.current = { streak: nextDay, last: today };
    setLoginStreak(nextDay);
    setLoginLast(today);
    return nextDay;
  }, []);

  const resetProgress = useCallback(() => {
    coinsRef.current = 0;
    setCoinsState(0);
    setLevelState(1);
    setCompletedLevels([]);
    setLives(MAX_LIVES);
    livesTsRef.current = Date.now();
    setLivesTs(livesTsRef.current);
    setNextLifeMs(0);
    setThemeIdState('night');
    setOwnedThemes(['night']);
    setObsidianUnlockedState(false);
    setRemoveAdsState(false);
    setAdsRemoved(false);
    setSoundEnabledState(true);
    applySoundEnabled(true);
    setLeague(DEFAULT_LEAGUE);
    bestScoreRef.current = 0;
    setLeagueBestScore(0);
    const freshStreak = defaultDailyStreak();
    dailyStreakRef.current = freshStreak;
    setDailyStreak(freshStreak);
    const freshBox = defaultRewardBoxState();
    rewardBoxRef.current = freshBox;
    setRewardBox(freshBox);
    setDailyHardDone(false);
    setDailyHardDate('');
    setDailySolvedDate('');
    reviewRef.current = { times: [], lastLevel: 0 };
    setReviewTimes([]);
    setReviewLastLevel(0);
    setNotificationsEnabledState(false);
    setNotifPermissionAskedState(false);
    loginRef.current = { streak: 0, last: '' };
    setLoginStreak(0);
    setLoginLast('');
    setQuests(DEFAULT_QUESTS);
    setQuestsLast(localDateKey());
    void store.resetSave();
  }, []);

  const value = useMemo<GameContextValue>(
    () => ({
      coins,
      level,
      completedLevels,
      lives,
      nextLifeMs,
      themeId,
      ownedThemes,
      obsidianUnlocked,
      removeAds,
      soundEnabled,
      league,
      dailyHardDone,
      dailySolvedDate,
      loginStreak,
      loginLast,
      lang,
      quests,
      leagueBestScore,
      dailyStreak,
      completeDailyGoal,
      rewardBox,
      openRewardBox,
      setLang,
      setCoins,
      addCoins,
      spendCoins,
      setLevel,
      markLevelComplete,
      addCompletedLevel,
      loseLife,
      gainLife,
      refillLives,
      setThemeId,
      buyTheme,
      setObsidianUnlocked,
      setRemoveAds,
      setSoundEnabled,
      addLeagueCups,
      markDailyHardDone,
      markDailySolved,
      maybeRequestReview,
      notificationsEnabled,
      notifPermissionAsked,
      setNotificationsEnabled,
      markNotifPermissionAsked,
      markPowerupUsed,
      markUndoUsed,
      completeNoUndoLevel,
      markLevelCleared,
      claimQuest,
      bumpLoginStreak,
      resetProgress,
    }),
    [
      coins,
      level,
      completedLevels,
      lives,
      nextLifeMs,
      themeId,
      ownedThemes,
      obsidianUnlocked,
      removeAds,
      soundEnabled,
      league,
      dailyHardDone,
      dailySolvedDate,
      loginStreak,
      loginLast,
      lang,
      quests,
      leagueBestScore,
      dailyStreak,
      completeDailyGoal,
      rewardBox,
      openRewardBox,
      setLang,
      setCoins,
      addCoins,
      spendCoins,
      setLevel,
      markLevelComplete,
      addCompletedLevel,
      loseLife,
      gainLife,
      refillLives,
      setThemeId,
      buyTheme,
      setObsidianUnlocked,
      setRemoveAds,
      setSoundEnabled,
      addLeagueCups,
      markDailyHardDone,
      markDailySolved,
      maybeRequestReview,
      notificationsEnabled,
      notifPermissionAsked,
      setNotificationsEnabled,
      markNotifPermissionAsked,
      markPowerupUsed,
      markUndoUsed,
      completeNoUndoLevel,
      markLevelCleared,
      claimQuest,
      bumpLoginStreak,
      resetProgress,
    ]
  );

  // Disk okuması bitmeden arayüzü açma: ilk render'da hiçbir aksiyon alınamaz,
  // böylece "varsayılan 0 altın" diske geri yazılamaz.
  if (!hydrated) return null;

  return <GameCtx.Provider value={value}>{children}</GameCtx.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameCtx);
  if (!ctx) {
    throw new Error('useGame must be used within GameProvider');
  }
  return ctx;
}

export default GameCtx;

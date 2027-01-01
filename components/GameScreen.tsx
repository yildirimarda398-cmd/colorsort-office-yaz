import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Dimensions,
  Modal,
  Animated,
  Platform,
  ActivityIndicator,
  AppState,
  ScrollView,
} from 'react-native';
import { Undo2, Shuffle, Plus, Heart, Coins, Zap, Trophy, RotateCcw, Map as MapIcon, Timer } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Tube from './Tube';
import ThemeAtmosphere from './ThemeAtmosphere';
import BottomSheet from './BottomSheet';
import AdOverlay from './AdOverlay';
import RewardsSheet from './sheets/RewardsSheet';
import QuestsSheet from './sheets/QuestsSheet';
import LeagueSheet from './sheets/LeagueSheet';
import ShopSheet from './sheets/ShopSheet';
import LevelMap from './LevelMap';
import WinCelebration from './WinCelebration';
import { useGame, MAX_LIVES } from '../game/GameContext';
import { t } from '../game/i18n';
import { formatCountdown } from '../game/countdown';
import { getTheme } from '../game/themes';
import {
  generateLevel,
  isWin,
  canPour,
  pour,
  isComplete,
  shuffleTubes,
  topRun,
} from '../game/levelGenerator';
import {
  INITIAL_ATTEMPT,
  analyzeBoard,
  applyValidMove,
  applyWrongMove,
  comboAfterUndo,
  comboPitchRate,
  emptyCombo,
  expireRecovery,
  hitStopMsForCombo,
  multiplierLabel,
  nextAttempt,
  recoverStreak,
  recoveryRemainingMs,
  type ComboState,
} from '../game/coreFlow';
import { dailyPuzzleFor, localDateKey } from '../game/dailyPuzzle';
import { buildShareText } from '../game/share';
import { shareText } from '../game/shareService';
import { syncDailyReminder, syncOneShotNotifications, requestNotificationPermission } from '../game/notifications';
import { trackEvent } from '../game/analytics';
import {
  showRewardedAd,
  ENABLE_IAP_AND_ADS,
  getRewardedStatus,
  subscribeRewardedAd,
  retryRewardedAd,
  type AdResult,
} from '../game/adService';
import { playSound } from '../game/soundService';
import { shouldGrantReward } from '../game/adPolicy';

type SheetId = 'rewards' | 'quests' | 'league' | 'shop' | 'levels' | null;

// Geri Al geçmişi: tahta + taşan tüp sayısı + hamle öncesi kombo anlık görüntüsü.
type HistoryEntry = { tubes: number[][]; extra: number; combo: ComboState };

let Haptics: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  Haptics = require('expo-haptics');
} catch {
  Haptics = null;
}

const triggerHaptic = (type: 'light' | 'medium' | 'success' | 'error') => {
  if (!Haptics || Platform.OS === 'web') return;
  try {
    if (type === 'light') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else if (type === 'medium') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else if (type === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (type === 'error') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  } catch {
    // sessizce geç
  }
};

function isUniform(tube: number[]): boolean {
  return tube.length > 0 && tube.every((c) => c === tube[0]);
}

function hasAnyValidMove(
  tubes: number[][],
  lastMove?: { from: number; to: number } | null
): boolean {
  for (let i = 0; i < tubes.length; i++) {
    const src = tubes[i];
    if (src.length === 0 || isComplete(src)) continue;
    for (let j = 0; j < tubes.length; j++) {
      if (i === j || isComplete(tubes[j])) continue;
      const dst = tubes[j];
      if (!canPour(src, dst)) continue;

      // Son hamlenin geri alınması (A→B, B→A) ilerleme sayılmaz.
      if (lastMove && lastMove.from === j && lastMove.to === i) continue;

      // Tek renkli bir tüpü boş tüpe tamamen taşımak sadece yer değiştirmedir.
      if (dst.length === 0 && isUniform(src)) continue;

      return true;
    }
  }
  return false;
}

export default function GameScreen() {
  const g = useGame();
  const { lang, level, coins, lives, nextLifeMs } = g;
  const theme = useMemo(() => getTheme(g.themeId), [g.themeId]);

  const [tubes, setTubes] = useState<number[][]>(() => generateLevel(1));
  const [selected, setSelected] = useState<number | null>(null);
  const [extraTubes, setExtraTubes] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  // Anında Tekrar: aynı tahtanın başlangıç anlık görüntüsü ve deneme sayacı.
  const initialBoardRef = useRef<{ tubes: number[][]; extra: number } | null>(null);
  const [attemptCount, setAttemptCount] = useState<number>(INITIAL_ATTEMPT);
  const attemptRef = useRef<number>(INITIAL_ATTEMPT);
  // Kombo & Seri Çarpanı durumu (ref senkron karar, state görünüm için).
  const [combo, setCombo] = useState<ComboState>(() => emptyCombo());
  const comboRef = useRef<ComboState>(combo);
  const [recoveryLeftMs, setRecoveryLeftMs] = useState(0);
  // Hit-stop: hamle sonrası çok kısa girdi dondurma (çarpanla ölçekli, <= 1.35x).
  const hitStopUntilRef = useRef(0);
  const [usedUndo, setUsedUndo] = useState(false);
  const [sheet, setSheet] = useState<SheetId>(null);
  const [adRemaining, setAdRemaining] = useState<number | null>(null);
  const [winOpen, setWinOpen] = useState(false);
  const [livesOpen, setLivesOpen] = useState(false);
  const [stuckOpen, setStuckOpen] = useState(false);
  // "Devam Et · +1 Tüp" butonu: reklam izlenirken/beklenirken kilit (çift tıklama önlenir).
  const [continueBusy, setContinueBusy] = useState(false);
  const continueBusyRef = useRef(false);
  // "Devam Et" reklam oturumu: modal kapatılınca/yeniden başlatılınca artar.
  const adSessionRef = useRef(0);
  // Aynı anda yalnızca tek reklam oturumu (ödüllü reklam çift tetikleme kilidi).
  const adBusyRef = useRef(false);
  // "gameover_continue_tube" ödüllü reklamının anlık durumu: buton metni buna göre değişir.
  const continueAdStatus = useSyncExternalStore(subscribeRewardedAd, () =>
    getRewardedStatus('continue_tube')
  );
  const [rewardCoins, setRewardCoins] = useState(0);
  // Sonuç paylaşımı için: bu tahtada yapılan geçerli hamle sayısı ve çözüm süresi.
  const [moves, setMoves] = useState(0);
  const [solveMs, setSolveMs] = useState(0);
  const movesRef = useRef(0);
  const levelStartRef = useRef<number>(Date.now());
  const [pointBase, setPointBase] = useState(0);
  const [pointBonus, setPointBonus] = useState(0);
  const [pointTotal, setPointTotal] = useState(0);
  const [doubled, setDoubled] = useState(false);
  // 2x altın ödülünün senkron çift uygulanmasını engelleyen ref aynası.
  const doubledRef = useRef(false);
  const [noUndoBonus, setNoUndoBonus] = useState(false);
  const [pourKey, setPourKey] = useState(0);
  const [toast, setToast] = useState('');
  const [hardMode, setHardMode] = useState(false);
  // Günün bulmacası modu: normal seviye ilerlemesinden bağımsızdır.
  const [dailyMode, setDailyMode] = useState(false);
  const [dailyDateKey, setDailyDateKey] = useState('');
  const [levelOutcome, setLevelOutcome] = useState<'playing' | 'lost' | 'won'>('playing');
  const hasLostCurrentLevel = levelOutcome === 'lost';
  const livesDeductedForLossRef = useRef(false);
  const lastMoveRef = useRef<{ from: number; to: number } | null>(null);
  const loseLifeRef = useRef(g.loseLife);
  loseLifeRef.current = g.loseLife;

  const deductLifeForLossOnce = useCallback(() => {
    if (livesDeductedForLossRef.current) return;
    livesDeductedForLossRef.current = true;
    loseLifeRef.current();
  }, []);
  const pourAnim = useRef(new Animated.Value(0)).current;
  const boardScale = useRef(new Animated.Value(1)).current;

  const resetCurrentLevel = useCallback((markLost = false) => {
    // Bekleyen kayıp/hamle kilidi ve seçim her durumda temizlenir.
    adSessionRef.current += 1;
    setStuckOpen(false);
    setSelected(null);
    let nextTubes: number[][];
    let nextExtra = 0;
    if (dailyMode) {
      // Deterministik: aynı yerel tarih anahtarı herkeste aynı tahtayı üretir.
      nextTubes = dailyPuzzleFor(dailyDateKey || localDateKey());
    } else if (hardMode) {
      const next = generateLevel(Math.max(12, level + 10));
      nextTubes = [...next, []];
      nextExtra = 1;
    } else {
      nextTubes = generateLevel(level);
    }
    // Anında Tekrar için aynı tahtanın başlangıç anlık görüntüsü saklanır.
    initialBoardRef.current = { tubes: nextTubes.map((tt) => [...tt]), extra: nextExtra };
    setTubes(nextTubes);
    setExtraTubes(nextExtra);
    setSelected(null);
    setHistory([]);
    setUsedUndo(false);
    setWinOpen(false);
    setDoubled(false);
    doubledRef.current = false;
    lastMoveRef.current = null;
    // Yeni tahta: hamle sayacı, süre, deneme sayısı ve kombo sıfırlanır.
    movesRef.current = 0;
    setMoves(0);
    setSolveMs(0);
    levelStartRef.current = Date.now();
    attemptRef.current = INITIAL_ATTEMPT;
    setAttemptCount(INITIAL_ATTEMPT);
    comboRef.current = emptyCombo();
    setCombo(comboRef.current);
    setRecoveryLeftMs(0);
    hitStopUntilRef.current = 0;
    if (markLost) {
      deductLifeForLossOnce();
      setLevelOutcome('lost');
    } else {
      setLevelOutcome('playing');
    }
    // Yeni deneme başladığında sonraki kayıp için sayaç sıfırlanır.
    livesDeductedForLossRef.current = false;
  }, [level, hardMode, dailyMode, dailyDateKey]);

  useEffect(() => {
    resetCurrentLevel();
  }, [resetCurrentLevel]);

  /** Kombo durumunu ref + state birlikte günceller (ref senkron karar verir). */
  const commitCombo = useCallback((next: ComboState) => {
    comboRef.current = next;
    setCombo(next);
  }, []);

  // Anında Tekrar (Geometry Dash): bölüm sonu veya sıkışma anında menüye/onaya
  // girmeden AYNI başlangıç tahtasını yeniden kurar, attemptCount'u artırır.
  // Ses akışı kesilmez: initAudio/stop/pause yok; mevcut efekt havuzu korunur.
  const instantRetry = useCallback(() => {
    const start = initialBoardRef.current;
    // Bekleyen reklam/geri alma oturumu iptal edilir (geç gelen ödül yeni denemeye uygulanmaz).
    adSessionRef.current += 1;
    setStuckOpen(false);
    setWinOpen(false);
    setSelected(null);
    if (start) {
      setTubes(start.tubes.map((tt) => [...tt]));
      setExtraTubes(start.extra);
    }
    setHistory([]);
    setUsedUndo(false);
    setDoubled(false);
    doubledRef.current = false;
    lastMoveRef.current = null;
    movesRef.current = 0;
    setMoves(0);
    setSolveMs(0);
    levelStartRef.current = Date.now();
    livesDeductedForLossRef.current = false;
    setLevelOutcome('playing');
    comboRef.current = emptyCombo();
    setCombo(comboRef.current);
    setRecoveryLeftMs(0);
    hitStopUntilRef.current = 0;
    attemptRef.current = nextAttempt(attemptRef.current);
    setAttemptCount(attemptRef.current);
    triggerHaptic('light');
    // Kısa dokunma sesi: başka seslerin (ör. win/lose) üzerine kesme yapmaz.
    playSound('tap');
  }, []);

  useEffect(() => {
    resetCurrentLevel();
  }, [resetCurrentLevel]);

  const showToast = useCallback((msg: string, durationMs = 1600) => {
    setToast(msg);
    setTimeout(() => setToast(''), durationMs);
  }, []);

  // Kurtarma penceresi zamanlayıcısı: süre dolunca seri sıfırlanır; neyin
  // sıfırlandığı (çarpan → x1, kombo puanı) toast ile bildirilir.
  useEffect(() => {
    if (!combo.recovery) {
      setRecoveryLeftMs(0);
      return;
    }
    const tick = () => {
      const now = Date.now();
      const cur = comboRef.current;
      if (!cur.recovery) {
        setRecoveryLeftMs(0);
        return;
      }
      const left = recoveryRemainingMs(cur, now);
      if (left <= 0) {
        const expired = expireRecovery(cur, now);
        if (expired !== cur) {
          commitCombo(expired);
          if (expired.lastBreak) {
            showToast(
              `${t(lang, 'streakBroken')}: ${multiplierLabel(expired.lastBreak.multiplier)} → x1 · ${expired.lastBreak.lostScore} ${t(lang, 'comboScore')}`,
              2000
            );
          }
        }
        setRecoveryLeftMs(0);
      } else {
        setRecoveryLeftMs(left);
      }
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [combo.recovery, commitCombo, lang, showToast]);

  // Yanlış dokunuşta açılan pencerede "Seriyi Kurtar": tahta değişmediği için doğrudan korunur.
  const onRescueStreak = useCallback(() => {
    const res = recoverStreak(comboRef.current, Date.now());
    commitCombo(res.state);
    setRecoveryLeftMs(0);
    if (res.recovered) {
      triggerHaptic('success');
      showToast(t(lang, 'streakKept'), 1200);
    } else if (res.state.lastBreak) {
      showToast(
        `${t(lang, 'streakBroken')}: ${multiplierLabel(res.state.lastBreak.multiplier)} → x1`,
        1800
      );
    }
  }, [commitCombo, lang, showToast]);

  const startAd = useCallback(
    async (onReward: () => void, placement: 'double_gold' | 'continue_tube' = 'double_gold') => {
      // Çift tetikleme engeli: aynı anda tek reklam/ödül oturumu çalışır.
      if (adBusyRef.current) return;
      const session = adSessionRef.current;
      // Reklamları kaldırma satın alınmışsa reklam GÖSTERİLMEZ; oturum hâlâ
      // geçerliyse ödül doğrudan uygulanır (mevcut ücretsiz devam hakkı korunur).
      if (g.removeAds) {
        adBusyRef.current = true;
        try {
          if (adSessionRef.current === session) onReward();
        } finally {
          // Hızlı ardışık dokunuşlarda aynı ödülün iki kez uygulanmasını önle.
          setTimeout(() => {
            adBusyRef.current = false;
          }, 250);
        }
        return;
      }
      if (!ENABLE_IAP_AND_ADS) {
        // Reklam akışı kapalı: ücretsiz ödül VERİLMEZ, yalnızca bilgi gösterilir.
        showToast(t(lang, 'adFallbackReward'), 2400);
        return;
      }
      adBusyRef.current = true;
      let res: AdResult | undefined;
      try {
        res = await showRewardedAd(placement, (ms) => setAdRemaining(ms));
      } catch (err) {
        // showRewardedAd normalde fırlatmaz; beklenmedik hata yine de loglanır.
        console.warn('[ads] startAd beklenmedik hata:', err);
        res = { rewarded: false, fallback: false, reason: 'error' };
      } finally {
        adBusyRef.current = false;
        setAdRemaining(null);
      }
      // Bu arada Anında Tekrar / Yeniden Başlat / Kapat yapıldıysa geç gelen ödül uygulanmaz.
      if (adSessionRef.current !== session) return;
      // Ödül yalnızca gerçekten kazanıldıysa verilir; fallback/sahte sonuç asla ödül vermez.
      if (shouldGrantReward(res)) {
        onReward();
        return;
      }
      if (res?.reason === 'closed_early') {
        // Kullanıcı ödülü almadan kapattı: ödül verilmez, kısa bilgi gösterilir.
        showToast(t(lang, 'adClosedEarly'));
        return;
      }
      if (res?.reason === 'busy') {
        // Zaten açık bir reklam oturumu var: ek ödül/kesinti yok.
        return;
      }
      // Reklam hazır değil / yüklenemedi / hata / zaman aşımı: ÖDÜL VERİLMEZ.
      // Kullanıcıya tekrar denemesi söylenir; sıradaki reklam arka planda yüklenmeye devam eder.
      showToast(t(lang, 'adFallbackReward'), 2400);
    },
    [g.removeAds, lang, showToast]
  );

  const pulseBoard = () => {
    Animated.sequence([
      Animated.timing(boardScale, { toValue: 1.018, duration: 90, useNativeDriver: true }),
      Animated.spring(boardScale, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }),
    ]).start();
  };

  // Hit-stop: kısa süreli tahta vurgusu; süre çarpanla en fazla 1.35x'e büyür.
  const hitStopPulse = (stopMs: number) => {
    const half = Math.max(1, Math.round(stopMs / 2));
    Animated.sequence([
      Animated.timing(boardScale, { toValue: 1.014, duration: half, useNativeDriver: true }),
      Animated.timing(boardScale, { toValue: 1, duration: half, useNativeDriver: true }),
    ]).start();
  };

  const onTubePress = (idx: number) => {
    if (winOpen || stuckOpen || adRemaining != null) return;
    // Hit-stop penceresi: son çarpanlı hamlenin hemen ardından çok kısa girdi dondurma.
    if (Date.now() < hitStopUntilRef.current) return;
    if (!tubes[idx]) return;
    if (isComplete(tubes[idx])) return;

    if (selected == null) {
      if (tubes[idx].length > 0) {
        setSelected(idx);
        triggerHaptic('light');
        playSound('tap');
      }
      return;
    }
    if (selected === idx) {
      setSelected(null);
      triggerHaptic('light');
      playSound('tap');
      return;
    }
    if (canPour(tubes[selected], tubes[idx])) {
      const before = [...tubes.map((tt) => [...tt])];
      const beforeExtra = extraTubes;
      const beforeCombo = comboRef.current;
      // Hamlede üst üste taşınacak aynı renk birim sayısı (tek hamle kombo gücü).
      const unitsMoved = topRun(tubes[selected]);
      const next = tubes.map((tt) => [...tt]);
      const res = pour(next[selected], next[idx]);
      next[selected] = res.from;
      next[idx] = res.to;
      const completed = isComplete(next[idx]);

      setHistory((h) => [...h, { tubes: before, extra: beforeExtra, combo: beforeCombo }]);
      setTubes(next);
      setPourKey((k) => k + 1);
      lastMoveRef.current = { from: selected, to: idx };
      movesRef.current += 1;
      setMoves(movesRef.current);
      setSelected(null);

      // Kombo & Seri Çarpanı: taşınan birim + tamamlanan tüp bonusu + ardışık zincir.
      const step = applyValidMove(beforeCombo, { unitsMoved, completedTube: completed });
      commitCombo(step.state);
      const pitch = comboPitchRate(step.state.multiplier);
      const hitStopMs =
        completed || step.state.multiplier >= 2 ? hitStopMsForCombo(step.state.multiplier) : 0;
      if (hitStopMs > 0) {
        hitStopUntilRef.current = Date.now() + hitStopMs;
      }
      // Geçerli hamle: tek ses — kombo çarpanıyla sınırlı pitch artışı (<= 1.35x).
      playSound('pour', { rate: pitch });

      if (completed) {
        triggerHaptic('success');
        hitStopPulse(hitStopMs > 0 ? hitStopMs : hitStopMsForCombo(1));
      } else {
        triggerHaptic('medium');
      }

      Animated.sequence([
        Animated.timing(pourAnim, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.timing(pourAnim, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]).start();

      if (isWin(next)) {
        triggerHaptic('success');
        setTimeout(() => finishLevel(), 480);
      } else if (!hasAnyValidMove(next, lastMoveRef.current)) {
        triggerHaptic('error');
        playSound('lose');
        deductLifeForLossOnce();
        setLevelOutcome('lost');
        // Sıkışma anı: x3+ seri hemen sıfırlanmaz; kurtarma / geri al penceresi açılır.
        const wrong = applyWrongMove(comboRef.current, {
          reason: 'stuck',
          undoAvailable: true,
          now: Date.now(),
        });
        commitCombo(wrong.state);
        if (wrong.outcome === 'reset' && wrong.breakInfo) {
          showToast(
            `${t(lang, 'streakBroken')}: ${multiplierLabel(wrong.breakInfo.multiplier)} → x1 · ${wrong.breakInfo.lostScore} ${t(lang, 'comboScore')}`,
            2000
          );
        }
        setTimeout(() => setStuckOpen(true), 320);
      }
    } else if (tubes[idx].length > 0) {
      setSelected(idx);
      triggerHaptic('light');
      playSound('tap');
    } else {
      // Geçersiz hamle (hedef tüp dolu/uyumsuz veya boş tüpe tek renkli tüp): ses + titreşim.
      setSelected(null);
      triggerHaptic('error');
      playSound('invalid');
      // x3+ seride tek yanlış dokunuş seriyi sıfırlamaz: kurtarma penceresi açılır.
      const wrong = applyWrongMove(comboRef.current, {
        reason: 'invalid_move',
        undoAvailable: false,
        now: Date.now(),
      });
      commitCombo(wrong.state);
      if (wrong.outcome === 'reset' && wrong.breakInfo) {
        showToast(
          `${t(lang, 'streakBroken')}: ${multiplierLabel(wrong.breakInfo.multiplier)} → x1 · ${wrong.breakInfo.lostScore} ${t(lang, 'comboScore')}`,
          1800
        );
      }
    }
  };

  const finishLevel = () => {
    playSound('win');
    livesDeductedForLossRef.current = false;
    setLevelOutcome('won');
    const durationMs = Math.max(0, Date.now() - levelStartRef.current);
    setSolveMs(durationMs);
    if (dailyMode) {
      // Günün bulmacası: seviye ilerlemesini ve completedLevels'ı değiştirmez.
      // Aynı gün için ödül yalnızca ilk çözümde verilir.
      const doneKey = dailyDateKey || localDateKey();
      const firstSolve = g.dailySolvedDate !== doneKey;
      const base = 12;
      const bonus = !usedUndo ? 3 : 0;
      setRewardCoins(firstSolve ? base + bonus : 0);
      setNoUndoBonus(firstSolve && bonus > 0);
      setPointBase(firstSolve ? 20 : 0);
      setPointBonus(0);
      setPointTotal(firstSolve ? 20 : 0);
      setWinOpen(true);
      trackEvent('daily_complete', {
        dateKey: doneKey,
        moves: movesRef.current,
        durationMs,
        firstSolve: firstSolve ? 1 : 0,
      });
      if (firstSolve) {
        g.addCoins(base + bonus);
        g.addLeagueCups(20);
        g.markDailySolved(doneKey);
        // Bildirim izni ilk kez günün bulmacası tamamlandığında istenir (yalnızca bir kez).
        if (!g.notifPermissionAsked) {
          g.markNotifPermissionAsked();
          const enableNotifications = g.setNotificationsEnabled;
          setTimeout(() => {
            void requestNotificationPermission().then((granted) => {
              if (granted) enableNotifications(true);
            });
          }, 900);
        }
      }
      return;
    }
    const firstClear = !g.completedLevels.includes(level);
    const basePts = hardMode ? 28 : 12;
    const bonusPts = firstClear && !usedUndo ? 5 : 0;
    const earned = firstClear ? basePts + bonusPts : 0;

    const base = hardMode ? 20 : 6 + Math.min(4, Math.floor(level / 10));
    const bonus = !usedUndo ? 3 : 0;
    setRewardCoins(base + bonus);
    setNoUndoBonus(bonus > 0);
    setPointBase(firstClear ? basePts : 0);
    setPointBonus(bonusPts);
    setPointTotal(earned);
    setWinOpen(true);
    g.addCoins(base + bonus);
    g.addLeagueCups(earned);
    if (firstClear) g.addCompletedLevel(level);
    // Günlük görev sayaçları: "3 bölüm geç" her bölüm bitişinde (zor mod dahil) artar.
    g.markLevelCleared();
    if (!usedUndo) g.completeNoUndoLevel(level);
    if (hardMode) {
      g.markDailyHardDone();
    }
    trackEvent('level_complete', {
      level,
      moves: movesRef.current,
      durationMs,
      firstClear: firstClear ? 1 : 0,
      hardMode: hardMode ? 1 : 0,
    });
  };

  const undo = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    // Kombo geri alma: açık kurtarma penceresi varsa seri korunur; pencere
    // kapandıysa/seri zaten kırıldıysa sıfırlama kesin kalır.
    const comboRes = comboAfterUndo(comboRef.current, last.combo ?? null, Date.now());
    commitCombo(comboRes.state);
    setRecoveryLeftMs(0);
    hitStopUntilRef.current = 0;
    setTubes(last.tubes);
    setExtraTubes(last.extra);
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
    // Modal kapanıyor: bekleyen reklam ödülü varsa iptal edilir.
    adSessionRef.current += 1;
    setStuckOpen(false);
    lastMoveRef.current = null;
    livesDeductedForLossRef.current = false;
    setLevelOutcome('playing');
    setUsedUndo(true);
    g.markUndoUsed('undo');
    triggerHaptic('light');
    playSound('undo');
    if (comboRes.kept) {
      if (comboRes.state.multiplier >= 3) {
        showToast(`${t(lang, 'streakKept')}: ${multiplierLabel(comboRes.state.multiplier)}`, 1200);
      }
    } else if (comboRes.state.lastBreak) {
      showToast(
        `${t(lang, 'streakBroken')}: ${multiplierLabel(comboRes.state.lastBreak.multiplier)} → x1`,
        1800
      );
    }
  };

  const doShuffle = () => {
    setTubes((cur) => shuffleTubes(cur));
    setSelected(null);
    setStuckOpen(false);
    lastMoveRef.current = null;
    triggerHaptic('medium');
    playSound('tap');
    pulseBoard();
  };

  const buyJoker = (cost: number, action: () => void, key = 'joker') => {
    if (g.spendCoins(cost)) {
      action();
      g.markPowerupUsed(key);
    } else if (ENABLE_IAP_AND_ADS) {
      startAd(() => {
        action();
        g.markPowerupUsed(key);
        showToast(t(lang, 'adReward'));
      });
    } else {
      showToast(t(lang, 'notEnoughCoins'));
      triggerHaptic('error');
    }
  };

  const onUndo = () => buyJoker(25, undo, 'undo');
  const onShuffle = () => buyJoker(30, doShuffle, 'shuffle');
  // Ödülle/altınla verilen +1 tüp: tek yerde tanımlı ki reklamla devam butonu
  // tekrar reklam istemesin veya altın düşmesin.
  const grantAddTube = () => {
    setExtraTubes((n) => n + 1);
    setTubes((cur) => [...cur.map((tt) => [...tt]), []]);
    setStuckOpen(false);
    triggerHaptic('success');
    playSound('tap');
    pulseBoard();
  };
  const onAddTube = () => buyJoker(20, grantAddTube, 'addTube');

  // Kaybettin modalındaki "Devam Et · +1 Tüp": reklamları kaldırma alınmışsa ödül doğrudan,
  // değilse rewarded ad gösterilir; reklam yüklenemezse ödül VERİLMEZ, tekrar dene mesajı çıkar.
  // continueBusyRef çift tıklamayı senkron olarak engeller.
  const onContinueWithTube = async () => {
    if (continueBusyRef.current) return;
    continueBusyRef.current = true;
    setContinueBusy(true);
    // Oturum numarası: kullanıcı reklam beklerken Kapat / Yeniden Başlat / Geri Al derse
    // numara artar ve geç dönen ödül yeni tahtaya uygulanmaz (hayalet +1 tüp olmaz).
    const session = adSessionRef.current;
    const reward = () => {
      if (adSessionRef.current !== session) return;
      livesDeductedForLossRef.current = false;
      setLevelOutcome('playing');
      grantAddTube();
    };
    try {
      if (g.removeAds) {
        // Reklamları kaldırma satın alınmış: reklam gerekmez, ödül doğrudan verilir.
        reward();
        showToast(t(lang, 'adReward'));
      } else {
        // startAd: "gameover_continue_tube" placement'ı için rewarded ad hazırsa gösterir +
        // tamamlanınca ödül verir. Reklam yüklenemezse ödül VERİLMEZ, tekrar dene mesajı çıkar.
        await startAd(reward, 'continue_tube');
      }
    } finally {
      continueBusyRef.current = false;
      setContinueBusy(false);
    }
  };

  // Kaybettin modalı akışları: ikisi de overlay kilidini (stuckOpen) bırakır ve her zaman
  // kullanılabilir (reklam beklerken kilitlenmez). Oturum artırılır → geç gelen reklam ödülü iptal.
  const onCloseStuck = () => {
    adSessionRef.current += 1;
    setStuckOpen(false);
    setSelected(null);
  };
  const onRestartStuck = () => {
    adSessionRef.current += 1;
    resetCurrentLevel(true);
  };

  const onEnterHardMode = () => {
    if (hardMode || dailyMode) return;
    setHardMode(true);
    const next = generateLevel(Math.max(12, level + 10));
    const hardTubes = [...next, []];
    initialBoardRef.current = { tubes: hardTubes.map((tt) => [...tt]), extra: 1 };
    setTubes(hardTubes);
    setExtraTubes(1);
    setSelected(null);
    setHistory([]);
    setUsedUndo(false);
    setStuckOpen(false);
    setWinOpen(false);
    movesRef.current = 0;
    setMoves(0);
    setSolveMs(0);
    levelStartRef.current = Date.now();
    attemptRef.current = INITIAL_ATTEMPT;
    setAttemptCount(INITIAL_ATTEMPT);
    comboRef.current = emptyCombo();
    setCombo(comboRef.current);
    setRecoveryLeftMs(0);
    hitStopUntilRef.current = 0;
    triggerHaptic('medium');
    playSound('tap');
    pulseBoard();
  };

  const onWatchLifeAd = () => {
    startAd(() => {
      g.gainLife();
      setLivesOpen(false);
      showToast(t(lang, 'adReward'));
    });
  };

  const onCoinFillLives = () => {
    if (g.spendCoins(40)) {
      g.refillLives(5);
      setLivesOpen(false);
      triggerHaptic('success');
    } else {
      showToast(t(lang, 'notEnoughCoins'));
      triggerHaptic('error');
    }
  };

  const onDoubleReward = () => {
    // 2x altın yalnızca bir kez uygulanır (senkron hızlı çift dokunuş + async reklam kilidi).
    if (doubledRef.current) return;
    startAd(() => {
      if (doubledRef.current) return;
      // placement varsayılanı: double_gold
      doubledRef.current = true;
      g.addCoins(rewardCoins);
      setDoubled(true);
      showToast(t(lang, 'adReward'));
      triggerHaptic('success');
    });
  };

  const startHardLevel = () => {
    if (g.dailyHardDone) return;
    if (lives <= 0) {
      setLivesOpen(true);
      return;
    }
    setSheet(null);
    g.loseLife();
    setHardMode(true);
  };

  // Günün bulmacasını başlat: yerel tarih anahtarı sabitlenir, tahta deterministik üretilir.
  const startDaily = () => {
    const key = localDateKey();
    setSheet(null);
    if (hardMode) setHardMode(false);
    if (dailyMode && dailyDateKey === key) {
      resetCurrentLevel();
    } else {
      setDailyDateKey(key);
      setDailyMode(true);
    }
    triggerHaptic('light');
    playSound('tap');
  };

  const onNextLevel = () => {
    setWinOpen(false);
    if (dailyMode) {
      // Günlük moddan çık: normal seviyeye dön (seviye numarası değişmez).
      setDailyMode(false);
      triggerHaptic('light');
      playSound('tap');
      return;
    }
    if (lives < 5) g.gainLife();
    if (hardMode) {
      setHardMode(false);
    } else {
      g.markLevelComplete(level, 0, 0);
      // İnceleme penceresi yalnızca normal bölüm bitişlerinde ve 10. bölümden sonra sorulur.
      g.maybeRequestReview(level);
    }
    triggerHaptic('light');
    playSound('tap');
  };

  // Sonuç paylaşımı: hamle sayısı, süre ve App Store linki sistem paylaşım penceresine gider.
  // Günlük modda başlıkta seviye yerine tarih anahtarı (YYYY-MM-DD) kullanılır.
  const onShareResult = async () => {
    const text = buildShareText({
      lang,
      level,
      dailyDateKey: dailyMode ? dailyDateKey || localDateKey() : undefined,
      moves,
      durationMs: solveMs,
    });
    const outcome = await shareText(text);
    if (outcome === 'copied') showToast(t(lang, 'shareCopied'));
    if (outcome === 'shared' || outcome === 'copied') {
      trackEvent('share_result', {
        mode: dailyMode ? 'daily' : hardMode ? 'hard' : 'level',
        level,
        moves,
        durationMs: solveMs,
        via: outcome,
      });
    }
    triggerHaptic('light');
  };

  const onSelectLevel = (lvl: number) => {
    if (!Number.isFinite(lvl) || lvl < 1) return;
    const target = Math.floor(lvl);
    if (hardMode) setHardMode(false);
    g.setLevel(target);
    setSheet(null);
    triggerHaptic('light');
    playSound('tap');
  };

  const tabs: { id: Exclude<SheetId, null>; label: string; icon: React.ReactNode }[] = [
    { id: 'levels', label: t(lang, 'levels'), icon: <MapIcon size={20} color="#94A3B8" /> },
    { id: 'rewards', label: t(lang, 'rewards'), icon: <Zap size={20} color="#94A3B8" /> },
    { id: 'quests', label: t(lang, 'quests'), icon: <Undo2 size={20} color="#94A3B8" /> },
    { id: 'league', label: t(lang, 'league'), icon: <Trophy size={20} color="#94A3B8" /> },
    { id: 'shop', label: t(lang, 'shop'), icon: <Coins size={20} color="#94A3B8" /> },
  ];

  const W = Dimensions.get('window').width;
  const cols = Math.min(5, Math.max(1, tubes.length));
  const tubeW = Math.min(52, (W - 44) / cols - 12);
  const tubeH = tubeW * 2.65;

  // "Devam Et · +1 Tüp" butonu:
  //   free        → reklamları kaldırma satın alınmış: "Devam Et · +1 Tüp (Ücretsiz)"
  //   watch       → reklam yüklendi: "Reklam İzle (+1 Tüp)"
  //   loading     → reklam arka planda yükleniyor: disabled + spinner "Reklam Yükleniyor..."
  //   retry       → reklam yüklenemedi/no-fill: etkin "Reklamı Yeniden Dene" (hemen yeniden yükler)
  //   unavailable → reklamlar kapalı: reklam butonu gösterilmez; Yeniden Başlat / Kapat / Geri Al
  // Ücretsiz ödül/altın/devam yalnızca 'free' (removeAds sahibi) durumunda verilir.
  const continueMode: 'free' | 'watch' | 'loading' | 'retry' | 'unavailable' = g.removeAds
    ? 'free'
    : !ENABLE_IAP_AND_ADS || continueAdStatus === 'disabled'
    ? 'unavailable'
    : continueAdStatus === 'loaded'
    ? 'watch'
    : continueAdStatus === 'error'
    ? 'retry'
    : 'loading';
  const continueDisabled =
    continueBusy || continueMode === 'loading' || continueMode === 'unavailable';
  const continueLabel = continueBusy
    ? t(lang, 'adPlaying')
    : continueMode === 'watch'
    ? t(lang, 'continueWithAdTube')
    : continueMode === 'loading'
    ? t(lang, 'adLoading')
    : continueMode === 'retry'
    ? t(lang, 'adRetry')
    : continueMode === 'unavailable'
    ? ''
    : t(lang, 'continueTubeFree');
  // Açıklama metni, butonun durumuyla aynı şeyi anlatır:
  //   watch → reklamla +1 tüp, loading → reklam hazırlanıyor, retry → yeniden dene / yeniden başlat,
  //   unavailable → seçenekler, free → seçenekler.
  const continueSubtitle = continueBusy && continueMode !== 'free'
    ? t(lang, 'adPlaying')
    : continueMode === 'watch'
    ? t(lang, 'noMovesSubAd')
    : continueMode === 'loading'
    ? t(lang, 'noMovesSubAdLoading')
    : continueMode === 'retry'
    ? t(lang, 'noMovesSubAdFailed')
    : t(lang, 'noMovesSub');

  const onContinuePress = () => {
    if (continueMode === 'retry') {
      // Reklam yüklenemedi/no-fill: kullanıcı beklemeden hemen yeniden yüklemeyi dener.
      triggerHaptic('light');
      retryRewardedAd('continue_tube');
      return;
    }
    void onContinueWithTube();
  };

  const safeNextMs = Number.isFinite(nextLifeMs) ? Math.max(0, nextLifeMs) : 0;
  const lifeCountdown = formatCountdown(safeNextMs);
  // Tek seferlik bildirim senkronu en güncel sayaç değerini ref'ten okur
  // (effect her saniye yeniden kurulmasın diye nextLifeMs bağımlılıkta tutulmaz).
  const nextLifeMsRef = useRef(nextLifeMs);
  nextLifeMsRef.current = nextLifeMs;

  useEffect(() => {
    if (lives === 0) setLivesOpen(true);
  }, [lives]);

  // Günlük hatırlatma + gerçek zamanlı tek seferlik bildirimler (can hazır / seri riski):
  // açık/kapalı ayara, günlük çözüm durumuna, can durumuna ve dile göre senkronize edilir.
  // Uygulama öne geldiğinde ve 30 sn'de bir yeniden kontrol edilir; imza değişmezse
  // bildirimler yeniden zamanlanmaz (spam yok).
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sync = () => {
      void syncDailyReminder({
        enabled: g.notificationsEnabled,
        dailySolvedDate: g.dailySolvedDate,
        lang,
      });
      void syncOneShotNotifications({
        enabled: g.notificationsEnabled,
        lang,
        lives,
        maxLives: MAX_LIVES,
        nextLifeMs: nextLifeMsRef.current,
        streak: g.dailyStreak,
      });
    };
    sync();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    const id = setInterval(sync, 30000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, [g.notificationsEnabled, g.dailySolvedDate, g.dailyStreak, lives, lang]);

  // Ramak Kala analizi: kaybetme/tıkama ekranında kalan hedefi göstermek için.
  const progress = useMemo(() => analyzeBoard(tubes), [tubes]);
  const recovery = combo.recovery;
  const recoverySecs = Math.max(0, Math.ceil(recoveryLeftMs / 1000));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
      {/* Canlı tema atmosferi: tüm ekranın arkasında, modal/sheet açıkken de akar.
          pointerEvents="none" sayesinde tüp dokunuşlarını asla engellemez. */}
      <ThemeAtmosphere themeId={theme.id} />
      {/* Üst Bar */}
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          <Text style={styles.levelText} numberOfLines={1}>
            {dailyMode ? t(lang, 'dailyPuzzle') : `${t(lang, 'level')} ${level}`}
          </Text>
          {hardMode && <Text style={styles.hardBadge}>HARD</Text>}
          {dailyMode && (
            <Text style={[styles.hardBadge, styles.dailyBadge]} numberOfLines={1}>
              {dailyDateKey || localDateKey()}
            </Text>
          )}
          {attemptCount > 1 && (
            <Text style={[styles.hardBadge, styles.attemptBadge]} numberOfLines={1}>
              {t(lang, 'attempt')} {attemptCount}
            </Text>
          )}
        </View>
        <Pressable
          style={[styles.livesWrap, { backgroundColor: theme.panel, borderColor: theme.border }]}
          onPress={() => setLivesOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={
            lives < MAX_LIVES
              ? `${t(lang, 'lives')} ${lives}/${MAX_LIVES} · ${t(lang, 'nextLifeTimerLabel')} ${lifeCountdown}`
              : t(lang, 'lives')
          }
        >
          {Array.from({ length: 5 }).map((_, i) => (
            <Heart
              key={i}
              size={14}
              color={i < lives ? '#FACC15' : theme.border}
              fill={i < lives ? '#FACC15' : 'transparent'}
            />
          ))}
          {/* Kalan can yenilenme süresi üst barda açıkça görünür (geri sayım). */}
          {lives < MAX_LIVES && (
            <View style={styles.lifeTimer}>
              <Timer size={11} color={lives === 0 ? '#F87171' : '#FACC15'} />
              <Text
                style={[
                  styles.lifeTimerText,
                  lives === 0 && { color: '#F87171' },
                ]}
              >
                {lifeCountdown}
              </Text>
            </View>
          )}
        </Pressable>
        <View style={styles.topRight}>
          <View style={[styles.coinWrap, { backgroundColor: theme.panel, borderColor: theme.border }]}>
            <Coins size={14} color="#FACC15" />
            <Text style={styles.coinText}>{coins}</Text>
          </View>
          <Pressable
            onPress={() => {
              resetCurrentLevel(true);
              triggerHaptic('light');
              playSound('tap');
            }}
            style={[styles.resetIconBtn, { backgroundColor: theme.panel, borderColor: theme.border }]}
          >
            <RotateCcw size={14} color="#F8FAFC" />
          </Pressable>
          <Pressable
            onPress={() => {
              g.setLang(lang === 'tr' ? 'en' : 'tr');
              triggerHaptic('light');
              playSound('tap');
            }}
            style={styles.langBtn}
          >
            <Text style={[styles.langText, lang === 'tr' && styles.langActive]}>TR</Text>
            <Text style={styles.langSep}>|</Text>
            <Text style={[styles.langText, lang === 'en' && styles.langActive]}>EN</Text>
          </Pressable>
        </View>
      </View>

      {/* Kombo HUD + kurtarma penceresi (tahta düzenini kaydırmaz, üstte yüzer) */}
      <View pointerEvents="box-none" style={styles.hudOverlay}>
        {combo.multiplier >= 2 && (
          <View
            pointerEvents="none"
            style={[styles.comboBadge, { backgroundColor: theme.panel, borderColor: '#FACC15' }]}
          >
            <Text style={styles.comboBadgeText}>{multiplierLabel(combo.multiplier)}</Text>
            <Text style={styles.comboBadgeSub}>
              {t(lang, 'comboStreak')} {combo.streak} · {t(lang, 'comboScore')} {combo.comboScore}
            </Text>
          </View>
        )}
        {recovery && recovery.reason === 'invalid_move' && !stuckOpen && (
          <View style={[styles.recoveryBanner, { backgroundColor: theme.panel, borderColor: '#FACC15' }]}>
            <View style={styles.recoveryBannerText}>
              <Text style={styles.recoveryTitle}>
                {t(lang, 'streakRecovery')} · {multiplierLabel(recovery.protectedMultiplier)} ·{' '}
                {recoverySecs}s
              </Text>
              <Text style={styles.recoverySub}>{t(lang, 'streakRecoveryInvalidHint')}</Text>
            </View>
            <Pressable
              onPress={onRescueStreak}
              accessibilityRole="button"
              style={({ pressed }) => [styles.rescueBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.rescueBtnText}>{t(lang, 'rescueStreak')}</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Oyun Tahtası */}
      <Animated.View style={[styles.board, { transform: [{ scale: boardScale }] }]}>
        {Array.from({ length: Math.ceil(tubes.length / cols) }).map((_, row) => (
          <View key={row} style={styles.row}>
            {tubes.slice(row * cols, (row + 1) * cols).map((tube, i) => {
              const gi = row * cols + i;
              return (
                <Tube
                  key={gi}
                  index={gi}
                  tube={tube}
                  selected={selected === gi}
                  locked={isComplete(tube)}
                  theme={theme}
                  width={tubeW}
                  height={tubeH}
                  onPress={onTubePress}
                  pourKey={pourKey}
                />
              );
            })}
          </View>
        ))}
      </Animated.View>

      {/* Joker Bar */}
      <View style={styles.jokerBar}>
        <JokerBtn
          label={t(lang, 'undo')}
          cost={10}
          panel={theme.panel}
          border={theme.border}
          icon={<Undo2 size={12} color="#F8FAFC" />}
          onPress={onUndo}
        />
        <JokerBtn
          label={t(lang, 'shuffle')}
          cost={12}
          panel={theme.panel}
          border={theme.border}
          icon={<Shuffle size={12} color="#F8FAFC" />}
          onPress={onShuffle}
        />
        <JokerBtn
          label={t(lang, 'addTube')}
          cost={20}
          panel={theme.panel}
          border={theme.border}
          icon={<Plus size={12} color="#F8FAFC" />}
          onPress={onAddTube}
        />
        <Pressable
          disabled={hardMode || dailyMode}
          onPress={onEnterHardMode}
          style={({ pressed }) => [
            styles.jokerBtn,
            {
              backgroundColor: theme.panel,
              borderColor: theme.border,
              opacity: hardMode || dailyMode ? 0.5 : 1,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            },
          ]}
        >
          <Zap size={12} color="#FACC15" />
          <Text style={styles.jokerLabel} numberOfLines={1} ellipsizeMode="clip">
            {t(lang, 'hardMode')}
          </Text>
        </Pressable>
      </View>

      {/* Alt Sekme Barı */}
      <View style={[styles.tabBar, { backgroundColor: theme.panel, borderColor: theme.border }]}>
        {tabs.map((tb) =>
          !sheet && !livesOpen && !stuckOpen && !winOpen ? (
            <Pressable key={tb.id} style={styles.tabBtn} onPress={() => setSheet(tb.id)}>
              {tb.icon}
              <Text style={styles.tabLabel}>{tb.label}</Text>
            </Pressable>
          ) : null
        )}
      </View>

      {toast ? (
        <View style={[styles.toast, { backgroundColor: theme.panel, borderColor: '#FACC15' }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      {/* Alt Paneller */}
      <BottomSheet visible={sheet === 'levels'} onClose={() => setSheet(null)} title={t(lang, 'levels')}>
        <LevelMap onSelect={onSelectLevel} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'rewards'} onClose={() => setSheet(null)} title={t(lang, 'dailyLogin')}>
        <RewardsSheet onPlayHard={startHardLevel} onPlayDaily={startDaily} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'quests'} onClose={() => setSheet(null)} title={t(lang, 'dailyQuests')}>
        <QuestsSheet />
      </BottomSheet>
      <BottomSheet visible={sheet === 'league'} onClose={() => setSheet(null)} title={t(lang, 'weeklyLeague')}>
        <LeagueSheet visible={sheet === 'league'} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'shop'} onClose={() => setSheet(null)} title={t(lang, 'shop')}>
        <ShopSheet />
      </BottomSheet>

      {/* Ramak Kala / Kaybettin katmanı: tahta arka planda görünür kalır (alt sayfa düzeni).
          Kalan hedef, seri sıfırlama bilgisi, Anında Tekrar (aynı tahta) ve Geri Al/kurtarma burada. */}
      <Modal visible={stuckOpen} transparent animationType="fade" onRequestClose={onCloseStuck} statusBarTranslucent>
        <View style={styles.loseBackdrop}>
          <View style={[styles.loseSheet, { backgroundColor: theme.panel, borderColor: theme.border }]}>
            <ScrollView
              style={styles.loseScroll}
              contentContainerStyle={styles.loseContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.loseHeaderRow}>
                <Text style={styles.modalTitle}>
                  {lang === 'tr'
                    ? hasLostCurrentLevel
                      ? 'Kaybettin!'
                      : 'Hamle Kalmadı!'
                    : hasLostCurrentLevel
                    ? 'You Lost!'
                    : 'No Moves Left!'}
                </Text>
                {progress.nearMiss && (
                  <View style={styles.nearMissPill}>
                    <Text style={styles.nearMissPillText}>{t(lang, 'nearMiss')}</Text>
                  </View>
                )}
                <Text style={styles.attemptText}>
                  {t(lang, 'attempt')} #{attemptCount}
                </Text>
              </View>

              {/* Ramak Kala: kalan eksik hedef / tüp net biçimde gösterilir */}
              <View
                style={[
                  styles.infoBox,
                  { borderColor: progress.nearMiss ? '#FACC15' : theme.border },
                ]}
              >
                <Text style={styles.infoTitle}>
                  {t(lang, 'remainingGoal')}: {progress.remainingTubes}{' '}
                  {t(lang, progress.remainingTubes === 1 ? 'tubeOne' : 'tubeMany')} ·{' '}
                  {progress.remainingUnits}{' '}
                  {t(lang, progress.remainingUnits === 1 ? 'unitOne' : 'unitMany')}
                </Text>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${Math.max(0, Math.min(100, progress.progressPct))}%` },
                    ]}
                  />
                </View>
                <Text style={styles.infoSub}>
                  {t(lang, 'completedTubesLabel')}: {progress.completedTubes}/{progress.totalTubes}{' '}
                  · %{progress.progressPct}
                  {progress.nearMiss ? ` · ${t(lang, 'remainingGoalHint')}` : ''}
                </Text>
              </View>

              {/* Kombo & Seri: seri kırılınca neyin sıfırlanacağı (ya da korunduğu) açıkça yazılır */}
              <View style={[styles.infoBox, { borderColor: recovery ? '#FACC15' : theme.border }]}>
                {recovery ? (
                  <>
                    <Text style={styles.comboWarnText}>
                      {t(lang, 'streakRecovery')}: {multiplierLabel(recovery.protectedMultiplier)} ·{' '}
                      {recoverySecs}s
                    </Text>
                    <Text style={styles.infoSub}>
                      {recovery.undoAvailable
                        ? t(lang, 'streakProtectedHint')
                        : t(lang, 'streakRecoveryInvalidHint')}
                    </Text>
                    <Text style={styles.infoSub}>
                      {t(lang, 'streakWillReset')}: {multiplierLabel(recovery.protectedMultiplier)} → x1 ·{' '}
                      {combo.comboScore} {t(lang, 'comboScore')}
                    </Text>
                  </>
                ) : combo.lastBreak ? (
                  <>
                    <Text style={styles.comboWarnText}>
                      {t(lang, 'streakBroken')}: {multiplierLabel(combo.lastBreak.multiplier)} → x1
                    </Text>
                    <Text style={styles.infoSub}>
                      {t(lang, 'streakResetDetail')}: {combo.lastBreak.streak} {t(lang, 'comboStreak')} ·{' '}
                      {multiplierLabel(combo.lastBreak.multiplier)} → x1 · {combo.lastBreak.lostScore}{' '}
                      {t(lang, 'comboScore')}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.infoSub}>
                    {t(lang, 'comboStreak')}: {multiplierLabel(combo.multiplier)} ·{' '}
                    {t(lang, 'comboScore')}: {combo.comboScore}
                  </Text>
                )}
              </View>

              <Text style={styles.modalSub}>{continueSubtitle}</Text>

              {/* Anında Tekrar: aynı tahta, onay ekranı yok, deneme sayacı artar */}
              <Pressable
                style={[styles.goldBtn, styles.goldBtnRow]}
                onPress={instantRetry}
                accessibilityRole="button"
                accessibilityLabel={t(lang, 'instantRetry')}
              >
                <RotateCcw size={16} color="#0B1020" />
                <Text style={styles.goldBtnText}>{t(lang, 'instantRetry')}</Text>
              </Pressable>
              <Text style={styles.instantRetrySub}>{t(lang, 'instantRetrySub')}</Text>

              {/* Reklamla devam (mevcut akış korunur): reklam hazırsa "Reklam İzle (+1 Tüp)",
                  yükleniyorsa spinner'lı disabled, yüklenemediyse etkin "Reklamı Yeniden Dene".
                  Reklamlar kapalıysa buton gösterilmez; ikincil butonlar her zaman açıktır. */}
              {continueMode !== 'unavailable' && (
                <Pressable
                  style={[
                    styles.ghostBtn,
                    styles.goldBtnRow,
                    { borderColor: '#FACC15' },
                    continueDisabled && { opacity: 0.6 },
                  ]}
                  onPress={onContinuePress}
                  disabled={continueDisabled}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: continueDisabled, busy: continueBusy }}
                >
                  {continueMode === 'loading' && !continueBusy && (
                    <ActivityIndicator size="small" color="#FACC15" />
                  )}
                  <Text style={[styles.ghostBtnText, { color: '#FACC15' }]}>{continueLabel}</Text>
                </Pressable>
              )}
              {/* Geri Al / kısa kurtarma: kurtarma penceresi açıksa seriyi de kurtarır. */}
              {history.length > 0 && (
                <Pressable style={[styles.ghostBtn, { borderColor: '#FACC15' }]} onPress={undo}>
                  <Text style={[styles.ghostBtnText, { color: '#FACC15' }]}>
                    {recovery && recovery.undoAvailable
                      ? t(lang, 'undoAndSaveStreak')
                      : t(lang, 'undo')}
                  </Text>
                </Pressable>
              )}
              <Pressable
                style={[styles.ghostBtn, { borderColor: theme.border }]}
                onPress={onRestartStuck}
                accessibilityRole="button"
              >
                <Text style={styles.ghostBtnText}>{t(lang, 'restartLevelFree')}</Text>
              </Pressable>
              <Pressable
                style={[styles.ghostBtn, { borderColor: theme.border }]}
                onPress={onCloseStuck}
                accessibilityRole="button"
              >
                <Text style={styles.ghostBtnText}>{t(lang, 'close')}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Canlar Modalı */}
      <Modal visible={livesOpen} transparent animationType="fade" onRequestClose={() => setLivesOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.panel, borderColor: theme.border }]}>
            <Text style={styles.modalTitle}>{t(lang, 'lives')}</Text>
            <Text style={styles.modalSub}>
              {lives >= MAX_LIVES
                ? t(lang, 'fullLives')
                : lives <= 0
                ? `${t(lang, 'outOfLives')} ${t(lang, 'nextLifeTimerLabel')}: ${lifeCountdown}`
                : `${t(lang, 'nextLifeTimerLabel')}: ${lifeCountdown}`}
            </Text>
            {lives < MAX_LIVES && (
              <View style={[styles.lifeCountdownBox, { borderColor: theme.border }]}>
                <Timer size={14} color={lives === 0 ? '#F87171' : '#FACC15'} />
                <Text style={styles.lifeCountdownValue}>{lifeCountdown}</Text>
                <Text style={styles.lifeCountdownLabel}>
                  {t(lang, 'nextLifeTimerLabel')} · {lives}/{MAX_LIVES}
                </Text>
              </View>
            )}
            {lives < 5 && (
              <>
                {ENABLE_IAP_AND_ADS && (
                  <Pressable style={styles.goldBtn} onPress={onWatchLifeAd}>
                    <Text style={styles.goldBtnText}>{t(lang, 'watchAd')} +1</Text>
                  </Pressable>
                )}
                <Pressable style={[styles.ghostBtn, { borderColor: theme.border }]} onPress={onCoinFillLives}>
                  <Text style={styles.ghostBtnText}>{t(lang, 'refillWithCoins')} (40)</Text>
                </Pressable>
              </>
            )}
            <Pressable style={[styles.ghostBtn, { borderColor: theme.border }]} onPress={() => setLivesOpen(false)}>
              <Text style={styles.ghostBtnText}>{t(lang, 'close')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Bölüm Tamamlandı Modalı: kutlama efektleri + kart tek bileşende (WinCelebration).
          Modal kendi başına üst katman olduğu için dışarıda ayrı konfeti katmanı gerekmez. */}
      <WinCelebration
        visible={winOpen}
        coins={rewardCoins}
        pointBase={pointBase}
        pointBonus={pointBonus}
        pointTotal={pointTotal}
        noUndoBonus={noUndoBonus}
        doubled={doubled}
        showDouble={ENABLE_IAP_AND_ADS}
        onDouble={onDoubleReward}
        onShare={onShareResult}
        onNext={onNextLevel}
        onRequestClose={onNextLevel}
        title={dailyMode ? t(lang, 'dailyPuzzleComplete') : t(lang, 'levelComplete')}
        nextLabel={dailyMode ? t(lang, 'close') : t(lang, 'nextLevel')}
        shareLabel={t(lang, 'shareResult')}
        doubleLabel={t(lang, 'doubleWithAd')}
        noUndoLabel={t(lang, 'noUndoUsed')}
        pointsLabel={t(lang, 'points')}
        replayNote={lang === 'tr' ? 'Tekrar oynama: 0 puan' : 'Replay: 0 points'}
        panelColor={theme.panel}
        borderColor={theme.border}
        onRetry={instantRetry}
        retryLabel={t(lang, 'replaySameBoard')}
        comboSummary={
          combo.peakMultiplier >= 2
            ? `${t(lang, 'comboMaxLabel')}: ${multiplierLabel(combo.peakMultiplier)} · ${t(lang, 'comboScore')} ${combo.comboScore}`
            : undefined
        }
      />

      <AdOverlay remainingMs={adRemaining} />
    </SafeAreaView>
  );
}

function JokerBtn({
  label,
  cost,
  icon,
  panel,
  border,
  onPress,
}: {
  label: string;
  cost: number;
  icon: React.ReactNode;
  panel: string;
  border: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.jokerBtn,
        {
          backgroundColor: panel,
          borderColor: border,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
      ]}
    >
      {icon}
      <Text style={styles.jokerLabel} numberOfLines={1} ellipsizeMode="clip">
        {label}
      </Text>
      <View style={styles.costBadge}>
        <Text style={styles.costText} numberOfLines={1}>{cost}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  topLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  levelText: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  hardBadge: {
    backgroundColor: '#EF4444',
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  dailyBadge: { backgroundColor: '#0EA5E9' },
  livesWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 20,
  },
  lifeTimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 4,
    paddingLeft: 6,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(148,163,184,0.35)',
  },
  lifeTimerText: {
    color: '#FACC15',
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  lifeCountdownBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  lifeCountdownValue: {
    color: '#FACC15',
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  lifeCountdownLabel: { color: '#94A3B8', fontSize: 11, fontWeight: '700' },
  topRight: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 6 },
  coinWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 16,
  },
  coinText: { color: '#F8FAFC', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  resetIconBtn: {
    borderWidth: 1,
    padding: 6,
    borderRadius: 12,
  },
  langBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  langText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  langActive: { color: '#FACC15' },
  langSep: { color: '#475569', fontSize: 11 },
  board: { flex: 1, justifyContent: 'center', paddingHorizontal: 16 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 16 },
  jokerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  jokerBtn: {
    flex: 1,
    minWidth: 0,
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderWidth: 1,
    paddingHorizontal: 2,
    paddingVertical: 0,
    borderRadius: 14,
  },
  jokerLabel: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    textAlign: 'center',
  },
  costBadge: {
    backgroundColor: '#FACC15',
    borderRadius: 5,
    paddingHorizontal: 2,
    paddingVertical: 1,
    flexShrink: 0,
    minWidth: 14,
    alignItems: 'center',
  },
  costText: { color: '#0B1020', fontSize: 8, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 8,
  },
  tabBtn: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 },
  tabLabel: { color: '#94A3B8', fontSize: 10, fontWeight: '600' },
  toast: {
    position: 'absolute',
    bottom: 108,
    alignSelf: 'center',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  toastText: { color: '#F8FAFC', fontSize: 12, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 320,
    borderWidth: 1,
    borderRadius: 18,
    padding: 22,
    gap: 12,
    alignItems: 'center',
  },
  modalTitle: { color: '#F8FAFC', fontSize: 19, fontWeight: '800' },
  pointBox: { alignItems: 'center', gap: 2, marginVertical: 2 },
  pointLine: { color: '#94A3B8', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pointTotal: { color: '#FACC15', fontSize: 20, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  pointNote: { color: '#94A3B8', fontSize: 11, fontWeight: '600' },
  modalSub: { color: '#94A3B8', fontSize: 13, textAlign: 'center', fontVariant: ['tabular-nums'] },
  rewardRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rewardText: { color: '#FACC15', fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  bonusTag: { color: '#22C55E', fontSize: 12, fontWeight: '700' },
  goldBtn: {
    backgroundColor: '#FACC15',
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  goldBtnRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  goldBtnText: { color: '#0B1020', fontWeight: '800', fontSize: 14 },
  ghostBtn: {
    width: '100%',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  ghostBtnText: { color: '#F8FAFC', fontWeight: '600', fontSize: 13 },
  // 1.1.2 çekirdek akış stilleri: Anında Tekrar / Ramak Kala / Kombo
  attemptBadge: { backgroundColor: '#334155' },
  hudOverlay: {
    position: 'absolute',
    top: 54,
    left: 12,
    right: 12,
    zIndex: 20,
    alignItems: 'center',
    gap: 6,
  },
  comboBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
  },
  comboBadgeText: { color: '#FACC15', fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  comboBadgeSub: { color: '#94A3B8', fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] },
  recoveryBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  recoveryBannerText: { flex: 1, gap: 2 },
  recoveryTitle: { color: '#FACC15', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  recoverySub: { color: '#94A3B8', fontSize: 10, fontWeight: '600' },
  rescueBtn: {
    backgroundColor: '#FACC15',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  rescueBtnText: { color: '#0B1020', fontSize: 11, fontWeight: '800' },
  // Kaybetme / Ramak Kala: tahtayı arka planda açık bırakan alt sayfa
  loseBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.42)',
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingBottom: 14,
  },
  loseSheet: {
    width: '100%',
    maxHeight: '78%',
    borderWidth: 1,
    borderRadius: 20,
    overflow: 'hidden',
  },
  loseScroll: { width: '100%' },
  loseContent: { padding: 16, gap: 10, alignItems: 'center' },
  loseHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  nearMissPill: {
    backgroundColor: '#FACC15',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  nearMissPillText: { color: '#0B1020', fontSize: 10, fontWeight: '800' },
  attemptText: { color: '#94A3B8', fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] },
  infoBox: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 5,
  },
  infoTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  infoSub: { color: '#94A3B8', fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },
  progressTrack: {
    height: 6,
    width: '100%',
    borderRadius: 3,
    backgroundColor: 'rgba(148,163,184,0.25)',
    overflow: 'hidden',
  },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: '#FACC15' },
  comboWarnText: { color: '#FACC15', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  instantRetrySub: { color: '#94A3B8', fontSize: 10, fontWeight: '600', marginTop: -4 },
});

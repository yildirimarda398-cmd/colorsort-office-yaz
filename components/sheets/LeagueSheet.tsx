import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TrendingUp } from 'lucide-react-native';
import { useGame } from '../../game/GameContext';
import { t } from '../../game/i18n';
import { getTheme } from '../../game/themes';
import {
  ENABLE_LIVE_LEAGUE,
  isSupabaseConfigured,
  fetchTopLeague,
  submitScore,
  reportLeagueEntry,
  renameLeaguePlayer,
} from '../../game/leaderboardService';
import {
  buildLeagueBoard,
  weekKey,
  type LeagueBoardEntry,
  type LocalLeagueRow,
} from '../../game/league';
import { computeRankTarget } from '../../game/rankTarget';
import { getProfile, saveProfile, type PlayerProfile } from '../../game/profile';
import { validateDisplayName } from '../../game/nameFilter';
import {
  getBlockedPlayers,
  blockPlayer,
  clearBlockedPlayers,
} from '../../game/blockedPlayers';

interface Props {
  tier?: string;
  week?: string;
  userCups?: number;
  lang?: 'tr' | 'en';
  /** Sheet görünürken canlı lig 20 saniyede bir yenilenir; kapanınca interval temizlenir. */
  visible?: boolean;
}

const ROW_HEIGHT = 56;
const REFRESH_MS = 20000;
const LAST_SUBMIT_KEY = '@renk_siralama_league_submit_v1';
const MAX_DELTA = 500;

export function LeagueSheet({ week, userCups, lang: langProp, visible = true }: Props) {
  const g = useGame();
  const lang = langProp ?? g.lang ?? 'tr';
  const theme = useMemo(() => getTheme(g.themeId), [g.themeId]);
  const listRef = useRef<FlatList<LeagueBoardEntry>>(null);

  // Canlı lig yalnızca bayrak açık + Supabase env tanımlıysa çalışır.
  const liveMode = ENABLE_LIVE_LEAGUE && isSupabaseConfigured;
  const wk = week || weekKey();

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [needsName, setNeedsName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [nameError, setNameError] = useState('');
  const [entries, setEntries] = useState<LeagueBoardEntry[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Her yenileme kendi AbortController'ını alır; yeni tıklama öncekini iptal eder.
  const abortRef = useRef<AbortController | null>(null);
  const reqSeqRef = useRef(0);
  // UGC moderasyonu: yerel engellenen oyuncular, ad düzenleme ve kısa bildirim.
  const [blocked, setBlocked] = useState<string[]>([]);
  const [editingName, setEditingName] = useState(false);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 2600);
  }, []);

  useEffect(() => {
    let active = true;
    void getBlockedPlayers().then((ids) => {
      if (active) setBlocked(ids);
    });
    return () => {
      active = false;
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, []);

  const safeScore = Number.isFinite(Number(userCups))
    ? Number(userCups)
    : Number.isFinite(Number(g.league?.cups))
    ? Number(g.league.cups)
    : 0;

  const localRow = useMemo<LocalLeagueRow>(
    () => ({
      playerId: profile?.userId || 'local',
      displayName: profile?.displayName || (lang === 'tr' ? 'Sen' : 'You'),
      weeklyScore: Math.max(0, Math.floor(safeScore)),
      level: g.level,
    }),
    [profile, lang, safeScore, g.level]
  );

  const localBoard = useMemo(
    () => buildLeagueBoard([], localRow, { lang, maxRows: 50 }),
    [localRow, lang]
  );

  // ---- Profil (yalnızca canlı modda gerekir) ----
  useEffect(() => {
    if (!liveMode) return;
    let active = true;
    (async () => {
      const p = await getProfile();
      if (!active) return;
      setProfile(p);
      if (!p.displayName) {
        setNameInput(lang === 'tr' ? 'Oyuncu' : 'Player');
        setNeedsName(true);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveMode]);

  // ---- Canlı liste: açılışta yükle + 20 sn'de bir yenile + kapanınca temizle ----
  // Her çağrı (interval veya Tekrar Dene) önce uçuştaki isteği iptal eder, yeni bir
  // AbortController ile puan farkını (submitScore) gönderir ve listeyi (fetchTopLeague)
  // taze istek olarak çeker. Böylece takılı/iptal edilmemiş eski istek yeniyi kilitlemez.
  const runRefresh = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++reqSeqRef.current;
    const isCurrent = () => seq === reqSeqRef.current && !controller.signal.aborted;

    setLoading(true);
    try {
      // Sunucuya yerel puan farkını gönder (hata/iptal olsa da liste yüklemeye devam eder).
      if (profile?.displayName && safeScore > 0) {
        try {
          const raw = await AsyncStorage.getItem(LAST_SUBMIT_KEY);
          const prev = raw ? (JSON.parse(raw) as { weekKey?: string; score?: number }) : null;
          const base =
            prev && prev.weekKey === wk && Number.isFinite(Number(prev.score))
              ? Math.max(0, Math.floor(Number(prev.score)))
              : 0;
          const delta = Math.max(0, Math.floor(safeScore - base));
          if (delta > 0 && isCurrent()) {
            const chunk = Math.min(MAX_DELTA, delta);
            const ok = await submitScore(profile.userId, profile.displayName, wk, chunk, g.level, {
              signal: controller.signal,
            });
            if (ok && isCurrent()) {
              await AsyncStorage.setItem(
                LAST_SUBMIT_KEY,
                JSON.stringify({ weekKey: wk, score: base + chunk })
              );
            }
          }
        } catch {
          // yerel kayıt okunamadı / istek iptal edildi: liste yine de yüklenir
        }
      }
      if (!isCurrent()) return;

      const res = await fetchTopLeague(wk, 50, { signal: controller.signal });
      if (!isCurrent()) return; // eski/iptal edilmiş isteğin geç yanıtı yeni durumu ezmesin

      if (!res.ok) {
        const shortCode =
          res.code || (res.status ? `HTTP_${res.status}` : res.error === 'network' ? 'NETWORK' : 'ERROR');
        // Ağ/sunucu hatası: sebep loglanır, sakin durum etiketi + kısa kod gösterilir,
        // tablo yerel sıralamaya düşer.
        console.warn('Lig listesi yenilenemedi:', {
          status: res.status,
          code: res.code ?? shortCode,
          message: res.message,
        });
        setLoadError(true);
        setErrorCode(shortCode);
        setEntries(buildLeagueBoard([], localRow, { lang, maxRows: 50, blockedIds: blocked }));
      } else {
        setLoadError(false);
        setErrorCode(null);
        setEntries(buildLeagueBoard(res.rows, localRow, { lang, maxRows: 50, blockedIds: blocked }));
      }
    } catch (e) {
      if (!isCurrent()) return;
      const message = e instanceof Error ? e.message : String(e);
      console.warn('Lig listesi yenilenemedi:', { status: 0, code: 'NETWORK', message });
      setLoadError(true);
      setErrorCode('NETWORK');
      setEntries(buildLeagueBoard([], localRow, { lang, maxRows: 50, blockedIds: blocked }));
    } finally {
      // İstek nasıl biterse bitsin (başarı, hata, abort, timeout) yükleme durumu kapanır.
      if (seq === reqSeqRef.current) {
        setLoading(false);
        if (abortRef.current === controller) abortRef.current = null;
      }
    }
  }, [profile, safeScore, g.level, wk, localRow, lang, blocked]);

  const handleRetry = useCallback(() => {
    // Buton hiçbir zaman disabled kalmaz: yükleme sürerken bile yeni istek başlatır.
    void runRefresh();
  }, [runRefresh]);

  useEffect(() => {
    if (!liveMode || !visible) return;
    void runRefresh();
    const id = setInterval(() => {
      void runRefresh();
    }, REFRESH_MS);
    return () => {
      clearInterval(id);
      // Sheet kapandığında uçuştaki isteği iptal et; geç yanıtlar yok sayılsın.
      reqSeqRef.current++;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [liveMode, visible, runRefresh]);

  const myIndex = useMemo(() => entries.findIndex((e) => e.isUser), [entries]);
  const myEntry = myIndex >= 0 ? entries[myIndex] : null;

  // "1 Kişi Önümde" çizgisi: Supabase haftalık lig satırlarından hemen üstteki rakip
  // ve puan farkı; üstte rakip yoksa (veya çevrimdışıysa) kişisel en iyi skor çizgisi.
  const personalBest = Math.max(Math.floor(Number(g.leagueBestScore) || 0), safeScore);
  const rankTarget = useMemo(
    () =>
      computeRankTarget({
        userScore: safeScore,
        personalBest,
        entries,
      }),
    [safeScore, personalBest, entries]
  );
  const rankTargetCard = (
    <View
      style={[
        styles.rankTargetCard,
        {
          backgroundColor: theme.panel,
          borderColor: rankTarget.kind === 'rival' ? '#FACC15' : '#38BDF8',
        },
      ]}
    >
      <View style={styles.rankTargetHeader}>
        <TrendingUp size={14} color="#FACC15" />
        <Text style={styles.rankTargetTitle}>{t(lang, 'oneAboveTitle')}</Text>
        {rankTarget.kind === 'rival' && myEntry ? (
          <View style={styles.rankTargetPill}>
            <Text style={styles.rankTargetPillText}>
              #{myEntry.rank} → #{Math.max(1, myEntry.rank - 1)}
            </Text>
          </View>
        ) : null}
      </View>
      {rankTarget.kind === 'rival' ? (
        <>
          <Text style={styles.rankTargetLine} numberOfLines={1}>
            {t(lang, 'oneAboveRivalLine')}: {rankTarget.rivalName} · {rankTarget.targetScore}{' '}
            {t(lang, 'oneAbovePoints')}
          </Text>
          <View style={styles.rankTargetStats}>
            <Text style={styles.rankTargetGap}>
              {t(lang, 'oneAboveGapLabel')}: +{rankTarget.gap} {t(lang, 'oneAbovePoints')}
            </Text>
            <Text style={styles.rankTargetHint}>
              {t(lang, 'oneAboveNeedToPass')}: +{rankTarget.gap} {t(lang, 'oneAbovePoints')}
            </Text>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.rankTargetLine} numberOfLines={2}>
            {t(lang, 'oneAbovePersonalBestTitle')}
          </Text>
          <Text style={styles.rankTargetHint}>{t(lang, 'oneAboveTopHint')}</Text>
          <View style={styles.rankTargetStats}>
            <Text style={styles.rankTargetGap}>
              {rankTarget.gap > 0
                ? `${t(lang, 'oneAbovePersonalBestGap')}: +${rankTarget.gap} ${t(lang, 'oneAbovePoints')}`
                : `${t(lang, 'oneAboveRecordLine')}: ${rankTarget.personalBest} ${t(lang, 'oneAbovePoints')}`}
            </Text>
            <Text style={styles.rankTargetHint}>
              {t(lang, 'oneAboveYourScore')}: {rankTarget.currentScore} {t(lang, 'oneAbovePoints')}
            </Text>
          </View>
        </>
      )}
      {rankTarget.gap > 0 ? (
        <View style={styles.rankTargetTrack}>
          <View
            style={[
              styles.rankTargetFill,
              {
                width: `${Math.max(
                  0,
                  Math.min(100, Math.round((rankTarget.currentScore / Math.max(1, rankTarget.targetScore)) * 100))
                )}%`,
              },
            ]}
          />
        </View>
      ) : null}
    </View>
  );

  const scrollToMe = useCallback(() => {
    if (myIndex < 0) return;
    listRef.current?.scrollToIndex({ index: myIndex, animated: true, viewPosition: 0.5 });
  }, [myIndex]);

  const confirmName = useCallback(async () => {
    setNameError('');
    const validation = validateDisplayName(nameInput);
    if (!validation.valid) {
      setNameError(
        validation.reason === 'length'
          ? lang === 'tr'
            ? 'İsim 3-16 karakter olmalı'
            : 'Name must be 3-16 characters'
          : validation.reason === 'charset'
          ? lang === 'tr'
            ? 'Sadece harf, rakam ve alt çizgi kullan'
            : 'Use only letters, numbers and underscore'
          : lang === 'tr'
          ? 'Bu isim uygun değil'
          : 'This name is not allowed'
      );
      return;
    }
    const saved = await saveProfile({ displayName: nameInput });
    setProfile(saved);
    const wasEditing = editingName || Boolean(profile?.displayName);
    setNeedsName(false);
    setEditingName(false);
    if (wasEditing) {
      // Sunucudaki görünen adı hemen güncelle; başarısız olursa sonraki puanla yansır.
      const ok = await renameLeaguePlayer(saved.userId, saved.displayName);
      showNotice(ok ? t(lang, 'leagueNameUpdated') : t(lang, 'leagueRenameFailed'));
    }
  }, [nameInput, lang, editingName, profile, showNotice]);

  const openNameEditor = useCallback(() => {
    setNameError('');
    setNameInput(profile?.displayName || '');
    setEditingName(true);
  }, [profile]);

  const handleReport = useCallback(
    async (item: LeagueBoardEntry) => {
      if (!profile?.userId || item.isUser) return;
      const ok = await reportLeagueEntry(profile.userId, item.playerId, wk);
      showNotice(ok ? t(lang, 'leagueReported') : t(lang, 'leagueReportFailed'));
    },
    [profile, wk, lang, showNotice]
  );

  const handleBlock = useCallback(
    async (item: LeagueBoardEntry) => {
      if (item.isUser || !item.playerId) return;
      const next = await blockPlayer(item.playerId);
      setBlocked(next);
      setEntries((prev) => prev.filter((e) => e.playerId !== item.playerId));
      showNotice(t(lang, 'leagueBlocked'));
    },
    [lang, showNotice]
  );

  const handleUnblockAll = useCallback(async () => {
    await clearBlockedPlayers();
    setBlocked([]);
    showNotice(t(lang, 'leagueUnblockedAll'));
  }, [lang, showNotice]);

  const renderItem = useCallback(
    ({ item }: { item: LeagueBoardEntry }) => {
      const isMe = item.isUser;
      return (
        <View
          style={[
            styles.row,
            { backgroundColor: theme.panel, borderColor: 'transparent' },
            isMe && { backgroundColor: '#0F2942', borderColor: '#38BDF8' },
          ]}
        >
          <Text style={[styles.rank, item.rank <= 3 && { color: '#FACC15' }]}>#{item.rank}</Text>
          <Text style={[styles.name, isMe && { color: '#FACC15' }]} numberOfLines={1}>
            {isMe ? `${item.displayName} (${t(lang, 'you')})` : item.displayName}
          </Text>
          <Text style={styles.cups}>
            {item.weeklyScore} {t(lang, 'points')}
          </Text>
          {!isMe ? (
            <View style={styles.rowActions}>
              <Pressable
                onPress={() => void handleReport(item)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`${t(lang, 'leagueReport')} ${item.displayName}`}
              >
                <Text style={styles.rowActionText}>{t(lang, 'leagueReport')}</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleBlock(item)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`${t(lang, 'leagueBlock')} ${item.displayName}`}
              >
                <Text style={[styles.rowActionText, { color: '#F87171' }]}>
                  {t(lang, 'leagueBlock')}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      );
    },
    [lang, theme.panel, handleReport, handleBlock]
  );

  // ---- Yerel mod (bayrak kapalı / env yok): bot yok, dürüst "yakında" notu ----
  if (!liveMode) {
    return (
      <View style={styles.wrapper}>
        <View style={[styles.noticeCard, { backgroundColor: theme.panel, borderColor: theme.border }]}>
          <Text style={styles.noticeTitle}>{t(lang, 'leagueSoon')}</Text>
          <Text style={styles.noticeText}>{t(lang, 'leagueLocalNote')}</Text>
        </View>
        {rankTargetCard}
        <View style={[styles.row, { backgroundColor: '#0F2942', borderColor: '#38BDF8', marginTop: 12 }]}>
          <Text style={[styles.rank, { color: '#FACC15' }]}>#1</Text>
          <Text style={[styles.name, { color: '#FACC15' }]}>
            {lang === 'tr' ? 'Sen' : 'You'}
          </Text>
          <Text style={styles.cups}>
            {safeScore} {t(lang, 'points')}
          </Text>
        </View>
        <View style={[styles.localStat, { backgroundColor: theme.panel, borderColor: theme.border }]}>
          <Text style={styles.localStatLabel}>{t(lang, 'cups')}</Text>
          <Text style={styles.localStatValue}>{safeScore}</Text>
        </View>
      </View>
    );
  }

  const listData = entries.length > 0 ? entries : localBoard;

  return (
    <View style={styles.wrapper}>
      <Text style={styles.liveNote}>{t(lang, 'leagueLiveNote')}</Text>
      {rankTargetCard}
      {loadError ? (
        <View style={[styles.statusRow, { backgroundColor: theme.panel, borderColor: theme.border }]}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText} numberOfLines={2}>
            {t(lang, 'leagueOfflineStatus')}
          </Text>
          {errorCode ? (
            <View style={styles.codeChip}>
              <Text style={styles.codeText}>{errorCode.replace(/^HTTP_/, 'HTTP ')}</Text>
            </View>
          ) : null}
          <Pressable
            onPress={handleRetry}
            hitSlop={6}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.retryBtn,
              loading && { opacity: 0.6 },
              pressed && { transform: [{ scale: 0.96 }] },
            ]}
          >
            <Text style={styles.retryBtnText}>{t(lang, 'leagueRetry')}</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.header}>
        <Text style={styles.myRank}>
          {t(lang, 'seasonRank')}: {myEntry ? `#${myEntry.rank}` : '-'}
        </Text>
        <View style={styles.headerActions}>
          {profile?.displayName ? (
            <Pressable
              onPress={openNameEditor}
              style={({ pressed }) => [styles.nameBtn, pressed && { opacity: 0.75 }]}
              accessibilityRole="button"
            >
              <Text style={styles.nameBtnText}>{t(lang, 'leagueChangeName')}</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={scrollToMe}
            disabled={myIndex < 0}
            style={({ pressed }) => [
              styles.goBtn,
              myIndex < 0 && { opacity: 0.4 },
              pressed && { transform: [{ scale: 0.96 }] },
            ]}
          >
            <Text style={styles.goBtnText}>{lang === 'tr' ? 'Bana Git' : 'Go to Me'}</Text>
          </Pressable>
        </View>
      </View>
      {blocked.length > 0 ? (
        <Pressable
          onPress={() => void handleUnblockAll()}
          style={styles.unblockBtn}
          accessibilityRole="button"
        >
          <Text style={styles.unblockText}>
            {t(lang, 'leagueUnblockAll')} ({blocked.length})
          </Text>
        </Pressable>
      ) : null}
      {notice ? <Text style={styles.actionNotice}>{notice}</Text> : null}
      <FlatList
        ref={listRef}
        data={listData}
        keyExtractor={(item) => item.playerId}
        renderItem={renderItem}
        initialNumToRender={15}
        maxToRenderPerBatch={15}
        windowSize={9}
        removeClippedSubviews
        ListEmptyComponent={
          <Text style={styles.emptyNote}>{t(lang, 'leagueLiveEmpty')}</Text>
        }
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({
            offset: info.index * ROW_HEIGHT,
            animated: true,
          });
        }}
        contentContainerStyle={styles.container}
      />

      <Modal
        visible={needsName || editingName}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setNeedsName(false);
          setEditingName(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.panel, borderColor: theme.border }]}>
            <Text style={styles.modalTitle}>
              {needsName
                ? lang === 'tr'
                  ? 'Takma Adını Seç'
                  : 'Choose Your Nickname'
                : t(lang, 'leagueChangeName')}
            </Text>
            <Text style={styles.nameNotice}>{t(lang, 'leagueNameNotice')}</Text>
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              placeholder={lang === 'tr' ? 'Takma ad' : 'Nickname'}
              placeholderTextColor="#64748B"
              maxLength={24}
              style={[styles.input, { borderColor: theme.border }]}
            />
            {nameError ? <Text style={styles.nameError}>{nameError}</Text> : null}
            <Pressable style={styles.saveBtn} onPress={confirmName}>
              <Text style={styles.saveBtnText}>{lang === 'tr' ? 'Kaydet' : 'Save'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export default LeagueSheet;

const styles = StyleSheet.create({
  wrapper: { height: 460 },
  liveNote: { color: '#94A3B8', fontSize: 11, fontWeight: '600', marginBottom: 8, paddingHorizontal: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingBottom: 10,
    gap: 10,
  },
  myRank: { color: '#F8FAFC', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  goBtn: {
    backgroundColor: '#FACC15',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  goBtnText: { color: '#0B1020', fontSize: 12, fontWeight: '800' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameBtn: {
    borderWidth: 1,
    borderColor: '#475569',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  nameBtnText: { color: '#E2E8F0', fontSize: 11, fontWeight: '700' },
  rowActions: { flexDirection: 'row', gap: 8, flexShrink: 0 },
  rowActionText: { color: '#94A3B8', fontSize: 10, fontWeight: '800' },
  unblockBtn: { alignSelf: 'flex-end', paddingHorizontal: 8, paddingBottom: 6 },
  unblockText: { color: '#38BDF8', fontSize: 11, fontWeight: '700' },
  actionNotice: {
    color: '#FACC15',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    paddingBottom: 6,
    paddingHorizontal: 8,
  },
  container: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 4,
    paddingBottom: 24,
  },
  row: {
    height: ROW_HEIGHT - 6,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  rank: { color: '#E2E8F0', fontWeight: '800', fontSize: 13, width: 44, fontVariant: ['tabular-nums'] },
  name: { color: '#F8FAFC', fontSize: 14, fontWeight: '600', flex: 1, minWidth: 0 },
  cups: { color: '#E2E8F0', fontSize: 12, fontWeight: '700', flexShrink: 0, fontVariant: ['tabular-nums'] },
  noticeCard: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
  noticeTitle: { color: '#FACC15', fontSize: 14, fontWeight: '800' },
  noticeText: { color: '#94A3B8', fontSize: 12, lineHeight: 17, fontWeight: '600' },
  localStat: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  localStatLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  localStatValue: { color: '#FACC15', fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rankTargetCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    gap: 5,
  },
  rankTargetHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rankTargetTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '800', flex: 1 },
  rankTargetPill: {
    backgroundColor: 'rgba(250,204,21,0.16)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  rankTargetPillText: { color: '#FACC15', fontSize: 10, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rankTargetLine: { color: '#E2E8F0', fontSize: 12, fontWeight: '700' },
  rankTargetStats: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rankTargetGap: { color: '#FACC15', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rankTargetHint: { color: '#94A3B8', fontSize: 10, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rankTargetTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(148,163,184,0.22)',
    overflow: 'hidden',
  },
  rankTargetFill: { height: 5, borderRadius: 3, backgroundColor: '#FACC15' },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FACC15' },
  statusText: { flex: 1, color: '#CBD5E1', fontSize: 11, fontWeight: '600', lineHeight: 15 },
  codeChip: {
    backgroundColor: 'rgba(148,163,184,0.16)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  codeText: { color: '#CBD5E1', fontSize: 10, fontWeight: '800', fontVariant: ['tabular-nums'] },
  retryBtn: {
    borderWidth: 1,
    borderColor: '#38BDF8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  retryBtnText: { color: '#38BDF8', fontSize: 11, fontWeight: '800' },
  emptyNote: { color: '#94A3B8', fontSize: 12, fontWeight: '600', textAlign: 'center', paddingVertical: 24 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
    gap: 12,
  },
  modalTitle: { color: '#F8FAFC', fontSize: 17, fontWeight: '800' },
  nameNotice: { color: '#94A3B8', fontSize: 12, lineHeight: 17 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#F8FAFC',
    fontSize: 14,
    backgroundColor: '#0B1020',
  },
  saveBtn: { backgroundColor: '#FACC15', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  saveBtnText: { color: '#0B1020', fontSize: 14, fontWeight: '800' },
  nameError: { color: '#EF4444', fontSize: 12, fontWeight: '700' },
});

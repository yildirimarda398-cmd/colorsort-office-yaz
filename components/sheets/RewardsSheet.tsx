import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Gift, Lock, Zap, Check, Calendar } from 'lucide-react-native';
import { useGame } from '../../game/GameContext';
import { t } from '../../game/i18n';
import { getTheme } from '../../game/themes';
import { localDateKey } from '../../game/date';
import { DAY_REWARDS, buildLoginRewardRoad } from '../../game/rewardRoad';
import CollectionView from '../CollectionView';
import RewardBoxCard from '../RewardBoxCard';
import TimedEvents from '../TimedEvents';

interface Props {
  onPlayHard: () => void;
  onPlayDaily: () => void;
}

export default function RewardsSheet({ onPlayHard, onPlayDaily }: Props) {
  const {
    lang,
    themeId,
    loginStreak,
    loginLast,
    dailyHardDone,
    dailySolvedDate,
    bumpLoginStreak,
    addCoins,
    obsidianUnlocked,
    setObsidianUnlocked,
  } = useGame();

  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const clockRolledBack = Boolean(loginLast) && today < loginLast;
  const canClaim = loginLast !== today && !clockRolledBack;
  // İlerleme yolu: sıradaki ödül her zaman görünür (kilitli önizleme).
  const road = useMemo(
    () => buildLoginRewardRoad({ loginStreak, canClaimToday: canClaim }),
    [loginStreak, canClaim]
  );
  const nextRewardLabel = road.next
    ? road.next.themeId === 'obsidian'
      ? t(lang, 'themeObsidian')
      : `+${road.next.coins} ${t(lang, 'loginRoadCoinsReward')}`
    : '';

  const claim = () => {
    if (!canClaim) return;
    const day = bumpLoginStreak();
    if (day < 1) return;
    const reward = DAY_REWARDS[day - 1];
    if (day === 7) {
      if (!obsidianUnlocked) setObsidianUnlocked(true);
    } else if (reward > 0) {
      addCoins(reward);
    }
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      {/* İlerleme Yolu (Clash Royale): sıradaki ödül kilitli önizleme olarak görünür */}
      <View style={[s.roadCard, { backgroundColor: theme.panel, borderColor: theme.border }]}>
        <View style={s.roadHeader}>
          <Text style={s.roadTitle}>{t(lang, 'loginRoadTitle')}</Text>
          <Text style={s.roadProgress}>
            {t(lang, 'loginRoadProgress')}: {road.claimedCount}/{road.total}
          </Text>
        </View>
        <View style={s.roadNodes}>
          {road.nodes.map((node) => (
            <View key={node.day} style={s.roadNodeWrap}>
              <View
                style={[
                  s.roadNode,
                  node.state === 'claimed' && s.roadNodeClaimed,
                  node.state === 'next' && s.roadNodeNext,
                  node.state === 'locked' && { backgroundColor: theme.panel, borderColor: theme.border },
                ]}
              >
                {node.state === 'claimed' ? (
                  <Check size={12} color="#0B1020" strokeWidth={3} />
                ) : node.state === 'locked' ? (
                  <Lock size={11} color="#64748B" />
                ) : (
                  <Gift size={12} color="#0B1020" />
                )}
              </View>
              <Text style={[s.roadDay, node.state === 'next' && { color: '#FACC15' }]}>
                {node.day}
              </Text>
            </View>
          ))}
        </View>
        <View style={[s.roadTrack, { backgroundColor: theme.border }]}>
          <View style={[s.roadFill, { width: `${road.progressPct}%` }]} />
        </View>
        {road.next ? (
          <View style={[s.nextRewardBox, { borderColor: '#FACC15' }]}>
            <Lock size={13} color="#FACC15" />
            <View style={s.nextRewardInfo}>
              <Text style={s.nextRewardTitle}>
                {t(lang, 'loginRoadNext')}: {nextRewardLabel}
              </Text>
              <Text style={s.nextRewardSub}>
                {road.next.day}. {t(lang, 'dayStreak')} ·{' '}
                {road.next.claimableNow
                  ? t(lang, 'loginRoadClaimableNow')
                  : t(lang, 'loginRoadClaimLater')}
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      <Text style={s.sub}>{t(lang, 'dailyLoginSub')}</Text>
      <View style={s.grid}>
        {DAY_REWARDS.map((r, i) => {
          const day = i + 1;
          const claimed = day <= loginStreak;
          const isNext = day === loginStreak + 1 && canClaim;
          return (
            <View
              key={day}
              style={[
                s.cell,
                { backgroundColor: theme.panel, borderColor: theme.border },
                isNext && { borderColor: '#FACC15', borderWidth: 2 },
                claimed && { opacity: 0.65 },
              ]}
            >
              <Text style={s.dayLabel}>
                {t(lang, 'dayStreak')} {day}
              </Text>
              {day === 7 ? (
                <Text style={[s.reward, { color: '#FACC15', fontSize: 11, textAlign: 'center' }]}>
                  {t(lang, 'themeObsidian')}
                </Text>
              ) : (
                <Text style={s.reward}>{r}</Text>
              )}
              {claimed && (
                <View style={s.claimedRow}>
                  <Check size={10} color="#22C55E" />
                  <Text style={s.claimedTag}>{t(lang, 'claimed')}</Text>
                </View>
              )}
              {!claimed && loginStreak >= day && <Lock size={14} color="#64748B" />}
            </View>
          );
        })}
      </View>

      {obsidianUnlocked && loginStreak >= 7 && (
        <Text style={s.unlockedNote}>{t(lang, 'themeUnlocked')}</Text>
      )}

      <Pressable
        disabled={!canClaim}
        onPress={claim}
        style={({ pressed }) => [
          s.cta,
          !canClaim && { opacity: 0.45 },
          canClaim && pressed && { transform: [{ scale: 0.97 }] },
        ]}
      >
        <Gift size={18} color="#0B1020" />
        <Text style={s.ctaText}>
          {canClaim
            ? t(lang, 'claim')
            : loginLast === today
            ? t(lang, 'tomorrow')
            : t(lang, 'claimed')}
        </Text>
      </Pressable>

      <View style={[s.divider, { backgroundColor: theme.border }]} />
      {/* Koleksiyon Yuvaları: 4 tema/rozet · sahip olunan / kilitli önizleme / toplam */}
      <CollectionView />
      <View style={[s.divider, { backgroundColor: theme.border }]} />
      {/* Şeffaf Ödül Kutusu + kalıcı garanti sayacı */}
      <RewardBoxCard />
      <View style={[s.divider, { backgroundColor: theme.border }]} />
      {/* Gerçek süreli etkinlik kartları (sahte geri sayım yok) */}
      <TimedEvents />
      <View style={[s.divider, { backgroundColor: theme.border }]} />
      <Text style={s.sectionTitle}>{t(lang, 'dailyPuzzle')}</Text>
      <Text style={s.sub}>
        {t(lang, 'dailyPuzzleSub')} · {localDateKey()}
      </Text>
      <Pressable
        disabled={dailySolvedDate === localDateKey()}
        onPress={onPlayDaily}
        style={({ pressed }) => [
          s.cta,
          dailySolvedDate === localDateKey() && { opacity: 0.45 },
          dailySolvedDate !== localDateKey() && pressed && { transform: [{ scale: 0.97 }] },
        ]}
      >
        <Calendar size={18} color="#0B1020" />
        <Text style={s.ctaText}>
          {dailySolvedDate === localDateKey()
            ? t(lang, 'dailyPuzzleDone')
            : t(lang, 'playDailyPuzzle')}
        </Text>
      </Pressable>

      <View style={[s.divider, { backgroundColor: theme.border }]} />
      <Text style={s.sectionTitle}>{t(lang, 'dailyReward')}</Text>
      <Text style={s.sub}>{t(lang, 'dailyRewardSub')}</Text>
      <Pressable
        disabled={dailyHardDone}
        onPress={onPlayHard}
        style={({ pressed }) => [
          s.cta,
          dailyHardDone && { opacity: 0.45 },
          !dailyHardDone && pressed && { transform: [{ scale: 0.97 }] },
        ]}
      >
        <Zap size={18} color="#0B1020" />
        <Text style={s.ctaText}>
          {dailyHardDone ? t(lang, 'dailyDone') : t(lang, 'playDaily')}
        </Text>
      </Pressable>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  sub: { color: '#94A3B8', fontSize: 13, lineHeight: 19, marginBottom: 14 },
  roadCard: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12, gap: 8 },
  roadHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roadTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '800' },
  roadProgress: { color: '#94A3B8', fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] },
  roadNodes: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  roadNodeWrap: { alignItems: 'center', gap: 3 },
  roadNode: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roadNodeClaimed: { backgroundColor: '#FACC15', borderColor: '#FDE68A' },
  roadNodeNext: { backgroundColor: '#FACC15', borderColor: '#38BDF8', borderWidth: 2.5 },
  roadDay: { color: '#94A3B8', fontSize: 9, fontWeight: '800', fontVariant: ['tabular-nums'] },
  roadTrack: { height: 5, borderRadius: 3, overflow: 'hidden' },
  roadFill: { height: '100%', borderRadius: 3, backgroundColor: '#FACC15' },
  nextRewardBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  nextRewardInfo: { flex: 1, gap: 2 },
  nextRewardTitle: { color: '#F8FAFC', fontSize: 12, fontWeight: '800' },
  nextRewardSub: { color: '#94A3B8', fontSize: 10, fontWeight: '600', fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  cell: {
    width: '23%',
    flexGrow: 1,
    flexBasis: '23%',
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  dayLabel: { color: '#94A3B8', fontSize: 10, fontWeight: '600', marginBottom: 4 },
  reward: { color: '#FACC15', fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  claimedRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 3 },
  claimedTag: { color: '#22C55E', fontSize: 9, fontWeight: '700' },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FACC15',
    paddingVertical: 13,
    borderRadius: 12,
  },
  ctaText: { color: '#0B1020', fontWeight: '800', fontSize: 15 },
  divider: { height: 1, marginVertical: 18 },
  sectionTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '800', marginBottom: 6 },
  unlockedNote: { color: '#FACC15', fontSize: 12, fontWeight: '700', marginBottom: 12, textAlign: 'center' },
});
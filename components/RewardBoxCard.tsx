import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Gift, ShieldCheck } from 'lucide-react-native';
import { useGame } from '../game/GameContext';
import { t } from '../game/i18n';
import { getTheme } from '../game/themes';
import {
  REWARD_BOX_COST,
  REWARD_BOX_PITY_THRESHOLD,
  getRewardBoxOdds,
  normalizeRewardBoxState,
  rewardBoxExpectedCoins,
  type BoxRarity,
  type RewardBoxOpenResult,
} from '../game/rewardBox';

const RARITY_COLOR: Record<BoxRarity, string> = {
  common: '#94A3B8',
  rare: '#38BDF8',
  grand: '#FACC15',
};

const RARITY_KEY: Record<BoxRarity, string> = {
  common: 'rewardBoxRarityCommon',
  rare: 'rewardBoxRarityRare',
  grand: 'rewardBoxRarityGrand',
};

/**
 * Şeffaf Ödül Kutusu (Genshin Impact tarzı): tüm oranlar açıkça listelenir,
 * garanti (pity) sayacı kalıcıdır ve erken nadir ödülde hemen sıfırlanır.
 */
export default function RewardBoxCard() {
  const g = useGame();
  const lang = g.lang ?? 'tr';
  const theme = useMemo(() => getTheme(g.themeId), [g.themeId]);
  const [lastResult, setLastResult] = useState<RewardBoxOpenResult | null>(null);
  const [notice, setNotice] = useState('');

  const odds = useMemo(() => getRewardBoxOdds(), []);
  const expected = useMemo(() => rewardBoxExpectedCoins(), []);
  const box = normalizeRewardBoxState(g.rewardBox);
  const remaining = Math.max(0, REWARD_BOX_PITY_THRESHOLD - box.pity);
  const pityPct = Math.min(100, Math.round((box.pity / REWARD_BOX_PITY_THRESHOLD) * 100));

  const handleOpen = () => {
    const result = g.openRewardBox();
    if (!result) {
      setNotice(t(lang, 'rewardBoxNotEnough'));
      setLastResult(null);
      return;
    }
    setNotice('');
    setLastResult(result);
  };

  return (
    <View style={s.wrap}>
      <Text style={s.title}>{t(lang, 'rewardBoxTitle')}</Text>
      <Text style={s.sub}>{t(lang, 'rewardBoxSub')}</Text>

      {/* Şeffaf oran tablosu */}
      <View style={[s.card, { backgroundColor: theme.panel, borderColor: theme.border }]}>
        <Text style={s.cardTitle}>{t(lang, 'rewardBoxOddsTitle')}</Text>
        {odds.map((o) => (
          <View key={o.id} style={s.oddsRow}>
            <View style={[s.rarityDot, { backgroundColor: RARITY_COLOR[o.rarity] }]} />
            <Text style={s.oddsName}>
              +{o.coins} {t(lang, 'coins')}
            </Text>
            <Text style={[s.oddsRarity, { color: RARITY_COLOR[o.rarity] }]}>
              {t(lang, RARITY_KEY[o.rarity])}
            </Text>
            <Text style={s.oddsPercent}>%{o.percent}</Text>
          </View>
        ))}
        <Text style={s.oddsFooter}>
          {t(lang, 'rewardBoxExpected')}: {expected} {t(lang, 'coins')} · {t(lang, 'rewardBoxCost')}:{' '}
          {REWARD_BOX_COST} {t(lang, 'coins')}
        </Text>
      </View>

      {/* Garanti sayacı (kalıcı) */}
      <View style={[s.card, { backgroundColor: theme.panel, borderColor: '#FACC15' }]}>
        <View style={s.guaranteeHeader}>
          <ShieldCheck size={14} color="#FACC15" />
          <Text style={s.cardTitle}>{t(lang, 'rewardBoxGuaranteeTitle')}</Text>
          <Text style={s.pityCounter}>
            {box.pity}/{REWARD_BOX_PITY_THRESHOLD}
          </Text>
        </View>
        <View style={[s.track, { backgroundColor: theme.border }]}>
          <View style={[s.fill, { width: `${pityPct}%` }]} />
        </View>
        <Text style={s.guaranteeRemaining}>
          {t(lang, 'rewardBoxGuaranteeProgress')}: {remaining} · {t(lang, 'rewardBoxTotalOpens')}:{' '}
          {box.totalOpens}
        </Text>
        <Text style={s.guaranteeHint}>{t(lang, 'rewardBoxGuaranteeHint')}</Text>
      </View>

      <Pressable
        onPress={handleOpen}
        accessibilityRole="button"
        accessibilityLabel={`${t(lang, 'rewardBoxOpenBtn')} · ${REWARD_BOX_COST} ${t(lang, 'coins')}`}
        style={({ pressed }) => [s.openBtn, pressed && { opacity: 0.85 }]}
      >
        <Gift size={18} color="#0B1020" />
        <Text style={s.openBtnText}>
          {t(lang, 'rewardBoxOpenBtn')} · {REWARD_BOX_COST} {t(lang, 'coins')}
        </Text>
      </Pressable>

      {notice ? <Text style={s.notice}>{notice}</Text> : null}

      {lastResult ? (
        <View
          style={[
            s.resultCard,
            { backgroundColor: theme.panel, borderColor: RARITY_COLOR[lastResult.reward.rarity] },
          ]}
        >
          <Text style={[s.resultTitle, { color: RARITY_COLOR[lastResult.reward.rarity] }]}>
            {t(lang, 'rewardBoxWon')}: +{lastResult.reward.coins} {t(lang, 'coins')} ·{' '}
            {t(lang, RARITY_KEY[lastResult.reward.rarity])}
          </Text>
          {lastResult.guaranteed ? (
            <Text style={s.resultTag}>{t(lang, 'rewardBoxGuaranteeNow')}</Text>
          ) : null}
          {lastResult.pityResetEarly ? (
            <Text style={s.resultTag}>{t(lang, 'rewardBoxEarlyReset')}</Text>
          ) : null}
          <Text style={s.resultMeta}>
            {t(lang, 'rewardBoxGuaranteeProgress')}: {lastResult.remainingToGuarantee} ·{' '}
            {t(lang, 'rewardBoxPityLabel')}: {lastResult.pityAfter}/{REWARD_BOX_PITY_THRESHOLD}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginBottom: 14 },
  title: { color: '#F8FAFC', fontSize: 15, fontWeight: '800', marginBottom: 4 },
  sub: { color: '#94A3B8', fontSize: 12, lineHeight: 17, marginBottom: 10 },
  card: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8, gap: 6 },
  cardTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '800', flex: 1 },
  oddsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rarityDot: { width: 8, height: 8, borderRadius: 4 },
  oddsName: { color: '#E2E8F0', fontSize: 12, fontWeight: '700', flex: 1, fontVariant: ['tabular-nums'] },
  oddsRarity: { fontSize: 10, fontWeight: '800' },
  oddsPercent: { color: '#F8FAFC', fontSize: 12, fontWeight: '800', width: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },
  oddsFooter: { color: '#94A3B8', fontSize: 10, fontWeight: '600', marginTop: 2, fontVariant: ['tabular-nums'] },
  guaranteeHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pityCounter: { color: '#FACC15', fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: '#FACC15' },
  guaranteeRemaining: { color: '#E2E8F0', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  guaranteeHint: { color: '#94A3B8', fontSize: 10, fontWeight: '600', lineHeight: 14 },
  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FACC15',
    borderRadius: 12,
    paddingVertical: 13,
    marginBottom: 8,
  },
  openBtnText: { color: '#0B1020', fontSize: 14, fontWeight: '800' },
  notice: { color: '#F87171', fontSize: 12, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  resultCard: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 4 },
  resultTitle: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  resultTag: { color: '#FACC15', fontSize: 11, fontWeight: '800' },
  resultMeta: { color: '#94A3B8', fontSize: 10, fontWeight: '600', fontVariant: ['tabular-nums'] },
});

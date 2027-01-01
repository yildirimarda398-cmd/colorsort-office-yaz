import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { CheckCircle2, Circle, Check, Flame, Shield, ShieldCheck } from 'lucide-react-native';
import { useGame, QuestState } from '../../game/GameContext';
import { t } from '../../game/i18n';
import { getTheme } from '../../game/themes';
import { QUEST_TARGETS } from '../../game/quests';
import { describeDailyStreak } from '../../game/dailyStreak';
import { localDateKey } from '../../game/date';

const TARGETS = [QUEST_TARGETS.p1, QUEST_TARGETS.p2, QUEST_TARGETS.p3];
const REWARDS = [15, 10, 12];

function questProgress(q: QuestState, idx: number): number {
  if (idx === 0) return q.p1;
  if (idx === 1) return q.p2;
  return q.p3;
}

function questClaimed(q: QuestState, idx: number): boolean {
  if (idx === 0) return q.c1;
  if (idx === 1) return q.c2;
  return q.c3;
}

function questKey(idx: number): string {
  return `quest${idx + 1}`;
}

export default function QuestsSheet() {
  const { lang, themeId, quests, claimQuest, dailyStreak } = useGame();
  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const keys = [0, 1, 2];
  // Günlük seri (Wordle): güncel/en iyi seri, kalkan ve kırılma riski durumu.
  const streakView = describeDailyStreak(dailyStreak, localDateKey());
  const statusText =
    streakView.status === 'completed'
      ? t(lang, 'dailyStreakStatusDone')
      : streakView.status === 'at_risk'
      ? t(lang, 'dailyStreakStatusAtRisk')
      : streakView.status === 'protected'
      ? t(lang, 'dailyStreakStatusProtected')
      : streakView.status === 'broken'
      ? t(lang, 'dailyStreakStatusBroken')
      : t(lang, 'dailyStreakStatusIdle');
  const statusColor =
    streakView.status === 'completed'
      ? '#22C55E'
      : streakView.status === 'at_risk'
      ? '#FACC15'
      : streakView.status === 'protected'
      ? '#38BDF8'
      : streakView.status === 'broken'
      ? '#F87171'
      : '#94A3B8';
  const riskNote =
    streakView.status === 'at_risk'
      ? streakView.shields > 0
        ? t(lang, 'dailyStreakShieldProtects')
        : t(lang, 'dailyStreakWillBreak')
      : streakView.status === 'broken'
      ? t(lang, 'dailyStreakShieldHint')
      : t(lang, 'dailyStreakShieldHint');

  return (
    <View>
      {/* Günlük Seri kartı: seri, en iyi seri, koruma kalkanı ve kırılma riski açıkça gösterilir */}
      <View
        style={[
          s.streakCard,
          {
            backgroundColor: theme.panel,
            borderColor:
              streakView.status === 'broken'
                ? '#F87171'
                : streakView.status === 'at_risk'
                ? '#FACC15'
                : theme.border,
          },
        ]}
      >
        <View style={s.streakHeader}>
          <Flame size={16} color="#FACC15" />
          <Text style={s.streakTitle}>{t(lang, 'dailyStreakTitle')}</Text>
          <View style={s.streakShieldPill}>
            {streakView.shields > 0 ? (
              <ShieldCheck size={12} color="#38BDF8" />
            ) : (
              <Shield size={12} color="#64748B" />
            )}
            <Text style={[s.streakShieldText, streakView.shields === 0 && { color: '#64748B' }]}>
              {t(lang, 'dailyStreakShieldLabel')}: {streakView.shields}
            </Text>
          </View>
        </View>
        <View style={s.streakStats}>
          <View style={s.streakStat}>
            <Text style={s.streakStatValue}>{streakView.current}</Text>
            <Text style={s.streakStatLabel}>{t(lang, 'dailyStreakCurrentLabel')}</Text>
          </View>
          <View style={s.streakStat}>
            <Text style={[s.streakStatValue, { color: '#38BDF8' }]}>{streakView.best}</Text>
            <Text style={s.streakStatLabel}>{t(lang, 'dailyStreakBestLabel')}</Text>
          </View>
          <View style={s.streakStat}>
            <Text style={[s.streakStatValue, { color: '#FACC15' }]}>{streakView.shields}</Text>
            <Text style={s.streakStatLabel}>{t(lang, 'dailyStreakShieldLabel')}</Text>
          </View>
        </View>
        <Text style={[s.streakStatus, { color: statusColor }]}>{statusText}</Text>
        <Text style={s.streakNote}>{riskNote}</Text>
      </View>
      <Text style={s.sub}>{t(lang, 'dailyQuestsSub')}</Text>
      {keys.map((idx) => {
        const progress = Math.min(questProgress(quests, idx), TARGETS[idx]);
        const done = progress >= TARGETS[idx];
        const claimed = questClaimed(quests, idx);
        const pct = (progress / TARGETS[idx]) * 100;

        return (
          <View
            key={idx}
            style={[
              s.card,
              {
                backgroundColor: theme.panel,
                borderColor: done && !claimed ? '#FACC15' : theme.border,
              },
              claimed && { opacity: 0.7 },
            ]}
          >
            <View style={s.row}>
              {done ? (
                <CheckCircle2 size={18} color={claimed ? '#22C55E' : '#FACC15'} />
              ) : (
                <Circle size={18} color="#475569" />
              )}
              <Text style={s.title}>{t(lang, questKey(idx))}</Text>
            </View>

            <View style={[s.track, { backgroundColor: theme.border }]}>
              <View
                style={[
                  s.fill,
                  {
                    width: `${pct}%`,
                    backgroundColor: claimed ? '#22C55E' : '#FACC15',
                  },
                ]}
              />
            </View>

            <View style={[s.row, { justifyContent: 'space-between', marginBottom: 0 }]}>
              <Text style={s.progressText}>
                {progress} / {TARGETS[idx]}
              </Text>
              <Pressable
                disabled={!done || claimed}
                onPress={() => claimQuest(idx, REWARDS[idx])}
                style={({ pressed }) => [
                  s.claimBtn,
                  claimed && s.claimedBtn,
                  (!done || claimed) && { opacity: claimed ? 0.8 : 0.35 },
                  done && !claimed && pressed && { transform: [{ scale: 0.96 }] },
                ]}
              >
                {claimed && <Check size={12} color="#22C55E" />}
                <Text style={[s.claimText, claimed && { color: '#22C55E' }]}>
                  {claimed ? t(lang, 'claimed') : `${t(lang, 'collect')} · ${REWARDS[idx]}`}
                </Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  sub: { color: '#94A3B8', fontSize: 13, lineHeight: 19, marginBottom: 14 },
  streakCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    gap: 8,
  },
  streakHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  streakTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '800', flex: 1 },
  streakShieldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(56,189,248,0.12)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  streakShieldText: { color: '#38BDF8', fontSize: 10, fontWeight: '800' },
  streakStats: { flexDirection: 'row', gap: 8 },
  streakStat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(148,163,184,0.08)',
  },
  streakStatValue: { color: '#F8FAFC', fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  streakStatLabel: { color: '#94A3B8', fontSize: 10, fontWeight: '700', textAlign: 'center' },
  streakStatus: { fontSize: 12, fontWeight: '800' },
  streakNote: { color: '#94A3B8', fontSize: 11, fontWeight: '600', lineHeight: 15 },
  card: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  title: { color: '#F8FAFC', fontSize: 14, fontWeight: '700', flex: 1 },
  track: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 10,
  },
  fill: { height: '100%', borderRadius: 4 },
  progressText: { color: '#94A3B8', fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  claimBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FACC15',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  claimedBtn: {
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.3)',
  },
  claimText: { color: '#0B1020', fontWeight: '800', fontSize: 12 },
});
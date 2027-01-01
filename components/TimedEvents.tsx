import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Clock, Calendar } from 'lucide-react-native';
import { useGame } from '../game/GameContext';
import { t } from '../game/i18n';
import { getTheme } from '../game/themes';
import {
  formatRemainingTime,
  getActiveTimedEvents,
  isTimedEventExpired,
  remainingMsUntil,
} from '../game/eventTimer';

function formatEndAt(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Gerçek süreli etkinlik kartları (Fortnite tarzı): sahte geri sayım yoktur;
 * kalan süre her saniye gerçek Date.now() ile takvim tabanlı bitişten hesaplanır.
 */
export default function TimedEvents() {
  const g = useGame();
  const lang = g.lang ?? 'tr';
  const theme = useMemo(() => getTheme(g.themeId), [g.themeId]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const events = useMemo(() => getActiveTimedEvents(new Date(nowMs)), [nowMs]);

  return (
    <View style={s.wrap}>
      <Text style={s.title}>{t(lang, 'timedEventsTitle')}</Text>
      <Text style={s.sub}>{t(lang, 'timedEventsSub')}</Text>
      {events.map((ev) => {
        const remaining = remainingMsUntil(ev.endAt, nowMs);
        const expired = isTimedEventExpired(ev, nowMs);
        const Icon = ev.id === 'weekly_league' ? Calendar : Clock;
        return (
          <View
            key={ev.id}
            style={[s.card, { backgroundColor: theme.panel, borderColor: theme.border }]}
          >
            <View style={s.cardHeader}>
              <Icon size={14} color={expired ? '#64748B' : '#38BDF8'} />
              <Text style={s.cardTitle}>{t(lang, ev.titleKey)}</Text>
              <View
                style={[
                  s.timerPill,
                  {
                    backgroundColor: expired ? 'rgba(148,163,184,0.16)' : 'rgba(56,189,248,0.16)',
                  },
                ]}
              >
                <Text style={[s.timerText, { color: expired ? '#94A3B8' : '#38BDF8' }]}>
                  {expired ? t(lang, 'timedEventEnded') : formatRemainingTime(remaining)}
                </Text>
              </View>
            </View>
            <Text style={s.cardDesc}>{t(lang, ev.descKey)}</Text>
            <Text style={s.cardMeta}>
              {t(lang, 'timedEventEndsAt')}: {formatEndAt(ev.endAt)} ·{' '}
              {expired ? t(lang, 'timedEventEnded') : t(lang, 'timedEventEndsIn')}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginBottom: 14 },
  title: { color: '#F8FAFC', fontSize: 15, fontWeight: '800', marginBottom: 4 },
  sub: { color: '#94A3B8', fontSize: 12, lineHeight: 17, marginBottom: 10 },
  card: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8, gap: 5 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '800', flex: 1 },
  timerPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  timerText: { fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  cardDesc: { color: '#CBD5E1', fontSize: 11, fontWeight: '600', lineHeight: 15 },
  cardMeta: { color: '#94A3B8', fontSize: 10, fontWeight: '600', fontVariant: ['tabular-nums'] },
});

import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Check, Lock, Eye, Sparkles } from 'lucide-react-native';
import { useGame } from '../game/GameContext';
import { t } from '../game/i18n';
import { getTheme, LIQUID_COLORS } from '../game/themes';
import { buildCollection, type CollectionSlot } from '../game/collection';
import ThemeAtmosphere from './ThemeAtmosphere';

/**
 * Koleksiyon Yuvaları (Pokémon GO tarzı): Gece, Mermer, Bakır ve Obsidyen
 * temaları/rozetleri için sahip olunan, kilitli (önizlemeli) ve toplam sayılar.
 * Kilitli yuvalar gerçek tema renkleriyle önizlenebilir; kilit açma koşulu yazılır.
 */
export default function CollectionView() {
  const g = useGame();
  const lang = g.lang ?? 'tr';
  const theme = useMemo(() => getTheme(g.themeId), [g.themeId]);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      buildCollection({
        ownedThemes: g.ownedThemes,
        obsidianUnlocked: g.obsidianUnlocked,
        themeId: g.themeId,
      }),
    [g.ownedThemes, g.obsidianUnlocked, g.themeId]
  );

  const previewIndex = summary.slots.findIndex((slot) => slot.id === previewId);
  const previewSlot: CollectionSlot | null =
    previewIndex >= 0 ? summary.slots[previewIndex] : null;

  const unlockText = (slot: CollectionSlot): string => {
    if (slot.owned) {
      return slot.equipped ? t(lang, 'collectionEquipped') : t(lang, 'collectionOwned');
    }
    if (slot.unlockKind === 'reward') return t(lang, 'collectionUnlockReward');
    if (slot.unlockKind === 'coins') {
      return `${slot.price} ${t(lang, 'collectionUnlockCoins')}`;
    }
    return t(lang, 'collectionLocked');
  };

  return (
    <View style={s.wrap}>
      <Text style={s.title}>{t(lang, 'collectionTitle')}</Text>
      <Text style={s.sub}>{t(lang, 'collectionSub')}</Text>

      {/* Özet: sahip olunan / kilitli / toplam + rozet sayacı */}
      <View style={[s.summaryRow, { backgroundColor: theme.panel, borderColor: theme.border }]}>
        <View style={s.summaryStat}>
          <Text style={[s.summaryValue, { color: '#22C55E' }]}>{summary.ownedCount}</Text>
          <Text style={s.summaryLabel}>{t(lang, 'collectionOwnedCount')}</Text>
        </View>
        <View style={s.summaryStat}>
          <Text style={[s.summaryValue, { color: '#94A3B8' }]}>{summary.lockedCount}</Text>
          <Text style={s.summaryLabel}>{t(lang, 'collectionLockedCount')}</Text>
        </View>
        <View style={s.summaryStat}>
          <Text style={[s.summaryValue, { color: '#FACC15' }]}>{summary.total}</Text>
          <Text style={s.summaryLabel}>{t(lang, 'collectionTotalCount')}</Text>
        </View>
        <View style={s.summaryStat}>
          <Text style={[s.summaryValue, { color: '#38BDF8' }]}>
            {summary.badgesEarned}/{summary.badgesTotal}
          </Text>
          <Text style={s.summaryLabel}>{t(lang, 'collectionBadgesLabel')}</Text>
        </View>
      </View>
      <View style={[s.track, { backgroundColor: theme.border }]}>
        <View style={[s.fill, { width: `${summary.completionPct}%` }]} />
      </View>

      {/* Yuvalar: 4 tema/rozet */}
      <View style={s.grid}>
        {summary.slots.map((slot, idx) => {
          const selected = previewId === slot.id;
          return (
            <Pressable
              key={slot.id}
              onPress={() => setPreviewId(selected ? null : slot.id)}
              style={[
                s.slot,
                { backgroundColor: slot.preview.panel, borderColor: slot.locked ? slot.preview.border : '#FACC15' },
                selected && { borderWidth: 2, borderColor: '#38BDF8' },
                slot.locked && !selected && { borderColor: slot.preview.border },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${t(lang, slot.nameKey)} · ${
                slot.locked ? t(lang, 'collectionLocked') : t(lang, 'collectionOwned')
              }`}
            >
              {/* Mini tema önizlemesi (gerçek tema renkleri + canlı efekt katmanı) */}
              <View style={[s.miniBoard, { backgroundColor: slot.preview.bg, borderColor: slot.preview.glassEdge }]}>
                <ThemeAtmosphere themeId={slot.id} style={StyleSheet.absoluteFill} />
                {[0, 1, 2].map((i) => (
                  <View
                    key={i}
                    style={[
                      s.miniTube,
                      { backgroundColor: slot.preview.frame, borderColor: slot.preview.glassEdge },
                    ]}
                  >
                    <View style={[s.miniLiquid, { backgroundColor: LIQUID_COLORS[(i + idx) % LIQUID_COLORS.length] }]} />
                  </View>
                ))}
              </View>
              <View style={s.slotHeader}>
                <Text style={s.slotName} numberOfLines={1}>
                  {t(lang, slot.nameKey)}
                </Text>
                {slot.owned ? (
                  <Check size={14} color="#22C55E" />
                ) : (
                  <Lock size={14} color="#64748B" />
                )}
              </View>
              <Text style={[s.slotStatus, { color: slot.owned ? '#22C55E' : '#94A3B8' }]} numberOfLines={1}>
                {unlockText(slot)}
              </Text>
              <View style={s.slotFooter}>
                <Eye size={11} color="#38BDF8" />
                <Text style={s.slotPreviewText}>
                  {selected ? t(lang, 'collectionPreviewClose') : t(lang, 'collectionPreview')}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Seçili yuvanın büyük önizlemesi (kilitliyse de gerçek renklerle) */}
      {previewSlot ? (
        <View
          style={[
            s.previewCard,
            { backgroundColor: previewSlot.preview.panel, borderColor: previewSlot.preview.glassEdge },
          ]}
        >
          <View style={s.previewHeader}>
            <Sparkles size={14} color="#FACC15" />
            <Text style={[s.previewTitle, { color: '#F8FAFC' }]}>
              {t(lang, previewSlot.nameKey)}
            </Text>
            <View
              style={[
                s.previewBadge,
                { backgroundColor: previewSlot.locked ? 'rgba(148,163,184,0.2)' : 'rgba(34,197,94,0.18)' },
              ]}
            >
              <Text style={[s.previewBadgeText, { color: previewSlot.locked ? '#CBD5E1' : '#22C55E' }]}>
                {previewSlot.locked ? t(lang, 'collectionLocked') : unlockText(previewSlot)}
              </Text>
            </View>
          </View>
          <View
            style={[
              s.previewBoard,
              { backgroundColor: previewSlot.preview.bg, borderColor: previewSlot.preview.border },
            ]}
          >
            <ThemeAtmosphere themeId={previewSlot.id} style={StyleSheet.absoluteFill} />
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={[
                  s.previewTube,
                  { backgroundColor: previewSlot.preview.panel, borderColor: previewSlot.preview.glassEdge },
                ]}
              >
                {[0, 1, 2].map((k) => (
                  <View
                    key={k}
                    style={[
                      s.previewLiquid,
                      {
                        backgroundColor:
                          LIQUID_COLORS[(i * 2 + k + previewIndex) % LIQUID_COLORS.length],
                      },
                    ]}
                  />
                ))}
              </View>
            ))}
          </View>
          <Text style={s.previewHint}>
            {t(lang, 'collectionPreviewBoardHint')} ·{' '}
            {previewSlot.locked
              ? `${t(lang, 'collectionPreviewNote')} ${unlockText(previewSlot)}`
              : unlockText(previewSlot)}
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
  summaryRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  summaryStat: { flex: 1, alignItems: 'center', gap: 1 },
  summaryValue: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  summaryLabel: { color: '#94A3B8', fontSize: 10, fontWeight: '700', textAlign: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginBottom: 12 },
  fill: { height: '100%', borderRadius: 3, backgroundColor: '#FACC15' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    gap: 6,
  },
  miniBoard: {
    height: 58,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 5,
    paddingBottom: 6,
    overflow: 'hidden',
  },
  miniTube: {
    width: 12,
    height: 38,
    borderWidth: 1,
    borderRadius: 4,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  miniLiquid: { height: 20, width: '100%' },
  slotHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  slotName: { color: '#F8FAFC', fontSize: 13, fontWeight: '800', flex: 1 },
  slotStatus: { fontSize: 11, fontWeight: '700' },
  slotFooter: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slotPreviewText: { color: '#38BDF8', fontSize: 10, fontWeight: '700' },
  previewCard: { borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 10, gap: 8 },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  previewTitle: { fontSize: 13, fontWeight: '800', flex: 1 },
  previewBadge: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  previewBadgeText: { fontSize: 10, fontWeight: '800' },
  previewBoard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 8,
    overflow: 'hidden',
  },
  previewTube: {
    width: 22,
    height: 66,
    borderWidth: 1.5,
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    paddingBottom: 2,
  },
  previewLiquid: { height: 17, width: '100%', borderRadius: 2 },
  previewHint: { color: '#94A3B8', fontSize: 11, fontWeight: '600', lineHeight: 15 },
});

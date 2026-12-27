import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Check, Lock } from 'lucide-react-native';
import { useGame } from '../game/GameContext';
import { t } from '../game/i18n';
import { getTheme } from '../game/themes';

interface Props {
  onSelect?: (level: number) => void;
}

const COLS = 5;
const ROW_H = 82;
const PAD_X = 34;
const PAD_Y = 40;
const MAP_W = 320;
const NODE = 44;
const MAP_VIEW_H = 360;
const SCROLL_OFFSET = 150;

interface Pt {
  x: number;
  y: number;
  lvl: number;
}

/** Satırları soldan sağa / sağdan sola dizerek S-eğrisi noktalarını üretir. */
function buildPoints(total: number): Pt[] {
  const pts: Pt[] = [];
  const step = (MAP_W - PAD_X * 2) / (COLS - 1);
  for (let i = 0; i < total; i++) {
    const row = Math.floor(i / COLS);
    const col = i % COLS;
    const c = row % 2 === 0 ? col : COLS - 1 - col;
    pts.push({
      x: PAD_X + c * step,
      y: PAD_Y + row * ROW_H,
      lvl: i + 1,
    });
  }
  return pts;
}

/** Noktalardan geçen yumuşak S-eğrisi (Catmull-Rom → kübik Bezier). */
function smoothPath(pts: Pt[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export default function LevelMap({ onSelect }: Props) {
  const g = useGame();
  const lang = g.lang ?? 'tr';
  const theme = useMemo(() => getTheme(g.themeId), [g.themeId]);

  const current = Math.max(1, Math.floor(g.level || 1));
  const total = Math.max(25, Math.ceil((current + 4) / COLS) * COLS);
  const pts = useMemo(() => buildPoints(total), [total]);
  const completedSet = useMemo(
    () => new Set(g.completedLevels.map((n) => Math.floor(Number(n)))),
    [g.completedLevels]
  );

  const activeIdx = Math.min(pts.length - 1, current - 1);
  const height = PAD_Y * 2 + (Math.ceil(total / COLS) - 1) * ROW_H + 10;

  // Harita container'ı MAP_W'dan dar olabilir; SVG viewBox yatayda ölçeklendiği için
  // düğümleri aynı oranla hizala ki çizgiden kaymasınlar (dikey ölçek 1:1).
  const [boxW, setBoxW] = useState(MAP_W);
  const handleMapLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - boxW) > 0.5) setBoxW(w);
  };
  const xScale = boxW / MAP_W;

  const fullPath = useMemo(() => smoothPath(pts), [pts]);
  const donePath = useMemo(() => smoothPath(pts.slice(0, activeIdx + 1)), [pts, activeIdx]);
  const restPath = useMemo(() => smoothPath(pts.slice(activeIdx)), [pts, activeIdx]);

  // Aktif seviyeye otomatik kaydır (harita açılınca ve hedef seviye değişince).
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrolledOnce = useRef(false);
  useEffect(() => {
    const targetY = Math.max(0, Math.min(height - MAP_VIEW_H, pts[activeIdx].y - SCROLL_OFFSET));
    const delay = scrolledOnce.current ? 80 : 0;
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ y: targetY, animated: scrolledOnce.current });
      scrolledOnce.current = true;
    }, delay);
    return () => clearTimeout(timer);
  }, [activeIdx, pts, height]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.sub}>{t(lang, 'levelMapSub')}</Text>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{ height }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.map, { height }]} onLayout={handleMapLayout}>
          <Svg
            width="100%"
            height={height}
            viewBox={`0 0 ${MAP_W} ${height}`}
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
          >
            {/* Tüm yolun taban çizgisi */}
            <Path d={fullPath} stroke={theme.border} strokeWidth={6} fill="none" strokeLinecap="round" />
            {/* Kilitli / ilerideki kısım: kesikli */}
            <Path
              d={restPath}
              stroke="#334155"
              strokeWidth={5}
              strokeDasharray="8 8"
              fill="none"
              strokeLinecap="round"
            />
            {/* Tamamlanan + aktif kısım: altın */}
            <Path d={donePath} stroke="#FACC15" strokeWidth={6} fill="none" strokeLinecap="round" />
          </Svg>

          {pts.map((p) => {
            const isActive = p.lvl === current;
            const isDone = !isActive && (completedSet.has(p.lvl) || p.lvl < current);
            const isLocked = !isActive && !isDone && p.lvl > current;
            return (
              <Pressable
                key={p.lvl}
                disabled={isLocked}
                onPress={() => onSelect?.(p.lvl)}
                hitSlop={6}
                style={[
                  styles.node,
                  { left: p.x * xScale - NODE / 2, top: p.y - NODE / 2 },
                  { backgroundColor: theme.panel, borderColor: theme.border },
                  isDone && styles.nodeDone,
                  isActive && styles.nodeActive,
                  isLocked && styles.nodeLocked,
                ]}
              >
                {isDone ? (
                  <Check size={20} color="#0B1020" strokeWidth={3} />
                ) : isLocked ? (
                  <Lock size={16} color="#64748B" />
                ) : (
                  <Text style={[styles.nodeText, { color: isActive ? '#0B1020' : '#F8FAFC' }]}>
                    {p.lvl}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.legend}>
        <Legend color="#FACC15" label={t(lang, 'levelCompleted')} />
        <Legend color="#38BDF8" label={t(lang, 'levelActive')} />
        <Legend color="#334155" label={t(lang, 'levelLocked')} />
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingBottom: 24 },
  sub: { color: '#94A3B8', fontSize: 12, fontWeight: '600', marginBottom: 8, textAlign: 'center' },
  map: { width: MAP_W, maxWidth: '100%' },
  scroll: { height: MAP_VIEW_H, width: '100%' },
  node: {
    position: 'absolute',
    width: NODE,
    height: NODE,
    borderRadius: NODE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeDone: { backgroundColor: '#FACC15', borderColor: '#FDE68A' },
  nodeActive: {
    backgroundColor: '#38BDF8',
    borderColor: '#FACC15',
    borderWidth: 3,
    transform: [{ scale: 1.14 }],
    shadowColor: '#38BDF8',
    shadowOpacity: 0.8,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  nodeLocked: { opacity: 0.55 },
  nodeText: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 12, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { color: '#94A3B8', fontSize: 11, fontWeight: '700' },
});

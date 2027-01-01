import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Coins, Star } from 'lucide-react-native';

export interface WinCelebrationProps {
  visible: boolean;
  /** Bu bölümden kazanılan altın (sayaç 0'dan bu değere sayar). */
  coins: number;
  pointBase: number;
  pointBonus: number;
  pointTotal: number;
  noUndoBonus: boolean;
  /** 2x reklam ödülü alındı mı? */
  doubled: boolean;
  /** "Reklam İzle 2x Altın" butonu gösterilsin mi? */
  showDouble: boolean;
  onDouble: () => void;
  onShare: () => void;
  onNext: () => void;
  onRequestClose: () => void;
  title: string;
  nextLabel: string;
  shareLabel: string;
  doubleLabel: string;
  noUndoLabel: string;
  pointsLabel: string;
  replayNote: string;
  panelColor: string;
  borderColor: string;
  /** Anında Tekrar: aynı tahtayı menüye dönmeden yeniden başlatır (opsiyonel). */
  onRetry?: () => void;
  retryLabel?: string;
  /** Bölüm boyunca ulaşılan en yüksek kombo çarpanı özeti (opsiyonel). */
  comboSummary?: string;
}

const COLORS = ['#FACC15', '#38BDF8', '#22C55E', '#F472B6', '#FB923C', '#A78BFA', '#FDE047'];
const CONFETTI_COUNT = 34;
const SPARKLE_COUNT = 16;
const CONFETTI_DURATION = 1900;
const BURST_DURATION = 950;
const BADGE_DELAY_MS = 120;
const BUTTON_DELAY_MS = 620;
const BUTTON_IN_MS = 420;
const COIN_DELAY_MS = 300;
const COIN_COUNT_MS = 800;
const POINT_DELAY_MS = 460;
const POINT_COUNT_MS = 800;

/** Deterministik pseudo-random (her açılışta aynı, kaotik görünmeyen parçacık düzeni). */
function rand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Bölüm sonu kazanma kutlaması: Modal + efektler + kart tek bileşende.
 * - Arka katman: iki parıltı halkası + dışa saçılan 16 parıltı (native driver).
 * - Ön katman (dokunuşları engellemez, pointerEvents="none"): 34 adet düşen konfeti.
 * - Rozet: gecikmeli yay (spring) scale-pop.
 * - Altın ve puan sayaçları: 0'dan hedefe artan animasyon.
 * - Butonlar: gecikmeli fade + yukarı kayma + scale girişi; hazır olana kadar dokunuşa kapalı.
 * Tüm animasyonlar visible=false olunca durdurulur; bir sonraki bölüme geçişte takılma olmaz.
 */
export default function WinCelebration(props: WinCelebrationProps) {
  const {
    visible,
    coins,
    pointBase,
    pointBonus,
    pointTotal,
    noUndoBonus,
    doubled,
    showDouble,
    onDouble,
    onShare,
    onNext,
    onRequestClose,
    title,
    nextLabel,
    shareLabel,
    doubleLabel,
    noUndoLabel,
    pointsLabel,
    replayNote,
    panelColor,
    borderColor,
    onRetry,
    retryLabel,
    comboSummary,
  } = props;
  const { width, height } = useWindowDimensions();

  const burst = useRef(new Animated.Value(0)).current;
  const confetti = useRef(new Animated.Value(0)).current;
  const badgePop = useRef(new Animated.Value(0)).current;
  const cardIn = useRef(new Animated.Value(0)).current;
  const buttonsIn = useRef(new Animated.Value(0)).current;
  const coinAnim = useRef(new Animated.Value(0)).current;
  const pointAnim = useRef(new Animated.Value(0)).current;

  const [displayCoins, setDisplayCoins] = useState(0);
  const [displayPoints, setDisplayPoints] = useState(0);
  const [buttonsReady, setButtonsReady] = useState(false);

  // ---- Giriş animasyonları (native driver) ----
  useEffect(() => {
    if (!visible) {
      setButtonsReady(false);
      return;
    }
    burst.setValue(0);
    confetti.setValue(0);
    badgePop.setValue(0);
    cardIn.setValue(0);
    buttonsIn.setValue(0);
    setButtonsReady(false);

    const parallel = Animated.parallel([
      Animated.timing(cardIn, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(burst, {
        toValue: 1,
        duration: BURST_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(confetti, {
        toValue: 1,
        duration: CONFETTI_DURATION,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(BADGE_DELAY_MS),
        Animated.spring(badgePop, {
          toValue: 1,
          friction: 4.2,
          tension: 140,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(BUTTON_DELAY_MS),
        Animated.timing(buttonsIn, {
          toValue: 1,
          duration: BUTTON_IN_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);
    parallel.start();
    // Butonlar gecikmeli gelse bile görünür olduktan kısa süre sonra dokunuşa açılır.
    const readyTimer = setTimeout(() => setButtonsReady(true), BUTTON_DELAY_MS + 80);
    return () => {
      clearTimeout(readyTimer);
      parallel.stop();
    };
  }, [visible, burst, confetti, badgePop, cardIn, buttonsIn]);

  // ---- Artan sayaçlar (native driver desteklemez: sayısal değer dinlenir) ----
  useEffect(() => {
    if (!visible) return;
    coinAnim.setValue(0);
    pointAnim.setValue(0);
    setDisplayCoins(0);
    setDisplayPoints(0);

    const coinId = coinAnim.addListener(({ value }) => setDisplayCoins(Math.round(value)));
    const pointId = pointAnim.addListener(({ value }) => setDisplayPoints(Math.round(value)));

    const coinSeq = Animated.sequence([
      Animated.delay(COIN_DELAY_MS),
      Animated.timing(coinAnim, {
        toValue: Math.max(0, coins),
        duration: COIN_COUNT_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);
    const pointSeq = Animated.sequence([
      Animated.delay(POINT_DELAY_MS),
      Animated.timing(pointAnim, {
        toValue: Math.max(0, pointTotal),
        duration: POINT_COUNT_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);
    coinSeq.start();
    pointSeq.start();

    return () => {
      coinSeq.stop();
      pointSeq.stop();
      coinAnim.removeListener(coinId);
      pointAnim.removeListener(pointId);
    };
  }, [visible, coins, pointTotal, coinAnim, pointAnim]);

  if (!visible) return null;

  const cx = width / 2;
  const cy = height / 2;

  // Kart girişi
  const cardScale = cardIn.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const cardTranslateY = cardIn.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });

  // Rozet scale-pop
  const badgeScale = badgePop.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] });
  const badgeOpacity = badgePop.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 1, 1],
    extrapolate: 'clamp',
  });

  // Buton gecikmeli giriş
  const buttonsOpacity = buttonsIn.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const buttonsTranslateY = buttonsIn.interpolate({ inputRange: [0, 1], outputRange: [22, 0] });
  const buttonsScale = buttonsIn.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  // Halka 1
  const ring1Scale = burst.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.65] });
  const ring1Opacity = burst.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0.75, 0.4, 0],
  });
  // Halka 2 (gecikmeli ikinci dalga)
  const ring2Scale = burst.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.25, 0.85, 2.05] });
  const ring2Opacity = burst.interpolate({
    inputRange: [0, 0.22, 0.55, 1],
    outputRange: [0, 0.55, 0.3, 0],
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        {/* ---- Arka efekt katmanı: halkalar + radyal parıltılar (dokunuşa kapalı) ---- */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.fxLayer]}>
          <Animated.View
            style={[
              styles.ring,
              {
                left: cx - 90,
                top: cy - 130 - 90,
                borderColor: '#FACC15',
                opacity: ring1Opacity,
                transform: [{ scale: ring1Scale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.ring,
              {
                left: cx - 90,
                top: cy - 130 - 90,
                borderColor: '#FDE68A',
                opacity: ring2Opacity,
                transform: [{ scale: ring2Scale }],
              },
            ]}
          />
          {Array.from({ length: SPARKLE_COUNT }).map((_, i) => {
            const angle = (Math.PI * 2 * i) / SPARKLE_COUNT + rand(i + 3) * 0.35;
            const dist = 105 + rand(i + 17) * 95;
            const tx = burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * dist] });
            const ty = burst.interpolate({
              inputRange: [0, 1],
              outputRange: [0, Math.sin(angle) * dist + 46], // hafif yerçekimi
            });
            const opacity = burst.interpolate({
              inputRange: [0, 0.12, 0.65, 1],
              outputRange: [0, 1, 0.9, 0],
            });
            const scale = burst.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.3, 1.2, 0.45] });
            const size = 8 + (i % 4) * 3;
            const isDiamond = i % 2 === 0;
            return (
              <Animated.View
                key={`spark-${i}`}
                style={[
                  styles.sparkle,
                  {
                    width: size,
                    height: size,
                    borderRadius: isDiamond ? 2 : size / 2,
                    left: cx - size / 2,
                    top: cy - 130 - size / 2,
                    backgroundColor: COLORS[i % COLORS.length],
                    opacity,
                    transform: [
                      { translateX: tx },
                      { translateY: ty },
                      { rotate: isDiamond ? '45deg' : '0deg' },
                      { scale },
                    ],
                  },
                ]}
              />
            );
          })}
        </View>

        {/* ---- Kart ---- */}
        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: panelColor,
              borderColor,
              opacity: cardIn,
              transform: [{ translateY: cardTranslateY }, { scale: cardScale }],
            },
          ]}
        >
          {/* Rozet: yıldız scale-pop */}
          <Animated.View style={[styles.badge, { opacity: badgeOpacity, transform: [{ scale: badgeScale }] }]}>
            <View style={styles.badgeRing} />
            <Star size={42} color="#0B1020" fill="#0B1020" strokeWidth={1.5} />
          </Animated.View>

          <Text style={styles.title}>{title}</Text>

          {/* Kazanılan altın: artan sayaç */}
          <View style={styles.coinRow}>
            <Coins size={24} color="#FACC15" />
            <Text style={styles.coinValue}>+{displayCoins}</Text>
            {doubled && (
              <View style={styles.x2Chip}>
                <Text style={styles.x2Text}>x2</Text>
              </View>
            )}
          </View>

          {noUndoBonus && (
            <Text style={styles.bonusTag}>+ {noUndoLabel} 3</Text>
          )}

          <View style={styles.pointBox}>
            {pointBase > 0 && (
              <Text style={styles.pointLine}>
                {pointsLabel}: +{pointBase}
              </Text>
            )}
            {pointBonus > 0 && (
              <Text style={[styles.pointLine, { color: '#22C55E' }]}>
                {noUndoLabel}: +{pointBonus}
              </Text>
            )}
            {pointTotal > 0 && displayPoints > 0 && (
              <Text style={styles.pointTotal}>
                +{displayPoints} {pointsLabel}
              </Text>
            )}
            {pointTotal === 0 && <Text style={styles.pointNote}>{replayNote}</Text>}
            {comboSummary ? (
              <Text style={[styles.pointLine, { color: '#FACC15' }]}>{comboSummary}</Text>
            ) : null}
          </View>

          {/* Gecikmeli buton girişi: görünene kadar dokunuşa kapalı */}
          <Animated.View
            pointerEvents={buttonsReady ? 'auto' : 'none'}
            style={[
              styles.buttonWrap,
              {
                opacity: buttonsOpacity,
                transform: [{ translateY: buttonsTranslateY }, { scale: buttonsScale }],
              },
            ]}
          >
            {showDouble && (
              <Pressable
                disabled={doubled}
                accessibilityRole="button"
                accessibilityState={{ disabled: doubled }}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  { borderColor: '#FACC15' },
                  doubled && { opacity: 0.4 },
                  pressed && !doubled && { opacity: 0.75 },
                ]}
                onPress={onDouble}
              >
                <Text style={[styles.secondaryBtnText, { color: '#FACC15' }]}>{doubleLabel}</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryBtn,
                { borderColor: '#38BDF8' },
                pressed && { opacity: 0.75 },
              ]}
              onPress={onShare}
            >
              <Text style={[styles.secondaryBtnText, { color: '#38BDF8' }]}>{shareLabel}</Text>
            </Pressable>
            {onRetry && retryLabel ? (
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  { borderColor: '#FACC15' },
                  pressed && { opacity: 0.75 },
                ]}
                onPress={onRetry}
              >
                <Text style={[styles.secondaryBtnText, { color: '#FACC15' }]}>{retryLabel}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
              onPress={onNext}
            >
              <Text style={styles.primaryBtnText}>{nextLabel}</Text>
            </Pressable>
          </Animated.View>
        </Animated.View>

        {/* ---- Ön efekt katmanı: düşen konfetiler (dokunuşa kapalı, kartın önünde) ---- */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.confettiLayer]}>
          {Array.from({ length: CONFETTI_COUNT }).map((_, i) => {
            const x0 = rand(i + 1) * width;
            const drift = (rand(i + 31) - 0.5) * 150;
            const startY = -30 - rand(i + 7) * 90;
            const fall = height * 0.62 + rand(i + 13) * height * 0.32;
            const delay = rand(i + 21) * 0.22;
            const rotation = 360 + rand(i + 41) * 720;
            const w = 6 + rand(i + 51) * 5;
            const h = 11 + rand(i + 61) * 8;
            const tx = confetti.interpolate({
              inputRange: [delay, 1],
              outputRange: [x0, x0 + drift],
              extrapolate: 'clamp',
            });
            const ty = confetti.interpolate({
              inputRange: [delay, 1],
              outputRange: [startY, startY + fall],
              easing: Easing.in(Easing.quad), // yerçekimi: düşüş hızlanarak artar
              extrapolate: 'clamp',
            });
            const rotate = confetti.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', `${Math.round(rotation)}deg`],
            });
            const flutter = confetti.interpolate({
              inputRange: [0, 0.25, 0.5, 0.75, 1],
              outputRange: [1, 0.35, 1, 0.3, 1],
            });
            const opacity = confetti.interpolate({
              inputRange: [0, Math.max(delay, 0.001), 0.74, 1],
              outputRange: [0, 1, 1, 0],
              extrapolate: 'clamp',
            });
            return (
              <Animated.View
                key={`conf-${i}`}
                style={[
                  styles.confetti,
                  {
                    width: w,
                    height: h,
                    backgroundColor: COLORS[i % COLORS.length],
                    opacity,
                    transform: [{ translateX: tx }, { translateY: ty }, { rotate }, { scaleX: flutter }],
                  },
                ]}
              />
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  fxLayer: { zIndex: 0, elevation: 0 },
  confettiLayer: { zIndex: 3, elevation: 3 },
  ring: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 4,
  },
  sparkle: {
    position: 'absolute',
  },
  confetti: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: 2,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderWidth: 1,
    borderRadius: 22,
    padding: 22,
    paddingTop: 18,
    gap: 10,
    alignItems: 'center',
    zIndex: 1,
    elevation: 1,
  },
  badge: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#FACC15',
    borderWidth: 4,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
    shadowColor: '#FACC15',
    shadowOpacity: 0.65,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
  },
  badgeRing: {
    position: 'absolute',
    top: -10,
    left: -10,
    right: -10,
    bottom: -10,
    borderRadius: 52,
    borderWidth: 2,
    borderColor: 'rgba(250,204,21,0.35)',
  },
  title: { color: '#F8FAFC', fontSize: 23, fontWeight: '800', textAlign: 'center' },
  coinRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  coinValue: { color: '#FACC15', fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
  x2Chip: {
    backgroundColor: '#22C55E',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 2,
  },
  x2Text: { color: '#052E16', fontSize: 12, fontWeight: '800' },
  bonusTag: { color: '#22C55E', fontSize: 12, fontWeight: '700' },
  pointBox: { alignItems: 'center', gap: 2, marginVertical: 2 },
  pointLine: { color: '#94A3B8', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pointTotal: {
    color: '#FACC15',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  pointNote: { color: '#94A3B8', fontSize: 11, fontWeight: '600' },
  buttonWrap: { width: '100%', alignItems: 'center', gap: 10, marginTop: 4 },
  primaryBtn: {
    backgroundColor: '#FACC15',
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#0B1020', fontWeight: '800', fontSize: 14 },
  secondaryBtn: {
    width: '100%',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    backgroundColor: 'rgba(250,204,21,0.08)',
  },
  secondaryBtnText: { fontWeight: '700', fontSize: 13 },
});

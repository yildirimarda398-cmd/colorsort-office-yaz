import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  clampAtmosphereCount,
  getThemeAtmosphere,
  type ThemeAtmosphereDef,
} from '../game/themes';

/**
 * Canlı Tema Atmosferi — Gece / Mermer / Bakır / Obsidyen.
 * - night (Gece): yavaş süzülen, hafif rüzgâr salınımlı kar taneleri + soğuk ay ışığı kenar gradyanı.
 * - marble (Mermer): ağır kayan altın/gümüş toz partikülleri + üst ışık kırılması + damar derinliği.
 * - copper (Bakır): yukarı süzülen sıcak bakır kıvılcımları + ısı/parlama dalgası.
 * - obsidian (Obsidyen): yavaş yükselen köz/kül noktaları + cam kenarı mor/altın ışıltısı.
 *
 * Süreklilik & performans:
 * - pointerEvents="none": tüp dokunuşlarını asla engellemez.
 * - Modal/sheet açılması bileşeni durdurmaz (AppState değişmez); arka planda akmaya devam eder.
 * - Yalnızca AppState background/inactive veya Reduce Motion açıkken duraklar.
 * - Partikül havuzu 14–20; her partikül tek Animated.Value + native driver + sabit süre.
 */

const PULSE_DURATION_MS = 4200;

function rand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

interface ParticleSpec {
  key: string;
  leftPct: number;
  size: number;
  color: string;
  duration: number;
  delay: number;
  opacity: number;
  drift: number;
}

interface ParticleProps {
  spec: ParticleSpec;
  def: ThemeAtmosphereDef;
  width: number;
  height: number;
  paused: boolean;
}

const Particle = React.memo(function Particle({ spec, def, width, height, paused }: ParticleProps) {
  // Tek progress değeri: düşey süzülme + yatay rüzgâr salınımı + belirme/sönme aynı eğriden türetilir.
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (paused || width <= 0 || height <= 0) return;
    progress.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(spec.delay),
        Animated.timing(progress, {
          toValue: 1,
          duration: spec.duration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [paused, width, height, spec.delay, spec.duration, progress]);

  const edge = spec.size * 2 + 8;
  const startY = def.direction === 'down' ? -edge : height + edge;
  const endY = def.direction === 'down' ? height + edge : -edge;
  const amp = def.driftPx * spec.drift;

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [startY, endY] });
  // Hafif rüzgâr salınımı: 0 → +amp → 0 → -amp → 0 (sinüs benzeri).
  const translateX = progress.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, amp, 0, -amp, 0],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.08, 0.85, 1],
    outputRange: [0, spec.opacity, spec.opacity, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [def.kind === 'dust' ? 0.85 : 0.7, 1.1, 0.75],
  });

  const isSpark = def.kind === 'spark';
  const w = isSpark ? Math.max(1.2, spec.size * 0.55) : spec.size;
  const h = isSpark ? spec.size * 1.8 : spec.size;

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: `${spec.leftPct}%`,
        width: w,
        height: h,
        borderRadius: Math.min(w, h) / 2,
        backgroundColor: spec.color,
        opacity,
        transform: [{ translateY }, { translateX }, { scale }],
      }}
    />
  );
});

export interface ThemeAtmosphereProps {
  themeId: string;
  style?: StyleProp<ViewStyle>;
}

export default function ThemeAtmosphere({ themeId, style }: ThemeAtmosphereProps) {
  const def = useMemo(() => getThemeAtmosphere(themeId), [themeId]);
  const [layout, setLayout] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  // Yalnızca uygulama arka plana gidince (background/inactive) veya Reduce Motion açıkken duraklar.
  const [appPaused, setAppPaused] = useState<boolean>(() => {
    const s = AppState.currentState;
    return s === 'background' || s === 'inactive';
  });
  const [reduceMotion, setReduceMotion] = useState<boolean>(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppPaused(state === 'background' || state === 'inactive');
    });
    let mounted = true;
    let rmSub: { remove?: () => void } | null = null;
    try {
      void AccessibilityInfo.isReduceMotionEnabled()
        .then((enabled) => {
          if (mounted) setReduceMotion(enabled === true);
        })
        .catch(() => {
          // desteklenmiyorsa hareket açık kabul edilir
        });
      rmSub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled: boolean) => {
        setReduceMotion(enabled === true);
      }) as unknown as { remove?: () => void };
    } catch {
      // AccessibilityInfo yoksa: duraklatma yalnızca AppState'e bağlı kalır
    }
    return () => {
      mounted = false;
      sub.remove();
      if (rmSub && typeof rmSub.remove === 'function') rmSub.remove();
    };
  }, []);

  const paused = appPaused || reduceMotion;

  // Isı dalgası / üst ışık kırılması / cam kenarı ışıltısı için tek nabız değeri.
  const pulse = useRef(new Animated.Value(0)).current;
  const usesPulse = def.kind !== 'snow';
  useEffect(() => {
    if (paused || !usesPulse) return;
    pulse.setValue(0);
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: PULSE_DURATION_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: PULSE_DURATION_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => {
      anim.stop();
    };
  }, [paused, usesPulse, pulse]);

  const particles = useMemo<ParticleSpec[]>(() => {
    const count = clampAtmosphereCount(def.count);
    return Array.from({ length: count }, (_, i) => {
      const r1 = rand(i * 3 + 1);
      const r2 = rand(i * 7 + 2);
      const r3 = rand(i * 11 + 3);
      const r4 = rand(i * 13 + 5);
      const r5 = rand(i * 17 + 7);
      const size = def.sizePx[0] + r1 * (def.sizePx[1] - def.sizePx[0]);
      const duration = Math.round(def.speedMs[0] + r2 * (def.speedMs[1] - def.speedMs[0]));
      return {
        key: `${def.kind}-${i}`,
        leftPct: Math.round(r3 * 100),
        size: Math.round(size * 10) / 10,
        color: def.colors[i % def.colors.length],
        duration,
        delay: Math.round(r4 * duration * 0.8),
        opacity: def.kind === 'dust' ? 0.45 + r5 * 0.35 : 0.6 + r5 * 0.35,
        drift: r5 * 2 - 1,
      };
    });
  }, [def]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const width = Math.max(0, Math.round(e.nativeEvent.layout.width));
    const height = Math.max(0, Math.round(e.nativeEvent.layout.height));
    setLayout((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  };

  const topLightOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1], extrapolate: 'clamp' });
  const waveOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.95], extrapolate: 'clamp' });
  const waveTranslateY = pulse.interpolate({ inputRange: [0, 1], outputRange: [4, -8], extrapolate: 'clamp' });
  const shimmerOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1], extrapolate: 'clamp' });

  return (
    <View
      pointerEvents="none"
      style={[styles.root, style]}
      onLayout={handleLayout}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Ortak kenar ışık gradyanı (temaya özel renkler) */}
      <View pointerEvents="none" style={[styles.topGlow, { backgroundColor: def.edgeGlow.top }]} />
      <View pointerEvents="none" style={[styles.bottomGlow, { backgroundColor: def.edgeGlow.bottom }]} />
      <View pointerEvents="none" style={[styles.leftGlow, { backgroundColor: def.edgeGlow.left }]} />
      <View pointerEvents="none" style={[styles.rightGlow, { backgroundColor: def.edgeGlow.right }]} />

      {/* Gece: soğuk ay ışığı halesi */}
      {def.kind === 'snow' ? (
        <View pointerEvents="none" style={[styles.moonGlow, { backgroundColor: def.glowColor }]} />
      ) : null}

      {/* Mermer: yumuşak üst ışık kırılması + damar derinliği */}
      {def.kind === 'dust' ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[styles.topRefraction, { backgroundColor: def.glowColor, opacity: topLightOpacity }]}
          />
          {(def.veinColors ?? []).map((color, i) => (
            <View
              key={`vein-${i}`}
              pointerEvents="none"
              style={[
                styles.vein,
                {
                  backgroundColor: color,
                  top: `${10 + i * 21}%`,
                  height: i % 2 === 0 ? 2 : 1.2,
                  transform: [{ rotate: `${[-18, 12, -8, 15][i % 4]}deg` }],
                },
              ]}
            />
          ))}
        </>
      ) : null}

      {/* Bakır: ısı/parlama dalgası */}
      {def.kind === 'spark' ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.heatWave,
            { backgroundColor: def.glowColor, opacity: waveOpacity, transform: [{ translateY: waveTranslateY }] },
          ]}
        />
      ) : null}

      {/* Obsidyen: cam kenarı mor/altın ışıltısı */}
      {def.kind === 'ember' ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[styles.leftShimmer, { backgroundColor: def.edgeGlow.left, opacity: shimmerOpacity }]}
          />
          <Animated.View
            pointerEvents="none"
            style={[styles.rightShimmer, { backgroundColor: def.edgeGlow.right, opacity: shimmerOpacity }]}
          />
          <Animated.View
            pointerEvents="none"
            style={[styles.topShimmer, { backgroundColor: def.edgeGlow.top, opacity: shimmerOpacity }]}
          />
        </>
      ) : null}

      {/* Hafif partikül havuzu (14–20) */}
      {layout.width > 0 && layout.height > 0
        ? particles.map((p) => (
            <Particle
              key={p.key}
              spec={p}
              def={def}
              width={layout.width}
              height={layout.height}
              paused={paused}
            />
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  topGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: '30%' },
  bottomGlow: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '28%' },
  leftGlow: { position: 'absolute', top: 0, bottom: 0, left: 0, width: '12%' },
  rightGlow: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '12%' },
  moonGlow: {
    position: 'absolute',
    top: -70,
    alignSelf: 'center',
    width: 240,
    height: 150,
    borderRadius: 120,
  },
  topRefraction: { position: 'absolute', top: 0, left: 0, right: 0, height: '24%' },
  vein: { position: 'absolute', left: '-20%', width: '140%' },
  heatWave: {
    position: 'absolute',
    left: '-10%',
    right: '-10%',
    bottom: -30,
    height: '30%',
    borderRadius: 200,
  },
  leftShimmer: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 6 },
  rightShimmer: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 6 },
  topShimmer: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
});

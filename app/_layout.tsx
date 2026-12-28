import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import { GameProvider } from '../game/GameContext';
import { initAudio } from '../game/soundService';
import { initNotifications } from '../game/notifications';

// Native açılış ekranı, JS intro ekranı hazır olana kadar açık kalsın.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Açılış başlığı ~2.6 sn görünür kalır, ardından ~0.6 sn yumuşak fade/scale geçişiyle
// oyun ekranı açılır (sert kesme yok; oyun sahnesi aynı anda hafif büyüyerek belirir).
const SPLASH_HOLD_MS = 2600;
const SPLASH_FADE_MS = 600;

function Inner() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

function IntroSplash({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(0.94)).current;

  useEffect(() => {
    // Native splash kapandıktan sonra aynı görünümle devam et.
    SplashScreen.hideAsync().catch(() => {});
    Animated.spring(scale, {
      toValue: 1,
      friction: 7,
      tension: 60,
      useNativeDriver: true,
    }).start();

    // Geri çağrılar yalnızca bir kez çalışsın; animasyon kesilse bile splash takılı kalmasın.
    let cancelled = false;
    let revealed = false;
    let called = false;
    const safeReveal = () => {
      if (cancelled || revealed) return;
      revealed = true;
      onReveal();
    };
    const safeDone = () => {
      if (cancelled || called) return;
      called = true;
      onDone();
    };

    let fade: Animated.CompositeAnimation | null = null;
    const showTimer = setTimeout(() => {
      // Geçiş başlarken oyun ekranı arkada monte edilir (fade/scale ile belirir).
      safeReveal();
      fade = Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: SPLASH_FADE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1.05,
          duration: SPLASH_FADE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      // finished kontrolü yok: animasyon iptal edilse de onDone çağrılır.
      fade.start(() => safeDone());
    }, SPLASH_HOLD_MS);
    // Güvenlik ağı: animasyon callback'i hiç gelmezse splash'i yine de kapat.
    const fallbackTimer = setTimeout(() => {
      safeReveal();
      safeDone();
    }, SPLASH_HOLD_MS + SPLASH_FADE_MS + 300);

    return () => {
      cancelled = true;
      clearTimeout(showTimer);
      clearTimeout(fallbackTimer);
      fade?.stop();
    };
  }, [opacity, scale, onReveal, onDone]);

  return (
    <Animated.View pointerEvents="auto" style={[styles.splash, { opacity }]}>
      <Animated.View style={[styles.splashContent, { transform: [{ scale }] }]}>
        <Text style={styles.logo} accessibilityRole="header">
          Renk Sıralama
        </Text>
        <Text style={styles.sub}>Color Sort Pro</Text>
        <View style={styles.accent} />
      </Animated.View>
    </Animated.View>
  );
}

export default function RootLayout() {
  useFrameworkReady();
  const [splashDone, setSplashDone] = useState(false);
  const [revealGame, setRevealGame] = useState(false);
  const gameIn = useRef(new Animated.Value(0)).current;

  const handleSplashReveal = useCallback(() => {
    setRevealGame(true);
    gameIn.setValue(0);
    Animated.timing(gameIn, {
      toValue: 1,
      duration: SPLASH_FADE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [gameIn]);
  const handleSplashDone = useCallback(() => setSplashDone(true), []);

  // Uygulama açılışında ses oturumunu kur: iOS sessiz anahtarındayken de sesler duyulsun
  // (playsInSilentMode: true) ve efekt oynatıcıları önceden hazırlansın.
  useEffect(() => {
    void initAudio();
    // Yerel günlük hatırlatma bildirimleri: ön plan davranışı + Android kanalı.
    initNotifications();
  }, []);

  const gameScale = gameIn.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] });

  return (
    <GameProvider>
      <View style={styles.root}>
        {revealGame ? (
          <Animated.View
            style={[styles.gameWrap, { opacity: gameIn, transform: [{ scale: gameScale }] }]}
          >
            <Inner />
          </Animated.View>
        ) : null}
        <StatusBar style="light" />
        {!splashDone && <IntroSplash onReveal={handleSplashReveal} onDone={handleSplashDone} />}
      </View>
    </GameProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', height: '100%', backgroundColor: '#0B0F19' },
  gameWrap: { flex: 1 },
  splash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    flex: 1,
    backgroundColor: '#0B0F19',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    elevation: 1,
  },
  splashContent: { alignItems: 'center', paddingHorizontal: 24 },
  logo: {
    color: '#FDE047',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 0.4,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  sub: {
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1.4,
    textAlign: 'center',
    marginTop: 10,
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  accent: {
    marginTop: 16,
    width: 56,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FACC15',
  },
});

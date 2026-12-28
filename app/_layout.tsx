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

const SPLASH_HOLD_MS = 1400;
const SPLASH_FADE_MS = 600; // toplam ~2000ms yumuşak geçiş

function Inner() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

function IntroSplash({ onDone }: { onDone: () => void }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(0.94)).current;

  useEffect(() => {
    // Native splash kapandıktan sonra aynı görünümle devam et; toplam ~2000ms
    // (1400ms bekleme + 600ms yumuşak fade-out + hafif büyüme).
    SplashScreen.hideAsync().catch(() => {});
    Animated.spring(scale, {
      toValue: 1,
      friction: 7,
      tension: 60,
      useNativeDriver: true,
    }).start();

    // onDone yalnızca bir kez çağrılsın; animasyon kesilse bile splash takılı kalmasın.
    let cancelled = false;
    let called = false;
    const safeDone = () => {
      if (cancelled || called) return;
      called = true;
      onDone();
    };

    let fade: Animated.CompositeAnimation | null = null;
    const showTimer = setTimeout(() => {
      fade = Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: SPLASH_FADE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1.06,
          duration: SPLASH_FADE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      // finished kontrolü yok: animasyon iptal edilse de onDone çağrılır.
      fade.start(() => safeDone());
    }, SPLASH_HOLD_MS);
    // Güvenlik ağı: animasyon callback'i hiç gelmezse splash'i yine de kapat.
    const fallbackTimer = setTimeout(safeDone, SPLASH_HOLD_MS + SPLASH_FADE_MS + 300);

    return () => {
      cancelled = true;
      clearTimeout(showTimer);
      clearTimeout(fallbackTimer);
      fade?.stop();
    };
  }, [opacity, scale, onDone]);

  return (
    <Animated.View pointerEvents="auto" style={[styles.splash, { opacity }]}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <Text style={styles.logo}>Renk Sıralama</Text>
        <Text style={styles.sub}>Color Sort Pro</Text>
      </Animated.View>
    </Animated.View>
  );
}

export default function RootLayout() {
  useFrameworkReady();
  const [splashDone, setSplashDone] = useState(false);
  const handleSplashDone = useCallback(() => setSplashDone(true), []);

  // Uygulama açılışında ses oturumunu kur: iOS sessiz anahtarındayken de sesler duyulsun
  // (playsInSilentMode: true) ve efekt oynatıcıları önceden hazırlansın.
  useEffect(() => {
    void initAudio();
    // Yerel günlük hatırlatma bildirimleri: ön plan davranışı + Android kanalı.
    initNotifications();
  }, []);

  return (
    <GameProvider>
      <View style={styles.root}>
        {splashDone ? <Inner /> : null}
        <StatusBar style="light" />
        {!splashDone && <IntroSplash onDone={handleSplashDone} />}
      </View>
    </GameProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', height: '100%', backgroundColor: '#0B0F19' },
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
  logo: { color: '#FACC15', fontSize: 28, fontWeight: '800', textAlign: 'center' },
  sub: { color: '#94A3B8', fontSize: 13, fontWeight: '600', textAlign: 'center', marginTop: 6 },
});


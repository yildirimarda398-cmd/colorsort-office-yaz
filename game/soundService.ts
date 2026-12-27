// Merkezi ses servisi (expo-audio).
// - Uygulama açılışında initAudio() çağrılır: iOS sessiz (silent) anahtarındayken de
//   çalması için audio mode açıkça ayarlanır (playsInSilentMode: true).
// - Sesler `require()` ile statik asset olarak bağlıdır; Metro hepsini bundle'a dahil eder.
// - Hiçbir hata sessizce yutulmaz: console.warn ile loglanır ve son hata
//   getSoundDiagnostics() üzerinden Ayarlar ekranında / debug için okunabilir kalır.

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

export type SoundName = 'tap' | 'pour' | 'move' | 'win' | 'invalid' | 'undo' | 'lose';

// Statik require: asset'ler bundle'a dahil edilir. Dosya silinirse Metro derleme
// aşamasında hata verir; böylece eksik asset production'a sessizce sızmaz.
// Dosyalar scripts/generate-sounds.js ile üretilir (16-bit mono WAV, 44.1 kHz,
// tepe seviyesi -4.5..-9.5 dBFS'a normalize, sıfır clipping, kenar fade'li).
export const SOUND_ASSETS: Record<SoundName, number> = {
  tap: require('../assets/sounds/tap.wav'),
  pour: require('../assets/sounds/pour.wav'),
  move: require('../assets/sounds/move.wav'),
  win: require('../assets/sounds/win.wav'),
  invalid: require('../assets/sounds/invalid.wav'),
  undo: require('../assets/sounds/undo.wav'),
  lose: require('../assets/sounds/lose.wav'),
};

// Efekt başına playback gain'i (0..1). Dosyalar farklı tepe/RMS seviyelerinde normalize
// edildiği için burada duyulan yükseklik dengelenir (etkin RMS ≈ -21..-25 dBFS):
//   tap(-19.6 rms) ×0.75  pour(-19.2) ×0.55  win(-18.6) ×0.70
//   invalid(-19.6) ×0.50  undo(-15.4) ×0.55  lose(-17.9) ×0.55  move(-23.1) ×0.85
// Geçerli hamlede yalnızca 'pour' çalar (kısa, tek ses). Sık çaldığı için gain 0.55:
// etkin RMS ≈ -24.4 dBFS, etkin tepe ≈ -13.7 dBFS → hızlı hamlelerde ve kulaklıkta yormaz.
// 'move' şu an oyunda tetiklenmiyor; ileride kullanılmak üzere dengeli gain'i korunuyor.
const SOUND_VOLUME: Record<SoundName, number> = {
  tap: 0.75,
  pour: 0.55,
  move: 0.85,
  win: 0.7,
  invalid: 0.5,
  undo: 0.55,
  lose: 0.55,
};

// Eşzamanlı oynatıcı sayısı: hızlı ardışık dokunuşlarda (ör. art arda tüp seçimi)
// ses kesilmesin diye küçük havuz kullanılır.
const POOL_SIZE: Record<SoundName, number> = {
  tap: 3,
  pour: 3,
  move: 2,
  win: 1,
  invalid: 2,
  undo: 2,
  lose: 1,
};

const ALL_SOUNDS = Object.keys(SOUND_ASSETS) as SoundName[];

interface SoundPool {
  players: AudioPlayer[];
  nextIndex: number;
}

const pools: Partial<Record<SoundName, SoundPool>> = {};
let enabled = true;
let audioModeConfigured = false;
let initPromise: Promise<void> | null = null;
let lastError: string | null = null;
const errorLog: string[] = [];

function recordError(scope: string, err: unknown): void {
  const detail = err instanceof Error ? err.message : String(err);
  const message = `[soundService] ${scope}: ${detail}`;
  lastError = message;
  errorLog.push(message);
  if (errorLog.length > 20) errorLog.shift();
  // Geliştirme, TestFlight cihaz logu (Console.app) ve crash raporlarında görünür kalır.
  console.warn(message, err);
}

/** Uygulama açılışında bir kez çağrılır. Tekrar çağrılar güvenlidir. */
export function initAudio(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      // iOS'ta sessize alma anahtarı kapalıyken bile seslerin duyulması için
      // playsInSilentMode: true (expo-audio karşılığı; expo-av'daki playsInSilentModeIOS).
      // Arka planda ses oturumu açık kalmaz (shouldPlayInBackground: false) ve
      // diğer uygulamaların sesi kısılır (duckOthers; Android'de shouldDuckAndroid karşılığı).
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
        interruptionMode: 'duckOthers',
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
      });
      audioModeConfigured = true;
    } catch (err) {
      recordError('setAudioModeAsync', err);
      // Bir sonraki playSound çağrısında yeniden denenebilsin.
      initPromise = null;
      return;
    }
    // Tüm efekt oynatıcılarını önceden hazırla: ilk dokunuşta gecikme olmasın.
    for (const name of ALL_SOUNDS) {
      ensurePool(name);
    }
  })();
  return initPromise;
}

function ensurePool(name: SoundName): SoundPool | null {
  const existing = pools[name];
  if (existing) return existing;
  try {
    const players: AudioPlayer[] = [];
    const count = POOL_SIZE[name] ?? 1;
    for (let i = 0; i < count; i++) {
      const player = createAudioPlayer(SOUND_ASSETS[name]);
      player.volume = SOUND_VOLUME[name] ?? 1;
      player.loop = false;
      players.push(player);
    }
    const pool: SoundPool = { players, nextIndex: 0 };
    pools[name] = pool;
    return pool;
  } catch (err) {
    recordError(`createAudioPlayer(${name})`, err);
    return null;
  }
}

export function setSoundEnabled(value: boolean): void {
  enabled = value !== false;
}

export function isSoundEnabled(): boolean {
  return enabled;
}

/**
 * Kısa ses efektini çalar. Ateşle-unut güvenlidir: hata fırlatmaz, loglar.
 */
export async function playSound(name: SoundName): Promise<void> {
  if (!enabled) return;
  try {
    if (!audioModeConfigured) {
      await initAudio();
    }
    const pool = ensurePool(name);
    if (!pool || pool.players.length === 0) return;
    const player = pool.players[pool.nextIndex % pool.players.length];
    pool.nextIndex = (pool.nextIndex + 1) % pool.players.length;
    try {
      // Baştan başlat; ilk çalmada da güvenle 0'a sarar.
      await player.seekTo(0);
      player.play();
    } catch (err) {
      recordError(`play(${name})`, err);
    }
  } catch (err) {
    recordError(`playSound(${name})`, err);
  }
}

export interface SoundDiagnostics {
  enabled: boolean;
  audioModeConfigured: boolean;
  preparedSounds: SoundName[];
  lastError: string | null;
  recentErrors: string[];
}

/** Ayarlar ekranı / debug için ses motoru durumu. */
export function getSoundDiagnostics(): SoundDiagnostics {
  return {
    enabled,
    audioModeConfigured,
    preparedSounds: ALL_SOUNDS.filter((n) => (pools[n]?.players.length ?? 0) > 0),
    lastError,
    recentErrors: [...errorLog],
  };
}

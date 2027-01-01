export type AtmosphereKind = 'snow' | 'dust' | 'spark' | 'ember';

/**
 * Tema canlı atmosfer katmanı tanımı (components/ThemeAtmosphere.tsx okur).
 * Partikül sayıları hafif havuz için 14–20 aralığındadır; tüm animasyonlar
 * native driver ile sabit adımda çalışır.
 */
export interface ThemeAtmosphereDef {
  kind: AtmosphereKind;
  /** Partikül havuzu boyutu (14–20). */
  count: number;
  /** Partikül renkleri (RGBA). */
  colors: string[];
  /** Kenar ışık gradyanı (üst/alt/sol/sağ yarı saydam katmanlar). */
  edgeGlow: { top: string; bottom: string; left: string; right: string };
  /** Isı/parlama dalgası, üst ışık kırılması veya cam ışıltısı için vurgu rengi. */
  glowColor: string;
  accentColor: string;
  /** Mermer damar derinliği (döndürülmüş ince yarı saydam katmanlar). */
  veinColors?: string[];
  /** Partikül döngü süresi aralığı (ms) — yavaş/hafif hareket. */
  speedMs: [number, number];
  /** Partikül boyutu aralığı (px). */
  sizePx: [number, number];
  /** Yatay rüzgâr/süzülme salınımı genliği (px). */
  driftPx: number;
  direction: 'down' | 'up';
}

export interface ThemeDef {
  id: string;
  nameKey: string;
  price: number;
  bg: string;
  panel: string;
  border: string;
  glass: string;
  glassEdge: string;
  frame: string;
  /** Canlı grafik/efekt katmanı tanımı. */
  atmosphere: ThemeAtmosphereDef;
}

export const THEMES: ThemeDef[] = [
  {
    id: 'night',
    nameKey: 'themeNight',
    price: 0,
    bg: '#0B1020', // Daha derin ve modern gece mavisi-siyah arka plan
    panel: '#131A30',
    border: '#253052',
    glass: 'rgba(255,255,255,0.08)',
    glassEdge: 'rgba(255,255,255,0.28)',
    frame: '#334155',
    atmosphere: {
      kind: 'snow',
      count: 18,
      colors: [
        'rgba(226,232,255,0.85)',
        'rgba(191,219,254,0.75)',
        'rgba(255,255,255,0.65)',
        'rgba(147,197,253,0.6)',
      ],
      edgeGlow: {
        top: 'rgba(96,165,250,0.16)',
        bottom: 'rgba(30,58,138,0.20)',
        left: 'rgba(147,197,253,0.10)',
        right: 'rgba(147,197,253,0.10)',
      },
      glowColor: 'rgba(147,197,253,0.20)',
      accentColor: '#BFDBFE',
      speedMs: [9000, 16000],
      sizePx: [2.5, 5.5],
      driftPx: 26,
      direction: 'down',
    },
  },
  {
    id: 'marble',
    nameKey: 'themeMarble',
    price: 450,
    bg: '#161922',
    panel: '#1F2430',
    border: '#353C4E',
    glass: 'rgba(241,245,249,0.12)',
    glassEdge: 'rgba(241,245,249,0.34)',
    frame: '#475569',
    atmosphere: {
      kind: 'dust',
      count: 16,
      colors: [
        'rgba(250,204,21,0.55)',
        'rgba(226,232,240,0.55)',
        'rgba(203,213,225,0.45)',
        'rgba(253,230,138,0.5)',
      ],
      edgeGlow: {
        top: 'rgba(241,245,249,0.20)',
        bottom: 'rgba(148,163,184,0.12)',
        left: 'rgba(226,232,240,0.08)',
        right: 'rgba(226,232,240,0.08)',
      },
      glowColor: 'rgba(241,245,249,0.14)',
      accentColor: '#E2E8F0',
      veinColors: [
        'rgba(203,213,225,0.10)',
        'rgba(250,204,21,0.08)',
        'rgba(148,163,184,0.09)',
        'rgba(241,245,249,0.07)',
      ],
      speedMs: [12000, 22000],
      sizePx: [1.6, 3.6],
      driftPx: 18,
      direction: 'down',
    },
  },
  {
    id: 'copper',
    nameKey: 'themeCopper',
    price: 800,
    bg: '#1A120E',
    panel: '#261A14',
    border: '#4A3326',
    glass: 'rgba(251,191,132,0.10)',
    glassEdge: 'rgba(251,191,132,0.36)',
    frame: '#6B442A',
    atmosphere: {
      kind: 'spark',
      count: 18,
      colors: [
        'rgba(251,146,60,0.9)',
        'rgba(251,191,132,0.85)',
        'rgba(253,186,116,0.8)',
        'rgba(234,88,12,0.75)',
        'rgba(254,215,170,0.9)',
      ],
      edgeGlow: {
        top: 'rgba(234,88,12,0.12)',
        bottom: 'rgba(251,146,60,0.22)',
        left: 'rgba(251,146,60,0.10)',
        right: 'rgba(251,146,60,0.10)',
      },
      glowColor: 'rgba(251,146,60,0.26)',
      accentColor: '#FB923C',
      speedMs: [6000, 11000],
      sizePx: [1.8, 4.2],
      driftPx: 16,
      direction: 'up',
    },
  },
  {
    id: 'obsidian',
    nameKey: 'themeObsidian',
    price: 0, // Sadece 7. gün giriş ödülü (satın alınamaz)
    bg: '#07090F',
    panel: '#0F131F',
    border: '#232B3E',
    glass: 'rgba(226,232,240,0.07)',
    glassEdge: 'rgba(250,204,21,0.45)', // Altın kenarlı premium cam
    frame: '#1E293B',
    atmosphere: {
      kind: 'ember',
      count: 16,
      colors: [
        'rgba(192,132,252,0.8)',
        'rgba(250,204,21,0.8)',
        'rgba(148,163,184,0.55)',
        'rgba(216,180,254,0.65)',
        'rgba(251,191,36,0.6)',
      ],
      edgeGlow: {
        top: 'rgba(168,85,247,0.16)',
        bottom: 'rgba(250,204,21,0.12)',
        left: 'rgba(168,85,247,0.12)',
        right: 'rgba(250,204,21,0.12)',
      },
      glowColor: 'rgba(168,85,247,0.20)',
      accentColor: '#C084FC',
      speedMs: [10000, 18000],
      sizePx: [1.8, 4.4],
      driftPx: 14,
      direction: 'up',
    },
  },
];

export function getTheme(id: string): ThemeDef {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** Tema canlı atmosfer tanımını döndürür (bilinmeyen kimlikte Gece'ye düşer). */
export function getThemeAtmosphere(id: string): ThemeAtmosphereDef {
  return getTheme(id).atmosphere;
}

/** Tema partikül sayısı güvenli aralıkta mı? (14–20 hafif havuz kuralı) */
export const ATMOSPHERE_MIN_PARTICLES = 14;
export const ATMOSPHERE_MAX_PARTICLES = 20;

export function clampAtmosphereCount(count: number): number {
  const n = Number.isFinite(count) ? Math.floor(count) : ATMOSPHERE_MIN_PARTICLES;
  return Math.min(ATMOSPHERE_MAX_PARTICLES, Math.max(ATMOSPHERE_MIN_PARTICLES, n));
}

// Sıvı paleti: koyu arka plana uygun yüksek kontrastlı 8 renk
export const LIQUID_COLORS = [
  '#EF4444', // kırmızı
  '#3B82F6', // mavi
  '#FACC15', // sarı
  '#22C55E', // yeşil
  '#A855F7', // mor
  '#EC4899', // pembe
  '#06B6D4', // turkuaz
  '#EA580C', // koyu turuncu
];
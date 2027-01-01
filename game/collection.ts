// Koleksiyon Yuvaları (Pokémon GO tarzı) — saf hesaplama.
// Gece, Mermer, Bakır ve Obsidyen temaları hem tema hem de koleksiyon rozeti sayılır.
// Sahip olunan / kilitli (önizlemeli) / toplam sayıları net biçimde döndürülür.
// Bot/rastgele veri yoktur; yalnızca gerçek sahiplik durumundan türetilir.

import { THEMES, type ThemeDef } from './themes';

export type CollectionStatus = 'equipped' | 'owned' | 'locked';
export type CollectionUnlockKind = 'default' | 'coins' | 'reward';

export interface CollectionSlotPreview {
  bg: string;
  panel: string;
  border: string;
  glassEdge: string;
  frame: string;
}

export interface CollectionSlot {
  id: string;
  nameKey: string;
  status: CollectionStatus;
  owned: boolean;
  equipped: boolean;
  locked: boolean;
  unlockKind: CollectionUnlockKind;
  /** Kilitliyse altın fiyatı (para birimi: oyun altını); 0 ise fiyat yok. */
  price: number;
  preview: CollectionSlotPreview;
}

export interface CollectionSummary {
  slots: CollectionSlot[];
  ownedCount: number;
  lockedCount: number;
  total: number;
  completionPct: number;
  badgesEarned: number;
  badgesTotal: number;
}

export interface CollectionInput {
  ownedThemes: string[];
  obsidianUnlocked: boolean;
  themeId: string;
}

/** Bir tema oyuncunun koleksiyonunda sahipli mi? (Gece varsayılan, Obsidyen ödülle açılır.) */
export function isThemeOwned(
  theme: ThemeDef,
  ownedThemes: string[],
  obsidianUnlocked: boolean
): boolean {
  const owned = Array.isArray(ownedThemes) ? ownedThemes : [];
  if (theme.id === 'obsidian') return obsidianUnlocked === true || owned.includes('obsidian');
  if (theme.price === 0) return true; // Gece: varsayılan tema
  return owned.includes(theme.id);
}

export function unlockKindOf(theme: ThemeDef): CollectionUnlockKind {
  if (theme.id === 'obsidian') return 'reward';
  if (theme.price > 0) return 'coins';
  return 'default';
}

/** Koleksiyon yuvalarını (4 tema/rozet) ve özet sayıları üretir. */
export function buildCollection(input: CollectionInput): CollectionSummary {
  const ownedThemes = Array.isArray(input.ownedThemes) ? input.ownedThemes : [];
  const obsidianUnlocked = input.obsidianUnlocked === true;
  const equippedId = typeof input.themeId === 'string' ? input.themeId : '';

  const slots: CollectionSlot[] = THEMES.map((theme) => {
    const owned = isThemeOwned(theme, ownedThemes, obsidianUnlocked);
    const equipped = owned && equippedId === theme.id;
    const status: CollectionStatus = !owned ? 'locked' : equipped ? 'equipped' : 'owned';
    return {
      id: theme.id,
      nameKey: theme.nameKey,
      status,
      owned,
      equipped,
      locked: !owned,
      unlockKind: unlockKindOf(theme),
      price: Math.max(0, Math.floor(Number(theme.price) || 0)),
      preview: {
        bg: theme.bg,
        panel: theme.panel,
        border: theme.border,
        glassEdge: theme.glassEdge,
        frame: theme.frame,
      },
    };
  });

  const total = slots.length;
  const ownedCount = slots.filter((s) => s.owned).length;
  const lockedCount = total - ownedCount;
  return {
    slots,
    ownedCount,
    lockedCount,
    total,
    completionPct: total > 0 ? Math.round((ownedCount / total) * 100) : 0,
    badgesEarned: ownedCount,
    badgesTotal: total,
  };
}

// "1 Kişi Önümde" çizgisi (Doodle Jump tarzı hedef çizgisi) — saf hesaplama.
// Haftalık lig tablosunda oyuncunun hemen üzerindeki rakibi ve puan farkını çıkarır.
// Üstte rakip yoksa (zirvedeyse veya çevrimiçi veri yoksa) oyuncunun kendi en iyi
// skor çizgisine düşer. Bot/sahte oyuncu üretilmez.

import type { LeagueBoardEntry } from './league';

export interface RivalCandidate {
  displayName: string;
  weeklyScore: number;
  rank?: number;
}

export interface RankTargetInput {
  /** Oyuncunun güncel haftalık puanı. */
  userScore: number;
  /** Oyuncunun cihazda saklanan en iyi haftalık skoru. */
  personalBest?: number;
  /** Sıralı lig tablosu (rank artan). Sunucu + yerel kullanıcı satırı birleşik olabilir. */
  entries?: LeagueBoardEntry[];
  /** Doğrudan sunucudan gelen "hemen üstteki" rakip (opsiyonel). */
  rivalAbove?: RivalCandidate | null;
}

export type RankTargetKind = 'rival' | 'personalBest';

export interface RankTarget {
  kind: RankTargetKind;
  currentScore: number;
  /** Ulaşılması gereken hedef skor (rakip skoru veya kişisel en iyi çizgisi). */
  targetScore: number;
  /** Hedefe kalan puan: max(0, targetScore - currentScore). */
  gap: number;
  /** Rakip varsa görünen adı. */
  rivalName?: string;
  /** Rakip varsa sıralaması. */
  rivalRank?: number;
  /** Kişisel en iyi (en az güncel skor kadar). */
  personalBest: number;
  /** Üstte rakip yok: kişisel en iyi çizgisine düşüldü. */
  atTop: boolean;
  /** Zirvede ve kişisel en iyi çizgisinde/üzerinde. */
  isRecord: boolean;
}

function safeScore(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

/** Kişisel en iyi skoru günceller (asla düşürmez). */
export function updatePersonalBest(prevBest: number, score: number): number {
  return Math.max(safeScore(prevBest), safeScore(score));
}

/** Tabloda oyuncunun hemen üstündeki rakibi bulur (yoksa null). */
function findRivalFromEntries(
  entries: LeagueBoardEntry[],
  userScore: number
): RivalCandidate | null {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const sorted = entries
    .filter((e) => e && !e.isUser)
    .slice()
    .sort((a, b) => a.rank - b.rank);

  const userIdx = entries.findIndex((e) => e && e.isUser);
  if (userIdx >= 0) {
    const me = entries[userIdx];
    // Tablo rank sırasına göre gelir; bir önceki satır hemen üstteki rakiptir.
    const above = sorted.filter((e) => e.rank < me.rank);
    if (above.length > 0) {
      const nearest = above[above.length - 1];
      if (safeScore(nearest.weeklyScore) > userScore) {
        return {
          displayName: nearest.displayName,
          weeklyScore: safeScore(nearest.weeklyScore),
          rank: nearest.rank,
        };
      }
      return null;
    }
  }

  // Kullanıcı satırı yoksa/üstünde satır yoksa: skoru kullanıcıdan yüksek olan
  // en düşük skorlu rakip "hemen üzerindeki" kişidir.
  let best: RivalCandidate | null = null;
  for (const e of sorted) {
    const score = safeScore(e.weeklyScore);
    if (score <= userScore) continue;
    if (!best || score < best.weeklyScore || (score === best.weeklyScore && (e.rank ?? 0) > (best.rank ?? 0))) {
      best = { displayName: e.displayName, weeklyScore: score, rank: e.rank };
    }
  }
  return best;
}

/**
 * Bir basamak yükselme hedefini hesaplar.
 * 1) Sunucu/board verisinde hemen üstteki rakip varsa: rakip skoru ve puan farkı.
 * 2) Üstte rakip yoksa: kişisel en iyi skor çizgisi (current >= best ise rekor).
 */
export function computeRankTarget(input: RankTargetInput): RankTarget {
  const currentScore = safeScore(input.userScore);
  const personalBest = Math.max(safeScore(input.personalBest), currentScore);

  let rival: RivalCandidate | null = null;
  const direct = input.rivalAbove;
  if (direct && safeScore(direct.weeklyScore) > currentScore) {
    rival = {
      displayName: direct.displayName,
      weeklyScore: safeScore(direct.weeklyScore),
      rank: direct.rank,
    };
  } else if (Array.isArray(input.entries)) {
    rival = findRivalFromEntries(input.entries, currentScore);
  }

  if (rival) {
    const targetScore = safeScore(rival.weeklyScore);
    return {
      kind: 'rival',
      currentScore,
      targetScore,
      gap: Math.max(0, targetScore - currentScore),
      rivalName: rival.displayName,
      rivalRank: rival.rank,
      personalBest,
      atTop: false,
      isRecord: currentScore >= personalBest,
    };
  }

  return {
    kind: 'personalBest',
    currentScore,
    targetScore: personalBest,
    gap: Math.max(0, personalBest - currentScore),
    personalBest,
    atTop: true,
    isRecord: currentScore >= personalBest,
  };
}

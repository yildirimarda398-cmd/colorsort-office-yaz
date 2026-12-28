// Tüp oyunu için çözülebilirlik doğrulayıcı (derinlik öncelikli arama).
// Günlük bulmaca üretilirken aday tahtanın gerçekten çözülebilir olduğunu
// garanti etmek için kullanılır; saf fonksiyondur, platform bağımlılığı yoktur.

import { canPour, isComplete, isWin, pour } from './levelGenerator';

const MAX_VISITED = 200000;

function stateKey(tubes: number[][]): string {
  return tubes
    .map((t) => t.join(','))
    .sort()
    .join('|');
}

/** Tahta çözülebilir mi? (herhangi bir hamle dizisi çözülmüş duruma ulaşıyor mu) */
export function isBoardSolvable(initial: number[][]): boolean {
  if (isWin(initial)) return true;
  const visited = new Set<string>([stateKey(initial)]);
  const stack: number[][][] = [initial.map((t) => [...t])];

  while (stack.length > 0) {
    const tubes = stack.pop() as number[][];
    for (let i = 0; i < tubes.length; i++) {
      const from = tubes[i];
      if (from.length === 0 || isComplete(from)) continue;
      const uniform = from.every((c) => c === from[0]);
      for (let j = 0; j < tubes.length; j++) {
        if (i === j) continue;
        const to = tubes[j];
        if (!canPour(from, to)) continue;
        // Tek renkli tüpü boş tüpe taşımak sadece yer değiştirmedir: ilerleme sağlamaz.
        if (to.length === 0 && uniform) continue;
        const res = pour(from, to);
        const next = tubes.map((t) => [...t]);
        next[i] = res.from;
        next[j] = res.to;
        if (isWin(next)) return true;
        const k = stateKey(next);
        if (visited.has(k)) continue;
        if (visited.size >= MAX_VISITED) return false;
        visited.add(k);
        stack.push(next);
      }
    }
  }
  return false;
}

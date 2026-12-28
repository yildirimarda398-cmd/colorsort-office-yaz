// Günlük görev ilerleme yardımcıları — saf fonksiyonlar.
// Hedefler QuestsSheet'teki kartlarla aynıdır: p1: 3 bölüm geç, p2: 1 joker kullan,
// p3: geri almadan 1 bölüm bitir. Sayaçlar hedefte durur; hedef dışına taşmaz.

export type QuestField = 'p1' | 'p2' | 'p3';

export const QUEST_TARGETS: Record<QuestField, number> = {
  p1: 3,
  p2: 1,
  p3: 1,
};

/** İlgili görev sayacını `by` kadar artırır (0..hedef aralığında sınırlar). */
export function bumpQuestProgress<T extends Record<QuestField, number>>(
  quests: T,
  field: QuestField,
  by: number = 1
): T {
  const cap = QUEST_TARGETS[field];
  const curNum = Number(quests[field]);
  const cur = Number.isFinite(curNum) ? Math.max(0, Math.floor(curNum)) : 0;
  const inc = Number.isFinite(by) ? Math.floor(by) : 0;
  const next = Math.min(cap, Math.max(0, cur + inc));
  if (next === quests[field]) return quests;
  return { ...quests, [field]: next };
}

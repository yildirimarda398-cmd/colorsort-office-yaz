// Gerçek Süreli Etkinlik / Mağaza Kartları — saf zaman hesapları.
// Sahte geri sayım yoktur: her kartın bitişi gerçek takvimden türetilir ve
// kalan süre her tikte Date.now() ile yeniden hesaplanır.

import { weekEndsAt } from './league';

export type TimedEventId = 'daily_puzzle' | 'weekly_league';

export interface TimedEventDef {
  id: TimedEventId;
  titleKey: string;
  descKey: string;
  /** Etkinliğin gerçek başlangıç anı (ms). */
  startAt: number;
  /** Etkinliğin gerçek bitiş anı (ms). */
  endAt: number;
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function nextLocalMidnight(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
}

/**
 * Şu anda gerçek zamanlı penceresi olan etkinlikler:
 * - Günün Bulmacası: bugün 00:00 → yarın 00:00 (yerel gece yarısı yenilenir)
 * - Haftalık Lig: bu hafta pazartesi 00:00 → gelecek pazartesi 00:00
 */
export function getActiveTimedEvents(now: Date = new Date()): TimedEventDef[] {
  const dayStart = startOfLocalDay(now).getTime();
  const dayEnd = nextLocalMidnight(now).getTime();
  const weekEnd = weekEndsAt(now);
  const weekStart = new Date(weekEnd);
  weekStart.setDate(weekEnd.getDate() - 7);
  return [
    {
      id: 'daily_puzzle',
      titleKey: 'dailyPuzzle',
      descKey: 'eventDailyPuzzleDesc',
      startAt: dayStart,
      endAt: dayEnd,
    },
    {
      id: 'weekly_league',
      titleKey: 'weeklyLeague',
      descKey: 'eventWeeklyLeagueDesc',
      startAt: weekStart.getTime(),
      endAt: weekEnd.getTime(),
    },
  ];
}

/** Gerçek kalan süre (ms): bitiş geçtiyse 0. Negatif/geçersiz değerlere dayanıklı. */
export function remainingMsUntil(endAt: number, nowMs: number): number {
  const end = Number(endAt);
  const now = Number(nowMs);
  if (!Number.isFinite(end) || !Number.isFinite(now)) return 0;
  return Math.max(0, end - now);
}

export function isTimedEventExpired(event: Pick<TimedEventDef, 'endAt'>, nowMs: number): boolean {
  return remainingMsUntil(event.endAt, nowMs) <= 0;
}

/** Kalan süreyi `d gün hh:mm:ss` / `h:mm:ss` / `m:ss` biçiminde gösterir. */
export function formatRemainingTime(ms: number): string {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  if (d > 0) {
    return `${d}d ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${ss}`;
  }
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  return `${m}:${ss}`;
}

import { startOfDay } from './reminders';
import type { Watering } from '../types';

// con menos riegos el promedio no dice nada.
const MIN_FOR_AVERAGE = 3;

export function formatDays(days: number): string {
  return `${days} ${days === 1 ? 'día' : 'días'}`;
}

// días de calendario entre dos riegos.
export function daysBetween(older: Watering, newer: Watering): number {
  const diff =
    startOfDay(new Date(newer.wateredAt)).getTime() -
    startOfDay(new Date(older.wateredAt)).getTime();
  return Math.round(diff / 86_400_000);
}

// cada cuántos días la riega de verdad, o null si todavía hay pocos riegos.
// Recibe los riegos del más nuevo al más viejo.
export function averageInterval(waterings: Watering[]): number | null {
  if (waterings.length < MIN_FOR_AVERAGE) return null;
  const total = daysBetween(waterings[waterings.length - 1], waterings[0]);
  return Math.max(1, Math.round(total / (waterings.length - 1)));
}

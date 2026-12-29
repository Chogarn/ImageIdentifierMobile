import { formatTime } from './reminders';
import type { AiUsage } from '../types';

// desde cuántas consultas la cámara empieza a avisar.
const FEW_LEFT = 5;

// "a la 01:00" o "a las 21:00": el servidor manda el momento y acá se pasa a la hora del
// teléfono.
export function renewalTime(renewsAt: string): string {
  const date = new Date(renewsAt);
  const hour = date.getHours();
  return `${hour === 1 ? 'a la' : 'a las'} ${formatTime(hour, date.getMinutes())}`;
}

export function remainingText({ remaining }: AiUsage): string {
  if (remaining === 0) return 'No te quedan consultas hoy';
  return remaining === 1
    ? 'Te queda 1 consulta hoy'
    : `Te quedan ${remaining} consultas hoy`;
}

export function hasFewLeft(usage: AiUsage): boolean {
  return usage.remaining <= FEW_LEFT;
}

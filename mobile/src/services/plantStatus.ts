import { ESTADO, URGENCIA } from './health';
import { isDue, wateringLabel } from './reminders';
import type { DetallesPlanta, Diagnosis, GardenPlant } from '../types';

// colores de los avisos: bien (verde), atención (ámbar), peligro (rojo), sin datos (gris),
// agua (azul).
export const TONES = {
  ok: { background: '#EAF3DE', text: '#27500A', icon: '#3B6D11' },
  warning: { background: '#FAEEDA', text: '#633806', icon: '#854F0B' },
  danger: { background: '#FCEBEB', text: '#791F1F', icon: '#A32D2D' },
  neutral: { background: '#F1EFE8', text: '#444441', icon: '#5F5E5A' },
  water: { background: '#E6F1FB', text: '#0C447C', icon: '#0C447C' },
} as const;

export type Tone = keyof typeof TONES;

// sin el dato va un signo de pregunta: un tilde se leería como "no es tóxica".
export const TOXICITY = {
  si: { tone: 'danger', icon: 'alert-outline', title: 'Tóxica' },
  no: { tone: 'ok', icon: 'check-circle-outline', title: 'No es tóxica' },
  desconocido: {
    tone: 'neutral',
    icon: 'help-circle-outline',
    title: 'Toxicidad desconocida',
  },
} as const;

// riego en una línea: el de "Mi jardín" si está ahí; si no, lo que sugiere la ficha.
export function wateringSummary(
  plant: GardenPlant | undefined,
  suggestedDays: number | undefined,
): { tone: Tone; title: string } {
  if (plant) {
    const label = wateringLabel(plant);
    return isDue(plant)
      ? { tone: 'warning', title: label }
      : { tone: 'water', title: `Regar ${label.toLowerCase()}` };
  }
  if (!suggestedDays) return { tone: 'water', title: 'Ver riego' };
  const days = Math.max(1, Math.round(suggestedDays));
  return {
    tone: 'water',
    title: days === 1 ? 'Regar todos los días' : `Regar cada ${days} días`,
  };
}

// salud en una línea. Manda el último diagnóstico: es más nuevo que la foto de la ficha.
export function healthSummary(
  salud: DetallesPlanta['salud'],
  latest: Diagnosis | undefined,
) {
  if (latest?.estado === 'problema') {
    const urgent = latest.urgencia === 'alta';
    return {
      tone: urgent ? 'danger' : 'warning',
      icon: ESTADO.problema.icon,
      title: urgent ? URGENCIA.alta.label : 'Tiene un problema',
    } as const;
  }
  const estado = latest?.estado ?? salud.estado;
  if (estado === 'sana') {
    return { tone: 'ok', icon: ESTADO.sana.icon, title: ESTADO.sana.title } as const;
  }
  if (estado === 'posible_problema') {
    return {
      tone: 'warning',
      icon: ESTADO.problema.icon,
      title: 'Posible problema',
    } as const;
  }
  return { tone: 'neutral', icon: 'help-circle-outline', title: 'Salud sin evaluar' } as const;
}

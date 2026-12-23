import type { Diagnosis, Identification } from '../types';

export const ESTADO = {
  sana: {
    icon: 'heart-pulse',
    title: 'Se ve sana',
    background: '#EAF3DE',
    text: '#27500A',
  },
  problema: {
    icon: 'stethoscope',
    title: '',
    background: '#FAEEDA',
    text: '#633806',
  },
  no_determinado: {
    icon: 'image-off-outline',
    title: 'No se pudo evaluar con esta foto',
    background: '#F1EFE8',
    text: '#444441',
  },
} as const;

export const URGENCIA = {
  baja: {
    icon: 'information-outline',
    label: 'Urgencia baja',
    background: '#EAF3DE',
    text: '#27500A',
  },
  media: {
    icon: 'clock-outline',
    label: 'Actuá esta semana',
    background: '#FAEEDA',
    text: '#633806',
  },
  alta: {
    icon: 'alert-outline',
    label: 'Urgente',
    background: '#FCEBEB',
    text: '#791F1F',
  },
} as const;

const ORDEN_URGENCIA = { alta: 0, media: 1, baja: 2 } as const;

export interface PlantHealth {
  plant: Identification;
  // null si nunca se revisó.
  diagnosis: Diagnosis | null;
}

// separa las plantas cuyo último diagnóstico encontró un problema (las más urgentes primero)
// del resto, que queda en el orden en que venía.
export function splitByHealth(plants: Identification[], latest: Diagnosis[]) {
  const byPlant = new Map(latest.map((d) => [d.identificationId, d]));
  const all: PlantHealth[] = plants.map((plant) => ({
    plant,
    diagnosis: byPlant.get(plant.id) ?? null,
  }));

  const rank = ({ diagnosis }: PlantHealth) =>
    diagnosis ? (ORDEN_URGENCIA[diagnosis.urgencia] ?? 1) : 3;

  return {
    attention: all
      .filter(({ diagnosis }) => diagnosis?.estado === 'problema')
      .sort((a, b) => rank(a) - rank(b)),
    rest: all.filter(({ diagnosis }) => diagnosis?.estado !== 'problema'),
  };
}

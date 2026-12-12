// información extra de una identificación, según el tipo. Sale de la MISMA llamada a
// Gemini que identifica la foto (no gasta cupo extra del free tier).

export interface DetallesPlanta {
  // región de la que es nativa y en qué ambiente crece.
  origen: string;
  cuidados: {
    riego: string;
    luz: string;
    temperatura: string;
    consejo: string;
    // cada cuántos días conviene regarla (sugerencia para "Mi jardín").
    // falta en las identificaciones de antes de que existiera este dato.
    diasRiego?: number;
  };
  salud: {
    // lo que se ve en la foto; "no_determinado" si la foto no permite saberlo.
    estado: 'sana' | 'posible_problema' | 'no_determinado';
    problema: string;
    tratamiento: string;
  };
  toxicidad: {
    esToxica: 'si' | 'no' | 'desconocido';
    detalle: string;
  };
}

export interface DetallesAnimal {
  habitat: string;
  alimentacion: string;
  peligrosidad: {
    nivel: 'inofensivo' | 'precaucion' | 'peligroso';
    detalle: string;
    queHacer: string;
  };
}

export interface IdentificationDetalles {
  planta?: DetallesPlanta;
  animal?: DetallesAnimal;
}

// esquema que se le pasa a Gemini para que devuelva estos datos con este formato exacto.
const texto = { type: 'string' };

export const DETALLES_PLANTA_SCHEMA = {
  type: 'object',
  properties: {
    origen: texto,
    cuidados: {
      type: 'object',
      properties: {
        riego: texto,
        luz: texto,
        temperatura: texto,
        consejo: texto,
        diasRiego: { type: 'integer' },
      },
      required: ['riego', 'luz', 'temperatura', 'consejo', 'diasRiego'],
    },
    salud: {
      type: 'object',
      properties: {
        estado: {
          type: 'string',
          enum: ['sana', 'posible_problema', 'no_determinado'],
        },
        problema: texto,
        tratamiento: texto,
      },
      required: ['estado', 'problema', 'tratamiento'],
    },
    toxicidad: {
      type: 'object',
      properties: {
        esToxica: { type: 'string', enum: ['si', 'no', 'desconocido'] },
        detalle: texto,
      },
      required: ['esToxica', 'detalle'],
    },
  },
  required: ['origen', 'cuidados', 'salud', 'toxicidad'],
};

export const DETALLES_ANIMAL_SCHEMA = {
  type: 'object',
  properties: {
    habitat: texto,
    alimentacion: texto,
    peligrosidad: {
      type: 'object',
      properties: {
        nivel: {
          type: 'string',
          enum: ['inofensivo', 'precaucion', 'peligroso'],
        },
        detalle: texto,
        queHacer: texto,
      },
      required: ['nivel', 'detalle', 'queHacer'],
    },
  },
  required: ['habitat', 'alimentacion', 'peligrosidad'],
};

// otra especie con la que Gemini cree que se podría confundir la foto.
// familia, descripcion y detalles quedan vacíos hasta que alguien la elige: ahí se
// piden a Gemini (o vienen de la especie que era la principal antes de corregirla).
export interface Alternativa {
  nombreComun: string;
  nombreCientifico: string;
  // 0 a 100: qué tan probable es que la foto sea esta especie.
  probabilidad: number;
  // una oración sobre cómo distinguirla de la principal.
  diferencia: string;
  familia?: string;
  descripcion?: string;
  detalles?: IdentificationDetalles | null;
}

export const ALTERNATIVAS_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      nombreComun: texto,
      nombreCientifico: texto,
      probabilidad: { type: 'integer' },
      diferencia: texto,
    },
    required: ['nombreComun', 'nombreCientifico', 'probabilidad', 'diferencia'],
  },
};

// máximo de alternativas que se guardan por identificación.
export const MAX_ALTERNATIVAS = 2;

// limpia lo que manda Gemini: probabilidad entera entre 0 y 100, sin repetir la
// principal, ordenadas de más a menos probable y como mucho MAX_ALTERNATIVAS.
export function sanitizeAlternativas(
  alternativas: unknown,
  nombreCientificoPrincipal: string,
): Alternativa[] {
  if (!Array.isArray(alternativas)) return [];

  const principal = nombreCientificoPrincipal.trim().toLowerCase();

  return (alternativas as Partial<Alternativa>[])
    .filter(
      (alt) =>
        typeof alt?.nombreComun === 'string' &&
        typeof alt?.nombreCientifico === 'string' &&
        alt.nombreCientifico.trim().toLowerCase() !== principal,
    )
    .map((alt) => ({
      nombreComun: alt.nombreComun as string,
      nombreCientifico: alt.nombreCientifico as string,
      probabilidad: clampProbabilidad(alt.probabilidad),
      diferencia: typeof alt.diferencia === 'string' ? alt.diferencia : '',
    }))
    .sort((a, b) => b.probabilidad - a.probabilidad)
    .slice(0, MAX_ALTERNATIVAS);
}

export function clampProbabilidad(value: unknown): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

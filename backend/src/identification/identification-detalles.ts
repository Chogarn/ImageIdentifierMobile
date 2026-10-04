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
      },
      required: ['riego', 'luz', 'temperatura', 'consejo'],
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

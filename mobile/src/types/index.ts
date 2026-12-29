export interface User {
  id: string;
  nombre: string;
  apellido: string;
  email: string;
  nombreUsuario: string;
  telefono?: string | null;
}

export interface RegisterData {
  nombre: string;
  apellido: string;
  telefono?: string;
  nombreUsuario: string;
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  user: User;
}

// misma forma que backend/src/identification/identification-detalles.ts.
export interface DetallesPlanta {
  origen: string;
  cuidados: {
    riego: string;
    luz: string;
    temperatura: string;
    consejo: string;
    // cada cuántos días regarla, según la IA. Falta en las identificaciones viejas.
    diasRiego?: number;
  };
  salud: {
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

// misma forma que Alternativa en backend/src/identification/identification-detalles.ts.
// familia/descripcion/detalles vienen solo si la ficha ya se pidió (cambiar a esa es gratis).
export interface Alternativa {
  nombreComun: string;
  nombreCientifico: string;
  probabilidad: number;
  diferencia: string;
  familia?: string;
  descripcion?: string;
}

export interface Identification {
  id: string;
  tipo: 'planta' | 'animal' | 'desconocido';
  nombreComun: string;
  nombreCientifico: string;
  familia: string;
  descripcion: string;
  nivelConfianza: 'alto' | 'medio' | 'bajo';
  // 0 a 100. null en las identificaciones de antes de que existiera este dato.
  probabilidad?: number | null;
  // otras especies con las que se podría confundir ("¿No es esta?").
  alternativas?: Alternativa[] | null;
  // 'plantnet' si la especie la reconoció Pl@ntNet: hay que mencionarlo en la ficha.
  fuente?: 'plantnet' | null;
  // true si el usuario eligió otra especie de las alternativas.
  corregida?: boolean;
  // lo que escribió el usuario. Sin apodo se muestra la especie (ver displayName).
  apodo?: string | null;
  notas?: string | null;
  favorita?: boolean;
  // null en las identificaciones de antes de que se guardaran las fotos.
  imageFile?: string | null;
  // null en las identificaciones de antes de que existieran estos datos.
  detalles?: { planta?: DetallesPlanta; animal?: DetallesAnimal } | null;
  // dónde estaba el teléfono al identificar. null en las viejas o si no hubo permiso.
  latitude?: number | null;
  longitude?: number | null;
  createdAt?: string;
}

// diagnóstico de salud de una planta ya identificada (foto de cerca de la parte afectada).
export interface Diagnosis {
  id: string;
  identificationId: string;
  estado: 'sana' | 'problema' | 'no_determinado';
  problema: string;
  causa: string;
  tratamiento: string;
  urgencia: 'baja' | 'media' | 'alta';
  imageFile?: string | null;
  createdAt: string;
}

// consultas a la IA de hoy (GET /identification/usage).
export interface AiUsage {
  remaining: number;
  limit: number;
  renewsAt: string;
}

// viene en el error 429 cuando se acabaron las del día.
export interface AiLimit {
  reason: string;
  renewsAt: string;
}

export interface Watering {
  id: string;
  wateredAt: string;
}

// una planta de "Mi jardín" (misma forma que backend/src/garden/entities/garden-plant.entity.ts).
export interface GardenPlant {
  id: string;
  identificationId: string;
  intervalDays: number;
  lastWateredAt: string;
  // historial, del más nuevo al más viejo. Siempre hay al menos uno.
  waterings: Watering[];
  // hora del aviso, en la hora local del celular.
  reminderHour: number;
  reminderMinute: number;
  // viene en GET /garden (no en las respuestas de agregar/editar/regar).
  identification?: Pick<
    Identification,
    'id' | 'nombreComun' | 'nombreCientifico' | 'apodo'
  >;
}

export interface GardenPlantInput {
  intervalDays?: number;
  lastWateredAt?: string;
  reminderHour?: number;
  reminderMinute?: number;
}

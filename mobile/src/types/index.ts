export interface User {
  id: string;
  nombre: string;
  apellido: string;
  email: string;
  nombreUsuario: string;
  telefono?: string;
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
  // true si el usuario eligió otra especie de las alternativas.
  corregida?: boolean;
  // null en las identificaciones de antes de que se guardaran las fotos.
  imageFile?: string | null;
  // null en las identificaciones de antes de que existieran estos datos.
  detalles?: { planta?: DetallesPlanta; animal?: DetallesAnimal } | null;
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

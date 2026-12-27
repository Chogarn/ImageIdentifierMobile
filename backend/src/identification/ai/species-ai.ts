import type {
  DetallesAnimal,
  DetallesPlanta,
} from '../identification-detalles';

import type { ConfigService } from '@nestjs/config';

export interface AiPhoto {
  data: Buffer;
  mimeType: string;
}

// lo que devuelve la IA al identificar una foto.
export interface IdentificationResult {
  tipo: 'planta' | 'animal' | 'desconocido';
  nombreComun: string;
  nombreCientifico: string;
  familia: string;
  descripcion: string;
  nivelConfianza: string;
  // null cuando la IA no sabe estimarla de forma confiable.
  probabilidad?: number | null;
  alternativas?: unknown;
  // 'plantnet' si la especie la reconoció Pl@ntNet: la app lo menciona en la ficha.
  fuente?: 'plantnet' | null;
  // opcionales: se completa solo el que corresponde al tipo.
  detallesPlanta?: DetallesPlanta | null;
  detallesAnimal?: DetallesAnimal | null;
}

// la ficha de una especie que ya se sabe cuál es.
export interface FichaResult {
  familia: string;
  descripcion: string;
  detallesPlanta?: DetallesPlanta;
  detallesAnimal?: DetallesAnimal;
}

export interface DiagnosisResult {
  estado: 'sana' | 'problema' | 'no_determinado';
  problema: string;
  causa: string;
  tratamiento: string;
  urgencia: 'baja' | 'media' | 'alta';
}

export interface Especie {
  nombreComun: string;
  nombreCientifico: string;
}

// ni planta ni animal, o un animal con la app en modo solo plantas.
export const UNKNOWN: IdentificationResult = {
  tipo: 'desconocido',
  nombreComun: 'No determinado',
  nombreCientifico: 'No determinado',
  familia: 'No determinado',
  descripcion: 'No determinado',
  nivelConfianza: 'bajo',
  probabilidad: 0,
  alternativas: [],
};

// la IA que usa la app. Hay dos (ver AI_PROVIDER en .env.example) y el resto del
// backend no sabe cuál está puesta. Es una clase, no una interfaz, para que Nest
// pueda inyectarla.
export abstract class SpeciesAi {
  // consultas por día y por minuto que deja hacer la app, por debajo del cupo gratis.
  abstract readonly dailyLimit: number;
  abstract readonly rpmLimit: number;

  // la app es solo de plantas: un animal sale como "desconocido". El código de animales
  // sigue por si se vuelven a sumar, y para los que ya están guardados.
  protected readonly identifyAnimals: boolean;

  constructor(config: ConfigService) {
    this.identifyAnimals = config.get<string>('IDENTIFY_ANIMALS') === 'true';
  }

  abstract identify(photo: AiPhoto): Promise<IdentificationResult>;

  abstract diagnose(planta: Especie, photo: AiPhoto): Promise<DiagnosisResult>;

  // photo es null si la identificación no tiene la foto guardada.
  abstract describe(
    tipo: 'planta' | 'animal',
    especie: Especie,
    photo: AiPhoto | null,
  ): Promise<FichaResult>;
}

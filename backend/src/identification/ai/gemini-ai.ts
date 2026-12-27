import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI, ResponseSchema } from '@google/generative-ai';
import {
  ALTERNATIVAS_SCHEMA,
  DETALLES_ANIMAL_SCHEMA,
  DETALLES_PLANTA_SCHEMA,
} from '../identification-detalles';
import {
  DIAGNOSIS_SCHEMA,
  PROMPT_DETALLES_ANIMAL,
  PROMPT_DETALLES_PLANTA,
  PROMPT_NOMBRE_COMUN,
  diagnosisPrompt,
  fichaPrompt,
  fichaSchema,
} from './prompts';
import {
  SpeciesAi,
  UNKNOWN,
  type AiPhoto,
  type DiagnosisResult,
  type Especie,
  type FichaResult,
  type IdentificationResult,
} from './species-ai';

const MODEL_NAME = 'gemini-3.1-flash-lite';

const IDENTIFICATION_SCHEMA = {
  type: 'object',
  properties: {
    tipo: { type: 'string', enum: ['planta', 'animal', 'desconocido'] },
    nombreComun: { type: 'string' },
    nombreCientifico: { type: 'string' },
    familia: { type: 'string' },
    descripcion: { type: 'string' },
    nivelConfianza: { type: 'string', enum: ['alto', 'medio', 'bajo'] },
    probabilidad: { type: 'integer' },
    alternativas: ALTERNATIVAS_SCHEMA,
    detallesPlanta: DETALLES_PLANTA_SCHEMA,
    detallesAnimal: DETALLES_ANIMAL_SCHEMA,
  },
  required: [
    'tipo',
    'nombreComun',
    'nombreCientifico',
    'familia',
    'descripcion',
    'nivelConfianza',
    'probabilidad',
  ],
};

const IDENTIFICATION_PROMPT = [
  'Analizá la imagen y determiná si muestra una planta o un animal. Si no es ninguna de las dos cosas, usá "desconocido", completá el resto con "No determinado", probabilidad 0, alternativas vacío y no incluyas detallesPlanta ni detallesAnimal. La descripción debe tener máximo 2 oraciones.',
  PROMPT_NOMBRE_COMUN,
  'probabilidad: número entero de 0 a 100 de qué tan seguro estás de la especie.',
  'alternativas: hasta 2 especies del mismo tipo con las que esta foto se podría confundir, cada una con su probabilidad (entero de 0 a 100; la suma con la principal no debe pasar de 100) y en diferencia una oración de cómo distinguirla de la principal. Si estás muy seguro, puede ir vacío.',
  `Si es una planta, ${PROMPT_DETALLES_PLANTA}`,
  `Si es un animal, ${PROMPT_DETALLES_ANIMAL}`,
  'Respondé todo en español, en textos cortos.',
].join(' ');

// Gemini hace todo en una sola llamada. Su plan gratis no se puede usar en una app
// con usuarios en Europa: queda para desarrollo local.
export class GeminiAi extends SpeciesAi {
  readonly dailyLimit: number;
  readonly rpmLimit: number;
  private readonly genAI: GoogleGenerativeAI;

  constructor(config: ConfigService) {
    super(config);
    this.dailyLimit = Number(config.get<string>('GEMINI_DAILY_LIMIT') ?? 800);
    this.rpmLimit = Number(config.get<string>('GEMINI_RPM_LIMIT') ?? 8);
    this.genAI = new GoogleGenerativeAI(
      config.get<string>('GEMINI_API_KEY') as string,
    );
  }

  async identify(photo: AiPhoto) {
    const result = await this.ask<IdentificationResult>(
      IDENTIFICATION_PROMPT,
      IDENTIFICATION_SCHEMA,
      photo,
    );
    return result.tipo === 'animal' && !this.identifyAnimals ? UNKNOWN : result;
  }

  diagnose(planta: Especie, photo: AiPhoto) {
    return this.ask<DiagnosisResult>(
      diagnosisPrompt(planta),
      DIAGNOSIS_SCHEMA,
      photo,
    );
  }

  describe(tipo: 'planta' | 'animal', especie: Especie, photo: AiPhoto | null) {
    return this.ask<FichaResult>(
      fichaPrompt(tipo, especie, photo !== null),
      fichaSchema(tipo),
      photo,
    );
  }

  private async ask<T>(
    prompt: string,
    schema: object,
    photo: AiPhoto | null,
  ): Promise<T> {
    const model = this.genAI.getGenerativeModel({
      model: MODEL_NAME,
      generationConfig: {
        responseMimeType: 'application/json',
        // los tipos del SDK exigen `format: 'enum'` en los strings con enum, que
        // Gemini no necesita; por eso el cast.
        responseSchema: schema as unknown as ResponseSchema,
      },
    });
    const result = await model.generateContent(
      photo
        ? [
            prompt,
            {
              inlineData: {
                data: photo.data.toString('base64'),
                mimeType: photo.mimeType,
              },
            },
          ]
        : [prompt],
    );
    return JSON.parse(result.response.text()) as T;
  }
}

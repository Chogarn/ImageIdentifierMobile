import { ConfigService } from '@nestjs/config';
import { matchesSchema, type JsonSchema } from './matches-schema';
import {
  DIAGNOSIS_SCHEMA,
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

const GEMMA_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const TIMEOUT_MS = 45_000;
// principal + 2 alternativas.
const MAX_CANDIDATES = 3;

// Pl@ntNet solo acepta estos formatos (la app siempre manda JPEG).
const PLANTNET_FORMATS = ['image/jpeg', 'image/png'];

interface Candidate extends Especie {
  // 0 a 100. Solo la da Pl@ntNet: el porcentaje de Gemma no sirve, dice 90 también
  // cuando se equivoca.
  probabilidad: number | null;
  familia?: string;
  // todos los nombres comunes que da Pl@ntNet.
  nombresComunes?: string[];
}

interface Guess {
  tipo: 'planta' | 'animal' | 'desconocido';
  especies: Especie[];
}

interface IdentifiedFicha extends FichaResult {
  nombreComun: string;
  alternativas: (Especie & { diferencia: string })[];
}

interface PlantNetResponse {
  results?: {
    score: number;
    species: {
      scientificNameWithoutAuthor: string;
      commonNames?: string[];
      family?: { scientificNameWithoutAuthor?: string };
    };
  }[];
}

interface CloudflareResponse {
  result?: { choices?: { message?: { content?: string | null } }[] };
}

const texto = { type: 'string' };

const GUESS_SCHEMA = {
  type: 'object',
  properties: {
    tipo: { type: 'string', enum: ['planta', 'animal', 'desconocido'] },
    rasgos: texto,
    especies: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          nombreCientifico: texto,
          nombreComun: texto,
        },
        required: ['nombreCientifico', 'nombreComun'],
      },
    },
  },
  required: ['tipo', 'especies'],
};

// se pregunta SOLO la especie, y se le hace describir antes lo que ve: pidiéndole la
// ficha en la misma pregunta, Gemma se equivoca mucho más (probado el 2026-12-27).
const GUESS_PROMPT = [
  'Decí qué es lo principal de la foto: "planta", "animal" o "desconocido" si no es ninguna de las dos. Si hay un animal, es "animal" aunque haya plantas alrededor.',
  'En rasgos anotá primero lo que se ve (en un animal: pico, patas, cola, colores, tamaño; en una planta: hojas, flores, tallo) y después pensá qué especies tienen esos rasgos.',
  'especies: la más probable primero y hasta 2 más con las que se podría confundir. nombreComun en español. Si es "desconocido", especies vacío.',
].join(' ');

// la IA que usa la app: Pl@ntNet reconoce las plantas y Gemma (en Cloudflare Workers AI)
// descarta lo que no es una planta y escribe los textos. Se puede usar en Europa.
// Con los planes gratis, al pasarse del cupo las dos dan error: no cobran.
export class FreeAi extends SpeciesAi {
  readonly dailyLimit: number;
  readonly rpmLimit: number;
  private readonly plantNetKey: string;
  private readonly cloudflareAccount: string;
  private readonly cloudflareToken: string;

  constructor(config: ConfigService) {
    super(config);
    const required = (name: string) => {
      const value = config.get<string>(name);
      if (!value) throw new Error(`Falta ${name} en .env (AI_PROVIDER=free)`);
      return value;
    };
    this.plantNetKey = required('PLANTNET_API_KEY');
    this.cloudflareAccount = required('CLOUDFLARE_ACCOUNT_ID');
    this.cloudflareToken = required('CLOUDFLARE_API_TOKEN');
    // cada identificación gasta 1 de las 500 de Pl@ntNet y unas 25 de las 10.000
    // "neuronas" diarias de Cloudflare.
    this.dailyLimit = Number(config.get<string>('FREE_AI_DAILY_LIMIT') ?? 300);
    this.rpmLimit = Number(config.get<string>('FREE_AI_RPM_LIMIT') ?? 20);
  }

  async identify(photo: AiPhoto): Promise<IdentificationResult> {
    // a la vez, para no sumar esperas. En una foto de un animal, Pl@ntNet no devuelve nada.
    const [guess, plants] = await Promise.all([
      this.askGemma<Guess>(GUESS_PROMPT, GUESS_SCHEMA, photo),
      this.askPlantNet(photo),
    ]);
    if (guess.tipo === 'animal' && !this.identifyAnimals) return UNKNOWN;

    const fromPlantNet = guess.tipo === 'planta' && plants.length > 0;
    // Gemma inventa especies al nombrar parecidas: las alternativas salen solo de Pl@ntNet.
    const [principal, ...otras] = fromPlantNet
      ? plants.slice(0, MAX_CANDIDATES)
      : guess.especies
          .slice(0, 1)
          .map((especie): Candidate => ({ ...especie, probabilidad: null }));

    if (guess.tipo === 'desconocido' || !principal) return UNKNOWN;

    const ficha = await this.askGemma<IdentifiedFicha>(
      [
        fichaPrompt(guess.tipo, principal, true),
        PROMPT_NOMBRE_COMUN,
        otras.length
          ? `alternativas: una por cada una de estas especies, con las que se podría confundir: ${otras.map((o) => `${o.nombreCientifico} (${o.nombreComun})`).join('; ')}. Copiá el nombre científico tal cual y en diferencia escribí una oración de cómo distinguirla de la principal.`
          : 'alternativas: vacío.',
      ].join(' '),
      identifiedFichaSchema(guess.tipo),
      photo,
    );

    const usados = new Set([normalizar(ficha.nombreComun)]);

    return {
      tipo: guess.tipo,
      nombreComun: ficha.nombreComun,
      nombreCientifico: principal.nombreCientifico,
      familia: principal.familia ?? ficha.familia,
      descripcion: ficha.descripcion,
      detallesPlanta: ficha.detallesPlanta,
      detallesAnimal: ficha.detallesAnimal,
      probabilidad: principal.probabilidad,
      nivelConfianza: confianza(principal.probabilidad),
      fuente: fromPlantNet ? 'plantnet' : null,
      alternativas: otras.map((otra) => {
        const textos = ficha.alternativas.find(
          (a) => a.nombreCientifico === otra.nombreCientifico,
        );
        return {
          nombreCientifico: otra.nombreCientifico,
          nombreComun: nombreSinRepetir(otra, textos?.nombreComun, usados),
          probabilidad: otra.probabilidad,
          diferencia: textos?.diferencia ?? '',
        };
      }),
    };
  }

  diagnose(planta: Especie, photo: AiPhoto) {
    return this.askGemma<DiagnosisResult>(
      diagnosisPrompt(planta),
      DIAGNOSIS_SCHEMA,
      photo,
    );
  }

  describe(tipo: 'planta' | 'animal', especie: Especie, photo: AiPhoto | null) {
    return this.askGemma<FichaResult>(
      fichaPrompt(tipo, especie, photo !== null),
      fichaSchema(tipo),
      photo,
    );
  }

  // especies de planta posibles, de más a menos probable. [] si no reconoce ninguna o si
  // el servicio falla: en ese caso alcanza con lo que diga Gemma.
  private async askPlantNet(photo: AiPhoto): Promise<Candidate[]> {
    if (!PLANTNET_FORMATS.includes(photo.mimeType)) return [];

    const form = new FormData();
    form.append(
      'images',
      new Blob([new Uint8Array(photo.data)], { type: photo.mimeType }),
      'foto',
    );
    form.append('organs', 'auto');
    const query = new URLSearchParams({
      lang: 'es',
      'nb-results': String(MAX_CANDIDATES),
      'api-key': this.plantNetKey,
    });

    try {
      const response = await fetch(
        `https://my-api.plantnet.org/v2/identify/all?${query}`,
        {
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      // 404 = "no es una planta que conozca".
      if (response.status === 404) return [];
      if (!response.ok) throw new Error(`respondió ${response.status}`);

      const { results = [] } = (await response.json()) as PlantNetResponse;
      return results.map(({ score, species }) => ({
        nombreCientifico: species.scientificNameWithoutAuthor,
        nombreComun:
          species.commonNames?.join(', ') ||
          species.scientificNameWithoutAuthor,
        nombresComunes: species.commonNames,
        familia: species.family?.scientificNameWithoutAuthor,
        probabilidad: Math.round(score * 100),
      }));
    } catch (error) {
      // solo el mensaje: la clave va en la dirección y no tiene que llegar a los logs.
      console.error('Pl@ntNet falló:', (error as Error).message);
      return [];
    }
  }

  private async askGemma<T>(
    prompt: string,
    schema: JsonSchema,
    photo: AiPhoto | null,
  ): Promise<T> {
    // el formato va escrito en la pregunta: con response_format las respuestas largas
    // llegan cortadas.
    const text = `${prompt} Respondé SOLO con un JSON válido que cumpla este esquema: ${JSON.stringify(schema)}`;
    const content = [
      { type: 'text', text },
      ...(photo
        ? [
            {
              type: 'image_url',
              image_url: {
                url: `data:${photo.mimeType};base64,${photo.data.toString('base64')}`,
              },
            },
          ]
        : []),
    ];

    // si la respuesta viene mal armada, un segundo intento suele alcanzar.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${this.cloudflareAccount}/ai/run/${GEMMA_MODEL}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.cloudflareToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messages: [{ role: 'user', content }],
            max_tokens: 1500,
            chat_template_kwargs: { enable_thinking: false },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (!response.ok) {
        throw new Error(`Cloudflare respondió ${response.status}`);
      }

      const body = (await response.json()) as CloudflareResponse;
      const parsed = parseJson(body.result?.choices?.[0]?.message?.content);
      if (matchesSchema(schema, parsed)) return parsed as T;
    }
    throw new Error('Gemma no respondió con el formato pedido');
  }
}

// en las pruebas, Pl@ntNet acertó desde 37% y se equivocó con 22%: por debajo de 30 la app
// dice "Podría ser…".
function confianza(probabilidad: number | null): string {
  if (probabilidad === null) return 'medio';
  if (probabilidad >= 50) return 'alto';
  return probabilidad >= 30 ? 'medio' : 'bajo';
}

function identifiedFichaSchema(tipo: 'planta' | 'animal'): JsonSchema {
  const base = fichaSchema(tipo);
  return {
    ...base,
    properties: {
      nombreComun: texto,
      ...base.properties,
      alternativas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            nombreCientifico: texto,
            nombreComun: texto,
            diferencia: texto,
          },
          required: ['nombreCientifico', 'nombreComun', 'diferencia'],
        },
      },
    },
    required: ['nombreComun', ...base.required, 'alternativas'],
  };
}

const normalizar = (nombre: string) =>
  nombre.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

// el nombre de una alternativa, distinto de los que ya se usaron (y lo anota como usado).
// A varias especies parecidas les dicen igual ("Costilla de Adán"), y en la app no se
// distinguirían. Si no queda otro nombre común, va el científico.
function nombreSinRepetir(
  especie: Candidate,
  nombreDeGemma: string | undefined,
  usados: Set<string>,
): string {
  const nombre =
    [nombreDeGemma, ...(especie.nombresComunes ?? [])].find(
      (n) => n?.trim() && !usados.has(normalizar(n)),
    ) ?? especie.nombreCientifico;
  usados.add(normalizar(nombre));
  return nombre;
}

// Gemma a veces envuelve el JSON en ```json … ```.
function parseJson(content?: string | null): unknown {
  if (!content) return undefined;
  try {
    return JSON.parse(
      content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1),
    );
  } catch {
    return undefined;
  }
}

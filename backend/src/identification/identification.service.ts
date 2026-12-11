import {
  Injectable,
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI, ResponseSchema } from '@google/generative-ai';
import { Identification } from './entities/identification.entity';
import { Diagnosis } from './entities/diagnosis.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import {
  DETALLES_ANIMAL_SCHEMA,
  DETALLES_PLANTA_SCHEMA,
  type DetallesAnimal,
  type DetallesPlanta,
  type IdentificationDetalles,
} from './identification-detalles';

// formatos de foto que se guardan en disco. Otros tipos (ej: svg) se identifican igual,
// pero no se guardan: servirlos de vuelta podría ser inseguro.
const STORABLE_IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

// la interfaz IdentificationResult define la estructura de los datos que se esperan recibir del modelo de IA generativa.
// Esta interfaz asegura que los datos tengan el formato correcto antes de ser guardados en la base de datos.
export interface IdentificationResult {
  tipo: 'planta' | 'animal' | 'desconocido';
  nombreComun: string;
  nombreCientifico: string;
  familia: string;
  descripcion: string;
  nivelConfianza: string;
  // opcionales: Gemini completa solo el que corresponde al tipo.
  detallesPlanta?: DetallesPlanta;
  detallesAnimal?: DetallesAnimal;
}

// respuesta de Gemini al diagnosticar una planta ya identificada.
interface DiagnosisResult {
  estado: 'sana' | 'problema' | 'no_determinado';
  problema: string;
  causa: string;
  tratamiento: string;
  urgencia: 'baja' | 'media' | 'alta';
}

// los esquemas se escriben como JSON plano (lo que recibe Gemini). Los tipos del SDK
// exigen `format: 'enum'` en los strings con enum, que Gemini no necesita; por eso el cast.
const DIAGNOSIS_SCHEMA = {
  type: 'object',
  properties: {
    estado: { type: 'string', enum: ['sana', 'problema', 'no_determinado'] },
    problema: { type: 'string' },
    causa: { type: 'string' },
    tratamiento: { type: 'string' },
    urgencia: { type: 'string', enum: ['baja', 'media', 'alta'] },
  },
  required: ['estado', 'problema', 'causa', 'tratamiento', 'urgencia'],
} as unknown as ResponseSchema;

// el servicio de identificación es responsable de manejar la lógica relacionada con las identificaciones, incluyendo la comunicación con el modelo de IA generativa y la interacción con la base de datos.
@Injectable()
export class IdentificationService {
  private readonly genAI: GoogleGenerativeAI;
  // timestamps (ms) de las últimas llamadas a Gemini, para el cupo por minuto.
  // vive en memoria del proceso: alcanza para un proyecto personal de un solo backend.
  private geminiCallTimestamps: number[] = [];
  // carpeta donde se guardan las fotos subidas (configurable con UPLOADS_DIR).
  readonly uploadsDir: string;

  // el constructor del servicio de identificación inyecta el ConfigService para acceder a las variables de entorno y el repositorio de identificaciones para interactuar con la base de datos.
  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Identification)
    private readonly identificationRepository: Repository<Identification>,
    @InjectRepository(Diagnosis)
    private readonly diagnosisRepository: Repository<Diagnosis>,
  ) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    this.genAI = new GoogleGenerativeAI(apiKey as string);
    this.uploadsDir = resolve(
      this.configService.get<string>('UPLOADS_DIR') ?? 'uploads',
    );
  }

  // corta ANTES de llamar a Gemini si nos acercamos al free tier (diario o por minuto),
  // dejando margen bajo los límites reales documentados por Google.
  private async ensureWithinGeminiFreeTier(): Promise<void> {
    const dailyLimit = Number(
      this.configService.get<string>('GEMINI_DAILY_LIMIT') ?? 800,
    );
    const rpmLimit = Number(
      this.configService.get<string>('GEMINI_RPM_LIMIT') ?? 8,
    );

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    // cada identificación y cada diagnóstico es una llamada a Gemini: suman juntos al mismo tope.
    const today = { createdAt: Between(startOfDay, endOfDay) };
    const [identificationsToday, diagnosesToday] = await Promise.all([
      this.identificationRepository.count({
        where: today,
        // incluye las borradas: borrar del historial no devuelve cupo de Gemini.
        withDeleted: true,
      }),
      this.diagnosisRepository.count({ where: today }),
    ]);
    const todayCount = identificationsToday + diagnosesToday;

    if (todayCount >= dailyLimit) {
      throw new HttpException(
        'Se alcanzó el límite diario de consultas. Probá de nuevo mañana.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const now = Date.now();
    this.geminiCallTimestamps = this.geminiCallTimestamps.filter(
      (ts) => now - ts < 60_000,
    );

    if (this.geminiCallTimestamps.length >= rpmLimit) {
      throw new HttpException(
        'Demasiadas consultas en poco tiempo. Esperá un minuto y probá de nuevo.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    this.geminiCallTimestamps.push(now);
  }

  // el método identify recibe una imagen, la procesa utilizando el modelo de IA generativa y guarda el resultado en la base de datos.
  async identify(
    imageBuffer: Buffer,
    mimeType: string,
    userId: string,
  ): Promise<Identification> {
    // corta acá si estamos cerca del free tier de Gemini, antes de gastar una llamada real.
    await this.ensureWithinGeminiFreeTier();

    // se configura el modelo de IA generativa con el tipo de respuesta esperada y el esquema de la respuesta. Esto asegura que los datos recibidos del modelo tengan el formato correcto.
    const model = this.genAI.getGenerativeModel({
      model: 'gemini-3.1-flash-lite',
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'object',
          properties: {
            tipo: { type: 'string', enum: ['planta', 'animal', 'desconocido'] },
            nombreComun: { type: 'string' },
            nombreCientifico: { type: 'string' },
            familia: { type: 'string' },
            descripcion: { type: 'string' },
            nivelConfianza: { type: 'string', enum: ['alto', 'medio', 'bajo'] },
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
          ],
        } as unknown as ResponseSchema,
      },
    });

    // se define el prompt que se enviará al modelo de IA generativa. Este prompt indica al modelo que analice la imagen y determine si muestra una planta, un animal o si es desconocido, y que proporcione una descripción breve.
    const prompt = [
      'Analizá la imagen y determiná si muestra una planta o un animal. Si no es ninguna de las dos cosas, usá "desconocido", completá el resto con "No determinado" y no incluyas detallesPlanta ni detallesAnimal. La descripción debe tener máximo 2 oraciones.',
      'Si es una planta, completá detallesPlanta (y no detallesAnimal): origen en una oración (de qué región es nativa y en qué ambiente crece); cuidados prácticos y breves (riego, luz, temperatura y un consejo); salud según lo que SE VE en la foto (hojas amarillas, manchas, plagas, etc.): si no se ve ningún problema usá "sana", si la foto no permite evaluarlo usá "no_determinado", y en problema y tratamiento escribí una oración corta (o "Ninguno" si está sana); y si es tóxica para personas o mascotas.',
      'Si es un animal, completá detallesAnimal (y no detallesPlanta): hábitat y alimentación en una oración cada uno, y su peligrosidad para las personas con qué hacer si te lo cruzás.',
      'Respondé todo en español, en textos cortos.',
    ].join(' ');
    // se prepara la imagen para ser enviada al modelo de IA generativa, convirtiéndola a base64 y especificando su tipo MIME.
    const imagePart = {
      inlineData: {
        data: imageBuffer.toString('base64'),
        mimeType,
      },
    };

    // se envía el prompt y la imagen al modelo de IA generativa y se espera la respuesta. La respuesta se parsea a un objeto IdentificationResult.
    try {
      const result = await model.generateContent([prompt, imagePart]);
      const parsed = JSON.parse(result.response.text()) as IdentificationResult;

      // la foto se guarda recién cuando Gemini respondió bien, para no dejar archivos huérfanos.
      const imageFile = await this.storeImage(imageBuffer, mimeType);

      const { detallesPlanta, detallesAnimal, ...identificacion } = parsed;

      const newIdentification = this.identificationRepository.create({
        ...identificacion,
        detalles: this.pickDetalles(
          parsed.tipo,
          detallesPlanta,
          detallesAnimal,
        ),
        imageFile,
        userId,
      });

      try {
        return await this.identificationRepository.save(newIdentification);
      } catch (saveError) {
        if (imageFile) {
          await unlink(join(this.uploadsDir, imageFile)).catch(() => {});
        }
        throw saveError;
      }
    } catch (error) {
      console.error('Error en identificación:', error);
      throw new BadGatewayException(
        'Error al procesar la imagen con el servicio de identificación',
      );
    }
  }

  // diagnostica una planta YA identificada a partir de una foto de cerca de la parte afectada.
  // Como ya sabemos qué planta es, se lo decimos a Gemini para que el diagnóstico sea más preciso.
  async diagnose(
    identificationId: string,
    imageBuffer: Buffer,
    mimeType: string,
    userId: string,
  ): Promise<Diagnosis> {
    const planta = await this.getOne(identificationId, userId);

    if (planta.tipo !== 'planta') {
      throw new BadRequestException('Solo se pueden diagnosticar plantas');
    }

    // mismo control que identify: corta antes de gastar una llamada real a Gemini.
    await this.ensureWithinGeminiFreeTier();

    const model = this.genAI.getGenerativeModel({
      model: 'gemini-3.1-flash-lite',
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: DIAGNOSIS_SCHEMA,
      },
    });

    const prompt = [
      `Esta planta es ${planta.nombreComun} (${planta.nombreCientifico}). La foto muestra de cerca una parte de la planta.`,
      'Diagnosticá su salud según lo que SE VE en la foto (hojas amarillas o marrones, manchas, puntas secas, plagas, hongos, podredumbre, etc.) teniendo en cuenta los problemas típicos de esta especie.',
      'Si no se ve ningún problema usá estado "sana" y en problema, causa y tratamiento poné una oración breve (ej: "Ninguno"). Si la foto no permite evaluarla (borrosa, lejos, no se ve la planta) usá "no_determinado" y en tratamiento explicá qué foto sacar.',
      'problema: nombre corto del problema. causa: la causa más probable en una o dos oraciones. tratamiento: qué hacer, en pasos concretos y breves. urgencia: "alta" si la planta puede morir pronto o la plaga se contagia, "media" si conviene actuar esta semana, "baja" si no es grave.',
      'Respondé todo en español.',
    ].join(' ');

    try {
      const result = await model.generateContent([
        prompt,
        { inlineData: { data: imageBuffer.toString('base64'), mimeType } },
      ]);
      const parsed = JSON.parse(result.response.text()) as DiagnosisResult;

      const imageFile = await this.storeImage(imageBuffer, mimeType);

      const diagnosis = this.diagnosisRepository.create({
        ...parsed,
        identificationId,
        userId,
        imageFile,
      });

      try {
        return await this.diagnosisRepository.save(diagnosis);
      } catch (saveError) {
        if (imageFile) {
          await unlink(join(this.uploadsDir, imageFile)).catch(() => {});
        }
        throw saveError;
      }
    } catch (error) {
      console.error('Error en diagnóstico:', error);
      throw new BadGatewayException(
        'Error al procesar la imagen con el servicio de diagnóstico',
      );
    }
  }

  // diagnósticos de una planta del usuario, del más nuevo al más viejo.
  async getDiagnoses(
    identificationId: string,
    userId: string,
  ): Promise<Diagnosis[]> {
    // verifica que la planta exista y sea del usuario (404 si no).
    await this.getOne(identificationId, userId);

    return this.diagnosisRepository.find({
      where: { identificationId, userId },
      order: { createdAt: 'DESC' },
    });
  }

  // nombre del archivo de la foto de un diagnóstico del usuario, o 404.
  async getDiagnosisImageFile(id: string, userId: string): Promise<string> {
    const found = await this.diagnosisRepository.findOne({
      where: { id, userId },
    });

    if (!found?.imageFile) {
      throw new NotFoundException('Foto no encontrada');
    }

    return found.imageFile;
  }

  // se queda solo con el bloque de detalles que corresponde al tipo (Gemini podría mandar los dos).
  private pickDetalles(
    tipo: IdentificationResult['tipo'],
    detallesPlanta?: DetallesPlanta,
    detallesAnimal?: DetallesAnimal,
  ): IdentificationDetalles | null {
    if (tipo === 'planta' && detallesPlanta) {
      return { planta: detallesPlanta };
    }
    if (tipo === 'animal' && detallesAnimal) {
      return { animal: detallesAnimal };
    }
    return null;
  }

  // guarda la foto en la carpeta de uploads y devuelve el nombre del archivo, o null si el formato no se guarda.
  private async storeImage(
    imageBuffer: Buffer,
    mimeType: string,
  ): Promise<string | null> {
    const extension = STORABLE_IMAGE_EXTENSIONS[mimeType];
    if (!extension) {
      return null;
    }

    const fileName = `${randomUUID()}.${extension}`;
    await mkdir(this.uploadsDir, { recursive: true });
    await writeFile(join(this.uploadsDir, fileName), imageBuffer);
    return fileName;
  }

  // devuelve el nombre del archivo de la foto de una identificación del usuario, o 404 si no tiene foto.
  async getImageFile(id: string, userId: string): Promise<string> {
    const found = await this.getOne(id, userId);

    if (!found.imageFile) {
      throw new NotFoundException('Esta identificación no tiene foto');
    }

    return found.imageFile;
  }

  // el método getHistory recupera el historial de identificaciones de un usuario, opcionalmente filtrando por tipo de identificación.
  async getHistory(userId: string, tipo?: string): Promise<Identification[]> {
    const where: { userId: string; tipo?: string } = { userId };

    if (tipo) {
      where.tipo = tipo;
    }

    return this.identificationRepository.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  // el método getOne devuelve una identificación del usuario, o 404 si no existe o no es suya.
  async getOne(id: string, userId: string): Promise<Identification> {
    const found = await this.identificationRepository.findOne({
      where: { id, userId },
    });

    if (!found) {
      throw new NotFoundException('Identificación no encontrada');
    }

    return found;
  }

  // el método remove oculta una identificación del historial (borrado lógico). Solo el dueño puede borrarla.
  async remove(id: string, userId: string): Promise<void> {
    const result = await this.identificationRepository.softDelete({
      id,
      userId,
    });

    if (!result.affected) {
      throw new NotFoundException('Identificación no encontrada');
    }
  }
}

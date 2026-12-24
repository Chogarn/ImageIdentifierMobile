import {
  Injectable,
  Logger,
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
import type { UpdateIdentificationDto } from './dto/update-identification.dto';
import { Correction } from './entities/correction.entity';
import { DeletedAccountUsage } from './entities/deleted-account-usage.entity';
import { User } from '../users/entities/user.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import {
  ALTERNATIVAS_SCHEMA,
  DETALLES_ANIMAL_SCHEMA,
  DETALLES_PLANTA_SCHEMA,
  clampProbabilidad,
  sanitizeAlternativas,
  type Alternativa,
  type DetallesAnimal,
  type DetallesPlanta,
  type IdentificationDetalles,
} from './identification-detalles';

// formatos de foto que se guardan en disco. El controller ya rechaza todo lo que no sea uno
// de estos (mirando los bytes, ver image-type.ts); esto queda como segunda barrera.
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
  probabilidad?: number;
  alternativas?: unknown;
  // opcionales: Gemini completa solo el que corresponde al tipo.
  detallesPlanta?: DetallesPlanta;
  detallesAnimal?: DetallesAnimal;
}

// respuesta de Gemini al pedirle la ficha de una alternativa que eligió el usuario.
interface FichaResult {
  familia: string;
  descripcion: string;
  detallesPlanta?: DetallesPlanta;
  detallesAnimal?: DetallesAnimal;
}

// instrucciones de las fichas, compartidas por identify y chooseAlternative.
const PROMPT_DETALLES_PLANTA =
  'completá detallesPlanta (y no detallesAnimal): origen en una oración (de qué región es nativa y en qué ambiente crece); cuidados prácticos y breves (riego, luz, temperatura y un consejo), y en diasRiego un número entero de cada cuántos días regarla en interior en condiciones normales (entre 1 y 30); salud según lo que SE VE en la foto (hojas amarillas, manchas, plagas, etc.): si no se ve ningún problema usá "sana", si la foto no permite evaluarlo usá "no_determinado", y en problema y tratamiento escribí una oración corta (o "Ninguno" si está sana); y si es tóxica para personas o mascotas.';
const PROMPT_DETALLES_ANIMAL =
  'completá detallesAnimal (y no detallesPlanta): hábitat y alimentación en una oración cada uno, y su peligrosidad para las personas con qué hacer si te lo cruzás.';

const MODEL_NAME = 'gemini-3.1-flash-lite';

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
  private readonly logger = new Logger(IdentificationService.name);

  // el constructor del servicio de identificación inyecta el ConfigService para acceder a las variables de entorno y el repositorio de identificaciones para interactuar con la base de datos.
  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Identification)
    private readonly identificationRepository: Repository<Identification>,
    @InjectRepository(Diagnosis)
    private readonly diagnosisRepository: Repository<Diagnosis>,
    @InjectRepository(Correction)
    private readonly correctionRepository: Repository<Correction>,
    @InjectRepository(DeletedAccountUsage)
    private readonly deletedAccountUsageRepository: Repository<DeletedAccountUsage>,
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

    // cada identificación, diagnóstico y corrección es una llamada a Gemini: suman juntos al mismo tope.
    const today = { createdAt: Between(startOfDay, endOfDay) };
    const counts = await Promise.all([
      this.identificationRepository.count({
        where: today,
        // incluye las borradas: borrar del historial no devuelve cupo de Gemini.
        withDeleted: true,
      }),
      this.diagnosisRepository.count({ where: today }),
      this.correctionRepository.count({ where: today }),
      // las de cuentas que ya no existen.
      this.deletedAccountUsageRepository.count({ where: today }),
    ]);
    const todayCount = counts.reduce((total, count) => total + count, 0);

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

  // borra al usuario con todo lo suyo, fotos incluidas. No se puede deshacer.
  // De sus llamadas a Gemini queda solo la fecha, para que el tope diario siga contándolas.
  async deleteUserAndData(userId: string): Promise<void> {
    const files = await this.identificationRepository.manager.transaction(
      async (manager) => {
        // con el usuario bloqueado no puede entrar una foto nueva mientras se borra.
        await manager.findOne(User, {
          where: { id: userId },
          lock: { mode: 'pessimistic_write' },
        });

        const identifications = await manager.find(Identification, {
          select: { id: true, imageFile: true },
          where: { userId },
          withDeleted: true,
        });
        const diagnoses = await manager.find(Diagnosis, {
          select: { id: true, imageFile: true },
          where: { userId },
        });

        // el tope mira solo el día de hoy: con dos días sobra, y no se guarda de más.
        // userId es uuid en identifications y texto en las otras dos.
        await manager.query(
          `INSERT INTO deleted_account_usage ("createdAt")
           SELECT u."createdAt" FROM (
             SELECT "userId"::text, "createdAt" FROM identifications
             UNION ALL SELECT "userId", "createdAt" FROM diagnoses
             UNION ALL SELECT "userId", "createdAt" FROM corrections
           ) u
           WHERE u."userId" = $1 AND u."createdAt" > now() - interval '2 days'`,
          [userId],
        );

        // las correcciones no tienen clave foránea. Lo demás (identificaciones,
        // diagnósticos, jardín y riegos) se borra en cascada con el usuario.
        await manager.delete(Correction, { userId });
        await manager.delete(User, { id: userId });

        return [...identifications, ...diagnoses].map((row) => row.imageFile);
      },
    );

    // recién con la base confirmada: si la transacción fallara, las fotos siguen estando.
    for (const file of files) {
      if (!file) continue;
      await unlink(join(this.uploadsDir, file)).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') {
            this.logger.error(`No se pudo borrar la foto ${file}`, error.stack);
          }
        },
      );
    }
  }

  // el método identify recibe una imagen, la procesa utilizando el modelo de IA generativa y guarda el resultado en la base de datos.
  async identify(
    imageBuffer: Buffer,
    mimeType: string,
    userId: string,
    location: { latitude: number; longitude: number } | null = null,
  ): Promise<Identification> {
    // corta acá si estamos cerca del free tier de Gemini, antes de gastar una llamada real.
    await this.ensureWithinGeminiFreeTier();

    // se configura el modelo de IA generativa con el tipo de respuesta esperada y el esquema de la respuesta. Esto asegura que los datos recibidos del modelo tengan el formato correcto.
    const model = this.genAI.getGenerativeModel({
      model: MODEL_NAME,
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
        } as unknown as ResponseSchema,
      },
    });

    // se define el prompt que se enviará al modelo de IA generativa. Este prompt indica al modelo que analice la imagen y determine si muestra una planta, un animal o si es desconocido, y que proporcione una descripción breve.
    const prompt = [
      'Analizá la imagen y determiná si muestra una planta o un animal. Si no es ninguna de las dos cosas, usá "desconocido", completá el resto con "No determinado", probabilidad 0, alternativas vacío y no incluyas detallesPlanta ni detallesAnimal. La descripción debe tener máximo 2 oraciones.',
      'nombreComun (también en cada alternativa): el nombre popular en español con el que se la conoce en Argentina o Latinoamérica (por ejemplo "Costilla de Adán", no "Monstera deliciosa"); nunca repitas el nombre científico. Solo si de verdad no tiene nombre común en español, usá el más difundido en otro idioma.',
      'probabilidad: número entero de 0 a 100 de qué tan seguro estás de la especie.',
      'alternativas: hasta 2 especies del mismo tipo con las que esta foto se podría confundir, cada una con su probabilidad (entero de 0 a 100; la suma con la principal no debe pasar de 100) y en diferencia una oración de cómo distinguirla de la principal. Si estás muy seguro, puede ir vacío.',
      `Si es una planta, ${PROMPT_DETALLES_PLANTA}`,
      `Si es un animal, ${PROMPT_DETALLES_ANIMAL}`,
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

      const {
        detallesPlanta,
        detallesAnimal,
        probabilidad,
        alternativas,
        ...identificacion
      } = parsed;
      const isUnknown = parsed.tipo === 'desconocido';

      const newIdentification = this.identificationRepository.create({
        ...identificacion,
        probabilidad: isUnknown ? null : clampProbabilidad(probabilidad),
        alternativas: isUnknown
          ? []
          : sanitizeAlternativas(alternativas, parsed.nombreCientifico),
        detalles: this.pickDetalles(
          parsed.tipo,
          detallesPlanta,
          detallesAnimal,
        ),
        imageFile,
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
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
      model: MODEL_NAME,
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

  // el usuario dice "no es esta, es la otra": la alternativa elegida pasa a ser la principal
  // y la principal queda como alternativa (con su ficha guardada, así volver es gratis).
  // Solo se llama a Gemini si la alternativa todavía no tiene ficha; esa llamada deja
  // una fila en `corrections` para que cuente en el tope diario.
  async chooseAlternative(
    id: string,
    index: number,
    userId: string,
  ): Promise<Identification> {
    const item = await this.getOne(id, userId);
    const alternativas = item.alternativas ?? [];
    const elegida = alternativas[index];

    if (item.tipo !== 'planta' && item.tipo !== 'animal') {
      throw new BadRequestException('Esta identificación no tiene opciones');
    }
    if (!elegida) {
      throw new BadRequestException('Esa opción no existe');
    }

    let ficha: Pick<Alternativa, 'familia' | 'descripcion' | 'detalles'>;
    if (elegida.familia && elegida.descripcion) {
      ficha = elegida;
    } else {
      await this.ensureWithinGeminiFreeTier();
      ficha = await this.fetchFicha(item, elegida);
      await this.correctionRepository.save(
        this.correctionRepository.create({ identificationId: id, userId }),
      );
    }

    const anterior: Alternativa = {
      nombreComun: item.nombreComun,
      nombreCientifico: item.nombreCientifico,
      probabilidad: item.probabilidad ?? 0,
      // la frase compara las dos especies, así que sirve igual del otro lado.
      diferencia: elegida.diferencia,
      familia: item.familia,
      descripcion: item.descripcion,
      detalles: item.detalles,
    };

    item.nombreComun = elegida.nombreComun;
    item.nombreCientifico = elegida.nombreCientifico;
    item.familia = ficha.familia ?? item.familia;
    item.descripcion = ficha.descripcion ?? item.descripcion;
    item.detalles = ficha.detalles ?? null;
    item.probabilidad = elegida.probabilidad;
    item.alternativas = [
      ...alternativas.filter((_, i) => i !== index),
      anterior,
    ].sort((a, b) => b.probabilidad - a.probabilidad);
    item.corregida = true;

    return this.identificationRepository.save(item);
  }

  // pide a Gemini familia, descripción y ficha de una especie que eligió el usuario.
  // Se le manda la misma foto (si está guardada) para que la salud se base en lo que se ve.
  private async fetchFicha(
    item: Identification,
    elegida: Alternativa,
  ): Promise<Pick<Alternativa, 'familia' | 'descripcion' | 'detalles'>> {
    const esPlanta = item.tipo === 'planta';
    const detallesKey = esPlanta ? 'detallesPlanta' : 'detallesAnimal';

    const model = this.genAI.getGenerativeModel({
      model: MODEL_NAME,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'object',
          properties: {
            familia: { type: 'string' },
            descripcion: { type: 'string' },
            [detallesKey]: esPlanta
              ? DETALLES_PLANTA_SCHEMA
              : DETALLES_ANIMAL_SCHEMA,
          },
          required: ['familia', 'descripcion', detallesKey],
        } as unknown as ResponseSchema,
      },
    });

    const imagePart = await this.readStoredImage(item.imageFile);
    const prompt = [
      `El usuario indica que ${imagePart ? 'esta foto muestra' : 'su identificación es'} ${esPlanta ? 'la planta' : 'el animal'} ${elegida.nombreComun} (${elegida.nombreCientifico}). Tomalo como cierto.`,
      'Completá familia y una descripción de máximo 2 oraciones, y',
      esPlanta ? PROMPT_DETALLES_PLANTA : PROMPT_DETALLES_ANIMAL,
      imagePart
        ? ''
        : 'No hay foto: en salud usá "no_determinado" si corresponde.',
      'Respondé todo en español, en textos cortos.',
    ].join(' ');

    try {
      const result = await model.generateContent(
        imagePart ? [prompt, imagePart] : [prompt],
      );
      const parsed = JSON.parse(result.response.text()) as FichaResult;

      return {
        familia: parsed.familia,
        descripcion: parsed.descripcion,
        detalles: this.pickDetalles(
          item.tipo as IdentificationResult['tipo'],
          parsed.detallesPlanta,
          parsed.detallesAnimal,
        ),
      };
    } catch (error) {
      console.error('Error al pedir la ficha de una alternativa:', error);
      throw new BadGatewayException(
        'No pudimos traer la información de esa especie',
      );
    }
  }

  // lee una foto guardada para volver a mandarla a Gemini. null si no hay o no se puede leer.
  private async readStoredImage(imageFile: string | null) {
    if (!imageFile) return null;

    const extension = imageFile.split('.').pop() ?? '';
    const mimeType = Object.keys(STORABLE_IMAGE_EXTENSIONS).find(
      (key) => STORABLE_IMAGE_EXTENSIONS[key] === extension,
    );
    if (!mimeType) return null;

    try {
      const data = await readFile(join(this.uploadsDir, imageFile));
      return { inlineData: { data: data.toString('base64'), mimeType } };
    } catch {
      return null;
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

  // el último diagnóstico de cada planta del usuario (una fila por planta). Solo lee la base.
  async getLatestDiagnoses(userId: string): Promise<Diagnosis[]> {
    return this.diagnosisRepository
      .createQueryBuilder('diagnosis')
      .distinctOn(['diagnosis.identificationId'])
      .where('diagnosis.userId = :userId', { userId })
      .orderBy('diagnosis.identificationId')
      .addOrderBy('diagnosis.createdAt', 'DESC')
      .getMany();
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

  // guarda lo que el usuario cambió: apodo, notas o favorita. Lo que no viene en el pedido queda como estaba.
  async update(
    id: string,
    userId: string,
    dto: UpdateIdentificationDto,
  ): Promise<Identification> {
    const item = await this.getOne(id, userId);

    if (dto.apodo !== undefined) item.apodo = dto.apodo;
    if (dto.notas !== undefined) item.notas = dto.notas;
    if (dto.favorita !== undefined) item.favorita = dto.favorita;

    return this.identificationRepository.save(item);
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

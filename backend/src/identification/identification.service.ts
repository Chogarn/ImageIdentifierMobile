import {
  Injectable,
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Identification } from './entities/identification.entity';
import { Diagnosis } from './entities/diagnosis.entity';
import type { UpdateIdentificationDto } from './dto/update-identification.dto';
import { Correction } from './entities/correction.entity';
import { DeletedAccountUsage } from './entities/deleted-account-usage.entity';
import { Photo } from './entities/photo.entity';
import { User } from '../users/entities/user.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, EntityManager, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import {
  clampProbabilidad,
  sanitizeAlternativas,
  type Alternativa,
  type DetallesAnimal,
  type DetallesPlanta,
  type IdentificationDetalles,
} from './identification-detalles';
import {
  SpeciesAi,
  type AiPhoto,
  type IdentificationResult,
} from './ai/species-ai';

// formatos de foto que se guardan. El controller ya rechaza todo lo que no sea uno
// de estos (mirando los bytes, ver image-type.ts); esto queda como segunda barrera.
const STORABLE_IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

// el servicio de identificación es responsable de manejar la lógica relacionada con las identificaciones, incluyendo la comunicación con el modelo de IA generativa y la interacción con la base de datos.
@Injectable()
export class IdentificationService {
  // timestamps (ms) de las últimas consultas a la IA, para el cupo por minuto.
  // vive en memoria del proceso: alcanza para un proyecto personal de un solo backend.
  private aiCallTimestamps: number[] = [];

  constructor(
    private readonly ai: SpeciesAi,
    @InjectRepository(Identification)
    private readonly identificationRepository: Repository<Identification>,
    @InjectRepository(Diagnosis)
    private readonly diagnosisRepository: Repository<Diagnosis>,
    @InjectRepository(Correction)
    private readonly correctionRepository: Repository<Correction>,
    @InjectRepository(DeletedAccountUsage)
    private readonly deletedAccountUsageRepository: Repository<DeletedAccountUsage>,
    @InjectRepository(Photo)
    private readonly photoRepository: Repository<Photo>,
  ) {}

  // corta ANTES de llamar a la IA si nos acercamos al cupo gratis (diario o por minuto).
  // Cada IA trae sus topes, con margen bajo los límites reales.
  private async ensureWithinFreeTier(): Promise<void> {
    const { dailyLimit, rpmLimit } = this.ai;

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    // cada identificación, diagnóstico y corrección es una consulta a la IA: suman juntos al mismo tope.
    const today = { createdAt: Between(startOfDay, endOfDay) };
    const counts = await Promise.all([
      this.identificationRepository.count({
        where: today,
        // incluye las borradas: borrar del historial no devuelve cupo.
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
    this.aiCallTimestamps = this.aiCallTimestamps.filter(
      (ts) => now - ts < 60_000,
    );

    if (this.aiCallTimestamps.length >= rpmLimit) {
      throw new HttpException(
        'Demasiadas consultas en poco tiempo. Esperá un minuto y probá de nuevo.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    this.aiCallTimestamps.push(now);
  }

  // borra al usuario con todo lo suyo, fotos incluidas. No se puede deshacer.
  // De sus consultas a la IA queda solo la fecha, para que el tope diario siga contándolas.
  async deleteUserAndData(userId: string): Promise<void> {
    await this.identificationRepository.manager.transaction(async (manager) => {
      // con el usuario bloqueado no puede entrar una foto nueva mientras se borra.
      await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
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
      // diagnósticos, fotos, jardín y riegos) se borra en cascada con el usuario.
      await manager.delete(Correction, { userId });
      await manager.delete(User, { id: userId });
    });
  }

  // el método identify recibe una imagen, la procesa utilizando el modelo de IA generativa y guarda el resultado en la base de datos.
  async identify(
    imageBuffer: Buffer,
    mimeType: string,
    userId: string,
    location: { latitude: number; longitude: number } | null = null,
  ): Promise<Identification> {
    // corta acá si estamos cerca del cupo gratis, antes de gastar una consulta real.
    await this.ensureWithinFreeTier();

    try {
      const parsed = await this.ai.identify({ data: imageBuffer, mimeType });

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
        probabilidad:
          isUnknown || probabilidad == null
            ? null
            : clampProbabilidad(probabilidad),
        alternativas: isUnknown
          ? []
          : sanitizeAlternativas(alternativas, parsed.nombreCientifico),
        detalles: this.pickDetalles(
          parsed.tipo,
          detallesPlanta,
          detallesAnimal,
        ),
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
        userId,
      });

      // la foto y la fila se guardan juntas o no se guarda ninguna.
      return await this.identificationRepository.manager.transaction(
        async (manager) => {
          newIdentification.imageFile = await this.storeImage(
            manager,
            imageBuffer,
            mimeType,
            userId,
          );
          return manager.save(newIdentification);
        },
      );
    } catch (error) {
      console.error('Error en identificación:', error);
      throw new BadGatewayException(
        'Error al procesar la imagen con el servicio de identificación',
      );
    }
  }

  // diagnostica una planta YA identificada a partir de una foto de cerca de la parte afectada.
  // Como ya sabemos qué planta es, se lo decimos a la IA para que el diagnóstico sea más preciso.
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

    // mismo control que identify: corta antes de gastar una consulta real.
    await this.ensureWithinFreeTier();

    try {
      const parsed = await this.ai.diagnose(planta, {
        data: imageBuffer,
        mimeType,
      });

      const diagnosis = this.diagnosisRepository.create({
        ...parsed,
        identificationId,
        userId,
      });

      return await this.diagnosisRepository.manager.transaction(
        async (manager) => {
          diagnosis.imageFile = await this.storeImage(
            manager,
            imageBuffer,
            mimeType,
            userId,
          );
          return manager.save(diagnosis);
        },
      );
    } catch (error) {
      console.error('Error en diagnóstico:', error);
      throw new BadGatewayException(
        'Error al procesar la imagen con el servicio de diagnóstico',
      );
    }
  }

  // el usuario dice "no es esta, es la otra": la alternativa elegida pasa a ser la principal
  // y la principal queda como alternativa (con su ficha guardada, así volver es gratis).
  // Solo se consulta a la IA si la alternativa todavía no tiene ficha; esa llamada deja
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
      await this.ensureWithinFreeTier();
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

  // pide a la IA familia, descripción y ficha de una especie que eligió el usuario.
  // Se le manda la misma foto (si está guardada) para que la salud se base en lo que se ve.
  private async fetchFicha(
    item: Identification,
    elegida: Alternativa,
  ): Promise<Pick<Alternativa, 'familia' | 'descripcion' | 'detalles'>> {
    try {
      const parsed = await this.ai.describe(
        item.tipo as 'planta' | 'animal',
        elegida,
        await this.readStoredImage(item),
      );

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

  // lee una foto guardada para volver a mandarla a la IA. null si no hay.
  private async readStoredImage(item: Identification): Promise<AiPhoto | null> {
    if (!item.imageFile) return null;

    const photo = await this.photoRepository.findOne({
      where: { name: item.imageFile, userId: item.userId },
    });
    if (!photo) return null;

    return { data: photo.data, mimeType: photo.mimeType };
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

  // la foto de un diagnóstico del usuario, o 404.
  async getDiagnosisImage(id: string, userId: string): Promise<Photo> {
    const found = await this.diagnosisRepository.findOne({
      where: { id, userId },
    });

    return this.findPhoto(found?.imageFile, userId);
  }

  // se queda solo con el bloque de detalles que corresponde al tipo (la IA podría mandar los dos).
  private pickDetalles(
    tipo: IdentificationResult['tipo'],
    detallesPlanta?: DetallesPlanta | null,
    detallesAnimal?: DetallesAnimal | null,
  ): IdentificationDetalles | null {
    if (tipo === 'planta' && detallesPlanta) {
      return { planta: detallesPlanta };
    }
    if (tipo === 'animal' && detallesAnimal) {
      return { animal: detallesAnimal };
    }
    return null;
  }

  // guarda la foto en la tabla photos y devuelve su nombre, o null si el formato no se guarda.
  // Recibe el manager para entrar en la misma transacción que la fila que la usa.
  private async storeImage(
    manager: EntityManager,
    imageBuffer: Buffer,
    mimeType: string,
    userId: string,
  ): Promise<string | null> {
    const extension = STORABLE_IMAGE_EXTENSIONS[mimeType];
    if (!extension) {
      return null;
    }

    const name = `${randomUUID()}.${extension}`;
    await manager.insert(Photo, { name, mimeType, data: imageBuffer, userId });
    return name;
  }

  // la foto de una identificación del usuario, o 404 si no tiene.
  async getImage(id: string, userId: string): Promise<Photo> {
    const found = await this.getOne(id, userId);

    return this.findPhoto(found.imageFile, userId);
  }

  private async findPhoto(
    name: string | null | undefined,
    userId: string,
  ): Promise<Photo> {
    const photo = name
      ? await this.photoRepository.findOne({ where: { name, userId } })
      : null;

    if (!photo) {
      throw new NotFoundException('Foto no encontrada');
    }

    return photo;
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

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { GardenPlant } from './entities/garden-plant.entity';
import { Watering } from './entities/watering.entity';
import { Identification } from '../identification/entities/identification.entity';
import {
  CreateGardenPlantDto,
  UpdateGardenPlantDto,
  WaterGardenPlantDto,
} from './dto/garden-plant.dto';

const DEFAULT_INTERVAL_DAYS = 7;

// la sugerencia de Gemini, acotada a algo razonable. null si no hay (identificaciones viejas).
export function suggestedIntervalDays(item: Identification): number | null {
  const dias = item.detalles?.planta?.cuidados?.diasRiego;
  if (typeof dias !== 'number' || !Number.isFinite(dias)) return null;
  return Math.min(60, Math.max(1, Math.round(dias)));
}

@Injectable()
export class GardenService implements OnModuleInit {
  constructor(
    @InjectRepository(GardenPlant)
    private readonly gardenRepository: Repository<GardenPlant>,
    @InjectRepository(Identification)
    private readonly identificationRepository: Repository<Identification>,
  ) {}

  // las plantas agregadas antes de que existiera el historial arrancan con su último riego.
  async onModuleInit(): Promise<void> {
    await this.gardenRepository.query(
      `INSERT INTO waterings ("gardenPlantId", "wateredAt")
       SELECT g.id, g."lastWateredAt" FROM garden_plants g
       WHERE NOT EXISTS (
         SELECT 1 FROM waterings w WHERE w."gardenPlantId" = g.id
       )`,
    );
  }

  // las plantas del jardín del usuario, con el nombre de cada una (para los avisos) y sus
  // riegos, del más nuevo al más viejo.
  // Si borró la identificación, la planta deja de aparecer.
  async list(userId: string): Promise<GardenPlant[]> {
    return this.gardenRepository
      .createQueryBuilder('g')
      .innerJoin('g.identification', 'i')
      .addSelect(['i.id', 'i.nombreComun', 'i.nombreCientifico', 'i.apodo'])
      .leftJoin('g.waterings', 'w')
      .addSelect(['w.id', 'w.wateredAt'])
      .where('g.userId = :userId', { userId })
      .andWhere('i.deletedAt IS NULL')
      .orderBy('g.createdAt', 'ASC')
      .addOrderBy('w.wateredAt', 'DESC')
      .getMany();
  }

  async add(userId: string, dto: CreateGardenPlantDto): Promise<GardenPlant> {
    const item = await this.identificationRepository.findOne({
      where: { id: dto.identificationId, userId },
    });

    if (!item) {
      throw new NotFoundException('Identificación no encontrada');
    }

    if (item.tipo !== 'planta') {
      throw new BadRequestException('Solo se pueden agregar plantas al jardín');
    }

    const existing = await this.gardenRepository.findOne({
      where: { identificationId: item.id },
    });

    if (existing) {
      throw new ConflictException('Esta planta ya está en tu jardín');
    }

    const lastWateredAt = dto.lastWateredAt
      ? new Date(dto.lastWateredAt)
      : new Date();

    const plant = this.gardenRepository.create({
      identificationId: item.id,
      userId,
      intervalDays:
        dto.intervalDays ??
        suggestedIntervalDays(item) ??
        DEFAULT_INTERVAL_DAYS,
      lastWateredAt,
      waterings: [{ wateredAt: lastWateredAt }],
      reminderHour: dto.reminderHour ?? 9,
      reminderMinute: dto.reminderMinute ?? 0,
    });

    return this.gardenRepository.save(plant);
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateGardenPlantDto,
  ): Promise<GardenPlant> {
    const plant = await this.findOwn(id, userId);

    if (dto.intervalDays !== undefined) plant.intervalDays = dto.intervalDays;
    if (dto.reminderHour !== undefined) plant.reminderHour = dto.reminderHour;
    if (dto.reminderMinute !== undefined) {
      plant.reminderMinute = dto.reminderMinute;
    }

    return this.gardenRepository.save(plant);
  }

  // "Ya la regué": suma un riego ahora. Cuenta uno solo por día: si hoy ya estaba regada no
  // cambia nada y wateringId es null (no hay nada para deshacer).
  async water(
    id: string,
    userId: string,
    dto: WaterGardenPlantDto,
  ): Promise<{ wateringId: string | null }> {
    return this.changeWaterings(id, userId, async (manager, plant) => {
      if (plant.lastWateredAt >= new Date(dto.dayStart)) {
        return { wateringId: null };
      }

      const wateredAt = new Date();
      const watering = await manager.save(
        manager.create(Watering, { gardenPlantId: plant.id, wateredAt }),
      );
      plant.lastWateredAt = wateredAt;
      await manager.save(plant);
      return { wateringId: watering.id };
    });
  }

  // borra un riego ("Deshacer" o el tachito del historial). Si era el último, los avisos
  // vuelven a contar desde el anterior; por eso siempre tiene que quedar uno.
  async removeWatering(
    id: string,
    wateringId: string,
    userId: string,
  ): Promise<void> {
    await this.changeWaterings(id, userId, async (manager, plant) => {
      const waterings = await manager.find(Watering, {
        where: { gardenPlantId: plant.id },
        order: { wateredAt: 'DESC' },
      });
      const rest = waterings.filter((w) => w.id !== wateringId);

      if (rest.length === waterings.length) {
        throw new NotFoundException('Ese riego no está en el historial');
      }
      if (rest.length === 0) {
        throw new BadRequestException(
          'Es el único riego anotado: lo necesitamos para avisarte',
        );
      }

      await manager.delete(Watering, { id: wateringId });
      plant.lastWateredAt = rest[0].wateredAt;
      await manager.save(plant);
    });
  }

  async remove(id: string, userId: string): Promise<void> {
    const result = await this.gardenRepository.delete({ id, userId });

    if (!result.affected) {
      throw new NotFoundException('Esa planta no está en tu jardín');
    }
  }

  // el historial y lastWateredAt cambian juntos. La planta queda bloqueada mientras tanto,
  // así dos toques seguidos no suman dos riegos.
  private changeWaterings<T>(
    id: string,
    userId: string,
    change: (manager: EntityManager, plant: GardenPlant) => Promise<T>,
  ): Promise<T> {
    return this.gardenRepository.manager.transaction(async (manager) => {
      const plant = await manager.findOne(GardenPlant, {
        where: { id, userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!plant) {
        throw new NotFoundException('Esa planta no está en tu jardín');
      }

      return change(manager, plant);
    });
  }

  private async findOwn(id: string, userId: string): Promise<GardenPlant> {
    const plant = await this.gardenRepository.findOne({
      where: { id, userId },
    });

    if (!plant) {
      throw new NotFoundException('Esa planta no está en tu jardín');
    }

    return plant;
  }
}

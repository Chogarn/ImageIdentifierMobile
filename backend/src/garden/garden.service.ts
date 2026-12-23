import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GardenPlant } from './entities/garden-plant.entity';
import { Identification } from '../identification/entities/identification.entity';
import {
  CreateGardenPlantDto,
  UpdateGardenPlantDto,
} from './dto/garden-plant.dto';

const DEFAULT_INTERVAL_DAYS = 7;

// la sugerencia de Gemini, acotada a algo razonable. null si no hay (identificaciones viejas).
export function suggestedIntervalDays(item: Identification): number | null {
  const dias = item.detalles?.planta?.cuidados?.diasRiego;
  if (typeof dias !== 'number' || !Number.isFinite(dias)) return null;
  return Math.min(60, Math.max(1, Math.round(dias)));
}

@Injectable()
export class GardenService {
  constructor(
    @InjectRepository(GardenPlant)
    private readonly gardenRepository: Repository<GardenPlant>,
    @InjectRepository(Identification)
    private readonly identificationRepository: Repository<Identification>,
  ) {}

  // las plantas del jardín del usuario, con el nombre de cada una (para los avisos).
  // Si borró la identificación, la planta deja de aparecer.
  async list(userId: string): Promise<GardenPlant[]> {
    return this.gardenRepository
      .createQueryBuilder('g')
      .innerJoin('g.identification', 'i')
      .addSelect(['i.id', 'i.nombreComun', 'i.nombreCientifico', 'i.apodo'])
      .where('g.userId = :userId', { userId })
      .andWhere('i.deletedAt IS NULL')
      .orderBy('g.createdAt', 'ASC')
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

    const plant = this.gardenRepository.create({
      identificationId: item.id,
      userId,
      intervalDays:
        dto.intervalDays ??
        suggestedIntervalDays(item) ??
        DEFAULT_INTERVAL_DAYS,
      lastWateredAt: dto.lastWateredAt
        ? new Date(dto.lastWateredAt)
        : new Date(),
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
    if (dto.lastWateredAt !== undefined) {
      plant.lastWateredAt = new Date(dto.lastWateredAt);
    }
    if (dto.reminderHour !== undefined) plant.reminderHour = dto.reminderHour;
    if (dto.reminderMinute !== undefined) {
      plant.reminderMinute = dto.reminderMinute;
    }

    return this.gardenRepository.save(plant);
  }

  // "Ya la regué": el último riego pasa a ser ahora.
  async water(id: string, userId: string): Promise<GardenPlant> {
    const plant = await this.findOwn(id, userId);
    plant.lastWateredAt = new Date();
    return this.gardenRepository.save(plant);
  }

  async remove(id: string, userId: string): Promise<void> {
    const result = await this.gardenRepository.delete({ id, userId });

    if (!result.affected) {
      throw new NotFoundException('Esa planta no está en tu jardín');
    }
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

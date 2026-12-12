import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { GardenService, suggestedIntervalDays } from './garden.service';
import { GardenPlant } from './entities/garden-plant.entity';
import { Identification } from '../identification/entities/identification.entity';

const planta = (diasRiego?: number) =>
  ({
    id: 'ident-1',
    tipo: 'planta',
    detalles: { planta: { cuidados: { diasRiego } } },
  }) as unknown as Identification;

describe('GardenService', () => {
  let service: GardenService;
  const gardenRepository = {
    findOne: jest.fn(),
    create: jest.fn((x: Partial<GardenPlant>) => x),
    save: jest.fn((x: Partial<GardenPlant>) => Promise.resolve(x)),
    delete: jest.fn(),
  };
  const identificationRepository = { findOne: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GardenService,
        {
          provide: getRepositoryToken(GardenPlant),
          useValue: gardenRepository,
        },
        {
          provide: getRepositoryToken(Identification),
          useValue: identificationRepository,
        },
      ],
    }).compile();

    service = module.get<GardenService>(GardenService);
  });

  describe('suggestedIntervalDays', () => {
    it('usa la sugerencia de Gemini, acotada entre 1 y 60', () => {
      expect(suggestedIntervalDays(planta(5))).toBe(5);
      expect(suggestedIntervalDays(planta(0))).toBe(1);
      expect(suggestedIntervalDays(planta(200))).toBe(60);
    });

    it('devuelve null en identificaciones viejas sin el dato', () => {
      expect(suggestedIntervalDays(planta())).toBeNull();
    });
  });

  describe('add', () => {
    it('agrega una planta propia con la sugerencia de Gemini', async () => {
      identificationRepository.findOne.mockResolvedValue(planta(4));
      gardenRepository.findOne.mockResolvedValue(null);

      const result = await service.add('user-1', {
        identificationId: 'ident-1',
      });

      expect(identificationRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'ident-1', userId: 'user-1' },
      });
      expect(result).toMatchObject({
        identificationId: 'ident-1',
        userId: 'user-1',
        intervalDays: 4,
        reminderHour: 9,
        reminderMinute: 0,
      });
    });

    it('usa 7 días si no hay sugerencia y respeta lo que elige el usuario', async () => {
      identificationRepository.findOne.mockResolvedValue(planta());
      gardenRepository.findOne.mockResolvedValue(null);

      const sinDato = await service.add('user-1', {
        identificationId: 'ident-1',
      });
      expect(sinDato.intervalDays).toBe(7);

      const elegido = await service.add('user-1', {
        identificationId: 'ident-1',
        intervalDays: 10,
      });
      expect(elegido.intervalDays).toBe(10);
    });

    it('no deja agregar identificaciones de otro usuario', async () => {
      identificationRepository.findOne.mockResolvedValue(null);

      await expect(
        service.add('user-2', { identificationId: 'ident-1' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('no deja agregar animales', async () => {
      identificationRepository.findOne.mockResolvedValue({
        id: 'ident-1',
        tipo: 'animal',
      });

      await expect(
        service.add('user-1', { identificationId: 'ident-1' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('no deja agregar la misma planta dos veces', async () => {
      identificationRepository.findOne.mockResolvedValue(planta(4));
      gardenRepository.findOne.mockResolvedValue({ id: 'g-1' });

      await expect(
        service.add('user-1', { identificationId: 'ident-1' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('water', () => {
    it('marca el riego ahora, solo en plantas del usuario', async () => {
      const before = Date.now();
      gardenRepository.findOne.mockResolvedValue({
        id: 'g-1',
        lastWateredAt: new Date(0),
      });

      const result = await service.water('g-1', 'user-1');

      expect(gardenRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'g-1', userId: 'user-1' },
      });
      expect(result.lastWateredAt.getTime()).toBeGreaterThanOrEqual(before);
    });
  });

  describe('remove', () => {
    it('da 404 si la planta no es del usuario', async () => {
      gardenRepository.delete.mockResolvedValue({ affected: 0 });

      await expect(service.remove('g-1', 'user-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});

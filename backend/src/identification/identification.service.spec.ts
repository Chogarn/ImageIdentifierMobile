import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IdentificationService } from './identification.service';
import { Identification } from './entities/identification.entity';
import { Diagnosis } from './entities/diagnosis.entity';

describe('IdentificationService', () => {
  let service: IdentificationService;
  const repository = {
    softDelete: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
  };
  const diagnosisRepository = {
    count: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };
  const config = { get: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        IdentificationService,
        { provide: ConfigService, useValue: config },
        { provide: getRepositoryToken(Identification), useValue: repository },
        {
          provide: getRepositoryToken(Diagnosis),
          useValue: diagnosisRepository,
        },
      ],
    }).compile();

    service = module.get<IdentificationService>(IdentificationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('remove', () => {
    it('hace borrado lógico solo de una identificación del usuario', async () => {
      repository.softDelete.mockResolvedValue({ affected: 1 });

      await service.remove('id-1', 'user-1');

      expect(repository.softDelete).toHaveBeenCalledWith({
        id: 'id-1',
        userId: 'user-1',
      });
    });

    it('lanza 404 si no existe o no es del usuario', async () => {
      repository.softDelete.mockResolvedValue({ affected: 0 });

      await expect(service.remove('id-1', 'user-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('getImageFile', () => {
    it('devuelve el archivo de la foto del usuario', async () => {
      repository.findOne.mockResolvedValue({ id: 'id-1', imageFile: 'a.jpeg' });

      await expect(service.getImageFile('id-1', 'user-1')).resolves.toBe(
        'a.jpeg',
      );
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'id-1', userId: 'user-1' },
      });
    });

    it('lanza 404 si la identificación no tiene foto', async () => {
      repository.findOne.mockResolvedValue({ id: 'id-1', imageFile: null });

      await expect(
        service.getImageFile('id-1', 'user-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getOne', () => {
    it('lanza 404 si no existe o no es del usuario', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.getOne('id-1', 'user-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('diagnose', () => {
    const image = Buffer.from('foto');

    it('solo diagnostica plantas', async () => {
      repository.findOne.mockResolvedValue({ id: 'id-1', tipo: 'animal' });

      await expect(
        service.diagnose('id-1', image, 'image/jpeg', 'user-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
      // no llegó a contar el cupo ni a llamar a Gemini.
      expect(diagnosisRepository.count).not.toHaveBeenCalled();
    });

    it('el tope diario suma identificaciones y diagnósticos', async () => {
      repository.findOne.mockResolvedValue({ id: 'id-1', tipo: 'planta' });
      config.get.mockImplementation((key: string) =>
        key === 'GEMINI_DAILY_LIMIT' ? '10' : undefined,
      );
      repository.count.mockResolvedValue(6);
      diagnosisRepository.count.mockResolvedValue(4);

      // 6 + 4 = 10 llega al tope: corta antes de llamar a Gemini.
      await expect(
        service.diagnose('id-1', image, 'image/jpeg', 'user-1'),
      ).rejects.toThrow('límite diario');
    });
  });

  describe('getDiagnoses', () => {
    it('lanza 404 si la planta no es del usuario', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(
        service.getDiagnoses('id-1', 'user-2'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(diagnosisRepository.find).not.toHaveBeenCalled();
    });
  });
});

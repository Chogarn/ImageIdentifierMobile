import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In } from 'typeorm';
import { IdentificationService } from './identification.service';
import { Identification } from './entities/identification.entity';
import { Diagnosis } from './entities/diagnosis.entity';
import { Correction } from './entities/correction.entity';
import { DeletedAccountUsage } from './entities/deleted-account-usage.entity';
import { Photo } from './entities/photo.entity';
import { User } from '../users/entities/user.entity';
import { GardenPlant } from '../garden/entities/garden-plant.entity';
import { SpeciesAi } from './ai/species-ai';
import { sanitizeAlternativas } from './identification-detalles';

describe('IdentificationService', () => {
  let service: IdentificationService;
  const repository = {
    create: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
    manager: { transaction: jest.fn() },
  };
  // el manager de las transacciones que bloquean la planta antes de escribir.
  const manager = {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    softDelete: jest.fn(),
  };
  const config = { get: jest.fn() };
  const diagnosisRepository = {
    create: jest.fn(),
    manager: repository.manager,
    count: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const correctionRepository = {
    count: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const deletedAccountUsageRepository = { count: jest.fn() };
  const photoRepository = { findOne: jest.fn() };
  const ai = {
    dailyLimit: 800,
    rpmLimit: 8,
    identify: jest.fn(),
    diagnose: jest.fn(),
    describe: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    ai.dailyLimit = 800;
    deletedAccountUsageRepository.count.mockResolvedValue(0);
    repository.manager.transaction.mockImplementation(
      (run: (m: typeof manager) => Promise<unknown>) => run(manager),
    );
    manager.findOne.mockResolvedValue({ id: 'id-1', imageFile: 'a.jpeg' });
    manager.save.mockImplementation((item: unknown) => Promise.resolve(item));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        IdentificationService,
        { provide: SpeciesAi, useValue: ai },
        { provide: getRepositoryToken(Identification), useValue: repository },
        {
          provide: getRepositoryToken(Diagnosis),
          useValue: diagnosisRepository,
        },
        {
          provide: getRepositoryToken(Correction),
          useValue: correctionRepository,
        },
        {
          provide: getRepositoryToken(DeletedAccountUsage),
          useValue: deletedAccountUsageRepository,
        },
        { provide: getRepositoryToken(Photo), useValue: photoRepository },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();

    service = module.get<IdentificationService>(IdentificationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('deleteUserAndData', () => {
    it('guarda el uso de la IA antes de borrar, y solo lo de ese usuario', async () => {
      const steps: string[] = [];
      const manager = {
        findOne: jest.fn(),
        query: jest.fn(() => Promise.resolve(steps.push('uso'))),
        delete: jest.fn((entity: { name: string }) =>
          Promise.resolve(steps.push(entity.name)),
        ),
      };
      repository.manager.transaction.mockImplementation(
        (run: (m: typeof manager) => Promise<unknown>) => run(manager),
      );

      await service.deleteUserAndData('user-1');

      expect(steps).toEqual(['uso', 'Correction', 'User']);
      expect(manager.query).toHaveBeenCalledWith(expect.any(String), [
        'user-1',
      ]);
      expect(manager.delete).toHaveBeenCalledWith(Correction, {
        userId: 'user-1',
      });
      expect(manager.delete).toHaveBeenCalledWith(User, { id: 'user-1' });
    });
  });

  describe('identify', () => {
    const image = Buffer.from('foto');

    beforeEach(() => {
      repository.count.mockResolvedValue(0);
      diagnosisRepository.count.mockResolvedValue(0);
      correctionRepository.count.mockResolvedValue(0);
      repository.create.mockImplementation((item: unknown) => item);
      repository.manager.transaction.mockImplementation(
        (run: (m: unknown) => Promise<unknown>) =>
          run({
            insert: jest.fn(),
            save: (item: unknown) => Promise.resolve(item),
          }),
      );
    });

    it('guarda probabilidad null cuando la IA no la sabe, no 0', async () => {
      ai.identify.mockResolvedValue({
        tipo: 'animal',
        nombreComun: 'Hornero',
        nombreCientifico: 'Furnarius rufus',
        probabilidad: null,
        alternativas: [],
      });

      await expect(
        service.identify(image, 'image/jpeg', 'user-1'),
      ).resolves.toMatchObject({
        nombreComun: 'Hornero',
        probabilidad: null,
        userId: 'user-1',
      });
    });

    it.each([
      ['el de siempre', undefined, 40],
      ['el configurado', '10', 10],
    ])('respeta el tope por persona (%s)', async (_, value, limit) => {
      config.get.mockReturnValue(value);
      // esta persona ya usó todo lo suyo; el tope general está lejos.
      repository.count.mockImplementation(
        ({ where }: { where: { userId?: string } }) =>
          Promise.resolve(
            { 'user-1': limit, 'user-2': 0 }[where.userId ?? ''] ?? 50,
          ),
      );
      ai.identify.mockResolvedValue({ tipo: 'desconocido' });

      await expect(
        service.identify(image, 'image/jpeg', 'user-1'),
      ).rejects.toThrow(`tus ${limit} consultas`);
      expect(ai.identify).not.toHaveBeenCalled();

      await expect(
        service.identify(image, 'image/jpeg', 'user-2'),
      ).resolves.toBeDefined();
    });

    it('respeta el tope por minuto de la IA', async () => {
      ai.identify.mockResolvedValue({
        tipo: 'desconocido',
        nombreCientifico: 'No determinado',
      });
      for (let i = 0; i < ai.rpmLimit; i++) {
        await service.identify(image, 'image/jpeg', 'user-1');
      }

      await expect(
        service.identify(image, 'image/jpeg', 'user-1'),
      ).rejects.toThrow('Esperá un minuto');
      expect(ai.identify).toHaveBeenCalledTimes(ai.rpmLimit);
    });
  });

  describe('update', () => {
    it('marca y desmarca favorita sin tocar lo demás', async () => {
      repository.findOne.mockResolvedValue({
        id: 'id-1',
        apodo: 'La del balcón',
        favorita: true,
      });

      await expect(
        service.update('id-1', 'user-1', { favorita: false }),
      ).resolves.toEqual({
        id: 'id-1',
        apodo: 'La del balcón',
        favorita: false,
      });
    });

    it('cambia solo lo que viene y permite borrar con null', async () => {
      repository.findOne.mockResolvedValue({
        id: 'id-1',
        apodo: 'La del balcón',
        notas: 'Regalo',
      });

      await expect(
        service.update('id-1', 'user-1', { apodo: null }),
      ).resolves.toEqual({ id: 'id-1', apodo: null, notas: 'Regalo' });
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'id-1', userId: 'user-1' },
      });
    });

    it('lanza 404 si no existe o no es del usuario', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(
        service.update('id-1', 'user-2', { apodo: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('borra fotos y jardín, vacía las filas y las oculta', async () => {
      manager.find.mockResolvedValue([
        { imageFile: 'b.jpeg' },
        { imageFile: null },
      ]);
      const own = { identificationId: 'id-1', userId: 'user-1' };

      await service.remove('id-1', 'user-1');

      expect(manager.delete).toHaveBeenCalledWith(Photo, {
        name: In(['a.jpeg', 'b.jpeg']),
        userId: 'user-1',
      });
      expect(manager.delete).toHaveBeenCalledWith(GardenPlant, own);
      expect(manager.update).toHaveBeenCalledWith(
        Diagnosis,
        own,
        expect.objectContaining({ causa: '', imageFile: null }),
      );
      expect(manager.update).toHaveBeenCalledWith(
        Identification,
        { id: 'id-1' },
        expect.objectContaining({
          notas: null,
          imageFile: null,
          latitude: null,
          longitude: null,
        }),
      );
      // la fila queda: el tope diario la cuenta.
      expect(manager.softDelete).toHaveBeenCalledWith(Identification, {
        id: 'id-1',
      });
    });

    it('lanza 404 y no toca nada si no existe o no es del usuario', async () => {
      manager.findOne.mockResolvedValue(null);

      await expect(service.remove('id-1', 'user-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(manager.findOne).toHaveBeenCalledWith(
        Identification,
        expect.objectContaining({ where: { id: 'id-1', userId: 'user-2' } }),
      );
      expect(manager.delete).not.toHaveBeenCalled();
      expect(manager.softDelete).not.toHaveBeenCalled();
    });
  });

  describe('una planta borrada mientras responde la IA', () => {
    it('no se vuelve a escribir al editarla', async () => {
      repository.findOne.mockResolvedValue({ id: 'id-1', userId: 'user-1' });
      manager.findOne.mockResolvedValue(null);

      await expect(
        service.update('id-1', 'user-1', { notas: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('su diagnóstico cuenta para el tope, pero sin foto ni textos', async () => {
      repository.findOne.mockResolvedValue({ id: 'id-1', tipo: 'planta' });
      repository.count.mockResolvedValue(0);
      diagnosisRepository.count.mockResolvedValue(0);
      correctionRepository.count.mockResolvedValue(0);
      diagnosisRepository.create.mockImplementation((item: unknown) => item);
      ai.diagnose.mockResolvedValue({ estado: 'problema', causa: 'Hongos' });
      manager.findOne.mockResolvedValue(null);

      await service.diagnose(
        'id-1',
        Buffer.from('foto'),
        'image/jpeg',
        'user-1',
      );

      expect(manager.insert).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ causa: '', imageFile: null }),
      );
    });
  });

  describe('getImage', () => {
    it('devuelve la foto del usuario', async () => {
      const photo = { name: 'a.jpeg', mimeType: 'image/jpeg' };
      repository.findOne.mockResolvedValue({ id: 'id-1', imageFile: 'a.jpeg' });
      photoRepository.findOne.mockResolvedValue(photo);

      await expect(service.getImage('id-1', 'user-1')).resolves.toBe(photo);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'id-1', userId: 'user-1' },
      });
      expect(photoRepository.findOne).toHaveBeenCalledWith({
        where: { name: 'a.jpeg', userId: 'user-1' },
      });
    });

    it('lanza 404 si la identificación no tiene foto', async () => {
      repository.findOne.mockResolvedValue({ id: 'id-1', imageFile: null });

      await expect(service.getImage('id-1', 'user-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(photoRepository.findOne).not.toHaveBeenCalled();
    });

    it('lanza 404 si la foto no está guardada', async () => {
      repository.findOne.mockResolvedValue({ id: 'id-1', imageFile: 'a.jpeg' });
      photoRepository.findOne.mockResolvedValue(null);

      await expect(service.getImage('id-1', 'user-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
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
      // no llegó a contar el cupo ni a llamar a la IA.
      expect(diagnosisRepository.count).not.toHaveBeenCalled();
    });

    it('el tope diario suma identificaciones, diagnósticos y correcciones', async () => {
      repository.findOne.mockResolvedValue({ id: 'id-1', tipo: 'planta' });
      ai.dailyLimit = 10;
      repository.count.mockResolvedValue(5);
      diagnosisRepository.count.mockResolvedValue(3);
      correctionRepository.count.mockResolvedValue(1);
      deletedAccountUsageRepository.count.mockResolvedValue(1);

      // 5 + 3 + 2 = 10 llega al tope: corta antes de llamar a la IA.
      await expect(
        service.diagnose('id-1', image, 'image/jpeg', 'user-1'),
      ).rejects.toThrow('límite diario');
      expect(ai.diagnose).not.toHaveBeenCalled();
    });
  });

  describe('chooseAlternative', () => {
    const base = {
      id: 'id-1',
      tipo: 'planta',
      nombreComun: 'Costilla de Adán',
      nombreCientifico: 'Monstera deliciosa',
      familia: 'Araceae',
      descripcion: 'Hojas grandes con agujeros.',
      detalles: null,
      probabilidad: 80,
      corregida: false,
    };

    it('si la alternativa ya tiene ficha, la intercambia sin llamar a la IA', async () => {
      repository.findOne.mockResolvedValue({
        ...base,
        alternativas: [
          {
            nombreComun: 'Filodendro',
            nombreCientifico: 'Philodendron bipinnatifidum',
            probabilidad: 15,
            diferencia: 'Hojas cortadas, sin agujeros.',
            familia: 'Araceae',
            descripcion: 'Hojas cortadas.',
            detalles: null,
          },
        ],
      });

      const result = await service.chooseAlternative('id-1', 0, 'user-1');

      expect(result.nombreCientifico).toBe('Philodendron bipinnatifidum');
      expect(result.probabilidad).toBe(15);
      expect(result.corregida).toBe(true);
      // la que era principal queda como alternativa, con su ficha.
      expect(result.alternativas).toEqual([
        expect.objectContaining({
          nombreCientifico: 'Monstera deliciosa',
          probabilidad: 80,
          familia: 'Araceae',
          diferencia: 'Hojas cortadas, sin agujeros.',
        }),
      ]);
      // no gastó cupo.
      expect(correctionRepository.save).not.toHaveBeenCalled();
      expect(repository.count).not.toHaveBeenCalled();
    });

    it('respeta el tope diario antes de pedir una ficha nueva', async () => {
      repository.findOne.mockResolvedValue({
        ...base,
        alternativas: [
          {
            nombreComun: 'Filodendro',
            nombreCientifico: 'Philodendron bipinnatifidum',
            probabilidad: 15,
            diferencia: 'Hojas sin agujeros.',
          },
        ],
      });
      ai.dailyLimit = 1;
      repository.count.mockResolvedValue(1);
      diagnosisRepository.count.mockResolvedValue(0);
      correctionRepository.count.mockResolvedValue(0);

      await expect(
        service.chooseAlternative('id-1', 0, 'user-1'),
      ).rejects.toThrow('límite diario');
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('lanza 400 si la opción no existe', async () => {
      repository.findOne.mockResolvedValue({ ...base, alternativas: [] });

      await expect(
        service.chooseAlternative('id-1', 3, 'user-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('sanitizeAlternativas', () => {
    it('limpia, ordena, saca la principal y deja como mucho 2', () => {
      const result = sanitizeAlternativas(
        [
          {
            nombreComun: 'A',
            nombreCientifico: 'a a',
            probabilidad: 5,
            diferencia: 'x',
          },
          {
            nombreComun: 'Principal',
            nombreCientifico: 'Monstera Deliciosa',
            probabilidad: 50,
          },
          {
            nombreComun: 'B',
            nombreCientifico: 'b b',
            probabilidad: 140.4,
            diferencia: 'y',
          },
          { nombreComun: 'C', nombreCientifico: 'c c', probabilidad: 9 },
          { nombreComun: 3 },
        ],
        'Monstera deliciosa',
      );

      expect(result).toEqual([
        {
          nombreComun: 'B',
          nombreCientifico: 'b b',
          probabilidad: 100,
          diferencia: 'y',
        },
        {
          nombreComun: 'C',
          nombreCientifico: 'c c',
          probabilidad: 9,
          diferencia: '',
        },
      ]);
    });

    it('devuelve [] si la IA no mandó una lista', () => {
      expect(sanitizeAlternativas(undefined, 'x')).toEqual([]);
    });
  });

  describe('getLatestDiagnoses', () => {
    it('pide uno por planta, el más nuevo, solo del usuario', async () => {
      const rows = [{ id: 'd-1' }];
      const query = {
        distinctOn: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(rows),
      };
      diagnosisRepository.createQueryBuilder.mockReturnValue(query);

      await expect(service.getLatestDiagnoses('user-1')).resolves.toBe(rows);
      expect(query.distinctOn).toHaveBeenCalledWith([
        'diagnosis.identificationId',
      ]);
      expect(query.where).toHaveBeenCalledWith('diagnosis.userId = :userId', {
        userId: 'user-1',
      });
      expect(query.addOrderBy).toHaveBeenCalledWith(
        'diagnosis.createdAt',
        'DESC',
      );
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

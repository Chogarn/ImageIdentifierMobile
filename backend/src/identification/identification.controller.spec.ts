import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { AuthenticatedRequest } from '../auth/auth-user';
import { IdentifyDto } from './dto/identify.dto';
import { IdentificationController } from './identification.controller';
import { IdentificationService } from './identification.service';

describe('IdentificationController', () => {
  let controller: IdentificationController;
  const identify = jest.fn().mockResolvedValue({ id: 'nueva' });

  const file = {
    buffer: Buffer.from('foto'),
    mimetype: 'image/jpeg',
  } as Express.Multer.File;
  const req = { user: { userId: 'u1' } } as AuthenticatedRequest;

  beforeEach(async () => {
    identify.mockClear();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [IdentificationController],
      providers: [{ provide: IdentificationService, useValue: { identify } }],
    }).compile();

    controller = module.get<IdentificationController>(IdentificationController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('identifica sin ubicación si no viene', async () => {
    await controller.identify(file, req, {});
    expect(identify).toHaveBeenCalledWith(
      file.buffer,
      'image/jpeg',
      'u1',
      null,
    );
  });

  it('pasa la ubicación cuando vienen las dos coordenadas', async () => {
    await controller.identify(file, req, { latitude: -34.6, longitude: -58.4 });
    expect(identify).toHaveBeenCalledWith(file.buffer, 'image/jpeg', 'u1', {
      latitude: -34.6,
      longitude: -58.4,
    });
  });

  it('rechaza una coordenada sola', async () => {
    await expect(
      controller.identify(file, req, { latitude: -34.6 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(identify).not.toHaveBeenCalled();
  });
});

describe('IdentifyDto', () => {
  const errorsFor = (body: Record<string, string>) =>
    validateSync(plainToInstance(IdentifyDto, body));

  it('acepta coordenadas que llegan como texto (multipart)', () => {
    const dto = plainToInstance(IdentifyDto, {
      latitude: '-34.6',
      longitude: '-58.4',
    });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.latitude).toBe(-34.6);
  });

  it('rechaza coordenadas fuera de rango', () => {
    expect(errorsFor({ latitude: '91', longitude: '0' })).toHaveLength(1);
    expect(errorsFor({ latitude: '0', longitude: '-181' })).toHaveLength(1);
  });
});

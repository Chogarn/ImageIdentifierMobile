import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { AuthenticatedRequest } from '../auth/auth-user';
import { IdentifyDto } from './dto/identify.dto';
import { IdentificationController } from './identification.controller';
import { IdentificationService } from './identification.service';
import { detectImageType } from './image-type';

// los primeros bytes de un JPEG real, seguidos de relleno.
const JPEG_BYTES = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(16),
]);

describe('IdentificationController', () => {
  let controller: IdentificationController;
  const identify = jest.fn().mockResolvedValue({ id: 'nueva' });

  const file = {
    buffer: JPEG_BYTES,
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

  it('rechaza un archivo que dice ser imagen pero no lo es', async () => {
    const fake = {
      buffer: Buffer.from('<html><script>alert(1)</script></html>'),
      mimetype: 'image/jpeg',
    } as Express.Multer.File;
    await expect(controller.identify(fake, req, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(identify).not.toHaveBeenCalled();
  });

  it('usa el tipo real de la foto, no el que manda el cliente', async () => {
    const mislabeled = {
      buffer: JPEG_BYTES,
      mimetype: 'image/png',
    } as Express.Multer.File;
    await controller.identify(mislabeled, req, {});
    expect(identify).toHaveBeenCalledWith(JPEG_BYTES, 'image/jpeg', 'u1', null);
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

describe('detectImageType', () => {
  const withPadding = (head: Buffer) => Buffer.concat([head, Buffer.alloc(16)]);

  it('reconoce los formatos que acepta Gemini', () => {
    expect(detectImageType(JPEG_BYTES)).toBe('image/jpeg');
    expect(
      detectImageType(
        withPadding(
          Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        ),
      ),
    ).toBe('image/png');
    expect(detectImageType(withPadding(Buffer.from('RIFF\0\0\0\0WEBP')))).toBe(
      'image/webp',
    );
    expect(
      detectImageType(withPadding(Buffer.from('\0\0\0\x18ftypheic'))),
    ).toBe('image/heic');
    expect(
      detectImageType(withPadding(Buffer.from('\0\0\0\x18ftypmif1'))),
    ).toBe('image/heif');
  });

  it('rechaza lo demás (svg, gif, texto, archivos cortos)', () => {
    expect(detectImageType(withPadding(Buffer.from('<svg xmlns=')))).toBeNull();
    expect(detectImageType(withPadding(Buffer.from('GIF89a')))).toBeNull();
    expect(detectImageType(Buffer.from([0xff, 0xd8]))).toBeNull();
  });
});

import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { AttemptLimitService, attemptLimits } from './attempt-limit.service';
import { AuthAttempt } from './entities/auth-attempt.entity';

describe('AttemptLimitService', () => {
  const attempts = {
    query: jest.fn(),
    insert: jest.fn(),
    countBy: jest.fn(),
    delete: jest.fn(),
  };
  const service = new AttemptLimitService(
    attempts as unknown as Repository<AuthAttempt>,
    { getOrThrow: () => 'secreto' } as unknown as ConfigService,
  );
  const limits = [
    attemptLimits.loginEmail('ana@x.com'),
    attemptLimits.loginIp('1.2.3.4'),
  ];

  beforeEach(() => {
    jest.resetAllMocks();
    attempts.insert.mockResolvedValue({
      identifiers: [{ id: 'a1' }, { id: 'a2' }],
    });
  });

  it('deja pasar hasta el tope, contando el intento actual', async () => {
    attempts.countBy.mockResolvedValueOnce(5).mockResolvedValueOnce(20);

    await expect(service.take(limits)).resolves.toEqual(['a1', 'a2']);
    expect(attempts.delete).not.toHaveBeenCalled();
  });

  it('pasado un tope da 429 y no cuenta el intento rechazado', async () => {
    attempts.countBy.mockResolvedValueOnce(6).mockResolvedValueOnce(1);

    const error = await service.take(limits).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
    expect((error as HttpException).message).toContain('15 minutos');
    expect(attempts.delete).toHaveBeenCalledTimes(1);
  });

  it('dice cuánto esperar en minutos u horas', async () => {
    const waiting = async (limit: (typeof limits)[number]) => {
      attempts.countBy.mockResolvedValueOnce(limit.max + 1);
      const error = await service.take([limit]).catch((e: unknown) => e);
      return (error as HttpException).message;
    };
    const mails = attemptLimits.mails('reset', 'ana@x.com', '1.2.3.4');

    expect(await waiting(mails[0])).toContain('Esperá 1 minuto y');
    expect(await waiting(mails[1])).toContain('Esperá 24 horas y');
    expect(await waiting(mails[2])).toContain('Esperá 60 minutos y');
  });

  it('no guarda el email ni la IP legibles', async () => {
    attempts.countBy.mockResolvedValue(1);

    await service.take(limits);

    const saved = JSON.stringify(attempts.insert.mock.calls);
    expect(saved).not.toContain('ana@x.com');
    expect(saved).not.toContain('1.2.3.4');
  });

  it('cuenta juntas las mayúsculas del email y las IPv6 de una misma red', () => {
    expect(attemptLimits.loginEmail('Ana@X.com')).toEqual(limits[0]);
    expect(attemptLimits.loginIp('2001:db8:1:2::1')).toEqual(
      attemptLimits.loginIp('2001:db8:1:2::ffff'),
    );
  });
});

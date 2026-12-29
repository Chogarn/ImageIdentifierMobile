import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { AiUsageService } from './ai-usage.service';
import type { SpeciesAi } from './ai/species-ai';
import { AiUsage } from './entities/ai-usage.entity';

describe('AiUsageService', () => {
  // consultas de hoy: de todos, de esta persona y, de esas, las que fallaron.
  let today: { total: number; mine: number; failed: number };
  let userLimit: string | undefined;
  const manager = {
    query: jest.fn(),
    countBy: jest.fn(
      (_: unknown, where: { userId?: string; failed?: boolean }) =>
        Promise.resolve(
          where.failed ? today.failed : where.userId ? today.mine : today.total,
        ),
    ),
    delete: jest.fn(),
    create: jest.fn((_: unknown, row: object) => row),
    save: jest.fn((row: object) => Promise.resolve({ ...row, id: 'uso-1' })),
  };
  const service = new AiUsageService(
    {
      manager: {
        ...manager,
        transaction: (run: (m: typeof manager) => Promise<unknown>) =>
          run(manager),
      },
    } as unknown as Repository<AiUsage>,
    { dailyLimit: 300 } as SpeciesAi,
    { get: () => userLimit } as unknown as ConfigService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    userLimit = undefined;
  });

  it.each([
    ['día tranquilo, le queda la última', 199, 39, 0],
    ['día cargado, usó poco', 200, 14, 0],
    ['última del día para quien usó poco', 299, 0, 0],
    ['los fallos no se le descuentan', 60, 49, 10],
  ])('deja pasar: %s', async (_, total, mine, failed) => {
    today = { total, mine, failed };

    await expect(service.take('user-1')).resolves.toBe('uso-1');
    expect(manager.save).toHaveBeenCalledWith({ userId: 'user-1' });
  });

  it.each([
    ['llegó a su tope', 60, 40, 0, 'tus 40 consultas'],
    ['día cargado y ya usó su parte', 200, 15, 0, 'la usaron menos'],
    ['se acabó el día para todos', 300, 0, 0, 'límite diario'],
    ['solo se perdonan 10 fallos', 60, 50, 50, 'tus 40 consultas'],
  ])('corta: %s', async (_, total, mine, failed, message) => {
    today = { total, mine, failed };

    await expect(service.take('user-1')).rejects.toThrow(message);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it.each([
    ['sin usar nada', 0, 0, 0, 40],
    ['usó algunas', 60, 12, 0, 28],
    ['no se descuentan los fallos', 60, 14, 2, 28],
    ['se acerca la reserva y ya usó su parte', 190, 20, 0, 10],
    ['en la reserva, usó poco', 220, 5, 0, 10],
    ['en la reserva, ya usó su parte', 220, 20, 0, 0],
    ['quedan pocas para todos', 297, 2, 0, 3],
    ['se acabó el día para todos', 300, 0, 0, 0],
    ['llegó a su tope', 60, 40, 0, 0],
  ])('dice cuántas quedan: %s', async (_, total, mine, failed, remaining) => {
    today = { total, mine, failed };

    await expect(service.getUsage('user-1')).resolves.toMatchObject({
      remaining,
      limit: 40,
    });
  });

  it('lo que dice que queda es lo que después deja hacer', async () => {
    for (let total = 0; total <= 300; total += 10) {
      for (let mine = 0; mine <= Math.min(total, 40); mine++) {
        today = { total, mine, failed: 0 };
        const { remaining } = await service.getUsage('user-1');

        let done = 0;
        while (
          await service.take('user-1').then(
            () => true,
            () => false,
          )
        ) {
          done++;
          today = { total: total + done, mine: mine + done, failed: 0 };
        }
        expect({ total, mine, remaining }).toEqual({
          total,
          mine,
          remaining: done,
        });
      }
    }
  });

  it('se renueva a la próxima medianoche UTC', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-31T22:30:00Z') });
    try {
      today = { total: 60, mine: 40, failed: 0 };
      const renewsAt = '2027-01-01T00:00:00.000Z';

      await expect(service.getUsage('user-1')).resolves.toMatchObject({
        renewsAt,
      });
      await expect(service.take('user-1')).rejects.toMatchObject({
        response: {
          statusCode: 429,
          message: 'Usaste tus 40 consultas de hoy. Probá de nuevo mañana.',
          reason: 'Usaste tus 40 consultas de hoy.',
          renewsAt,
        },
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('usa el tope por persona configurado', async () => {
    userLimit = '10';
    today = { total: 20, mine: 10, failed: 0 };

    await expect(service.take('user-1')).rejects.toThrow('tus 10 consultas');
  });
});

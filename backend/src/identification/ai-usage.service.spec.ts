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

  it('usa el tope por persona configurado', async () => {
    userLimit = '10';
    today = { total: 20, mine: 10, failed: 0 };

    await expect(service.take('user-1')).rejects.toThrow('tus 10 consultas');
  });
});

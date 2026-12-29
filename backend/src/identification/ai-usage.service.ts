import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, LessThan, MoreThanOrEqual, Repository } from 'typeorm';
import { AiUsage } from './entities/ai-usage.entity';
import { SpeciesAi } from './ai/species-ai';

// consultas a la IA por día y por persona.
const DEFAULT_USER_DAILY_LIMIT = 40;
// el último tercio del día (100 de 300) queda para quienes usaron menos que esto: sin esa
// reserva, unas pocas personas podrían dejar al resto sin nada.
const RESERVED_SHARE = 1 / 3;
const RESERVED_USER_LIMIT = 15;
// consultas fallidas que no se le descuentan a la persona. Tiene un tope porque igual gastan
// el cupo de todos: mandando fotos rotas se lo podría gastar entero.
const FORGIVEN_FAILURES = 10;

const KEEP_MS = 2 * 24 * 60 * 60_000;
// un número cualquiera, siempre el mismo: identifica el candado de `take`.
const LOCK_ID = 726_401;

// consultas de hoy: las de todos y las que se le descuentan a esta persona.
interface UsageCount {
  total: number;
  mine: number;
}

export interface AiUsageToday {
  remaining: number;
  limit: number;
  // cuándo se renuevan, en ISO: la app lo pasa a la hora del teléfono.
  renewsAt: string;
}

@Injectable()
export class AiUsageService {
  constructor(
    @InjectRepository(AiUsage)
    private readonly usage: Repository<AiUsage>,
    private readonly ai: SpeciesAi,
    private readonly configService: ConfigService,
  ) {}

  // anota la consulta antes de hacerla, o da 429 si no queda cupo. Devuelve su id, para
  // marcarla con `markFailed` si la IA falla.
  async take(userId: string): Promise<string> {
    return this.usage.manager.transaction(async (manager) => {
      // de a uno: si no, varios pedidos a la vez contarían lo mismo y pasarían todos.
      // Se suelta solo al terminar la transacción, que no espera a la IA.
      await manager.query('SELECT pg_advisory_xact_lock($1)', [LOCK_ID]);

      this.ensureAllowed(await this.countToday(manager, userId));

      await manager.delete(AiUsage, {
        createdAt: LessThan(new Date(Date.now() - KEEP_MS)),
      });
      const { id } = await manager.save(manager.create(AiUsage, { userId }));
      return id;
    });
  }

  async markFailed(id: string): Promise<void> {
    await this.usage.update({ id }, { failed: true });
  }

  // cuántas consultas le quedan hoy, para mostrarlo en la app. Es una foto del momento: el
  // que decide de verdad es `take`.
  async getUsage(userId: string): Promise<AiUsageToday> {
    const today = await this.countToday(this.usage.manager, userId);
    return {
      remaining: this.remaining(today),
      limit: this.userLimit,
      renewsAt: endOfDay().toISOString(),
    };
  }

  private get userLimit(): number {
    return (
      Number(this.configService.get<string>('USER_AI_DAILY_LIMIT')) ||
      DEFAULT_USER_DAILY_LIMIT
    );
  }

  // desde qué cantidad de consultas de todos empieza la reserva.
  private get reserveStart(): number {
    const { dailyLimit } = this.ai;
    return dailyLimit - Math.round(dailyLimit * RESERVED_SHARE);
  }

  private async countToday(
    manager: EntityManager,
    userId: string,
  ): Promise<UsageCount> {
    const createdAt = MoreThanOrEqual(startOfDay());
    const total = await manager.countBy(AiUsage, { createdAt });
    const mine = await manager.countBy(AiUsage, { createdAt, userId });
    const failed = await manager.countBy(AiUsage, {
      createdAt,
      userId,
      failed: true,
    });
    return { total, mine: mine - Math.min(failed, FORGIVEN_FAILURES) };
  }

  // cuántas más podría hacer si nadie más usara la app. Tiene que dar 0 justo cuando
  // `ensureAllowed` corta: si se cambia una regla, cambiar las dos.
  private remaining({ total, mine }: UsageCount): number {
    return Math.max(
      0,
      Math.min(
        this.userLimit - mine,
        this.ai.dailyLimit - total,
        // la reserva solo corta cuando se cumplen las dos cosas, así que vale la que
        // llegue más tarde.
        Math.max(this.reserveStart - total, RESERVED_USER_LIMIT - mine),
      ),
    );
  }

  private ensureAllowed({ total, mine }: UsageCount): void {
    if (mine >= this.userLimit) {
      throw limitReached(`Usaste tus ${this.userLimit} consultas de hoy.`);
    }
    if (total >= this.ai.dailyLimit) {
      throw limitReached('Se alcanzó el límite diario de consultas.');
    }
    if (total >= this.reserveStart && mine >= RESERVED_USER_LIMIT) {
      throw limitReached(
        'Hoy la app se usó mucho y las consultas que quedan son para quienes la usaron menos.',
      );
    }
  }
}

// el día empieza a la medianoche UTC, igual que el cupo de Cloudflare, sin importar la
// zona horaria de la máquina.
function startOfDay(): Date {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function endOfDay(): Date {
  const date = startOfDay();
  date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

// `reason` y `renewsAt` son para que la app diga la hora exacta. `message` queda completo
// para las versiones que no los conocen (1.2.2 y anteriores).
const limitReached = (reason: string) =>
  new HttpException(
    {
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      message: `${reason} Probá de nuevo mañana.`,
      reason,
      renewsAt: endOfDay().toISOString(),
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );

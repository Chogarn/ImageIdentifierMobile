import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, MoreThanOrEqual, Repository } from 'typeorm';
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

      const createdAt = MoreThanOrEqual(startOfDay());
      const total = await manager.countBy(AiUsage, { createdAt });
      const mine = await manager.countBy(AiUsage, { createdAt, userId });
      const failed = await manager.countBy(AiUsage, {
        createdAt,
        userId,
        failed: true,
      });
      this.ensureAllowed(total, mine - Math.min(failed, FORGIVEN_FAILURES));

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

  private ensureAllowed(total: number, mine: number): void {
    const { dailyLimit } = this.ai;
    const userLimit =
      Number(this.configService.get<string>('USER_AI_DAILY_LIMIT')) ||
      DEFAULT_USER_DAILY_LIMIT;

    if (mine >= userLimit) {
      throw tooMany(
        `Llegaste a tus ${userLimit} consultas de hoy. Probá de nuevo mañana.`,
      );
    }
    if (total >= dailyLimit) {
      throw tooMany(
        'Se alcanzó el límite diario de consultas. Probá de nuevo mañana.',
      );
    }
    if (
      total >= dailyLimit - Math.round(dailyLimit * RESERVED_SHARE) &&
      mine >= RESERVED_USER_LIMIT
    ) {
      throw tooMany(
        'Hoy la app se usó mucho y las consultas que quedan son para quienes la usaron menos. Probá de nuevo mañana.',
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

const tooMany = (message: string) =>
  new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);

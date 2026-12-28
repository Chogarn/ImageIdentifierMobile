import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, MoreThan, Repository } from 'typeorm';
import { CodePurpose, EmailCode } from './entities/email-code.entity';

const EXPIRES_MS = 15 * 60_000;
const MAX_ATTEMPTS = 5;

@Injectable()
export class EmailCodeService {
  constructor(
    @InjectRepository(EmailCode)
    private readonly codes: Repository<EmailCode>,
    private readonly configService: ConfigService,
  ) {}

  // crea un código nuevo; el anterior del mismo uso deja de valer.
  async issue(userId: string, purpose: CodePurpose): Promise<string> {
    const code = randomInt(1_000_000).toString().padStart(6, '0');
    await this.codes.upsert(
      {
        userId,
        purpose,
        codeHash: this.hash(userId, purpose, code),
        attempts: 0,
        expiresAt: new Date(Date.now() + EXPIRES_MS),
      },
      ['userId', 'purpose'],
    );
    return code;
  }

  // true si el código es correcto, y lo gasta.
  async consume(
    userId: string,
    purpose: CodePurpose,
    code: string,
  ): Promise<boolean> {
    // primero suma el intento y después compara: al revés, muchos pedidos a la vez
    // probarían más de 5 códigos.
    const { affected } = await this.codes.increment(
      {
        userId,
        purpose,
        attempts: LessThan(MAX_ATTEMPTS),
        expiresAt: MoreThan(new Date()),
      },
      'attempts',
      1,
    );
    if (!affected) return false;

    const codeHash = this.hash(userId, purpose, code);
    const saved = await this.codes.findOneBy({ userId, purpose });
    if (
      !saved ||
      !timingSafeEqual(Buffer.from(saved.codeHash), Buffer.from(codeHash))
    ) {
      return false;
    }

    // si dos pedidos traen el código correcto a la vez, solo uno logra borrarlo.
    const deleted = await this.codes.delete({ userId, purpose, codeHash });
    return deleted.affected === 1;
  }

  // anula los códigos pendientes de la cuenta.
  async clear(userId: string): Promise<void> {
    await this.codes.delete({ userId });
  }

  // con clave secreta: un hash común de 6 números se revierte probando el millón.
  private hash(userId: string, purpose: CodePurpose, code: string): string {
    return createHmac('sha256', this.configService.getOrThrow('JWT_SECRET'))
      .update(`email-code:${purpose}:${userId}:${code}`)
      .digest('hex');
  }
}

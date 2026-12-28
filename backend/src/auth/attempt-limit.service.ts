import { createHmac } from 'node:crypto';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { normalizeIp } from '@nestjs/throttler';
import { In, MoreThan, Repository } from 'typeorm';
import { AuthAttempt } from './entities/auth-attempt.entity';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// para qué es el correo: cada uso tiene sus propios topes, así llenar uno no traba el otro.
export type MailKind = 'signup' | 'reset';

export interface AttemptLimit {
  key: string;
  max: number;
  windowMs: number;
}

// los topes. Los del login son los mismos que en Spotter.
export const attemptLimits = {
  loginEmail: (email: string): AttemptLimit => ({
    key: `login:email:${email.toLowerCase()}`,
    max: 5,
    windowMs: 15 * MINUTE,
  }),
  loginIp: (ip: string): AttemptLimit => ({
    key: `login:ip:${normalizeIp(ip)}`,
    max: 20,
    windowMs: 15 * MINUTE,
  }),
  registerIp: (ip: string): AttemptLimit => ({
    key: `register:ip:${normalizeIp(ip)}`,
    max: 10,
    windowMs: HOUR,
  }),
  // probar códigos de los que llegan por correo.
  codeIp: (ip: string): AttemptLimit => ({
    key: `code:ip:${normalizeIp(ip)}`,
    max: 30,
    windowMs: 15 * MINUTE,
  }),
  // los correos que se mandan. El total deja margen bajo los 500 por día de Gmail.
  mails: (kind: MailKind, email: string, ip: string): AttemptLimit[] => [
    {
      key: `mail:${kind}:wait:${email.toLowerCase()}`,
      max: 1,
      windowMs: MINUTE,
    },
    {
      key: `mail:${kind}:email:${email.toLowerCase()}`,
      max: 8,
      windowMs: DAY,
    },
    { key: `mail:${kind}:ip:${normalizeIp(ip)}`, max: 15, windowMs: HOUR },
    { key: `mail:${kind}:total`, max: 200, windowMs: DAY },
  ],
  // cambiar la contraseña y borrar la cuenta comparten el tope: las dos piden la actual.
  currentPassword: (userId: string): AttemptLimit => ({
    key: `password:user:${userId}`,
    max: 5,
    windowMs: 15 * MINUTE,
  }),
};

// ninguna ventana dura más que esto: las filas más viejas ya no cuentan para nada.
const KEEP_MS = DAY;

function waitText(ms: number): string {
  if (ms === MINUTE) return '1 minuto';
  return ms > HOUR ? `${ms / HOUR} horas` : `${ms / MINUTE} minutos`;
}

// la cuenta va en Postgres y no en memoria porque en Vercel puede haber varias copias del
// backend, y cada una tendría la suya.
@Injectable()
export class AttemptLimitService {
  constructor(
    @InjectRepository(AuthAttempt)
    private readonly attempts: Repository<AuthAttempt>,
    private readonly configService: ConfigService,
  ) {}

  // anota el intento ANTES de mirar la contraseña y da 429 si ya hubo demasiados. Primero
  // anota y después cuenta: al revés, muchos pedidos a la vez pasarían todos juntos.
  // Devuelve los ids, para poder descontarlo con `release` si salió bien.
  async take(limits: AttemptLimit[]): Promise<string[]> {
    await this.deleteOld();

    const rows = limits.map(({ key }) => ({ key: this.hash(key) }));
    const { identifiers } = await this.attempts.insert(rows);
    const ids = identifiers.map((row) => row.id as string);

    const counts = await Promise.all(
      limits.map(({ windowMs }, i) =>
        this.attempts.countBy({
          key: rows[i].key,
          createdAt: MoreThan(new Date(Date.now() - windowMs)),
        }),
      ),
    );
    const exceeded = limits.filter(({ max }, i) => counts[i] > max);

    if (exceeded.length > 0) {
      // los rechazados no cuentan: si no, insistir alargaría el bloqueo para siempre.
      await this.release(ids);
      const wait = Math.max(...exceeded.map(({ windowMs }) => windowMs));
      throw new HttpException(
        `Demasiados intentos. Esperá ${waitText(wait)} y reintentá.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return ids;
  }

  async release(ids: string[]): Promise<void> {
    await this.attempts.delete({ id: In(ids) });
  }

  // vuelve a cero la cuenta de esa clave.
  async clear({ key }: AttemptLimit): Promise<void> {
    await this.attempts.delete({ key: this.hash(key) });
  }

  // SKIP LOCKED: si otro pedido ya las está borrando, no se esperan entre ellos.
  private async deleteOld(): Promise<void> {
    await this.attempts.query(
      `DELETE FROM auth_attempts WHERE id IN (
         SELECT id FROM auth_attempts WHERE "createdAt" < $1
         FOR UPDATE SKIP LOCKED
       )`,
      [new Date(Date.now() - KEEP_MS)],
    );
  }

  // con clave secreta y no un hash común: las IP son pocas y un hash común se revierte
  // probándolas todas.
  private hash(key: string): string {
    return createHmac('sha256', this.configService.getOrThrow('JWT_SECRET'))
      .update(key)
      .digest('hex');
  }
}

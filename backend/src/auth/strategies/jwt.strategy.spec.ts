import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import type { User } from '../../users/entities/user.entity';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const findOne = jest.fn();
  const strategy = new JwtStrategy(
    { get: () => 'secreto-de-prueba' } as unknown as ConfigService,
    { findOne } as unknown as Repository<User>,
  );
  const payload = { sub: 'u1', email: 'a@x.com' };

  it('acepta un token de la versión actual, y los viejos sin versión como 0', async () => {
    findOne.mockResolvedValue({ id: 'u1', email: 'a@x.com', tokenVersion: 0 });

    const user = { userId: 'u1', email: 'a@x.com' };
    await expect(strategy.validate({ ...payload, v: 0 })).resolves.toEqual(
      user,
    );
    await expect(strategy.validate(payload)).resolves.toEqual(user);
  });

  it('rechaza los tokens de antes de cambiar la contraseña', async () => {
    findOne.mockResolvedValue({ id: 'u1', email: 'a@x.com', tokenVersion: 1 });

    await expect(
      strategy.validate({ ...payload, v: 0 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza el token de una cuenta que ya no existe', async () => {
    findOne.mockResolvedValue(null);

    await expect(
      strategy.validate({ ...payload, v: 0 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

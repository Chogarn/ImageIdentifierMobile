import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import type { AuthUser, JwtPayload } from '../auth-user';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get('JWT_SECRET') as string,
    });
  }

  // el token dura 30 días: en cada pedido se mira que la cuenta exista y que no se haya
  // cambiado la contraseña desde que se emitió.
  async validate(payload: JwtPayload): Promise<AuthUser> {
    const user = await this.usersRepository.findOne({
      select: { id: true, email: true, tokenVersion: true },
      where: { id: payload.sub },
    });

    if (!user || user.tokenVersion !== (payload.v ?? 0)) {
      throw new UnauthorizedException('La sesión ya no es válida');
    }

    return { userId: user.id, email: user.email };
  }
}

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AttemptLimitService } from './attempt-limit.service';
import { EmailCodeService } from './email-code.service';
import { AuthAttempt } from './entities/auth-attempt.entity';
import { EmailCode } from './entities/email-code.entity';
import { MailService } from '../mail/mail.service';
import { IdentificationModule } from '../identification/identification.module';
import { UsersModule } from '../users/users.module';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuthAttempt, EmailCode]),
    UsersModule,
    IdentificationModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get('JWT_SECRET'),
        // la app lo renueva al usarla (POST /auth/refresh): vence tras 30 días sin abrirla.
        signOptions: { expiresIn: '30d' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AttemptLimitService,
    EmailCodeService,
    MailService,
    JwtStrategy,
  ],
})
export class AuthModule {}

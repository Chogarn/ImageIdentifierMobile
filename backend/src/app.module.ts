import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrivacyController } from './privacy.controller';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { IdentificationModule } from './identification/identification.module';
import { GardenModule } from './garden/garden.module';
import { databaseOptions } from './database/database-options';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,
        limit: 30,
      },
    ]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        databaseOptions((name) => configService.get<string>(name)),
    }),
    UsersModule,
    AuthModule,
    IdentificationModule,
    GardenModule,
  ],
  controllers: [AppController, PrivacyController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}

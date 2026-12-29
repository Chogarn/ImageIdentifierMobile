import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentificationService } from './identification.service';
import { AiUsageService } from './ai-usage.service';
import { IdentificationController } from './identification.controller';
import { Identification } from './entities/identification.entity';
import { Diagnosis } from './entities/diagnosis.entity';
import { Correction } from './entities/correction.entity';
import { AiUsage } from './entities/ai-usage.entity';
import { Photo } from './entities/photo.entity';
import { SpeciesAi } from './ai/species-ai';
import { GeminiAi } from './ai/gemini-ai';
import { FreeAi } from './ai/free-ai';

// AI_PROVIDER elige la IA: "free" (Pl@ntNet + Gemma, por defecto) o "gemini".
export function createSpeciesAi(config: ConfigService): SpeciesAi {
  const provider = config.get<string>('AI_PROVIDER') || 'free';
  if (provider === 'gemini') return new GeminiAi(config);
  if (provider === 'free') return new FreeAi(config);
  throw new Error(`AI_PROVIDER no puede ser "${provider}": usá free o gemini`);
}

// el módulo de identificación es responsable de manejar la lógica relacionada con las identificaciones, incluyendo la creación, almacenamiento y recuperación de identificaciones.
// Este módulo utiliza TypeORM para interactuar con la base de datos y tiene un controlador para manejar las solicitudes HTTP relacionadas con las identificaciones.

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Identification,
      Diagnosis,
      Correction,
      AiUsage,
      Photo,
    ]),
  ],
  controllers: [IdentificationController],
  providers: [
    IdentificationService,
    AiUsageService,
    {
      provide: SpeciesAi,
      inject: [ConfigService],
      useFactory: createSpeciesAi,
    },
  ],
  // auth lo usa para borrar la cuenta con todas sus fotos.
  exports: [IdentificationService],
})
export class IdentificationModule {}

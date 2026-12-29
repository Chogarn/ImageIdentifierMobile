import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { validationExceptionFactory } from './validation/validation-messages';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // en Vercel los pedidos llegan desde su proxy: sin esto, todos los usuarios tendrían la misma
  // IP y compartirían los límites de intentos. La real viene en x-forwarded-for, que Vercel
  // sobrescribe. Fuera de Vercel no se mira, porque ahí la puede inventar quien llama.
  if (process.env.VERCEL) {
    app.set('trust proxy', 1);
  }

  // cabeceras de seguridad (ej: X-Content-Type-Options: nosniff, para que nadie
  // interprete una foto servida como si fuera otra cosa).
  app.use(helmet());

  // fotos y estilo de la portada. s-maxage hace que la red de Vercel guarde una copia y no
  // los pida al backend en cada visita; esa copia se descarta sola con cada publicación.
  app.useStaticAssets(join(__dirname, '..', 'public'), {
    setHeaders: (res: Response) => {
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=31536000');
    },
  });

  // sin app.enableCors(): CORS es una regla de los navegadores y el único cliente es la app
  // nativa, que no la aplica. Sin CORS, ninguna página web puede llamar a esta API desde un navegador.

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();

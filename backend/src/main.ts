import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { validationExceptionFactory } from './validation/validation-messages';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // cabeceras de seguridad (ej: X-Content-Type-Options: nosniff, para que nadie
  // interprete una foto servida como si fuera otra cosa).
  app.use(helmet());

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

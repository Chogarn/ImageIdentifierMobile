import { Controller, Get, Header } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { privacyPage } from './privacy-page';

// la política de privacidad, pública: la app la abre desde el registro y desde el perfil.
@Controller('privacidad')
export class PrivacyController {
  constructor(private readonly configService: ConfigService) {}

  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  getPage(): string {
    // van en variables y no en el código porque el repositorio es público.
    return privacyPage({
      name: this.configService.get<string>('CONTACT_NAME'),
      email: this.configService.get<string>('CONTACT_EMAIL'),
    });
  }
}

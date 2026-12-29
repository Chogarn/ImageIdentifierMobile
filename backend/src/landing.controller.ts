import { Controller, Get, Header } from '@nestjs/common';
import { landingPage } from './landing-page';

// la portada pública: explica la app y lleva a la descarga.
@Controller()
export class LandingController {
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  getPage(): string {
    return landingPage();
  }
}

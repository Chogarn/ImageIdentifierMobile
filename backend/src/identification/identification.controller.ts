import {
  Controller,
  Post,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Request,
  Query,
  Get,
  Delete,
  HttpCode,
  Param,
  Patch,
  ParseIntPipe,
  ParseUUIDPipe,
  Res,
  Body,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { IdentificationService } from './identification.service';
import type { AuthenticatedRequest } from '../auth/auth-user';
import { IdentifyDto } from './dto/identify.dto';
import { UpdateIdentificationDto } from './dto/update-identification.dto';
import { detectImageType, type ImageMimeType } from './image-type';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// devuelve el tipo real de la foto, leído de sus bytes (el mimetype que manda el cliente no se usa).
function validateImage(file?: Express.Multer.File): ImageMimeType {
  if (!file) {
    throw new BadRequestException('No se recibió ninguna imagen');
  }

  const mimeType = detectImageType(file.buffer);
  if (!mimeType) {
    throw new BadRequestException(
      'El archivo debe ser una imagen JPEG, PNG, WebP o HEIC',
    );
  }

  return mimeType;
}

// manda una foto guardada en uploads. Las fotos no cambian nunca: el teléfono puede cachearlas.
function sendImage(res: Response, imageFile: string, uploadsDir: string) {
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.sendFile(imageFile, { root: uploadsDir }, (err) => {
    // ej: la fila existe pero el archivo se borró a mano de la carpeta.
    if (err && !res.headersSent) {
      res.status(404).json({ message: 'Foto no encontrada' });
    }
  });
}

@Controller('identification')
export class IdentificationController {
  constructor(private readonly identificationService: IdentificationService) {}

  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('identify')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_BYTES } }),
  )
  async identify(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthenticatedRequest,
    @Body() body: IdentifyDto,
  ) {
    const mimeType = validateImage(file);

    // latitud y longitud van juntas: si falta una, la ubicación no sirve.
    const hasLat = body.latitude !== undefined;
    if (hasLat !== (body.longitude !== undefined)) {
      throw new BadRequestException(
        'latitude y longitude tienen que venir juntas',
      );
    }

    return this.identificationService.identify(
      file.buffer,
      mimeType,
      req.user.userId,
      hasLat ? { latitude: body.latitude!, longitude: body.longitude! } : null,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('history')
  async getHistory(
    @Request() req: AuthenticatedRequest,
    @Query('tipo') tipo?: string,
  ) {
    return this.identificationService.getHistory(req.user.userId, tipo);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async getOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.identificationService.getOne(id, req.user.userId);
  }

  // devuelve la foto de una identificación. Límite más alto que el global
  // porque la colección pide muchas miniaturas de golpe (no llama a Gemini).
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @Get(':id/image')
  async getImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
    @Res() res: Response,
  ) {
    const imageFile = await this.identificationService.getImageFile(
      id,
      req.user.userId,
    );

    sendImage(res, imageFile, this.identificationService.uploadsDir);
  }

  // diagnostica una planta ya identificada con una foto de cerca. Usa una llamada a Gemini
  // (cuenta para el mismo tope diario que identify), por eso el mismo límite por minuto.
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post(':id/diagnose')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_BYTES } }),
  )
  async diagnose(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthenticatedRequest,
  ) {
    const mimeType = validateImage(file);

    return this.identificationService.diagnose(
      id,
      file.buffer,
      mimeType,
      req.user.userId,
    );
  }

  // "no es esta, es la otra": elige una de las alternativas como especie principal.
  // Puede llamar a Gemini (cuenta para el tope diario), por eso el mismo límite por minuto.
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post(':id/alternatives/:index')
  async chooseAlternative(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index', ParseIntPipe) index: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.identificationService.chooseAlternative(
      id,
      index,
      req.user.userId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/diagnoses')
  async getDiagnoses(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.identificationService.getDiagnoses(id, req.user.userId);
  }

  // para la pantalla Salud: el último diagnóstico de cada planta. No llama a Gemini.
  @UseGuards(JwtAuthGuard)
  @Get('diagnoses/latest')
  async getLatestDiagnoses(@Request() req: AuthenticatedRequest) {
    return this.identificationService.getLatestDiagnoses(req.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @Get('diagnoses/:diagnosisId/image')
  async getDiagnosisImage(
    @Param('diagnosisId', ParseUUIDPipe) diagnosisId: string,
    @Request() req: AuthenticatedRequest,
    @Res() res: Response,
  ) {
    const imageFile = await this.identificationService.getDiagnosisImageFile(
      diagnosisId,
      req.user.userId,
    );

    sendImage(res, imageFile, this.identificationService.uploadsDir);
  }

  // apodo, notas y favorita. No llama a Gemini.
  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
    @Body() body: UpdateIdentificationDto,
  ) {
    return this.identificationService.update(id, req.user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    await this.identificationService.remove(id, req.user.userId);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/auth-user';
import { GardenService } from './garden.service';
import {
  CreateGardenPlantDto,
  UpdateGardenPlantDto,
  WaterGardenPlantDto,
} from './dto/garden-plant.dto';

// "Mi jardín": plantas que el usuario tiene en casa y cuándo regarlas.
// Nada de esto llama a Gemini; alcanza con el límite global del throttler.
@UseGuards(JwtAuthGuard)
@Controller('garden')
export class GardenController {
  constructor(private readonly gardenService: GardenService) {}

  @Get()
  list(@Request() req: AuthenticatedRequest) {
    return this.gardenService.list(req.user.userId);
  }

  @Post()
  add(@Body() dto: CreateGardenPlantDto, @Request() req: AuthenticatedRequest) {
    return this.gardenService.add(req.user.userId, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGardenPlantDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.gardenService.update(id, req.user.userId, dto);
  }

  @Post(':id/water')
  @HttpCode(200)
  water(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WaterGardenPlantDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.gardenService.water(id, req.user.userId, dto);
  }

  @Delete(':id/waterings/:wateringId')
  @HttpCode(204)
  async removeWatering(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('wateringId', ParseUUIDPipe) wateringId: string,
    @Request() req: AuthenticatedRequest,
  ) {
    await this.gardenService.removeWatering(id, wateringId, req.user.userId);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    await this.gardenService.remove(id, req.user.userId);
  }
}

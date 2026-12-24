import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GardenController } from './garden.controller';
import { GardenService } from './garden.service';
import { GardenPlant } from './entities/garden-plant.entity';
import { Watering } from './entities/watering.entity';
import { Identification } from '../identification/entities/identification.entity';

@Module({
  imports: [TypeOrmModule.forFeature([GardenPlant, Watering, Identification])],
  controllers: [GardenController],
  providers: [GardenService],
})
export class GardenModule {}

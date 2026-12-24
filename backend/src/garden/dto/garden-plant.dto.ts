import {
  IsDateString,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

// lo que se puede cambiar de una planta del jardín (todo opcional).
export class UpdateGardenPlantDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  intervalDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  reminderHour?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(59)
  reminderMinute?: number;
}

// agregar una planta: qué identificación, y opcionalmente los mismos datos de arriba.
// Lo que no venga se completa con la sugerencia de Gemini (o 7 días), hoy y 9:00.
export class CreateGardenPlantDto extends UpdateGardenPlantDto {
  @IsUUID()
  identificationId!: string;

  @IsOptional()
  @IsDateString()
  lastWateredAt?: string;
}

// "Ya la regué". El día lo define el celular, porque el servidor no sabe su zona horaria.
export class WaterGardenPlantDto {
  // las 00:00 de hoy en el celular.
  @IsDateString()
  dayStart!: string;
}

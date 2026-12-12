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
  @IsDateString()
  lastWateredAt?: string;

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
}

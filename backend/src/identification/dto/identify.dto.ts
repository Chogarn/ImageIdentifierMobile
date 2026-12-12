import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude, IsOptional } from 'class-validator';

// campos de texto que acompañan a la foto en POST /identification/identify.
// llegan como strings (es multipart), por eso el @Type que los pasa a número.
// los dos son opcionales: sin permiso de ubicación se identifica igual, sin pin.
export class IdentifyDto {
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  longitude?: number;
}

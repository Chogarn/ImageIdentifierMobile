import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

// saca espacios de los bordes; un texto vacío es "borrarlo" (null).
const trimToNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || null : value;

// lo que el usuario puede cambiar de una identificación suya. Lo que no viene, no cambia.
export class UpdateIdentificationDto {
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(40)
  apodo?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(500)
  notas?: string | null;

  // no usa IsOptional porque dejaría pasar null, y la columna no lo acepta.
  @ValidateIf((dto: UpdateIdentificationDto) => dto.favorita !== undefined)
  @IsBoolean()
  favorita?: boolean;
}

import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

// saca espacios de los bordes; un texto vacío es "borrarlo" (null).
const trimToNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || null : value;

// lo que el usuario escribe sobre una identificación suya. Lo que no viene, no cambia.
export class UpdateNotesDto {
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
}

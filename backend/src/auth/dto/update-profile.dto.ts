import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// datos que el usuario puede cambiar de su cuenta. Solo cambian los que vienen.
// El email y el usuario no: cambiar el email pide confirmar la casilla con un correo.
export class UpdateProfileDto {
  // no usan IsOptional porque dejaría pasar null, y las columnas no lo aceptan.
  @ValidateIf((dto: UpdateProfileDto) => dto.nombre !== undefined)
  @Transform(trim)
  @IsNotEmpty()
  @IsString()
  @MaxLength(50)
  nombre?: string;

  @ValidateIf((dto: UpdateProfileDto) => dto.apellido !== undefined)
  @Transform(trim)
  @IsNotEmpty()
  @IsString()
  @MaxLength(50)
  apellido?: string;

  // vacío o null lo borra.
  @IsOptional()
  @Transform((params) => trim(params) || null)
  @IsString()
  @MaxLength(30)
  telefono?: string | null;
}

import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  // sin MinLength, igual que en el login: hay cuentas viejas con contraseñas de 6.
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  actual!: string;

  // mismos límites que en el registro.
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  nueva!: string;
}

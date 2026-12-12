import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

// sin MinLength en la contraseña: cuentas creadas cuando el mínimo era 6 tienen que poder entrar.
export class LoginDto {
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  password!: string;
}

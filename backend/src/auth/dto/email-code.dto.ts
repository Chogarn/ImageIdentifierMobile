import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

// pedir un código: para recuperar la contraseña o para reenviar el del registro.
export class EmailDto {
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class VerifyEmailDto extends EmailDto {
  @IsString()
  @Matches(/^\d{6}$/)
  codigo!: string;

  // la del registro: así el código solo activa la cuenta que creó esta misma persona.
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  password!: string;
}

export class ResetPasswordDto extends EmailDto {
  @IsString()
  @Matches(/^\d{6}$/)
  codigo!: string;

  // mismos límites que en el registro.
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  nueva!: string;
}

import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

// los MaxLength evitan que alguien guarde textos gigantes en la base.
export class RegisterDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(50)
  nombre!: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(50)
  apellido!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  telefono?: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(30)
  nombreUsuario!: string;

  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  // bcrypt solo usa los primeros 72 bytes: más largo daría la falsa idea de que el resto cuenta.
  @IsNotEmpty()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}

import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DeleteAccountDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  password!: string;
}

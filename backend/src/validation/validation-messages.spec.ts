import { BadRequestException, Type, ValidationPipe } from '@nestjs/common';
import { ChangePasswordDto } from '../auth/dto/change-password.dto';
import { RegisterDto } from '../auth/dto/register.dto';
import { UpdateGardenPlantDto } from '../garden/dto/garden-plant.dto';
import { validationExceptionFactory } from './validation-messages';

// pasa por el ValidationPipe real: si class-validator cambia sus textos, esto lo detecta.
describe('validationExceptionFactory', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: validationExceptionFactory,
  });

  const messagesFor = async (metatype: Type, body: object) => {
    const error: unknown = await pipe
      .transform(body, { type: 'body', metatype })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    return (
      (error as BadRequestException).getResponse() as { message: string[] }
    ).message;
  };

  const valid = {
    nombre: 'Ana',
    apellido: 'Pérez',
    nombreUsuario: 'ana',
    email: 'ana@ejemplo.com',
    password: '12345678',
  };

  it('avisa que el email está mal escrito', async () => {
    expect(await messagesFor(RegisterDto, { ...valid, email: 'ana@' })).toEqual(
      ['El email no es válido, revisá que esté bien escrito'],
    );
  });

  it('da un solo mensaje por campo, también si falta', async () => {
    expect(
      await messagesFor(RegisterDto, {
        ...valid,
        email: '',
        nombre: undefined,
      }),
    ).toEqual(['Falta el nombre', 'Falta el email']);
  });

  it('incluye los límites', async () => {
    expect(
      await messagesFor(RegisterDto, { ...valid, nombre: 'a'.repeat(51) }),
    ).toEqual(['Máximo 50 caracteres en el nombre']);
    expect(
      await messagesFor(ChangePasswordDto, { actual: 'x', nueva: 'corta' }),
    ).toEqual(['Mínimo 8 caracteres en la contraseña nueva']);
    expect(
      await messagesFor(UpdateGardenPlantDto, { intervalDays: 61 }),
    ).toEqual(['El máximo para los días entre riegos es 60']);
  });

  it('traduce también lo que no tiene regla propia o no conoce', async () => {
    expect(await messagesFor(RegisterDto, { ...valid, telefono: 5 })).toEqual([
      'Máximo 30 caracteres en el teléfono',
    ]);
    expect(await messagesFor(RegisterDto, { ...valid, rol: 'admin' })).toEqual([
      'Dato no válido en "rol"',
    ]);
  });
});

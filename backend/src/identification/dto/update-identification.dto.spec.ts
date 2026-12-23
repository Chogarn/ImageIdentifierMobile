import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateIdentificationDto } from './update-identification.dto';

describe('UpdateIdentificationDto', () => {
  it('saca los espacios y convierte lo vacío en null', async () => {
    const dto = plainToInstance(UpdateIdentificationDto, {
      apodo: '  La del balcón ',
      notas: '   ',
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toEqual({ apodo: 'La del balcón', notas: null });
  });

  it('rechaza textos demasiado largos o que no son texto', async () => {
    const dto = plainToInstance(UpdateIdentificationDto, {
      apodo: 'a'.repeat(41),
      notas: 123,
    });

    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toEqual(['apodo', 'notas']);
  });

  it('favorita es opcional, pero si viene tiene que ser true o false', async () => {
    const errorsFor = (favorita: unknown) =>
      validate(plainToInstance(UpdateIdentificationDto, { favorita }));

    expect(await errorsFor(true)).toHaveLength(0);
    expect(await errorsFor(undefined)).toHaveLength(0);
    expect(await errorsFor(null)).toHaveLength(1);
    expect(await errorsFor('true')).toHaveLength(1);
  });
});

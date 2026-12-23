import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateNotesDto } from './update-notes.dto';

describe('UpdateNotesDto', () => {
  it('saca los espacios y convierte lo vacío en null', async () => {
    const dto = plainToInstance(UpdateNotesDto, {
      apodo: '  La del balcón ',
      notas: '   ',
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toEqual({ apodo: 'La del balcón', notas: null });
  });

  it('rechaza textos demasiado largos o que no son texto', async () => {
    const dto = plainToInstance(UpdateNotesDto, {
      apodo: 'a'.repeat(41),
      notas: 123,
    });

    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toEqual(['apodo', 'notas']);
  });
});

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateProfileDto } from './update-profile.dto';

const errorsFor = async (data: object) =>
  (await validate(plainToInstance(UpdateProfileDto, data))).map(
    (e) => e.property,
  );

describe('UpdateProfileDto', () => {
  it('saca los espacios y convierte el teléfono vacío en null', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      nombre: '  Ana ',
      telefono: '  ',
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.nombre).toBe('Ana');
    expect(dto.telefono).toBeNull();
  });

  it('si no viene un campo, no lo toca', async () => {
    expect(await errorsFor({})).toEqual([]);
    expect(plainToInstance(UpdateProfileDto, {}).telefono).toBeUndefined();
  });

  it('rechaza nombre o apellido vacíos, null o muy largos', async () => {
    expect(await errorsFor({ nombre: '   ', apellido: null })).toEqual([
      'nombre',
      'apellido',
    ]);
    expect(await errorsFor({ nombre: 'a'.repeat(51) })).toEqual(['nombre']);
  });
});

import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { EmailCodeService } from './email-code.service';
import { EmailCode } from './entities/email-code.entity';

describe('EmailCodeService', () => {
  const codes = {
    upsert: jest.fn(),
    increment: jest.fn(),
    findOneBy: jest.fn(),
    delete: jest.fn(),
  };
  const service = new EmailCodeService(
    codes as unknown as Repository<EmailCode>,
    { getOrThrow: () => 'secreto' } as unknown as ConfigService,
  );

  // crea un código y deja la base simulada con esa fila.
  async function issue(): Promise<string> {
    const code = await service.issue('u1', 'verify');
    const [[row]] = codes.upsert.mock.calls as [[EmailCode]];
    codes.findOneBy.mockResolvedValue(row);
    return code;
  }

  beforeEach(() => {
    jest.resetAllMocks();
    codes.increment.mockResolvedValue({ affected: 1 });
    codes.delete.mockResolvedValue({ affected: 1 });
  });

  it('da 6 números y no los guarda legibles', async () => {
    const code = await issue();

    expect(code).toMatch(/^\d{6}$/);
    expect(JSON.stringify(codes.upsert.mock.calls)).not.toContain(`"${code}"`);
  });

  it('acepta el correcto y lo borra', async () => {
    const code = await issue();

    await expect(service.consume('u1', 'verify', code)).resolves.toBe(true);
    expect(codes.delete).toHaveBeenCalledTimes(1);
  });

  it('rechaza uno equivocado, y el de otro uso', async () => {
    const code = await issue();
    const other = code === '000000' ? '000001' : '000000';

    await expect(service.consume('u1', 'verify', other)).resolves.toBe(false);
    await expect(service.consume('u1', 'reset', code)).resolves.toBe(false);
    expect(codes.delete).not.toHaveBeenCalled();
  });

  it('vencido o con 5 intentos no se mira, aunque sea el correcto', async () => {
    const code = await issue();
    codes.increment.mockResolvedValue({ affected: 0 });

    await expect(service.consume('u1', 'verify', code)).resolves.toBe(false);
    expect(codes.findOneBy).not.toHaveBeenCalled();
  });

  it('si otro pedido lo usó primero, este no entra', async () => {
    const code = await issue();
    codes.delete.mockResolvedValue({ affected: 0 });

    await expect(service.consume('u1', 'verify', code)).resolves.toBe(false);
  });
});

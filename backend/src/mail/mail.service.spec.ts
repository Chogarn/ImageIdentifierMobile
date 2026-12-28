import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

describe('MailService sin SMTP_HOST', () => {
  const service = new MailService(new ConfigService({}));
  const mail = { subject: 'Hola', text: 'código 123456' };
  const { VERCEL } = process.env;
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    warn.mockRestore();
    if (VERCEL === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = VERCEL;
  });

  it('en la PC lo muestra en la consola', async () => {
    delete process.env.VERCEL;

    await service.send('ana@x.com', mail);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('123456'));
  });

  it('en Vercel falla y no deja el código en los registros', async () => {
    process.env.VERCEL = '1';

    await expect(service.send('ana@x.com', mail)).rejects.toThrow('SMTP_HOST');
    expect(warn).not.toHaveBeenCalled();
  });
});

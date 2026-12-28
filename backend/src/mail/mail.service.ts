import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';

export interface Mail {
  subject: string;
  text: string;
}

const TIMEOUT_MS = 15_000;

// correos por SMTP común: sirve con Gmail o con cualquier otro cambiando las variables SMTP_*.
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

  // lanza si no se pudo enviar.
  async send(to: string, { subject, text }: Mail): Promise<void> {
    const host = this.configService.get<string>('SMTP_HOST');

    if (!host) {
      // en el servidor publicado los códigos nunca pueden terminar en los registros.
      if (process.env.VERCEL) throw new Error('Falta configurar SMTP_HOST');
      this.logger.warn(`Correo sin enviar (falta SMTP_HOST)\n${to}\n${text}`);
      return;
    }

    const user = this.configService.getOrThrow<string>('SMTP_USER');
    const port = Number(this.configService.get('SMTP_PORT') ?? 465);
    const transport = createTransport({
      host,
      port,
      secure: port === 465,
      // en los demás puertos exige cifrar antes de mandar la contraseña.
      requireTLS: port !== 465,
      auth: {
        user,
        pass: this.configService.getOrThrow<string>('SMTP_PASSWORD'),
      },
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: TIMEOUT_MS,
    });

    await transport.sendMail({
      from: { name: 'Plant Identifier', address: user },
      to,
      subject,
      text,
    });
  }
}

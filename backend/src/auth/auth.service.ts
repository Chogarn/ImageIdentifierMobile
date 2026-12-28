import {
  BadRequestException,
  Injectable,
  ConflictException,
  ForbiddenException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Raw, Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { waitUntil } from '@vercel/functions';
import * as bcrypt from 'bcrypt';
import { User } from '../users/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import type { JwtPayload } from './auth-user';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ResetPasswordDto, VerifyEmailDto } from './dto/email-code.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { IdentificationService } from '../identification/identification.service';
import { AttemptLimitService, attemptLimits } from './attempt-limit.service';
import { EmailCodeService } from './email-code.service';
import { MailService } from '../mail/mail.service';
import {
  alreadyRegisteredMail,
  resetMail,
  verifyMail,
} from '../mail/mail-texts';

const UNVERIFIED_TTL_MS = 7 * 24 * 60 * 60_000;

// un solo mensaje para todo: no dice si falla el código o si la cuenta no existe.
const WRONG_CODE = 'El código no es correcto o ya venció.';

// datos del usuario que se le devuelven a la app (nunca incluye la contraseña).
function toPublicUser(user: User) {
  return {
    id: user.id,
    nombre: user.nombre,
    apellido: user.apellido,
    email: user.email,
    nombreUsuario: user.nombreUsuario,
    telefono: user.telefono,
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly identificationService: IdentificationService,
    private readonly attemptLimit: AttemptLimitService,
    private readonly emailCodes: EmailCodeService,
    private readonly mailService: MailService,
  ) {}

  // Juan@x.com y juan@x.com son la misma cuenta: los teclados ponen mayúscula solos.
  // Primero la coincidencia exacta, por si hay cuentas viejas que solo difieren en eso.
  private async findByEmail(email: string): Promise<User | null> {
    return (
      (await this.usersRepository.findOne({ where: { email } })) ??
      (await this.usersRepository.findOne({
        where: {
          email: Raw((column) => `LOWER(${column}) = :email`, {
            email: email.toLowerCase(),
          }),
        },
      }))
    );
  }

  // contesta lo mismo tenga o no cuenta ese correo: si no, serviría para averiguar quién
  // usa la app. Al que ya tiene cuenta se le avisa por correo.
  async register(registerDto: RegisterDto, ip: string): Promise<void> {
    // cuentan todos, también los que salen bien: frena a quien crea cuentas en cadena.
    await this.attemptLimit.take([attemptLimits.registerIp(ip)]);
    await this.deleteStaleSignups();

    const { nombre, apellido, telefono, nombreUsuario } = registerDto;
    const email = registerDto.email.toLowerCase();

    // el nombre de usuario sí se avisa, sin mirar de quién es el correo.
    const usernameOwner = await this.usersRepository.findOne({
      where: { nombreUsuario },
    });
    if (
      usernameOwner &&
      (usernameOwner.emailVerified || usernameOwner.email !== email)
    ) {
      throw new ConflictException(
        'Ese nombre de usuario ya está en uso. Si es tuyo, iniciá sesión o recuperá tu contraseña.',
      );
    }

    const mailAttempt = await this.attemptLimit.take(
      attemptLimits.mails('signup', email, ip),
    );
    const data = {
      nombre,
      apellido,
      telefono: telefono ?? null,
      nombreUsuario,
      email,
      password: await bcrypt.hash(registerDto.password, 10),
    };

    try {
      await this.sendSignupMail(email, await this.saveSignup(data));
    } catch (error) {
      // el correo no salió: que pueda reintentar sin esperar.
      await this.attemptLimit.release(mailAttempt);
      this.logger.error('No se pudo mandar el correo del registro', error);
      throw new ServiceUnavailableException(
        'No pudimos mandarte el correo. Reintentá en un rato.',
      );
    }
  }

  // guarda el alta sin confirmar. Si ese correo ya tenía una sin confirmar, vale la última
  // (pudo equivocarse en algún dato). Devuelve null si la cuenta ya está confirmada.
  private async saveSignup(
    data: Pick<
      User,
      | 'nombre'
      | 'apellido'
      | 'telefono'
      | 'nombreUsuario'
      | 'email'
      | 'password'
    >,
  ): Promise<string | null> {
    const existing = await this.findByEmail(data.email);

    if (!existing) {
      const { id } = await this.usersRepository.save(
        this.usersRepository.create(data),
      );
      return id;
    }

    // la condición va en el mismo UPDATE: si se confirmó recién, no la pisa.
    const { affected } = await this.usersRepository.update(
      { id: existing.id, emailVerified: false },
      { ...data, createdAt: new Date() },
    );
    return affected ? existing.id : null;
  }

  private async sendSignupMail(
    email: string,
    unverifiedId: string | null,
  ): Promise<void> {
    await this.mailService.send(
      email,
      unverifiedId
        ? verifyMail(await this.emailCodes.issue(unverifiedId, 'verify'))
        : alreadyRegisteredMail(),
    );
  }

  // no tienen ningún dato que perder: sin confirmar no se puede entrar.
  private async deleteStaleSignups(): Promise<void> {
    await this.usersRepository.delete({
      emailVerified: false,
      createdAt: LessThan(new Date(Date.now() - UNVERIFIED_TTL_MS)),
    });
  }

  // confirma el correo y entra. Pide también la contraseña del registro: si otra persona
  // se registró con este correo, su cuenta no se activa con el código que recibe el dueño.
  async verifyEmail({ email, password, codigo }: VerifyEmailDto, ip: string) {
    await this.attemptLimit.take([attemptLimits.codeIp(ip)]);

    const user = await this.findByEmail(email);
    if (
      !user ||
      user.emailVerified ||
      !(await bcrypt.compare(password, user.password)) ||
      !(await this.emailCodes.consume(user.id, 'verify', codigo))
    ) {
      throw new BadRequestException(WRONG_CODE);
    }

    // solo si la contraseña sigue siendo la que se acaba de comprobar.
    const { affected } = await this.usersRepository.update(
      { id: user.id, password: user.password },
      { emailVerified: true },
    );
    if (!affected) throw new BadRequestException(WRONG_CODE);

    return this.createSession(user);
  }

  // otro código para confirmar el correo.
  async resendCode(email: string, ip: string): Promise<void> {
    await this.attemptLimit.take(attemptLimits.mails('signup', email, ip));

    this.afterResponse(async () => {
      const user = await this.findByEmail(email);
      if (user) {
        await this.sendSignupMail(
          user.email,
          user.emailVerified ? null : user.id,
        );
      }
    });
  }

  async forgotPassword(email: string, ip: string): Promise<void> {
    await this.attemptLimit.take(attemptLimits.mails('reset', email, ip));

    this.afterResponse(async () => {
      const user = await this.findByEmail(email);
      if (user) {
        const code = await this.emailCodes.issue(user.id, 'reset');
        await this.mailService.send(user.email, resetMail(code));
      }
    });
  }

  // cierra la sesión en todos los celulares y entra en este. El código también prueba que
  // el correo es suyo, así que la cuenta queda confirmada.
  async resetPassword({ email, codigo, nueva }: ResetPasswordDto, ip: string) {
    await this.attemptLimit.take([attemptLimits.codeIp(ip)]);

    // se cifra antes de mirar si la cuenta existe, para tardar lo mismo.
    const password = await bcrypt.hash(nueva, 10);
    const user = await this.findByEmail(email);
    if (!user || !(await this.emailCodes.consume(user.id, 'reset', codigo))) {
      throw new BadRequestException(WRONG_CODE);
    }

    user.password = password;
    user.tokenVersion += 1;
    user.emailVerified = true;
    const saved = await this.usersRepository.save(user);
    await this.emailCodes.clear(user.id);
    // si se había bloqueado probando contraseñas, ya puede entrar.
    await this.attemptLimit.clear(attemptLimits.loginEmail(email));

    return this.createSession(saved);
  }

  // para lo que depende de si la cuenta existe: se contesta antes, así la demora no lo
  // delata. waitUntil hace que Vercel no congele el proceso hasta que termine.
  private afterResponse(work: () => Promise<void>): void {
    waitUntil(
      work().catch((error: unknown) =>
        this.logger.error('No se pudo mandar un correo', error),
      ),
    );
  }

  async login(loginDto: LoginDto, ip: string) {
    const { email, password } = loginDto;
    const byEmail = attemptLimits.loginEmail(email);
    // cuenta también los emails que no existen: así el bloqueo no delata qué cuentas hay.
    const attempt = await this.attemptLimit.take([
      byEmail,
      attemptLimits.loginIp(ip),
    ]);

    const user = await this.findByEmail(email);

    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordMatches = await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // de la IP se descuenta solo este intento: si se borraran todos, quien ataca podría
    // volver a cero entrando cada tanto con una cuenta propia.
    await this.attemptLimit.release(attempt);
    await this.attemptLimit.clear(byEmail);

    // recién acá, con la contraseña correcta: antes delataría qué correos hay. Es el único
    // 403 del login, y la app lo usa para pedir el código.
    if (!user.emailVerified) {
      throw new ForbiddenException('Falta confirmar tu correo');
    }

    return this.createSession(user);
  }

  // un token nuevo, con otros 30 días. La app lo pide al abrirse.
  async refresh(userId: string) {
    return this.createSession(await this.findById(userId));
  }

  private async createSession(user: User) {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      v: user.tokenVersion,
    };

    return {
      access_token: await this.jwtService.signAsync(payload),
      user: toPublicUser(user),
    };
  }

  // el token solo trae id y email; acá se lee el usuario completo para que la app
  // tenga nombre, apellido, etc. también al restaurar la sesión.
  async getProfile(userId: string) {
    return toPublicUser(await this.findById(userId));
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.findById(userId);

    if (dto.nombre !== undefined) user.nombre = dto.nombre;
    if (dto.apellido !== undefined) user.apellido = dto.apellido;
    if (dto.telefono !== undefined) user.telefono = dto.telefono;

    return toPublicUser(await this.usersRepository.save(user));
  }

  // cierra la sesión en todos los celulares: el que hizo el cambio sigue con el token que
  // se devuelve acá.
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.findById(userId);

    await this.checkCurrentPassword(
      user,
      dto.actual,
      'La contraseña actual no es correcta',
    );

    user.password = await bcrypt.hash(dto.nueva, 10);
    user.tokenVersion += 1;
    await this.emailCodes.clear(user.id);
    return this.createSession(await this.usersRepository.save(user));
  }

  // los tokens de la cuenta dejan de valer solos: JwtStrategy ya no la encuentra.
  async deleteAccount(userId: string, dto: DeleteAccountDto): Promise<void> {
    const user = await this.findById(userId);

    await this.checkCurrentPassword(
      user,
      dto.password,
      'La contraseña no es correcta',
    );

    await this.identificationService.deleteUserAndData(user.id);
  }

  private async checkCurrentPassword(
    user: User,
    password: string,
    errorMessage: string,
  ): Promise<void> {
    const limit = attemptLimits.currentPassword(user.id);
    await this.attemptLimit.take([limit]);

    // 403 y no 401: con un 401 la app entiende que venció la sesión y la cierra.
    if (!(await bcrypt.compare(password, user.password))) {
      throw new ForbiddenException(errorMessage);
    }

    await this.attemptLimit.clear(limit);
  }

  private async findById(userId: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    return user;
  }
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuthService } from './auth.service';
import { AttemptLimitService } from './attempt-limit.service';
import { EmailCodeService } from './email-code.service';
import { MailService, type Mail } from '../mail/mail.service';
import { RegisterDto } from './dto/register.dto';
import { User } from '../users/entities/user.entity';
import { IdentificationService } from '../identification/identification.service';

describe('AuthService', () => {
  let service: AuthService;
  const usersRepository = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const jwtService = { signAsync: jest.fn() };
  const identificationService = { deleteUserAndData: jest.fn() };
  const attemptLimit = {
    take: jest.fn(),
    release: jest.fn(),
    clear: jest.fn(),
  };

  const emailCodes = {
    issue: jest.fn(),
    consume: jest.fn(),
    clear: jest.fn(),
  };
  const mailService = { send: jest.fn() };
  const lastMail = () => (mailService.send.mock.lastCall as [string, Mail])[1];

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    emailCodes.issue.mockResolvedValue('123456');
    usersRepository.save.mockImplementation((user: User) =>
      Promise.resolve({ ...user, id: 'u1' }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: usersRepository },
        { provide: JwtService, useValue: jwtService },
        { provide: IdentificationService, useValue: identificationService },
        { provide: AttemptLimitService, useValue: attemptLimit },
        { provide: EmailCodeService, useValue: emailCodes },
        { provide: MailService, useValue: mailService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('email sin distinguir mayúsculas', () => {
    const datos = {
      nombre: 'Ana',
      apellido: 'Paz',
      nombreUsuario: 'ana',
      email: 'Ana@X.com',
      password: 'clave-de-prueba',
    };

    it('login encuentra la cuenta aunque el email venga con mayúscula', async () => {
      const user = {
        id: 'u1',
        email: 'ana@x.com',
        emailVerified: true,
        password: await bcrypt.hash(datos.password, 4),
      };
      // la búsqueda exacta no la encuentra; la que ignora mayúsculas sí.
      usersRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(user);
      jwtService.signAsync.mockResolvedValue('token');

      const result = await service.login(datos, '1.2.3.4');

      expect(result.access_token).toBe('token');
      expect(result.user.email).toBe('ana@x.com');
    });

    it('registro guarda el email en minúsculas', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      await service.register(datos, '1.2.3.4');

      expect(usersRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'ana@x.com' }),
      );
    });
  });

  describe('registro', () => {
    const datos = {
      nombre: 'Ana',
      apellido: 'Paz',
      nombreUsuario: 'ana',
      email: 'ana@x.com',
      password: 'clave-de-prueba',
    };

    it('cuenta nueva: manda el código', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      await service.register(datos, '1.2.3.4');

      expect(emailCodes.issue).toHaveBeenCalledWith('u1', 'verify');
      expect(lastMail().text).toContain('123456');
    });

    it('correo con cuenta: contesta igual, avisa por correo y no toca nada', async () => {
      usersRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValue({ id: 'u1', email: 'ana@x.com' });
      usersRepository.update.mockResolvedValue({ affected: 0 });

      await expect(service.register(datos, '1.2.3.4')).resolves.toBeUndefined();

      expect(usersRepository.save).not.toHaveBeenCalled();
      expect(usersRepository.update).toHaveBeenCalledWith(
        { id: 'u1', emailVerified: false },
        expect.anything(),
      );
      expect(emailCodes.issue).not.toHaveBeenCalled();
      expect(lastMail().subject).toContain('Ya tenés una cuenta');
    });

    it('nombre de usuario ajeno: lo avisa y no manda nada', async () => {
      usersRepository.findOne.mockResolvedValue({
        id: 'u2',
        email: 'otra@x.com',
        emailVerified: false,
      });

      await expect(service.register(datos, '1.2.3.4')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(mailService.send).not.toHaveBeenCalled();
    });

    it('si el correo no sale, avisa y deja reintentar', async () => {
      attemptLimit.take.mockResolvedValue(['m1']);
      usersRepository.findOne.mockResolvedValue(null);
      mailService.send.mockRejectedValue(new Error('smtp'));

      await expect(service.register(datos, '1.2.3.4')).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(attemptLimit.release).toHaveBeenCalledWith(['m1']);
    });
  });

  describe('verifyEmail', () => {
    const dto = { email: 'ana@x.com', password: 'clave', codigo: '123456' };
    const user = async (emailVerified = false) => ({
      id: 'u1',
      email: 'ana@x.com',
      emailVerified,
      password: await bcrypt.hash('clave', 4),
    });

    it('con el código correcto confirma y entra', async () => {
      usersRepository.findOne.mockResolvedValue(await user());
      usersRepository.update.mockResolvedValue({ affected: 1 });
      emailCodes.consume.mockResolvedValue(true);
      jwtService.signAsync.mockResolvedValue('token');

      const result = await service.verifyEmail(dto, '1.2.3.4');

      expect(result.access_token).toBe('token');
    });

    it.each([
      ['otra contraseña', false, { ...dto, password: 'otra' }],
      ['cuenta ya confirmada', true, dto],
    ])('%s: rechaza sin mirar el código', async (_, verified, body) => {
      usersRepository.findOne.mockResolvedValue(await user(verified));
      emailCodes.consume.mockResolvedValue(true);

      await expect(service.verifyEmail(body, '1.2.3.4')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(emailCodes.consume).not.toHaveBeenCalled();
    });

    it('si la contraseña cambió en el medio, no confirma', async () => {
      usersRepository.findOne.mockResolvedValue(await user());
      usersRepository.update.mockResolvedValue({ affected: 0 });
      emailCodes.consume.mockResolvedValue(true);

      await expect(service.verifyEmail(dto, '1.2.3.4')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('recuperar la contraseña', () => {
    it('contesta igual tenga o no cuenta, y solo escribe si tiene', async () => {
      usersRepository.findOne.mockResolvedValue(null);
      await service.forgotPassword('nadie@x.com', '1.2.3.4');
      await new Promise(setImmediate);
      expect(mailService.send).not.toHaveBeenCalled();

      usersRepository.findOne.mockResolvedValue({ id: 'u1', email: 'a@x.com' });
      await service.forgotPassword('a@x.com', '1.2.3.4');
      await new Promise(setImmediate);
      expect(emailCodes.issue).toHaveBeenCalledWith('u1', 'reset');
      expect(lastMail().text).toContain('123456');
    });

    it('si el correo falla después de contestar, no rompe nada', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', email: 'a@x.com' });
      mailService.send.mockRejectedValue(new Error('smtp'));

      await expect(
        service.forgotPassword('a@x.com', '1.2.3.4'),
      ).resolves.toBeUndefined();
      await new Promise(setImmediate);
    });

    it('con el código cambia la contraseña y cierra las otras sesiones', async () => {
      const user = {
        id: 'u1',
        email: 'a@x.com',
        password: 'hash-viejo',
        tokenVersion: 3,
        emailVerified: false,
      };
      usersRepository.findOne.mockResolvedValue(user);
      emailCodes.consume.mockResolvedValue(true);

      await service.resetPassword(
        { email: 'a@x.com', codigo: '123456', nueva: 'clave-nueva' },
        '1.2.3.4',
      );

      expect(await bcrypt.compare('clave-nueva', user.password)).toBe(true);
      expect(user).toMatchObject({ tokenVersion: 4, emailVerified: true });
      expect(emailCodes.clear).toHaveBeenCalledWith('u1');
    });

    it('con un código equivocado no cambia nada', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1' });
      emailCodes.consume.mockResolvedValue(false);

      await expect(
        service.resetPassword(
          { email: 'a@x.com', codigo: '000000', nueva: 'clave-nueva' },
          '1.2.3.4',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(usersRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('límite de intentos', () => {
    const login = { email: 'ana@x.com', password: 'clave' };

    it('sin confirmar el correo no entra: 403, y solo con la contraseña correcta', async () => {
      usersRepository.findOne.mockResolvedValue({
        id: 'u1',
        password: await bcrypt.hash('clave', 4),
        emailVerified: false,
      });

      await expect(service.login(login, '1.2.3.4')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        service.login({ ...login, password: 'otra' }, '1.2.3.4'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('si el login falla, el intento queda contado', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      await expect(service.login(login, '1.2.3.4')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(attemptLimit.take).toHaveBeenCalledTimes(1);
      expect(attemptLimit.release).not.toHaveBeenCalled();
      expect(attemptLimit.clear).not.toHaveBeenCalled();
    });

    it('si entra bien, se descuenta el intento', async () => {
      attemptLimit.take.mockResolvedValue(['a1', 'a2']);
      usersRepository.findOne.mockResolvedValue({
        id: 'u1',
        emailVerified: true,
        password: await bcrypt.hash('clave', 4),
      });

      await service.login(login, '1.2.3.4');

      expect(attemptLimit.release).toHaveBeenCalledWith(['a1', 'a2']);
      expect(attemptLimit.clear).toHaveBeenCalledTimes(1);
    });

    it('con demasiados intentos ni mira la contraseña', async () => {
      attemptLimit.take.mockRejectedValue(new Error('429'));

      await expect(service.login(login, '1.2.3.4')).rejects.toThrow('429');
      await expect(
        service.register({ ...login } as RegisterDto, '1.2.3.4'),
      ).rejects.toThrow('429');
      expect(usersRepository.findOne).not.toHaveBeenCalled();
    });
  });

  describe('updateProfile', () => {
    it('cambia solo lo que viene y no devuelve la contraseña', async () => {
      usersRepository.findOne.mockResolvedValue({
        id: 'u1',
        nombre: 'Ana',
        apellido: 'Paz',
        telefono: '123',
        password: 'hash-secreto',
      });
      usersRepository.save.mockImplementation((user: User) =>
        Promise.resolve(user),
      );

      const profile = await service.updateProfile('u1', {
        nombre: 'Anita',
        telefono: null,
      });

      expect(profile).toMatchObject({
        nombre: 'Anita',
        apellido: 'Paz',
        telefono: null,
      });
      expect(profile).not.toHaveProperty('password');
    });
  });

  describe('changePassword', () => {
    it('guarda la nueva cifrada y deja sin efecto los tokens anteriores', async () => {
      const user = {
        id: 'u1',
        email: 'a@x.com',
        password: await bcrypt.hash('clave-vieja', 4),
        tokenVersion: 3,
      };
      usersRepository.findOne.mockResolvedValue(user);
      usersRepository.save.mockResolvedValue(user);
      jwtService.signAsync.mockResolvedValue('token-nuevo');

      const result = await service.changePassword('u1', {
        actual: 'clave-vieja',
        nueva: 'clave-nueva',
      });

      expect(usersRepository.save).toHaveBeenCalledWith(user);
      expect(await bcrypt.compare('clave-nueva', user.password)).toBe(true);
      expect(result.access_token).toBe('token-nuevo');
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 'u1',
        email: 'a@x.com',
        v: 4,
      });
    });

    it('da 403 (no 401) si la actual está mal, y no guarda nada', async () => {
      usersRepository.findOne.mockResolvedValue({
        id: 'u1',
        password: await bcrypt.hash('clave-vieja', 4),
      });

      await expect(
        service.changePassword('u1', { actual: 'otra', nueva: 'clave-nueva' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(usersRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('deleteAccount', () => {
    beforeEach(async () => {
      usersRepository.findOne.mockResolvedValue({
        id: 'u1',
        password: await bcrypt.hash('clave', 4),
      });
    });

    it('borra la cuenta si la contraseña es correcta', async () => {
      await service.deleteAccount('u1', { password: 'clave' });

      expect(identificationService.deleteUserAndData).toHaveBeenCalledWith(
        'u1',
      );
    });

    it('da 403 y no borra nada si está mal', async () => {
      await expect(
        service.deleteAccount('u1', { password: 'otra' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(identificationService.deleteUserAndData).not.toHaveBeenCalled();
    });
  });

  describe('getProfile', () => {
    it('devuelve el usuario completo sin la contraseña', async () => {
      usersRepository.findOne.mockResolvedValue({
        id: 'u1',
        nombre: 'Bruno',
        apellido: 'Muzzio',
        email: 'b@x.com',
        nombreUsuario: 'bruno',
        telefono: null,
        password: 'hash-secreto',
      });

      const profile = await service.getProfile('u1');

      expect(profile).toMatchObject({ id: 'u1', nombre: 'Bruno' });
      expect(profile).not.toHaveProperty('password');
    });

    it('lanza 401 si el usuario ya no existe', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      await expect(service.getProfile('u1')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });
});

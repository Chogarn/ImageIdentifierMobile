import {
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuthService } from './auth.service';
import { AttemptLimitService } from './attempt-limit.service';
import { RegisterDto } from './dto/register.dto';
import { User } from '../users/entities/user.entity';
import { IdentificationService } from '../identification/identification.service';

describe('AuthService', () => {
  let service: AuthService;
  const usersRepository = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const jwtService = { signAsync: jest.fn() };
  const identificationService = { deleteUserAndData: jest.fn() };
  const attemptLimit = {
    take: jest.fn(),
    release: jest.fn(),
    clear: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: usersRepository },
        { provide: JwtService, useValue: jwtService },
        { provide: IdentificationService, useValue: identificationService },
        { provide: AttemptLimitService, useValue: attemptLimit },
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
      usersRepository.create.mockImplementation((user: User) => user);
      usersRepository.save.mockImplementation((user: User) =>
        Promise.resolve(user),
      );

      const saved = await service.register(datos, '1.2.3.4');

      expect(saved.email).toBe('ana@x.com');
    });

    it('registro rechaza un email que ya existe con otras mayúsculas', async () => {
      usersRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'u1', email: 'ANA@x.com' });

      await expect(service.register(datos, '1.2.3.4')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(usersRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('límite de intentos', () => {
    const login = { email: 'ana@x.com', password: 'clave' };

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

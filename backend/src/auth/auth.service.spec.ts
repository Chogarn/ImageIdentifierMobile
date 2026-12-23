import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuthService } from './auth.service';
import { User } from '../users/entities/user.entity';

describe('AuthService', () => {
  let service: AuthService;
  const usersRepository = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const jwtService = { signAsync: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: usersRepository },
        { provide: JwtService, useValue: jwtService },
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

      const result = await service.login(datos);

      expect(result.access_token).toBe('token');
      expect(result.user.email).toBe('ana@x.com');
    });

    it('registro guarda el email en minúsculas', async () => {
      usersRepository.findOne.mockResolvedValue(null);
      usersRepository.create.mockImplementation((user: User) => user);
      usersRepository.save.mockImplementation((user: User) =>
        Promise.resolve(user),
      );

      const saved = await service.register(datos);

      expect(saved.email).toBe('ana@x.com');
    });

    it('registro rechaza un email que ya existe con otras mayúsculas', async () => {
      usersRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'u1', email: 'ANA@x.com' });

      await expect(service.register(datos)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(usersRepository.save).not.toHaveBeenCalled();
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

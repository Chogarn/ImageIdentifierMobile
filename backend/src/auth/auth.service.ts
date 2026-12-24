import {
  Injectable,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Raw, Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { User } from '../users/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import type { JwtPayload } from './auth-user';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { IdentificationService } from '../identification/identification.service';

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
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly identificationService: IdentificationService,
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

  async register(registerDto: RegisterDto) {
    const { nombreUsuario, password } = registerDto;
    const email = registerDto.email.toLowerCase();

    const existingUser =
      (await this.findByEmail(email)) ??
      (await this.usersRepository.findOne({ where: { nombreUsuario } }));

    if (existingUser) {
      throw new ConflictException(
        'Ya existe un usuario con ese email o nombre de usuario',
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = this.usersRepository.create({
      ...registerDto,
      email,
      password: hashedPassword,
    });

    const savedUser = await this.usersRepository.save(newUser);

    return toPublicUser(savedUser);
  }

  async login(loginDto: LoginDto) {
    const { email, password } = loginDto;

    const user = await this.findByEmail(email);

    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordMatches = await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciales inválidas');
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

    // 403 y no 401: con un 401 la app entiende que venció la sesión y la cierra.
    if (!(await bcrypt.compare(dto.actual, user.password))) {
      throw new ForbiddenException('La contraseña actual no es correcta');
    }

    user.password = await bcrypt.hash(dto.nueva, 10);
    user.tokenVersion += 1;
    return this.createSession(await this.usersRepository.save(user));
  }

  // los tokens de la cuenta dejan de valer solos: JwtStrategy ya no la encuentra.
  async deleteAccount(userId: string, dto: DeleteAccountDto): Promise<void> {
    const user = await this.findById(userId);

    if (!(await bcrypt.compare(dto.password, user.password))) {
      throw new ForbiddenException('La contraseña no es correcta');
    }

    await this.identificationService.deleteUserAndData(user.id);
  }

  private async findById(userId: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    return user;
  }
}

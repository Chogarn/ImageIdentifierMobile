import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

// un intento de login, registro o contraseña actual, para frenar a quien prueba muchos
// seguidos (ver AttemptLimitService). Las filas viejas se borran solas.
@Entity('auth_attempts')
@Index(['key', 'createdAt'])
export class AuthAttempt {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // a quién se le cuenta (un email, una IP o una cuenta), cifrado: acá no se guarda ningún
  // dato personal legible.
  @Column({ type: 'varchar', length: 64 })
  key!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  nombre!: string;

  @Column()
  apellido!: string;

  @Column({ type: 'varchar', nullable: true })
  telefono!: string | null;

  @Column({ unique: true })
  nombreUsuario!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  password!: string;

  // va dentro de cada token: al subirlo (cambio de contraseña) dejan de valer los anteriores.
  @Column({ type: 'int', default: 0 })
  tokenVersion!: number;

  // sin confirmar no se puede entrar, y la cuenta se borra a los 7 días (AuthService.register).
  @Column({ default: false })
  emailVerified!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}

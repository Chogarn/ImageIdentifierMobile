import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';

export type CodePurpose = 'verify' | 'reset';

// el código de 6 números que se mandó por correo (ver EmailCodeService). Uno solo por
// cuenta y uso: pedir otro reemplaza al anterior.
@Entity('email_codes')
export class EmailCode {
  @PrimaryColumn('uuid')
  userId!: string;

  @PrimaryColumn({ type: 'varchar', length: 10 })
  purpose!: CodePurpose;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  // cifrado: quien vea la base no puede usarlo.
  @Column({ type: 'varchar', length: 64 })
  codeHash!: string;

  @Column({ type: 'int', default: 0 })
  attempts!: number;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;
}

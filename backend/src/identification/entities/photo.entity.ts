import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

// los bytes de una foto subida. Va en una tabla aparte (y sin relación desde identifications ni
// diagnoses, que solo guardan el nombre en `imageFile`) para que los listados nunca carguen
// las imágenes: se leen únicamente al pedir una foto.
@Entity('photos')
export class Photo {
  // el valor de `imageFile` (ej: "<uuid>.jpeg").
  @PrimaryColumn({ type: 'varchar' })
  name!: string;

  @Column()
  mimeType!: string;

  @Column({ type: 'bytea' })
  data!: Buffer;

  // al borrar la cuenta, sus fotos se van en cascada.
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column()
  userId!: string;

  @CreateDateColumn()
  createdAt!: Date;
}

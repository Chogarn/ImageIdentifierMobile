import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

// una consulta a la IA. Se anota ANTES de hacerla y es lo único que miran los topes del
// día (ver ai-usage.service.ts). A los dos días se borra.
@Entity('ai_usage')
export class AiUsage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // al borrar la cuenta queda en null: la consulta sigue contando para el total, pero
  // ya no se sabe de quién fue.
  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'userId' })
  user!: User | null;

  @Column({ type: 'uuid', nullable: true })
  userId!: string | null;

  // la IA no llegó a dar una respuesta: cuenta para el total, no para la persona.
  @Column({ default: false })
  failed!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

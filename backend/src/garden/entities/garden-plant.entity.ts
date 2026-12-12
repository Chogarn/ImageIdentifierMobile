import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Identification } from '../../identification/entities/identification.entity';

// una planta que el usuario tiene en casa ("Mi jardín"), con su frecuencia de riego.
// Cuelga de una identificación ya hecha: no llama a Gemini ni cuenta para el tope diario.
// Los avisos los programa el celular (notificaciones locales) a partir de estos datos.
@Entity('garden_plants')
@Unique(['identificationId'])
export class GardenPlant {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Identification, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'identificationId' })
  identification!: Identification;

  @Column()
  identificationId!: string;

  @Column()
  userId!: string;

  // cada cuántos días regarla.
  @Column({ type: 'int' })
  intervalDays!: number;

  @Column({ type: 'timestamptz' })
  lastWateredAt!: Date;

  // hora del aviso, en la hora local del celular.
  @Column({ type: 'int', default: 9 })
  reminderHour!: number;

  @Column({ type: 'int', default: 0 })
  reminderMinute!: number;

  @CreateDateColumn()
  createdAt!: Date;
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Identification } from './identification.entity';

// diagnóstico de salud de una planta ya identificada, a partir de una foto de cerca.
// Cada fila es una llamada a Gemini: el tope diario cuenta estas filas junto con las
// identificaciones. Por eso no hay endpoint para borrarlas (borrar no devuelve cupo).
@Entity('diagnoses')
export class Diagnosis {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Identification, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'identificationId' })
  identification!: Identification;

  @Column()
  identificationId!: string;

  @Column()
  userId!: string;

  // "sana": no se ve nada raro; "problema": se ve algo; "no_determinado": la foto no alcanza.
  @Column()
  estado!: string;

  @Column()
  problema!: string;

  @Column('text')
  causa!: string;

  @Column('text')
  tratamiento!: string;

  // "baja" | "media" | "alta": qué tan rápido conviene actuar.
  @Column()
  urgencia!: string;

  @Column({ type: 'varchar', nullable: true })
  imageFile!: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}

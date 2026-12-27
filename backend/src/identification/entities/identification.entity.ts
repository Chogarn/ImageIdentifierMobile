import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import type {
  Alternativa,
  IdentificationDetalles,
} from '../identification-detalles';

// esta es la tabla de identificaciones, que tiene una relación con la tabla de usuarios. Cada identificación pertenece a un usuario y se elimina en cascada si el usuario es eliminado.

@Entity('identifications')
export class Identification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  tipo!: string;

  @Column()
  nombreComun!: string;

  @Column()
  nombreCientifico!: string;

  @Column()
  familia!: string;

  @Column('text')
  descripcion!: string;

  @Column()
  nivelConfianza!: string;

  // 0 a 100: qué tan seguro está la IA de la especie principal.
  // null en las identificaciones de antes de que existiera este dato.
  @Column({ type: 'int', nullable: true })
  probabilidad!: number | null;

  // otras especies con las que se podría confundir (ver Alternativa).
  @Column({ type: 'jsonb', nullable: true })
  alternativas!: Alternativa[] | null;

  // 'plantnet' si la especie la reconoció Pl@ntNet (la app lo menciona). null = otra IA.
  @Column({ type: 'varchar', nullable: true })
  fuente!: string | null;

  // true si el usuario eligió otra especie de las alternativas.
  @Column({ default: false })
  corregida!: boolean;

  // nombre que le puso el usuario ("La del balcón"). null = se muestra la especie.
  @Column({ type: 'varchar', length: 40, nullable: true })
  apodo!: string | null;

  // texto libre del usuario.
  @Column({ type: 'varchar', length: 500, nullable: true })
  notas!: string | null;

  // true si el usuario la marcó con el corazón.
  @Column({ default: false })
  favorita!: boolean;

  // nombre de la foto en la tabla photos (ej: "<uuid>.jpeg").
  // null en las identificaciones viejas, de antes de que se guardaran las fotos.
  @Column({ type: 'varchar', nullable: true })
  imageFile!: string | null;

  // cuidados, salud y toxicidad (plantas) o hábitat y peligrosidad (animales).
  // null en las identificaciones viejas y en las no reconocidas.
  @Column({ type: 'jsonb', nullable: true })
  detalles!: IdentificationDetalles | null;

  // dónde estaba el teléfono al identificar (si el usuario dio permiso de ubicación).
  // null en las identificaciones viejas y cuando no hubo permiso o GPS.
  @Column({ type: 'double precision', nullable: true })
  latitude!: number | null;

  @Column({ type: 'double precision', nullable: true })
  longitude!: number | null;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column()
  userId!: string;

  @CreateDateColumn()
  createdAt!: Date;

  // borrado lógico: la fila queda en la base pero oculta del historial.
  // así el tope diario anti-costo de la IA sigue contando lo ya consumido.
  @DeleteDateColumn()
  deletedAt?: Date;
}

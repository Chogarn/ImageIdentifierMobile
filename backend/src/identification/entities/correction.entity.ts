import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

// cada vez que el usuario elige otra especie de las alternativas y hubo que pedirle
// la ficha a Gemini, se guarda una fila acá. El tope diario cuenta estas filas junto
// con identificaciones y diagnósticos. No hay endpoint para borrarlas (no devuelve cupo).
@Entity('corrections')
export class Correction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  identificationId!: string;

  @Column()
  userId!: string;

  @CreateDateColumn()
  createdAt!: Date;
}

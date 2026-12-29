import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

// cada vez que el usuario elige otra especie de las alternativas y hubo que pedirle
// la ficha a la IA, se guarda una fila acá. Los topes no las miran: cuentan ai_usage.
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

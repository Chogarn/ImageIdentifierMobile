import { CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// una llamada a Gemini hecha por una cuenta que después se borró. El tope diario cuenta
// estas filas: sin ellas, crear y borrar cuentas devolvería cupo.
// Es anónima a propósito: no agregar nada que permita saber de quién fue.
@Entity('deleted_account_usage')
export class DeletedAccountUsage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // cuándo fue la llamada, no cuándo se borró la cuenta.
  @CreateDateColumn()
  createdAt!: Date;
}

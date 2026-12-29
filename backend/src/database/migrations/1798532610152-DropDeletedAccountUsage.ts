import { MigrationInterface, QueryRunner } from 'typeorm';

// la reemplazó ai_usage (ver la migración AiUsage).
export class DropDeletedAccountUsage1798532610152 implements MigrationInterface {
  name = 'DropDeletedAccountUsage1798532610152';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "deleted_account_usage"`);
  }

  // vuelve a crear la tabla, vacía.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "deleted_account_usage" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_31fc2d001acd6b520104e89a284" PRIMARY KEY ("id"))`,
    );
  }
}

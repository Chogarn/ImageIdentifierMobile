import { MigrationInterface, QueryRunner } from 'typeorm';

export class EmailVerification1798446171185 implements MigrationInterface {
  name = 'EmailVerification1798446171185';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "email_codes" ("userId" uuid NOT NULL, "purpose" character varying(10) NOT NULL, "codeHash" character varying(64) NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_4ab2227318f625cbff7f178f82c" PRIMARY KEY ("userId", "purpose"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "emailVerified" boolean NOT NULL DEFAULT false`,
    );
    // las cuentas que ya existían quedan confirmadas.
    await queryRunner.query(`UPDATE "users" SET "emailVerified" = true`);
    await queryRunner.query(
      `ALTER TABLE "email_codes" ADD CONSTRAINT "FK_cd16d9d1900e92bc32425ba7ac8" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "email_codes" DROP CONSTRAINT "FK_cd16d9d1900e92bc32425ba7ac8"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "emailVerified"`);
    await queryRunner.query(`DROP TABLE "email_codes"`);
  }
}

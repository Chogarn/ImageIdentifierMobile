import { MigrationInterface, QueryRunner } from 'typeorm';

export class AuthAttempts1798365703059 implements MigrationInterface {
  name = 'AuthAttempts1798365703059';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "auth_attempts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "key" character varying(64) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d9115e02f18808834eb82b4a297" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ac890f2f0a1d7b4bf7068ef6c4" ON "auth_attempts"  ("key", "createdAt") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_ac890f2f0a1d7b4bf7068ef6c4"`,
    );
    await queryRunner.query(`DROP TABLE "auth_attempts"`);
  }
}

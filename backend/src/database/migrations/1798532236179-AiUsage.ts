import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiUsage1798532236179 implements MigrationInterface {
  name = 'AiUsage1798532236179';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "ai_usage" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid, "failed" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3dddab3a15520a9c3eba859195d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_usage" ADD CONSTRAINT "FK_78dc7868aa4f86176b5b7c4395c" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );

    // lo consumido hasta ahora, para que el tope de hoy no arranque de cero.
    // Estas columnas son `timestamp` en UTC, y userId es uuid solo en identifications.
    await queryRunner.query(
      `INSERT INTO "ai_usage" ("userId", "createdAt")
             SELECT users."id", u."createdAt" AT TIME ZONE 'UTC' FROM (
               SELECT "userId"::text, "createdAt" FROM "identifications"
               UNION ALL SELECT "userId", "createdAt" FROM "diagnoses"
               UNION ALL SELECT "userId", "createdAt" FROM "corrections"
               UNION ALL SELECT NULL, "createdAt" FROM "deleted_account_usage"
             ) u
             LEFT JOIN "users" ON users."id"::text = u."userId"
             WHERE u."createdAt" AT TIME ZONE 'UTC' > now() - interval '2 days'`,
    );
    // "deleted_account_usage" ya no se usa, pero no se borra acá: esta migración corre
    // con la versión anterior del backend todavía atendiendo, y esa la necesita.
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ai_usage" DROP CONSTRAINT "FK_78dc7868aa4f86176b5b7c4395c"`,
    );
    await queryRunner.query(`DROP TABLE "ai_usage"`);
  }
}

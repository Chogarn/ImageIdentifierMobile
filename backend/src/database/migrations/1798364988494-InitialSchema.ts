import { MigrationInterface, QueryRunner } from 'typeorm';

// todas las tablas, tal como las había creado `synchronize`.
export class InitialSchema1798364988494 implements MigrationInterface {
  name = 'InitialSchema1798364988494';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "nombre" character varying NOT NULL, "apellido" character varying NOT NULL, "telefono" character varying, "nombreUsuario" character varying NOT NULL, "email" character varying NOT NULL, "password" character varying NOT NULL, "tokenVersion" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_9bd654b07c4efcdd16287c01385" UNIQUE ("nombreUsuario"), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "identifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tipo" character varying NOT NULL, "nombreComun" character varying NOT NULL, "nombreCientifico" character varying NOT NULL, "familia" character varying NOT NULL, "descripcion" text NOT NULL, "nivelConfianza" character varying NOT NULL, "probabilidad" integer, "alternativas" jsonb, "fuente" character varying, "corregida" boolean NOT NULL DEFAULT false, "apodo" character varying(40), "notas" character varying(500), "favorita" boolean NOT NULL DEFAULT false, "imageFile" character varying, "detalles" jsonb, "latitude" double precision, "longitude" double precision, "userId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, CONSTRAINT "PK_4c4f716e96651b63e7369a42aeb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "waterings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "gardenPlantId" uuid NOT NULL, "wateredAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_d2a1f7045c16e621577fcfd8b32" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a8cd250cb4485ef2759245768c" ON "waterings"  ("gardenPlantId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "garden_plants" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "identificationId" uuid NOT NULL, "userId" character varying NOT NULL, "intervalDays" integer NOT NULL, "lastWateredAt" TIMESTAMP WITH TIME ZONE NOT NULL, "reminderHour" integer NOT NULL DEFAULT '9', "reminderMinute" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_7fec771cd4df487feaae4735005" UNIQUE ("identificationId"), CONSTRAINT "PK_d1c3d81a7023f32d376b4c77a41" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "corrections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "identificationId" character varying NOT NULL, "userId" character varying NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_c362438b2b0fcce02e21e4c24c9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "deleted_account_usage" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_31fc2d001acd6b520104e89a284" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "diagnoses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "identificationId" uuid NOT NULL, "userId" character varying NOT NULL, "estado" character varying NOT NULL, "problema" character varying NOT NULL, "causa" text NOT NULL, "tratamiento" text NOT NULL, "urgencia" character varying NOT NULL, "imageFile" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_d1bfabf423f99c537817e6ad244" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "photos" ("name" character varying NOT NULL, "mimeType" character varying NOT NULL, "data" bytea NOT NULL, "userId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_6a2b5d4085691366e017de80d55" PRIMARY KEY ("name"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "identifications" ADD CONSTRAINT "FK_f2e926c7ff1c1d39fd427dd197f" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "waterings" ADD CONSTRAINT "FK_a8cd250cb4485ef2759245768c0" FOREIGN KEY ("gardenPlantId") REFERENCES "garden_plants"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "garden_plants" ADD CONSTRAINT "FK_7fec771cd4df487feaae4735005" FOREIGN KEY ("identificationId") REFERENCES "identifications"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "diagnoses" ADD CONSTRAINT "FK_906bad063eb50e04d704cf69102" FOREIGN KEY ("identificationId") REFERENCES "identifications"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "photos" ADD CONSTRAINT "FK_74da4f305b050f7d27c73b04263" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  // deshacerla sería borrar todas las tablas con sus datos: se bloquea a propósito.
  public down(): Promise<void> {
    return Promise.reject(
      new Error('La migración inicial no se puede deshacer: borraría todo.'),
    );
  }
}

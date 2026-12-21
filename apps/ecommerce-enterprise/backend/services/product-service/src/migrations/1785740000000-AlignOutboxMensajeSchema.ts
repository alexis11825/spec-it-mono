import { MigrationInterface, QueryRunner } from 'typeorm';

interface ColumnaOutbox {
  column_name: string;
  udt_name: string;
  is_nullable: 'YES' | 'NO';
  column_default: string | null;
  character_maximum_length: number | null;
}

/**
 * Alinea la tabla outbox_mensaje con la entidad OutboxMensajeEntity.
 *
 * La migración CreateInitialSchema creaba la tabla con columnas snake_case
 * (creado_en, publicado_en, dead_lettered_en, ultimo_error), id VARCHAR(64) y
 * timestamps con zona horaria, mientras que la entidad usa camelCase,
 * `@PrimaryGeneratedColumn('uuid')` y `@CreateDateColumn()`. Como
 * `synchronize` está desactivado en todos los entornos, una BD creada con esa
 * migración hacía que el Outbox fallara en cualquier SELECT de TypeORM
 * (column "creadoEn" does not exist).
 *
 * La migración es idempotente: sobre una BD ya alineada (o creada con la
 * versión corregida de CreateInitialSchema) no modifica nada.
 */
export class AlignOutboxMensajeSchema1785740000000 implements MigrationInterface {
  name = 'AlignOutboxMensajeSchema1785740000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const inicial = await this.columnas(queryRunner);
    if (inicial.size === 0) return; // la tabla la crea otra migración

    // 1. Renombrar las columnas heredadas (snake_case → camelCase de la entidad)
    for (const [heredada, actual] of this.renombres) {
      if (inicial.has(heredada) && !inicial.has(actual)) {
        await queryRunner.query(
          `ALTER TABLE "outbox_mensaje" RENAME COLUMN "${heredada}" TO "${actual}"`,
        );
      }
    }

    // 2. Crear las columnas que falten con la definición de la entidad
    await queryRunner.query(`
      ALTER TABLE "outbox_mensaje"
        ADD COLUMN IF NOT EXISTS "creadoEn"       TIMESTAMP NOT NULL DEFAULT NOW(),
        ADD COLUMN IF NOT EXISTS "publicadoEn"    TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "deadLettered"   BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "deadLetteredEn" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "intentos"       INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "ultimoError"    VARCHAR
    `);

    const columnas = await this.columnas(queryRunner);

    // 3. Normalizar los tipos que la migración heredada dejó distintos
    const canal = columnas.get('canal');
    if (canal && canal.character_maximum_length !== null) {
      await queryRunner.query(
        `ALTER TABLE "outbox_mensaje" ALTER COLUMN "canal" TYPE VARCHAR`,
      );
    }

    const ultimoError = columnas.get('ultimoError');
    if (ultimoError && ultimoError.udt_name === 'text') {
      await queryRunner.query(
        `ALTER TABLE "outbox_mensaje" ALTER COLUMN "ultimoError" TYPE VARCHAR`,
      );
    }

    const creadoEn = columnas.get('creadoEn');
    if (creadoEn && creadoEn.udt_name === 'timestamptz') {
      // La entidad declara @CreateDateColumn() → TIMESTAMP sin zona. Se fija UTC
      // para que la conversión no dependa del timezone de la sesión.
      await queryRunner.query(
        `ALTER TABLE "outbox_mensaje"
           ALTER COLUMN "creadoEn" TYPE TIMESTAMP USING "creadoEn" AT TIME ZONE 'UTC'`,
      );
    }

    // 4. Convertir el id a UUID sólo si todos los valores son UUID válidos.
    //    Si hay datos incompatibles se deja VARCHAR: TypeORM sigue funcionando
    //    porque la aplicación siempre escribe el UUID que genera, y así no se
    //    pierde ningún mensaje pendiente.
    const id = columnas.get('id');
    let idEsUuid = id?.udt_name === 'uuid';
    if (id && !idEsUuid) {
      const incompatibles: unknown[] = await queryRunner.query(`
        SELECT "id" FROM "outbox_mensaje"
         WHERE "id" IS NULL
            OR "id" !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
         LIMIT 1
      `);
      if (incompatibles.length === 0) {
        await queryRunner.query(
          `ALTER TABLE "outbox_mensaje" ALTER COLUMN "id" TYPE UUID USING "id"::uuid`,
        );
        idEsUuid = true;
      }
    }

    // 5. Rellenar nulos antes de aplicar NOT NULL
    await queryRunner.query(`
      UPDATE "outbox_mensaje"
         SET "publicado"    = COALESCE("publicado", false),
             "deadLettered" = COALESCE("deadLettered", false),
             "intentos"     = COALESCE("intentos", 0),
             "creadoEn"     = COALESCE("creadoEn", NOW())
    `);

    // 6. Defaults y NOT NULL como en la entidad
    await queryRunner.query(`
      ALTER TABLE "outbox_mensaje"
        ALTER COLUMN "canal"        SET NOT NULL,
        ALTER COLUMN "payload"      SET NOT NULL,
        ALTER COLUMN "publicado"    SET DEFAULT false,
        ALTER COLUMN "publicado"    SET NOT NULL,
        ALTER COLUMN "deadLettered" SET DEFAULT false,
        ALTER COLUMN "deadLettered" SET NOT NULL,
        ALTER COLUMN "intentos"     SET DEFAULT 0,
        ALTER COLUMN "intentos"     SET NOT NULL,
        ALTER COLUMN "creadoEn"     SET DEFAULT NOW(),
        ALTER COLUMN "creadoEn"     SET NOT NULL
    `);

    if (idEsUuid) {
      await queryRunner.query(
        `ALTER TABLE "outbox_mensaje" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
      );
    }
  }

  /**
   * Revertir los nombres no restaura los tipos, defaults ni NOT NULL previos:
   * una vez normalizados son compatibles con la entidad y con la migración
   * heredada, así que sólo se deshacen los renombrados.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const columnas = await this.columnas(queryRunner);
    if (columnas.size === 0) return;

    for (const [heredada, actual] of this.renombres) {
      if (columnas.has(actual) && !columnas.has(heredada)) {
        await queryRunner.query(
          `ALTER TABLE "outbox_mensaje" RENAME COLUMN "${actual}" TO "${heredada}"`,
        );
      }
    }
  }

  private readonly renombres: Array<[string, string]> = [
    ['creado_en', 'creadoEn'],
    ['publicado_en', 'publicadoEn'],
    ['dead_lettered_en', 'deadLetteredEn'],
    ['ultimo_error', 'ultimoError'],
  ];

  private async columnas(queryRunner: QueryRunner): Promise<Map<string, ColumnaOutbox>> {
    const schema = (queryRunner.connection.options as { schema?: string }).schema ?? 'public';
    const filas: ColumnaOutbox[] = await queryRunner.query(
      `SELECT column_name, udt_name, is_nullable, column_default, character_maximum_length
         FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'outbox_mensaje'`,
      [schema],
    );
    return new Map(filas.map((fila) => [fila.column_name, fila]));
  }
}
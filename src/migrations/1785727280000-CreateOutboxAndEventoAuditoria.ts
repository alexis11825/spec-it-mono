import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateOutboxAndEventoAuditoria1785727280000
  implements MigrationInterface
{
  name = 'CreateOutboxAndEventoAuditoria1785727280000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Tabla outbox_mensaje ──
    await queryRunner.createTable(
      new Table({
        name: 'outbox_mensaje',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'gen_random_uuid()',
          },
          { name: 'canal', type: 'varchar' },
          { name: 'payload', type: 'text' },
          {
            name: 'creadoEn',
            type: 'timestamp',
            default: 'now()',
          },
          { name: 'publicado', type: 'boolean', default: false },
          {
            name: 'publicadoEn',
            type: 'timestamp with time zone',
            isNullable: true,
          },
          {
            name: 'deadLettered',
            type: 'boolean',
            default: false,
          },
          {
            name: 'deadLetteredEn',
            type: 'timestamp with time zone',
            isNullable: true,
          },
          { name: 'intentos', type: 'int', default: 0 },
          {
            name: 'ultimoError',
            type: 'varchar',
            isNullable: true,
          },
        ],
      }),
      true,
    );

    // ── Tabla evento_auditoria ──
    await queryRunner.createTable(
      new Table({
        name: 'evento_auditoria',
        columns: [
          { name: 'id', type: 'varchar', length: '64', isPrimary: true },
          { name: 'timestamp', type: 'timestamp' },
          { name: 'accion', type: 'varchar', length: '64' },
          { name: 'recurso', type: 'varchar', length: '128' },
          {
            name: 'usuarioId',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'email',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'ip',
            type: 'varchar',
            length: '45',
            isNullable: true,
          },
          {
            name: 'detalles',
            type: 'jsonb',
            isNullable: true,
          },
          { name: 'resultado', type: 'varchar', length: '16' },
        ],
      }),
      true,
    );

    // Las tablas se crearon en su día a mano (CREATE TABLE IF NOT EXISTS no
    // falla), pero los índices sí: sin esta guarda, `yarn migration:run` aborta
    // con "already exists" y nunca registra ni esta migración ni las siguientes.
    await this.indiceSiNoExiste(queryRunner, 'evento_auditoria', 'idx_auditoria_accion', ['accion']);
    await this.indiceSiNoExiste(queryRunner, 'evento_auditoria', 'idx_auditoria_usuario', ['usuarioId']);
    await this.indiceSiNoExiste(queryRunner, 'evento_auditoria', 'idx_auditoria_timestamp', ['timestamp']);
  }

  private async indiceSiNoExiste(
    queryRunner: QueryRunner,
    tabla: string,
    nombre: string,
    columnas: string[],
  ): Promise<void> {
    const existentes = await queryRunner.query(
      `SELECT 1 FROM pg_indexes WHERE schemaname = current_schema() AND tablename = $1 AND indexname = $2`,
      [tabla, nombre],
    );
    if (existentes.length > 0) return;
    await queryRunner.createIndex(tabla, new TableIndex({ name: nombre, columnNames: columnas }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('evento_auditoria');
    await queryRunner.dropTable('outbox_mensaje');
  }
}
